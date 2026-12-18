import { isGroupAdmin } from './member-roles';
import { RequestError, Superseded } from './transport';
import type { GroupDestination, MobileGroup, MobileSnapshot } from './types';

/**
 * Archive Group (#1311): an admin archives a Group from the foot of Members and Group details,
 * behind a confirm. The server keeps its Expenses and payments and takes nothing more; nothing
 * brings it back in the app. On this phone it then goes as a Group the member lost does.
 *
 * 'checking' reads what this phone keeps for the Group, as Leave Group does; 'blocked' is a save
 * or payment that may already be recorded, so nothing is sent; 'archiving' while the server is
 * asked, sent once; 'refused' once nothing can be sent, such as after losing the admin role;
 * 'error' is a failure or a dropped request, after which Archive Group is sent again only when
 * the admin taps it.
 */
export interface GroupArchiveState {
  groupId: string | null;
  status: 'closed' | 'checking' | 'confirm' | 'blocked' | 'archiving' | 'refused' | 'error';
  message: string | null;
  /** This Group's Expense draft is kept on this phone; archiving discards it. */
  draft: boolean;
  /** The Group destination that shows what blocks archiving, such as Balances. */
  check: GroupDestination | null;
}

export const closedGroupArchive = (): GroupArchiveState => ({
  groupId: null,
  status: 'closed',
  message: null,
  draft: false,
  check: null,
});

export const archiveNeedsConnection = 'Archiving a Group needs a connection.';
/** Who the Group disappears for, by the member count as the Group was read. */
const forWhom = (members: number) =>
  members <= 1 ? 'you, its only member' : members === 2 ? 'both members' : `all ${members} members`;
/** The confirm's first sentence: what archiving does, named for the Group. */
export const archiveConsequences = (name: string, members: number) =>
  `${name} will disappear for ${forWhom(members)}. Its Expenses and payments are kept, but nobody can add or change anything.`;
export const archiveIsFinal = 'It can’t be brought back in the app.';
export const archiveDiscardsDraft =
  'Your Expense draft for this Group is kept on this device. Archiving discards it.';
/** Home's Snackbar once the Group was archived. */
export const groupArchivedNote = (name: string) => `${name} was archived`;
/** Refused once the Group, read again, shows the admin a member now. */
export const archiveRefusedWords = (name: string) =>
  `You’re no longer an admin of ${name}. It wasn’t archived.`;
const unconfirmedSaveFirst =
  'An Expense save in this Group isn’t confirmed yet. Check it on Expenses first: it may already be recorded and change your balance.';
const unconfirmedPaymentFirst =
  'A payment in this Group isn’t confirmed yet. Check it on Balances first: it may already be recorded and change your balance.';
const keptWorkUnreadable =
  'Couldn’t check this device for drafts or unconfirmed saves in this Group, so it wasn’t archived. Close this and try again.';
export const archiveDroppedWords = (name: string) =>
  `The connection dropped, so ${name} wasn’t archived. Nothing was sent again.`;
export const archiveUnansweredWords = (name: string, product: string) =>
  `The connection dropped before ${product} answered, so ${name} may already be archived. Nothing was sent again.`;
export const archiveFailedWords = (name: string, reason: string) =>
  `${name} wasn’t archived. ${reason}`;

/**
 * The confirm belongs to its Group's Members page: leaving it, or the Group going, closes it. A
 * read meanwhile showing the admin a member leaves nothing to send, and says so. Applied to every
 * snapshot the controller publishes.
 */
export function placeGroupArchive<
  S extends Pick<MobileSnapshot, 'groupArchive' | 'screen' | 'detail' | 'auth'>,
>(next: S): S {
  const state = next.groupArchive;
  if (state.status === 'closed') return next;
  if (
    next.screen !== 'members' ||
    next.detail.id !== state.groupId ||
    next.detail.status === 'denied'
  )
    return { ...next, groupArchive: closedGroupArchive() };
  const read = next.detail.data;
  if (
    ['checking', 'confirm', 'blocked', 'error'].includes(state.status) &&
    read?.id === state.groupId &&
    !isGroupAdmin(read, next.auth.user?.id)
  )
    return {
      ...next,
      groupArchive: {
        ...state,
        status: 'refused',
        message: archiveRefusedWords(read.name),
        check: null,
      },
    };
  return next;
}

/** What the controller lends the flow: its session, its page and its ways of reading and sending. */
export interface GroupArchiveParts {
  latest(): MobileSnapshot;
  publish(state: GroupArchiveState): void;
  generation(): number;
  current(owner: number): boolean;
  /** The Group whose Members page is open, as shown; null on any other screen. */
  shownGroup(): MobileGroup | null;
  /** Whether Members for this Group is still the open page. */
  onPage(groupId: string): boolean;
  online(): boolean;
  /** This phone's draft for the Group, and a save or payment that may already be recorded. */
  kept(groupId: string): Promise<{ draft: boolean; unconfirmed: 'payment' | 'expense' | null }>;
  /** DELETE /api/groups/:id, once; whatever the answer, the Group's reads are out of date. */
  send(groupId: string, owner: number): Promise<unknown>;
  /**
   * The Group read again from the server: null when no read came from the server. Throws the
   * read's refusal: GROUP_ARCHIVED once it was archived, which has already forgotten it here.
   */
  reread(groupId: string, owner: number, wanted: () => boolean): Promise<MobileGroup | null>;
  /** Archived: its draft goes, Home shows with the Snackbar, and the Group goes as a lost one. */
  archived(
    groupId: string,
    name: string,
    owner: number,
    draft: boolean,
    showing: boolean,
  ): Promise<void>;
  /** Closes Members onto the Group destination that shows what blocks archiving. */
  showCheck(groupId: string, check: GroupDestination): Promise<void>;
  product: string;
}

/** Archive Group's commands, for the controller to hand out. */
export function groupArchiveFlow(parts: GroupArchiveParts) {
  /** Changes whenever the confirm opens or closes, so a late answer can't reopen it. */
  let attempt = 0;
  const state = () => parts.latest().groupArchive;
  const admin = (group: MobileGroup | null): group is MobileGroup =>
    !!group && isGroupAdmin(group, parts.latest().auth.user?.id);

  /** The confirm once this phone is checked: anything that may already be recorded comes first. */
  const checked = async (groupId: string): Promise<Partial<GroupArchiveState>> => {
    try {
      const { draft, unconfirmed } = await parts.kept(groupId);
      if (!unconfirmed) return { status: 'confirm', draft };
      return {
        status: 'blocked',
        draft,
        message: unconfirmed === 'payment' ? unconfirmedPaymentFirst : unconfirmedSaveFirst,
        check: unconfirmed === 'payment' ? 'balances' : 'expenses',
      };
    } catch (error) {
      if (error instanceof Superseded) throw error;
      return { status: 'blocked', message: keptWorkUnreadable, check: null };
    }
  };

  /** Archive Group at the foot of Members: an admin, online, opens its confirm. */
  const review = async () => {
    const group = parts.shownGroup();
    if (
      parts.latest().auth.status !== 'authenticated' ||
      !admin(group) ||
      !parts.online() ||
      state().status !== 'closed'
    )
      return;
    const owner = parts.generation(),
      mine = ++attempt,
      groupId = group.id;
    parts.publish({ ...closedGroupArchive(), groupId, status: 'checking' });
    try {
      const found = await checked(groupId);
      if (!parts.current(owner) || mine !== attempt || state().status !== 'checking') return;
      parts.publish({ ...state(), ...found });
    } catch {
      // Superseded: a sign-out or account change has already replaced the screen.
    }
  };

  /** Cancel, Back and the scrim close the confirm; nothing was sent. Not while archiving. */
  const cancel = () => {
    if (['closed', 'archiving'].includes(state().status)) return;
    attempt += 1;
    parts.publish(closedGroupArchive());
  };

  /**
   * Archive Group on the confirm: sent once, online, only on the admin's tap, after this phone is
   * checked again. A failure is said and nothing is sent again on its own. A dropped request, a
   * refusal and any other failure are settled by reading the Group again: archived means made,
   * and a member now means the admin role was lost meanwhile.
   */
  const archive = async () => {
    const current = state(),
      group = parts.shownGroup();
    if (
      parts.latest().auth.status !== 'authenticated' ||
      !admin(group) ||
      current.groupId !== group.id ||
      !['confirm', 'error'].includes(current.status) ||
      !parts.online()
    )
      return;
    const owner = parts.generation(),
      mine = ++attempt,
      groupId = group.id,
      name = group.name;
    const shown = () => parts.current(owner) && mine === attempt && parts.onPage(groupId);
    parts.publish({ ...current, status: 'archiving', message: null, check: null });
    let draft = false;
    try {
      const found = await checked(groupId);
      if (!shown()) return;
      if (found.status !== 'confirm') {
        parts.publish({ ...state(), ...found });
        return;
      }
      draft = !!found.draft;
      await parts.send(groupId, owner);
    } catch (error) {
      if (!parts.current(owner) || error instanceof Superseded) return;
      // Whatever went wrong, the Group's own read says whether it was archived.
      let reread: MobileGroup | null = null;
      try {
        reread = await parts.reread(groupId, owner, shown);
      } catch (readError) {
        if (!parts.current(owner) || readError instanceof Superseded) return;
        if (readError instanceof RequestError && readError.code === 'GROUP_ARCHIVED') {
          await parts.archived(groupId, name, owner, draft, shown());
          return;
        }
        if (readError instanceof RequestError && [403, 404].includes(readError.status)) {
          // No longer in the Group, or it is gone: the page says so, as on any denial.
          if (mine === attempt && state().status !== 'closed') parts.publish(closedGroupArchive());
          return;
        }
        // Not read: the page keeps showing what it had.
      }
      if (!shown()) return;
      if (reread && !isGroupAdmin(reread, parts.latest().auth.user?.id)) {
        parts.publish({
          ...state(),
          status: 'refused',
          message: archiveRefusedWords(reread.name),
          check: null,
        });
        return;
      }
      const dropped = error instanceof RequestError && error.networkFailure;
      parts.publish({
        ...state(),
        status: 'error',
        message: dropped
          ? reread
            ? archiveDroppedWords(name)
            : archiveUnansweredWords(name, parts.product)
          : archiveFailedWords(
              name,
              error instanceof RequestError && ![403, 404].includes(error.status)
                ? error.message
                : 'Please try again.',
            ),
      });
      return;
    }
    if (!parts.current(owner)) return;
    await parts.archived(groupId, name, owner, draft, shown());
  };

  /** Go to Balances or Go to Expenses on a blocked confirm: closes it and this page. */
  const showCheck = async () => {
    const { groupId, check, status } = state();
    if (!groupId || !check || status === 'archiving' || !parts.onPage(groupId)) return;
    attempt += 1;
    await parts.showCheck(groupId, check);
  };

  return { review, cancel, archive, showCheck };
}
