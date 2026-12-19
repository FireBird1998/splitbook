import {
  QueryObserver,
  type onlineManager,
  type QueryClient,
  type QueryObserverOptions,
} from '@tanstack/query-core';
import { invitationsPath } from '@splitbook/shared/api-paths';
import { invitationsKey } from '@splitbook/shared/query-keys';
import { refusalVocabulary } from '@splitbook/shared/refusals';
import { getGroupTheme } from '@splitbook/shared/group-themes';
import { SEPARATOR } from '@splitbook/shared/separator';
import type { GroupCategory } from '@splitbook/shared/types';
import { parseInvitations, type Invitation } from './invite';
import { RequestError, Superseded } from './transport';
import type { MobileSnapshot } from './types';

/**
 * Invitations on Home (#1308): the signed-in member's pending email invitations, each answered
 * with Join or Decline. They are read online only, while Home shows, and never kept as a saved
 * copy: an invitation can only be answered online, so nothing on this phone may stand in for the
 * server's list. What the read last said this session stays on Home through a failed read or a
 * lost connection; offline its buttons are disabled with the note. Each answer is sent once, and
 * only on the member's tap (ADR 0006); a lost reply is settled by reading the invitations, and the
 * Groups, again, never by sending again.
 */

/** No answer under way, or the one being sent: one at a time, for every row on Home. */
export type InvitationAnswerStatus = 'idle' | 'joining' | 'declining';

/** A sentence said once on Home: the server's refusal, or a failure beside a row that stays. */
export interface InvitationNotice {
  /** The row it belongs to while that row is still shown; null once the row has gone. */
  invitationId: string | null;
  message: string;
}

/** What an answer leaves behind on Home: its Snackbar, with Open after a join. */
export interface InvitationDone {
  kind: 'joined' | 'declined';
  message: string;
  /** The Group joined, which Open opens. */
  groupId: string | null;
}

export interface HomeInvitationsState {
  /**
   * The pending invitations the server last listed this session, newest first. A failed read
   * leaves them as they were; none are kept on this phone.
   */
  rows: Invitation[];
  status: InvitationAnswerStatus;
  /** The invitation being answered. */
  answering: string | null;
  notice: InvitationNotice | null;
  done: InvitationDone | null;
}

export const emptyInvitations = (): HomeInvitationsState => ({
  rows: [],
  status: 'idle',
  answering: null,
  notice: null,
  done: null,
});

export const invitationWords = {
  section: 'Invitations',
  joining: (group: string) => `Joining ${group}…`,
  declining: (group: string) => `Declining the invitation to ${group}…`,
  joinLabel: (group: string) => `Join ${group}`,
  declineLabel: (group: string) => `Decline the invitation to ${group}`,
  joined: (group: string) => `You joined ${group}`,
  declined: 'Invitation declined',
  open: 'Open',
  openLabel: (group: string) => `Open ${group}`,
  needsConnection: 'Joining or declining needs a connection.',
  joinFailed: (group: string, reason: string) => `You haven’t joined ${group}. ${reason}`,
  declineFailed: (reason: string) => `The invitation wasn’t declined. ${reason}`,
  /** The read after a lost reply still lists it: it wasn't answered. */
  joinNotSent: (group: string) =>
    `The connection dropped, so you haven’t joined ${group}. Nothing was sent again.`,
  declineNotSent:
    'The connection dropped, so the invitation wasn’t declined. Nothing was sent again.',
  /** No read after a lost reply: it may have been answered. */
  joinUnknown: (product: string, group: string) =>
    `The connection dropped before ${product} answered, so you may have joined ${group}. Nothing was sent again. Refresh Home to check.`,
  declineUnknown: (product: string) =>
    `The connection dropped before ${product} answered, so the invitation may have been declined. Nothing was sent again. Refresh Home to check.`,
} as const;

/** "Sam Chen invited you · Trip", without the parts the server didn't send. */
export function invitationDetail({ invitedBy, group }: Invitation) {
  return [
    invitedBy ? `${invitedBy.name} invited you` : 'You’re invited',
    group?.category ? getGroupTheme(group.category as GroupCategory).label : null,
  ]
    .filter(Boolean)
    .join(SEPARATOR);
}

/** The Group's name for an invitation Home shows (only those with a Group are shown). */
export const invitationGroup = (invitation: Invitation) => invitation.group?.name ?? '';

/** Expired, already answered or gone: the row goes, and the server's sentence is said once. */
function answeredElsewhere(error: unknown): error is RequestError {
  return (
    error instanceof RequestError &&
    (error.code === 'INVITATION_EXPIRED' ||
      error.code === 'INVITATION_NOT_PENDING' ||
      error.status === 404)
  );
}
function refusalSentence(error: RequestError) {
  if (error.serverMessage) return error.serverMessage;
  if (error.code === 'INVITATION_EXPIRED') return refusalVocabulary.INVITATION_EXPIRED.words;
  if (error.code === 'INVITATION_NOT_PENDING')
    return refusalVocabulary.INVITATION_NOT_PENDING.words;
  return 'Invitation not found';
}

/** Leaving Home ends its Snackbar and its sentence; what was read stays for the way back. */
export function invitationsOffHome(next: MobileSnapshot): MobileSnapshot {
  const state = next.homeInvitations;
  return next.screen === 'groups' || (!state.done && !state.notice)
    ? next
    : { ...next, homeInvitations: { ...state, done: null, notice: null } };
}

const sameRows = (a: Invitation[], b: Invitation[]) =>
  a.length === b.length &&
  a.every(
    (row, index) =>
      row.id === b[index].id &&
      row.group?.name === b[index].group?.name &&
      row.group?.category === b[index].group?.category &&
      row.invitedBy?.name === b[index].invitedBy?.name,
  );

export interface HomeInvitationsOptions {
  client: QueryClient;
  online: typeof onlineManager;
  /** The API the app reads from: the key holds it, with the account. */
  environment: string;
  snapshot(): MobileSnapshot;
  publish(state: HomeInvitationsState): void;
  /** GET, for the current session. */
  read(path: string, signal: AbortSignal): Promise<unknown>;
  /** The answer, sent once for the session that started it. */
  send(path: string, body: { action: 'accept' | 'decline' }, owner: number): Promise<unknown>;
  generation(): number;
  current(owner: number): boolean;
  /**
   * A Group this member joined: its reads go, and the Groups list is read again from the server.
   * Resolves once it has, with whether the list holds the Group: null when it couldn't be read.
   */
  joined(groupId: string, owner: number): Promise<boolean | null>;
  product: string;
}

/**
 * Home's invitations: one online-only query, observed while Home shows in a connected session,
 * re-read on a pull, on returning to the foreground or reconnecting once past its stale time,
 * and after every answer.
 */
export function createHomeInvitations(options: HomeInvitationsOptions) {
  const { client } = options;
  let observer: QueryObserver<Invitation[]> | undefined;
  let stop: (() => void) | undefined;
  let accountId: string | undefined;
  let queued = false;
  let disposed = false;
  /** Answered this session: no read, however late, shows them again. */
  const answered = new Set<string>();

  const state = () => options.snapshot().homeInvitations;
  const set = (next: Partial<HomeInvitationsState>) => options.publish({ ...state(), ...next });
  const shown = (rows: Invitation[]) => rows.filter((row) => row.group && !answered.has(row.id));

  const queryOptions = (owner: string): QueryObserverOptions<Invitation[]> => ({
    queryKey: invitationsKey({ environment: options.environment, accountId: owner }),
    queryFn: async ({ signal }) => {
      const snapshot = options.snapshot();
      if (snapshot.auth.status !== 'authenticated' || snapshot.auth.user?.id !== owner)
        throw new Superseded();
      return parseInvitations(await options.read(invitationsPath(), signal)).filter(
        (invitation) => invitation.status === 'pending',
      );
    },
    retry: false,
    staleTime: 30_000,
    // As the app's other reads: no collection timer, which would hold a finished process open.
    gcTime: Infinity,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const project = () => {
    if (!observer || options.snapshot().auth.user?.id !== accountId) return;
    const result = observer.getCurrentResult();
    // A failed read leaves the rows as they were: Home still shows, and so does what was read.
    if (!result.data) return;
    const rows = shown(result.data);
    if (!sameRows(rows, state().rows)) set({ rows });
  };
  const unbind = () => {
    stop?.();
    observer?.destroy();
    stop = undefined;
    observer = undefined;
    accountId = undefined;
  };
  /**
   * Observed while Home shows in a connected, signed-in session whose Groups the server has
   * listed; never offline.
   */
  const bind = () => {
    queued = false;
    if (disposed) return;
    const snapshot = options.snapshot();
    const next =
      snapshot.auth.status === 'authenticated' &&
      snapshot.screen === 'groups' &&
      options.online.isOnline() &&
      !snapshot.offline.active
        ? snapshot.auth.user?.id
        : undefined;
    if (!next) return unbind();
    if (observer && accountId === next) return;
    // Only once the server has listed the Groups this session: the session is verified, and Home's
    // own reads go first.
    if (snapshot.groups.status !== 'ready' || snapshot.groups.restored) return unbind();
    unbind();
    accountId = next;
    observer = new QueryObserver(client, queryOptions(next));
    stop = observer.subscribe(project);
    project();
  };
  const bindLater = () => {
    if (!queued && !disposed) {
      queued = true;
      queueMicrotask(bind);
    }
  };
  const stopOnline = options.online.subscribe(bindLater);

  /** Reads the invitations now: the rows Home shows after it, or null when it failed. */
  const readAgain = async (): Promise<Invitation[] | null> => {
    const snapshot = options.snapshot();
    const owner = snapshot.auth.status === 'authenticated' ? snapshot.auth.user?.id : undefined;
    if (!owner) return null;
    try {
      const query = queryOptions(owner);
      // A read already under way may have left before an answer was sent: never join it.
      await client.cancelQueries({ queryKey: query.queryKey, exact: true });
      const rows = shown(await client.fetchQuery({ ...query, staleTime: 0 }));
      if (options.snapshot().auth.user?.id !== owner) return null;
      if (!sameRows(rows, state().rows)) set({ rows });
      return rows;
    } catch {
      return null;
    }
  };

  /**
   * Join or Decline (#1308): sent once, online and only on the member's tap, for one invitation
   * at a time. Join reads the Groups again so the Group appears from the server, and offers to
   * open it; Decline leaves a Snackbar with no Undo. Expired, already answered or gone removes the
   * row with the server's sentence, except a Join refused as no longer pending whose Group the
   * Groups list then holds: that is this join's own, its reply lost and the request resent. A
   * failure leaves the row to try again; a lost reply is settled by reading the invitations
   * again, never by sending again.
   */
  const answer = async (invitationId: string, action: 'accept' | 'decline') => {
    const snapshot = options.snapshot(),
      at = snapshot.homeInvitations,
      row = at.rows.find((invitation) => invitation.id === invitationId);
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'groups' ||
      snapshot.offline.active ||
      at.status !== 'idle' ||
      !row?.group
    )
      return;
    const owner = options.generation(),
      group = row.group,
      joining = action === 'accept';
    const still = () =>
      options.current(owner) && state().answering === invitationId && state().status !== 'idle';
    const without = (rows: Invitation[]) => rows.filter(({ id }) => id !== invitationId);
    /** The server answered it, or a read since shows it was: the row goes, the Snackbar shows. */
    const settled = async (kind: InvitationDone['kind'], listed = false) => {
      answered.add(invitationId);
      set({
        status: 'idle',
        answering: null,
        rows: without(state().rows),
        notice: null,
        done: {
          kind,
          message:
            kind === 'joined' ? invitationWords.joined(group.name) : invitationWords.declined,
          groupId: kind === 'joined' ? group.id : null,
        },
      });
      await Promise.all([
        readAgain(),
        kind === 'joined' && !listed ? options.joined(group.id, owner) : null,
      ]);
    };
    const leave = (notice: InvitationNotice | null, rows = state().rows) =>
      set({ status: 'idle', answering: null, rows, notice });

    set({
      status: joining ? 'joining' : 'declining',
      answering: invitationId,
      notice: null,
      done: null,
    });
    try {
      await options.send(`/api/invitations/${invitationId}`, { action }, owner);
      if (!still()) return;
      return await settled(joining ? 'joined' : 'declined');
    } catch (error) {
      if (error instanceof Superseded || !still()) return;
      // OkHttp sends a write again when a pooled connection loses its reply (#1323), so a
      // join the server made is refused as no longer pending. Read the Groups: holding the
      // Group, it joined as if the reply had come; not holding it, it is the refusal; unread,
      // it may have joined, as after a lost reply with no read.
      if (joining && error instanceof RequestError && error.code === 'INVITATION_NOT_PENDING') {
        const listed = await options.joined(group.id, owner);
        if (!still()) return;
        if (listed) return await settled('joined', true);
        if (listed === null)
          return leave({
            invitationId,
            message: invitationWords.joinUnknown(options.product, group.name),
          });
      }
      if (answeredElsewhere(error)) {
        answered.add(invitationId);
        leave({ invitationId: null, message: refusalSentence(error) }, without(state().rows));
        await readAgain();
        return;
      }
      if (!(error instanceof RequestError && error.kind === 'network')) {
        const reason = error instanceof RequestError ? error.message : 'Please try again.';
        leave({
          invitationId,
          message: joining
            ? invitationWords.joinFailed(group.name, reason)
            : invitationWords.declineFailed(reason),
        });
        return;
      }
    }
    // The reply was lost: read the invitations, and for a join the Groups, never send again.
    const fresh = await readAgain();
    if (!still()) return;
    if (fresh === null)
      return leave({
        invitationId,
        message: joining
          ? invitationWords.joinUnknown(options.product, group.name)
          : invitationWords.declineUnknown(options.product),
      });
    if (fresh.some(({ id }) => id === invitationId))
      return leave({
        invitationId,
        message: joining ? invitationWords.joinNotSent(group.name) : invitationWords.declineNotSent,
      });
    if (!joining) return settled('declined');
    // No longer pending: joined if the Groups list now holds the Group, else answered elsewhere;
    // with the Groups unread, it may have joined.
    const listed = await options.joined(group.id, owner);
    if (!still()) return;
    if (listed) return await settled('joined', true);
    if (listed === null)
      return leave({
        invitationId,
        message: invitationWords.joinUnknown(options.product, group.name),
      });
    answered.add(invitationId);
    leave(
      { invitationId: null, message: refusalVocabulary.INVITATION_NOT_PENDING.words },
      without(state().rows),
    );
  };

  return {
    bindLater,
    answer,
    /** A pull or Retry on Home: read again now, beside Home's own reads; the sentence goes. */
    async refresh() {
      if (state().notice && state().status === 'idle') set({ notice: null });
      bind();
      if (observer) await readAgain();
    },
    /** The Snackbar went: its time passed, it was dismissed, or Open was taken. */
    dismissDone() {
      if (state().done) set({ done: null });
    },
    /** The session ended: nothing about its account is kept. */
    reset() {
      answered.clear();
      unbind();
    },
    stop() {
      disposed = true;
      answered.clear();
      unbind();
      stopOnline();
    },
  };
}
