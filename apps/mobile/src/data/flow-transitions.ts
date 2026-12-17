import type { CurrencyAdminState } from './currency-admin';
import type { ExpenseEditor } from './expense-draft';
import type { GroupArchiveState } from './group-archive';
import type { GroupEditState } from './group-edit';
import type { InviteState } from './invite';
import type { InvitationAnswerStatus } from './home-invitations';
import type { SettlementState } from './settlement';
import type {
  GroupCreation,
  LeaveGroupState,
  MemberRemovalState,
  MemberRoleState,
  StepDownState,
} from './types';

type Transitions<S extends string> = Readonly<Record<S, readonly S[]>>;

// These describe the hand-written flows. Only tests enforce them; the controller remains
// their sole owner. Resets on navigation, sign-out and access loss are declared too.
export const expenseTransitions = {
  idle: ['loading', 'editing', 'resume', 'blocked'],
  loading: [
    'idle',
    'editing',
    'resume',
    'detail',
    'delete-review',
    'blocked',
    'conflict',
    'saved',
    'uncertain',
  ],
  editing: ['idle', 'loading', 'resume', 'detail', 'saving', 'uncertain', 'blocked'],
  resume: ['idle', 'loading', 'editing', 'detail', 'uncertain', 'blocked', 'saving'],
  detail: ['idle', 'loading', 'editing', 'resume', 'blocked', 'delete-review'],
  'delete-review': ['idle', 'loading', 'detail', 'saving', 'blocked'],
  saving: [
    'idle',
    'loading',
    'editing',
    'detail',
    'delete-review',
    'saved',
    'uncertain',
    'blocked',
    'conflict',
  ],
  uncertain: [
    'idle',
    'loading',
    'editing',
    'resume',
    'saving',
    'saved',
    'detail',
    'blocked',
    'conflict',
  ],
  saved: ['idle', 'loading', 'editing', 'resume', 'blocked'],
  blocked: ['idle', 'loading', 'editing', 'resume', 'detail', 'uncertain'],
  conflict: ['idle', 'loading', 'editing', 'resume', 'detail', 'blocked'],
} as const satisfies Transitions<ExpenseEditor['status']>;

export const settlementTransitions = {
  idle: ['loading', 'blocked'],
  loading: ['idle', 'ready', 'uncertain', 'blocked', 'error'],
  ready: ['idle', 'loading', 'editing', 'blocked'],
  editing: ['idle', 'loading', 'ready', 'review', 'saving', 'blocked'],
  review: ['idle', 'loading', 'ready', 'editing', 'saving', 'blocked'],
  saving: ['idle', 'ready', 'editing', 'review', 'uncertain', 'blocked'],
  uncertain: ['idle', 'loading', 'ready', 'saving', 'blocked'],
  blocked: ['idle', 'loading', 'ready', 'error'],
  error: ['idle', 'loading', 'blocked'],
} as const satisfies Transitions<SettlementState['status']>;

export const creationTransitions = {
  editing: ['saving', 'error', 'uncertain'],
  saving: ['editing', 'error', 'uncertain'],
  error: ['editing', 'saving', 'uncertain'],
  uncertain: ['editing', 'saving'],
} as const satisfies Transitions<GroupCreation['status']>;

export const leaveTransitions = {
  closed: ['checking'],
  checking: ['closed', 'confirm', 'blocked'],
  confirm: ['closed', 'checking', 'leaving'],
  leaving: ['closed', 'blocked', 'refused', 'error'],
  blocked: ['closed', 'checking'],
  refused: ['closed', 'checking', 'leaving'],
  error: ['closed', 'checking', 'leaving'],
} as const satisfies Transitions<LeaveGroupState['status']>;

/**
 * An admin's change to a member's role (#1252): sent once, never resent. A failure stays until
 * another change or leaving the page; changing → idle is also leaving the page while it is sent.
 */
export const memberRoleTransitions = {
  idle: ['changing'],
  changing: ['idle', 'failed'],
  failed: ['idle', 'changing'],
} as const satisfies Transitions<MemberRoleState['status']>;

/**
 * Remove from Group (#1253): asked first, sent once. Only the Group changing meanwhile, or a
 * failure, offers Remove again; every other refusal only closes. Leaving the page closes it.
 */
export const memberRemovalTransitions = {
  closed: ['confirm'],
  confirm: ['closed', 'removing'],
  removing: ['closed', 'refused', 'error'],
  refused: ['closed', 'removing'],
  error: ['closed', 'removing'],
} as const satisfies Transitions<MemberRemovalState['status']>;

/**
 * Step down to member (#1254): asked first, sent once. Only a failure offers it again; a refusal,
 * such as the last admin after a race, only closes. Leaving the page closes it.
 */
export const stepDownTransitions = {
  closed: ['confirm'],
  confirm: ['closed', 'stepping'],
  stepping: ['closed', 'refused', 'error'],
  refused: ['closed'],
  error: ['closed', 'stepping'],
} as const satisfies Transitions<StepDownState['status']>;

/**
 * Edit Group details (#1305): Save sends the changed fields once, never again on its own. Back
 * with unsaved edits asks first ('discard'); a failure keeps the edits ('error') for Save again;
 * losing the admin role, at a save or in a read meanwhile, leaves nothing to send ('refused').
 * Leaving the page, or the Group, closes it.
 */
export const groupEditTransitions = {
  closed: ['editing'],
  editing: ['closed', 'discard', 'saving', 'refused'],
  discard: ['closed', 'editing', 'refused'],
  saving: ['closed', 'error', 'refused'],
  refused: ['closed'],
  error: ['closed', 'editing', 'discard', 'saving', 'refused'],
} as const satisfies Transitions<GroupEditState['status']>;

/**
 * An admin's currency change (#1309): Remove asks first ('confirm'); Change opens the currency
 * sheet ('choosing'), whose choice is confirmed by name before anything is sent. Each is sent
 * once ('sending'), never again on its own. A refusal that leaves nothing to send, such as a
 * currency in use or the admin role lost, only closes; a failure ('error') keeps the choice to
 * send again, or to choose again. A read meanwhile showing the admin a member, or the Main
 * currency locked, refuses. Leaving the Currencies closes it.
 */
export const currencyAdminTransitions = {
  closed: ['confirm', 'choosing'],
  confirm: ['closed', 'choosing', 'sending', 'refused'],
  choosing: ['closed', 'confirm', 'refused'],
  sending: ['closed', 'refused', 'error'],
  refused: ['closed'],
  error: ['closed', 'choosing', 'sending', 'refused'],
} as const satisfies Transitions<CurrencyAdminState['status']>;
/**
 * The Invite sheet (#1307): Invite opens the three choices ('open'). Invite by email opens the
 * address sheet over them ('email'), and Send invitation sends it once ('sending'); a refusal or a
 * dropped request comes back to the address. Make a new link asks first ('confirm'), and its
 * confirm sends once ('renewing'); a failure comes back to the question. Back closes the top-most
 * sheet; leaving the page, or the Group, closes all of it.
 */
export const inviteTransitions = {
  closed: ['open'],
  open: ['closed', 'email', 'confirm'],
  email: ['closed', 'open', 'sending'],
  sending: ['closed', 'email'],
  confirm: ['closed', 'open', 'renewing'],
  renewing: ['closed', 'confirm'],
} as const satisfies Transitions<InviteState['status']>;

/**
 * Invitations on Home (#1308): Join or Decline sends one answer at a time ('joining',
 * 'declining'), and every outcome, an answer, a refusal, a failure or a lost reply, ends idle.
 */
export const homeInvitationTransitions = {
  idle: ['joining', 'declining'],
  joining: ['idle'],
  declining: ['idle'],
} as const satisfies Transitions<InvitationAnswerStatus>;
/**
 * Archive Group (#1311): asked first, after this phone is checked for unsaved work; sent once,
 * never again on its own. Losing the admin role, at the send or in a read meanwhile, leaves
 * nothing to send ('refused'); a failure or a dropped request offers it again ('error'). Leaving
 * the page, or the Group going, closes it.
 */
export const groupArchiveTransitions = {
  closed: ['checking'],
  checking: ['closed', 'confirm', 'blocked', 'refused'],
  confirm: ['closed', 'archiving', 'refused'],
  archiving: ['closed', 'blocked', 'refused', 'error'],
  blocked: ['closed', 'refused'],
  refused: ['closed'],
  error: ['closed', 'archiving', 'refused'],
} as const satisfies Transitions<GroupArchiveState['status']>;
/**
 * Delete a Tag (#1310): asked first, sent once by the member's tap, never again on its own. The
 * in-use refusal only closes (Archive it instead starts Archive, its own change); a Tag changed
 * meanwhile, or the last active one, is reviewed and asked again; a lost reply waits for Check
 * again or Try again. Leaving Tags, or a Tag already deleted elsewhere, closes it.
 */
export const tagDeletionTransitions = {
  closed: ['confirm', 'uncertain'],
  confirm: ['closed', 'deleting'],
  deleting: ['closed', 'confirm', 'refused', 'review', 'uncertain'],
  refused: ['closed'],
  review: ['closed', 'confirm'],
  uncertain: ['closed', 'deleting'],
} as const satisfies Transitions<import('./tag-manager').TagDeletion>;

/** Notification preferences are confirmed only by authenticated backend replies. */
export const notificationTransitions = {
  off: ['loading', 'pending', 'offline'],
  // loading → pending: a member's change during a Settings read retires that read, whose late
  // answer is then dropped, so the change's confirmed reply is the one that stands.
  loading: ['ready', 'pending', 'blocked', 'offline', 'error', 'off'],
  pending: ['ready', 'denied', 'blocked', 'offline', 'error', 'off'],
  // ready → blocked: foreground return to Settings after Android revokes permission.
  ready: ['loading', 'pending', 'offline', 'off', 'blocked'],
  // No offline → ready: only a new read (loading) or a change (pending) leaves offline (#1245).
  offline: ['loading', 'pending', 'off'],
  denied: ['loading', 'pending', 'offline', 'off'],
  // blocked → ready: foreground return to Settings after permission is granted in Android.
  blocked: ['loading', 'pending', 'offline', 'off', 'ready'],
  error: ['loading', 'pending', 'offline', 'off'],
} as const satisfies Transitions<import('./notification-controls').NotificationControls['status']>;

export const notificationOpeningTransitions = {
  idle: ['held'],
  held: ['opening', 'idle'],
  opening: ['held', 'error', 'idle'],
  error: ['opening', 'held', 'idle'],
} as const satisfies Transitions<import('./notification-alerts').NotificationOpening['status']>;

export const headerSettingsTransitions = {
  editing: ['saving', 'error'],
  saving: ['editing', 'error'],
  error: ['editing', 'saving', 'error'],
} as const;

/**
 * Your profile (#1306): read when it opens, then edited and saved. A Save is sent once; its
 * failure returns to editing with the reason, and only Save sends again. Leaving closes it.
 */
export const profileTransitions = {
  closed: ['loading'],
  loading: ['closed', 'editing', 'error'],
  error: ['closed', 'loading'],
  editing: ['closed', 'saving'],
  saving: ['closed', 'editing'],
} as const satisfies Transitions<import('./profile').ProfileState['status']>;
