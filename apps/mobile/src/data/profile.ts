import { z } from 'zod';
import { CURRENCY_CODES } from '@splitbook/shared/currency';
import { updateProfileSchema } from '@splitbook/shared/validators/profile';
import { PRODUCT_NAME } from '../product';
import { RequestError, Superseded, type RequestOptions } from './transport';

/** The member's own profile, as Settings on the web reads and changes it (#1306). */
export const profilePath = '/api/user/profile';
/** The server's longest display name (`updateProfileSchema`). */
export const PROFILE_NAME_MAX = 100;

/** A profile as the server keeps it: what Your profile shows and changes. */
export interface Profile {
  name: string;
  email: string;
  preferredCurrency: string;
}
/** What Your profile can change. The email is shown, never sent. */
export type ProfileDraft = Pick<Profile, 'name' | 'preferredCurrency'>;

/**
 * Settings › Account › Your profile (#1306): read online when it opens, changed only by Save,
 * which is sent once and never again unless the member taps Save again (ADR 0006).
 */
export interface ProfileState {
  /** `closed`: not open. `error`: its read failed, and nothing can change until it lands. */
  status: 'closed' | 'loading' | 'error' | 'editing' | 'saving';
  /** The server's profile, as last read or saved. */
  saved: Profile | null;
  draft: ProfileDraft;
  /** Why the read or the last Save didn't go through, in words. */
  message: string | null;
  /** Back with unsaved changes asks before they are thrown away. */
  discarding: boolean;
  /** "Profile saved": shown on Settings after a save. */
  snackbar: string | null;
}

export const closedProfile = (snackbar: string | null = null): ProfileState => ({
  status: 'closed',
  saved: null,
  draft: { name: '', preferredCurrency: '' },
  message: null,
  discarding: false,
  snackbar,
});

export const profileSaved = 'Profile saved';
export const profileNeedsConnection = 'Changing your profile needs a connection.';
export const profileReadFailed = 'Couldn’t load your profile. Try again.';
export const profileNotConfirmed = `Couldn’t confirm your profile was saved. ${PRODUCT_NAME} couldn’t be reached. Check your connection, then Save again.`;

const answerSchema = z.object({
  data: z.object({
    name: z.string(),
    email: z.string(),
    // A profile kept before the preference existed reads as the server's default.
    preferredCurrency: z.string().nullish(),
  }),
});

/** The server's answer to a read or a save, as Your profile shows it. */
export function parseProfile(value: unknown): Profile {
  const { data } = answerSchema.parse(value);
  return {
    name: data.name,
    email: data.email,
    preferredCurrency: data.preferredCurrency || 'INR',
  };
}

/** The server's own words for a name it would refuse; null when it would take it. */
export function profileNameError(name: string): string | null {
  const checked = updateProfileSchema.shape.name.safeParse(name);
  return checked.success ? null : (checked.error.issues[0]?.message ?? 'Name is required');
}

/** The fields Save sends: only those changed, the name as the server keeps it (trimmed). */
export function profileChanges(state: Pick<ProfileState, 'saved' | 'draft'>) {
  const { saved, draft } = state;
  if (!saved) return null;
  const changes: Partial<ProfileDraft> = {};
  const name = draft.name.trim();
  if (name !== saved.name) changes.name = name;
  if (draft.preferredCurrency !== saved.preferredCurrency)
    changes.preferredCurrency = draft.preferredCurrency;
  return Object.keys(changes).length ? changes : null;
}

/** Save is on: something changed, the name is one the server takes, and nothing is under way. */
export function profileSavable(state: ProfileState) {
  return (
    state.status === 'editing' &&
    profileChanges(state) !== null &&
    profileNameError(state.draft.name) === null &&
    CURRENCY_CODES.includes(state.draft.preferredCurrency)
  );
}

/** Why a Save didn't go through: the server's words for a field it refused, where it gave them. */
function saveFailure(error: unknown) {
  if (error instanceof RequestError && error.networkFailure) return profileNotConfirmed;
  if (error instanceof RequestError && error.status === 422) {
    const details = (error.details as { details?: { message?: unknown }[] } | undefined)?.details;
    const said = details?.find((detail) => typeof detail.message === 'string')?.message;
    return `Your profile wasn’t saved. ${typeof said === 'string' ? `${said}.` : 'Check your name and currency.'}`;
  }
  return `Your profile wasn’t saved. ${
    error instanceof RequestError ? error.message : 'Please try again.'
  }`;
}

/** What Your profile needs from the controller that owns it. */
export interface ProfileSession {
  request(path: string, owner: number, options?: RequestOptions): Promise<unknown>;
  generation(): number;
  current(owner: number): boolean;
  /** Splitbook can be reached: a Save may be sent. */
  online(): boolean;
  state(): ProfileState;
  show(next: ProfileState): void;
  /**
   * The server took the change: its answer is the member's profile now. The controller shows it
   * wherever the member's own name is, and reads the session again.
   */
  saved(profile: Profile, owner: number): Promise<void>;
}

export function createProfile(session: ProfileSession) {
  /** The member's preferred currency, as the server last said it this session. */
  let preferred: string | null = null;
  const update = (next: Partial<ProfileState>) => session.show({ ...session.state(), ...next });
  const learn = (profile: Profile) => {
    if (CURRENCY_CODES.includes(profile.preferredCurrency)) preferred = profile.preferredCurrency;
    return profile;
  };
  const fetchProfile = async (owner: number) =>
    learn(parseProfile(await session.request(profilePath, owner)));

  /** Reads the profile into the screen: the draft starts as the server has it. */
  const read = async () => {
    const owner = session.generation();
    update({ status: 'loading', message: null, discarding: false });
    try {
      const profile = await fetchProfile(owner);
      if (!session.current(owner) || session.state().status !== 'loading') return;
      update({
        status: 'editing',
        saved: profile,
        draft: { name: profile.name, preferredCurrency: profile.preferredCurrency },
        message: null,
      });
    } catch (error) {
      if (error instanceof Superseded || !session.current(owner)) return;
      if (session.state().status !== 'loading') return;
      update({
        status: 'error',
        message:
          error instanceof RequestError && error.networkFailure
            ? profileNeedsConnection
            : profileReadFailed,
      });
    }
  };

  /** Opens Your profile, reading it from the server. Online only. */
  const open = () => {
    session.show({ ...closedProfile(), status: 'loading' });
    return read();
  };

  const edit = (patch: Partial<ProfileDraft>) => {
    const state = session.state();
    if (state.status !== 'editing') return;
    update({ draft: { ...state.draft, ...patch }, message: null, discarding: false });
  };

  /** The member left Your profile, or discarded it: it closes, with a Snackbar to show, if any. */
  const close = (snackbar: string | null = null) => session.show(closedProfile(snackbar));

  /**
   * Save: the changed fields, sent once. A reply that never arrived is not resent: the profile is
   * read again, and if it shows the change, the change was made.
   */
  const save = async (): Promise<boolean> => {
    const state = session.state(),
      changes = profileChanges(state);
    if (!profileSavable(state) || !changes) return false;
    if (!session.online()) {
      update({ message: profileNeedsConnection });
      return false;
    }
    const owner = session.generation();
    update({ status: 'saving', message: null, discarding: false });
    let answer: Profile;
    try {
      answer = learn(
        parseProfile(
          await session.request(profilePath, owner, { method: 'PATCH', body: changes }),
        ),
      );
    } catch (error) {
      if (error instanceof Superseded || !session.current(owner)) return false;
      if (!(error instanceof RequestError && error.networkFailure)) {
        update({ status: 'editing', message: saveFailure(error) });
        return false;
      }
      // Maybe made, maybe not: a read says which. It changes nothing on the server.
      let now: Profile | null = null;
      try {
        now = await fetchProfile(owner);
      } catch {
        // Still out of reach: the member decides whether to Save again.
      }
      if (!session.current(owner) || session.state().status !== 'saving') return false;
      const made =
        now !== null &&
        (changes.name === undefined || now.name === changes.name) &&
        (changes.preferredCurrency === undefined ||
          now.preferredCurrency === changes.preferredCurrency);
      if (!made) {
        update({
          status: 'editing',
          ...(now ? { saved: now } : {}),
          message: saveFailure(error),
        });
        return false;
      }
      answer = now!;
    }
    if (!session.current(owner)) return false;
    update({ saved: answer });
    close(profileSaved);
    await session.saved(answer, owner);
    return true;
  };

  /**
   * Back on Your profile: `leave` when nothing would be lost. Unsaved changes ask first; Back on
   * that question keeps editing. Nothing closes while a Save is under way.
   */
  const back = (): 'leave' | 'stay' => {
    const state = session.state();
    if (state.status === 'saving') return 'stay';
    if (state.discarding) {
      update({ discarding: false });
      return 'stay';
    }
    if (state.status === 'editing' && profileChanges(state)) {
      update({ discarding: true });
      return 'stay';
    }
    return 'leave';
  };

  /**
   * The preferred currency a new Group starts in, as the web's New Group reads it: read again
   * online, or as last known. Null when it isn't known; the form then keeps its own.
   */
  const preferredCurrency = async (owner: number): Promise<string | null> => {
    if (!session.online()) return preferred;
    try {
      return (await fetchProfile(owner)).preferredCurrency;
    } catch {
      return preferred;
    }
  };

  return {
    open,
    read,
    edit,
    save,
    back,
    close,
    keepEditing: () => update({ discarding: false }),
    dismiss: () => {
      if (session.state().snackbar !== null) update({ snackbar: null });
    },
    preferredCurrency,
    /** The preferred currency as last known this session, without a read. */
    knownPreferredCurrency: () => preferred,
    /** The session ended: nothing of it is known any more. */
    reset: () => {
      preferred = null;
    },
  };
}
