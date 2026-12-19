import { headerScenesEnabled } from '../config';
import {
  readGroupHeader,
  groupHeaderSchema,
  type GroupHeader,
} from '@splitbook/shared/group-header';
import { headerChanged } from './header-settings';
import { createHeldUpdate, type HeldAdmission } from './held-update';
import type { WidgetTarget } from '@splitbook/shared/balances-widget';
import { createWidgetCopy } from './widget-copy';
import { widgetRecentGroup } from './widget-recent-request';
import {
  parseNotificationEnvelope,
  notificationAuthorized,
  notificationTaskProtected,
  emptyNotificationOpening,
  type NotificationEnvelope,
} from './notification-alerts';
import { emptyNotifications, notificationControls } from './notification-controls';
import {
  groupCurrenciesPath,
  groupRatesPath,
  tagActionsPath,
  tagActionCheckPath,
} from '@splitbook/shared/api-paths';
import { groupCurrencySettingsSchema } from '@splitbook/shared/group-currency-settings';
import { emptyTagManager, tagManager } from './tag-manager';
import { canStepDown, isGroupAdmin, removalSendable, roleComplement } from './member-roles';
import {
  closedGroupEdit,
  groupEditChanged,
  groupEditChanges,
  groupEditErrors,
  groupEditFields,
  groupEditServerErrors,
  groupEditShown,
  type GroupEditFields,
} from './group-edit';
import { closedCurrencyAdmin, currencyAdminWords, mainCurrencyChoices } from './currency-admin';
import {
  closedInvite,
  inviteEmail,
  inviteEmailError,
  inviteWords,
  liveInviteLink,
  parseCurrentInviteLink,
  parseSentInvitation,
  type InviteLink,
  type InviteState,
} from './invite';
import { createHomeInvitations, emptyInvitations, invitationsOffHome } from './home-invitations';
import { recurringNames, refusalVocabulary } from '@splitbook/shared/refusals';
import {
  closedGroupArchive,
  groupArchiveFlow,
  groupArchivedNote,
  placeGroupArchive,
} from './group-archive';
import { z } from 'zod';
import type { MemberRole } from '@splitbook/shared/types';
import { createAssistants, emptyAssistants } from './assistants';
import { closedProfile, createProfile, type Profile, type ProfileDraft } from './profile';
import { tagManagement, tagRead, unresolvedTagRecord, type TagRead } from './tag-management';
import { createReviewRun } from './review-run';
import { DRAFT_GROUP_LIMIT_MESSAGE } from '@splitbook/shared/validators/expense-draft';
import {
  createToReviewQueries,
  draftRequestRecoveries,
  emptyToReview,
  finishLaterOffline,
  mobileToReview,
} from './to-review';
import {
  emptySharedDraftCollection,
  refetchDraftCollection,
  sharedDraftCollection,
} from './shared-draft-collection';
import { draftForExpenseEntry } from '@splitbook/shared/expense-entry-draft';
import { draftCollectionClient } from '@splitbook/shared/draft-collection-client';
import { focusManager, onlineManager, QueryClient, QueryObserver } from '@tanstack/query-core';
import { savedCopyBudget } from './saved-copy-budget';
import { createSpendingQueries } from './spending-queries';
import { savedCopyRetirement } from './saved-copy-retirement';
import { inScope, queryOwner, replaceScopedQueries } from './query-owner';
import { readProvenance } from './read-provenance';
import {
  connectedAssistantsKey,
  expensePageKey,
  groupKey,
  groupBalancesKey,
  groupsKey,
  homeBalancesKey,
  queryKeyPath,
  tagActionsKey,
  type QueryKey,
} from '@splitbook/shared/query-keys';
import { activityExpenseId, emptyActivity, emptyExpenseHistory } from './activity';
import {
  crossCurrencyPaymentFields,
  editCrossCurrencyEntry,
  parseRateSuggestionResponse,
  readCrossCurrencyEntry,
  startCrossCurrencyEntry,
  suggestedRateText,
  type CrossCurrencyField,
  type PaymentCurrencies,
  type PaymentRateState,
} from '@splitbook/shared/cross-currency-payment';
import { getCurrencyPrecision } from '@splitbook/shared/currency';
import {
  batchBody,
  emptySettlement,
  enterRateOrPaid,
  isBatchBody,
  parseRecordedBatch,
  settleAllWaiting,
  parseRecordedSettlement,
  parseSettlementAttempt,
  settlementBody,
  settlementCorrectionSummary,
  settlementFields,
  recordNeedsConnection,
  recordWhileOffline,
  recordWaitsForRate,
  validateSettlementDraft,
  type PendingPayment,
  type SettlementChoice,
  type SettlementDraft,
  type SettlementField,
} from './settlement';
import { canRecordSettlement } from '@splitbook/shared/settlement-authorization';
import {
  readSettleAll,
  settleAllDebtsBetween,
  settleAllPayCurrencies,
} from '@splitbook/shared/settle-all';
import { paymentBalances, paymentPreview } from './payment-balances';
import {
  assertSettlementMembers,
  assertSettlementAuthorization,
} from '@splitbook/shared/expense-validation';
import {
  canEditExpense,
  parseExpenseRecord,
  UnsupportedCurrencyExpenseError,
  type ExpenseRecord,
} from './expense-record';
import {
  parseAmountMinor,
  MoneyValidationError,
  toMajorAmount,
} from '@splitbook/shared/exact-money';
import {
  emptyExpenseEditor,
  emptyExpenseValidation,
  draftFromExpense,
  buildExpenseBody,
  buildExpensePatch,
  closesToRecord,
  expenseCorrectionSummary,
  expenseContextPending,
  expenseDraftChanged,
  expenseTagPending,
  expenseCurrencyPending,
  expenseFields,
  parseCreatedExpenseId,
  parseExpenseContext,
  parseStoredExpenseDraft,
  previewExpense,
  recordKeepsEdit,
  refusedRetryNotice,
  rebaseExpenseDraft,
  sameExpenseDraft,
  savedAsSent,
  validateExpenseDraft,
  visibleExpenseErrors,
  type ExpenseContext,
  type ExpenseDraft,
  type ExpenseDraftStore,
  type ExpenseEditor,
  type ExpenseField,
  type ExpenseMutation,
  type ExpenseValidation,
} from './expense-draft';
import { decodeStoredSession, encodeStoredSession } from './cookies';
import { emptyFormValidation, rejectFields, touchField } from './field-feedback';
import {
  groupCorrectionSummary,
  groupFields,
  parseGroupCreation,
  validateGroupDraft,
  type GroupField,
} from './group-draft';
import { createGroupSchema } from '@splitbook/shared/validators/group';
import { getCurrency } from '@splitbook/shared/currency';
import { getGroupTheme } from '@splitbook/shared/group-themes';
import { monthKeyInZone } from '@splitbook/shared/zoned-calendar';
import { widgetRecentCopy } from './widget-recent-copy';
import { phoneClock, phoneDay, phoneMonth } from './phone-clock';
import {
  groupCurrencies,
  normaliseExtraCurrencies,
  startingExpenseCurrency,
} from '@splitbook/shared/group-currencies';
import { expenseMonthRange } from '@splitbook/shared/expense-day';

import {
  objectId,
  parseCreatedGroup,
  parseGroup,
  parseInvitationPreview,
  parseInviteLink,
  parseJoinedGroup,
  parseLeftGroup,
  parseSession,
  parseSignIn,
} from './dto';
import { parseInvitationLink, parseToReviewLink } from './invitation-links';
import { parseGroupBalances } from './financial-dto';
import { createHomeQueries, draftSummaries, emptyHome } from './home-queries';
import { savedReadFreshness, STALE, type Envelope } from './saved-read-engine';
import { createGroupQueries, emptyExpenses, savedGroupShown, type Step } from './group-queries';
import { createExpenseQueries } from './expense-queries';
import { createActivityQueries } from './activity-queries';
import { untrustedCopies } from './untrusted-copies';
import { lostGroupRecords, financialCleanupMessage } from './lost-group-records';
import {
  createTransport,
  expiredMessage,
  RequestError,
  storageMessage,
  groupRefused,
  groupArchived,
  singleFlight,
  Superseded,
  type RequestOptions,
} from './transport';
import type {
  AccountStorageLease,
  GroupCreation,
  GroupDestination,
  GroupDraft,
  GroupFinancialState,
  GroupReturnContext,
  ScrollAnchor,
  GroupSnackbar,
  KeptDraft,
  LeaveGroupState,
  MemberRemovalState,
  MemberRoleState,
  MobileGroup,
  StepDownState,
  MobileConfig,
  MobileDependencies,
  MobileSnapshot,
  PersonaId,
  Route,
} from './types';
import { PRODUCT_NAME } from '../product';
import { SEPARATOR } from '@splitbook/shared/separator';

export { currentMonthKey, shiftMonthKey } from '@splitbook/shared/date';

/**
 * The initial display freshness policy (#103): a read verified this recently is shown
 * again without another request. Adjust it per controller with `displayFreshnessMs`.
 */
export const DISPLAY_FRESHNESS_MS = 30_000;

/** What a map of scopes holds for this read's scope. */
const scoped = (map: Map<string, number>, key: QueryKey) =>
  Math.max(-Infinity, ...[...map].filter(([scope]) => inScope(scope)(key)).map(([, time]) => time));

/**
 * A confirmed change's message (#219): `snackbar` as the change confirmed it, with the saved row
 * to highlight; `shown`, as it shows now; and `change`, the change's count once the Group's view
 * knows of it, which a read must begin after to show the saved row as saved.
 */
interface Confirmation {
  snackbar: GroupSnackbar;
  subject: 'Expenses' | 'Balances';
  shown: GroupSnackbar;
  change: number;
}

/** The view on screen, which a pull or an automatic refresh belongs to. */
export function shownView({
  screen,
  detail,
  destination,
}: Pick<MobileSnapshot, 'screen' | 'detail' | 'destination'>) {
  return screen === 'group' ? `group:${detail.id}:${destination}` : screen;
}

/** The open Group: as read, or from the saved Groups list until it has been. */
export function shownGroup({ detail, groups }: Pick<MobileSnapshot, 'detail' | 'groups'>) {
  return detail.data ?? groups.data.find((group) => group.id === detail.id) ?? null;
}

function emptyFinancial(): GroupFinancialState {
  return {
    groupId: null,
    month: null,
    expenses: emptyExpenses(),
    balances: { status: 'idle', data: null, message: null, refreshedAt: null, stale: false },
  };
}

/** Home, where every session starts and ends. */
const home: Route = { screen: 'groups' };
type GroupRoute = Extract<Route, { screen: 'group' }>;

/** Marks a fresh session's snapshot (`cleanSnapshot`), which only the route's writer publishes. */
declare const freshSession: unique symbol;
/** The snapshot's fields that the route decides. */
type RouteFields = 'screen' | 'destination' | 'restoreScroll';
/** A fresh session's snapshot: Home, with nothing of any account. */
export type FreshSnapshot = MobileSnapshot & { readonly [freshSession]?: true };
/**
 * What the controller publishes, other than through the route's writer: never the screen, a
 * Group's destination or the scroll a return asks for, which come from the route (ADR 0006,
 * M8-2), and never a fresh session, which `cleanHome` publishes. Passing one fails typecheck.
 */
export type Unrouted = Omit<MobileSnapshot, RouteFields> & { readonly [freshSession]?: never };

/** No Group shown: Home's, and every fresh session's. */
function noGroup(): MobileSnapshot['detail'] {
  return { status: 'idle', id: null, data: null, message: null, refreshedAt: null };
}

const unrestorableMessage = 'Your saved session could not be restored. Please sign in again.';
const keptUntilConfirmedMessage = 'Your saved data is kept. Connect once to confirm your session.';
const disabledMessage = 'Development persona sign-in is disabled in this build.';
/** Shown with Try again and Continue while the server hasn't confirmed revoking a session. */
const unconfirmedSignOut =
  'This device is signed out, but the server didn’t confirm that the session ended. Try again, or continue signed out.';

class AccountCleanupError extends Error {
  constructor() {
    super('Could not remove this account from the device. Try signing out again.');
  }
}
/** This device's storage blocks the action. The message is safe to show; raw errors never are. */
class DeviceStorageError extends Error {}
const recoveryStorageMissing =
  'Payments need this device to keep a recovery copy of each submission, and that storage isn’t available right now. Try again, or sign out and back in.';
const recoveryStorageUnreadable =
  'Couldn’t read this device’s payment recovery records, so payments can’t be recorded right now. Any unresolved payment is kept. Try again, or restart the app.';
const rejectionMessages: Record<string, string> = {
  INVALID_TAG: 'Choose an active Tag in this Group. Your entries are kept.',
  INVALID_MEMBERS: 'Review the payer and participants: Group membership changed.',
  CURRENCY_MISMATCH: 'This Group’s currencies changed. Review the currency before saving.',
  VALIDATION_ERROR: 'Check the amount, description, date, and participants before saving.',
  INVALID_MONEY_PRECISION: 'Check the amount’s decimal places for this currency.',
};

function expenseRejectionMessage(error: unknown) {
  if (!(error instanceof RequestError) || error.status !== 422 || !error.code) return undefined;
  const fallback = rejectionMessages[error.code];
  // This money refusal is member-facing copy; retain the server's currency-specific precision.
  return error.code === 'INVALID_MONEY_PRECISION' ? error.serverMessage || fallback : fallback;
}

/**
 * A retry the server definitely refused. Its first try may still be recorded, so the save is kept
 * until the member discards it on purpose. 401 is the session's, 403 and 404 mean lost access,
 * and 408 and 429 pass.
 */
function refusesRetry(error: unknown) {
  return (
    error instanceof RequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    ![401, 403, 404, 408, 429].includes(error.status)
  );
}

/** Human copy only: parser and schema errors are never shown to members. */
/** An archived Group's refusal (#578): nothing was recorded, and nothing more can be. */
function refusedAsArchived(error: unknown): error is RequestError {
  return error instanceof RequestError && error.code === 'GROUP_ARCHIVED';
}

function expenseFailureMessage(error: unknown, fallback: string) {
  if (error instanceof RequestError || error instanceof MoneyValidationError) return error.message;
  return (error instanceof Error && rejectionMessages[error.message]) || fallback;
}

/** A draft's typed amount, when it is a valid positive amount in its currency. */
function enteredAmount(amount: string, currency: string) {
  try {
    const minor = parseAmountMinor(amount, currency);
    return minor > 0 ? toMajorAmount(minor, currency) : null;
  } catch {
    return null;
  }
}

function closedLeave(): LeaveGroupState {
  return { groupId: null, status: 'closed', code: null, message: null, draft: false, check: null };
}

/** What's said when a member is no longer listed in the Group the page shows. */
const noLongerInGroup = (name: string) => `${name} is no longer in this Group`;
/** An admin's change refused (403) once the Group read after it shows they're a member now. */
const noLongerAdmin = (groupName: string) => `You’re no longer an admin of ${groupName}.`;
/** Edit Group details once its admin is a member now (#1305): nothing more can be saved. */
const groupEditRefusedWords = (groupName: string) =>
  `${noLongerAdmin(groupName)} Your changes weren’t saved.`;
/** Members' Snackbar after Edit Group details saved (#1305). */
export const groupDetailsSaved = 'Group details saved';
/** Members' Snackbar, which a role change and a removal share (#1253). */
const confirmedOnMembers = (
  groupId: string,
  userId: string,
  name: string,
  done: string,
): MemberRoleState => ({ ...idleMemberRole(), groupId, userId, name, done });
/** The Step down sheet closed: nothing asked or under way (#1254). */
function closedStepDown(): StepDownState {
  return { groupId: null, status: 'closed', message: null };
}
/**
 * A member write's refusal in words (#1252–#1254): a read showing the admin a member explains it,
 * whatever its code; otherwise the server's words for a 409, or `fallback`.
 */
function writeRefusalWords(failure: unknown, lostAdminIn: string | null, fallback: string) {
  if (lostAdminIn) return noLongerAdmin(lostAdminIn);
  const server =
    failure instanceof RequestError && failure.status === 409
      ? failure.serverMessage?.trim()
      : null;
  return server || fallback;
}
/** The Remove sheet closed: nothing asked or under way (#1253). */
function closedRemoval(): MemberRemovalState {
  return {
    groupId: null,
    userId: null,
    name: null,
    status: 'closed',
    code: null,
    message: null,
    check: null,
  };
}
const brokenRecurringExpenses = z.object({
  recurringExpenses: z.array(z.object({ description: z.string() })).min(1),
});
/**
 * A broken recurring Expense that still includes the member, in Android's own sentence: it is
 * fixed on the web, since Android can't repair a recurring Expense (#1253, as for leaving, #877).
 * It names the Expenses the refusal lists, as the server's sentence does.
 */
/**
 * How the Remove sheet explains a removal that wasn't made (#1253): the server's refusals in its
 * words, but a broken recurring Expense in Android's; a lost admin role, named for the Group; any
 * other failure, with Remove kept to try again.
 */
function removalRefusal(
  failure: unknown,
  name: string,
  lostAdminIn: string | null,
): Pick<MemberRemovalState, 'status' | 'code' | 'message' | 'check'> {
  // A read showing the admin a member explains it, whatever the refusal (#1253 review).
  if (lostAdminIn)
    return {
      status: 'refused',
      code: 'FORBIDDEN',
      message: noLongerAdmin(lostAdminIn),
      check: null,
    };
  const refused = failure instanceof RequestError && failure.status === 409 ? failure : null;
  const code = refused?.code ?? null,
    server = refused?.serverMessage?.trim() || null;
  if (code === 'OPEN_BALANCE')
    return {
      status: 'refused',
      code,
      message: server ?? `${name} isn’t settled up in this Group. Settle up before removing them.`,
      check: 'balances',
    };
  if (code === 'RECURRING_EXPENSE_PROBLEM')
    return {
      status: 'refused',
      code,
      message: removalRecurringWords(refused?.details, name),
      check: 'web',
    };
  if (code && server) return { status: 'refused', code, message: server, check: null };
  return {
    status: 'error',
    code: null,
    message: writeRefusalWords(failure, null, `Couldn’t remove ${name}. Try again.`),
    check: null,
  };
}
function removalRecurringWords(details: unknown, name: string) {
  const named = brokenRecurringExpenses.safeParse(details);
  if (!named.success)
    return `A recurring Expense still includes ${name}. Remove them from it on the web before removing them from the Group.`;
  const expenses = named.data.recurringExpenses,
    many = expenses.length > 1;
  return `${recurringNames(expenses)} still ${many ? 'include' : 'includes'} ${name}. Remove them from ${many ? 'each' : 'it'} on the web before removing them from the Group.`;
}
/** No role change under way, failed or confirmed (#1252). */
function idleMemberRole(): MemberRoleState {
  return {
    groupId: null,
    userId: null,
    name: null,
    role: null,
    status: 'idle',
    message: null,
    done: null,
  };
}

/** The server's refusals to let a member leave, with fallbacks for its own words. */
const leaveRefusals: Record<string, string> = {
  OPEN_BALANCE: 'Settle up before you leave this Group.',
  // Android makes admins since #1252: Choose an admin shows the list (#1254).
  LAST_ADMIN: 'Make someone else an admin before you leave.',
  LEAVE_CONFLICT: 'This Group changed while you were leaving. Try again.',
  // #257: the server's words name the recurring Expense, in its problem state, that includes them.
  RECURRING_EXPENSE_PROBLEM:
    'A recurring Expense still includes you. Ask an admin to remove you from it, then leave.',
  GROUP_DELETION_CONFIRMATION_REQUIRED:
    'Leaving will permanently delete this Group and its history. Confirm deletion to continue.',
  GROUP_DELETION_UNAVAILABLE:
    'Permanent Group deletion is unavailable here. You are still a member; no history was deleted.',
};
/**
 * A refusal in the server's words, except where they send the member to what Android can't do
 * (#877): an admin whose recurring Expense still includes them is told to remove themselves from
 * it on the web. The last admin reads the server's words since #1254, as Android makes admins.
 */
function leaveRefusalWords(code: string, server: string | null): string {
  const words = server?.trim();
  if (!words) return leaveRefusals[code];
  return code === 'RECURRING_EXPENSE_PROBLEM'
    ? words.replace(
        /Remove yourself from (it|them), then leave\.$/,
        'Remove yourself from $1 on the web, then leave.',
      )
    : words;
}
const unconfirmedSaveBeforeLeaving =
  'An Expense save in this Group isn’t confirmed yet. Check it on Expenses first: it may already be recorded and change your balance.';
const unconfirmedPaymentBeforeLeaving =
  'A payment in this Group isn’t confirmed yet. Check it on Balances first: it may already be recorded and change your balance.';
/** An Expense opened offline that this phone keeps no copy of (#332's words, #220). */
const expenseNotOnPhone = 'This Expense isn’t saved on this phone. Connect to load it.';
const keptWorkUnreadable =
  'Couldn’t check this device for drafts or unconfirmed saves in this Group, so you haven’t left. Close this and try again.';

function cleanSnapshot(auth: MobileSnapshot['auth']): FreshSnapshot {
  return {
    auth,
    notifications: emptyNotifications(),
    notificationOpening: emptyNotificationOpening(),
    heldNotification: null,
    heldNotificationNotice: null,
    heldNotificationSource: null,
    sharedDraftCollection: emptySharedDraftCollection(),
    assistants: emptyAssistants(),
    profile: closedProfile(),
    spending: { enabled: false, today: null, current: null, screen: null },
    tagManager: emptyTagManager(),
    currencyAdd: { groupId: null, status: 'idle', message: null },
    headerSettings: null,
    currenciesOpenFor: null,
    groupCurrencies: {
      groupId: null,
      status: 'idle',
      data: null,
      message: null,
      refreshedAt: null,
    },
    currencyAdmin: closedCurrencyAdmin(),
    tagsOpenFor: null,
    toReview: emptyToReview(),
    offline: { active: false, refreshedAt: null, message: null },
    pull: null,
    automatic: null,
    screen: 'groups',
    destination: 'expenses',
    expense: emptyExpenseEditor(),
    restoreScroll: null,
    snackbar: null,
    homeSnackbar: null,
    leave: closedLeave(),
    memberRole: idleMemberRole(),
    memberRemoval: closedRemoval(),
    stepDown: closedStepDown(),
    groupEdit: closedGroupEdit(),
    invite: closedInvite(),
    homeInvitations: emptyInvitations(),
    groupArchive: closedGroupArchive(),
    settlement: emptySettlement(),
    pendingPayment: null,
    keptDraft: null,
    activity: emptyActivity(),
    home: emptyHome(),
    drafts: [],
    financial: emptyFinancial(),
    creation: {
      draft: {
        name: '',
        description: '',
        category: 'trip',
        defaultCurrency: 'INR',
        extraCurrencies: [],
        startDate: '',
        endDate: '',
      },
      status: 'editing',
      message: null,
      validation: emptyFormValidation(),
      attempt: null,
    },
    invitation: { code: null, status: 'idle', preview: null, message: null },
    share: { status: 'idle', url: null, message: null },
    groups: { status: 'idle', data: [], message: null, loaded: false },
    detail: noGroup(),
  };
}

function origin(value: string): string {
  const parsed = new URL(value);
  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== '/'
  ) {
    throw new Error('Configure an HTTP(S) backend origin without a path or credentials.');
  }
  return parsed.origin;
}

/** A payment whose response was lost: it may be recorded, and only an explicit retry sends it. */
const unconfirmedPayment =
  'This payment may already be recorded. Retry sends the same record, so it can’t be counted twice.';
/** A Group submission whose reply never arrived: it may exist, and only an explicit retry sends it. */
const unconfirmedGroup =
  'The Group may have been created. Check your Groups before creating another.';
/** Group creation sends nothing it couldn't store first. */
const groupNotStored =
  'This device couldn’t keep a recovery copy of the Group, so nothing was sent. Your details are kept. Try again.';
/** A stored Group submission this version can't read: it can't be resent, only discarded. */
const groupUnreadable =
  'A saved Group submission on this device can’t be read, so nothing was sent. Discard this form to continue.';
/** Another suggestion was chosen while a payment is unconfirmed: one payment at a time. */
const earlierPayment = 'This earlier payment isn’t confirmed yet, so it comes first.';
/** Only suggested payments are recorded, so one that's gone from the latest balances isn't. */
const suggestionChanged =
  'This suggested payment has changed. Close this to see the latest balances.';
/** The sheet's check found another amount than Balances showed: it says so, never silently. */
const suggestionMoved =
  'The suggested amount changed since Balances showed it. Check the amount, then record it.';

/**
 * Session transport and Group/financial reads. Secure credential
 * persistence is injected by the native runtime. It never imports React or a
 * native SDK, and it never treats a raw Better Auth token as a signed cookie.
 */
export function createMobileController(config: MobileConfig, dependencies: MobileDependencies) {
  const apiBase = origin(config.apiBaseUrl);
  const authOrigin = origin(config.authOrigin);
  const inviteOrigin = origin(config.inviteOrigin ?? config.authOrigin);
  const secureTransport = apiBase.startsWith('https:');
  const googleEnabled = Boolean(
    config.googleWebClientId && secureTransport && authOrigin === apiBase,
  );
  /**
   * The Google sign-in under way: its session's generation, and whether the OS account chooser
   * is open. Another waits while the chooser is open and while this one is current. Once
   * replaced, it finishes its reply, and any revoke, without holding up the next.
   */
  let googleAttempt: { owner: number; choosing: boolean } | null = null;
  const persistentDrafts = process.env.EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED === 'true';
  let pendingReviewGroup: string | null = null;
  const now = dependencies.now ?? Date.now;
  const listeners = new Set<() => void>();
  /**
   * Observers outside the query modules: a Tag watch and an open Draft collection. Retiring their
   * queries moves each to its successor, which reads again (#865).
   */
  const observerRebinders = new Set<() => void>();
  /**
   * Groups with a Tag change kept on this device that is neither confirmed nor refused: their
   * Tags are shown but never saved (#638). Seeded at each start from the kept changes, then kept
   * up to date as the Tag client reads, stores and removes them.
   */
  const unconfirmedTags = new Set<string>();
  let snapshot: MobileSnapshot = cleanSnapshot({ status: 'restoring', user: null, message: null });
  let cookie: string | null = null;
  /**
   * The account `get-session` confirmed `cookie` for, stored beside it. Null while unverified: a
   * cookie from a sign-in reply, or one saved before accounts were recorded.
   */
  let cookieAccount: string | null = null;
  let generation = 0;
  let settlementRequest = 0;
  /** The Record payment sheet's latest look-up of a suggested rate (#728): older answers wait. */
  let rateRequest = 0;
  /**
   * The Record payment sheet whose check couldn't reach Splitbook: the internet's return checks
   * again (#685). It lasts for that visit of the sheet, since each visit is a new route.
   */
  let settlementUnreachable: Route | null = null;
  /**
   * The Expense that couldn't open because Splitbook was out of reach and nothing of it is saved on
   * this phone: the connection's return opens it again (#694). It lasts for that visit, as above.
   */
  let expenseUnreachable: Route | null = null;
  let pendingRequest = 0;
  let keptDraftRequest = 0;
  /**
   * The Groups the latest verified Groups list holds (null until one is read this session), and
   * those it left out. Saved copies are kept only for listed Groups and ones added since.
   */
  let listedGroups: Set<string> | null = null;
  let unlistedGroups = new Set<string>();
  /** Where the member is (ADR 0006, M8-2). Only `navigate` changes it. */
  let route: Route = home;
  /** The latest return's request to scroll back (`restoreScroll`); the next return asks anew. */
  let scrollRequests = 0;
  /**
   * A confirmed change's message while it shows (`shown`), which says so from the moment the change
   * is confirmed; `confirmed` keeps it true to the Group's view as its reads land (#219).
   */
  let confirmation: Confirmation | null = null;
  /** Each Group's latest confirmed change, which a highlight after it compares reads with. */
  const ledgerChanges = new Map<string, number>();
  let offlineSession = false;
  const freshness = dependencies.displayFreshnessMs ?? DISPLAY_FRESHNESS_MS;
  /** A saved copy or a timestamp ahead of this device’s clock is never fresh (ADR 0006). */
  const staleTime = (query: { state: { data?: unknown; dataUpdatedAt: number } }) =>
    savedReadFreshness(query, freshness, { source: 'unless-saved' });
  /**
   * The one owner of this controller's display reads (ADR 0006, M1-1): it fetches, joins and
   * keeps every server response a view shows, under the shared query keys (#210). No automatic
   * retries, so a failed read falls back to the saved copy at once; structural sharing on; fresh
   * for the display freshness window on TanStack's own clock, `Date.now`; never paused (M1-4,
   * M1-6). A read stays until a change, a denial or the session's end removes it.
   */
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        structuralSharing: true,
        staleTime,
        networkMode: 'always',
        // Never paused, yet a reconnect still reads again what a screen observes (M1-4).
        refetchOnReconnect: true,
        gcTime: Infinity,
      },
    },
  });
  const provenance = readProvenance(queryClient);
  /**
   * Scopes whose saved copies a change, a denial or a Groups list made obsolete but this device
   * could not remove, with when: never shown again, and deleted at the next start (#212).
   */
  const untrusted = untrustedCopies(dependencies);
  const financialCleanup = lostGroupRecords(dependencies);
  let storeQueue: Promise<unknown> = Promise.resolve();
  let cleanupRequired = false;
  let accountCleanupRequired = false;
  let accountQueue: Promise<unknown> = Promise.resolve();
  let cleanupMarkerQueue: Promise<unknown> = Promise.resolve();
  let cleanupSequence = 0;
  /**
   * A session cookie this device has given up but the server hasn't confirmed revoking. It is
   * only ever sent to `/api/auth/sign-out`, survives a new generation, and goes once the server
   * confirms, on Continue, or after sign-in has sent it once.
   */
  let revoking: string | null = null;
  /**
   * The pending sign-out has already cleared the saved invitation, so a retry keeps one opened
   * since, for whoever signs in next. Kept in the sign-out record too, for a restart.
   */
  let invitationCleared = false;
  let pendingCode: string | null = null;
  let pendingLoaded = false;
  let creationRecovery: { ownerId: string; creation: GroupCreation } | null = null;
  let pendingQueue: Promise<unknown> = Promise.resolve();
  /** Only the newest incoming link may open a screen; invalid links retain the pending code. */
  let invitationOpening = 0;
  /** Pulls and automatic refreshes still running, by the view each started on; newest last. */
  let running: Record<'pull' | 'automatic', string[]> = { pull: [], automatic: [] };

  const savePending = (code: string | null) => {
    pendingLoaded = true;
    pendingCode = code;
    const operation = pendingQueue
      .catch(() => undefined)
      .then(() =>
        code ? dependencies.pendingInvitation?.save(code) : dependencies.pendingInvitation?.clear(),
      );
    pendingQueue = operation;
    return operation;
  };

  const loadPending = async () => {
    await pendingQueue.catch(() => undefined);
    if (pendingLoaded) return;
    const code = await dependencies.pendingInvitation?.load();
    if (pendingLoaded) return;
    pendingLoaded = true;
    pendingCode = code && /^[a-f\d]{8}$/.test(code) ? code : null;
    if (code && !pendingCode) await savePending(null);
  };

  /**
   * The screen and its parameters come from the route: a Group's destination and the scroll
   * position a return asks for, and on Home no Group. Elsewhere the destination stays the last.
   */
  const placed = (next: Unrouted): MobileSnapshot => {
    const at = route,
      given: Partial<MobileSnapshot> = next;
    return {
      ...next,
      screen: at.screen,
      destination:
        at.screen === 'group' ? at.destination : (given.destination ?? snapshot.destination),
      restoreScroll: at.screen === 'group' ? at.restoreScroll : null,
      detail: at.screen === 'groups' && next.detail.id !== null ? noGroup() : next.detail,
    };
  };
  /**
   * A confirmed change's message as the Group's view now stands (#219). It says what couldn't be
   * updated only while its read after the change failed (offline too): never for a read that
   * didn't run, and no longer once one lands. It highlights the saved row only on a list read
   * after the change: never the row as it was, or while it is read again.
   */
  const confirmed = (next: MobileSnapshot, made: Confirmation) => {
    const { groupId, message, viewMonth, expenseId } = made.snackbar,
      { financial } = next,
      { expenses, balances } = financial;
    const read = groupQueries.listedSince(groupId, financial, made.change);
    const stale =
      made.subject === 'Expenses' && !read && expenses.status === 'error'
        ? 'Expenses'
        : balances.changed && balances.status === 'error'
          ? 'Balances'
          : null;
    const listed = read && !!expenseId && expenses.data.some(({ id }) => id === expenseId);
    const shown: GroupSnackbar = {
      groupId,
      message: stale ? `${message}. ${stale} couldn’t be updated yet — pull to refresh.` : message,
      viewMonth,
      ...(listed ? { expenseId } : {}),
    };
    // Unchanged, it stays the same message, so nothing shows anew.
    const before = made.shown;
    if (before.message !== shown.message || before.expenseId !== shown.expenseId)
      made.shown = shown;
    return made.shown;
  };
  const publish = (unrouted: Unrouted) => {
    let next = activityQueries.project(
      expenseQueries.project(
        groupQueries.project(spendingQueries.project(homeQueries.project(placed(unrouted)))),
      ),
    );
    // Return feedback belongs to the Group view it was made for; leaving that view ends it.
    const showing = (groupId: string) => next.screen === 'group' && next.detail.id === groupId;
    if (
      next.toReview.run &&
      (next.screen !== snapshot.screen ||
        next.detail.id !== snapshot.detail.id ||
        next.auth.user?.id !== snapshot.auth.user?.id)
    )
      next = { ...next, toReview: { ...next.toReview, run: null } };
    if (next.snackbar && !showing(next.snackbar.groupId)) next = { ...next, snackbar: null };
    // A confirmed change's message ends once another replaces it, or it is dismissed or left.
    if (confirmation && next.snackbar !== confirmation.shown) confirmation = null;
    if (confirmation) next = { ...next, snackbar: confirmed(next, confirmation) };
    // Likewise Home's, and the Leave Group sheet belongs to Members and Group details.
    if (next.homeSnackbar && next.screen !== 'groups') next = { ...next, homeSnackbar: null };
    // Your profile, and its Snackbar, belong to Account: leaving Settings ends them (#1306).
    if (
      !['settings', 'profile'].includes(next.screen) &&
      (next.profile.status !== 'closed' || next.profile.snackbar !== null)
    )
      next = { ...next, profile: closedProfile() };
    next = invitationsOffHome(next);
    if (next.leave.status !== 'closed' && next.screen !== 'members')
      next = { ...next, leave: closedLeave() };
    // A role change's progress, failure and Snackbar belong to the Members page they were made on.
    // A change still being made stays shown, so a later visit sees it under way (#1253 review).
    if (
      (next.memberRole.status === 'failed' || next.memberRole.done !== null) &&
      (next.screen !== 'members' || next.detail.id !== next.memberRole.groupId)
    )
      next = { ...next, memberRole: idleMemberRole() };
    // So does the Remove sheet.
    if (
      next.memberRemoval.status !== 'closed' &&
      (next.screen !== 'members' || next.detail.id !== next.memberRemoval.groupId)
    )
      next = { ...next, memberRemoval: closedRemoval() };
    // And Step down's, which a read also closes while it waits for the admin once there is
    // nothing left to ask: they're no longer an admin, or no other admin would stay (#1254).
    if (
      next.stepDown.status !== 'closed' &&
      (next.screen !== 'members' || next.detail.id !== next.stepDown.groupId)
    )
      next = { ...next, stepDown: closedStepDown() };
    // Edit Group details belongs to its Group's Members page, and so does its Snackbar (#1305).
    if (
      next.groupEdit.groupId &&
      (next.screen !== 'members' ||
        next.detail.id !== next.groupEdit.groupId ||
        next.detail.status === 'denied')
    )
      next = { ...next, groupEdit: closedGroupEdit() };
    // The Invite sheet and its Snackbar belong to the page it opened over, for its Group (#1307).
    if (
      next.invite.groupId &&
      (next.screen !== next.invite.screen ||
        next.detail.id !== next.invite.groupId ||
        next.detail.status === 'denied')
    )
      next = { ...next, invite: closedInvite() };
    // Archive Group's confirm belongs to its Group's Members page too (#1311).
    next = placeGroupArchive(next);
    // A read meanwhile showing the admin a member leaves nothing to save: it says so (#1305).
    const editing = next.groupEdit,
      readForEdit = next.detail.data;
    if (
      ['editing', 'discard', 'error'].includes(editing.status) &&
      readForEdit?.id === editing.groupId &&
      !isGroupAdmin(readForEdit, next.auth.user?.id)
    )
      next = {
        ...next,
        groupEdit: {
          ...editing,
          status: 'refused',
          message: groupEditRefusedWords(readForEdit.name),
        },
      };
    const readForStepDown = next.detail.data;
    if (
      (next.stepDown.status === 'confirm' || next.stepDown.status === 'error') &&
      readForStepDown?.id === next.stepDown.groupId &&
      !canStepDown(readForStepDown, next.auth.user?.id)
    ) {
      const self = next.auth.user?.id;
      // A step-down whose reply was lost, shown made by this read (#1262).
      const madeEarlier =
        !!self &&
        stepDownLostFor(readForStepDown.id) &&
        readForStepDown.members.find((member) => member.user.id === self)?.role === 'member';
      if (madeEarlier) stepDownUnconfirmed = null;
      next = {
        ...next,
        stepDown: closedStepDown(),
        ...(madeEarlier && self && next.memberRole.status !== 'changing'
          ? {
              memberRole: confirmedOnMembers(
                readForStepDown.id,
                self,
                readForStepDown.members.find((member) => member.user.id === self)?.user.name ?? '',
                `You’re now a member of ${readForStepDown.name}`,
              ),
            }
          : {}),
      };
    }
    // A read meanwhile closes a Remove sheet with nothing left to ask (MembersRolesNotes): its
    // member is no longer listed, which a Snackbar says, or, while it waits for you, you're no
    // longer an admin (user story 22).
    const asking = next.memberRemoval,
      read = asking.status === 'removing' ? null : next.detail.data;
    if (asking.status !== 'closed' && asking.userId && asking.name && read?.id === asking.groupId) {
      const listed = read.members.some((member) => member.user.id === asking.userId);
      // A refusal on show stays: losing admin may be what it explains.
      const waiting = asking.status === 'confirm' || asking.status === 'error';
      if (!listed || (waiting && !isGroupAdmin(read, next.auth.user?.id)))
        next = {
          ...next,
          memberRemoval: closedRemoval(),
          ...(!listed && next.memberRole.status !== 'changing'
            ? {
                memberRole: confirmedOnMembers(
                  read.id,
                  asking.userId,
                  asking.name,
                  noLongerInGroup(asking.name),
                ),
              }
            : {}),
        };
    }
    if (
      next.toReview.groupId &&
      (next.screen !== 'group' || next.detail.id !== next.toReview.groupId)
    )
      next = { ...next, toReview: { ...next.toReview, groupId: null } };
    // Likewise a Group's Tags, which close with its view or the member's access to it.
    if (
      next.tagsOpenFor &&
      (next.screen !== 'group' ||
        next.detail.id !== next.tagsOpenFor ||
        next.detail.status === 'denied')
    )
      next = { ...next, tagsOpenFor: null };
    // And its Currencies (#722).
    if (
      next.currenciesOpenFor &&
      (next.screen !== 'group' ||
        next.detail.id !== next.currenciesOpenFor ||
        next.detail.status === 'denied')
    )
      next = { ...next, currenciesOpenFor: null };
    // An admin's currency change, and its Snackbar, belong to the Currencies they were made on
    // (#1309). A read meanwhile showing the admin a member, or the Main currency locked, leaves
    // nothing to send: it says so.
    if (next.currencyAdmin.groupId && next.currenciesOpenFor !== next.currencyAdmin.groupId)
      next = { ...next, currencyAdmin: closedCurrencyAdmin() };
    const currencyAdmin = next.currencyAdmin,
      readForCurrencies = next.detail.data,
      currenciesRead = next.groupCurrencies;
    if (['confirm', 'choosing', 'error'].includes(currencyAdmin.status)) {
      if (
        readForCurrencies?.id === currencyAdmin.groupId &&
        !isGroupAdmin(readForCurrencies, next.auth.user?.id)
      )
        next = {
          ...next,
          currencyAdmin: {
            ...currencyAdmin,
            status: 'refused',
            message: noLongerAdmin(readForCurrencies.name),
          },
        };
      else if (
        currencyAdmin.kind === 'main' &&
        currenciesRead.groupId === currencyAdmin.groupId &&
        currenciesRead.data?.mainCurrency.locked
      )
        next = {
          ...next,
          currencyAdmin: {
            ...currencyAdmin,
            status: 'refused',
            message: currencyAdminWords.mainLocked(currenciesRead.data.mainCurrency.code),
          },
        };
    }
    if (
      next.headerSettings &&
      (next.screen !== 'group' ||
        next.detail.id !== next.headerSettings.groupId ||
        next.detail.status === 'denied')
    )
      next = { ...next, headerSettings: null };
    next = projectFreshness(next);
    snapshot = next;
    widgets.update(next);
    listeners.forEach((listener) => listener());
    homeQueries.bindLater();
    spendingQueries.bindLater();
    groupQueries.bindLater();
    expenseQueries.bindLater();
    activityQueries.bindLater();
    toReviewQueries.bindLater();
    homeInvitations.bindLater();
  };
  /**
   * The route's one writer (ADR 0006, M8-2): moves the member to `to` and publishes it, with
   * what that screen starts from (`start`). Only the member's own commands, and the end of a
   * session, call it; reads never do.
   */
  const navigate = (to: Route, start: Partial<Omit<MobileSnapshot, RouteFields>> = {}) => {
    const lost =
      (route.screen === 'expense' || route.screen === 'settlement') &&
      lostGroups.has(route.groupId) &&
      !((to.screen === 'expense' || to.screen === 'settlement') && to.groupId === route.groupId)
        ? route.groupId
        : null;
    // Each visit owns its tasks, even Home → another screen → Home with the same parameters.
    route = { ...to };
    // A return's request to scroll is used up, so the next return asks again.
    if (to.screen === 'group' && to.restoreScroll)
      scrollRequests = Math.max(scrollRequests, to.restoreScroll.request);
    publish({ ...snapshot, ...start });
    if (lost) void clearLostRecords(lost, generation);
  };
  /** Home with nothing of any account, where each session starts and ends. */
  const cleanHome = (auth: MobileSnapshot['auth']) => navigate(home, cleanSnapshot(auth));
  /** A return's pending re-read of this Group: kept on the Group view and what opens over it. */
  const rereadOf = (groupId: string) =>
    'reread' in route && route.groupId === groupId ? route.reread : null;
  /** A Group view on `destination`, which keeps a return's pending re-read of that Group. */
  const groupAt = (
    groupId: string,
    destination: GroupDestination,
    reread = rereadOf(groupId),
  ): GroupRoute => ({ screen: 'group', groupId, destination, restoreScroll: null, reread });
  const current = (owner: number) => owner === generation;
  /** The snapshot now, after an await that TypeScript's earlier narrowing doesn't see. */
  const latest = (): MobileSnapshot => snapshot;
  const assertCurrent = (owner: number) => {
    if (!current(owner)) throw new Superseded();
  };
  const invalidate = () => {
    generation += 1;
    notifications.reset();
    widgets.reset();
    heldUpdate.reset();
    notificationSeen.clear();
    offlineSession = false;
    savedCopies.retire();
    untrusted.clear();
    running = { pull: [], automatic: [] };
    listedGroups = null;
    unlistedGroups = new Set();
    confirmation = null;
    lostGroups.clear();
    unlistedChecks.clear();
    unlistedTail = Promise.resolve();
    toReviewQueries.reset();
    homeInvitations.reset();
    tagOwners.clear();
    tagFlights.clear();
    unconfirmedTags.clear();
    // Nothing read for the session that ended is reused, joined, shown or saved (M10-2).
    homeQueries.reset();
    spendingQueries.reset();
    assistantsData.reset();
    profileData.reset();
    groupQueries.reset();
    expenseQueries.reset();
    activityQueries.reset();
    queryClient.clear();
    transport.abortAll();
    cookie = null;
    cookieAccount = null;
    return generation;
  };

  // Serialize SecureStore operations as well as guarding UI responses. A save
  // already executing when logout occurs must finish before logout's clear.
  const store = <T>(owner: number, operation: () => Promise<T>): Promise<T> => {
    const result = storeQueue
      .catch(() => undefined)
      .then(async () => {
        assertCurrent(owner);
        const value = await operation();
        assertCurrent(owner);
        return value;
      });
    storeQueue = result;
    return result;
  };

  const clearSaved = async (owner: number) => {
    cleanupRequired = true;
    await store(owner, () => dependencies.credentials.clear());
    cleanupRequired = false;
  };

  const queueAccount = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = accountQueue.catch(() => undefined).then(operation);
    accountQueue = result;
    return result;
  };

  const accountStorage = (): AccountStorageLease | null => {
    if (
      !dependencies.accountLocal ||
      snapshot.auth.status !== 'authenticated' ||
      !snapshot.auth.user ||
      accountCleanupRequired
    )
      return null;
    const owner = generation;
    const accountId = snapshot.auth.user.id;
    const checked = async <T>(operation: () => Promise<T>) => {
      assertCurrent(owner);
      if (
        snapshot.auth.status !== 'authenticated' ||
        snapshot.auth.user?.id !== accountId ||
        accountCleanupRequired
      )
        throw new Superseded();
      const result = await operation();
      assertCurrent(owner);
      return result;
    };
    return {
      accountId,
      write: (operation) => queueAccount(() => checked(operation)),
      writeSavedCopy: checked,
    };
  };

  const widgets = createWidgetCopy(
    dependencies.widgets,
    accountStorage,
    (next) => {
      if (!persistentDrafts || !next.auth.user) return undefined;
      const verified = toReviewQueries.verifiedCount();
      if (!verified) return undefined;
      // The app owns which recoveries count on this phone, including de-duplication. Keep the
      // server's independently verified part even while the app hides it offline (#1173).
      return {
        count: verified.count + mobileToReview(next, now()).counts.onThisPhone,
        verifiedAt: verified.verifiedAt,
      };
    },
    () => queryClient.getQueryData<Envelope>(groupsKey(account())) ?? null,
    dependencies.savedQueries,
    now,
    (id) => {
      const group = queryClient.getQueryData<Envelope>(groupKey(account(), id));
      const balances = queryClient.getQueryData<Envelope>(groupBalancesKey(account(), id));
      return group ? { group, balances } : null;
    },
    (path, verifiedAt) => {
      const id = path.split('/')[3];
      const key =
        path === '/api/groups'
          ? groupsKey(account())
          : path === '/api/user/balances'
            ? homeBalancesKey(account())
            : path.includes('/expenses?')
              ? expensePageKey(account(), id)
              : path.endsWith('/balances')
                ? groupBalancesKey(account(), id)
                : groupKey(account(), id);
      return verifiedAt > (scoped(untrusted, key) ?? -Infinity);
    },
    (id) =>
      groupQueries.monthRead(
        id,
        monthKeyInZone(now(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
      ),
    (id) => {
      const read = groupQueries.recentRead(id);
      // On restart the existing native Recent is the last accepted snapshot. A saved page
      // from another Month must not replace it before a successful live Expense read.
      return read?.source === 'network'
        ? widgetRecentCopy(read.value, id, read.refreshedAt, account().accountId)
        : null;
    },
    dependencies.expenseDrafts,
  );

  const savedCopies = savedCopyBudget({
    rows: dependencies.savedQueries,
    lease: accountStorage,
    openGroup: () => ('groupId' in route ? route.groupId : null),
    now,
  });
  const stopSavedUsage = queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'observerAdded')
      savedCopies.shown(event.query.queryKey as QueryKey, event.query.state.data);
  });

  /** The session cookie in the saved session, or null when there is none to send. */
  const savedCookie = async (owner: number) => {
    const saved = await store(owner, () => dependencies.credentials.load());
    return saved ? (decodeStoredSession(saved, secureTransport)?.cookie ?? null) : null;
  };

  /**
   * Revokes a session this device has given up, with its cookie: the one kept in `revoking`, or
   * else the saved one. It goes only to `/api/auth/sign-out`, and `request` sends nothing to a
   * backend that fails the Google check. Once the server confirms (2xx) the saved cookie is
   * cleared; otherwise it stays for a retry, unless `once` (sign-in sends a pending revoke once,
   * whatever the answer). Resolves whether anything is left to revoke.
   */
  const revokeSession = async (owner: number, once = false) => {
    revoking ??= await savedCookie(owner);
    const target = revoking;
    if (!target) return true;
    let confirmed = false;
    try {
      await request('/api/auth/sign-out', owner, {
        method: 'POST',
        body: {},
        sessionCookie: target,
        logout: true,
      });
      confirmed = true;
    } catch (error) {
      if (error instanceof Superseded) throw error;
    }
    if (!confirmed && !once) return false;
    if (revoking === target) revoking = null;
    await clearSaved(owner);
    return true;
  };

  /**
   * Revokes the session a sign-in's reply set after something replaced that sign-in. It was
   * never adopted or saved. It goes only to `/api/auth/sign-out`, and once, whatever the answer,
   * as a sign-in sends a pending revoke: whatever replaced the sign-in has moved on. It belongs
   * to no session, so a later session change, or `dispose`, never stops it, and nothing is sent
   * to a backend that fails the Google check.
   */
  const revokeAbandoned = async (abandoned: string) => {
    await revokeDetached(abandoned);
  };

  /**
   * Purges account-local data. A sign-out also revokes its session alongside the purge, so a
   * failed purge never skips the revoke and a slow revoke never delays the purge. The cleanup
   * marker is cleared only once both are done. Rejects with AccountCleanupError when anything
   * local fails; otherwise resolves whether the server confirmed the revoke (see `revokeSession`).
   */
  const clearAccount = (owner: number, mode: 'sign-out' | 'account-change', once = false) => {
    accountCleanupRequired = true;
    const cleanupId = ++cleanupSequence;
    // A retry keeps an invitation opened since the sign-out first cleared it.
    const clearsInvitation = mode === 'sign-out' && !invitationCleared;
    // Persist logout intent before waiting for an older financial write, and before the saved
    // cookie can go. A terminated process must not leave a restorable account.
    const marking = cleanupMarkerQueue
      .catch(() => undefined)
      .then(async () => {
        assertCurrent(owner);
        const [marker] = await Promise.allSettled([
          dependencies.accountLocal?.cleanupMarker.mark(),
          ...(mode === 'sign-out'
            ? [dependencies.accountLocal?.signOutRecord?.mark({ invitationCleared })]
            : []),
        ]);
        if (marker.status === 'rejected') throw marker.reason;
      });
    cleanupMarkerQueue = marking;
    // The marker keeps the saved cookie until the server confirms. Without it the cookie can't
    // wait: it goes at once (the sign-out record still blocks a restore if that fails too), and
    // the revoke is sent from memory.
    const revoked =
      mode === 'sign-out'
        ? marking
            .then(
              () => Boolean(dependencies.accountLocal),
              () => false,
            )
            .then(async (kept) => {
              if (!kept) {
                revoking ??= await savedCookie(owner);
                await Promise.allSettled([clearSaved(owner)]);
              }
              return revokeSession(owner, once);
            })
        : Promise.resolve(true);
    const immediate = Promise.allSettled([
      marking,
      ...(clearsInvitation
        ? [
            savePending(null).then(() => {
              invitationCleared = true;
            }),
          ]
        : []),
    ]);
    const purged = queueAccount(async () => {
      assertCurrent(owner);
      // A saved copy being written finishes first; those waiting were cancelled (M3-2).
      await Promise.all([
        widgets.idle(),
        homeQueries.idle(),
        assistantsData.idle(),
        groupQueries.idle(),
        expenseQueries.idle(),
        activityQueries.idle(),
      ]);
      await savedCopies.idle();
      const cleanup = await Promise.allSettled([
        widgets.clear(),
        Promise.resolve().then(() => dependencies.accountLocal?.owner.clear()),
        ...(dependencies.accountLocal?.stores.map((storage) =>
          Promise.resolve().then(() => storage.clear()),
        ) ?? []),
      ]);
      if (cleanup[0]?.status === 'fulfilled') await widgets.signedOut();
      if ([...(await immediate), ...cleanup].some((result) => result.status === 'rejected')) {
        if (mode === 'account-change') {
          // The new account's session goes too: revoked first, then its saved cookie cleared.
          // It's no longer held, so the failed sign-in doesn't revoke it again.
          if (cookie && current(owner)) {
            revoking = cookie;
            cookie = null;
          }
          if (!(await revokeSession(owner).catch(() => false)))
            await Promise.allSettled([clearSaved(owner)]);
        }
        throw new AccountCleanupError();
      }
    });
    return Promise.allSettled([purged, revoked]).then(async (results) => {
      const [purge, revoke] = results;
      const done = purge.status === 'fulfilled' && revoke.status === 'fulfilled' && revoke.value;
      // A sign-out left pending records that its invitation is cleared, so a restart keeps one
      // opened since. Never after a newer cleanup, which may have finished the sign-out.
      if (!done && clearsInvitation && invitationCleared) {
        const recording = cleanupMarkerQueue
          .catch(() => undefined)
          .then(async () => {
            assertCurrent(owner);
            if (cleanupId !== cleanupSequence) throw new Superseded();
            await dependencies.accountLocal?.signOutRecord?.mark({ invitationCleared: true });
          });
        cleanupMarkerQueue = recording;
        await Promise.allSettled([recording]);
      }
      for (const result of results)
        if (result.status === 'rejected') {
          if (result.reason instanceof Superseded) throw result.reason;
          throw new AccountCleanupError();
        }
      if (!done) return false;
      try {
        assertCurrent(owner);
        const clearing = cleanupMarkerQueue
          .catch(() => undefined)
          .then(async () => {
            assertCurrent(owner);
            if (cleanupId !== cleanupSequence) throw new Superseded();
            await Promise.all([
              dependencies.accountLocal?.cleanupMarker.clear(),
              ...(mode === 'sign-out' ? [dependencies.accountLocal?.signOutRecord?.clear()] : []),
            ]);
            if (cleanupId === cleanupSequence) {
              accountCleanupRequired = false;
              invitationCleared = false;
            }
          });
        cleanupMarkerQueue = clearing;
        await clearing;
      } catch {
        throw new AccountCleanupError();
      }
      return true;
    });
  };

  /**
   * Before a restore or sign-in, finishes a sign-out this device hasn't: one recorded on disk
   * (the cleanup marker or the sign-out record) or still running here, purging and revoking as
   * sign-out does; or else a revoke kept only in memory, with nothing to purge. Resolves false
   * while the server hasn't confirmed the revoke. `once` (sign-in) sends it once regardless.
   */
  const finishSignOut = async (owner: number, once = false) => {
    try {
      if (dependencies.savedQueries?.prepare) await dependencies.savedQueries.prepare();
      const [marked, recorded] = await Promise.all([
        dependencies.accountLocal?.cleanupMarker.load(),
        // A sign-out record this device can't read blocks nothing: the marker is the main record.
        dependencies.accountLocal?.signOutRecord?.load().catch(() => null),
      ]);
      assertCurrent(owner);
      if (recorded?.invitationCleared) invitationCleared = true;
      if (marked || recorded || accountCleanupRequired)
        return await clearAccount(owner, 'sign-out', once);
      return revoking ? await revokeSession(owner, once) : true;
    } catch (error) {
      if (error instanceof Superseded) throw error;
      throw new AccountCleanupError();
    }
  };

  /** The server hasn't confirmed revoking a session: nothing of an account, and Try again. */
  const showUnconfirmedSignOut = (owner: number) => {
    if (!current(owner)) return;
    const cleared = cleanSnapshot({
      status: 'sign-out-unconfirmed',
      user: null,
      message: unconfirmedSignOut,
    });
    navigate(home, { ...cleared, invitation: { ...cleared.invitation, code: pendingCode } });
  };

  const failSession = async (
    owner: number,
    message: string,
    status: 'signed-out' | 'error' = 'signed-out',
    /** A session cookie this device couldn't keep: revoked from memory before the clear. */
    unsaved: string | null = null,
  ) => {
    if (!current(owner)) return;
    if (snapshot.auth.user && (snapshot.creation.draft.name || snapshot.screen === 'create')) {
      creationRecovery = {
        ownerId: snapshot.auth.user.id,
        creation: {
          ...snapshot.creation,
          ...(snapshot.creation.status === 'saving'
            ? ({
                status: 'uncertain',
                message:
                  'The Group may have been created. Check your Groups before creating another.',
              } as const)
            : {}),
        },
      };
    }
    const next = invalidate();
    void widgets.expired(() => current(next)).catch(() => undefined);
    const cleared = cleanSnapshot({ status, user: null, message });
    navigate(home, { ...cleared, invitation: { ...cleared.invitation, code: pendingCode } });
    let confirmed = true;
    if (unsaved) {
      revoking = unsaved;
      // Superseded: the restore or sign-in that replaced this sends it. A failed clear shows below.
      confirmed = await revokeSession(next).catch(() => true);
    }
    try {
      await clearSaved(next);
    } catch {
      if (current(next)) {
        cleanHome({
          status: 'error',
          user: null,
          message: 'Could not remove the saved session. Try signing out again.',
        });
      }
      return;
    }
    if (!confirmed) showUnconfirmedSignOut(next);
  };

  const transport = createTransport({
    apiBase,
    authOrigin,
    secureTransport,
    googleEnabled,
    googleWebClientId: config.googleWebClientId,
    googleEnvironment: config.googleEnvironment,
    fetch: dependencies.fetch,
    now,
    timer: dependencies.timer,
    session: {
      current,
      ownsGroup: (id) => queryOwner(queryClient, groupKey(account(), id)),
      cookie: () => cookie,
      saveCookie: async (owner, next) => {
        // A server refresh of a verified cookie keeps its account; any other cookie is unverified.
        await store(owner, () =>
          dependencies.credentials.save(encodeStoredSession(next, cookieAccount)),
        );
        assertCurrent(owner);
        cookie = next;
      },
    },
    onExpired: failSession,
    // Today's denial purge: its reads, saved copies and content on screen go. An archived Group
    // goes the same way, as its own read refusing would (#578).
    onGroupDenied: (groupId, status, owner, path, code) =>
      forgetGroup(
        groupId,
        status,
        owner,
        code === 'GROUP_ARCHIVED' ||
          path === `/api/groups/${groupId}` ||
          path.includes('/tag-actions'),
        code === 'GROUP_ARCHIVED',
      ),
    // Balances and Home follow every read of a Group or its Expenses (M1-5, AMEND-1); an Expense
    // list read also leaves their saved copies from before it unshown (#191).
    onLedgerRead: (groupId, owner, expenses) => {
      if (!current(owner)) return;
      const scopes = [`balances:${groupId}`, 'home'];
      if (expenses) invalidateReads(...scopes);
      else outdate(scopes);
    },
  });
  const { request, verifyGoogleBackend, revokeDetached } = transport;
  const notifications = notificationControls({
    native: dependencies.notifications,
    owner: () => generation,
    current,
    authenticated: () => snapshot.auth.status === 'authenticated',
    online: () => !offlineSession && !snapshot.offline.active && onlineManager.isOnline(),
    state: () => snapshot.notifications,
    publish: (notifications) => publish({ ...snapshot, notifications }),
    request,
    timer: dependencies.timer,
  });
  // A new Android token keeps an opted-in phone registered (#844); disposal stops listening.
  const stopTokenChanges = dependencies.notifications?.onToken?.((token) => {
    void notifications.maintain(token);
  });

  /**
   * A read answered: from the server (`saved` undefined), or from this device's copy saved at
   * `saved`. The Group's view reads a page at a time, so for it only a change of what the
   * offline banner says publishes (`onlyChanges`, #219).
   */
  const answered = (_path: string, saved?: number | null, onlyChanges = false) => {
    offlineSession ||= saved !== undefined;
    publishReadFreshness({ onlyChanges });
  };
  /** The session the declarative views read in: their queries, saved copies and checks. */
  const session = {
    client: queryClient,
    rows: savedCopies.rows,
    account: () => account(),
    generation: () => generation,
    current,
    snapshot: latest,
    // Their reads publish their answer wherever the member is (#190): the snapshot follows them.
    publish: (next: Partial<MobileSnapshot>) => publish({ ...snapshot, ...next }),
    lease: () => accountStorage(),
    owns: (accountId: string) => accountStorage()?.accountId === accountId,
    distrusted: (key: QueryKey, early: boolean) =>
      early && queryClient.getQueryState(key)?.isInvalidated
        ? Infinity
        : (scoped(untrusted, key) ?? -Infinity),
    read: async (path: string, owner: number, signal?: AbortSignal) => {
      if (offlineSession || snapshot.offline.active) {
        await revalidateSession(owner);
        assertCurrent(owner);
        // Splitbook answered, so the app is online (ADR 0006: a successful request clears
        // offline): the banner goes while the view is read, unless what's shown is still this
        // device's copy (#219).
        publishReadFreshness({ onlyChanges: true });
      }
      return request(path, owner, { signal });
    },
    answered: (path: string, saved?: number | null) => answered(path, saved),
    distrust: (accountId: string, scopes: string[]) => untrusted.mark(accountId, scopes, now()),
    now,
  };
  /** Home's two queries and their saved copies (ADR 0006, M1-1, M3-1). */
  const homeQueries = createHomeQueries({
    ...session,
    environment: apiBase,
    freshness,
    offline: () => offlineSession,
    drafts: dependencies.expenseDrafts,
    checkUnlisted: (listed, owner) => checkUnlistedRecords(listed, owner),
    homeVerified: () => widgets.homeVerified(),
    listVerified: (groups) => widgets.listVerified(groups),
    financialBlocked: financialCleanup.blocked,
    shows: () => route.screen === 'groups' && snapshot.auth.status === 'authenticated',
    listed: (listed, lost) => {
      [listedGroups, unlistedGroups] = [listed, lost];
      // A Month may hold a lost Group's Expenses: on screen and saved, it goes first, and is read
      // again (#1274).
      if (lost.size) void spendingQueries.lose();
      for (const id of lost)
        invalidateReads(`group:${id}`, `ledger:${id}`, `balances:${id}`, 'home');
    },
    // Every view now keeps its saved copies in the persister (#223).
    retain: async (accountId, listed) => {
      await dependencies.savedQueries?.retainGroups?.(accountId, listed);
      await groupQueries.retain(accountId, listed);
      await expenseQueries.retain(accountId, listed);
      await activityQueries.retain(accountId, listed);
    },
    distrust: (accountId, scopes) => untrusted.mark(accountId, scopes, now()),
    invalidate: (...scopes) => invalidateReads(...scopes),
  });
  /** The phone's Spending by day switch is on (#1274). */
  const spendingOn = () => dependencies.spendingByDay?.getSnapshot().enabled ?? false;
  /** Spending by day's monthly read and its saved copies (#1274), behind the phone's switch. */
  const spendingQueries = createSpendingQueries({
    ...session,
    environment: apiBase,
    freshness,
    offline: () => offlineSession,
    enabled: () => spendingOn(),
    shows: () => route.screen === 'groups' && snapshot.auth.status === 'authenticated',
    view: () => (route.screen === 'spending' ? route : null),
    timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  /** Account → Connected assistants (#622), with its Saved copy among the account's others. */
  const assistantsData = createAssistants({
    ...session,
    freshness,
    offline: () => offlineSession,
    send: (path, owner, body) => request(path, owner, { method: 'POST', body }),
    online: () => !snapshot.offline.active && onlineManager.isOnline(),
    state: () => snapshot.assistants,
    show: (assistants) => publish({ ...snapshot, assistants }),
  });
  /** Account → Your profile (#1306): read and saved online only, nothing kept on the phone. */
  const profileData = createProfile({
    request: (path, owner, options) => request(path, owner, options),
    generation: () => generation,
    current: (owner) => current(owner),
    online: () => !snapshot.offline.active && onlineManager.isOnline(),
    state: () => snapshot.profile,
    show: (profile) => publish({ ...snapshot, profile }),
    saved: (profile, owner) => profileSaved(profile, owner),
  });
  /** A Group's own view: the Group, its Expenses and its Balances (ADR 0006, M1-1, #219). */
  const groupQueries = createGroupQueries({
    ...session,
    read: async (path, owner, signal) => {
      const expense = dependencies.widgets?.recentSelections
        ? widgetRecentGroup(
            path,
            monthKeyInZone(now(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
            snapshot.financial.month === null ? null : snapshot.financial.groupId,
          )
        : null;
      if (expense && dependencies.widgets?.recentSelections) {
        try {
          const selected = await dependencies.widgets.recentSelections(account().accountId);
          if (Object.hasOwn(selected, expense)) path += '&includeRecent=1';
        } catch {
          // A widget preference cannot prevent the member reading the Group's ledger.
        }
      }
      return session.read(path, owner, signal);
    },
    ...(dependencies.widgets?.recentSelections
      ? {
          recentRequested: async (id: string) => {
            const selected = await dependencies.widgets!.recentSelections!(account().accountId);
            return Object.hasOwn(selected, id);
          },
        }
      : {}),
    answered: (path, saved) => answered(path, saved, true),
    route: () => route,
    savable: (key) => savable(key),
    freshness,
    readSettled: () => widgets.update(snapshot),
    // The phone's zone as it is now: one changed meanwhile reads its own days.
    timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    offline: () => offlineSession || snapshot.offline.active,
    lose: (groupId, owner) => forgetGroup(groupId, 403, owner),
    expensesRead: (groupId) => {
      // Expense reads can add due recurring Expenses. Older Home and Balances no longer describe
      // the same ledger: they stay on screen, unverified, until read again after it (M1-5).
      invalidateReads(`balances:${groupId}`, 'home');
      const { home, financial } = snapshot,
        shown = financial.groupId === groupId ? financial.balances : null;
      // Each page of a read reports here: only what it changes on screen is published.
      if (
        home.status === 'idle' &&
        home.message === null &&
        home.stale === (home.data !== null) &&
        (!shown ||
          (shown.status === 'loading' &&
            shown.message === null &&
            shown.stale === (shown.data !== null)))
      )
        return;
      publish({
        ...snapshot,
        home: { ...home, status: 'idle', message: null, stale: home.data !== null },
        financial:
          financial.groupId !== groupId
            ? financial
            : {
                ...financial,
                balances: {
                  ...financial.balances,
                  status: 'loading',
                  message: null,
                  stale: financial.balances.data !== null,
                },
              },
      });
    },
  });
  /** An Expense record, its Group and its history (ADR 0006, M1-1, #220). */
  const expenseQueries = createExpenseQueries({
    ...session,
    answered: (path, saved) => answered(path, saved, true),
    route: () => route,
    savable: (key) => savable(key),
    freshness,
    offline: () => offlineSession || snapshot.offline.active,
    group: {
      options: (groupId) => groupQueries.groupOptions(groupId),
      read: (groupId, owner, options) => groupQueries.readGroup(groupId, owner, options),
    },
    checkSession: (owner) => checkSession(owner),
    contextChecked: (context) => acceptExpenseOpening(context),
    contextFailed: (error) => failExpenseOpening(error),
    refused: (groupId, error) => refuseExpenseGroup(groupId, error),
    missingLedger: (groupId, owner) => missingLedger(groupId, owner),
    gone: () => {
      // The Group was just read: what's missing is this Expense, and nothing saved of it shows.
      // An edit stays with its Group's details, and a save in flight is its own: saving either is
      // refused as for any missing Expense.
      if (['detail', 'delete-review'].includes(snapshot.expense.status))
        publish({ ...snapshot, expense: withdrawExpense('This Expense isn’t available.') });
    },
  });
  /** A Group's Activity, and an event's detail (ADR 0006, M1-1, #222). */
  const activityQueries = createActivityQueries({
    ...session,
    answered: (path, saved) => answered(path, saved, true),
    route: () => route,
    savable: (key) => savable(key),
    freshness,
    offline: () => offlineSession || snapshot.offline.active,
    checked: (groupId) => groupQueries.checked(groupId),
    readGroup: (groupId, owner, options) => groupQueries.readGroup(groupId, owner, options),
    readRecord: (groupId, expenseId, owner, wanted) =>
      expenseQueries.recordOf(groupId, expenseId, owner, wanted),
    refused: (groupId, error) => void dropDeniedGroup(groupId, error),
    missingLedger: (groupId, owner) => missingLedger(groupId, owner),
  });
  const toReviewQueries = createToReviewQueries({
    client: queryClient,
    online: onlineManager,
    environment: apiBase,
    enabled: persistentDrafts,
    now,
    snapshot: () => snapshot,
    publish: (toReview) => {
      publish({ ...snapshot, toReview });
      reviewRun?.receive(toReview.read, toReview.status === 'ready');
    },
    read: (path, signal) => request(path, generation, { signal }),
    recoveries: async () => {
      const lease = accountStorage();
      const list = dependencies.draftRequests?.list;
      if (!lease) return [];
      const groups =
        snapshot.detail.data &&
        snapshot.detail.status !== 'denied' &&
        !snapshot.groups.data.some((group) => group.id === snapshot.detail.id)
          ? [...snapshot.groups.data, snapshot.detail.data]
          : snapshot.groups.data;
      const expenseList = dependencies.expenseDrafts?.list;
      if (expenseList) {
        const drafts = draftSummaries(
          (await lease.write(() => expenseList(lease.accountId))).filter(
            ({ groupId }) =>
              !lostGroups.has(groupId) && !financialCleanup.blocked(lease.accountId, groupId),
          ),
          lease.accountId,
          groups,
        );
        if (JSON.stringify(drafts) !== JSON.stringify(snapshot.drafts))
          publish({ ...snapshot, drafts });
      }
      if (!list) return [];
      return draftRequestRecoveries(
        (await lease.write(() => list(lease.accountId))).filter(
          ({ groupId }) =>
            !lostGroups.has(groupId) && !financialCleanup.blocked(lease.accountId, groupId),
        ),
        groups,
      );
    },
    lost: (groupId) => lostGroups.has(groupId),
  });
  /** Home's invitations (#1308): read online while Home shows, answered with Join or Decline. */
  const homeInvitations = createHomeInvitations({
    client: queryClient,
    online: onlineManager,
    environment: apiBase,
    snapshot: () => snapshot,
    publish: (homeInvitations) => publish({ ...snapshot, homeInvitations }),
    read: (path, signal) => request(path, generation, { signal }),
    send: (path, body, owner) => request(path, owner, { method: 'POST', body }),
    generation: () => generation,
    current,
    // The Group's reads go, and the Groups list is read again from the server, as after a join.
    joined: async (groupId, owner) => {
      if (!current(owner)) return false;
      gainedGroup(groupId);
      const answered = await homeQueries.listSince(owner);
      if (!current(owner)) return false;
      if (snapshot.groups.data.some((group) => group.id === groupId)) return true;
      return answered ? false : null;
    },
    product: PRODUCT_NAME,
  });
  const listening = [
    // The internet's return, which the online manager doesn't follow, reaches the screen shown
    // too: a Group's view (#678), its Activity, an Expense record, Members (#681), the Record
    // payment sheet (#685) and Connected assistants (#622).
    homeQueries.listen(focusManager, onlineManager, dependencies.netInfo, () => {
      groupQueries.recover();
      activityQueries.recover();
      void expenseQueries.recover();
      void recoverShown();
    }),
    groupQueries.listen(focusManager, onlineManager),
    expenseQueries.listen(focusManager, onlineManager),
    activityQueries.listen(focusManager, onlineManager),
    // A full reconnect reaches a Group's view, its Activity and an Expense record through their own
    // listeners; Members, the Record payment sheet and an Expense that couldn't open offline, which
    // this controller reads itself, recover here as when only the internet returns (#690, #694).
    // It comes after homeQueries.listen: NetInfo reports its state synchronously while that wires
    // it, which can flip the online manager, and recoverShown is declared further down, so
    // subscribing first would call it before it exists.
    onlineManager.subscribe((online) => {
      if (online) void recoverShown();
    }),
    spendingQueries.listen(),
    // Today and this Month move at midnight and when the phone's zone changes, with nothing read
    // or changed: Spending by day draws them again, and observes a new Month (#1302).
    phoneClock.subscribe(() => publish({ ...snapshot })),
    // The phone's switch: turned on, Home reads this Month; turned off, nothing is read or kept.
    dependencies.spendingByDay?.subscribe(() => {
      if (!spendingOn()) void spendingQueries.off();
      publish({ ...snapshot });
    }) ?? (() => undefined),
  ];
  const disconnect = () => {
    listening.forEach((stop) => stop());
    stopSavedUsage();
    toReviewQueries.stop();
    homeInvitations.stop();
    provenance.stop();
  };

  /**
   * Records the cookie, on disk, for the account `get-session` just confirmed. Only a recorded
   * cookie can show that account's saved content on a restart or restore it offline, so on an
   * account change this runs once the purge has finished and the new owner is saved.
   */
  const recordCookieAccount = async (owner: number, accountId: string) => {
    if (cookieAccount === accountId) return;
    try {
      await store(owner, () => {
        if (!cookie) throw new Superseded();
        return dependencies.credentials.save(encodeStoredSession(cookie, accountId));
      });
      cookieAccount = accountId;
    } catch (error) {
      if (!(error instanceof Superseded)) await failSession(owner, storageMessage, 'error', cookie);
      throw new Superseded();
    }
  };

  const projectFreshness = (next: MobileSnapshot) => {
    if (next.auth.status !== 'authenticated') return next;
    const keys =
      next.screen === 'groups'
        ? [
            groupsKey({ environment: apiBase, accountId: next.auth.user!.id }),
            homeBalancesKey({ environment: apiBase, accountId: next.auth.user!.id }),
          ]
        : next.screen === 'expense'
          ? expenseQueries.shownKeys(next)
          : next.screen === 'assistants'
            ? // Its Saved copy shown, or none kept out of reach, is offline as anywhere else (#622).
              [connectedAssistantsKey({ environment: apiBase, accountId: next.auth.user!.id })]
            : [...groupQueries.shownKeys(next), ...activityQueries.shownKeys(next)];
    return provenance.project(next, keys, offlineSession);
  };
  const publishReadFreshness = ({ onlyChanges = false } = {}) => {
    const next = projectFreshness(snapshot);
    if (!onlyChanges || next !== snapshot) publish(next);
  };

  const saveVerifiedIdentity = async (
    session: NonNullable<ReturnType<typeof parseSession>>,
    owner: number,
  ) => {
    const lease = accountStorage();
    if (lease && dependencies.offlineIdentity) {
      try {
        await lease.write(() =>
          dependencies.offlineIdentity!.save({
            user: session.user,
            session: { userId: session.user.id, expiresAt: session.expiresAt.toISOString() },
          }),
        );
      } catch (error) {
        if (!current(owner) || error instanceof Superseded) throw error;
      }
    }
  };

  /** Reads that need the session checked first, as on a reconnect, share one check. */
  const revalidateSession = singleFlight(async (owner: number) => {
    await verifyGoogleBackend(owner);
    const session = parseSession(await request('/api/auth/get-session', owner));
    assertCurrent(owner);
    if (
      !session ||
      session.expiresAt.getTime() <= now() ||
      session.user.id !== snapshot.auth.user?.id
    ) {
      await failSession(owner, expiredMessage);
      throw new Superseded();
    }
    offlineSession = false;
    await saveVerifiedIdentity(session, owner);
  });
  /** The session check before a screen over a Group reads it again; offline, saved copies show. */
  const checkSession = async (owner: number) => {
    try {
      await revalidateSession(owner);
    } catch (error) {
      if (!(error instanceof RequestError) || !error.networkFailure || !dependencies.savedQueries)
        throw error;
      offlineSession = true;
    }
  };

  /** The signed-in account in the environment the app reads from: every query key holds both. */
  const account = () => {
    if (!snapshot.auth.user) throw new Superseded();
    return { environment: apiBase, accountId: snapshot.auth.user.id };
  };

  /**
   * Saved copies are kept only for Groups the latest Groups list holds, or that Home has gained
   * since (a Group just created). One the list leaves out, such as an archived Group the member
   * can still open, is shown but never saved. A Group's Tags aren't kept while this phone holds a
   * Tag change for it that isn't confirmed or refused: a read then may or may not include it, so
   * it shows but is never saved (#638), as a restart quarantines them (#282).
   */
  const savable = (key: QueryKey) => {
    const id = key.length === 5 ? key[3] : null;
    if (id && unconfirmedTags.has(id) && queryKeyPath(key) === tagActionsPath(id)) return false;
    return (
      !id ||
      !listedGroups ||
      listedGroups.has(id) ||
      (!unlistedGroups.has(id) && snapshot.groups.data.some((group) => group.id === id))
    );
  };

  /**
   * Responses in these scopes are obsolete: they are no longer reused, shown from the
   * saved copy this session, joined, or saved again. Their next display reads again.
   */
  const invalidateReads = (...scopes: string[]) => outdate(scopes, true);
  /** Removing a response owner cancels its reads; observers take the successor query. */
  const outdate = (scopes: string[], invalidate = false) => {
    replaceScopedQueries(queryClient, account(), scopes, invalidate);
    homeQueries.rebind();
    spendingQueries.rebind();
    groupQueries.rebind();
    expenseQueries.rebind();
    activityQueries.rebind();
    toReviewQueries.rebind();
    for (const rebind of observerRebinders) rebind();
  };
  const retirement = savedCopyRetirement({
    lease: accountStorage,
    current,
    now,
    invalidate: invalidateReads,
    group: groupQueries,
    expense: expenseQueries,
    activity: activityQueries,
    // Saved Months go wherever Home's saved figures go: a confirmed change makes both out of date.
    home: {
      forget: async (accountId, paths) => {
        await homeQueries.forget(accountId, paths);
        await spendingQueries.forget(accountId);
      },
    },
    untrusted,
    removed: (groupId) => widgets.forgetGroup(groupId),
  });
  const ledgerChanged = retirement.changed;
  const removeLedgerCopies = async (groupId: string, owner: number) => {
    widgets.forgetGroup(groupId);
    await retirement.removeLedger(groupId, owner);
    if (current(owner)) widgets.update(snapshot);
  };

  /** An Expense read answered 404: the Group stays, but every older ledger copy goes. */
  const missingLedger = async (groupId: string, owner: number) => {
    if (!current(owner)) return;
    publish({
      ...snapshot,
      home: emptyHome(),
      financial:
        snapshot.financial.groupId === groupId
          ? { ...emptyFinancial(), groupId }
          : snapshot.financial,
    });
    ledgerChanged(groupId);
    await removeLedgerCopies(groupId, owner);
  };

  /** The saved Home shown while checking, kept for the same account so it never blanks. */
  const savedHome = (userId: string) =>
    snapshot.auth.status === 'restoring' && snapshot.auth.user?.id === userId
      ? { groups: snapshot.groups, home: snapshot.home, drafts: snapshot.drafts }
      : {};

  /**
   * Cold start: whose data this device holds (its owner) and the identity last verified for it,
   * read at once beside the session cookie. Null when either can't be read.
   */
  const readDeviceAccount = async () => {
    const local = dependencies.accountLocal;
    if (!local) return null;
    try {
      const [accountId, stored] = await Promise.all([
        local.owner.load(),
        dependencies.offlineIdentity?.load() ?? null,
      ]);
      return { accountId, identity: parseSession(stored ?? null) };
    } catch {
      return null;
    }
  };

  /**
   * Cold start: the saved Home of the account that last signed in on this device, from the
   * persister's rows and this device's drafts (`homeQueries.preview`). Null without one.
   */
  const readSavedHome = async (device: ReturnType<typeof readDeviceAccount>) => {
    if (!dependencies.offlineIdentity) return null;
    try {
      const { accountId = null, identity: session = null } = (await device) ?? {};
      if (!accountId || !session || session.user.id !== accountId) return null;
      if (session.expiresAt.getTime() <= now()) return null;
      const drafts = (async () => (await dependencies.expenseDrafts?.list?.(accountId)) ?? [])();
      const saved = await homeQueries.preview(accountId, drafts);
      return saved && { ...saved, auth: { status: 'restoring' as const, user: session.user } };
    } catch {
      // Without a readable saved copy, the session check shows on its own.
      return null;
    }
  };

  /**
   * Shown while the session is checked, and only when the cookie is recorded for the account it
   * belongs to; never once a sign-out cleanup has started. `auth.status` stays 'restoring', so
   * nothing is sent and every action waits for the check.
   */
  const showSavedHome = (owner: number, saved: Awaited<ReturnType<typeof readSavedHome>>) => {
    if (!saved || !current(owner) || accountCleanupRequired || saved.auth.user.id !== cookieAccount)
      return;
    publish({ ...snapshot, ...saved, auth: { ...saved.auth, message: null } });
  };

  /**
   * This account's stored Group submission, reopened as uncertain. Nothing is sent here. An
   * unreadable record is left as it is; Create looks for it again before sending anything.
   */
  const storedCreation = async (
    owner: number,
    accountId: string,
  ): Promise<{ creation?: GroupCreation }> => {
    const storage = dependencies.groupCreations;
    if (!storage || !dependencies.accountLocal) return {};
    try {
      const stored = await queueAccount(() => storage.load(accountId));
      assertCurrent(owner);
      if (stored === null) return {};
      const { draft, attempt } = parseGroupCreation(stored, accountId);
      return {
        creation: {
          draft,
          attempt,
          status: 'uncertain',
          message: unconfirmedGroup,
          validation: emptyFormValidation(),
        },
      };
    } catch (error) {
      if (error instanceof Superseded) throw error;
      return {};
    }
  };

  /** Only a cookie recorded for this device's owner, and that owner's identity, restore offline. */
  const restoreOffline = async (owner: number) => {
    if (
      !cookie ||
      !cookieAccount ||
      !dependencies.accountLocal ||
      !dependencies.offlineIdentity ||
      !dependencies.savedQueries
    )
      return false;
    try {
      const accountId = await dependencies.accountLocal.owner.load();
      const session = parseSession(await dependencies.offlineIdentity.load());
      assertCurrent(owner);
      if (
        !session ||
        session.user.id !== accountId ||
        accountId !== cookieAccount ||
        session.expiresAt.getTime() <= now()
      )
        return false;
      const recovered = await storedCreation(owner, session.user.id);
      offlineSession = true;
      openHome(session.user, {
        ...recovered,
        offline: { active: true, refreshedAt: null, message: null },
      });
      await homeQueries.settle(owner);
      return true;
    } catch (error) {
      if (error instanceof Superseded) throw error;
      return false;
    }
  };

  /** Home in a session just confirmed or restored offline. */
  const openHome = (user: NonNullable<MobileSnapshot['auth']['user']>, start = {}) => {
    const signedIn = cleanSnapshot({ status: 'authenticated', user, message: null });
    navigate(home, { ...signedIn, ...savedHome(user.id), ...start });
    savedCopies.adopted();
  };
  /** Home, with the Groups list read again now (Check Groups, joining): it shows it loading. */
  const listOnHome = (owner: number) => {
    publishReadFreshness();
    return homeQueries.listFirst(owner, () => navigate(home));
  };
  /** Every way back to Home, whose content shows where it came from, even a list read elsewhere. */
  const backHome = () => homeQueries.back(publishReadFreshness);

  const verifyAndLoad = async (owner: number) => {
    await verifyGoogleBackend(owner);
    const session = parseSession(await request('/api/auth/get-session', owner));
    assertCurrent(owner);
    if (!session || session.expiresAt.getTime() <= now()) {
      await failSession(owner, expiredMessage);
      return;
    }
    // A saved Home of another account goes before that account's data is cleared.
    if (snapshot.auth.user && snapshot.auth.user.id !== session.user.id)
      cleanHome({ status: 'restoring', user: null, message: null });
    if (dependencies.accountLocal) {
      try {
        const savedOwner = await dependencies.accountLocal.owner.load();
        assertCurrent(owner);
        if (savedOwner !== session.user.id) {
          await clearAccount(owner, 'account-change');
          await queueAccount(async () => {
            assertCurrent(owner);
            await dependencies.accountLocal!.owner.save(session.user.id);
            assertCurrent(owner);
          });
        }
      } catch (error) {
        if (error instanceof Superseded) throw error;
        throw new AccountCleanupError();
      }
    }
    await recordCookieAccount(owner, session.user.id);
    await queueAccount(() => financialCleanup.recover());
    const kept = await queueAccount(() => untrusted.recover(session.user.id, now()));
    // Never for a session that ended while they were read: its marks went with it.
    assertCurrent(owner);
    for (const id of kept) unconfirmedTags.add(id);
    // A Group submission stored on this device reopens before anything else can be created.
    openHome(session.user, await storedCreation(owner, session.user.id));
    await saveVerifiedIdentity(session, owner);
    await homeQueries.settle(owner);
    if (!current(owner)) return;
    if (creationRecovery?.ownerId === session.user.id) {
      navigate(creationRecovery.creation.status === 'uncertain' ? home : { screen: 'create' }, {
        creation: creationRecovery.creation,
      });
    }
    creationRecovery = null;
    if (current(owner) && pendingCode) await previewInvitation(pendingCode);
    else if (current(owner) && pendingReviewGroup) {
      const groupId = pendingReviewGroup;
      pendingReviewGroup = null;
      await openToReview(groupId);
    }
  };

  /** Refresh and Retry always read again. */
  const refreshHome = () =>
    Promise.all([homeQueries.refresh(), toReviewQueries.refresh(), spendingQueries.refresh()]);

  /**
   * `quiet`: a return to the foreground after Continue. It retries a pending revoke but stays on
   * the sign-in screen, never the session check or the unconfirmed sign-out again.
   */
  const restore = async (quiet = false) => {
    const owner = invalidate();
    if (!quiet) cleanHome({ status: 'restoring', user: null, message: null });
    try {
      // A pending sign-out is finished first. Its cookie is only ever sent to revoke it: never
      // read with, restored offline or previewed with its saved Home.
      if (!(await finishSignOut(owner))) {
        await loadPending();
        assertCurrent(owner);
        if (!quiet) showUnconfirmedSignOut(owner);
        return;
      }
      if (!config.developmentPersonaEnabled && !googleEnabled) {
        await clearSaved(owner);
        cleanHome({ status: 'signed-out', user: null, message: disabledMessage });
        return;
      }
      if (cleanupRequired) await clearSaved(owner);
      // Any pending sign-out cleanup has finished, and saved copies this device couldn't remove
      // are gone, so its saved Home can be read, alongside the session cookie, before any request.
      await queueAccount(() => financialCleanup.recover());
      await queueAccount(() => untrusted.drop());
      const device = readDeviceAccount();
      const accountId = (await device)?.accountId;
      if (accountId) {
        const kept = await queueAccount(() => untrusted.recover(accountId, now()));
        // Never for a session that ended while they were read: its marks went with it.
        assertCurrent(owner);
        for (const id of kept) unconfirmedTags.add(id);
      }
      const deviceHome = readSavedHome(device);
      await loadPending();
      assertCurrent(owner);
      const saved = await store(owner, () => dependencies.credentials.load());
      if (!saved) {
        cleanHome({ status: 'signed-out', user: null, message: null });
        if (pendingCode) await previewInvitation(pendingCode);
        return;
      }
      const session = decodeStoredSession(saved, secureTransport);
      if (!session) {
        await failSession(owner, unrestorableMessage);
        return;
      }
      // The cookie was recorded for another account than the one this device holds data for:
      // that data goes as on sign-out, before anything is shown or sent with the cookie.
      const held = await device;
      assertCurrent(owner);
      if (
        session.accountId &&
        held &&
        (held.accountId !== session.accountId ||
          (held.identity && held.identity.user.id !== session.accountId))
      ) {
        // This ends the recorded account's session too; offline, its cookie stays for a retry.
        if (!(await clearAccount(owner, 'sign-out'))) {
          showUnconfirmedSignOut(owner);
          return;
        }
        cleanHome({ status: 'signed-out', user: null, message: unrestorableMessage });
        return;
      }
      cookie = session.cookie;
      cookieAccount = session.accountId;
      showSavedHome(owner, await deviceHome);
      await verifyAndLoad(owner);
      // The same session, restored: its registration gets the phone's current token (#844).
      if (current(owner)) void notifications.maintain();
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return;
      if (error instanceof RequestError && error.networkFailure && (await restoreOffline(owner)))
        return;
      const message =
        error instanceof RequestError || error instanceof AccountCleanupError
          ? error.message
          : 'Could not restore your session. Please try again.';
      // An unverified cookie never restores offline, and nothing was purged: say so beside Sign
      // out, which would remove that data, so the member connects once instead.
      const unverifiedOffline =
        error instanceof RequestError && error.networkFailure && cookie !== null && !cookieAccount;
      cleanHome({
        status: 'error',
        user: null,
        message: unverifiedOffline ? `${message} ${keptUntilConfirmedMessage}` : message,
      });
    }
  };

  const signIn = async (personaId: PersonaId) => {
    // A sign-in this one replaces may already have its session, saved here.
    const replacing = snapshot.auth.status === 'signing-in';
    const owner = invalidate();
    cleanHome({ status: 'signing-in', user: null, message: null, option: personaId });
    try {
      // A pending sign-out's revoke is sent once before its saved cookie goes, and so is the
      // session of a sign-in this one replaced.
      await finishSignOut(owner, true);
      if (replacing) await revokeSession(owner, true);
      await clearSaved(owner);
      if (!config.developmentPersonaEnabled) {
        cleanHome({ status: 'signed-out', user: null, message: disabledMessage });
        return;
      }
      if (!['alex', 'sam', 'priya'].includes(personaId))
        throw new RequestError('Choose an available development persona.');
      parseSignIn(
        await request('/api/auth/demo-persona/sign-in', owner, {
          method: 'POST',
          body: { personaId },
          onAbandoned: revokeAbandoned,
        }),
      );
      if (!cookie)
        throw new RequestError('The server did not provide a usable session. Please try again.');
      await verifyAndLoad(owner);
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return;
      if (error instanceof AccountCleanupError) {
        // The session the reply gave is revoked, unless the failed account change already did.
        await failSession(owner, error.message, 'error', cookie);
        return;
      }
      const message =
        error instanceof RequestError && error.status === 404
          ? 'Development personas are unavailable. Check that the development server is in demo mode and seeded.'
          : error instanceof RequestError && error.status === 403
            ? 'Development persona sign-in was denied by the server.'
            : error instanceof RequestError
              ? error.message
              : 'Could not sign in with this development persona. Please try again.';
      // A session the reply already gave, such as when the check after it fails, is revoked.
      await failSession(owner, message, 'signed-out', cookie);
    }
  };

  const signInWithGoogle = async () => {
    // An OS account chooser cannot be aborted like fetch. Keep one active until it returns, and
    // one Google sign-in at a time until something replaces it.
    if (googleAttempt && (googleAttempt.choosing || current(googleAttempt.owner))) return;
    // As for a persona sign-in, a sign-in this one replaces may already have its session.
    const replacing = snapshot.auth.status === 'signing-in';
    const owner = invalidate();
    const attempt = { owner, choosing: false };
    googleAttempt = attempt;
    cleanHome({ status: 'signing-in', user: null, message: null, option: 'google' });
    try {
      await finishSignOut(owner, true);
      if (replacing) await revokeSession(owner, true);
      await clearSaved(owner);
      if (!googleEnabled || !dependencies.googleSignIn) {
        await failSession(owner, 'Google sign-in is not configured for this build.');
        return;
      }
      await verifyGoogleBackend(owner);
      attempt.choosing = true;
      const identity = await dependencies.googleSignIn().finally(() => {
        attempt.choosing = false;
      });
      assertCurrent(owner);
      if (identity.status !== 'success') {
        await failSession(
          owner,
          identity.status === 'cancelled'
            ? 'Sign-in cancelled. Choose Sign in with Google when you are ready.'
            : identity.message,
        );
        return;
      }
      if (!identity.idToken || !identity.nonce)
        throw new RequestError('Google did not return a usable identity. Please try again.');
      parseSignIn(
        await request('/api/auth/sign-in/social', owner, {
          method: 'POST',
          body: { provider: 'google', idToken: { token: identity.idToken, nonce: identity.nonce } },
          onAbandoned: revokeAbandoned,
        }),
      );
      if (!cookie)
        throw new RequestError('The server did not provide a usable session. Please try again.');
      await verifyAndLoad(owner);
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return;
      const message =
        error instanceof AccountCleanupError
          ? error.message
          : error instanceof RequestError && error.code?.toLowerCase() === 'email_not_allowed'
            ? 'This Google account is not invited to the beta. Choose an approved account.'
            : error instanceof RequestError && [401, 403].includes(error.status)
              ? 'Google sign-in was not accepted. Try again with an approved beta account.'
              : error instanceof RequestError
                ? error.message
                : 'Could not sign in with Google. Please try again.';
      // A session the reply already gave is revoked, unless a failed account change already did.
      await failSession(
        owner,
        message,
        error instanceof AccountCleanupError ? 'error' : 'signed-out',
        cookie,
      );
    } finally {
      if (googleAttempt === attempt) googleAttempt = null;
    }
  };

  /**
   * `reuse` (navigation, foreground) accepts reads verified within the display freshness
   * window; otherwise (a pull, Retry or a confirmed change) every read of the view is sent again.
   */
  const openGroup = (id: string, reuse = true, destination?: GroupDestination) =>
    showGroup(id, reuse, destination);
  /**
   * The same Group reopens on the destination already shown (an Expense task's return sets
   * it) and another Group starts on Expenses, unless `requested` names one. Only the shown
   * destination is read; the other is read when the member switches to it. The Group view on
   * screen (a refresh, or the read after a return) is read where it is, without navigating.
   * Its queries read the Group, then the Month's Expenses, then Balances (`groupQueries`).
   */
  const showGroup = async (id: string, reuse: boolean, requested?: GroupDestination) => {
    if (snapshot.auth.status !== 'authenticated') return;
    const owner = generation;
    const previousMonth = snapshot.financial.groupId === id ? snapshot.financial.month : undefined;
    const verified = snapshot.detail.id === id ? snapshot.detail.data : null;
    // Refreshing this account's same Group keeps its figures; another Group starts empty.
    const retained = Boolean(verified && snapshot.financial.groupId === id);
    const destination =
      requested ?? (snapshot.detail.id === id ? snapshot.destination : 'expenses');
    publishReadFreshness();
    const start: Partial<MobileSnapshot> = {
      share: { status: 'idle', url: null, message: null },
      detail: {
        status: 'loading',
        id,
        data: verified,
        message: null,
        refreshedAt: verified ? snapshot.detail.refreshedAt : null,
      },
      financial: retained ? snapshot.financial : { ...emptyFinancial(), groupId: id },
      keptDraft: snapshot.keptDraft?.groupId === id ? snapshot.keptDraft : null,
      // Events already read for this Group stay readable until Activity is read again.
      activity:
        retained && snapshot.activity.groupId === id && snapshot.activity.status !== 'denied'
          ? {
              ...snapshot.activity,
              selected: null,
              target: { status: 'none' },
              status: 'idle',
              moreStatus: 'idle',
              message: null,
            }
          : { ...emptyActivity(), groupId: id },
    };
    const at = route,
      shown = at.screen === 'group' && at.groupId === id;
    if (shown && at.destination === destination) publish({ ...snapshot, ...start });
    // Still on this Group's view, a return's scroll position still applies.
    else
      navigate(
        {
          ...groupAt(id, destination),
          restoreScroll: shown ? at.restoreScroll : null,
        },
        start,
      );
    // The view on screen, with its figures, is read again; anything else opens it anew.
    groupQueries.open(id, { again: shown && retained, previousMonth });
    const owns = groupQueries.ownsView();
    const showing = () => owns() && route.screen === 'group' && route.groupId === id;
    activityQueries.open(id, { again: shown && retained, fresh: !reuse });
    const kept = loadKeptDraft(id);
    try {
      if (!objectId.safeParse(id).success)
        throw new RequestError('This group is no longer available.', 404);
      const reading = groupQueries.read(owner, { fresh: !reuse });
      // Activity on screen is read with its Group (owner decision, 2026-10-06): beside it, and shown
      // once the Group's check passes. A Household's follows its Group read, which can add a due
      // recurring Expense and its event, as does a Group not known yet.
      const known = shownGroup(snapshot);
      const beside = !!known && known.category !== 'home';
      // Opening (`reuse`) waits for what it read to be saved; a pull or Retry only for the read.
      const activity = showingActivity()
        ? activityQueries.read(owner, {
            fresh: !reuse,
            saved: reuse,
            ...(beside ? {} : { after: reading }),
          })
        : null;
      await reading;
      if (!current(owner) || !showing() || snapshot.detail.id !== id || !snapshot.detail.data)
        return;
      // The member may have switched destination while the Group was read.
      if (showingActivity()) {
        await (activity ?? activityQueries.read(owner, { fresh: !reuse, saved: reuse }));
        // Read beside a Group that turned out to be a Household: its read can add a due
        // recurring Expense and its event, so Activity is read again after it (#180, Risk 8).
        if (activity && beside && snapshot.detail.data?.category === 'home' && showingActivity())
          await activityQueries.read(owner, { fresh: true, saved: reuse });
      } else if (overGroup()) await loadPendingPayment(id);
    } catch (error) {
      if (!current(owner) || !showing() || error instanceof Superseded) return;
      dropDeniedGroup(id, error);
    }
    await kept;
  };

  /**
   * The open Expense once its Group refuses this member: its changes are cleared and no read
   * still on its way can bring them back. A saved record being viewed gives way to a notice
   * that it's unavailable. A draft or a save that may already be recorded stays, since it lives
   * on this device and can still be recovered.
   */
  const withdrawExpense = (message: string): MobileSnapshot['expense'] => {
    const editor = snapshot.expense;
    const withdrawn = { ...editor, context: null, history: emptyExpenseHistory() };
    return ['detail', 'delete-review'].includes(editor.status)
      ? { ...withdrawn, status: 'blocked', draft: null, preview: null, latest: null, message }
      : withdrawn;
  };

  const evictGroupContent = (id: string, status: number, archived = false) => {
    if (persistentDrafts) toReviewQueries.lose(id);
    const message = archived ? groupArchived : groupRefused(status);
    const expense =
      snapshot.expense.groupId === id
        ? {
            ...withdrawExpense(message),
            ...(snapshot.expense.accessLost && snapshot.expense.status !== 'saving'
              ? { status: 'blocked' as const, message }
              : {}),
          }
        : snapshot.expense;
    publish({
      ...snapshot,
      groups: { ...snapshot.groups, data: snapshot.groups.data.filter((group) => group.id !== id) },
      home: emptyHome(),
      tagManager: snapshot.tagManager.groupId === id ? emptyTagManager() : snapshot.tagManager,
      detail:
        snapshot.detail.id === id
          ? {
              ...snapshot.detail,
              data: null,
              refreshedAt: null,
              status: status === 403 ? 'denied' : 'error',
              message,
            }
          : snapshot.detail,
      financial: snapshot.financial.groupId === id ? emptyFinancial() : snapshot.financial,
      activity:
        snapshot.activity.groupId === id
          ? { ...emptyActivity(), groupId: id, status: 'denied', message }
          : snapshot.activity,
      expense,
      // Nothing of the lost Group names anyone on the sheet any more (#334).
      settlement:
        snapshot.settlement.groupId === id
          ? {
              ...snapshot.settlement,
              group: null,
              balances: [],
              known: {},
              ...(snapshot.settlement.accessLost && snapshot.settlement.status !== 'saving'
                ? { status: 'blocked' as const, message }
                : {}),
            }
          : snapshot.settlement,
    });
  };

  /**
   * The member can no longer see this Group (denied, gone, or left): its reads, its saved copy on
   * this device and its content on screen go, and the Groups list and Home read again. A refusal
   * that arrives while that removal runs, such as one of the Expenses read beside the Group
   * (#219), is the same loss: it joins it.
   */
  // Only the Group's own refusal authorizes deleting its financial records (#233).
  const lostGroups = new Set<string>();
  const gainedGroup = (groupId: string) => {
    lostGroups.delete(groupId);
    invalidateReads(
      `group:${groupId}`,
      `ledger:${groupId}`,
      `balances:${groupId}`,
      'groups',
      'home',
    );
  };
  const clearLostRecords = async (groupId: string, owner: number) => {
    const lease = accountStorage();
    if (!lease || !current(owner) || !lostGroups.has(groupId)) return true;
    try {
      const removed = await lease.write(async () => {
        if (!lostGroups.has(groupId)) return false;
        await financialCleanup.erase(lease.accountId, groupId);
        return true;
      });
      if (!removed) return true;
      if (current(owner)) lostGroups.delete(groupId);
      if (current(owner))
        publish({
          ...snapshot,
          keptDraft: snapshot.keptDraft?.groupId === groupId ? null : snapshot.keptDraft,
          pendingPayment:
            snapshot.pendingPayment?.groupId === groupId ? null : snapshot.pendingPayment,
          drafts: snapshot.drafts.filter((draft) => draft.groupId !== groupId),
        });
      return true;
    } catch (error) {
      if (current(owner) && !(error instanceof Superseded)) {
        const message =
          'Could not remove this Group’s draft or unconfirmed save from this device. Please retry.';
        publish({
          ...snapshot,
          expense:
            snapshot.expense.groupId === groupId
              ? { ...snapshot.expense, message }
              : snapshot.expense,
          settlement:
            snapshot.settlement.groupId === groupId
              ? { ...snapshot.settlement, message }
              : snapshot.settlement,
          groups: { ...snapshot.groups, message },
        });
      }
      return false;
    }
  };
  const unlistedChecks = new Map<string, { owner: number; reading: Promise<void> }>();
  let unlistedTail: Promise<void> = Promise.resolve();
  const checkUnlistedRecords = async (listed: Set<string>, owner: number) => {
    const lease = accountStorage();
    if (!lease || !current(owner)) return;
    let ids: string[];
    try {
      const widgetIds = await widgets.unlistedGroups(listed);
      ids = await lease.write(async () => {
        const ids = new Set<string>(widgetIds);
        for (const records of [
          dependencies.expenseDrafts,
          dependencies.settlementAttempts,
          dependencies.draftRequests,
          dependencies.tagRequests,
        ]) {
          const keys = records?.keys
            ? await records.keys(lease.accountId)
            : records?.list
              ? (await records.list(lease.accountId)).map(({ groupId }) => groupId)
              : [];
          for (const id of keys) if (!listed.has(id)) ids.add(id);
        }
        return [...ids];
      });
    } catch {
      return;
    }
    for (const id of ids) {
      if (!current(owner)) return;
      if (unlistedChecks.get(id)?.owner === owner) continue;
      const reading = unlistedTail.then(async () => {
        if (!current(owner)) return;
        if (lostGroups.has(id)) {
          if (!onLostForm(id)) await clearLostRecords(id, owner);
          return;
        }
        try {
          const group = parseGroup(await request('/api/groups/' + id, owner));
          if (current(owner)) widgets.confirmedGroup(id);
          if (
            current(owner) &&
            group.id === id &&
            !group.members.some((member) => member.user.id === lease.accountId)
          )
            await forgetGroup(id, 403, owner);
        } catch {
          // Only an authoritative refusal changes parts; another list may try again.
        }
      });
      unlistedChecks.set(id, { owner, reading });
      unlistedTail = reading.catch(() => undefined);
      void reading
        .finally(() => {
          if (unlistedChecks.get(id)?.reading === reading) unlistedChecks.delete(id);
        })
        .catch(() => undefined);
    }
  };

  const onLostForm = (groupId: string) =>
    (snapshot.screen === 'expense' && snapshot.expense.groupId === groupId) ||
    (snapshot.screen === 'settlement' && snapshot.settlement.groupId === groupId);
  const forgetGroup = (
    groupId: string,
    status: number,
    owner: number,
    financialRefusal = true,
    archivedWidget = false,
  ) => {
    if (!current(owner)) return Promise.resolve();
    tagOwners.delete(groupId);
    // Its kept Tag change goes with its other records; the next open reads what is left.
    unconfirmedTags.delete(groupId);
    if (financialRefusal) {
      lostGroups.add(groupId);
      if (snapshot.screen === 'expense' && snapshot.expense.groupId === groupId)
        publish({ ...snapshot, expense: { ...snapshot.expense, accessLost: true } });
      if (snapshot.screen === 'settlement' && snapshot.settlement.groupId === groupId)
        publish({ ...snapshot, settlement: { ...snapshot.settlement, accessLost: true } });
    }
    const running = forgetting.get(groupId);
    const lease = financialRefusal ? accountStorage() : null;
    const recorded = lease
      ? lease
          .write(async () => {
            if (lostGroups.has(groupId)) await financialCleanup.mark(lease.accountId, groupId);
          })
          .catch((error) => {
            if (current(owner) && !(error instanceof Superseded))
              publish({
                ...snapshot,
                expense:
                  snapshot.expense.groupId === groupId
                    ? { ...snapshot.expense, message: financialCleanupMessage }
                    : snapshot.expense,
                settlement:
                  snapshot.settlement.groupId === groupId
                    ? { ...snapshot.settlement, message: financialCleanupMessage }
                    : snapshot.settlement,
                groups: { ...snapshot.groups, message: financialCleanupMessage },
              });
          })
      : Promise.resolve();
    if (running?.owner === owner)
      return Promise.all([recorded, running.removal]).then(() => undefined);
    // Eviction locks the active form at once; its queued intent survives a process restart.
    const removal = Promise.all([recorded, removeGroup(groupId, status, owner, archivedWidget)])
      .then(() => undefined)
      .finally(() => {
        if (forgetting.get(groupId)?.removal === removal) forgetting.delete(groupId);
      });
    forgetting.set(groupId, { owner, removal });
    return removal;
  };
  const forgetting = new Map<string, { owner: number; removal: Promise<void> }>();
  const removeGroup = async (
    groupId: string,
    status: number,
    owner: number,
    archivedWidget = false,
  ) => {
    const scopes = [
      `group:${groupId}`,
      `ledger:${groupId}`,
      `balances:${groupId}`,
      'groups',
      'home',
    ];
    // The app still refuses archived Groups; widgets retain their verified final balance.
    const widgetEviction = archivedWidget
      ? widgets.archiveGroup(groupId)
      : widgets.forgetGroup(groupId, true);
    // Its views observe nothing more, so their removed queries are never read back (F5). A Month
    // may hold its Expenses: it leaves the screen and this phone, and is read again (#1274).
    void spendingQueries.lose();
    groupQueries.lose(groupId);
    expenseQueries.lose(groupId);
    activityQueries.lose(groupId);
    // A Groups list read before this could list it again, unless the latest one already leaves it
    // out: that list, still being saved perhaps, stands (#219, a read beside the Group's).
    const listed = !listedGroups || listedGroups.has(groupId);
    // The Group leaves the screen in the publish that shows Home's queries reading again.
    homeQueries.quietly(() => {
      invalidateReads(...scopes.filter((scope) => listed || scope !== 'groups'));
      evictGroupContent(groupId, status, archivedWidget);
    });
    const lease = accountStorage(),
      time = now();
    if (!lease) return;
    try {
      // The persister's rows of this Group, its lists and Home.
      await lease.write(async () => {
        await groupQueries.forget(lease.accountId, groupId, 'group');
        await expenseQueries.forget(lease.accountId, groupId);
        await activityQueries.forget(lease.accountId, groupId);
        await homeQueries.forget(lease.accountId);
        // A saved Month may hold the Group's Expenses (#1274).
        await spendingQueries.forget(lease.accountId);
      });
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) throw error;
      // A saved copy that can't be removed is never shown again; the member stays signed in (#212).
      untrusted.mark(lease.accountId, scopes, time);
    }
    await widgetEviction;
    if (!onLostForm(groupId)) await clearLostRecords(groupId, owner);
  };

  const dropDeniedGroup = (id: string, error: unknown): boolean => {
    if (!(error instanceof RequestError) || ![403, 404].includes(error.status)) return false;
    if (persistentDrafts) toReviewQueries.lose(id);
    groupQueries.lose(id);
    expenseQueries.lose(id);
    activityQueries.lose(id);
    // A Groups list or Home figures read before this, still running or not, never bring it back.
    homeQueries.quietly(() => invalidateReads('groups', 'home'));
    publish({
      ...snapshot,
      groups: { ...snapshot.groups, data: snapshot.groups.data.filter((group) => group.id !== id) },
      detail: {
        status: error.status === 403 ? 'denied' : 'error',
        id,
        data: null,
        message: error.message,
        refreshedAt: null,
      },
      financial: emptyFinancial(),
      activity:
        snapshot.activity.groupId === id
          ? { ...emptyActivity(), groupId: id, status: 'denied', message: error.message }
          : snapshot.activity,
      home: emptyHome(),
      share: { status: 'idle', url: null, message: null },
    });
    return true;
  };

  /** The Group, or the Record payment sheet over it. */
  const overGroup = () => ['group', 'settlement'].includes(snapshot.screen);
  /**
   * The Group's unconfirmed payment, read from this device. Balances offers it whatever the
   * suggestions say, so a payment whose response was lost can always be retried.
   */
  const loadPendingPayment = async (groupId: string) => {
    if (snapshot.auth.user && financialCleanup.blocked(snapshot.auth.user.id, groupId)) return;
    const owner = generation,
      read = ++pendingRequest,
      lease = accountStorage(),
      storage = dependencies.settlementAttempts;
    if (!lease || !storage) return;
    let pending: PendingPayment | null;
    try {
      const stored = await lease.write(() => storage.load(lease.accountId, groupId));
      pending =
        stored === null
          ? null
          : { groupId, draft: parseSettlementAttempt(stored, lease.accountId, groupId).draft };
    } catch (error) {
      if (error instanceof Superseded || !current(owner)) return;
      // An unreadable record is left as it is; the sheet says so when it's opened.
      pending = { groupId, draft: null };
    }
    if (!current(owner) || read !== pendingRequest || snapshot.detail.id !== groupId) return;
    if (JSON.stringify(pending) !== JSON.stringify(snapshot.pendingPayment))
      publish({ ...snapshot, pendingPayment: pending });
  };
  /**
   * The Group's kept Expense draft, read from this device so Expenses can offer it. Reading
   * never opens or changes it.
   */
  const loadKeptDraft = async (groupId: string) => {
    if (snapshot.auth.user && financialCleanup.blocked(snapshot.auth.user.id, groupId)) return;
    const owner = generation,
      read = ++keptDraftRequest,
      lease = accountStorage(),
      storage = dependencies.expenseDrafts;
    if (!lease || !storage) return;
    let kept: KeptDraft | null;
    try {
      const stored = await lease.write(() => storage.load(lease.accountId, groupId));
      const record =
        stored === null ? null : parseStoredExpenseDraft(stored, lease.accountId, groupId);
      kept = record && {
        groupId,
        draft: {
          description: record.draft.description.trim(),
          amount: enteredAmount(record.draft.amount, record.draft.currency),
          currency: record.draft.currency,
          edit: !!record.draft.original,
        },
        unconfirmed: !!(record.attempt || record.mutation),
      };
    } catch (error) {
      if (error instanceof Superseded || !current(owner)) return;
      // An unreadable record is left as it is; opening it explains the problem.
      kept = { groupId, draft: null, unconfirmed: false };
    }
    if (!current(owner) || read !== keptDraftRequest || snapshot.detail.id !== groupId) return;
    if (JSON.stringify(kept) !== JSON.stringify(snapshot.keptDraft))
      publish({ ...snapshot, keptDraft: kept });
  };
  /**
   * The view's Group, Expenses and Balances read from `from` on (`groupQueries`), with the Group's
   * unconfirmed payment, which Balances offers, read from this device alongside.
   */
  const readFinancial = async (from: Step, fresh = false) => {
    const groupId = overGroup() ? snapshot.detail.data?.id : undefined;
    const pending = groupId ? loadPendingPayment(groupId) : null;
    const owner = generation,
      view = route;
    try {
      await groupQueries.read(owner, { from, fresh });
    } catch (error) {
      if (current(owner) && view === route && groupId && !(error instanceof Superseded))
        dropDeniedGroup(groupId, error);
    }
    await pending;
  };
  /** Retry always reads again. */
  const refreshBalances = () => readFinancial('balances', true);
  /**
   * The All time card's currency switch on a Trip (#730), as on the web's Trip summary: its
   * figures in `currency`, read on their own, never converted. The currency stays chosen until
   * the Group opens again.
   */
  const chooseTripCurrency = async (currency: string) => {
    const { financial } = snapshot;
    if (
      snapshot.auth.status !== 'authenticated' ||
      route.screen !== 'group' ||
      route.destination !== 'expenses' ||
      !financial.trip ||
      !getCurrency(currency) ||
      financial.trip.chosen === currency
    )
      return;
    publish({
      ...snapshot,
      financial: { ...financial, trip: { ...financial.trip, chosen: currency } },
    });
    await readFinancial('trip');
  };

  const selectMonth = async (month: string | null) => {
    const at = route;
    if (
      snapshot.auth.status !== 'authenticated' ||
      at.screen !== 'group' ||
      snapshot.detail.data?.category !== 'home'
    )
      return;
    if (month !== null) expenseMonthRange(month);
    const { financial } = snapshot;
    // A return's pages of the Month being left, still being read, go with that read: they were
    // never shown, and that Month is read from its first page when it shows again.
    if (at.reread?.expenses && at.reread.expenses.month !== month)
      groupQueries.dropReturn(at.reread.expenses);
    // The member chose another view: an earlier position, offer or Expense range no longer applies.
    navigate(
      {
        ...at,
        restoreScroll: null,
        reread: at.reread && { ...at.reread, expenses: null },
      },
      {
        snackbar: null,
        financial: {
          ...financial,
          month,
          // A different Month never shows the previous Month's Expenses under its label.
          expenses: month === financial.month ? financial.expenses : emptyExpenses(month),
        },
      },
    );
    await readFinancial('expenses');
  };

  /** Retry always reads again, the pages loaded too (M1-3). */
  const refreshExpenses = () => readFinancial('expenses', true);
  /** The next older page; past 5 pages the list slides, and the newest page drops (M7-2). */
  const loadMoreExpenses = () => groupQueries.loadMore(generation);
  /** The page before the list once it has slid: the oldest page drops (M7-2). */
  const loadNewerExpenses = () => groupQueries.loadNewer(generation);

  const showingActivity = () => snapshot.screen === 'group' && snapshot.destination === 'activity';

  /**
   * Switch the Group's bottom-navigation destination. Content already read stays as it is;
   * a destination is read only when it hasn't been read since the Group was opened.
   * Expenses and Balances share one read, because Balances follow the Expense read.
   */
  const selectDestination = async (destination: GroupDestination) => {
    const at = route;
    if (
      snapshot.auth.status !== 'authenticated' ||
      at.screen !== 'group' ||
      destination === at.destination
    )
      return;
    const groupId = snapshot.detail.id;
    navigate(
      { ...at, destination },
      {
        activity:
          groupId && snapshot.activity.groupId !== groupId
            ? { ...emptyActivity(), groupId }
            : snapshot.activity,
      },
    );
    // A Group read still in flight reads the destination shown when it completes.
    if (snapshot.detail.status === 'loading' || !snapshot.detail.data) return;
    // Read unless verified within the freshness window (#181, M1-6).
    if (destination === 'activity') await activityQueries.read(generation, { saved: true });
    else if (
      snapshot.financial.groupId === groupId &&
      (at.destination === 'activity' || snapshot.financial.expenses.status === 'idle')
    ) {
      // Read unless verified within the freshness window; a Group shown from this phone's copy is
      // read again beside them, since that copy keeps the offline banner (#682).
      const rereadGroup = savedGroupShown(snapshot.detail);
      await readFinancial(rereadGroup ? 'group' : 'expenses');
      // Back on Activity while its Group was read, which skipped reading it: Activity follows.
      if (rereadGroup && showingActivity() && snapshot.detail.id === groupId)
        await activityQueries.read(generation, { saved: true });
    }
  };

  const notificationSeen = new Map<string, number>();
  const heldTaskProtected = () => notificationTaskProtected(snapshot);
  const matchingNotification = (event: NotificationEnvelope) =>
    snapshot.auth.status === 'authenticated' &&
    notificationAuthorized(event, {
      accountId: snapshot.auth.user?.id,
      environment: config.googleEnvironment ?? 'development',
      confirmed: snapshot.notifications.confirmed,
      now: now(),
    });
  const checkedNotification = async (value: unknown) => {
    const event = parseNotificationEnvelope(value, now());
    if (
      !event ||
      snapshot.auth.status !== 'authenticated' ||
      snapshot.notifications.status === 'pending'
    )
      return null;
    const owner = generation;
    const confirmed = await notifications.read();
    return confirmed && current(owner) && matchingNotification(event) ? event : null;
  };
  /**
   * Returns whether the phone may show the fixed generic alert. Never navigates or writes money.
   * Only a visible app (`visible`, the default) refreshes its open Group quietly in place of the
   * alert; in the background the alert shows whatever the route is (#968).
   */
  const receiveNotification = async (
    value: unknown,
    { visible = true }: { visible?: boolean } = {},
  ) => {
    const event = await checkedNotification(value);
    if (!event) return false;
    for (const [id, expiry] of notificationSeen) if (expiry <= now()) notificationSeen.delete(id);
    if (notificationSeen.has(event.eventId)) return false;
    notificationSeen.set(event.eventId, Date.parse(event.expiresAt));
    while (notificationSeen.size > 1024)
      notificationSeen.delete(notificationSeen.keys().next().value!);
    const owner = generation;
    const receiptRoute = route;
    const quiet =
      visible &&
      route.screen === 'group' &&
      route.groupId === event.groupId &&
      !heldTaskProtected();
    ledgerChanged(event.groupId);
    await removeLedgerCopies(event.groupId, owner);
    if (!current(owner)) return false;
    const stillQuiet = quiet && route === receiptRoute && !heldTaskProtected();
    if (stillQuiet) await openGroup(event.groupId, false);
    return current(owner) && !stillQuiet;
  };
  const checkHeldGroup = async (groupId: string) => {
    try {
      await request('/api/groups/' + groupId, generation);
      return 'allowed' as const;
    } catch (error) {
      if (error instanceof RequestError && [403, 404].includes(error.status))
        return 'refused' as const;
      throw error;
    }
  };
  const heldUpdate = createHeldUpdate({
    read: () => ({
      generation,
      accountId: snapshot.auth.status === 'authenticated' ? snapshot.auth.user!.id : null,
      protected: heldTaskProtected(),
      notificationOpening: snapshot.notificationOpening,
      heldNotification: snapshot.heldNotification,
      heldNotificationNotice: snapshot.heldNotificationNotice,
      heldNotificationSource: snapshot.heldNotificationSource,
    }),
    publish: (fields) => publish({ ...snapshot, ...fields }),
    notification: async (value) => {
      const event = await checkedNotification(value);
      return event
        ? {
            kind: 'offer',
            destination: {
              accountId: event.accountId,
              valid: () => matchingNotification(event),
              check: () => checkHeldGroup(event.groupId),
              async open(_owns, access) {
                // A refused hint uses the existing unavailable view and saved-copy cleanup too.
                await openGroup(event.groupId, false, 'activity');
                return {
                  status:
                    access === 'refused'
                      ? 'refused'
                      : snapshot.activity.status === 'error' || snapshot.detail.status === 'error'
                        ? 'unavailable'
                        : 'completed',
                };
              },
            },
          }
        : null;
    },
    widget: (target) => {
      const admitted = (): HeldAdmission => ({
        kind: 'open',
        destination: {
          accountId: snapshot.auth.status === 'authenticated' ? snapshot.auth.user!.id : null,
          valid: () => true,
          ...(typeof target !== 'string' && target.kind !== 'setup'
            ? { check: () => checkHeldGroup(target.groupId) }
            : {}),
          async open(owns, access) {
            await navigateWidget(target, owns);
            const intended =
              target === 'create-group'
                ? snapshot.screen === 'create'
                : typeof target !== 'string' &&
                    (target.kind === 'expense' || target.kind === 'expense-tag')
                  ? snapshot.screen === 'expense' && snapshot.expense.groupId === target.groupId
                  : typeof target !== 'string' &&
                      (target.kind === 'settle' || target.kind === 'record-payment')
                    ? snapshot.screen === 'settlement' &&
                      snapshot.settlement.groupId === target.groupId
                    : false;
            if (heldTaskProtected() && !intended)
              return { status: 'completed', task: 'interrupted' };
            const failed =
              access !== 'refused' &&
              (typeof target !== 'string' && target.kind !== 'setup'
                ? snapshot.detail.status === 'error'
                : target !== 'create-group' &&
                  typeof target === 'string' &&
                  snapshot.groups.status === 'error');
            return failed
              ? { status: 'unavailable' }
              : access === 'refused'
                ? { status: 'refused' }
                : { status: 'completed', ...(intended ? { task: 'intended' } : {}) };
          },
        },
      });
      if (widgetRestore) return widgetRestore.then(admitted);
      if (snapshot.auth.status === 'restoring') return restore().then(admitted);
      return admitted();
    },
  });
  const openHeldUpdate = () => heldUpdate.act({ kind: 'open' });
  const consumeHeldUpdateNotice = (owner: NonNullable<MobileSnapshot['heldNotification']>) =>
    void heldUpdate.act({ kind: 'consume-notice', owner });
  const dismissHeldUpdate = (owner: NonNullable<MobileSnapshot['heldNotification']>) =>
    void heldUpdate.act({ kind: 'dismiss', owner });
  const tapNotification = (value: unknown) => heldUpdate.accept({ source: 'notification', value });

  /** Open a Group on its Activity destination. */
  const openActivity = async (groupId: string) => {
    if (snapshot.auth.status !== 'authenticated' || expenseNavigationBlocked()) return;
    if (snapshot.screen === 'group' && snapshot.detail.id === groupId)
      return selectDestination('activity');
    await openGroup(groupId, true, 'activity');
  };
  /** Pull or Retry: every page loaded is read again (M1-3). */
  const refreshActivity = () => activityQueries.refresh(generation);
  /** The next older page; past 5 pages Activity slides, and the newest page drops (M7-2). */
  const loadMoreActivity = () => activityQueries.loadOlder(generation);
  /** The page before Activity's window once it has slid: the oldest page drops (M7-2). */
  const loadNewerActivity = () => activityQueries.loadNewer(generation);
  /** Opens an event: what was recorded, and the Expense it names as it is now (#219, #220). */
  const selectActivity = (
    eventId: string,
    origin: { scrollY?: number; anchor?: ScrollAnchor } = {},
  ) => activityQueries.select(eventId, generation, origin);
  /** The list keeps its loaded pages; only the position needs restoring after the short detail. */
  const closeActivityDetail = () => {
    const { origin } = snapshot.activity;
    activityQueries.close();
    if (
      route.screen === 'group' &&
      route.destination === 'activity' &&
      snapshot.activity.status === 'ready' &&
      origin?.groupId === route.groupId
    )
      navigate(
        {
          ...route,
          restoreScroll: {
            groupId: origin.groupId,
            y: origin.scrollY,
            request: scrollRequests + 1,
            ...(origin.anchor ? { anchor: origin.anchor } : {}),
          },
        },
        {},
      );
  };
  /**
   * An event about an Expense opens that Expense's record, and Back returns to Activity;
   * any other event, such as a payment, opens what was recorded.
   */
  const openActivityEvent = async (
    eventId: string,
    origin: { scrollY?: number; anchor?: ScrollAnchor } = {},
  ) => {
    const { activity } = snapshot;
    const event = activity.events.find((item) => item._id === eventId);
    const expenseId = event && activityExpenseId(event);
    if (!expenseId || !showingActivity() || activity.status !== 'ready' || !activity.groupId)
      return selectActivity(eventId, origin);
    await openExpense(activity.groupId, expenseId, origin);
  };

  // The phone's day, which follows its zone while the app runs (#1298).
  const today = () => phoneDay(now());
  const revalidateExpense = (
    validation: ExpenseValidation,
    draft: ExpenseDraft,
    context: ExpenseContext | null,
  ): ExpenseValidation => ({
    ...validation,
    errors: visibleExpenseErrors(validateExpenseDraft(draft, context, today()), validation),
  });
  /** Explain every invalid field and request focus on the first; nothing is sent. */
  const rejectInvalidExpense = (
    editor: ExpenseEditor,
    draft: ExpenseDraft,
    context: ExpenseContext | null,
  ) => {
    const errors = validateExpenseDraft(draft, context, today());
    const field = expenseFields.find((name) => errors[name]);
    if (!field) return false;
    publish({
      ...snapshot,
      expense: {
        ...editor,
        context,
        status: 'editing',
        message: expenseCorrectionSummary(errors),
        validation: {
          ...editor.validation,
          submitted: true,
          errors,
          focus: { field, request: (editor.validation.focus?.request ?? 0) + 1 },
        },
      },
    });
    return true;
  };
  /**
   * After the server refused the draft's currency (422 CURRENCY_MISMATCH), the Group's currencies
   * as they are now (#755): its sheet offers only those, and the amount says at once why its own
   * is gone. Unread, the refusal's message stands and the next Save checks the Group live.
   */
  const recheckExpenseCurrencies = async (groupId: string, owner: number, view: Route) => {
    try {
      const context = parseExpenseContext(await request(`/api/groups/${groupId}`, owner));
      const editor = snapshot.expense;
      if (
        !current(owner) ||
        view !== route ||
        snapshot.screen !== 'expense' ||
        editor.groupId !== groupId ||
        context.group.id !== groupId ||
        !editor.draft
      )
        return;
      if (!rejectInvalidExpense(editor, editor.draft, context))
        publish({ ...snapshot, expense: { ...editor, context } });
    } catch {
      /* The refusal's message stands. */
    }
  };
  const touchExpenseField = (field: ExpenseField) => {
    const editor = snapshot.expense;
    if (
      snapshot.screen !== 'expense' ||
      editor.status !== 'editing' ||
      !editor.draft ||
      editor.validation.touched.includes(field)
    )
      return;
    publish({
      ...snapshot,
      expense: {
        ...editor,
        validation: revalidateExpense(
          { ...editor.validation, touched: [...editor.validation.touched, field] },
          editor.draft,
          editor.context,
        ),
      },
    });
  };

  // A draft write still pending doesn't block leaving: closing waits for it.
  const expenseNavigationBlocked = () =>
    (snapshot.screen === 'expense' &&
      (snapshot.expense.status === 'saving' || snapshot.expense.persistence === 'error')) ||
    (snapshot.screen === 'settlement' && snapshot.settlement.status === 'saving');

  let draftWrite: Promise<void> = Promise.resolve();
  /** A Save accepted while Back waits for a draft write wins: Back then stays on the form. */
  let closeRequest = 0;
  /** The record × returned to (#664): a second × while it opens is the same tap again. */
  let closedToRecord: Route | null = null;
  /**
   * Save and close wait for the latest draft write, so nothing is sent or left from entries
   * this device doesn't hold. False when those entries couldn't be stored.
   */
  const draftWritten = async () => {
    let pending: Promise<void>;
    do {
      pending = draftWrite;
      await pending;
    } while (pending !== draftWrite);
    return snapshot.expense.persistence === 'saved';
  };

  /** Opening from the Group's own view records where to return; other entry is direct. */
  const expenseReturn = (
    groupId: string,
    scrollY = 0,
    anchor?: ScrollAnchor,
  ): GroupReturnContext | null => {
    // Retry, Discard and Use saved version reopen the same task, which keeps its origin.
    if (route.screen === 'expense' && route.groupId === groupId) return route.returnTo;
    if (
      route.screen !== 'group' ||
      snapshot.detail.id !== groupId ||
      snapshot.financial.groupId !== groupId
    )
      return null;
    const { expenses, month } = snapshot.financial;
    const { activity, destination } = snapshot;
    const firstPage = expenses.month === month ? (expenses.firstPage ?? 1) : 1;
    return {
      groupId,
      month,
      scrollY: Number.isFinite(scrollY) ? Math.max(0, scrollY) : 0,
      ...(anchor && anchor.key && Number.isFinite(anchor.offset)
        ? { anchor: { key: anchor.key, offset: anchor.offset } }
        : {}),
      pages: expenses.month === month && expenses.pagination ? expenses.pagination.page : 1,
      // Only once the list has slid past the newest page (#215).
      ...(firstPage > 1 ? { firstPage } : {}),
      destination,
      ...(destination === 'activity' &&
      activity.groupId === groupId &&
      (activity.firstPage ?? 1) > 1
        ? { activityFirstPage: activity.firstPage }
        : {}),
      activityPages:
        destination === 'activity' && activity.groupId === groupId && activity.pagination
          ? activity.pagination.page
          : 1,
    };
  };

  const requireExpenseAccess = (context: ExpenseContext, groupId: string, accountId: string) => {
    if (context.group.id !== groupId)
      throw new RequestError('The server returned a different Group. Please retry.', 500);
    if (!context.group.members.some((member) => member.user.id === accountId))
      throw new RequestError('You no longer have access to this Group.', 403);
  };
  const blankExpense = (
    context: ExpenseContext,
    accountId: string,
    month: string | null,
  ): ExpenseDraft => ({
    amount: '',
    // Where the member's latest Expense here was, as on the web (#720).
    currency: startingExpenseCurrency(context.group, context.group.latestExpenseCurrency),
    description: '',
    date: month && month < phoneMonth(now()) ? expenseMonthRange(month).dateTo : today(),
    payerId: accountId,
    multiPayer: false,
    payers: [],
    splitMethod: 'equal',
    splitValues: {},
    participantIds: context.group.members.map((member) => member.user.id),
    category: 'other',
    tagId: '',
    notes: '',
  });
  /** The check's outcome, which offers no Tags while a Tag change made here is unconfirmed. */
  const checkedContext = (
    check: NonNullable<ExpenseEditor['contextCheck']>,
    groupId: string,
    next: Partial<NonNullable<ExpenseEditor['contextCheck']>>,
  ): NonNullable<ExpenseEditor['contextCheck']> => {
    const checked = { ...check, ...next };
    if (unconfirmedTags.has(groupId)) checked.tagChange = true;
    else delete checked.tagChange;
    return checked;
  };
  /**
   * Offline, a form's Tags come from the newer of the Group's two saved reads: the Group's own,
   * or its Tags (#638); from neither while a Tag change made here is unconfirmed, when the Tag
   * waits for the live check. Online, they're the Group's, as read.
   */
  const withSavedTags = async (context: ExpenseContext): Promise<ExpenseContext> => {
    const groupId = snapshot.expense.groupId;
    if (!groupId || unconfirmedTags.has(groupId)) return context;
    const envelope = queryClient.getQueryData<Envelope>(groupKey(account(), groupId));
    if (envelope?.source !== 'saved') return context;
    const saved = await groupQueries.savedTags(groupId).catch(() => null);
    if (!saved || saved.refreshedAt <= envelope.refreshedAt) return context;
    return {
      ...context,
      tags: saved.tags.map(({ id, name, isArchived, isDeleted }) => ({
        id,
        name,
        isArchived,
        isDeleted,
      })),
    };
  };
  const failExpenseOpening = (error: unknown) => {
    const editor = snapshot.expense;
    if (
      !editor.contextCheck ||
      snapshot.screen !== 'expense' ||
      editor.accessLost ||
      error instanceof Superseded
    )
      return;
    publish({
      ...snapshot,
      expense: {
        ...editor,
        preview: null,
        status: editor.draft ? editor.status : 'blocked',
        contextCheck: checkedContext(editor.contextCheck, editor.groupId!, { status: 'failed' }),
        message: expenseFailureMessage(
          error,
          'Could not check this Group. Your entries are kept. Please retry.',
        ),
      },
    });
  };
  const acceptExpenseOpening = async (checked: ExpenseContext) => {
    const context = await withSavedTags(checked);
    const editor = snapshot.expense;
    if (snapshot.screen !== 'expense' || editor.status === 'saving' || editor.accessLost) return;
    const check = editor.contextCheck;
    if (!check) return publish({ ...snapshot, expense: { ...editor, context } });
    const envelope = queryClient.getQueryData<Envelope>(groupKey(account(), editor.groupId!));
    const saved = envelope?.source === 'saved';
    const defaults =
      check.initialize && snapshot.auth.user
        ? blankExpense(context, snapshot.auth.user.id, snapshot.financial.month)
        : null;
    const blank =
      defaults && editor.blank
        ? {
            ...editor.blank,
            currency: defaults.currency,
            payerId: defaults.payerId,
            participantIds: defaults.participantIds,
          }
        : (defaults ?? editor.blank);
    const draft =
      editor.draft && check.initialize && blank
        ? {
            ...editor.draft,
            payerId: blank.payerId,
            participantIds: blank.participantIds,
            // A typed amount keeps its currency until the member explicitly reviews it, and a
            // currency the member picked stays picked (#720).
            currency:
              editor.draft.amount || editor.draft.currency !== editor.blank?.currency
                ? editor.draft.currency
                : blank.currency,
          }
        : editor.draft;
    publish({
      ...snapshot,
      expense: {
        ...editor,
        context,
        blank,
        contextCheck: saved
          ? checkedContext(check, editor.groupId!, {
              status: 'saved',
              saved: true,
              refreshedAt: envelope?.refreshedAt ?? check.refreshedAt,
            })
          : undefined,
        message: check.status === 'failed' ? null : editor.message,
        preview: saved ? null : draft ? previewExpense(draft) : null,
      },
    });
    // The existing strict draft queue stores reconciled defaults with the latest ordinary entries.
    if (draft && draft !== editor.draft) await updateExpenseDraft(draft);
  };
  const checkExpenseOpening = async (owner: number, wanted: () => boolean) => {
    const groupId = snapshot.expense.groupId!;
    const view = route;
    try {
      const context = parseExpenseContext(await expenseQueries.group(owner, { wanted }));
      if (!current(owner) || !wanted()) return;
      requireExpenseAccess(context, groupId, snapshot.auth.user!.id);
      // A cold open has no currency or members to invent: only now can its blank exist.
      if (!snapshot.expense.draft && snapshot.auth.user) {
        const blank = blankExpense(context, snapshot.auth.user.id, snapshot.financial.month);
        publish({
          ...snapshot,
          expense: { ...snapshot.expense, draft: blank, blank, status: 'editing' },
        });
      }
      expenseQueries.check();
      await acceptExpenseOpening(context);
    } catch (error) {
      const denied = error instanceof RequestError && [403, 404].includes(error.status);
      if (
        !current(owner) ||
        view !== route ||
        (!denied && !wanted()) ||
        error instanceof Superseded
      )
        return;
      if (denied) refuseExpenseGroup(groupId, error);
      else failExpenseOpening(error);
    }
  };
  /**
   * Opens a new Expense, a Group's draft, or a saved Expense's record. `keptEdit`: × on an edit
   * begun on that record returns to it, which then shows the saved Expense with the edit beside it
   * (#664); opened any other way, an edit kept for it opens on its form, to resume or discard.
   * Each open is one of the reads under way that the connection's return waits for (#694).
   */
  const openExpense = (...open: Parameters<typeof openExpenseNow>) =>
    trackRead(openExpenseNow(...open));
  const openExpenseNow = async (
    groupId: string,
    expenseId?: string,
    origin: { scrollY?: number; anchor?: ScrollAnchor } = {},
    keptEdit = false,
  ) => {
    if (snapshot.auth.status !== 'authenticated' || !snapshot.auth.user) return;
    const owner = generation;
    const accountId = snapshot.auth.user.id;
    const month = snapshot.financial.groupId === groupId ? snapshot.financial.month : null;
    const returnTo = expenseReturn(groupId, origin.scrollY, origin.anchor);
    // From a day on Spending, Back returns there (#1276).
    const spending = route.screen === 'spending' ? { spending: route } : {};
    // Its Back names Spending (#1283).
    const fromSpending = route.screen === 'spending' ? { fromSpending: true } : {};
    // Try again, Retry and Discard reopen the same task, as for its origin: the record × returned
    // to opens as that record again, with the kept edit beside it (QA review of #671).
    const keeps =
      keptEdit ||
      (route.screen === 'expense' &&
        route.groupId === groupId &&
        !!expenseId &&
        snapshot.expense.requestedExpenseId === expenseId &&
        !!snapshot.expense.keptEdit);
    const kept = keeps ? { keptEdit: true } : {};
    if (financialCleanup.blocked(accountId, groupId)) {
      navigate(
        { screen: 'expense', groupId, returnTo, ...spending },
        {
          expense: {
            ...emptyExpenseEditor(),
            groupId,
            status: 'blocked',
            message: financialCleanupMessage,
            ...kept,
            ...fromSpending,
          },
        },
      );
      return;
    }
    // Keep the current screen while local recovery is checked for a warm new form. Once it
    // answers, opening and publishing the form need no network wait (#366). A route/account
    // change meanwhile cancels the open, and a second tap cannot replace the first open.
    const from = route;
    const recovered =
      !expenseId && snapshot.keptDraft?.groupId !== groupId && verifiedGroup(groupId)
        ? await (async () => {
            const lease = accountStorage();
            if (!lease || !dependencies.expenseDrafts)
              throw new Error('Draft storage is unavailable.');
            return {
              ok: true as const,
              stored: await lease.write(() => dependencies.expenseDrafts!.load(accountId, groupId)),
            };
          })().catch((error: unknown) => ({ ok: false as const, error }))
        : null;
    if (!current(owner) || from !== route) return;
    publishReadFreshness();
    expenseQueries.open(groupId);
    navigate(
      { screen: 'expense', groupId, returnTo, ...spending },
      {
        expense: {
          ...emptyExpenseEditor(),
          groupId,
          requestedExpenseId: expenseId ?? null,
          status: 'loading',
          returnTo,
          ...kept,
          ...fromSpending,
        },
      },
    );
    const view = route;
    const owns = queryOwner(queryClient, groupKey(account(), groupId));
    const showing = (refused = false) => current(owner) && view === route && (refused || owns());
    const wanted = () => view === route && owns();
    let known = false,
      checked = false;
    try {
      const lease = accountStorage();
      if (!lease || !dependencies.expenseDrafts) throw new Error('Draft storage is unavailable.');
      if (recovered && !recovered.ok) throw recovered.error;
      const stored = recovered
        ? recovered.stored
        : await lease.write(() => dependencies.expenseDrafts!.load(accountId, groupId));
      let record = stored === null ? null : parseStoredExpenseDraft(stored, accountId, groupId);
      const retained = dependencies.draftRequests
        ? await lease.write(() => dependencies.draftRequests!.load(accountId, groupId))
        : null;
      let finishLaterPending = false;
      if (typeof retained === 'string') {
        try {
          const attempt = JSON.parse(retained);
          finishLaterPending =
            attempt.path === `/api/groups/${groupId}/drafts` && typeof attempt.source === 'string';
        } catch {
          /* To review's recovery shortcut explains unreadable actions. */
        }
      }

      if (!showing()) return;
      if (!expenseId && !record?.draft.original) {
        if (
          record &&
          !record.attempt &&
          !record.mutation &&
          !expenseDraftChanged(record.draft, record.blank)
        ) {
          await lease.write(() => dependencies.expenseDrafts!.remove(accountId, groupId));
          if (!showing()) return;
          record = null;
        }
        const envelope = queryClient.getQueryData<Envelope>(groupKey(account(), groupId));
        const context = envelope ? parseExpenseContext(envelope.value) : null;
        const blank = context ? blankExpense(context, accountId, month) : null;
        const draft = record?.draft ?? blank;
        const verified = verifiedGroup(groupId);
        publish({
          ...snapshot,
          expense: {
            ...snapshot.expense,
            context,
            draft,
            blank: record ? record.blank : blank,
            finishLaterPending,
            status: record
              ? persistentDrafts
                ? record.attempt
                  ? 'uncertain'
                  : 'editing'
                : 'resume'
              : draft
                ? 'editing'
                : 'loading',
            attempt: record?.attempt ?? null,
            attemptRejected: !!record?.attempt && record.attemptRejected,
            mutation: record?.mutation ?? null,
            preview: verified && draft ? previewExpense(draft) : null,
            contextCheck: verified
              ? undefined
              : {
                  status: 'checking',
                  refreshedAt: envelope?.refreshedAt ?? null,
                  saved: envelope?.source === 'saved',
                  initialize: !record,
                },
          },
        });
        if (verified) {
          expenseQueries.check();
          return;
        }
        return await checkExpenseOpening(owner, wanted);
      }
      // Another saved Expense opens read-only beside an ordinary draft. An unconfirmed save,
      // and a draft editing this same Expense, still come first, except for the edit × kept on
      // its record, which the record offers beside it (#664).
      let held =
        record &&
        expenseId &&
        (record.draft.original?._id !== expenseId || keeps) &&
        !record.attempt &&
        !record.mutation
          ? record.draft
          : null;
      if (record && !held)
        publish({
          ...snapshot,
          expense: {
            ...snapshot.expense,
            draft: record.draft,
            attempt: record.attempt,
            mutation: record.mutation,
            preview: previewExpense(record.draft),
            status: 'loading',
            blank: record.blank,
          },
        });
      // A new form reuses only a Group recently verified online (#366); Save still checks it
      // live before sending. Records keep their fresh access check (#180), read beside them
      // (owner decision, 2026-10-06): what the server answers shows after that check passes.
      const verified = expenseId ? null : verifiedGroup(groupId);
      const checking = verified
        ? Promise.resolve(verified)
        : expenseQueries.group(owner, { wanted });
      checking.catch(() => undefined);
      const readRecord = (id: string) => {
        expenseQueries.want(id);
        const reading = expenseQueries.record(owner, { fresh: true, wanted });
        reading.catch(() => undefined);
        return reading;
      };
      let reading = (record === null || held) && expenseId ? readRecord(expenseId) : null;
      // What this device already knows of the record shows at once (the loading-state audit).
      known = !!reading && showing() && (await expenseQueries.known(owner, held));
      const context = parseExpenseContext(await checking);
      if (!showing()) return;
      requireExpenseAccess(context, groupId, accountId);
      const blank = blankExpense(context, accountId, month);
      // Earlier versions stored drafts that changed nothing; one would still hold the Group.
      // A new draft is compared with the start stored with it, not today's blank form, and
      // is kept when that start is unknown.
      if (
        record &&
        !record.attempt &&
        !record.mutation &&
        !expenseDraftChanged(record.draft, record.blank)
      ) {
        await lease.write(() => dependencies.expenseDrafts!.remove(accountId, groupId));
        if (!showing()) return;
        record = held = null;
        if (expenseId) reading ??= readRecord(expenseId);
      }
      expenseQueries.check();
      checked = true;
      const original = reading
        ? await reading.catch((error: unknown) => {
            // The Group was just read: what's missing is this Expense.
            throw error instanceof RequestError && error.status === 404
              ? new RequestError('This Expense isn’t available.', 404)
              : error;
          })
        : null;
      if (!showing()) return;
      // The member went on from what this device knew (Edit, Delete, or the Group's draft): what
      // they do stays (M6-1), and the record's changes are read.
      if (known && latest().expense.status !== 'detail') {
        publish({ ...snapshot, expense: { ...snapshot.expense, context } });
        if (latest().expense.draft?.original?._id === expenseId)
          await expenseQueries.history(owner, { fresh: true, wanted });
        return;
      }
      const draft = original ? draftFromExpense(original) : (record?.draft ?? blank);
      publish({
        ...snapshot,
        expense: {
          groupId,
          finishLaterPending,
          context,
          draft,
          preview: previewExpense(draft),
          status:
            record === null || held
              ? original
                ? 'detail'
                : 'editing'
              : persistentDrafts && !draft.original
                ? record.attempt
                  ? 'uncertain'
                  : 'editing'
                : 'resume',
          attempt: record?.attempt ?? null,
          attemptRejected: !!record?.attempt && record.attemptRejected,
          mutation: record?.mutation ?? null,
          latest: null,
          requestedExpenseId: expenseId ?? null,
          receiptId: null,
          persistence: 'saved',
          validation: emptyExpenseValidation(),
          returnTo,
          // An unconfirmed save says why it comes before the Expense that was asked for.
          message:
            !record || record.draft.original?._id === expenseId
              ? null
              : record.attempt
                ? 'This Expense may already be saved. Finish saving it before opening another Expense; it can’t be recorded twice.'
                : record.mutation
                  ? 'This change may already be saved. Check the saved Expense before opening another Expense.'
                  : null,
          groupDraft: held,
          blank: record ? record.blank : blank,
          history: emptyExpenseHistory(),
          ...kept,
          ...fromSpending,
        },
      });
      // The record is shown first; its changes follow when they've been read.
      if (original) await expenseQueries.history(owner, { fresh: true, wanted });
    } catch (error) {
      const denied = error instanceof RequestError && [403, 404].includes(error.status);
      if (!showing(denied) || error instanceof Superseded) return;
      // The record's own read found the Expense gone: nothing saved of it shows again (#220).
      if (checked && expenseId && error instanceof RequestError && error.status === 404)
        await expenseQueries.drop(groupId, expenseId, owner);
      if (!showing(denied)) return;
      const shown = latest().expense;
      const message =
        error instanceof RequestError && error.code === 'OFFLINE_UNAVAILABLE'
          ? expenseNotOnPhone
          : expenseFailureMessage(error, 'Could not open this Expense. Please try again.');
      // The member went on from what this device knew: what they do is theirs (M6-1). A save in
      // flight, or one unconfirmed, is never touched. A refusal blocks an edit and withdraws a
      // delete review, as a refusal on a read again does; an Expense gone withdraws a delete review,
      // as it does on a read again, so nothing is sent for it. Otherwise they are told why.
      if (known && shown.status !== 'detail' && shown.draft) {
        if (!['editing', 'delete-review'].includes(shown.status)) return;
        const refused =
          error instanceof RequestError && (error.status === 403 || (!checked && denied));
        if (refused)
          publish({
            ...snapshot,
            expense: { ...withdrawExpense(message), status: 'blocked', message },
          });
        else if (denied && shown.status === 'delete-review')
          publish({ ...snapshot, expense: withdrawExpense(message) });
        else publish({ ...snapshot, expense: { ...shown, message } });
        return;
      }
      // What this device knew of the record stays, beside its changes, when the record can't be
      // read now; it goes once the Expense is gone, or the Group refuses or can't check the member.
      if (known && shown.status === 'detail' && checked && !denied) {
        publish({ ...snapshot, expense: { ...shown, message } });
        return await expenseQueries.history(owner, { fresh: true, wanted }).catch(() => undefined);
      }
      if (known && shown.status === 'detail')
        return publish({ ...snapshot, expense: withdrawExpense(message) });
      const notOnPhone =
        error instanceof RequestError && error.code === 'OFFLINE_UNAVAILABLE' && !shown.draft;
      if (notOnPhone && expenseId) expenseUnreachable = view;
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          status: denied ? 'blocked' : snapshot.expense.draft ? 'resume' : 'blocked',
          ...(error instanceof UnsupportedCurrencyExpenseError ? { unopenable: true } : {}),
          message: notOnPhone
            ? expenseNotOnPhone
            : error instanceof RequestError || error instanceof UnsupportedCurrencyExpenseError
              ? error.message
              : // Only a draft kept on this phone has one to keep (#334).
                expenseId || snapshot.keptDraft?.groupId === groupId
                ? 'Could not open this Expense draft. Your saved draft has not been changed.'
                : 'Could not open a new Expense. Please try again.',
        },
      });
    }
  };

  /** Load older changes: the next older page; past 5 pages the window slides (M7-2). */
  const loadOlderExpenseHistory = () => expenseQueries.loadOlder();
  /** Load newer changes: the page before the window once it has slid; the oldest page drops. */
  const loadNewerExpenseHistory = () => expenseQueries.loadNewer();
  /** Try again on the record's changes, also while it is edited (M1-3). */
  const refreshExpenseHistory = () => expenseQueries.retryHistory();

  const resumeExpenseDraft = () => {
    const editor = snapshot.expense;
    if (snapshot.screen !== 'expense') return;
    // From a record read beside the Group's draft, Resume opens that draft. The record's own edit,
    // which × kept there, goes on as the edit begun on it: × and Save return here again (#664).
    if (editor.status === 'detail' && editor.groupDraft) {
      const draft = editor.groupDraft;
      publish({
        ...snapshot,
        expense: {
          ...editor,
          draft,
          preview: previewExpense(draft),
          status: 'editing',
          message: null,
          groupDraft: null,
          beganOnRecord: recordKeepsEdit(editor),
        },
      });
      return;
    }
    if (editor.status !== 'resume') return;
    publish({
      ...snapshot,
      expense: {
        ...editor,
        // A resumed edit wasn't begun on the record: it returns to the Group when saved (#635).
        beganOnRecord: false,
        status: editor.attempt || editor.mutation ? 'uncertain' : 'editing',
        // Resuming answers the resume prompt, so its notices no longer apply. A save that
        // may already be recorded keeps explaining why it stays locked.
        message: editor.attempt
          ? editor.attemptRejected
            ? `${PRODUCT_NAME} refused a retry of this save. ${refusedRetryNotice}`
            : 'This Expense may already be saved. Checking reuses the same submission, so it can’t be recorded twice.'
          : editor.mutation
            ? 'This change may already be saved. Check the saved Expense before changing anything else.'
            : null,
      },
    });
  };

  const updateExpenseDraft = async (patch: Partial<ExpenseDraft>) => {
    if (
      snapshot.screen !== 'expense' ||
      snapshot.expense.status !== 'editing' ||
      !snapshot.expense.draft
    )
      return;
    // Offline, the Tag comes from the Group's saved Tags, a new Expense's too, unless a Tag
    // change made here is unconfirmed (#638), and the currency from its saved currencies (#720).
    const tagged = !expenseTagPending(snapshot.expense, snapshot.offline.active);
    const priced = !expenseCurrencyPending(snapshot.expense, snapshot.offline.active);
    if (expenseContextPending(snapshot.expense, snapshot.offline.active)) {
      const { amount, description, date, notes, tagId, currency } = patch;
      patch = {
        ...(amount !== undefined ? { amount } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(date !== undefined ? { date } : {}),
        ...(notes !== undefined ? { notes } : {}),
        ...(tagId !== undefined && tagged ? { tagId } : {}),
        ...(currency !== undefined && priced ? { currency } : {}),
      };
    } else if (!tagged && patch.tagId !== undefined) {
      patch = { ...patch };
      delete patch.tagId;
    }
    const lease = accountStorage();
    const storage = dependencies.expenseDrafts;
    if (!lease || !storage) return;
    const owner = generation;
    const groupId = snapshot.expense.groupId!;
    // A new split method clears the old method's values, unless values for it come too.
    const draft = {
      ...snapshot.expense.draft,
      ...patch,
      ...(patch.splitMethod &&
      patch.splitMethod !== snapshot.expense.draft.splitMethod &&
      !patch.splitValues
        ? { splitValues: {} }
        : {}),
    };
    // A tap that changes nothing writes nothing. Retry after a failed write always writes.
    if (snapshot.expense.persistence !== 'error' && sameExpenseDraft(draft, snapshot.expense.draft))
      return;
    // Only entries that differ from where the form started are kept on this device.
    const { blank } = snapshot.expense;
    const kept = expenseDraftChanged(draft, blank);
    publish({
      ...snapshot,
      expense: {
        ...snapshot.expense,
        draft,
        preview: expenseContextPending(snapshot.expense, snapshot.offline.active)
          ? null
          : previewExpense(draft),
        persistence: 'saving',
        message: null,
        validation: revalidateExpense(snapshot.expense.validation, draft, snapshot.expense.context),
      },
    });
    const write = (async () => {
      try {
        await lease.write(() =>
          kept
            ? storage.save(lease.accountId, groupId, {
                version: 1,
                accountId: lease.accountId,
                groupId,
                draft,
                ...(draft.original ? {} : { blank }),
              })
            : storage.remove(lease.accountId, groupId),
        );
        if (current(owner) && snapshot.expense.draft === draft)
          publish({ ...snapshot, expense: { ...snapshot.expense, persistence: 'saved' } });
      } catch {
        if (current(owner) && snapshot.expense.draft === draft)
          publish({
            ...snapshot,
            expense: {
              ...snapshot.expense,
              persistence: 'error',
              message:
                'Could not save your draft on this device. Keep this screen open and try again.',
            },
          });
      }
    })();
    draftWrite = write;
    await write;
  };

  /**
   * Discard, after the app confirms it: removes the form's draft from this device and opens the
   * task again without it. On a record, the edit × kept beside it (#664); the record stays.
   */
  const discardExpenseDraft = async () => {
    const editor = snapshot.expense;
    const lease = accountStorage();
    const storage = dependencies.expenseDrafts;
    if (
      snapshot.screen !== 'expense' ||
      (!['editing', 'resume'].includes(editor.status) &&
        !(editor.status === 'blocked' && editor.accessLost) &&
        !recordKeepsEdit(editor)) ||
      editor.attempt ||
      editor.mutation ||
      !editor.groupId ||
      !lease ||
      !storage
    )
      return;
    const owner = generation;
    const view = route;
    if (editor.accessLost) {
      if (await clearLostRecords(editor.groupId, owner)) {
        if (!current(owner) || view !== route) return;
        return openWaitingInvitation() ?? showHome();
      }
      return;
    }
    const owns = queryOwner(queryClient, groupKey(account(), editor.groupId));
    publish({ ...snapshot, expense: { ...editor, status: 'loading' } });
    try {
      await lease.write(() => storage.remove(lease.accountId, editor.groupId!));
      if (!current(owner) || view !== route || !owns()) return;
      // Nothing is kept for the Group any more: the form opening again isn't a draft (#334).
      if (snapshot.keptDraft?.groupId === editor.groupId) publish({ ...snapshot, keptDraft: null });
      const invitation = openWaitingInvitation();
      if (invitation) return await invitation;
      await openExpense(editor.groupId, editor.requestedExpenseId ?? undefined);
    } catch {
      if (current(owner) && view === route && owns())
        publish({
          ...snapshot,
          expense: { ...editor, message: 'Could not discard this draft. Please retry.' },
        });
    }
  };

  /**
   * Discard, after the server refused a retry of an unconfirmed save and the member was told to
   * check the Group's Expenses first. Removes the save's submission from this device and keeps
   * the draft; nothing is sent, and a later Save is a new submission.
   */
  const discardUnconfirmedExpense = async () => {
    const editor = snapshot.expense;
    const lease = accountStorage();
    const storage = dependencies.expenseDrafts;
    if (
      snapshot.screen === 'expense' &&
      editor.status === 'blocked' &&
      editor.accessLost &&
      (editor.attempt || editor.mutation) &&
      editor.groupId &&
      lease &&
      storage
    ) {
      const owner = generation,
        view = route;
      if (await clearLostRecords(editor.groupId, owner)) {
        if (!current(owner) || view !== route) return;
        return openWaitingInvitation() ?? showHome();
      }
      return;
    }
    if (
      snapshot.screen !== 'expense' ||
      !['resume', 'uncertain'].includes(editor.status) ||
      !editor.attempt ||
      !editor.attemptRejected ||
      !editor.draft ||
      !editor.groupId ||
      !lease ||
      !storage
    )
      return;
    const { groupId, draft, attempt } = editor;
    const owner = generation;
    const view = route;
    const owns = queryOwner(queryClient, groupKey(account(), groupId));
    publish({ ...snapshot, expense: { ...editor, status: 'loading' } });
    try {
      const discarded = await lease.write(async () => {
        const stored = await storage.load(lease.accountId, groupId);
        const saved =
          stored === null ? null : parseStoredExpenseDraft(stored, lease.accountId, groupId);
        // Only the save this form shows; anything else this device holds now stays.
        if (
          !saved?.attempt ||
          saved.attempt.key !== attempt.key ||
          saved.attempt.body !== attempt.body
        )
          return false;
        await storage.save(lease.accountId, groupId, {
          version: 1,
          accountId: lease.accountId,
          groupId,
          draft,
          blank: editor.blank,
        });
        return true;
      });
      if (!current(owner) || view !== route || !owns()) return;
      // What the device holds changed: show that instead.
      if (!discarded) return await openExpense(groupId, editor.requestedExpenseId ?? undefined);
      publish({
        ...snapshot,
        expense: {
          ...editor,
          attempt: null,
          attemptRejected: false,
          status: 'editing',
          persistence: 'saved',
          message:
            'The unconfirmed save is discarded. If this Expense is already in the Group’s Expenses, discard this draft too. If it isn’t, correct the draft and save it.',
        },
      });
    } catch {
      if (current(owner) && view === route && owns())
        publish({
          ...snapshot,
          expense: { ...editor, message: 'Could not discard this unconfirmed save. Please retry.' },
        });
    }
  };

  /**
   * Resume draft, from the Group's Expenses: opens its kept draft straight into the form, or
   * a save that may already be recorded into its recovery.
   */
  const resumeKeptDraft = async (origin: { scrollY?: number; anchor?: ScrollAnchor } = {}) => {
    const groupId = snapshot.screen === 'group' ? snapshot.detail.id : null;
    if (!groupId) return;
    const opening = openExpense(groupId, undefined, origin);
    const view = route;
    await opening;
    const shown = latest();
    if (view === route && shown.screen === 'expense' && shown.expense.status === 'resume')
      resumeExpenseDraft();
  };

  /**
   * Discard, from the Group's Expenses: removes its ordinary draft from this device. A save
   * that may already be recorded is never discarded here. False when it is still kept.
   */
  const discardKeptDraft = async () => {
    const groupId = snapshot.screen === 'group' ? snapshot.detail.id : null;
    const lease = accountStorage();
    const storage = dependencies.expenseDrafts;
    if (!groupId || !lease || !storage) return false;
    try {
      const removed = await lease.write(async () => {
        const stored = await storage.load(lease.accountId, groupId);
        if (stored === null) return true;
        const record = parseStoredExpenseDraft(stored, lease.accountId, groupId);
        if (record.attempt || record.mutation) return false;
        await storage.remove(lease.accountId, groupId);
        return true;
      });
      await loadKeptDraft(groupId);
      return removed;
    } catch (error) {
      return error instanceof Superseded;
    }
  };

  const ledgerWrite = (
    groupId: string,
    path: string,
    owner: number,
    options: Omit<RequestOptions, 'signal'>,
  ) => retirement.ledger(groupId, owner, () => request(path, owner, options));

  /**
   * After a confirmed change: every affected view reads again; earlier responses cannot return.
   * Its message highlights the saved row only on a list read after this (`confirmed`).
   */
  const refreshLedgerViews = async (groupId: string, owner: number, returned: boolean) => {
    const change = groupQueries.changed(groupId);
    ledgerChanges.set(groupId, change);
    if (confirmation?.snackbar.groupId === groupId) confirmation.change = change;
    ledgerChanged(groupId);
    if (returned || (snapshot.screen === 'group' && snapshot.detail.id === groupId))
      await openGroup(groupId, false);
    if (current(owner)) await refreshHome();
  };

  /**
   * The Group view a task over it returns to, on `destination`. With the view as it was when
   * the task opened (`origin`), it asks to scroll back there, with the next request, and reads
   * the pages it had again: the Expense pages of its Month, and Activity's on Activity.
   */
  const returnView = (
    groupId: string,
    destination: GroupDestination,
    origin: GroupReturnContext | null,
  ): GroupRoute => ({
    screen: 'group',
    groupId,
    destination,
    restoreScroll: origin && {
      groupId,
      y: origin.scrollY,
      request: scrollRequests + 1,
      ...(origin.anchor && origin.destination === destination ? { anchor: origin.anchor } : {}),
    },
    reread: origin && {
      groupId,
      expenses: {
        month: origin.month,
        pages: origin.pages,
        ...(origin.firstPage ? { first: origin.firstPage } : {}),
      },
      activity:
        destination === 'activity'
          ? {
              pages: origin.activityPages,
              ...(origin.activityFirstPage ? { first: origin.activityFirstPage } : {}),
            }
          : null,
    },
  });
  /** Where the Expense task on screen began, when it opened from this Group's view. */
  const expenseOrigin = (groupId: string) =>
    route.screen === 'expense' && route.returnTo?.groupId === groupId ? route.returnTo : null;
  /**
   * A confirmed change returns to Expenses, where the change shows, whatever the task began on;
   * an edit begun on its record returns to that record instead (`showConfirmedChange`, #635).
   * A new Expense in a list that had slid past the newest page returns to it, at the top, where
   * it sorts and its highlight can show (#215). An edit or a delete keeps the window where it was
   * and reads its pages again, so the edited row shows where the member left it (owner decision
   * 1A, #219).
   */
  const savedReturn = (groupId: string, kind: 'create' | ExpenseMutation['kind']) => {
    const origin = expenseOrigin(groupId);
    return returnView(
      groupId,
      'expenses',
      kind === 'create' && origin?.firstPage
        ? { ...origin, firstPage: undefined, anchor: undefined, scrollY: 0, pages: 1 }
        : origin,
    );
  };

  /**
   * Show the Group view an Expense task returns to (`to`); the caller then reads it. A known
   * origin keeps its Month; direct entry uses the default Month.
   */
  const returnToGroup = (to: GroupRoute, snackbar: GroupSnackbar | null = null) => {
    const { groupId } = to,
      { detail, financial } = snapshot,
      origin = to.reread?.expenses;
    // A confirmed change says so at once; its message follows the reads after it (`confirmed`).
    confirmation = snackbar && { snackbar, subject: 'Expenses', shown: snackbar, change: Infinity };
    navigate(to, {
      detail:
        detail.id === groupId
          ? detail
          : { status: 'loading', id: groupId, data: null, message: null, refreshedAt: null },
      financial: !origin
        ? emptyFinancial()
        : financial.groupId === groupId && financial.month === origin.month
          ? financial
          : { ...emptyFinancial(), groupId, month: origin.month },
      snackbar,
    });
  };

  /** Offers the saved Expense's Month only when it differs from the Month the view returns to. */
  const ledgerSnackbar = (
    groupId: string,
    message: string,
    context: ExpenseContext | null,
    date?: string,
  ): GroupSnackbar => {
    const origin = expenseOrigin(groupId);
    // A Group not yet read here offers no other Month.
    const shown =
      context?.group.category !== 'home' ? null : origin ? origin.month : phoneMonth(now());
    const month = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : null;
    // A saved or updated Expense (dated) is highlighted while this shows; a deleted one has no row.
    const { status, receiptId } = snapshot.expense;
    return {
      groupId,
      message,
      viewMonth: shown && month && month !== shown ? month : null,
      ...(date && status === 'saved' && receiptId ? { expenseId: receiptId } : {}),
    };
  };

  const showHome = () => {
    navigate(home, { financial: emptyFinancial() });
    return backHome();
  };

  /**
   * Android Back and close keep the draft on this device and return where the task began. An edit
   * begun on the Expense's record returns to that record, which offers the kept edit beside the
   * saved Expense (`closesToRecord`, owner decision for #664); every other one, to the Group.
   */
  const closeExpense = async (confirmed = false) => {
    if (route.screen !== 'expense' || expenseNavigationBlocked()) return;
    // Only while that record opens, before anything of it shows (its skeleton).
    if (
      route === closedToRecord &&
      snapshot.expense.status === 'loading' &&
      !snapshot.expense.draft
    )
      return;
    if (snapshot.expense.status === 'delete-review') return cancelExpenseDeletion();
    const editor = snapshot.expense;
    if (
      persistentDrafts &&
      !confirmed &&
      editor.draft &&
      !editor.draft.original &&
      !editor.attempt &&
      !editor.mutation &&
      expenseDraftChanged(editor.draft, editor.blank)
    ) {
      publish({ ...snapshot, expense: { ...editor, closePrompt: true } });
      return;
    }
    // Leaving waits for the latest entries to be stored; if that fails, the form stays open.
    if (snapshot.expense.persistence === 'saving') {
      const view = route,
        owner = generation,
        close = ++closeRequest;
      if (
        !(await draftWritten()) ||
        !current(owner) ||
        view !== route ||
        close !== closeRequest ||
        route.screen !== 'expense' ||
        expenseNavigationBlocked()
      )
        return;
    }
    if (lostGroups.has(route.groupId)) {
      const owner = generation,
        view = route;
      if (!(await clearLostRecords(route.groupId, owner)) || !current(owner) || view !== route)
        return;
      const invitation = openWaitingInvitation();
      return invitation ?? showHome();
    }
    const invitation = openWaitingInvitation();
    if (invitation) return invitation;
    // The record opens again as from its row, keeping where it opened from, and reads the saved
    // Expense; the edit stays on this device, offered beside it.
    if (closesToRecord(snapshot.expense)) {
      const opening = openExpense(route.groupId, snapshot.expense.requestedExpenseId!, {}, true);
      // The record's route shows before openExpense first waits; until the record does, a double
      // tap's second × is ignored (QA review of #671).
      closedToRecord = route;
      return opening;
    }
    const to = parent(route);
    // Spending as it was, while the switch is still on; Home once it is off (QA round of #1276).
    if (to.screen === 'spending') return spendingOn() ? navigate(to) : showHome();
    if (to.screen !== 'group') return showHome();
    returnToGroup(to);
    await openGroup(to.groupId);
  };

  /**
   * "View in {Month}" beside the note of an edit saved on its record (owner decision for #655):
   * the Group's Expenses at the Month the Expense now belongs to, read again, with the edited row
   * highlighted as on a return after a confirmed edit (#219) once that read lists it.
   */
  const viewRecordMonth = async () => {
    if (route.screen !== 'expense' || expenseNavigationBlocked()) return;
    const { groupId, viewMonth, receiptId, draft, status } = snapshot.expense;
    if (status !== 'detail' || !groupId || !viewMonth || !receiptId || !draft) return;
    const to = returnView(groupId, 'expenses', {
      groupId,
      month: viewMonth,
      scrollY: 0,
      pages: 1,
      destination: 'expenses',
      activityPages: 1,
    });
    returnToGroup(to, {
      groupId,
      message: `Expense updated${SEPARATOR}${draft.description.trim()}`,
      viewMonth: null,
      expenseId: receiptId,
    });
    if (confirmation) confirmation.change = ledgerChanges.get(groupId) ?? Infinity;
    await openGroup(groupId);
  };

  const viewSnackbarMonth = async () => {
    if (snapshot.snackbar?.viewToReview) return openToReview(snapshot.snackbar.groupId);
    const month = snapshot.snackbar?.viewMonth;
    if (month) await selectMonth(month);
  };
  const dismissSnackbar = () => {
    if (snapshot.snackbar || snapshot.homeSnackbar)
      publish({ ...snapshot, snackbar: null, homeSnackbar: null });
  };

  const editExpense = async () => {
    const editor = snapshot.expense;
    if (
      snapshot.screen !== 'expense' ||
      editor.status !== 'detail' ||
      editor.groupDraft ||
      !editor.draft?.original ||
      !canEditExpense(editor.draft.original)
    )
      return;
    // Nothing is stored until an entry changes. Its save returns to this record (#635); a saved
    // edit's note stays with the record.
    publish({
      ...snapshot,
      expense: {
        ...editor,
        status: 'editing',
        beganOnRecord: true,
        ...(editor.receiptId ? { message: null, viewMonth: null } : {}),
      },
    });
  };

  /**
   * An edit or delete is confirmed: its answer arrived, or the saved Expense shows it. Its stored
   * change leaves this device, only while the device still holds that same change.
   */
  const forgetConfirmedChange = (
    lease: AccountStorageLease,
    storage: ExpenseDraftStore,
    groupId: string,
    expenseId: string,
    mutation: ExpenseMutation,
  ) =>
    lease.write(async () => {
      const value = await storage.load(lease.accountId, groupId);
      if (value === null) return;
      const stored = parseStoredExpenseDraft(value, lease.accountId, groupId);
      if (
        stored.draft.original?._id === expenseId &&
        stored.mutation?.kind === mutation.kind &&
        stored.mutation.revision === mutation.revision &&
        stored.mutation.body === mutation.body
      )
        await storage.remove(lease.accountId, groupId);
    });
  /**
   * The form shows a confirmed edit or delete saved, then returns to its Group, which says so.
   * An edit begun on the Expense's record (Edit pressed there, `beganOnRecord`) returns to that
   * record instead, as `saved`, and says so there; Back then goes to the Group (#635).
   */
  const showConfirmedChange = async (
    groupId: string,
    kind: ExpenseMutation['kind'],
    draft: ExpenseDraft,
    original: ExpenseRecord,
    context: ExpenseContext | null,
    saved: ExpenseRecord | null = null,
  ) => {
    const { beganOnRecord, requestedExpenseId } = snapshot.expense;
    if (kind === 'edit' && saved && beganOnRecord && requestedExpenseId === original._id) {
      const shown = draftFromExpense(saved);
      // Only a Group with Months offers one; one not read here offers none, as on the Group.
      const viewMonth =
        context?.group.category === 'home' && /^\d{4}-\d{2}-\d{2}$/.test(shown.date)
          ? shown.date.slice(0, 7)
          : null;
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          draft: shown,
          preview: previewExpense(shown),
          mutation: null,
          latest: null,
          status: 'detail',
          beganOnRecord: false,
          receiptId: original._id,
          persistence: 'saved',
          validation: emptyExpenseValidation(),
          known: null,
          message: 'Expense updated.',
          viewMonth,
        },
      });
      const invitation = openWaitingInvitation();
      if (invitation) await invitation;
      return;
    }
    publish({
      ...snapshot,
      expense: {
        ...snapshot.expense,
        draft: null,
        preview: null,
        mutation: null,
        status: 'saved',
        receiptId: original._id,
        message: kind === 'delete' ? 'Expense deleted.' : 'Expense updated.',
      },
    });
    const invitation = openWaitingInvitation();
    if (invitation) return await invitation;
    returnToGroup(
      savedReturn(groupId, kind),
      kind === 'delete'
        ? ledgerSnackbar(groupId, `Expense deleted${SEPARATOR}${original.description}`, context)
        : ledgerSnackbar(
            groupId,
            `Expense updated${SEPARATOR}${draft.description.trim()}`,
            context,
            draft.date,
          ),
    );
  };

  /**
   * Check the saved Expense for an edit or delete that may not have been recorded. When it shows
   * the member's own change, whose answer was lost, the change finishes as if the answer had
   * arrived. Otherwise the member compares the versions, or the draft stays blocked. Checking only
   * reads: nothing is sent again.
   */
  const reconcileExpense = async () => {
    const editor = snapshot.expense;
    const { draft, groupId, mutation } = editor;
    const original = draft?.original;
    if (
      snapshot.screen !== 'expense' ||
      !draft ||
      !original ||
      !groupId ||
      editor.status === 'saving'
    )
      return;
    const owner = generation,
      view = route;
    const owns = queryOwner(queryClient, groupKey(account(), groupId));
    publish({ ...snapshot, expense: { ...editor, status: 'loading', latest: null } });
    try {
      // A refusal took the Group's details with it: they are checked again first, as a save
      // checks them, so the form says what is true once access is back (#220's device check).
      let { context } = editor;
      if (!context) {
        context = parseExpenseContext(await request(`/api/groups/${groupId}`, owner));
        if (!current(owner) || view !== route || !owns()) return;
        if (context.group.id !== groupId)
          throw new RequestError('The server returned a different Group. Please retry.', 500);
        if (!context.group.members.some((member) => member.user.id === snapshot.auth.user?.id)) {
          await forgetGroup(groupId, 403, owner);
          throw new RequestError('You no longer have access to this Group.', 403);
        }
        publish({ ...snapshot, expense: { ...snapshot.expense, context } });
      }
      const latest = parseExpenseRecord(
        await request(`/api/groups/${groupId}/expenses/${original._id}`, owner),
        groupId,
        original._id,
      );
      if (!current(owner) || view !== route || !owns()) return;
      if (mutation && savedAsSent(mutation, latest)) {
        const lease = accountStorage(),
          storage = dependencies.expenseDrafts;
        if (!lease || !storage) throw new Error('Draft storage is unavailable.');
        await forgetConfirmedChange(lease, storage, groupId, original._id, mutation);
        if (!current(owner)) return;
        // As after an answer that arrived: the app may have closed before the write's own
        // clean-up ran, so the Group's older saved copies go now.
        await removeLedgerCopies(groupId, owner);
        if (!current(owner)) return;
        if (view === route && owns())
          await showConfirmedChange(
            groupId,
            mutation.kind,
            draft,
            original,
            snapshot.expense.context,
            latest,
          );
        // The Group reads again where it shows; its record, returned to, reads by itself.
        await refreshLedgerViews(groupId, owner, false);
        return;
      }
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          latest,
          status: latest.isDeleted ? 'blocked' : 'conflict',
          message: latest.isDeleted
            ? 'This Expense has been deleted. Your draft is kept, but it cannot be saved.'
            : 'Compare your version with the saved one, then choose which to keep. Nothing is sent until you save again.',
        },
      });
    } catch (error) {
      if (
        !current(owner) ||
        view !== route ||
        error instanceof Superseded ||
        (!owns() && !(error instanceof RequestError && [403, 404, 422].includes(error.status)))
      )
        return;
      // An archived Group refused it outright, after confirming any earlier try: nothing was
      // recorded. The form says so and is blocked, as for a Group that was lost (#578).
      if (refusedAsArchived(error)) {
        publish({
          ...snapshot,
          expense: { ...snapshot.expense, status: 'blocked', message: error.message },
        });
        return;
      }
      const denied = error instanceof RequestError && [403, 404].includes(error.status);
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          status: denied ? 'blocked' : 'uncertain',
          message: denied
            ? 'This Expense is unavailable or you no longer have access. Your draft is kept; saving is disabled.'
            : 'Could not check the current Expense. Your draft and original revision are kept. Try checking again.',
        },
      });
    }
  };

  const reviewLatestExpense = async () => {
    const editor = snapshot.expense;
    const lease = accountStorage(),
      storage = dependencies.expenseDrafts;
    if (
      snapshot.screen !== 'expense' ||
      editor.status !== 'conflict' ||
      !editor.latest ||
      !canEditExpense(editor.latest) ||
      !editor.draft ||
      !editor.groupId ||
      !lease ||
      !storage
    )
      return;
    const owner = generation,
      view = route;
    const owns = queryOwner(queryClient, groupKey(account(), editor.groupId!));
    const draft = rebaseExpenseDraft(editor.draft, editor.latest);
    publish({ ...snapshot, expense: { ...editor, persistence: 'saving' } });
    try {
      await lease.write(() =>
        expenseDraftChanged(draft, editor.blank)
          ? storage.save(lease.accountId, editor.groupId!, {
              version: 1,
              accountId: lease.accountId,
              groupId: editor.groupId,
              draft,
            })
          : storage.remove(lease.accountId, editor.groupId!),
      );
      if (!current(owner) || view !== route || !owns()) return;
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          draft,
          mutation: null,
          latest: null,
          status: 'editing',
          persistence: 'saved',
          preview: previewExpense(draft),
          validation: revalidateExpense(snapshot.expense.validation, draft, editor.context),
          message: `Fields you didn’t change now show the saved values. ${
            draft.review
              ? 'Choose which version to keep in What’s different before saving.'
              : 'Check your version before saving.'
          }`,
        },
      });
    } catch {
      if (current(owner) && view === route && owns())
        publish({
          ...snapshot,
          expense: {
            ...snapshot.expense,
            persistence: 'error',
            message: 'Could not retain the reviewed revision. Retry review before saving.',
          },
        });
    }
  };

  const acceptCurrentExpense = async () => {
    const editor = snapshot.expense;
    const lease = accountStorage(),
      storage = dependencies.expenseDrafts;
    if (
      snapshot.screen !== 'expense' ||
      !editor.latest ||
      !editor.groupId ||
      !lease ||
      !storage ||
      !['conflict', 'blocked'].includes(editor.status)
    )
      return;
    const owner = generation,
      view = route;
    const owns = queryOwner(queryClient, groupKey(account(), editor.groupId!));
    publish({ ...snapshot, expense: { ...editor, status: 'loading' } });
    try {
      await lease.write(() => storage.remove(lease.accountId, editor.groupId!));
      if (!current(owner) || view !== route || !owns()) return;
      await openExpense(editor.groupId, editor.latest._id);
    } catch {
      if (current(owner) && view === route && owns())
        publish({
          ...snapshot,
          expense: { ...editor, message: 'Could not clear the recovered draft. Try again.' },
        });
    }
  };
  const reviewExpenseDeletion = () => {
    const editor = snapshot.expense;
    if (
      snapshot.screen === 'expense' &&
      editor.status === 'detail' &&
      !editor.groupDraft &&
      editor.draft?.original &&
      !editor.draft.original.isDeleted
    )
      publish({ ...snapshot, expense: { ...editor, status: 'delete-review' } });
  };
  const cancelExpenseDeletion = () => {
    if (snapshot.screen === 'expense' && snapshot.expense.status === 'delete-review')
      publish({ ...snapshot, expense: { ...snapshot.expense, status: 'detail' } });
  };
  const saveExpenseEdit = async (kind: 'edit' | 'delete' = 'edit') => {
    const editor = snapshot.expense;
    const { draft, groupId } = editor;
    const original = draft?.original;
    const lease = accountStorage();
    const storage = dependencies.expenseDrafts;
    if (
      snapshot.screen !== 'expense' ||
      editor.status !== (kind === 'delete' ? 'delete-review' : 'editing') ||
      // Saving and deleting need a connection; the form and the confirmation say so.
      snapshot.offline.active ||
      !!editor.contextCheck ||
      editor.persistence === 'error' ||
      !original ||
      !draft ||
      !groupId ||
      !lease ||
      !storage ||
      editor.mutation ||
      // A money field the saved Expense changed waits for the member's choice.
      (kind === 'edit' && !!draft.review?.length)
    )
      return;
    if (kind === 'edit' && rejectInvalidExpense(editor, draft, editor.context)) return;
    const owner = generation,
      view = route;
    let mutation: MobileSnapshot['expense']['mutation'] = editor.mutation;
    let completed = false;
    let refreshed = false;
    closeRequest += 1;
    const owns = queryOwner(queryClient, groupKey(account(), groupId));
    publish({ ...snapshot, expense: { ...editor, status: 'saving', message: null } });
    try {
      // Save tapped straight after typing sends once that draft is stored, or not at all.
      if (editor.persistence === 'saving' && !(await draftWritten())) {
        if (current(owner) && view === route && owns())
          publish({ ...snapshot, expense: { ...snapshot.expense, status: editor.status } });
        return;
      }
      const context = parseExpenseContext(await request(`/api/groups/${groupId}`, owner));
      if (!current(owner) || view !== route || !owns()) return;
      if (context.group.id !== groupId)
        throw new RequestError('The server returned a different Group. Please retry.', 500);
      if (!context.group.members.some((member) => member.user.id === lease.accountId)) {
        await forgetGroup(groupId, 403, owner);
        throw new RequestError('You no longer have access to this Group.', 403);
      }
      // Tags and members may have changed since the draft opened.
      if (kind === 'edit' && rejectInvalidExpense(snapshot.expense, draft, context)) return;
      const pending = {
        kind,
        revision: original.revision,
        body: kind === 'edit' ? buildExpensePatch(draft, context) : '',
      };
      await lease.write(() =>
        storage.save(lease.accountId, groupId, {
          version: 1,
          accountId: lease.accountId,
          groupId,
          draft,
          mutation: pending,
        }),
      );
      mutation = pending;
      if (!current(owner) || view !== route || !owns()) return;
      publish({ ...snapshot, expense: { ...snapshot.expense, mutation, context } });
      const response = await ledgerWrite(
        groupId,
        `/api/groups/${groupId}/expenses/${original._id}`,
        owner,
        {
          method: kind === 'edit' ? 'PATCH' : 'DELETE',
          revision: mutation.revision,
          ...(kind === 'edit' ? { serializedBody: mutation.body } : {}),
        },
      );
      // An edit's answer is the Expense as saved: its record shows it (#635).
      const saved = kind === 'edit' ? parseExpenseRecord(response, groupId, original._id) : null;
      if (kind === 'delete') {
        const deleted = parseExpenseRecord(
          await request(`/api/groups/${groupId}/expenses/${original._id}`, owner),
          groupId,
          original._id,
        );
        if (!deleted.isDeleted) throw new Error('Could not confirm deletion.');
      }
      await forgetConfirmedChange(lease, storage, groupId, original._id, mutation);
      completed = true;
      if (!current(owner) || view !== route || !owns()) return;
      refreshed = true;
      await showConfirmedChange(groupId, kind, draft, original, context, saved);
      await refreshLedgerViews(
        groupId,
        owner,
        latest().screen === 'group' && latest().detail.id === groupId,
      );
    } catch (error) {
      if (
        !current(owner) ||
        view !== route ||
        error instanceof Superseded ||
        (!owns() && !(error instanceof RequestError && [403, 404, 422].includes(error.status)))
      )
        return;
      // An archived Group refused it outright, after confirming any earlier try: nothing was
      // recorded. The form says so and is blocked, as for a Group that was lost (#578).
      if (refusedAsArchived(error)) {
        publish({
          ...snapshot,
          expense: { ...snapshot.expense, status: 'blocked', message: error.message },
        });
        return;
      }
      const rejection = expenseRejectionMessage(error);
      if (mutation && rejection) {
        try {
          await lease.write(() =>
            storage.save(lease.accountId, groupId, {
              version: 1,
              accountId: lease.accountId,
              groupId,
              draft,
            }),
          );
          mutation = null;
          if (!current(owner) || view !== route) return;
          publish({
            ...snapshot,
            expense: {
              ...snapshot.expense,
              mutation: null,
              status: kind === 'delete' ? 'delete-review' : 'editing',
              persistence: 'saved',
              message: rejection,
            },
          });
          return;
        } catch {
          // Keep recovery locked if the confirmed rejection cannot be persisted.
        }
      }
      if (!current(owner) || view !== route) return;
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          mutation,
          status: mutation
            ? 'uncertain'
            : error instanceof RequestError && [403, 404].includes(error.status)
              ? 'blocked'
              : kind === 'delete'
                ? 'delete-review'
                : 'editing',
          message: expenseFailureMessage(
            error,
            kind === 'delete'
              ? 'Could not delete this Expense. It has not been changed.'
              : 'Could not update this Expense. Your draft is kept.',
          ),
        },
      });
      if (mutation) await reconcileExpense();
    } finally {
      if (
        current(owner) &&
        (view !== route || !owns()) &&
        snapshot.expense.draft === draft &&
        snapshot.expense.status === 'saving'
      ) {
        publish({
          ...snapshot,
          expense: {
            ...snapshot.expense,
            mutation: completed ? null : mutation,
            status: completed
              ? 'saved'
              : mutation
                ? 'uncertain'
                : kind === 'delete'
                  ? 'delete-review'
                  : 'editing',
            draft: completed ? null : draft,
            preview: completed ? null : snapshot.expense.preview,
            message: completed
              ? kind === 'delete'
                ? 'Expense deleted.'
                : 'Expense updated.'
              : 'Your draft is kept. Check the current record before continuing.',
          },
        });
      }
      if (current(owner) && completed && !refreshed)
        await refreshLedgerViews(groupId, owner, false);
    }
  };
  const saveExpense = async () => {
    if (snapshot.expense.draft?.original) return saveExpenseEdit();
    const editor = snapshot.expense;
    const lease = accountStorage();
    const storage = dependencies.expenseDrafts;
    if (
      snapshot.screen !== 'expense' ||
      // Saving needs a connection; the form says so.
      snapshot.offline.active ||
      !!editor.contextCheck ||
      // An unconfirmed save is finished from where it reopens, without resuming it first.
      !(
        editor.status === 'editing' ||
        (editor.attempt && ['resume', 'uncertain'].includes(editor.status))
      ) ||
      (!editor.attempt && editor.persistence === 'error') ||
      !editor.draft ||
      !editor.groupId ||
      !lease ||
      !storage
    )
      return;
    const { groupId, draft } = editor;
    // A retry resends its immutable attempt; only new input is checked locally first.
    if (!editor.attempt && rejectInvalidExpense(editor, draft, editor.context)) return;
    const owner = generation;
    const view = route;
    closeRequest += 1;
    const owns = queryOwner(queryClient, groupKey(account(), groupId));
    publish({ ...snapshot, expense: { ...editor, status: 'saving', message: null } });
    let attempt = editor.attempt;
    let storing = false;
    let resolvedReceipt: string | null = null;
    let successHandled = false;
    try {
      // Save tapped straight after typing sends once that draft is stored, or not at all.
      if (editor.persistence === 'saving' && !(await draftWritten())) {
        if (current(owner) && view === route && owns())
          publish({ ...snapshot, expense: { ...snapshot.expense, status: editor.status } });
        return;
      }
      if (
        dependencies.draftRequests &&
        (await lease.write(() => dependencies.draftRequests!.load(lease.accountId, groupId)))
      ) {
        publish({
          ...snapshot,
          expense: {
            ...snapshot.expense,
            status: 'editing',
            message: 'Resolve the unconfirmed shared Draft request before saving this Expense.',
          },
        });
        return;
      }
      // A successful authorized read is a connection/access check, never proof a write will succeed.
      const context = parseExpenseContext(await request(`/api/groups/${groupId}`, owner));
      if (!current(owner) || view !== route || !owns()) return;
      if (context.group.id !== groupId)
        throw new RequestError('The server returned a different Group. Please retry.', 500);
      if (!context.group.members.some((member) => member.user.id === lease.accountId)) {
        await forgetGroup(groupId, 403, owner);
        throw new RequestError('You no longer have access to this Group.', 403);
      }
      if (!attempt && rejectInvalidExpense(snapshot.expense, draft, context)) return;
      publish({ ...snapshot, expense: { ...snapshot.expense, context } });
      if (!attempt) {
        const body = buildExpenseBody(draft, context);
        const key = dependencies.newSubmissionKey?.();
        if (!key) throw new Error('Could not create a submission key.');
        const pending = { key, body };
        storing = true;
        await lease.write(() =>
          storage.save(lease.accountId, groupId, {
            version: 1,
            accountId: lease.accountId,
            groupId,
            draft,
            blank: editor.blank,
            attempt: pending,
          }),
        );
        storing = false;
        attempt = pending;
      }
      if (!current(owner) || view !== route || !owns()) return;
      publish({
        ...snapshot,
        expense: { ...snapshot.expense, context, attempt, persistence: 'saved' },
      });
      const receiptId = parseCreatedExpenseId(
        await ledgerWrite(groupId, `/api/groups/${groupId}/expenses`, owner, {
          method: 'POST',
          serializedBody: attempt.body,
          idempotencyKey: attempt.key,
        }),
        groupId,
      );
      await lease.write(async () => {
        const stored = await storage.load(lease.accountId, groupId);
        if (stored === null) return;
        const saved = parseStoredExpenseDraft(stored, lease.accountId, groupId);
        // Another recovery may already have confirmed this request and created a new draft.
        if (saved.attempt?.key === attempt!.key && saved.attempt.body === attempt!.body)
          await storage.remove(lease.accountId, groupId);
      });
      resolvedReceipt = receiptId;
      if (!current(owner) || view !== route || !owns()) return;
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          status: 'saved',
          receiptId,
          attempt: null,
          attemptRejected: false,
          draft: null,
          preview: null,
          message: 'Expense saved.',
        },
      });
      successHandled = true;
      const invitation = openWaitingInvitation();
      if (invitation) await invitation;
      else
        returnToGroup(
          savedReturn(groupId, 'create'),
          ledgerSnackbar(
            groupId,
            `Expense saved${SEPARATOR}${draft.description.trim()}`,
            context,
            draft.date,
          ),
        );
      await refreshLedgerViews(groupId, owner, !invitation);
    } catch (error) {
      if (
        !current(owner) ||
        view !== route ||
        error instanceof Superseded ||
        (!owns() && !(error instanceof RequestError && [403, 404, 422].includes(error.status)))
      )
        return;
      // An archived Group refused it outright, after confirming any earlier try: nothing was
      // recorded. The form says so and is blocked, as for a Group that was lost (#578).
      if (refusedAsArchived(error)) {
        publish({
          ...snapshot,
          expense: { ...snapshot.expense, status: 'blocked', message: error.message },
        });
        return;
      }
      // Save's live check found the Group lost: the form is blocked, with Discard, as when the
      // check on opening finds it lost; leaving removes what this device kept for it (#373).
      if (
        snapshot.expense.accessLost &&
        error instanceof RequestError &&
        [403, 404].includes(error.status)
      ) {
        publish({
          ...snapshot,
          expense: { ...snapshot.expense, status: 'blocked', message: error.message },
        });
        return;
      }
      const rejection = expenseRejectionMessage(error);
      // Only a first send's rejection frees the draft. A retry's first try may be recorded.
      if (attempt && !editor.attempt && rejection) {
        try {
          await lease.write(() =>
            storage.save(lease.accountId, groupId, {
              version: 1,
              accountId: lease.accountId,
              groupId,
              draft,
              blank: editor.blank,
            }),
          );
          if (!current(owner) || view !== route) return;
          publish({
            ...snapshot,
            expense: {
              ...snapshot.expense,
              attempt: null,
              status: 'editing',
              persistence: 'saved',
              message: rejection,
            },
          });
          if (error instanceof RequestError && error.code === 'CURRENCY_MISMATCH')
            await recheckExpenseCurrencies(groupId, owner, view);
          return;
        } catch {
          /* Preserve the immutable attempt until local cleanup succeeds. */
        }
      }
      const refused = !!editor.attempt && refusesRetry(error);
      if (refused && current(owner)) {
        // Stored with the save, so Discard is still offered after reopening or a restart.
        try {
          await lease.write(async () => {
            const stored = await storage.load(lease.accountId, groupId);
            if (stored === null) return;
            const saved = parseStoredExpenseDraft(stored, lease.accountId, groupId);
            if (saved.attempt?.key === attempt!.key && saved.attempt.body === attempt!.body)
              await storage.save(lease.accountId, groupId, {
                ...(stored as object),
                attemptRejected: true,
              });
          });
        } catch (storeError) {
          if (storeError instanceof Superseded) return;
          /* This form still offers Discard; only a reopened one won't. */
        }
      }
      if (!current(owner) || view !== route) return;
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          attempt,
          attemptRejected: refused || snapshot.expense.attemptRejected,
          persistence: storing ? 'error' : snapshot.expense.persistence,
          status: attempt ? 'uncertain' : 'editing',
          message: storing
            ? 'Could not save the submission on this device. No Expense was sent. Retry local storage before saving.'
            : refused
              ? `${PRODUCT_NAME} refused this retry.${rejection ? ` ${rejection}` : ''} ${refusedRetryNotice}`
              : attempt
                ? `${error instanceof RequestError ? `${error.message} ` : ''}This Expense may already be saved. Checking reuses the same submission, so it can’t be recorded twice.`
                : expenseFailureMessage(
                    error,
                    'Could not prepare this Expense. Your draft is still here.',
                  ),
        },
      });
    } finally {
      // Warm links may replace the editor while transport/storage is pending.
      // Reconcile only this draft; never install it into a newer account or editor.
      if (
        current(owner) &&
        (view !== route || !owns()) &&
        snapshot.expense.groupId === groupId &&
        snapshot.expense.draft === draft &&
        snapshot.expense.status === 'saving'
      ) {
        publish({
          ...snapshot,
          expense: {
            ...snapshot.expense,
            status: resolvedReceipt ? 'saved' : attempt ? 'uncertain' : 'editing',
            attempt: resolvedReceipt ? null : attempt,
            attemptRejected: !resolvedReceipt && snapshot.expense.attemptRejected,
            draft: resolvedReceipt ? null : draft,
            preview: resolvedReceipt ? null : snapshot.expense.preview,
            receiptId: resolvedReceipt,
            persistence: storing ? 'error' : snapshot.expense.persistence,
            message: resolvedReceipt
              ? 'Expense saved.'
              : attempt
                ? 'Resume this draft to confirm the same submission.'
                : 'Your draft is still here.',
          },
        });
      }
      if (current(owner) && resolvedReceipt && !successHandled && (view !== route || !owns())) {
        await refreshLedgerViews(groupId, owner, false);
      }
    }
  };

  /**
   * The Group as its view verified it from Splitbook within the display freshness window, timed
   * from that answer: never a saved copy (restoring or falling back to one moves the query's own
   * time, not the answer's), never while offline, never while it is being read again. Null
   * otherwise.
   */
  const verifiedGroup = (groupId: string) => {
    if (offlineSession || snapshot.offline.active) return null;
    const state = queryClient.getQueryState<Envelope>(groupKey(account(), groupId));
    const answer = state?.data;
    return answer?.source === 'network' &&
      state!.fetchStatus !== 'fetching' &&
      answer.refreshedAt <= Date.now() &&
      Date.now() - answer.refreshedAt < freshness
      ? answer.value
      : null;
  };
  /**
   * The Group the Record payment sheet checks a payment against: the one its view verified
   * within the freshness window, as another screen over the Group reuses it (#333), or read now.
   */
  const settlementGroup = async (groupId: string, owner: number) => {
    const group = parseGroup(
      verifiedGroup(groupId) ?? (await request(`/api/groups/${groupId}`, owner)),
    );
    if (group.id !== groupId)
      throw new RequestError('The server returned a different Group. Please retry.', 500);
    if (!group.members.some((m) => m.user.id === snapshot.auth.user?.id)) {
      await forgetGroup(groupId, 403, owner);
      throw new RequestError('You no longer have access to this Group.', 403);
    }
    return group;
  };
  /**
   * The Group's latest Balances, read live, after any read of the Group (M1-5, AMEND-1). Their
   * suggestions are what a payment is checked against; a lost Group refuses them (403) as it
   * refuses its own read, and is purged the same way.
   */
  const settlementBalances = async (groupId: string, owner: number) => {
    const value = await request(`/api/groups/${groupId}/balances`, owner);
    const balances = parseGroupBalances(value);
    if (current(owner)) groupQueries.sheetBalances(groupId, value);
    return balances;
  };
  const settlementContext = async (groupId: string, owner: number) => {
    const group = await settlementGroup(groupId, owner);
    return { group, balances: await settlementBalances(groupId, owner) };
  };
  /**
   * The Record payment sheet over Balances. It checks the Group its view verified within the
   * freshness window, or reads it first, then reads the Balances live (#333); its reads never
   * cancel the Group's own reads, and leaving the Group or closing the sheet cancels them.
   * `chosen` is the payment chosen on Balances, which the sheet shows as Balances did while it
   * checks (#334).
   */
  const openSettlements = async (
    groupId: string,
    chosen: SettlementChoice | null = null,
    widgetEntry = false,
  ) => {
    if (snapshot.auth.status !== 'authenticated') return;
    const owner = generation,
      request = ++settlementRequest,
      lease = accountStorage(),
      storage = dependencies.settlementAttempts;
    // Until the check reads the Group, the sheet names people as this phone knows them: from
    // the Group's Balances, then its members, which win (#334).
    const known: Record<string, string> = {};
    if (snapshot.financial.groupId === groupId)
      for (const bucket of snapshot.financial.balances.data ?? [])
        for (const person of [
          ...bucket.balances.map(({ user }) => user),
          ...bucket.debts.flatMap(({ from, to }) => [from, to]),
        ])
          if (person.id) known[person.id] = person.name;
    if (snapshot.detail.id === groupId)
      for (const { user } of snapshot.detail.data?.members ?? []) known[user.id] = user.name;
    navigate(
      { screen: 'settlement', groupId, reread: rereadOf(groupId) },
      {
        settlement: {
          ...emptySettlement(),
          groupId,
          status: 'loading',
          chosen,
          known,
          widgetEntry,
        },
      },
    );
    const view = route;
    const stale = () => !current(owner) || view !== route || request !== settlementRequest;
    try {
      if (!lease || !storage) throw new DeviceStorageError(recoveryStorageMissing);
      if (financialCleanup.blocked(lease.accountId, groupId)) {
        publish({
          ...snapshot,
          settlement: {
            ...snapshot.settlement,
            status: 'blocked',
            message: financialCleanupMessage,
            known: {},
          },
        });
        return;
      }
      let recovery: ReturnType<typeof parseSettlementAttempt> | null;
      try {
        const stored = await lease.write(() => storage.load(lease.accountId, groupId));
        recovery =
          stored === null ? null : parseSettlementAttempt(stored, lease.accountId, groupId);
      } catch (error) {
        if (error instanceof Superseded || !current(owner)) throw error;
        // The stored record is left exactly as it is, for a later explicit retry.
        throw new DeviceStorageError(recoveryStorageUnreadable);
      }
      if (stale()) return;
      if (recovery) publish({ ...snapshot, settlement: { ...snapshot.settlement, ...recovery } });
      const context = await settlementContext(groupId, owner);
      if (stale()) return;
      publish({
        ...snapshot,
        settlement: {
          ...snapshot.settlement,
          ...context,
          status: recovery ? 'uncertain' : 'ready',
          message: recovery ? unconfirmedPayment : null,
        },
      });
    } catch (error) {
      if (stale() || error instanceof Superseded) return;
      if (error instanceof RequestError && error.networkFailure) settlementUnreachable = view;
      const status =
        error instanceof RequestError && [403, 404].includes(error.status)
          ? 'blocked'
          : snapshot.settlement.attempt
            ? 'uncertain'
            : 'error';
      // Storage problems say so, rather than pointing at the connection. With nothing stored, a
      // phone that can't reach Splitbook is offline, and says so in the offline tone (#868).
      const reason =
        status === 'error' && error instanceof RequestError && error.networkFailure
          ? recordWhileOffline
          : error instanceof RequestError || error instanceof DeviceStorageError
            ? error.message
            : 'Couldn’t check the latest balances. Close this and try again when you’re connected.';
      publish({
        ...snapshot,
        settlement: {
          ...snapshot.settlement,
          status,
          // Refused: what this phone knew of the Group names no one on the sheet (#334).
          known: status === 'blocked' ? {} : snapshot.settlement.known,
          // A payment stored on this phone may still be recorded, whatever kept this check from
          // running: it says so too, so it's never taken for one that wasn't (#334).
          message: status === 'uncertain' ? `${reason} ${unconfirmedPayment}` : reason,
        },
      });
    }
  };
  const selectSettlement = (paidBy: string, paidTo: string, currency: string) => {
    const state = snapshot.settlement,
      account = snapshot.auth.user?.id;
    if (
      snapshot.screen !== 'settlement' ||
      state.status !== 'ready' ||
      state.attempt ||
      !state.group ||
      !account
    )
      return;
    const debt = state.balances
      .find((b) => b.currency === currency)
      ?.debts.find((d) => d.from.id === paidBy && d.to.id === paidTo);
    // A Debt is recorded in its own currency, whichever of the Group's it is (#728).
    if (
      !debt ||
      !canRecordSettlement(account, paidBy, paidTo) ||
      !state.group.members.some((m) => m.user.id === paidBy) ||
      !state.group.members.some((m) => m.user.id === paidTo)
    )
      return;
    publish({
      ...snapshot,
      settlement: {
        ...state,
        status: 'editing',
        draft: { paidBy, paidTo, currency, amount: String(debt.amount), note: '' },
        crossCurrency: null,
        batch: null,
        suggested: debt.amount,
        acknowledged: false,
        message: null,
        validation: emptyFormValidation(),
      },
    });
  };
  const updateSettlement = (patch: Partial<Pick<SettlementDraft, 'amount' | 'note'>>) => {
    const state = snapshot.settlement;
    if (
      snapshot.screen !== 'settlement' ||
      !['editing', 'review'].includes(state.status) ||
      state.attempt ||
      !state.draft
    )
      return;
    const draft = { ...state.draft, ...patch };
    publish({
      ...snapshot,
      settlement: {
        ...state,
        status: 'editing',
        draft,
        acknowledged: draft.amount === state.draft.amount && state.acknowledged,
        message: null,
        validation: { ...state.validation, errors: validateSettlementDraft(draft) },
      },
    });
  };
  /** Leaving a field shows its correction, if any; typing alone never does. */
  const touchSettlementField = (field: SettlementField) => {
    const state = snapshot.settlement;
    if (
      snapshot.screen !== 'settlement' ||
      !['editing', 'review'].includes(state.status) ||
      !state.draft ||
      state.validation.touched.includes(field)
    )
      return;
    publish({
      ...snapshot,
      settlement: {
        ...state,
        validation: touchField(state.validation, field, validateSettlementDraft(state.draft)),
      },
    });
  };
  /**
   * "I meant to pay more than suggested", or "Priya Shah paid more than suggested" for the member
   * being paid: Record waits for it above the suggestion.
   */
  const acknowledgeSettlement = (acknowledged = true) => {
    if (
      snapshot.screen === 'settlement' &&
      ['editing', 'review'].includes(snapshot.settlement.status) &&
      !snapshot.settlement.attempt
    )
      publish({ ...snapshot, settlement: { ...snapshot.settlement, acknowledged } });
  };
  /** An amount as a field shows it, "20.00", or "1060" in yen; as typed while it isn't one. */
  const fieldAmount = (amount: string, currency: string) => {
    try {
      return toMajorAmount(parseAmountMinor(amount, currency), currency).toFixed(
        getCurrencyPrecision(currency),
      );
    } catch {
      return amount;
    }
  };
  /** The sheet's entries can change: a payment being entered, not one already sent. */
  const enteringSettlement = () =>
    snapshot.screen === 'settlement' &&
    ['editing', 'review'].includes(snapshot.settlement.status) &&
    !snapshot.settlement.attempt &&
    snapshot.settlement.draft !== null;
  /**
   * Pay in: the Debt's own currency, or another of the Group's (#728, the web's #727). The amount
   * cleared carries over; another currency starts afresh at its suggested rate, looked up live.
   */
  const choosePaidCurrency = async (paidCurrency: string) => {
    const state = snapshot.settlement;
    if (!enteringSettlement() || !state.draft || !state.group || !state.groupId) return;
    if (state.batch) return payBatchIn(paidCurrency);
    const { draft, crossCurrency, groupId } = state;
    if ((crossCurrency?.paidCurrency ?? draft.currency) === paidCurrency) return;
    if (paidCurrency !== draft.currency && !groupCurrencies(state.group).includes(paidCurrency))
      return;
    const asked = ++rateRequest;
    const cleared = crossCurrency?.entry.cleared ?? fieldAmount(draft.amount, draft.currency);
    const next = { ...draft, amount: cleared };
    const pair = { currency: draft.currency, paidCurrency };
    publish({
      ...snapshot,
      settlement: {
        ...state,
        status: 'editing',
        draft: next,
        crossCurrency:
          paidCurrency === draft.currency
            ? null
            : {
                paidCurrency,
                entry: startCrossCurrencyEntry(pair, cleared, null),
                rate: { status: 'loading' },
              },
        acknowledged: cleared === draft.amount && state.acknowledged,
        message: null,
        validation: { ...state.validation, errors: validateSettlementDraft(next) },
      },
    });
    if (paidCurrency !== draft.currency) await lookUpRate(groupId, pair, asked);
  };
  /**
   * The Group's suggested rate for the pair (#726), once per choice of currency, and again when
   * the connection returns to a sheet that couldn't reach Splitbook. The sheet opens at it unless
   * the member has already set the rate or the amount paid; theirs stays.
   */
  /** The Group's suggested rate for the pair (#726), read live; never saved on this phone. */
  const readRate = async (groupId: string, pair: PaymentCurrencies, owner: number) => {
    try {
      const { suggestion, reason } = parseRateSuggestionResponse(
        await request(
          groupRatesPath(groupId, { from: pair.currency, to: pair.paidCurrency }),
          owner,
        ),
      );
      return (
        suggestion ? { status: 'ready', suggestion } : { status: 'none', reason }
      ) as PaymentRateState;
    } catch (error) {
      // "No rate suggested" is for the rate service alone: offline, the sheet waits instead.
      return (
        error instanceof RequestError && error.networkFailure
          ? { status: 'unreachable' }
          : { status: 'none', reason: null }
      ) as PaymentRateState;
    }
  };
  const lookUpRate = async (groupId: string, pair: PaymentCurrencies, asked: number) => {
    const owner = generation,
      view = route;
    const rate = await readRate(groupId, pair, owner);
    const state = snapshot.settlement;
    const cross = state.crossCurrency;
    if (
      !current(owner) ||
      view !== route ||
      asked !== rateRequest ||
      cross?.paidCurrency !== pair.paidCurrency
    )
      return;
    const { entry } = cross;
    const untouched =
      entry.rate === '' && !entry.drivers.includes('rate') && !entry.drivers.includes('paid');
    publish({
      ...snapshot,
      settlement: {
        ...state,
        crossCurrency: {
          ...cross,
          rate,
          entry:
            rate.status === 'ready' && untouched
              ? startCrossCurrencyEntry(pair, entry.cleared, rate.suggestion)
              : entry,
        },
      },
    });
  };
  /** One of the three linked fields changed: it and the one set before it stay, the third follows. */
  const editCrossCurrency = (field: CrossCurrencyField, text: string) => {
    const state = snapshot.settlement;
    const cross = state.crossCurrency;
    if (!enteringSettlement() || !state.draft || !cross) return;
    const pair = { currency: state.draft.currency, paidCurrency: cross.paidCurrency };
    const entry = editCrossCurrencyEntry(cross.entry, pair, field, text);
    const draft = { ...state.draft, amount: entry.cleared };
    publish({
      ...snapshot,
      settlement: {
        ...state,
        status: 'editing',
        draft,
        crossCurrency: { ...cross, entry },
        acknowledged: draft.amount === state.draft.amount && state.acknowledged,
        message: null,
        validation: { ...state.validation, errors: validateSettlementDraft(draft) },
      },
    });
  };
  /** Use ₹92.10: the suggested rate again, beside the member's own (#728). */
  const restoreSuggestedRate = () => {
    const rate = snapshot.settlement.crossCurrency?.rate;
    if (rate?.status === 'ready')
      editCrossCurrency('rate', suggestedRateText(rate.suggestion.rate));
  };
  /**
   * Settle up (#734, board "Settle both currencies at once"): one payment, in one currency, for
   * every Debt the payer owes the other in two currencies or more, each at its own rate. It is
   * paid in the Group's main currency, the first Pay in offers, even when no Debt is in it (#872);
   * the rates for the Debts in other currencies are looked up live.
   */
  const selectSettleAll = async (paidBy: string, paidTo: string) => {
    const state = snapshot.settlement,
      account = snapshot.auth.user?.id;
    if (
      snapshot.screen !== 'settlement' ||
      state.status !== 'ready' ||
      state.attempt ||
      !state.group ||
      !state.groupId ||
      !account ||
      !canRecordSettlement(account, paidBy, paidTo) ||
      !state.group.members.some((m) => m.user.id === paidBy) ||
      !state.group.members.some((m) => m.user.id === paidTo)
    )
      return;
    const debts = settleAllDebtsBetween(
      paymentBalances(state.balances),
      paidBy,
      paidTo,
      groupCurrencies(state.group),
      state.group.members.map((member) => member.user.id),
    );
    const [paidCurrency] = settleAllPayCurrencies(
      debts,
      groupCurrencies(state.group),
      state.group.defaultCurrency,
    );
    if (debts.length < 2 || !paidCurrency) return;
    const asked = ++rateRequest;
    publish({
      ...snapshot,
      settlement: {
        ...state,
        status: 'editing',
        draft: { paidBy, paidTo, currency: paidCurrency, amount: '', note: '' },
        crossCurrency: null,
        batch: { paidBy, paidTo, debts, paidCurrency, rates: waitingRates(debts, paidCurrency) },
        suggested: null,
        acknowledged: false,
        message: null,
        validation: emptyFormValidation(),
      },
    });
    await lookUpBatchRates(state.groupId, asked);
  };
  /** Each Debt in another currency than the paying one, its rate being looked up. */
  const waitingRates = (debts: { currency: string }[], paidCurrency: string) =>
    Object.fromEntries(
      debts
        .filter(({ currency }) => currency !== paidCurrency)
        .map(({ currency }) => [
          currency,
          { state: { status: 'loading' } as PaymentRateState, custom: null },
        ]),
    );
  /** The settle-up's rates, looked up live, each into its Debt as it comes. */
  const lookUpBatchRates = async (groupId: string, asked: number) => {
    const owner = generation,
      view = route,
      batch = snapshot.settlement.batch;
    if (!batch) return;
    await Promise.all(
      Object.keys(batch.rates).map(async (currency) => {
        const rate = await readRate(groupId, { currency, paidCurrency: batch.paidCurrency }, owner);
        const latest = snapshot.settlement.batch;
        if (
          !current(owner) ||
          view !== route ||
          asked !== rateRequest ||
          latest?.paidCurrency !== batch.paidCurrency ||
          !latest.rates[currency]
        )
          return;
        publish({
          ...snapshot,
          settlement: {
            ...snapshot.settlement,
            batch: {
              ...latest,
              rates: { ...latest.rates, [currency]: { ...latest.rates[currency]!, state: rate } },
            },
          },
        });
      }),
    );
  };
  /**
   * Pay the settle-up in another currency Pay in offers, the main one or a Debt's (#872): each
   * rate starts afresh.
   */
  const payBatchIn = async (paidCurrency: string) => {
    const state = snapshot.settlement,
      batch = state.batch;
    if (!batch || !state.group || !state.groupId || !state.draft) return;
    if (
      batch.paidCurrency === paidCurrency ||
      !settleAllPayCurrencies(
        batch.debts,
        groupCurrencies(state.group),
        state.group.defaultCurrency,
      ).includes(paidCurrency)
    )
      return;
    const asked = ++rateRequest;
    publish({
      ...snapshot,
      settlement: {
        ...state,
        status: 'editing',
        draft: { ...state.draft, currency: paidCurrency },
        batch: { ...batch, paidCurrency, rates: waitingRates(batch.debts, paidCurrency) },
        message: null,
      },
    });
    await lookUpBatchRates(state.groupId, asked);
  };
  /** The member's own rate for one Debt of the settle-up, or null for its suggestion again. */
  const setBatchRate = (currency: string, custom: string | null) => {
    const state = snapshot.settlement,
      batch = state.batch;
    if (!enteringSettlement() || !batch?.rates[currency]) return;
    publish({
      ...snapshot,
      settlement: {
        ...state,
        status: 'editing',
        batch: {
          ...batch,
          rates: { ...batch.rates, [currency]: { ...batch.rates[currency]!, custom } },
        },
        message: null,
      },
    });
  };
  const editBatchRate = (currency: string, text: string) => setBatchRate(currency, text);
  /** Use ₹92.10: the Debt's suggested rate again (#734). */
  const restoreBatchRate = (currency: string) => setBatchRate(currency, null);
  /** A payment's retry identity, stored on this device before anything is sent. */
  const storeAttempt = async (
    lease: AccountStorageLease,
    storage: NonNullable<MobileDependencies['settlementAttempts']>,
    groupId: string,
    body: string,
    owner: number,
  ) => {
    const pending = { key: dependencies.newSubmissionKey?.() ?? '', body };
    const value = { version: 1, accountId: lease.accountId, groupId, ...pending };
    parseSettlementAttempt(value, lease.accountId, groupId);
    try {
      await lease.write(() => storage.save(lease.accountId, groupId, value));
    } catch (error) {
      if (error instanceof Superseded || !current(owner)) throw error;
      throw new DeviceStorageError(
        'Nothing was sent: this device couldn’t store a recovery copy of the payment. Your entries are kept. Choose Record payment again.',
      );
    }
    return pending;
  };
  const recordSettlement = async () => {
    const state = snapshot.settlement,
      lease = accountStorage(),
      storage = dependencies.settlementAttempts;
    if (
      snapshot.screen !== 'settlement' ||
      !['editing', 'review', 'uncertain'].includes(state.status) ||
      !state.draft ||
      !state.groupId
    )
      return;
    // A payment in another currency waits for its rate and both amounts (#728). Offline it waits
    // for a connection: a rate typed then would be recorded as if none could be suggested.
    const cross = state.attempt ? null : state.crossCurrency;
    const pair = cross && { currency: state.draft.currency, paidCurrency: cross.paidCurrency };
    const reading = cross && pair ? readCrossCurrencyEntry(cross.entry, pair) : null;
    if (cross && reading) {
      const waiting =
        cross.rate.status === 'loading'
          ? recordWaitsForRate
          : cross.rate.status === 'unreachable'
            ? recordNeedsConnection
            : reading.status === 'incomplete'
              ? enterRateOrPaid
              : reading.status === 'invalid'
                ? reading.message
                : null;
      if (waiting) {
        publish({ ...snapshot, settlement: { ...state, status: 'editing', message: waiting } });
        return;
      }
    }
    // Settling up waits for every Debt's rate, by the same rules (#734).
    const batch = state.attempt ? null : state.batch;
    const batchReading = batch ? readSettleAll(batch) : null;
    const batchWaiting = batchReading && settleAllWaiting(batchReading);
    if (batchWaiting) {
      publish({
        ...snapshot,
        settlement: { ...state, status: 'editing', message: batchWaiting },
      });
      return;
    }
    // Corrections stay on their fields, every entry is kept, and nothing is requested.
    if (!state.attempt && !batch) {
      const errors = validateSettlementDraft(state.draft);
      const rejected = rejectFields(settlementFields, state.validation, errors);
      if (rejected) {
        publish({
          ...snapshot,
          settlement: {
            ...state,
            status: 'editing',
            message: settlementCorrectionSummary(errors),
            validation: rejected,
          },
        });
        return;
      }
    }
    // A payment is only sent once its retry identity is stored on this device.
    if (!lease || !storage) {
      publish({
        ...snapshot,
        settlement: {
          ...state,
          message:
            'This device can’t keep a recovery copy of the payment right now, so it can’t be recorded yet. Your entries are kept. Try again, or sign out and back in.',
        },
      });
      return;
    }
    const owner = generation,
      view = route,
      groupId = state.groupId;
    // A payment in another currency shows what it paid once its record is stored (#728).
    let draft = state.draft,
      stored = draft;
    const owns = queryOwner(queryClient, groupKey(account(), groupId));
    let attempt = state.attempt,
      completed = false,
      // Whether the payment went out: until then, a failure can't have recorded it (#334).
      sending = false;
    let checkedGroup = state.group;
    const removeStoredAttempt = async () => {
      const sent = attempt;
      if (!sent) return;
      await lease.write(async () => {
        const value = await storage.load(lease.accountId, groupId);
        if (value === null) return;
        const pending = parseSettlementAttempt(value, lease.accountId, groupId).attempt;
        if (pending.key === sent.key && pending.body === sent.body)
          await storage.remove(lease.accountId, groupId);
      });
    };
    publish({ ...snapshot, settlement: { ...state, status: 'saving', message: null } });
    try {
      // The Group the sheet's check named stands (#333): Splitbook checks members, currency and
      // who may record on the payment itself. Only the Balances are read again, live: their
      // suggestion is what the payment is checked against, and a Retry's only check before it
      // is sent again.
      const context = {
        group: state.group ?? (await settlementGroup(groupId, owner)),
        balances: await settlementBalances(groupId, owner),
      };
      if (!current(owner) || view !== route || !owns()) return;
      checkedGroup = context.group;
      assertSettlementMembers(
        new Set(context.group.members.map((m) => m.user.id)),
        draft.paidBy,
        draft.paidTo,
      );
      assertSettlementAuthorization(lease.accountId, draft.paidBy, draft.paidTo);
      if (!attempt && batch && batchReading?.amounts) {
        // Each Debt as the Balances just read it: one gone ends the payment; one changed shows,
        // and waits to be recorded again. Nobody pays a Debt that isn't there (#734).
        const latest = settleAllDebtsBetween(
          paymentBalances(context.balances),
          batch.paidBy,
          batch.paidTo,
          groupCurrencies(context.group),
          context.group.members.map((member) => member.user.id),
        );
        const debts = batch.debts.map(({ currency }) =>
          latest.find((debt) => debt.currency === currency),
        );
        if (debts.some((debt) => !debt)) {
          publish({
            ...snapshot,
            settlement: {
              ...state,
              ...context,
              status: 'ready',
              draft: null,
              batch: null,
              message: suggestionChanged,
              validation: emptyFormValidation(),
            },
          });
          return;
        }
        if (debts.some((debt, index) => debt!.amountMinor !== batch.debts[index]!.amountMinor)) {
          publish({
            ...snapshot,
            settlement: {
              ...state,
              ...context,
              status: 'review',
              batch: { ...batch, debts: debts as typeof batch.debts },
              message: 'The Debts changed. Check the payment, then record again.',
            },
          });
          return;
        }
      }
      if (!attempt && batch && batchReading?.amounts) {
        const { amounts } = batchReading;
        // One Settlement for each Debt, in one request: its body is what's stored and resent.
        const body = batchBody({
          ...draft,
          currency: amounts.paidCurrency,
          amount: '',
          batch: amounts.settlements,
        });
        stored = {
          ...draft,
          currency: amounts.paidCurrency,
          amount: String(toMajorAmount(amounts.totalPaidMinor, amounts.paidCurrency)),
          batch: JSON.parse(body).settlements,
        };
        attempt = await storeAttempt(lease, storage, groupId, body, owner);
      }
      if (!attempt) {
        const preview = paymentPreview(context.balances, {
          ...draft,
          amountMinor: parseAmountMinor(draft.amount, draft.currency),
        })!; // Field validation above already requires a positive payment.
        const suggested = toMajorAmount(preview.suggestedMinor, draft.currency);
        // The suggestion is gone: recording it anyway would be a payment nobody suggested.
        if (preview.suggestedMinor === 0) {
          publish({
            ...snapshot,
            settlement: {
              ...state,
              ...context,
              status: 'ready',
              draft: null,
              suggested: null,
              acknowledged: false,
              message: suggestionChanged,
              validation: emptyFormValidation(),
            },
          });
          return;
        }
        if (
          preview.suggestedMinor !==
          (state.suggested === null ? null : parseAmountMinor(state.suggested, draft.currency))
        ) {
          publish({
            ...snapshot,
            settlement: {
              ...state,
              ...context,
              suggested,
              status: 'review',
              acknowledged: false,
              message: 'The suggested amount changed. Check the amount, then record again.',
            },
          });
          return;
        }
        if (preview.overpays && !state.acknowledged) {
          publish({
            ...snapshot,
            settlement: {
              ...state,
              status: 'review',
              message:
                'This payment exceeds the current suggestion. Acknowledge the difference before recording.',
            },
          });
          return;
        }
        // The Debt's own currency needs no other check: the Balances just read have a Debt in it,
        // and the server records one in a currency the Group no longer lists, too (#727, #728).
        // Paid in another currency, it sends what was paid and at what rate beside the amount
        // cleared, with the suggestion the sheet looked up, if any.
        const paid =
          cross && pair && reading?.status === 'valid'
            ? crossCurrencyPaymentFields(
                pair,
                cross.entry,
                reading.amounts,
                cross.rate.status === 'ready' ? cross.rate.suggestion : null,
              )
            : undefined;
        if (paid) stored = { ...draft, paid };
        attempt = await storeAttempt(lease, storage, groupId, settlementBody(stored), owner);
      }
      if (!current(owner) || view !== route || !owns()) return;
      draft = stored;
      publish({ ...snapshot, settlement: { ...snapshot.settlement, attempt, draft } });
      sending = true;
      // A settle-up goes to /settlements/batch: all its Settlements in one request, or none.
      const settlingUp = isBatchBody(attempt.body);
      const response = await ledgerWrite(
        groupId,
        `/api/groups/${groupId}/settlements${settlingUp ? '/batch' : ''}`,
        owner,
        { method: 'POST', serializedBody: attempt.body, idempotencyKey: attempt.key },
      );
      if (settlingUp) parseRecordedBatch(response, groupId, attempt.body);
      else parseRecordedSettlement(response, groupId, attempt.body);
      await removeStoredAttempt();
      completed = true;
      // The record is gone from this device, so Balances no longer offers it.
      if (current(owner) && snapshot.pendingPayment?.groupId === groupId) {
        pendingRequest += 1;
        publish({ ...snapshot, pendingPayment: null });
      }
      if (!current(owner) || view !== route || !owns()) return;
      // The sheet closes onto Balances, which the refresh below reads again.
      showSettlementGroup(
        groupAt(groupId, 'balances'),
        { groupId, message: 'Payment recorded', viewMonth: null },
        null,
      );
    } catch (error) {
      if (
        !current(owner) ||
        error instanceof Superseded ||
        (!owns() && !(error instanceof RequestError && [403, 404, 422].includes(error.status)))
      )
        return;
      if (refusedAsArchived(error)) {
        let message = error.message;
        if (sending) {
          // The payment endpoint confirms a landed key before its archive check. Its refusal
          // proves nothing was recorded (#1153); a refused preflight read proves no such thing.
          try {
            await removeStoredAttempt();
            attempt = null;
          } catch (cleanupError) {
            if (cleanupError instanceof Superseded || !current(owner)) return;
            // The denial already journalled cleanup. A failed removal stays locked until it
            // succeeds; it must not turn a definite refusal into an offered Retry or Discard.
            message += ` ${financialCleanupMessage}`;
          }
        }
        if (!current(owner) || view !== route) return;
        // Only the parties' display names survive this specific refusal. The Group, its saved
        // reads and actual access-denial privacy rules still go through the normal purge.
        const known = Object.fromEntries(
          [draft.paidBy, draft.paidTo].flatMap((id) => {
            const name =
              checkedGroup?.members.find(({ user }) => user.id === id)?.user.name ??
              state.known[id];
            return name ? [[id, name]] : [];
          }),
        );
        publish({
          ...snapshot,
          ...(sending && snapshot.pendingPayment?.groupId === groupId && !attempt
            ? { pendingPayment: null }
            : {}),
          settlement: {
            ...snapshot.settlement,
            status: 'blocked',
            message,
            ...(sending ? { attempt, known, accessLost: false } : {}),
          },
        });
        return;
      }
      const correctionCodes: Record<string, string> = {
        CURRENCY_MISMATCH: 'The Group currency changed. Close this and choose the payment again.',
        INVALID_MEMBERS:
          'The payer or recipient is no longer a Group member. Close this and choose another payment.',
        SAME_PARTY: 'Payer and recipient must be different people.',
        FORBIDDEN_SETTLEMENT: 'Only the payer or recipient can record this payment.',
        VALIDATION_ERROR: 'Check the actual amount, currency precision, and note before recording.',
        // A settle-up whose Debt has gone or turned around since the sheet's check (#734).
        NO_SETTLEMENT_DEBT: 'These Debts changed. Close this and check them again.',
      };
      const correction =
        error instanceof RequestError && error.status === 422 && error.code
          ? correctionCodes[error.code]
          : undefined;
      // Refused because the Group changed elsewhere, a member left or its currency changed: the
      // Group the sheet checked against is out of date. It is read again, as on main the check
      // before the payment would have read it, and the refused payment is no longer offered (#333).
      const changedGroup =
        error instanceof RequestError &&
        error.status === 422 &&
        ['INVALID_MEMBERS', 'CURRENCY_MISMATCH', 'NO_SETTLEMENT_DEBT'].includes(error.code ?? '');
      if (changedGroup && current(owner)) invalidateReads(`group:${groupId}`);
      // A settle-up's Retry carries the first try's key, and /settlements/batch answers one that
      // landed with its reply before it checks the Debts. Refused because they changed, it wasn't
      // recorded, so it ends as a first try refused does, and keeps nothing to retry (#802). A
      // single payment's route checks its members before its reply, so its refusals keep the
      // record, as any other refused Retry does.
      const debtsChanged =
        error instanceof RequestError &&
        error.code === 'NO_SETTLEMENT_DEBT' &&
        !!attempt &&
        isBatchBody(attempt.body);
      if (attempt && correction && (!state.attempt || debtsChanged)) {
        try {
          await removeStoredAttempt();
          attempt = null;
          if (!current(owner) || view !== route) return;
          publish({
            ...snapshot,
            settlement: {
              ...snapshot.settlement,
              attempt: null,
              // A payment the changed Group refused ends, as one whose suggestion is gone does,
              // and nothing is offered from the Group it was checked against until Close.
              ...(changedGroup
                ? {
                    status: 'ready' as const,
                    group: null,
                    draft: null,
                    batch: null,
                    suggested: null,
                    validation: emptyFormValidation(),
                  }
                : { status: 'editing' as const }),
              acknowledged: false,
              message:
                state.attempt && debtsChanged
                  ? 'These Debts changed, so this payment wasn’t recorded. Close this and check them again.'
                  : correction,
            },
          });
          return;
        } catch {
          /* A failed local cleanup keeps the recovery record locked. */
        }
      }
      if (!current(owner) || view !== route) return;
      const denied =
        (error instanceof RequestError && [403, 404, 409, 422].includes(error.status)) ||
        (error instanceof Error &&
          ['INVALID_MEMBERS', 'FORBIDDEN_SETTLEMENT', 'SAME_PARTY'].includes(error.message));
      // A Retry whose checks failed before the payment went out sent nothing this time: it says
      // why, as opening the sheet does. The first may still be recorded, so it says that too, and
      // stays unconfirmed, with the same record (#334).
      const unsent = !sending && error instanceof RequestError ? error.message : null;
      publish({
        ...snapshot,
        settlement: {
          ...snapshot.settlement,
          attempt,
          status: denied ? 'blocked' : attempt ? 'uncertain' : 'review',
          message: denied
            ? 'This payment can’t be recorded with your current access or details. Any unconfirmed record stays on this device.'
            : attempt
              ? unsent
                ? `${unsent} ${unconfirmedPayment}`
                : unconfirmedPayment
              : error instanceof Error
                ? error.message
                : 'Could not record this payment. Your entries are kept.',
        },
      });
    } finally {
      if (
        current(owner) &&
        (view !== route || !owns()) &&
        snapshot.settlement.draft === draft &&
        snapshot.settlement.status === 'saving'
      )
        publish({
          ...snapshot,
          settlement: {
            ...snapshot.settlement,
            attempt: completed ? null : attempt,
            draft: completed ? null : draft,
            status: completed ? 'ready' : attempt ? 'uncertain' : 'editing',
            message: completed
              ? 'Payment recorded.'
              : 'Your entries are retained. Review or explicitly retry after reconnecting.',
          },
        });
      if (current(owner) && completed) await refreshLedgerViews(groupId, owner, false);
    }
  };

  /**
   * Record on a suggested payment opens the sheet over Balances, pre-filled once a live read
   * confirms the suggestion. Recording needs a connection, so offline it does nothing.
   */
  const openRecordPayment = async (paidBy: string, paidTo: string, currency: string) => {
    const groupId = snapshot.detail.data?.id;
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'group' ||
      snapshot.destination !== 'balances' ||
      !groupId ||
      snapshot.offline.active ||
      // Balances out of date since a change written here offer no payment until read (#219).
      snapshot.financial.balances.changed
    )
      return;
    // The sheet shows the payment as Balances show it until its check lands (#334).
    const debt = snapshot.financial.balances.data
      ?.find((bucket) => bucket.currency === currency)
      ?.debts.find((item) => item.from.id === paidBy && item.to.id === paidTo);
    await checkChosenPayment(groupId, { paidBy, paidTo, currency, shown: debt?.amount ?? null });
  };

  /**
   * The sheet's check of the payment chosen on Balances, then that payment pre-filled from the
   * latest balances: on Record, and on Try again after the check couldn't run (#334).
   */
  /**
   * Settle both on Balances (#734) opens Settle up over Balances, filled in once a live read
   * confirms the Debts. Recording needs a connection, so offline it does nothing.
   */
  const openSettleAll = async (paidBy: string, paidTo: string) => {
    const groupId = snapshot.detail.data?.id;
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'group' ||
      snapshot.destination !== 'balances' ||
      !groupId ||
      snapshot.offline.active ||
      snapshot.financial.balances.changed
    )
      return;
    await checkChosenPayment(groupId, { paidBy, paidTo, currency: '', shown: null, all: true });
  };
  const checkChosenPayment = async (groupId: string, chosen: SettlementChoice) => {
    const { paidBy, paidTo, currency } = chosen;
    await trackRead(openSettlements(groupId, chosen));
    // Closed while the live read ran.
    const { screen, settlement: state } = latest();
    if (screen !== 'settlement' || state.groupId !== groupId) return;
    // An unconfirmed payment opens instead, and says why when it isn't the one chosen.
    if (
      state.status === 'uncertain' &&
      state.draft &&
      (state.draft.paidBy !== paidBy || state.draft.paidTo !== paidTo)
    )
      publish({
        ...snapshot,
        settlement: {
          ...state,
          message: `${earlierPayment} ${state.message ?? unconfirmedPayment}`,
        },
      });
    if (state.status !== 'ready') return;
    // Settle up: every Debt between the two, as the latest Balances have them (#734).
    if (chosen.all) {
      await selectSettleAll(paidBy, paidTo);
      if (!snapshot.settlement.batch && snapshot.settlement.status === 'ready')
        publish({
          ...snapshot,
          settlement: { ...snapshot.settlement, message: suggestionChanged },
        });
      return;
    }
    selectSettlement(paidBy, paidTo, currency);
    if (!snapshot.settlement.draft)
      publish({ ...snapshot, settlement: { ...snapshot.settlement, message: suggestionChanged } });
    // The member saw Balances' amount while the sheet checked: a new one says so (#334).
    else if (chosen.shown !== null && snapshot.settlement.suggested !== chosen.shown)
      publish({ ...snapshot, settlement: { ...snapshot.settlement, message: suggestionMoved } });
  };

  /** Check payment on Balances opens the Group's unconfirmed payment in the sheet, to retry. */
  const openPendingPayment = async () => {
    const groupId = snapshot.detail.data?.id;
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'group' ||
      snapshot.destination !== 'balances' ||
      !groupId ||
      snapshot.pendingPayment?.groupId !== groupId ||
      snapshot.offline.active
    )
      return;
    await checkPendingPayment(groupId);
  };

  /** The sheet's check of the Group's unconfirmed payment: on Check payment, and on Try again. */
  const checkPendingPayment = async (groupId: string) => {
    await trackRead(openSettlements(groupId));
    const { screen, settlement: state } = latest();
    // Resolved since Balances showed it: nothing is waiting any more.
    if (screen === 'settlement' && state.groupId === groupId && state.status === 'ready')
      publish({
        ...snapshot,
        settlement: {
          ...state,
          message: 'Nothing is waiting to be retried. Close this to see the latest balances.',
        },
      });
  };

  /**
   * Try again, once the sheet couldn't check the latest balances (#334): the same check, with
   * the same reads, for the same payment. It sends nothing, and Record waits for it as it does
   * when the sheet opens. An unconfirmed payment is retried by Record instead, with its own key.
   */
  const retrySettlementCheck = async () => {
    const { status, groupId, chosen } = snapshot.settlement;
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'settlement' ||
      status !== 'error' ||
      !groupId
    )
      return;
    await (chosen ? checkChosenPayment(groupId, chosen) : checkPendingPayment(groupId));
  };

  /**
   * Show the Group's Balances (`to`) under a closing sheet; late sheet reads can't reopen it.
   * `pending` is the unconfirmed payment Balances offers afterwards.
   */
  const showSettlementGroup = (
    to: GroupRoute,
    snackbar: GroupSnackbar | null,
    pending: PendingPayment | null,
  ) => {
    settlementRequest += 1;
    pendingRequest += 1;
    // A recorded payment says so at once; its message follows the reads after it (`confirmed`).
    confirmation = snackbar && { snackbar, subject: 'Balances', shown: snackbar, change: Infinity };
    navigate(to, {
      detail:
        snapshot.detail.id === to.groupId
          ? snapshot.detail
          : { status: 'loading', id: to.groupId, data: null, message: null, refreshedAt: null },
      settlement: emptySettlement(),
      pendingPayment: pending,
      snackbar,
    });
  };

  /** Confirmed device-only Discard: a blocked payment may already be recorded on the server. */
  const discardUnconfirmedSettlement = async () => {
    const state = snapshot.settlement;
    if (
      snapshot.screen !== 'settlement' ||
      state.status !== 'blocked' ||
      !state.accessLost ||
      !state.attempt ||
      !state.groupId
    )
      return;
    const owner = generation,
      view = route;
    if (await clearLostRecords(state.groupId, owner)) {
      if (!current(owner) || view !== route) return;
      return showHome();
    }
  };

  /** The Group view under the Record payment sheet, which it closes onto: Balances. */
  const underSheet = ({ groupId, reread }: Extract<Route, { screen: 'settlement' }>) =>
    groupAt(groupId, 'balances', reread);
  /**
   * Close and Android Back return to Balances; nothing is recorded. An unconfirmed payment stays
   * on Balances. Balances read again when the sheet's own check of the Group, or a payment whose
   * outcome is unknown, made them out of date (M1-5, AMEND-1).
   */
  const closeSettlement = async () => {
    const { group, balances, attempt, draft } = snapshot.settlement;
    if (route.screen !== 'settlement' || expenseNavigationBlocked()) return;
    if (lostGroups.has(route.groupId)) {
      const owner = generation,
        view = route;
      if (await clearLostRecords(route.groupId, owner)) {
        if (!current(owner) || view !== route) return;
        return showHome();
      }
      return;
    }
    const to = underSheet(route);
    const { groupId } = to;
    const shown = snapshot.detail.id === groupId && snapshot.detail.data !== null;
    // The sheet read Balances after its own check of the Group: when they're the ones shown,
    // they stand verified; newer ones, or a payment that may be recorded, are read again. A check
    // that reused the view's Group (#333) read nothing that made them out of date: newer Balances
    // it saw do, with Home's figures, as a read of the Group would have (M1-5, AMEND-1).
    const same = JSON.stringify(balances) === JSON.stringify(snapshot.financial.balances.data);
    if (shown && attempt === null && group !== null && same)
      groupQueries.adoptSheetBalances(groupId);
    else if (shown && group !== null && !same) invalidateReads(`balances:${groupId}`, 'home');
    const pending = attempt
      ? { groupId, draft }
      : snapshot.pendingPayment?.groupId === groupId
        ? snapshot.pendingPayment
        : null;
    // A Group a refusal made out of date (#333) has no query left: the view opens again, reading
    // it before its Balances (M1-5, AMEND-1). One still being read is followed as before.
    const regroup = !queryClient.getQueryData(groupKey(account(), groupId));
    showSettlementGroup(to, null, pending);
    if (!shown || regroup) await openGroup(groupId, true, 'balances');
    else await readFinancial('balances');
  };

  /** New Group's read of the preferred currency, which tests wait for. */
  let preferredCurrencyRead: Promise<void> = Promise.resolve();
  const startCreate = () => {
    if (snapshot.auth.status !== 'authenticated') return;
    const owner = generation;
    navigate({ screen: 'create' });
    // A new Group starts in the member's preferred currency, as on the web (#1306): as last known
    // at once, then as the server says it, while the member hasn't chosen one.
    startPreferredCurrency(profileData.knownPreferredCurrency());
    preferredCurrencyRead = profileData.preferredCurrency(owner).then((code) => {
      if (current(owner) && route.screen === 'create') startPreferredCurrency(code);
    });
  };
  /** The preferred currency in a Group form nothing was entered in yet, nor sent. */
  const startPreferredCurrency = (code: string | null) => {
    const { creation } = snapshot;
    const { draft } = creation;
    if (
      !code ||
      code === draft.defaultCurrency ||
      creation.currencyChosen ||
      creation.status !== 'editing' ||
      creation.attempt !== null ||
      draft.extraCurrencies.length
    )
      return;
    publish({
      ...snapshot,
      creation: { ...creation, draft: { ...draft, defaultCurrency: code } },
    });
  };

  const openSettings = () => {
    if (snapshot.auth.status !== 'authenticated' || expenseNavigationBlocked()) return;
    navigate({ screen: 'settings' });
    void notifications.read();
    // Whether the server has assistants switched on decides Account's Connected assistants.
    void assistantsData.read();
  };
  /** Account → Connected assistants (#622), where the server has assistants switched on. */
  const openAssistants = () => {
    if (route.screen !== 'settings' || snapshot.assistants.available !== true) return;
    // A snackbar from an earlier visit has said its piece.
    assistantsData.dismiss();
    navigate({ screen: 'assistants' });
    void assistantsData.read();
  };
  /** Account → Your profile (#1306): read from the server, so it needs a connection. */
  const openProfile = () => {
    if (
      route.screen !== 'settings' ||
      snapshot.auth.status !== 'authenticated' ||
      snapshot.offline.active ||
      !onlineManager.isOnline()
    )
      return;
    navigate({ screen: 'profile' });
    void profileData.open();
  };
  /** Your profile's Discard: the changes go, and Settings shows. Not while saving. */
  const discardProfile = () => {
    if (route.screen !== 'profile' || snapshot.profile.status === 'saving') return;
    profileData.close();
    navigate({ screen: 'settings' });
  };
  const saveProfile = async () => {
    if (route.screen !== 'profile') return false;
    return profileData.save();
  };
  /**
   * A Save the server took (#1306): Settings shows its answer at once, every read that shows the
   * member's name is read again when next shown, and the session is read again, so the name
   * everywhere is the server's. A session read that can't land leaves the answer shown.
   */
  const profileSaved = async (profile: Profile, owner: number) => {
    if (!current(owner)) return;
    const user = snapshot.auth.user;
    if (route.screen === 'profile') navigate({ screen: 'settings' });
    if (user && snapshot.auth.status === 'authenticated' && user.name !== profile.name)
      publish({ ...snapshot, auth: { ...snapshot.auth, user: { ...user, name: profile.name } } });
    // Members, Expenses, Balances, Activity and Home name the member as the server reads them.
    invalidateReads('groups', 'home', 'group', 'balances', 'ledger');
    try {
      const session = parseSession(await request('/api/auth/get-session', owner));
      if (!current(owner) || !session || session.user.id !== snapshot.auth.user?.id) return;
      if (snapshot.auth.status === 'authenticated')
        publish({ ...snapshot, auth: { ...snapshot.auth, user: session.user } });
      await saveVerifiedIdentity(session, owner);
    } catch {
      // The save stands; the next session check reads the name again.
    }
  };

  /**
   * Shows the Group as known so far; a Group read still in flight updates the page. The route
   * keeps where it returns: the Group view, Month and scroll it opened from.
   */
  const openMembers = (origin: { scrollY?: number; anchor?: ScrollAnchor } = {}) => {
    const groupId = shownGroup(snapshot)?.id;
    if (snapshot.auth.status !== 'authenticated' || route.screen !== 'group' || !groupId) return;
    navigate({
      screen: 'members',
      groupId,
      destination: route.destination,
      returnTo: expenseReturn(groupId, origin.scrollY, origin.anchor),
      reread: rereadOf(groupId),
    });
  };
  /** Android Back and the arrow return to the destination, Month and scroll it opened from. */
  const closeMembers = async () => {
    if (
      route.screen !== 'members' ||
      snapshot.leave.status === 'leaving' ||
      snapshot.memberRemoval.status === 'removing' ||
      snapshot.stepDown.status === 'stepping' ||
      snapshot.groupEdit.status === 'saving' ||
      snapshot.groupArchive.status === 'archiving'
    )
      return;
    if (lostGroups.has(route.groupId)) {
      if (!(await clearLostRecords(route.groupId, generation))) return;
      const invitation = openWaitingInvitation();
      return invitation ?? showHome();
    }
    const invitation = openWaitingInvitation();
    if (invitation) return invitation;
    const to = parent(route);
    if (to.screen !== 'group') return showHome();
    navigate(to);
    // Reads what the Group view missed while the page was open; recent reads are reused.
    await openGroup(to.groupId);
  };

  /** Changes whenever the Leave Group sheet opens or closes, so a late answer can't reopen it. */
  let leaveRequest = 0;
  /**
   * What this device keeps for a Group: its Expense draft, and a save or payment that may
   * already be recorded. A draft that can't be read may hold such a save, so it counts as one.
   */
  const keptForGroup = async (groupId: string) => {
    const lease = accountStorage(),
      drafts = dependencies.expenseDrafts,
      payments = dependencies.settlementAttempts;
    if (!lease) return { draft: false, unconfirmed: null };
    const [expense, payment] = await lease.write(() =>
      Promise.all([
        drafts ? drafts.load(lease.accountId, groupId) : null,
        payments ? payments.load(lease.accountId, groupId) : null,
      ]),
    );
    let pendingSave = false;
    if (expense !== null) {
      try {
        const record = parseStoredExpenseDraft(expense, lease.accountId, groupId);
        pendingSave = !!(record.attempt || record.mutation);
      } catch {
        pendingSave = true;
      }
    }
    return {
      draft: expense !== null,
      unconfirmed: payment !== null ? 'payment' : pendingSave ? 'expense' : null,
    } as const;
  };
  /** The sheet once this device is checked: anything that may already be recorded comes first. */
  const leaveChecked = async (groupId: string): Promise<Partial<LeaveGroupState>> => {
    try {
      const { draft, unconfirmed } = await keptForGroup(groupId);
      if (!unconfirmed) return { status: 'confirm', draft };
      return {
        status: 'blocked',
        draft,
        message:
          unconfirmed === 'payment'
            ? unconfirmedPaymentBeforeLeaving
            : unconfirmedSaveBeforeLeaving,
        check: unconfirmed === 'payment' ? 'balances' : 'expenses',
      };
    } catch (error) {
      if (error instanceof Superseded) throw error;
      return { status: 'blocked', message: keptWorkUnreadable, check: null };
    }
  };

  /**
   * Leave Group, from Members and Group details: opens its confirm sheet once this device has
   * been checked for the Group's draft and for anything that may already be recorded. Leaving
   * needs a connection, so offline it does nothing.
   */
  const reviewLeaveGroup = async () => {
    const group = shownGroup(snapshot);
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'members' ||
      !group ||
      snapshot.offline.active ||
      snapshot.leave.status !== 'closed'
    )
      return;
    const owner = generation,
      attempt = ++leaveRequest,
      groupId = group.id;
    publish({
      ...snapshot,
      leave: {
        ...closedLeave(),
        groupId,
        status: 'checking',
        ...(group.members.length === 1 ? { deleteIfLastMember: true } : {}),
      },
    });
    try {
      const checked = await leaveChecked(groupId);
      if (!current(owner) || attempt !== leaveRequest || snapshot.screen !== 'members') return;
      publish({ ...snapshot, leave: { ...snapshot.leave, ...checked } });
    } catch {
      // Superseded: a sign-out or account change has already replaced the screen.
    }
  };

  /** Cancel, Back and the scrim close the sheet; nothing was sent. Not while leaving. */
  const cancelLeaveGroup = () => {
    if (['closed', 'leaving'].includes(snapshot.leave.status)) return;
    leaveRequest += 1;
    publish({ ...snapshot, leave: closedLeave() });
  };

  /**
   * Leave Group on the sheet. Sent only online, after this device is checked again for a save or
   * payment in the Group that may already be recorded. Once left, the Group's content and draft
   * go from this device and Home shows, read again, with a snackbar. A refusal (an open balance,
   * the last admin, a concurrent change) stays on the sheet in the server's words.
   */
  const leaveGroup = async () => {
    const state = snapshot.leave,
      group = shownGroup(snapshot);
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'members' ||
      !group ||
      state.groupId !== group.id ||
      !['confirm', 'refused', 'error'].includes(state.status) ||
      snapshot.offline.active
    )
      return;
    const owner = generation,
      attempt = ++leaveRequest,
      groupId = group.id,
      name = group.name;
    const shown = () => current(owner) && attempt === leaveRequest && latest().screen === 'members';
    publish({
      ...snapshot,
      leave: { ...state, status: 'leaving', code: null, message: null, check: null },
    });
    let draft = false,
      archived = false,
      deleted = false,
      deletionPending = false;
    try {
      const checked = await leaveChecked(groupId);
      if (!shown()) return;
      if (checked.status !== 'confirm') {
        publish({ ...snapshot, leave: { ...snapshot.leave, ...checked } });
        return;
      }
      draft = !!checked.draft;
      const leftGroup = parseLeftGroup(
        await request(`/api/groups/${groupId}/leave`, owner, {
          method: 'POST',
          ...(state.deleteIfLastMember === true
            ? {
                body: { deleteIfLastMember: true },
              }
            : {}),
        }).finally(() => {
          // Whatever the answer, the membership, Balances and Home may have changed.
          if (current(owner))
            invalidateReads(`group:${groupId}`, `balances:${groupId}`, 'groups', 'home');
        }),
      );
      archived = leftGroup.archived;
      deleted = leftGroup.deleted === true;
      deletionPending = leftGroup.deletionPending === true;
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return;
      const code = error instanceof RequestError && error.status === 409 ? error.code : null;
      if (code && leaveRefusals[code] && error instanceof RequestError) {
        if (shown())
          publish({
            ...snapshot,
            leave: {
              ...snapshot.leave,
              status: 'refused',
              code: error.code,
              ...(error.code === 'GROUP_DELETION_CONFIRMATION_REQUIRED'
                ? { deleteIfLastMember: true }
                : {}),
              message: leaveRefusalWords(code, error.serverMessage),
              check: error.code === 'OPEN_BALANCE' ? 'balances' : null,
            },
          });
        return;
      }
      // Not a member, or no Group: the page says it isn't available, as on any denial.
      if (error instanceof RequestError && [403, 404].includes(error.status)) {
        try {
          // A 403 was already forgotten by the request itself.
          if (error.status === 404) await forgetGroup(groupId, 404, owner);
        } catch {
          return;
        }
        if (attempt === leaveRequest) publish({ ...snapshot, leave: closedLeave() });
        return;
      }
      if (shown())
        publish({
          ...snapshot,
          leave: {
            ...snapshot.leave,
            status: 'error',
            message:
              error instanceof RequestError
                ? error.message
                : 'Couldn’t confirm that you left this Group. Please try again.',
          },
        });
      return;
    }
    // Left. The Group's draft goes with it; a failure only leaves it unlisted on this device.
    const lease = accountStorage(),
      drafts = dependencies.expenseDrafts;
    if (draft && lease && drafts)
      await lease.write(() => drafts.remove(lease.accountId, groupId)).catch(() => undefined);
    if (!current(owner)) return;
    const showingLeave = attempt === leaveRequest && snapshot.screen === 'members';
    const kept = {
      keptDraft: snapshot.keptDraft?.groupId === groupId ? null : snapshot.keptDraft,
      pendingPayment: snapshot.pendingPayment?.groupId === groupId ? null : snapshot.pendingPayment,
    };
    if (showingLeave) {
      // Home opens before the Group is forgotten, so the page just left never shows the
      // "no longer have access" notice that a lost membership would.
      navigate(home, {
        ...kept,
        financial: emptyFinancial(),
        leave: closedLeave(),
        homeSnackbar: {
          message: deleted
            ? `You left ${name}. The Group and its history were permanently deleted.`
            : deletionPending
              ? `You left ${name}. Permanent deletion is still finishing.`
              : archived
                ? `You left ${name}. It’s archived because nobody else was in it.`
                : `You left ${name}.`,
        },
      });
    } else {
      publish({ ...snapshot, ...kept });
    }
    try {
      await forgetGroup(groupId, 403, owner);
    } catch {
      return;
    }
    // Something else opened while the request ran; it stays, and its Groups list is already updated.
    if (!showingLeave || !current(owner)) return;
    // Forgetting the Group made Home read its list and figures again: wait for both.
    await homeQueries.settle(owner);
  };

  /**
   * Go to Balances (or Expenses) on the Leave Group sheet: closes it and this page, and opens the
   * Group where what blocks leaving shows, such as an open balance or an unconfirmed save.
   */
  const showLeaveCheck = async () => {
    const { groupId, check, status } = snapshot.leave;
    if (
      snapshot.screen !== 'members' ||
      !groupId ||
      !check ||
      status === 'leaving' ||
      snapshot.detail.id !== groupId
    )
      return;
    leaveRequest += 1;
    await closeMembersOnto(groupId, check, { leave: closedLeave() });
  };

  /**
   * Archive Group (#1311): its commands live in `group-archive.ts`. Once archived, the Group goes
   * from this phone by the path a Group another member archived takes, so its saved copies, Home
   * cards and widget parts go as they do on any phone that reads it archived.
   */
  const groupArchive = groupArchiveFlow({
    latest,
    publish: (value) => publish({ ...snapshot, groupArchive: value }),
    generation: () => generation,
    current,
    shownGroup: () => (route.screen === 'members' ? shownGroup(snapshot) : null),
    onPage: (groupId) => route.screen === 'members' && route.groupId === groupId,
    online: () => !snapshot.offline.active,
    kept: keptForGroup,
    send: (groupId, owner) =>
      request(`/api/groups/${groupId}`, owner, { method: 'DELETE' }).finally(() => {
        // Whatever the answer, the Group, the Groups list and Home may have changed.
        if (current(owner))
          invalidateReads(`group:${groupId}`, `balances:${groupId}`, 'groups', 'home');
      }),
    reread: async (groupId, owner, wanted) => {
      const read = await readMembersGroup(groupId, owner, { fresh: true, wanted });
      // Offline, the read answers from this phone's saved copy: not the server's word (#1262).
      return queryClient.getQueryData<Envelope>(groupKey(account(), groupId))?.source === 'network'
        ? read
        : null;
    },
    archived: async (groupId, name, owner, draft, showing) => {
      // Its draft goes with it, as on leaving; a failure only leaves it unlisted on this device.
      const lease = accountStorage(),
        drafts = dependencies.expenseDrafts;
      if (draft && lease && drafts)
        await lease.write(() => drafts.remove(lease.accountId, groupId)).catch(() => undefined);
      if (!current(owner)) return;
      const kept = {
        keptDraft: snapshot.keptDraft?.groupId === groupId ? null : snapshot.keptDraft,
        pendingPayment:
          snapshot.pendingPayment?.groupId === groupId ? null : snapshot.pendingPayment,
      };
      if (showing)
        // Home opens before the Group is forgotten, so the page just left never shows it lost.
        navigate(home, {
          ...kept,
          financial: emptyFinancial(),
          groupArchive: closedGroupArchive(),
          homeSnackbar: { message: groupArchivedNote(name) },
        });
      else publish({ ...snapshot, ...kept });
      try {
        await forgetGroup(groupId, 403, owner, true, true);
      } catch {
        return;
      }
      if (!showing || !current(owner)) return;
      // Forgetting the Group made Home read its list and figures again: wait for both.
      await homeQueries.settle(owner);
    },
    showCheck: (groupId, check) =>
      closeMembersOnto(groupId, check, { groupArchive: closedGroupArchive() }),
    product: PRODUCT_NAME,
  });

  /** The member an admin is about to act on, as the page shows them: null when no admin may. */
  const actingOn = (userId: string) => {
    const group = shownGroup(snapshot),
      self = snapshot.auth.user?.id,
      target = group?.members.find((member) => member.user.id === userId);
    if (
      snapshot.auth.status !== 'authenticated' ||
      route.screen !== 'members' ||
      !group ||
      !target ||
      !self ||
      userId === self ||
      !isGroupAdmin(group, self)
    )
      return null;
    return { group, target };
  };
  /**
   * Sends an admin's write to a member (#1252, #1253) or to the Group's settings (#1305), then
   * reads the Group again whatever the answer, so the page shows the server's members and details.
   * Null once the page was left or the session ended meanwhile, or when the Group itself refused
   * or was gone: the page then says so, and `denied` resets the write's own state.
   */
  const sendMemberWrite = async (
    write: {
      groupId: string;
      /** The member written to; none for the Group's own settings (#1305). */
      userId?: string;
      /** Another admin write under the Group, such as removing an Extra currency (#1309). */
      path?: string;
      options: RequestOptions;
      outdated: string[];
    },
    owner: number,
    onPage: () => boolean,
    denied: () => void,
  ) => {
    /** The write's refusal or failure; null once the server answered that it was made. */
    let failure: unknown = null,
      answer: unknown = null;
    try {
      answer = await request(
        write.path ??
          (write.userId
            ? `/api/groups/${write.groupId}/members/${write.userId}`
            : `/api/groups/${write.groupId}`),
        owner,
        write.options,
      ).finally(() => {
        // Whatever the answer, these may have changed.
        if (current(owner)) invalidateReads(...write.outdated);
      });
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return null;
      failure = error;
    }
    /** The Group read again from the server after the write, whatever its answer. */
    let reread: MobileGroup | null = null;
    try {
      const read = await readMembersGroup(write.groupId, owner, { fresh: true, wanted: onPage });
      // Offline, the read answers from this phone's saved copy: that isn't the server's word on
      // the write (#1262), so it counts as not read.
      const fromServer =
        queryClient.getQueryData<Envelope>(groupKey(account(), write.groupId))?.source ===
        'network';
      reread = fromServer ? read : null;
    } catch (error) {
      if (!onPage() || error instanceof Superseded) return null;
      if (error instanceof RequestError && [403, 404].includes(error.status)) {
        // The Group itself refuses or is gone: the page says so, as on any denial.
        dropDeniedGroup(write.groupId, error);
        unshowGroup();
        denied();
        return null;
      }
      // Not read: the page keeps showing what it had.
    }
    if (!onPage()) return null;
    return {
      failure,
      answer,
      reread,
      /** The server gave no answer: a reply lost on the way back, which the read can confirm. */
      replyLost: failure instanceof RequestError && failure.networkFailure,
      /**
       * The Group's name, when the write wasn't made and the read shows the admin a member now:
       * that explains it, whatever the refusal's code (a 403, or a 409 when the role was lost
       * between the server's checks), or a lost reply (#1253 review).
       */
      lostAdminIn:
        failure !== null && reread && !isGroupAdmin(reread, snapshot.auth.user?.id)
          ? reread.name
          : null,
    };
  };

  let roleRequest = 0;
  /**
   * The session whose role change is sent and not yet answered. A second change waits for it,
   * even on a later visit to Members, whose own state no longer shows the first (#1252 review).
   */
  let roleSending: number | null = null;
  /**
   * Make admin or Make member in a member's options (#1252): an admin changes another member's
   * role, sent at once and only online. Whatever the answer, the Group is read again so the roles
   * shown are the server's, never a guess; a change whose reply was lost counts as made once that
   * read shows it. A refusal stays above the Group's details in the server's words where it has
   * them. Nothing is queued, kept or sent again.
   */
  const changeMemberRole = async (userId: string, role: MemberRole) => {
    const acting = actingOn(userId);
    if (
      !acting ||
      (role !== 'admin' && role !== 'member') ||
      acting.target.role === role ||
      snapshot.memberRole.status === 'changing' ||
      roleSending === generation ||
      snapshot.offline.active
    )
      return;
    const owner = generation,
      attempt = ++roleRequest,
      groupId = acting.group.id,
      name = acting.target.user.name;
    // Any visit to this Group's Members: one answered on a later visit shows there, a refusal
    // included (#1262), since that visit shows the change still being made.
    const onPage = () =>
      current(owner) &&
      attempt === roleRequest &&
      route.screen === 'members' &&
      route.groupId === groupId;
    publish({
      ...snapshot,
      memberRole: { groupId, userId, name, role, status: 'changing', message: null, done: null },
    });
    const sent = await sendRoleWrite({ groupId, userId, role }, owner, onPage, () =>
      publish({ ...snapshot, memberRole: idleMemberRole() }),
    );
    if (!sent) {
      // Answered on another page, or a later visit: the change is no longer under way.
      if (current(owner) && attempt === roleRequest && latest().memberRole.status === 'changing')
        publish({ ...snapshot, memberRole: idleMemberRole() });
      return;
    }
    const { failure, reread, replyLost, lostAdminIn, shown } = sent;
    const changed = shown?.members.find((member) => member.user.id === userId);
    const settled = { groupId, userId, name, role, status: 'idle' as const, message: null };
    if (reread && !changed) {
      publish({ ...snapshot, memberRole: { ...settled, done: noLongerInGroup(name) } });
      return;
    }
    // Made by this tap: the server said so, or its reply was lost and the Group shows it. A
    // Snackbar says so only where the Group shown agrees; otherwise the list speaks for itself.
    // A refusal the server answered is never taken for a change made, whatever the read shows.
    if (failure === null || (replyLost && changed?.role === role)) {
      publish({
        ...snapshot,
        memberRole: {
          ...settled,
          done: changed?.role === role ? `${name} is now ${roleComplement[role]}` : null,
        },
      });
      return;
    }
    const message = writeRefusalWords(
      failure,
      lostAdminIn,
      `Couldn’t make ${name} ${roleComplement[role]}. Try again.`,
    );
    publish({ ...snapshot, memberRole: { ...settled, status: 'failed', message, done: null } });
  };
  /**
   * Sends a role change: an admin's for another member (#1252), or their own step down (#1254).
   * One per session at a time, whatever page shows meanwhile (#1252 review). `shown` is the
   * Group the page shows after it: the read after it, or the change's own answer when that read
   * couldn't land.
   */
  const sendRoleWrite = async (
    change: { groupId: string; userId: string; role: MemberRole },
    owner: number,
    onPage: () => boolean,
    denied: () => void,
  ) => {
    roleSending = owner;
    const sent = await sendMemberWrite(
      {
        groupId: change.groupId,
        userId: change.userId,
        options: { method: 'PATCH', body: { role: change.role } },
        outdated: [`group:${change.groupId}`],
      },
      owner,
      onPage,
      denied,
    ).finally(() => {
      if (roleSending === owner) roleSending = null;
    });
    if (!sent) return null;
    /** The Group as the change's answer gave it. */
    let changeAnswer: MobileGroup | null = null;
    if (sent.failure === null)
      try {
        changeAnswer = parseGroup(sent.answer);
      } catch {
        // The change was made; the read that followed shows it, or the next one will.
      }
    if (!sent.reread && changeAnswer && onPage()) {
      // The server confirmed it: its answer stands as the Group's read, so Members shows it even
      // though the read after it couldn't land (#1262), as the next open will.
      const verified = groupQueries.groupAnswered(change.groupId, sent.answer);
      publish({
        ...snapshot,
        detail: { ...snapshot.detail, data: changeAnswer, refreshedAt: verified.refreshedAt },
      });
    }
    return { ...sent, shown: sent.reread ?? changeAnswer };
  };
  /**
   * The member whose options were open is no longer listed, as a read found (MembersRolesNotes):
   * their options closed, and a Snackbar says so. Not while a change is being made.
   */
  const noteMemberGone = (userId: string, name: string) => {
    const groupId = snapshot.detail.id;
    if (route.screen !== 'members' || !groupId || snapshot.memberRole.status === 'changing') return;
    publish({
      ...snapshot,
      memberRole: confirmedOnMembers(groupId, userId, name, noLongerInGroup(name)),
    });
  };

  let removalRequest = 0;
  /**
   * Remove from Group in a member's options (#1253): the sheet asks first, naming the member and
   * the Group. Never for yourself (that is Leave Group), and only for an admin.
   */
  const reviewRemoveMember = (userId: string) => {
    const acting = actingOn(userId);
    // One write at a time, a role change from an earlier visit included (#1253 review).
    if (
      !acting ||
      snapshot.memberRemoval.status !== 'closed' ||
      snapshot.memberRole.status === 'changing' ||
      roleSending === generation
    )
      return;
    publish({
      ...snapshot,
      memberRemoval: {
        groupId: acting.group.id,
        userId,
        name: acting.target.user.name,
        status: 'confirm',
        code: null,
        message: null,
        check: null,
      },
    });
  };
  /** Cancel, Close, Back and the scrim close the Remove sheet; nothing was sent. Not while removing. */
  const cancelRemoveMember = () => {
    if (['closed', 'removing'].includes(snapshot.memberRemoval.status)) return;
    removalRequest += 1;
    publish({ ...snapshot, memberRemoval: closedRemoval() });
  };
  /**
   * Remove from Group on the sheet: sent only online, and again only when the admin asks, after the
   * Group changed meanwhile or a failure. Whatever the answer, the Group is read again: a member
   * no longer listed was removed (a lost reply included). A refusal stays on the sheet in the
   * server's words, with Balances for an open balance; a broken recurring Expense says it is
   * fixed on the web, which Android can't do.
   */
  const removeMember = async () => {
    const state = snapshot.memberRemoval,
      acting = state.userId ? actingOn(state.userId) : null;
    if (
      !acting ||
      acting.group.id !== state.groupId ||
      !state.userId ||
      !state.name ||
      !removalSendable(state) ||
      snapshot.offline.active
    )
      return;
    const owner = generation,
      attempt = ++removalRequest,
      view = route,
      groupId = acting.group.id,
      groupName = acting.group.name,
      { userId, name } = state;
    const onPage = () => current(owner) && view === route && attempt === removalRequest;
    publish({
      ...snapshot,
      memberRemoval: { ...state, status: 'removing', code: null, message: null, check: null },
    });
    const sent = await sendMemberWrite(
      {
        groupId,
        userId,
        options: { method: 'DELETE' },
        // The members, Balances and the Groups list's member count.
        outdated: [`group:${groupId}`, `balances:${groupId}`, 'groups'],
      },
      owner,
      onPage,
      () => publish({ ...snapshot, memberRemoval: closedRemoval() }),
    );
    if (!sent) return;
    const { failure, reread } = sent;
    const stillListed = reread?.members.some((member) => member.user.id === userId);
    if (failure === null || (reread && !stillListed)) {
      // Removed by this request, its reply lost or not; or by someone else meanwhile. A Snackbar
      // says so unless the Group read after it still lists them: then the list speaks for itself.
      // Only the server's answer can say this request removed them: after a lost reply, they may
      // have left, or another admin removed them (#1253 review).
      const done =
        failure !== null
          ? noLongerInGroup(name)
          : stillListed
            ? null
            : `${name} was removed from ${groupName}`;
      publish({
        ...snapshot,
        memberRemoval: closedRemoval(),
        ...(done ? { memberRole: confirmedOnMembers(groupId, userId, name, done) } : {}),
      });
      return;
    }
    publish({
      ...snapshot,
      memberRemoval: { ...state, ...removalRefusal(failure, name, sent.lostAdminIn) },
    });
  };
  /** Closes Members onto one of its Group's destinations, where what blocks a change shows. */
  const closeMembersOnto = async (
    groupId: string,
    destination: GroupDestination,
    reset: Partial<Omit<MobileSnapshot, RouteFields>>,
  ) => {
    navigate(groupAt(groupId, destination), reset);
    await openGroup(groupId, true, destination);
  };
  /**
   * Go to Balances on the Remove sheet: closes it and this page, and opens the Group's Balances,
   * where the member's open balance shows.
   */
  const showRemovalBalances = async () => {
    const { groupId, check, status } = snapshot.memberRemoval;
    if (
      snapshot.screen !== 'members' ||
      !groupId ||
      check !== 'balances' ||
      status === 'removing' ||
      snapshot.detail.id !== groupId
    )
      return;
    removalRequest += 1;
    await closeMembersOnto(groupId, 'balances', { memberRemoval: closedRemoval() });
  };

  let stepDownRequest = 0;
  /**
   * A step-down sent whose reply was lost, not yet confirmed: a later read showing the admin a
   * member counts it as made, whether a retry's or a refresh's (#1262).
   */
  let stepDownUnconfirmed: { groupId: string; owner: number } | null = null;
  const stepDownLostFor = (groupId: string) =>
    stepDownUnconfirmed?.groupId === groupId && stepDownUnconfirmed.owner === generation;
  /**
   * Step down to member on your own row (#1254): offered to an admin while another admin exists,
   * and it asks first, naming who stays an admin.
   */
  const reviewStepDown = () => {
    const group = shownGroup(snapshot),
      self = snapshot.auth.user?.id;
    if (
      snapshot.auth.status !== 'authenticated' ||
      route.screen !== 'members' ||
      !group ||
      !canStepDown(group, self) ||
      snapshot.stepDown.status !== 'closed' ||
      snapshot.memberRole.status === 'changing'
    )
      return;
    publish({
      ...snapshot,
      stepDown: { groupId: group.id, status: 'confirm', message: null },
    });
  };
  /** Cancel, Close, Back and the scrim close the Step down sheet; nothing was sent. Not while sent. */
  const cancelStepDown = () => {
    if (['closed', 'stepping'].includes(snapshot.stepDown.status)) return;
    stepDownRequest += 1;
    publish({ ...snapshot, stepDown: closedStepDown() });
  };
  /**
   * Step down on its sheet: the admin's own role change to member, sent only online and again only
   * when asked, after a failure. Whatever the answer, the Group is read again, so the page becomes
   * the member's view from the server's roles; a reply lost after it was made counts once that read
   * shows it. A refusal, such as the last admin after the other admin left, stays in the server's
   * words.
   */
  const stepDown = async () => {
    const state = snapshot.stepDown,
      group = shownGroup(snapshot),
      self = snapshot.auth.user?.id;
    if (
      snapshot.auth.status !== 'authenticated' ||
      route.screen !== 'members' ||
      !group ||
      !self ||
      group.id !== state.groupId ||
      (state.status !== 'confirm' && state.status !== 'error') ||
      !canStepDown(group, self) ||
      roleSending === generation ||
      snapshot.offline.active
    )
      return;
    const owner = generation,
      attempt = ++stepDownRequest,
      view = route,
      groupId = group.id,
      groupName = group.name,
      name = group.members.find((member) => member.user.id === self)?.user.name ?? '';
    const onPage = () => current(owner) && view === route && attempt === stepDownRequest;
    publish({ ...snapshot, stepDown: { ...state, status: 'stepping', message: null } });
    const sent = await sendRoleWrite({ groupId, userId: self, role: 'member' }, owner, onPage, () =>
      publish({ ...snapshot, stepDown: closedStepDown() }),
    );
    if (!sent) return;
    const { failure, replyLost, lostAdminIn, shown } = sent;
    const nowMember = shown?.members.find((each) => each.user.id === self)?.role === 'member';
    if (failure === null || ((replyLost || stepDownLostFor(groupId)) && nowMember)) {
      stepDownUnconfirmed = null;
      // Made: the page is the member's view now. A Snackbar says so where the Group shown agrees.
      publish({
        ...snapshot,
        stepDown: closedStepDown(),
        ...(nowMember
          ? {
              memberRole: confirmedOnMembers(
                groupId,
                self,
                name,
                `You’re now a member of ${groupName}`,
              ),
            }
          : {}),
      });
      return;
    }
    if (replyLost) stepDownUnconfirmed = { groupId, owner };
    // A refusal explained, by the server's words or a lost admin role, only closes; anything
    // else can be tried again.
    const explained =
      !!lostAdminIn ||
      (failure instanceof RequestError &&
        failure.status === 409 &&
        !!failure.serverMessage?.trim());
    publish({
      ...snapshot,
      stepDown: {
        ...state,
        status: explained ? 'refused' : 'error',
        message: writeRefusalWords(failure, lostAdminIn, 'Couldn’t step down. Try again.'),
      },
    });
  };
  /** The role change's Snackbar went, after its time or dismissed. */
  const dismissMemberRoleDone = () => {
    if (snapshot.memberRole.done !== null)
      publish({ ...snapshot, memberRole: { ...snapshot.memberRole, done: null } });
  };

  /** Changes whenever Edit Group details opens or closes, so a late answer can't reopen it. */
  let groupEditRequest = 0;
  /**
   * Edit on Group details (#1305): an admin opens the edit screen on the Group's details as the
   * page shows them. Only online, since only a save online can follow.
   */
  const openGroupEdit = () => {
    const group = shownGroup(snapshot);
    if (
      snapshot.auth.status !== 'authenticated' ||
      route.screen !== 'members' ||
      !group ||
      !isGroupAdmin(group, snapshot.auth.user?.id) ||
      snapshot.offline.active ||
      snapshot.groupEdit.status !== 'closed'
    )
      return;
    groupEditRequest += 1;
    const fields = groupEditFields(group);
    publish({
      ...snapshot,
      groupEdit: {
        ...closedGroupEdit(),
        groupId: group.id,
        status: 'editing',
        saved: fields,
        draft: { ...fields },
      },
    });
  };
  /** A field changed on the edit screen; nothing is sent until Save. */
  const changeGroupEdit = (change: Partial<GroupEditFields>) => {
    const state = snapshot.groupEdit;
    if (!state.draft || (state.status !== 'editing' && state.status !== 'error')) return;
    publish({
      ...snapshot,
      groupEdit: {
        ...state,
        status: 'editing',
        draft: { ...state.draft, ...change },
        message: null,
        serverErrors: {},
      },
    });
  };
  /**
   * Back, the arrow and Close on the edit screen: with unsaved edits it asks first; on that
   * question it keeps editing. Not while saving.
   */
  const closeGroupEdit = () => {
    const state = snapshot.groupEdit;
    if (state.status === 'closed' || state.status === 'saving') return;
    if (state.status === 'discard') return keepEditingGroup();
    if ((state.status === 'editing' || state.status === 'error') && groupEditChanged(state)) {
      publish({ ...snapshot, groupEdit: { ...state, status: 'discard' } });
      return;
    }
    groupEditRequest += 1;
    publish({ ...snapshot, groupEdit: closedGroupEdit() });
  };
  /** Keep editing on the discard question. */
  const keepEditingGroup = () => {
    const state = snapshot.groupEdit;
    if (state.status === 'discard')
      publish({ ...snapshot, groupEdit: { ...state, status: 'editing', message: null } });
  };
  /** Discard on the discard question: the edits go and nothing is sent. */
  const discardGroupEdit = () => {
    if (snapshot.groupEdit.status !== 'discard') return;
    groupEditRequest += 1;
    publish({ ...snapshot, groupEdit: closedGroupEdit() });
  };
  /** Members' Snackbar after a save went, after its time or dismissed. */
  const dismissGroupEditDone = () => {
    if (snapshot.groupEdit.done !== null)
      publish({ ...snapshot, groupEdit: { ...snapshot.groupEdit, done: null } });
  };
  /**
   * The Group settings write (#1305): sends only the changed fields, once, online and only when
   * the admin asks. Whatever the answer, the Group is read again, so Members shows the server's
   * details, never a guess; a save whose reply was lost counts once that read shows it. A failure
   * keeps the edits and says so; nothing is queued or sent again on its own. Losing the admin role
   * meanwhile is said, and leaves nothing to send. The Main currency ticket (#1309) reuses it.
   */
  const saveGroupEdit = async () => {
    const state = snapshot.groupEdit,
      group = shownGroup(snapshot);
    if (
      snapshot.auth.status !== 'authenticated' ||
      route.screen !== 'members' ||
      !group ||
      group.id !== state.groupId ||
      !state.saved ||
      !state.draft ||
      (state.status !== 'editing' && state.status !== 'error') ||
      snapshot.offline.active ||
      !isGroupAdmin(group, snapshot.auth.user?.id)
    )
      return;
    const changes = groupEditChanges(state.saved, state.draft);
    if (!Object.keys(changes).length || Object.keys(groupEditErrors(state.draft)).length) return;
    const owner = generation,
      attempt = ++groupEditRequest,
      view = route,
      groupId = group.id,
      draft = state.draft;
    const onPage = () => current(owner) && view === route && attempt === groupEditRequest;
    publish({
      ...snapshot,
      groupEdit: { ...state, status: 'saving', message: null, serverErrors: {} },
    });
    const sent = await sendMemberWrite(
      {
        groupId,
        options: { method: 'PATCH', body: changes },
        // The Group, its Activity, and its name and Theme in the Groups list and on Home.
        outdated: [`group:${groupId}`, `ledger:${groupId}`, 'groups', 'home'],
      },
      owner,
      onPage,
      () => publish({ ...snapshot, groupEdit: closedGroupEdit() }),
    );
    if (!sent) {
      if (current(owner) && attempt === groupEditRequest && latest().groupEdit.status === 'saving')
        publish({ ...snapshot, groupEdit: closedGroupEdit() });
      return;
    }
    const { failure, reread, replyLost, lostAdminIn } = sent;
    if (failure === null && !reread) {
      // The server's answer stands as the Group's read when the read after it couldn't land.
      try {
        const answered = parseGroup(sent.answer);
        const verified = groupQueries.groupAnswered(groupId, sent.answer);
        publish({
          ...snapshot,
          detail: { ...snapshot.detail, data: answered, refreshedAt: verified.refreshedAt },
        });
      } catch {
        // Saved; the next read shows it.
      }
    }
    if (failure === null || (replyLost && reread && groupEditShown(reread, changes))) {
      publish({ ...snapshot, groupEdit: closedGroupEdit(groupDetailsSaved, groupId) });
      return;
    }
    const latestState = latest().groupEdit;
    if (lostAdminIn) {
      publish({
        ...snapshot,
        groupEdit: {
          ...latestState,
          status: 'refused',
          message: groupEditRefusedWords(lostAdminIn),
        },
      });
      return;
    }
    const fields =
      failure instanceof RequestError && failure.status === 422
        ? groupEditServerErrors(
            (failure.details as { details?: unknown } | undefined)?.details,
            draft,
          )
        : {};
    publish({
      ...snapshot,
      groupEdit: {
        ...latestState,
        status: 'error',
        serverErrors: fields,
        message: Object.keys(fields).length
          ? 'Your changes weren’t saved. Check the fields marked.'
          : replyLost
            ? reread
              ? 'The connection dropped, so your changes weren’t saved. Nothing was sent again.'
              : `The connection dropped before ${PRODUCT_NAME} answered, so your changes may not be saved. Nothing was sent again.`
            : `Your changes weren’t saved. ${expenseFailureMessage(failure, 'Please try again.')}`,
      },
    });
  };

  /** Needs the Group to be known, not read just now; inviting needs a connection. */
  const loadInviteLink = async (): Promise<string | null> => {
    if (
      snapshot.auth.status !== 'authenticated' ||
      !shownGroup(snapshot) ||
      !snapshot.detail.id ||
      snapshot.offline.active ||
      snapshot.share.status === 'loading'
    )
      return null;
    const owner = generation;
    const view = route;
    const id = snapshot.detail.id;
    publish({ ...snapshot, share: { status: 'loading', url: null, message: null } });
    const loading = snapshot.share;
    try {
      let link = parseInviteLink(await request(`/api/groups/${id}/invite-link`, owner));
      assertCurrent(owner);
      if (view !== route || snapshot.share !== loading) return null;
      if (!link.inviteUrl || !link.expiresAt || link.expiresAt.getTime() <= now()) {
        try {
          link = parseInviteLink(
            await request(`/api/groups/${id}/invite-link`, owner, {
              method: 'POST',
              body: { expiresInDays: 7 },
            }),
          );
        } catch (error) {
          if (
            error instanceof Superseded ||
            (error instanceof RequestError && error.status >= 400 && error.status < 500)
          )
            throw error;
          // Generation rotates the code: after uncertainty, read it instead of posting again.
          link = parseInviteLink(await request(`/api/groups/${id}/invite-link`, owner));
        }
        assertCurrent(owner);
        if (view !== route || snapshot.share !== loading) return null;
      }
      if (!link.inviteUrl || !link.expiresAt || link.expiresAt.getTime() <= now())
        throw new RequestError('There is no active invitation link.');
      if (parseInvitationLink(link.inviteUrl, inviteOrigin) !== link.inviteCode)
        throw new RequestError('The server returned an invitation for a different environment.');
      publish({ ...snapshot, share: { status: 'ready', url: link.inviteUrl, message: null } });
      return link.inviteUrl;
    } catch (error) {
      if (
        !current(owner) ||
        view !== route ||
        snapshot.share !== loading ||
        error instanceof Superseded
      )
        return null;
      publish({
        ...snapshot,
        share: {
          status: 'error',
          url: null,
          message:
            error instanceof RequestError
              ? error.message
              : 'Could not read the invitation link. Please try again.',
        },
      });
      return null;
    }
  };

  /** Changes whenever the Invite sheet opens or closes, so a late answer can't reopen it (#1307). */
  let inviteRequest = 0;
  /** A link the server gave for this app's environment; any other counts as not known. */
  const checkedInviteLink = (link: InviteLink | null) =>
    link && parseInvitationLink(link.url, inviteOrigin) !== link.code ? undefined : link;
  /** GET the Group's current link, as a live one or none; undefined for another environment's. */
  const readCurrentInviteLink = async (groupId: string, owner: number) =>
    checkedInviteLink(
      liveInviteLink(
        parseCurrentInviteLink(await request(`/api/groups/${groupId}/invite-link`, owner)),
        now(),
      ),
    );
  /** The sheet's state, while this opening still shows it in `status`. */
  const inviteStill = (
    owner: number,
    attempt: number,
    groupId: string,
    status: InviteState['status'],
  ) =>
    current(owner) &&
    attempt === inviteRequest &&
    snapshot.invite.groupId === groupId &&
    snapshot.invite.status === status;
  /** A write whose page went meanwhile, while the sheet still says it is sent, closes it. */
  const settleInvite = (owner: number, attempt: number, status: InviteState['status']) => {
    if (current(owner) && attempt === inviteRequest && snapshot.invite.status === status)
      publish({ ...snapshot, invite: closedInvite() });
  };
  /** The Group itself refused (403, 404) or was archived: the page says so; the sheet goes. */
  const inviteGroupRefused = (error: unknown) =>
    error instanceof RequestError &&
    (error.status === 403 || error.status === 404 || error.code === 'GROUP_ARCHIVED');

  /**
   * Invite, on a Group's top bar or on Members (#1307), opens the Invite sheet. Online, the
   * current link is read for its expiry: a read, never a write. Offline the sheet says its three
   * choices need a connection, and shows no date it doesn't know.
   */
  const openInvite = () => {
    const group = shownGroup(snapshot),
      screen = route.screen === 'group' || route.screen === 'members' ? route.screen : null;
    if (
      snapshot.auth.status !== 'authenticated' ||
      !screen ||
      !group ||
      snapshot.detail.id !== group.id ||
      snapshot.invite.status !== 'closed'
    )
      return;
    const owner = generation,
      attempt = ++inviteRequest,
      groupId = group.id;
    publish({ ...snapshot, invite: { ...closedInvite(), groupId, screen, status: 'open' } });
    if (snapshot.offline.active) return;
    void (async () => {
      try {
        const link = await readCurrentInviteLink(groupId, owner);
        if (!current(owner) || attempt !== inviteRequest || snapshot.invite.status === 'closed')
          return;
        if (link === undefined) return;
        publish({ ...snapshot, invite: { ...snapshot.invite, link, linkKnown: true } });
      } catch {
        // Not read: the sheet shows no date.
      }
    })();
  };
  /**
   * Back, Close and Cancel: the top-most sheet closes first, so the address sheet and the new-link
   * question go back to the three choices, and those close. Nothing closes while a write is sent.
   */
  const closeInvite = () => {
    const state = snapshot.invite;
    if (state.status === 'email' || state.status === 'confirm') {
      publish({
        ...snapshot,
        invite: { ...state, status: 'open', email: '', emailError: null, message: null },
      });
      return;
    }
    if (state.status !== 'open') return;
    inviteRequest += 1;
    publish({ ...snapshot, invite: closedInvite() });
  };
  /** Invite by email: the address sheet, online only. */
  const startInviteByEmail = () => {
    const state = snapshot.invite;
    if (state.status !== 'open' || snapshot.offline.active) return;
    publish({ ...snapshot, invite: { ...state, status: 'email', email: '', emailError: null } });
  };
  /** The address changed; nothing is sent until Send invitation. */
  const changeInviteEmail = (email: string) => {
    const state = snapshot.invite;
    if (state.status !== 'email') return;
    publish({ ...snapshot, invite: { ...state, email, emailError: null, message: null } });
  };
  /** Make a new link: asks first, online only, since the current link stops working. */
  const reviewNewInviteLink = () => {
    const state = snapshot.invite;
    if (state.status !== 'open' || snapshot.offline.active) return;
    publish({ ...snapshot, invite: { ...state, status: 'confirm', message: null } });
  };
  /** The Invite sheet's Snackbar went, after its time, dismissed or its Share taken. */
  const dismissInviteDone = () => {
    if (snapshot.invite.done !== null)
      publish({
        ...snapshot,
        invite:
          snapshot.invite.status === 'closed' ? closedInvite() : { ...snapshot.invite, done: null },
      });
  };

  /**
   * Send invitation (#1307): one address, checked with the server's own rule, sent once, online and
   * only on the member's tap. Any member may invite. The server keeps a pending invitation and
   * sends no email; the sheet closes with a Snackbar naming the address. Already invited, or an
   * address the server refuses, is said at the field in the server's words. A dropped request is
   * said on the sheet and never sent again on its own. Each address is sent with an
   * `Idempotency-Key` kept for the opening (#1323): Android's HTTP layer resends a write whose
   * reply was lost, and Send again for the same address reuses the key, so either is answered
   * with the invitation the first request made, not refused as already invited.
   */
  const sendInvitation = async () => {
    const state = snapshot.invite,
      group = shownGroup(snapshot);
    if (
      snapshot.auth.status !== 'authenticated' ||
      state.status !== 'email' ||
      !group ||
      group.id !== state.groupId ||
      route.screen !== state.screen ||
      snapshot.offline.active
    )
      return;
    const email = inviteEmail(state.email);
    if (!email) return;
    const invalid = inviteEmailError(email);
    if (invalid) {
      publish({ ...snapshot, invite: { ...state, emailError: invalid, message: null } });
      return;
    }
    const owner = generation,
      attempt = inviteRequest,
      groupId = group.id,
      screen = state.screen;
    // The server keeps addresses lowercased, so a change of case is the same address.
    const same = state.attempt?.email.toLowerCase() === email.toLowerCase();
    const key = same ? state.attempt!.key : dependencies.newSubmissionKey?.();
    publish({
      ...snapshot,
      invite: {
        ...state,
        email,
        status: 'sending',
        emailError: null,
        message: null,
        attempt: key ? { email, key } : null,
      },
    });
    try {
      const answer = await request(`/api/groups/${groupId}/invite`, owner, {
        method: 'POST',
        body: { email },
        ...(key ? { idempotencyKey: key } : {}),
      });
      if (!inviteStill(owner, attempt, groupId, 'sending'))
        return settleInvite(owner, attempt, 'sending');
      let sentTo = email;
      try {
        sentTo = parseSentInvitation(answer).email;
      } catch {
        // Sent: the address typed names it.
      }
      publish({
        ...snapshot,
        invite: closedInvite({ kind: 'sent', message: inviteWords.sent(sentTo) }, groupId, screen),
      });
    } catch (error) {
      if (error instanceof Superseded || !inviteStill(owner, attempt, groupId, 'sending'))
        return settleInvite(owner, attempt, 'sending');
      if (inviteGroupRefused(error)) {
        publish({ ...snapshot, invite: closedInvite() });
        return;
      }
      const at = snapshot.invite;
      const field =
        error instanceof RequestError && error.code === 'ALREADY_INVITED'
          ? (error.serverMessage ?? refusalVocabulary.ALREADY_INVITED.words)
          : error instanceof RequestError && error.status === 422
            ? inviteWords.invalidEmail
            : null;
      publish({
        ...snapshot,
        invite: {
          ...at,
          status: 'email',
          emailError: field,
          message: field
            ? null
            : error instanceof RequestError && error.networkFailure
              ? inviteWords.sendLost(PRODUCT_NAME)
              : inviteWords.sendFailed(expenseFailureMessage(error, 'Please try again.')),
        },
      });
    }
  };

  /**
   * Make a new link, once confirmed (#1307): any member may, as on the web. The server replaces
   * the link, and the old one stops working at once; a Snackbar offers to share the new one. Sent
   * once, online and only on the member's tap. A lost reply is settled by reading the link again,
   * never by posting again: a different link than before means it was made.
   */
  const makeNewInviteLink = async () => {
    const state = snapshot.invite,
      group = shownGroup(snapshot);
    if (
      snapshot.auth.status !== 'authenticated' ||
      state.status !== 'confirm' ||
      !group ||
      group.id !== state.groupId ||
      route.screen !== state.screen ||
      snapshot.offline.active
    )
      return;
    const owner = generation,
      attempt = inviteRequest,
      groupId = group.id,
      screen = state.screen;
    /** The link before, when the server said it in this opening: its code, or null for none. */
    const before = state.linkKnown ? (state.link?.code ?? null) : undefined;
    const made = (link: InviteLink | null) =>
      publish({
        ...snapshot,
        invite: {
          ...closedInvite({ kind: 'link', message: inviteWords.newLinkReady }, groupId, screen),
          link,
          linkKnown: link !== null,
        },
      });
    publish({ ...snapshot, invite: { ...state, status: 'renewing', message: null } });
    try {
      const answer = await request(`/api/groups/${groupId}/invite-link`, owner, {
        method: 'POST',
        body: { expiresInDays: 7 },
      });
      if (!inviteStill(owner, attempt, groupId, 'renewing'))
        return settleInvite(owner, attempt, 'renewing');
      let link: InviteLink | null = null;
      try {
        link = checkedInviteLink(parseCurrentInviteLink(answer)) ?? null;
      } catch {
        // Made: Share reads it again.
      }
      made(link);
      return;
    } catch (error) {
      if (error instanceof Superseded || !inviteStill(owner, attempt, groupId, 'renewing'))
        return settleInvite(owner, attempt, 'renewing');
      if (inviteGroupRefused(error)) {
        publish({ ...snapshot, invite: closedInvite() });
        return;
      }
      if (!(error instanceof RequestError && error.networkFailure)) {
        publish({
          ...snapshot,
          invite: {
            ...snapshot.invite,
            status: 'confirm',
            message: inviteWords.renewFailed(expenseFailureMessage(error, 'Please try again.')),
          },
        });
        return;
      }
    }
    // The reply was lost: read the link, never post again.
    let reread: InviteLink | null | undefined;
    try {
      reread = await readCurrentInviteLink(groupId, owner);
    } catch (error) {
      if (error instanceof Superseded || !inviteStill(owner, attempt, groupId, 'renewing'))
        return settleInvite(owner, attempt, 'renewing');
      if (inviteGroupRefused(error)) {
        publish({ ...snapshot, invite: closedInvite() });
        return;
      }
      reread = undefined;
    }
    if (!inviteStill(owner, attempt, groupId, 'renewing'))
      return settleInvite(owner, attempt, 'renewing');
    if (reread && before !== undefined && reread.code !== before) {
      made(reread);
      return;
    }
    publish({
      ...snapshot,
      invite: {
        ...snapshot.invite,
        status: 'confirm',
        ...(reread === undefined ? {} : { link: reread, linkKnown: true }),
        message:
          reread !== undefined && before !== undefined
            ? inviteWords.renewNotMade
            : inviteWords.renewUnknown(PRODUCT_NAME),
      },
    });
  };

  /** Join or Decline on a Home invitation (#1308): one answer at a time, sent once. */
  const answerInvitation = (invitationId: string, action: 'accept' | 'decline') =>
    homeInvitations.answer(invitationId, action);
  /** The joined Snackbar's Open: the Group the member just joined. */
  const openJoinedGroup = async () => {
    const done = snapshot.homeInvitations.done;
    if (done?.kind !== 'joined' || !done.groupId || snapshot.screen !== 'groups') return;
    homeInvitations.dismissDone();
    await openGroup(done.groupId);
  };

  /** The invitation screen, showing `invitation`. */
  const showInvitation = (invitation: MobileSnapshot['invitation']) =>
    navigate({ screen: 'invite' }, { invitation });
  const loadingInvitation = (code: string) =>
    ({ code, status: 'loading', preview: null, message: null }) as const;
  /** Shows the invitation, loading, and reads it. */
  const previewInvitation = (code: string) => {
    showInvitation(loadingInvitation(code));
    return readInvitation(code);
  };
  /** Retry reads the invitation on screen again, where it is. */
  const retryInvitation = () => {
    const code = snapshot.invitation.code;
    if (!code && snapshot.invitation.status === 'invalid' && pendingCode)
      return previewInvitation(pendingCode);
    if (!code) return Promise.resolve();
    publish({ ...snapshot, invitation: loadingInvitation(code) });
    return readInvitation(code);
  };
  /**
   * Reads the invitation shown loading; it never moves the member. As every display read does, it
   * checks a session the app counts as offline online first, so Join is offered only once the
   * session is (#286).
   */
  const readInvitation = async (code: string) => {
    const owner = generation;
    const view = route,
      loading = snapshot.invitation;
    const showing = () => view === route && snapshot.invitation === loading;
    try {
      if (snapshot.auth.status === 'authenticated' && (offlineSession || snapshot.offline.active)) {
        await revalidateSession(owner);
        assertCurrent(owner);
        if (!showing()) return;
        // The invitation shows nothing saved on this device, so the app is online again.
        publishReadFreshness();
      }
      const preview = parseInvitationPreview(await request(`/api/join/${code}`, owner));
      assertCurrent(owner);
      if (!showing()) return;
      publish({ ...snapshot, invitation: { code, status: 'ready', preview, message: null } });
    } catch (error) {
      if (!current(owner) || !showing() || error instanceof Superseded) return;
      publish({
        ...snapshot,
        invitation: {
          code,
          status:
            error instanceof RequestError && error.status === 404
              ? 'invalid'
              : error instanceof RequestError && error.status === 403
                ? 'denied'
                : 'error',
          preview: null,
          message:
            error instanceof RequestError && error.status === 404
              ? 'This invitation is invalid, expired, or no longer available.'
              : error instanceof RequestError && error.status === 403
                ? 'This account cannot access the invitation.'
                : 'Could not load the invitation. Check your connection and try again.',
        },
      });
    }
  };

  /**
   * Signed out, with a sign-out the server hasn't confirmed: after Continue (#202), or while its
   * revoke is sent. A return to the foreground then only retries the revoke, quietly, on the
   * sign-in screen (`refreshView`, `restore`).
   */
  const signOutPending = () => snapshot.auth.status === 'signed-out' && accountCleanupRequired;

  /** Resume a held link only when the member has deliberately finished leaving the form. */
  const openWaitingInvitation = () => {
    const url = snapshot.expense.waitingInvitation;
    if (!url) return null;
    publish({
      ...snapshot,
      expense: { ...snapshot.expense, waitingInvitation: null, persistence: 'saved' },
    });
    return openInvitation(url);
  };
  const holdInvitationForDraft = async (url: string, owner: number) => {
    if (
      snapshot.screen !== 'expense' ||
      !['saving', 'error'].includes(snapshot.expense.persistence)
    )
      return false;
    const view = route;
    publish({ ...snapshot, expense: { ...snapshot.expense, waitingInvitation: url } });
    if (snapshot.expense.persistence === 'error') return true;
    const written = await draftWritten();
    if (!current(owner) || view !== route || snapshot.expense.waitingInvitation !== url)
      return true;
    if (!written) return true;
    publish({ ...snapshot, expense: { ...snapshot.expense, waitingInvitation: null } });
    return false;
  };

  const openInvitation = async (url: string) => {
    const reviewGroup = persistentDrafts ? parseToReviewLink(url, inviteOrigin) : null;
    if (reviewGroup) {
      const owner = generation;
      if (await holdInvitationForDraft(url, owner)) return;
      if (!current(owner)) return;
      if (snapshot.auth.status !== 'authenticated') {
        pendingReviewGroup = reviewGroup;
        navigate(home);
      } else await openToReview(reviewGroup);
      return;
    }
    const code = parseInvitationLink(url, inviteOrigin);
    const owner = generation;
    const view = route;
    const opening = ++invitationOpening;
    // A sign-in or restore since then shows the saved invitation itself. The quiet revoke retry
    // that the link's return to the foreground starts doesn't, so it never stops this (#286).
    const shows = () => opening === invitationOpening && (current(owner) || signOutPending());
    // A malformed link is a separate screen, never a cancellation of the saved invitation.
    if (!code) {
      if (await holdInvitationForDraft(url, owner)) return;
      if (!shows() || view !== route) return;
      showInvitation({
        code: null,
        status: 'invalid',
        preview: null,
        message: `This link does not belong to this ${PRODUCT_NAME} environment, or is not a valid invitation.`,
      });
      return;
    }
    try {
      await savePending(code);
    } catch {
      if (!shows() || view !== route) return;
      if (await holdInvitationForDraft(url, owner)) return;
      if (!shows() || view !== route) return;
      showInvitation({
        code,
        status: 'error',
        preview: null,
        message: 'Could not save this invitation on the device. Open the link again to retry.',
      });
      return;
    }
    if (!shows() || view !== route || pendingCode !== code) return;
    if (await holdInvitationForDraft(url, owner)) return;
    if (!shows() || view !== route || pendingCode !== code) return;
    if (signOutPending()) {
      // Until the sign-out is confirmed, the invitation waits on the sign-in screen, which says
      // it's saved, as after Continue and at a restart. It's read once the revoke is confirmed (a
      // return to the foreground or a restart retries it), or after sign-in (#286).
      navigate(home, { invitation: { code, status: 'idle', preview: null, message: null } });
      return;
    }
    await previewInvitation(code);
  };

  const joinInvitation = async () => {
    if (
      snapshot.auth.status !== 'authenticated' ||
      // Joining needs a connection, as every other write does; the invitation says so (#286).
      snapshot.offline.active ||
      snapshot.invitation.status !== 'ready' ||
      !pendingCode
    )
      return;
    const owner = generation;
    const view = route;
    const code = pendingCode;
    publish({
      ...snapshot,
      invitation: { ...snapshot.invitation, status: 'joining', message: null },
    });
    try {
      const id = parseJoinedGroup(
        await request(`/api/join/${code}`, owner, { method: 'POST' }).finally(() => {
          if (current(owner)) invalidateReads('groups', 'home');
        }),
      );
      assertCurrent(owner);
      gainedGroup(id);
      // Splitbook answered, so the app is online (ADR 0006: a successful request clears
      // offline), wherever the member is now. The join made Home's Groups and figures obsolete:
      // the next time Home shows they're read again, and this device's copies from earlier no
      // longer make Home say it's offline. Its figures still say when they were read (#332).
      if (view !== route || pendingCode !== code) return;
      await savePending(null);
      assertCurrent(owner);
      if (view !== route) return;
      publish({
        ...snapshot,
        invitation: { code: null, status: 'idle', preview: null, message: null },
        // Online again, Home's figures are no longer its earlier failure to reach Splitbook:
        // the join made them obsolete, and they're read when Home next shows them (#332).
        home:
          snapshot.home.status === 'error'
            ? { ...snapshot.home, status: 'idle', message: null }
            : snapshot.home,
      });
      // Home, while the Groups list is read again with the joined Group; then that Group.
      const loadingGroups = listOnHome(owner);
      const loadingView = route;
      await loadingGroups;
      if (current(owner) && route === loadingView) await openGroup(id);
    } catch (error) {
      if (!current(owner) || view !== route || error instanceof Superseded) return;
      publish({
        ...snapshot,
        invitation: {
          ...snapshot.invitation,
          status:
            error instanceof RequestError && error.status === 404
              ? 'invalid'
              : error instanceof RequestError && error.status === 403
                ? 'denied'
                : 'error',
          message:
            error instanceof RequestError && error.status === 404
              ? 'This invitation is invalid, expired, or no longer available.'
              : error instanceof RequestError && error.status === 403
                ? 'This account is not allowed to join this Group.'
                : 'Could not confirm joining. Check the invitation again before retrying.',
        },
      });
    }
  };

  const invitationSignIn = () => navigate(home);

  const openInvitationGroup = async () => {
    const id = snapshot.invitation.preview?.id;
    if (!id || snapshot.auth.status !== 'authenticated') return;
    const owner = generation;
    await openGroup(id);
    if (!current(owner) || snapshot.detail.status !== 'ready') return;
    try {
      await savePending(null);
      if (current(owner))
        publish({
          ...snapshot,
          invitation: { code: null, status: 'idle', preview: null, message: null },
        });
    } catch {
      /* The Group is already open; a retained link never joins automatically. */
    }
  };

  /** Not now, Android Back and the arrow; a join in progress finishes and opens its Group. */
  const cancelInvitation = async () => {
    if (snapshot.invitation.status === 'joining') return;
    if (snapshot.invitation.status === 'invalid' && !snapshot.invitation.code) {
      if (pendingCode) return previewInvitation(pendingCode);
      navigate(home, {
        financial: emptyFinancial(),
        invitation: { code: null, status: 'idle', preview: null, message: null },
      });
      return backHome();
    }
    const owner = generation;
    navigate(home, {
      financial: emptyFinancial(),
      invitation: { code: null, status: 'idle', preview: null, message: null },
    });
    const view = route;
    try {
      await savePending(null);
      if (current(owner) && view === route) await backHome();
    } catch {
      if (!current(owner) || view !== route) return;
      showInvitation({
        code: null,
        status: 'error',
        preview: null,
        message: 'Could not remove the saved invitation. Please cancel again.',
      });
    }
  };

  const updateCreation = (patch: Partial<GroupDraft>) => {
    if (
      snapshot.auth.status !== 'authenticated' ||
      ['saving', 'uncertain'].includes(snapshot.creation.status)
    )
      return;
    const { creation } = snapshot;
    const next = { ...creation.draft, ...patch };
    // A new Trip's extra currencies never include its main currency, nor go past 4 (#723).
    const draft = {
      ...next,
      extraCurrencies: normaliseExtraCurrencies(next.defaultCurrency, next.extraCurrencies),
    };
    publish({
      ...snapshot,
      creation: {
        ...creation,
        draft,
        ...(patch.defaultCurrency !== undefined ? { currencyChosen: true } : {}),
        // An edit answers the previous correction; field errors stay beside their fields.
        status: 'editing',
        message: null,
        validation: { ...creation.validation, errors: validateGroupDraft(draft, today()) },
      },
    });
  };

  /** Leaving a field shows its correction, if any; typing alone never does. */
  const touchCreationField = (field: GroupField) => {
    const { creation } = snapshot;
    if (
      snapshot.screen !== 'create' ||
      ['saving', 'uncertain'].includes(creation.status) ||
      creation.validation.touched.includes(field)
    )
      return;
    publish({
      ...snapshot,
      creation: {
        ...creation,
        validation: touchField(
          creation.validation,
          field,
          validateGroupDraft(creation.draft, today()),
        ),
      },
    });
  };

  const createGroup = async () => {
    if (
      snapshot.auth.status !== 'authenticated' ||
      // Creating needs a connection; the form says so and keeps its entries.
      snapshot.offline.active ||
      ['saving', 'uncertain'].includes(snapshot.creation.status)
    )
      return;
    const owner = generation;
    const view = route;
    const draft = snapshot.creation.draft;
    const theme = getGroupTheme(draft.category);
    const bounded = theme.dates === 'bounded';
    // Every correction is explained beside its field before anything is sent.
    const errors = validateGroupDraft(draft, today());
    const rejected = rejectFields(groupFields, snapshot.creation.validation, errors);
    if (rejected) {
      publish({
        ...snapshot,
        creation: {
          ...snapshot.creation,
          status: 'editing',
          message: groupCorrectionSummary(errors),
          validation: rejected,
        },
      });
      return;
    }
    const payload = createGroupSchema.safeParse({
      ...draft,
      name: draft.name.trim(),
      description: draft.description.trim(),
      // A new Trip's, chosen while it was set up (#723); the rest add them later in settings.
      alternateCurrencies: theme.extraCurrenciesAtSetup ? draft.extraCurrencies : [],
      startDate: bounded && draft.startDate.trim() ? draft.startDate.trim() : null,
      endDate: bounded && draft.endDate.trim() ? draft.endDate.trim() : null,
    });
    if (!payload.success) {
      const schemaErrors: Partial<Record<GroupField, string>> = {};
      let formMessage: string | undefined;
      for (const issue of payload.error.issues) {
        const field = groupFields.find((field) => field === issue.path[0]);
        if (field) schemaErrors[field] ??= issue.message;
        else formMessage ??= issue.message;
      }
      const validation = rejectFields(groupFields, snapshot.creation.validation, schemaErrors);
      publish({
        ...snapshot,
        creation: {
          ...snapshot.creation,
          status: validation ? 'editing' : 'error',
          message: formMessage ?? groupCorrectionSummary(schemaErrors),
          validation: validation ?? snapshot.creation.validation,
        },
      });
      return;
    }
    // Unchanged details keep their key, so the server returns a Group whose response was lost
    // (to this retry, or to a transparent resend by the HTTP layer) instead of creating another.
    const body = JSON.stringify(payload.data);
    const previous = snapshot.creation.attempt;
    const key = previous?.body === body ? previous.key : dependencies.newSubmissionKey?.();
    if (!key) {
      publish({
        ...snapshot,
        creation: {
          ...snapshot.creation,
          status: 'error',
          message: 'Could not prepare this Group for sending. Nothing was sent. Try again.',
        },
      });
      return;
    }
    const attempt = { key, body };
    const lease = accountStorage();
    const storage = dependencies.groupCreations;
    // A Group is only sent once its retry identity is stored on this device.
    if (!lease || !storage) {
      publish({
        ...snapshot,
        creation: { ...snapshot.creation, status: 'editing', message: groupNotStored },
      });
      return;
    }
    publish({
      ...snapshot,
      creation: { ...snapshot.creation, attempt, status: 'saving', message: null },
    });
    let missed: ReturnType<typeof parseGroupCreation> | null;
    let unreadable = false;
    try {
      missed = await lease.write(async () => {
        const stored = await storage.load(lease.accountId);
        let kept: ReturnType<typeof parseGroupCreation> | null = null;
        try {
          kept = stored === null ? null : parseGroupCreation(stored, lease.accountId);
        } catch (error) {
          unreadable = true;
          throw error;
        }
        // A stored submission this form never showed comes first; nothing is sent over it.
        if (kept && kept.attempt.key !== previous?.key) return kept;
        await storage.save(lease.accountId, {
          version: 1,
          accountId: lease.accountId,
          key,
          body,
          draft,
        });
        return null;
      });
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return;
      publish({
        ...snapshot,
        creation: {
          ...snapshot.creation,
          attempt: previous,
          status: 'editing',
          message: unreadable ? groupUnreadable : groupNotStored,
        },
      });
      return;
    }
    if (!current(owner)) return;
    if (missed) {
      publish({
        ...snapshot,
        creation: {
          ...snapshot.creation,
          ...missed,
          status: 'uncertain',
          message: unconfirmedGroup,
        },
      });
      // Home, where the Groups list read again shows whether it was created.
      if (view === route) await listOnHome(owner);
      return;
    }
    let created: string | null = null;
    try {
      const group = parseCreatedGroup(
        await request('/api/groups', owner, {
          method: 'POST',
          serializedBody: attempt.body,
          idempotencyKey: attempt.key,
        }).finally(() => {
          if (current(owner)) invalidateReads('groups', 'home');
        }),
      );
      assertCurrent(owner);
      if (!isGroupAdmin(group, snapshot.auth.user?.id))
        throw new RequestError('The server returned invalid creator membership.');
      gainedGroup(group.id);
      // Confirmed, so this device no longer keeps the submission (unless a newer one replaced it).
      // If that removal fails, the Group is still confirmed: the stale copy reopens as uncertain
      // after a restart, and resubmitting it returns this same Group.
      try {
        await lease.write(async () => {
          const stored = await storage.load(lease.accountId);
          if ((stored as { key?: unknown } | null)?.key === key)
            await storage.remove(lease.accountId);
        });
      } catch (error) {
        if (error instanceof Superseded) throw error;
      }
      assertCurrent(owner);
      publish({
        ...snapshot,
        creation: cleanSnapshot(snapshot.auth).creation,
        groups: {
          status: 'ready',
          // A keyed retry returns the Group that a read after its lost response already listed.
          data: [group, ...snapshot.groups.data.filter((item) => item.id !== group.id)],
          message: null,
          loaded: true,
          // The rest of the list is still whatever it was: this device's copy, or not (#332).
          restored: snapshot.groups.restored,
        },
      });
      created = group.id;
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return;
      const definite = error instanceof RequestError && error.status >= 400 && error.status < 500;
      publish({
        ...snapshot,
        creation: {
          ...snapshot.creation,
          status: definite ? 'error' : 'uncertain',
          message: definite
            ? error.status === 422
              ? 'Check the Group information and try again.'
              : error.message
            : 'The Group may have been created. Check your Groups before creating another.',
        },
      });
      if (!definite && view === route) await listOnHome(owner);
    }
    // A confirmed Group opens the way Home opens one, so its Expenses, Balances and Month are
    // read like any other Group's. A member who moved on before the confirmation stays there.
    if (!created || view !== route) return;
    await openGroup(created);
    // Then the Groups list is read again, as after a join, so the saved list holds the new Group
    // beside its saved copies, for an offline restart (#283). It lists it, so its trim keeps them.
    await homeQueries.listSince(owner);
  };

  /** Check Groups, on New Group or Home: Home, with the Groups list read again. */
  const checkCreatedGroups = () =>
    snapshot.auth.status === 'authenticated' ? listOnHome(generation) : Promise.resolve();

  const resumeCreationAfterCheck = () => {
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.groups.status !== 'ready' ||
      snapshot.creation.status !== 'uncertain'
    )
      return;
    navigate(
      { screen: 'create' },
      { creation: { ...snapshot.creation, status: 'editing', message: null } },
    );
  };

  /** Discard removes the Group form, and any submission of it stored on this device. */
  const discardCreation = async () => {
    if (snapshot.creation.status === 'saving') return;
    const lease = accountStorage();
    const storage = dependencies.groupCreations;
    if (lease && storage) {
      const owner = generation;
      try {
        await lease.write(() => storage.remove(lease.accountId));
      } catch (error) {
        if (current(owner) && !(error instanceof Superseded))
          publish({
            ...snapshot,
            creation: {
              ...snapshot.creation,
              message: 'Could not discard this Group form. Please retry.',
            },
          });
        return;
      }
      if (!current(owner) || latest().creation.status === 'saving') return;
    }
    // Leaving New Group (not Home's own Discard) settles Home the way Back does.
    const returning = route.screen !== 'groups';
    navigate(home, { creation: cleanSnapshot(snapshot.auth).creation });
    if (returning) return backHome();
  };

  /**
   * Back's table (ADR 0006, M8-2): where Back goes from `from`, the route on screen, once nothing
   * holds it. An Expense returns to the Group view it opened from, or to its Group's Expenses
   * after direct entry; Members to the Group view it opened from; the Record payment sheet to
   * the Group's Balances. An Expense whose Group refused the member, Members whose Group is no
   * longer shown, and everything else go Home.
   */
  const parent = (from: Route): Route => {
    const { detail } = snapshot;
    switch (from.screen) {
      case 'expense': {
        // Opened from a day on Spending: it returns there, as it was (#1276).
        if (from.spending) return from.spending;
        // A Group removed after denial has nothing to return to.
        if (
          detail.id === from.groupId &&
          !detail.data &&
          ['denied', 'error'].includes(detail.status)
        )
          return home;
        const origin = from.returnTo?.groupId === from.groupId ? from.returnTo : null;
        return returnView(from.groupId, origin?.destination ?? 'expenses', origin);
      }
      case 'members':
        return shownGroup(snapshot)
          ? returnView(from.groupId, from.destination, from.returnTo)
          : home;
      case 'settlement':
        return underSheet(from);
      default:
        return home;
    }
  };

  /**
   * Android Back and the top bar's arrow: the holds, in order, then the route's `parent`. An open
   * Activity event closes first; an invitation is cancelled (a join in progress holds it);
   * nothing happens while a Group, Expense or payment is saving, or while a draft couldn't be
   * stored; Members' Leave Group sheet closes first, and holds while leaving. An Expense's
   * delete review is cancelled first (`closeExpense`).
   */
  const back = () => {
    if (snapshot.toReview.run) return closeReviewRun();
    if (snapshot.toReview.groupId) return closeToReview();
    if (showingActivity() && snapshot.activity.selected) return closeActivityDetail();
    if (route.screen === 'invite') {
      void cancelInvitation();
      return;
    }
    if (snapshot.creation.status === 'saving' || expenseNavigationBlocked()) return;
    // The Invite sheet over a Group closes its top-most sheet first (#1307).
    if (route.screen === 'group' && snapshot.invite.status !== 'closed') return closeInvite();
    switch (route.screen) {
      case 'expense':
        return closeExpense();
      case 'settlement':
        return closeSettlement();
      case 'members':
        // Edit Group details closes first, and asks before unsaved edits go (#1305).
        if (snapshot.groupEdit.status !== 'closed') return closeGroupEdit();
        // The Invite sheet's top-most sheet closes first (#1307).
        if (snapshot.invite.status !== 'closed') return closeInvite();
        // Archive Group's confirm closes first, and holds while archiving (#1311).
        if (snapshot.groupArchive.status !== 'closed') return groupArchive.cancel();
        return snapshot.leave.status === 'closed' ? closeMembers() : cancelLeaveGroup();
      case 'profile':
        // Unsaved changes ask first; nothing closes while saving (#1306).
        if (profileData.back() === 'stay') return;
        profileData.close();
        return navigate({ screen: 'settings' });
      case 'assistants':
        // Its Disconnect sheet closes first, and holds while disconnecting.
        if (snapshot.assistants.confirming) return assistantsData.cancel();
        // Its snackbar goes with it.
        assistantsData.dismiss();
        return navigate({ screen: 'settings' });
      default:
        return showHome();
    }
  };

  /**
   * Re-read the visible view. A pull-to-refresh shows only the native pull indicator, and an
   * automatic (foreground) refresh nothing, each on the view it started on; Retry buttons use
   * the quiet status. Pull and Retry always read again; a foreground refresh reuses reads
   * verified within the display freshness window and joins identical reads already in flight.
   */
  const refresh = async (origin: 'pull' | 'retry' | 'foreground' = 'retry') => {
    if (origin === 'retry') return reread(false);
    const kind = origin === 'pull' ? 'pull' : 'automatic';
    const views = running[kind];
    const mark = (view: string | null) => {
      if (snapshot[kind] !== view)
        publish(kind === 'pull' ? { ...snapshot, pull: view } : { ...snapshot, automatic: view });
    };
    const view = shownView(snapshot);
    views.push(view);
    mark(view);
    // Returning to the foreground is TanStack's focus event (M1-6): it reaches the queries the
    // screen observes, and those past their stale time read again.
    if (origin === 'foreground') focusManager.onFocus();
    try {
      if (origin === 'foreground' && snapshot.screen === 'settings')
        await Promise.all([notifications.recheckPermission(), reread(true)]);
      else await reread(origin === 'foreground');
    } finally {
      views.splice(views.lastIndexOf(view), 1);
      // A sign-out or restore since then has already cleared it.
      if (running[kind] === views) mark(views.at(-1) ?? null);
    }
  };

  /**
   * Reads of the screen shown still under way, which the internet's return waits for: a pull,
   * Retry or the foreground (#681), and the Record payment sheet's check (#685).
   */
  const readsUnderway = new Set<Promise<void>>();
  /** Counts `reading` among the reads under way until it ends. */
  const trackRead = (reading: Promise<void>) => {
    readsUnderway.add(reading);
    const done = () => readsUnderway.delete(reading);
    reading.then(done, done);
    return reading;
  };
  /** Re-reads the screen shown, as one of the reads under way. */
  const reread = (reuse: boolean) => trackRead(refreshView(reuse));
  /**
   * Waits until the screen shown reads nothing: neither a read under way nor a read of its Group,
   * such as the open's, which a read now would join. Bounded, as Activity's `settle` is.
   */
  const untilReadsEnd = async (key: QueryKey) => {
    for (let round = 0; round < 1000; round += 1) {
      const group = queryClient.getQueryCache().find({ queryKey: key, exact: true });
      const reading: Promise<unknown>[] = [...readsUnderway];
      if (group?.state.fetchStatus === 'fetching' && group.promise) reading.push(group.promise);
      if (!reading.length) return;
      await Promise.allSettled(reading);
    }
  };
  /**
   * The Expense shown couldn't open because Splitbook was out of reach, with nothing of it on this
   * phone (#694): the connection's return opens it again, as Try again does. The mark is what
   * decides; 'blocked', no draft and access not lost are defence in depth, since nothing that
   * reaches this screen with the mark set changes them without a new visit.
   */
  const reopensExpense = (view: Route) =>
    expenseUnreachable === view &&
    snapshot.expense.status === 'blocked' &&
    !snapshot.expense.draft &&
    !snapshot.expense.accessLost;
  /** The offline banner shows: the session, or a saved copy shown, hasn't been read live. */
  const bannerShown = () => offlineSession || snapshot.offline.active;
  /**
   * What the internet's return, or a full reconnect (#690), reads on a screen the controller reads
   * itself, if what it shows is offline. The Record payment sheet whose check couldn't reach
   * Splitbook checks again, as Try again does (#685). Under the offline banner still, the screen is
   * read as Retry reads it (#681): the sheet's check reads its Group without the Group's saved
   * copy, which keeps the banner until then.
   */
  const recoveryRead = (view: Route) => {
    // Connected assistants reads itself again while it shows offline (#622).
    if (view.screen === 'assistants') return bannerShown() ? () => assistantsData.read() : null;
    if (view.screen === 'expense') {
      // An Expense that couldn't open offline, with nothing of it on this phone, opens again as Try
      // again opens it (#694). One that shows reads itself again (expense-queries, #681).
      return reopensExpense(view) ? () => reread(false) : null;
    }
    const owner = generation,
      check =
        view.screen === 'settlement' &&
        settlementUnreachable === view &&
        snapshot.settlement.status === 'error';
    // A suggested rate that couldn't be looked up offline is looked up again (#728).
    const cross = view.screen === 'settlement' ? snapshot.settlement.crossCurrency : null;
    const rate =
      cross?.rate.status === 'unreachable' &&
      snapshot.settlement.draft &&
      snapshot.settlement.groupId
        ? {
            groupId: snapshot.settlement.groupId,
            pair: {
              currency: snapshot.settlement.draft.currency,
              paidCurrency: cross.paidCurrency,
            },
          }
        : null;
    // A settle-up's rates that couldn't be looked up offline are looked up again (#734).
    const batch = view.screen === 'settlement' ? snapshot.settlement.batch : null;
    const batchWaits =
      !!batch &&
      !!snapshot.settlement.groupId &&
      Object.values(batch.rates).some(({ state }) => state.status === 'unreachable');
    if (!check && !rate && !batchWaits && !bannerShown()) return null;
    return async () => {
      if (batchWaits && batch && snapshot.settlement.groupId) {
        const asked = ++rateRequest;
        await lookUpBatchRates(snapshot.settlement.groupId, asked);
      }
      if (rate) {
        const asked = ++rateRequest;
        publish({
          ...snapshot,
          settlement: {
            ...snapshot.settlement,
            crossCurrency: cross && { ...cross, rate: { status: 'loading' } },
          },
        });
        await lookUpRate(rate.groupId, rate.pair, asked);
      }
      if (check) await retrySettlementCheck();
      // Checking again opened the sheet anew, for the same Group, unless it was closed meanwhile.
      const shown =
        current(owner) &&
        route.screen === view.screen &&
        'groupId' in route &&
        'groupId' in view &&
        route.groupId === view.groupId;
      if (shown && bannerShown()) await reread(false);
    };
  };
  /** A recovery being handled on that screen: its view, and how many returns it heard. */
  let shownRecovery: { view: Route; heard: number } | null = null;
  /**
   * The internet returned while the device stayed connected, which the online manager doesn't
   * follow (#681, as #678 for a Group's view), or the device fully reconnected, which it does
   * (#690). Members and Group details, or the Record payment sheet, that shows this phone's copy
   * or a read that failed offline reads again once (`recoveryRead`), and an Expense that couldn't
   * open offline opens again (#694): the offline banner clears, and Record is offered, when that
   * read lands. A failure Splitbook answered stays until Retry or a pull. A read under way may
   * still end offline, so this first waits for it to end, and a return heard meanwhile is handled
   * once this one's read ends.
   */
  const recoverShown = async () => {
    const view = route,
      owner = generation;
    const key =
      view.screen === 'assistants'
        ? connectedAssistantsKey(account())
        : ['members', 'settlement', 'expense'].includes(view.screen) && 'groupId' in view
          ? groupKey(account(), view.groupId)
          : null;
    if (!key) return;
    // One recovery per visit: a return heard while it runs is counted, and handled after its read.
    // A second would only repeat it: it waits for the same reads, then its re-read joins this
    // one's (the session check is shared, as is a read of the Group in flight), and the sheet's
    // check doesn't run twice once it has started again.
    if (shownRecovery?.view === view) {
      shownRecovery.heard += 1;
      return;
    }
    const recovery = { view, heard: 1 };
    shownRecovery = recovery;
    try {
      for (let handled = 0; handled !== recovery.heard; ) {
        handled = recovery.heard;
        await untilReadsEnd(key);
        const read = current(owner) && route === view ? recoveryRead(view) : null;
        if (!read) return;
        await read().catch(() => undefined);
      }
    } finally {
      if (shownRecovery === recovery) shownRecovery = null;
    }
  };
  /**
   * Reads the Group for Members and Group details, or for the Group view under its Currencies
   * (#1309), and shows it there. Null once that page is no longer the one it was read for. A Group that no longer lists the member is forgotten, as a
   * refusal is, and throws as one.
   */
  const readMembersGroup = async (
    groupId: string,
    owner: number,
    { fresh, wanted }: { fresh: boolean; wanted: () => boolean },
  ) => {
    const group = parseGroup(await groupQueries.readGroup(groupId, owner, { fresh, wanted }));
    if (
      !current(owner) ||
      !wanted() ||
      (snapshot.screen !== 'members' && snapshot.screen !== 'group')
    )
      return null;
    if (group.id !== groupId)
      throw new RequestError('The server returned a different Group. Please retry.', 500);
    if (!group.members.some((member) => member.user.id === snapshot.auth.user?.id)) {
      // As for a refusal: its saved copies and its place in the Group list go too.
      await forgetGroup(groupId, 403, owner);
      throw new RequestError('You no longer have access to this group.', 403);
    }
    publish({
      ...snapshot,
      detail: {
        status: 'ready',
        id: groupId,
        data: group,
        message: null,
        refreshedAt:
          queryClient.getQueryData<Envelope>(groupKey(account(), groupId))?.refreshedAt ?? null,
      },
    });
    return group;
  };
  /** `reuse`: a foreground refresh may show reads verified within the display freshness window. */
  const refreshView = async (reuse: boolean) => {
    if (['restoring', 'signing-in'].includes(snapshot.auth.status)) return;
    if (
      snapshot.creation.status === 'saving' ||
      snapshot.invitation.status === 'joining' ||
      (snapshot.screen === 'expense' && snapshot.expense.status === 'saving') ||
      (snapshot.screen === 'settlement' && snapshot.settlement.status === 'saving')
    )
      return;
    if (snapshot.screen === 'invite' && snapshot.auth.status !== 'authenticated')
      return retryInvitation();
    // After Continue, a pending revoke is retried without leaving the sign-in screen.
    if (snapshot.auth.status !== 'authenticated')
      return restore(snapshot.auth.status === 'signed-out' && accountCleanupRequired);
    // A pull or Retry on Activity reads its loaded pages again, and a Group that failed to load is
    // read again. The foreground reached Activity through TanStack's focus event, its only
    // foreground trigger (M1-6), and waits for what that started.
    if (showingActivity() && snapshot.detail.status === 'ready')
      return reuse ? activityQueries.settle(generation) : refreshActivity();
    if (snapshot.screen === 'expense') return refreshExpense(reuse);
    if (snapshot.screen === 'assistants') return assistantsData.read();
    if (route.screen === 'spending') {
      // The clock moved on and the Month shown left the twelve: the nearest one it can read
      // (QA round of #1276).
      const months = spendingQueries.months();
      if (!months.includes(route.month)) {
        const newest = months[months.length - 1]!;
        navigate(
          route.month > newest
            ? { ...route, month: newest, day: spendingQueries.today() }
            : { ...route, month: months[0]!, day: null },
        );
      }
      return spendingQueries.refresh(route.month);
    }
    if (
      ['create', 'invite', 'settings', 'profile', 'settlement', 'members'].includes(snapshot.screen)
    ) {
      const owner = generation,
        view = route,
        screen = snapshot.screen;
      const groupId =
        screen === 'settlement'
          ? snapshot.settlement.groupId
          : screen === 'members'
            ? snapshot.detail.id
            : null;
      // Only the Group's own read can say access was lost, never the session check before it.
      let readingGroup = false;
      try {
        await checkSession(owner);
        if (!current(owner) || view !== route) return;
        readingGroup = true;
        if (screen === 'members' && groupId) {
          // Read as on the Group view: a foreground refresh reuses a recently verified read.
          const shown = await readMembersGroup(groupId, owner, {
            fresh: !reuse,
            wanted: () => view === route,
          });
          if (!shown) return;
        } else if (groupId) {
          const context = parseExpenseContext(
            await groupQueries.readGroup(groupId, owner, {
              fresh: !reuse,
              wanted: () => view === route,
            }),
          );
          if (!current(owner) || view !== route) return;
          if (context.group.id !== groupId)
            throw new RequestError('The server returned a different Group. Please retry.', 500);
          if (!context.group.members.some((member) => member.user.id === snapshot.auth.user?.id)) {
            await forgetGroup(groupId, 403, owner);
            throw new RequestError('You no longer have access to this Group.', 403);
          }
          publish({
            ...snapshot,
            settlement: { ...snapshot.settlement, group: context.group },
          });
        }
        readingGroup = false;
        publishReadFreshness();
        if (snapshot.screen === 'invite') await retryInvitation();
      } catch (error) {
        if (!current(owner) || view !== route || error instanceof Superseded) return;
        if (
          readingGroup &&
          groupId &&
          error instanceof RequestError &&
          [403, 404].includes(error.status)
        ) {
          dropDeniedGroup(groupId, error);
          if (screen === 'settlement')
            publish({
              ...snapshot,
              settlement: {
                ...snapshot.settlement,
                status: 'blocked',
                group: null,
                balances: [],
                known: {},
                message: error.message,
              },
            });
          // Members now shows none of the Group: its saved copies no longer keep the banner.
          else unshowGroup();
        } else if (snapshot.screen === 'create')
          publish({
            ...snapshot,
            creation: {
              ...snapshot.creation,
              message: 'Could not check your connection. Your Group information is still here.',
            },
          });
      }
      return;
    }
    // A Group's view returning to the foreground has been reached by TanStack's focus event, its
    // only foreground trigger (M1-6): this waits for what it started. A pull or Retry reads it all.
    if (snapshot.screen === 'group' && snapshot.detail.id)
      return reuse ? groupQueries.settle(generation) : openGroup(snapshot.detail.id, false);
    // A pull or Retry reads Home's Groups list and its figures together (#333), and To review with
    // them (#433); a return to the foreground has already reached them through TanStack's focus
    // event (M1-6), and waits for what it started.
    if (reuse) return homeQueries.settle(generation, { fresh: false });
    await Promise.all([
      homeQueries.settle(generation, { fresh: true }),
      toReviewQueries.refresh(),
      spendingQueries.refresh(),
      homeInvitations.refresh(),
    ]);
  };
  /** A screen showing none of a Group: its saved copies no longer keep the offline banner. */
  const unshowGroup = () => {
    publishReadFreshness();
  };
  /** The Expense's Group refused the member: the Expense shows none of it, as before (#192). */
  const refuseExpenseGroup = (groupId: string, error: RequestError) => {
    dropDeniedGroup(groupId, error);
    publish({
      ...snapshot,
      expense: {
        ...withdrawExpense(error.message),
        status: 'blocked',
        message: error.message,
      },
    });
    unshowGroup();
  };
  /**
   * The Expense screen. Its foreground read came through TanStack's focus event, its only
   * foreground trigger (M1-6); Try again reads the session, the Group, the record and its changes
   * again (#192). An Expense that shows nothing (never saved here, gone or refused) opens again,
   * as its own Try again does (#280 item 3).
   */
  const refreshExpense = async (reuse: boolean) => {
    if (
      snapshot.auth.user &&
      snapshot.expense.groupId &&
      financialCleanup.blocked(snapshot.auth.user.id, snapshot.expense.groupId)
    )
      return;
    const { groupId, draft, status, requestedExpenseId } = snapshot.expense;
    if (!reuse && groupId && snapshot.expense.contextCheck) {
      if (snapshot.expense.contextCheck.status === 'checking') return;
      const owner = generation,
        view = route;
      const owns = queryOwner(queryClient, groupKey(account(), groupId));
      const failed = snapshot.expense.contextCheck.status === 'failed';
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          contextCheck: { ...snapshot.expense.contextCheck, status: 'checking' },
          // The failed check's words go as it is checked again, as when a reconnect reads it
          // (#694): its outcome says anything new.
          message: failed ? null : snapshot.expense.message,
        },
      });
      try {
        await checkSession(owner);
        if (!current(owner) || view !== route || !owns()) return;
        return await checkExpenseOpening(owner, () => view === route && owns());
      } catch (error) {
        if (current(owner) && view === route && owns()) failExpenseOpening(error);
      }
      return;
    }
    // The same task again: a record × returned to opens with its kept edit beside it (#664).
    if (!reuse && groupId && !draft && status === 'blocked')
      return openExpense(groupId, requestedExpenseId ?? undefined);
    await (reuse ? expenseQueries.settle() : expenseQueries.retry());
    publishReadFreshness();
  };
  const signOut = async () => {
    creationRecovery = null;
    // The session in use, which starts a new sign-out; without one, this retries a pending one,
    // with the revoke it kept or else the saved cookie.
    if (cookie) {
      revoking = cookie;
      invitationCleared = false;
    }
    const owner = invalidate();
    cleanHome({ status: 'signed-out', user: null, message: null });
    // Independent stores must both be purged. Wait for both attempts before
    // exposing recovery so a failed invitation clear cannot preserve a session.
    let confirmed: boolean;
    try {
      confirmed = await clearAccount(owner, 'sign-out');
    } catch {
      if (current(owner)) {
        cleanHome({
          status: 'error',
          user: null,
          message: 'Could not remove this account from the device. Try signing out again.',
        });
      }
      return;
    }
    if (!confirmed) showUnconfirmedSignOut(owner);
  };

  /**
   * Continue, after the server didn't confirm a sign-out: sends nothing more and shows plain
   * signed-out. A saved cookie stays for the next restore to revoke; one held only in memory goes.
   */
  const continueSignedOut = () => {
    if (snapshot.auth.status !== 'sign-out-unconfirmed') return;
    revoking = null;
    invalidate();
    const cleared = cleanSnapshot({ status: 'signed-out', user: null, message: null });
    navigate(home, { ...cleared, invitation: { ...cleared.invitation, code: pendingCode } });
  };

  /**
   * A member adds a currency to the Group (#722), as any member may on the web: from the Expense
   * form, whose Expense then takes it, or from the Group's Currencies. It needs a connection, and
   * a refusal says why in the server's words. Adding one already listed is refused, so a reply
   * that was lost is settled by reading the Group again.
   */
  /** The Group as it is now, as the Expense form takes it, or null when it can't be read. */
  const contextNow = async (groupId: string, owner: number) => {
    try {
      const context = parseExpenseContext(await request(`/api/groups/${groupId}`, owner));
      return context.group.id === groupId ? context : null;
    } catch {
      return null;
    }
  };
  /**
   * A currency the Group now lists, added here: the form being entered offers it at once, with
   * the Group's currencies in `context`, and the Expense is in it.
   */
  const takeCurrency = async (
    groupId: string,
    currency: string,
    context: ExpenseContext | null,
  ) => {
    const settled = { groupId, status: 'idle' as const, message: null };
    const editor = snapshot.expense;
    if (
      snapshot.screen !== 'expense' ||
      editor.groupId !== groupId ||
      !editor.context ||
      !context
    ) {
      publish({ ...snapshot, currencyAdd: settled });
      return;
    }
    publish({ ...snapshot, currencyAdd: settled, expense: { ...editor, context } });
    await updateExpenseDraft({ currency });
  };
  const addGroupCurrency = async (currency: string) => {
    const groupId =
      snapshot.screen === 'expense'
        ? snapshot.expense.groupId
        : snapshot.screen === 'group'
          ? snapshot.detail.id
          : null;
    if (
      snapshot.auth.status !== 'authenticated' ||
      !groupId ||
      snapshot.offline.active ||
      !getCurrency(currency) ||
      snapshot.currencyAdd.status === 'adding'
    )
      return false;
    const owner = generation;
    publish({ ...snapshot, currencyAdd: { groupId, status: 'adding', message: null } });
    try {
      const value = await request(groupCurrenciesPath(groupId), owner, {
        method: 'POST',
        body: { currency },
      }).finally(() => {
        // Whatever was answered, the Group's own reads no longer list its currencies as they are.
        if (current(owner)) invalidateReads(`group:${groupId}`);
      });
      const extras = groupCurrencySettingsSchema
        .parse(Object(value).data)
        .extraCurrencies.map(({ code }) => code);
      assertCurrent(owner);
      // The Group's Currencies, where they show, list it at once: the answer is their read.
      if (snapshot.currenciesOpenFor === groupId) {
        const verified = groupQueries.currenciesAnswered(groupId, value);
        publish({
          ...snapshot,
          groupCurrencies: {
            groupId,
            status: 'ready',
            data: groupQueries.currenciesOf(value),
            message: null,
            refreshedAt: verified.refreshedAt,
            restored: false,
          },
        });
      }
      const editor = snapshot.expense;
      await takeCurrency(
        groupId,
        currency,
        editor.context && {
          ...editor.context,
          group: { ...editor.context.group, alternateCurrencies: extras },
        },
      );
      return true;
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return false;
      // Splitbook may have added it all the same, its reply lost on the way back, or another
      // member may have added it first: the Group, read again, says so, and then it's added here
      // too. Otherwise adding it again would only be refused as already listed.
      const now = await contextNow(groupId, owner);
      if (!current(owner)) return false;
      if (now && groupCurrencies(now.group).includes(currency)) {
        await takeCurrency(groupId, currency, now);
        // The Group's Currencies, where they show, read it again.
        if (snapshot.currenciesOpenFor === groupId) void openCurrencies(groupId);
        return true;
      }
      publish({
        ...snapshot,
        currencyAdd: {
          groupId,
          status: 'error',
          message:
            error instanceof RequestError && error.status === 422 && error.serverMessage
              ? error.serverMessage
              : expenseFailureMessage(error, 'Couldn’t add the currency. Please try again.'),
        },
      });
      return false;
    }
  };

  /**
   * A Group's Currencies (#722, board "Group currencies"), a screen over its view: opened from
   * its options, read each time they open, and offline this phone's copy with its time.
   */
  const openCurrencies = async (groupId: string) => {
    if (snapshot.screen !== 'group' || snapshot.detail.id !== groupId) return;
    const owner = generation;
    const kept = snapshot.groupCurrencies.groupId === groupId ? snapshot.groupCurrencies : null;
    publish({
      ...snapshot,
      currenciesOpenFor: groupId,
      groupCurrencies: {
        groupId,
        status: 'loading',
        data: kept?.data ?? null,
        message: null,
        refreshedAt: kept?.refreshedAt ?? null,
        restored: kept?.restored,
      },
    });
    const showing = () => current(owner) && snapshot.currenciesOpenFor === groupId;
    try {
      const answer = (await queryClient.fetchQuery(
        groupQueries.currenciesOptions(groupId),
      )) as Envelope;
      if (!showing()) return;
      publish({
        ...snapshot,
        groupCurrencies: {
          groupId,
          status: 'ready',
          data: groupQueries.currenciesOf(answer.value),
          message: null,
          refreshedAt: answer.refreshedAt,
          restored: answer.source === 'saved',
        },
      });
    } catch (error) {
      if (!showing() || error instanceof Superseded) return;
      const unsaved = error instanceof RequestError && error.code === 'OFFLINE_UNAVAILABLE';
      publish({
        ...snapshot,
        groupCurrencies: {
          ...snapshot.groupCurrencies,
          status: 'error',
          message: unsaved
            ? 'These currencies aren’t saved on this phone. Connect to load them.'
            : expenseFailureMessage(error, 'Couldn’t load the currencies. Please try again.'),
        },
      });
    }
  };
  /** Changes whenever an admin's currency change opens, closes or is sent (#1309). */
  let currencyAdminRequest = 0;
  /** The session whose currency change is sent and not yet answered: one at a time. */
  let currencySending: number | null = null;
  /**
   * The Currencies an admin may change now (#1309): open over their Group's view, read, online,
   * and nothing else being sent there. Null otherwise.
   */
  const currenciesAdmin = () => {
    const group = shownGroup(snapshot),
      groupId = snapshot.currenciesOpenFor,
      read = snapshot.groupCurrencies;
    if (
      snapshot.auth.status !== 'authenticated' ||
      snapshot.screen !== 'group' ||
      !group ||
      !groupId ||
      group.id !== groupId ||
      !isGroupAdmin(group, snapshot.auth.user?.id) ||
      snapshot.offline.active ||
      read.groupId !== groupId ||
      !read.data ||
      snapshot.currencyAdd.status === 'adding' ||
      currencySending === generation
    )
      return null;
    return { group, settings: read.data };
  };
  /** Remove on an Extra currency (#1309): asks first, naming the currency and the Group. */
  const reviewRemoveCurrency = (code: string) => {
    const admin = currenciesAdmin();
    if (
      !admin ||
      snapshot.currencyAdmin.status !== 'closed' ||
      !admin.settings.extraCurrencies.some((extra) => extra.code === code)
    )
      return;
    currencyAdminRequest += 1;
    publish({
      ...snapshot,
      currencyAdmin: {
        ...closedCurrencyAdmin(),
        groupId: admin.group.id,
        kind: 'remove',
        status: 'confirm',
        code,
      },
    });
  };
  /** Change on the Main currency (#1309): the currency sheet, only while nothing locks it. */
  const openMainCurrencyChange = () => {
    const admin = currenciesAdmin();
    if (!admin || admin.settings.mainCurrency.locked || snapshot.currencyAdmin.status !== 'closed')
      return;
    currencyAdminRequest += 1;
    publish({
      ...snapshot,
      currencyAdmin: {
        ...closedCurrencyAdmin(),
        groupId: admin.group.id,
        kind: 'main',
        status: 'choosing',
        from: admin.settings.mainCurrency.code,
      },
    });
  };
  /** A currency chosen in the sheet: its confirm names the old and the new; nothing is sent. */
  const chooseMainCurrency = (code: string) => {
    const state = snapshot.currencyAdmin,
      admin = currenciesAdmin();
    if (
      !admin ||
      state.kind !== 'main' ||
      state.status !== 'choosing' ||
      !mainCurrencyChoices(admin.settings).some((choice) => choice.code === code)
    )
      return;
    publish({ ...snapshot, currencyAdmin: { ...state, status: 'confirm', code, message: null } });
  };
  /** Back on the Main currency's confirm: the currency sheet again. */
  const backToMainCurrencies = () => {
    const state = snapshot.currencyAdmin;
    if (state.kind === 'main' && (state.status === 'confirm' || state.status === 'error'))
      publish({ ...snapshot, currencyAdmin: { ...state, status: 'choosing', message: null } });
  };
  /** Cancel, Close or OK on either sheet; not while the change is sent. */
  const closeCurrencyAdmin = () => {
    const state = snapshot.currencyAdmin;
    if (state.status === 'closed' || state.status === 'sending') return;
    currencyAdminRequest += 1;
    publish({ ...snapshot, currencyAdmin: closedCurrencyAdmin() });
  };
  /** The Currencies' Snackbar went, after its time or dismissed. */
  const dismissCurrencyAdminDone = () => {
    if (snapshot.currencyAdmin.done !== null)
      publish({ ...snapshot, currencyAdmin: { ...snapshot.currencyAdmin, done: null } });
  };
  /**
   * The Group's currencies read again from the server after a change, and shown: null when only
   * this phone's copy answered, or nothing did, or the Currencies closed meanwhile.
   */
  const readCurrenciesAgain = async (groupId: string, onPage: () => boolean) => {
    try {
      const answer = (await queryClient.fetchQuery({
        ...groupQueries.currenciesOptions(groupId),
        staleTime: 0,
      })) as Envelope;
      if (!onPage() || answer.source !== 'network') return null;
      const data = groupQueries.currenciesOf(answer.value);
      publish({
        ...snapshot,
        groupCurrencies: {
          groupId,
          status: 'ready',
          data,
          message: null,
          refreshedAt: answer.refreshedAt,
          restored: false,
        },
      });
      return data;
    } catch {
      return null;
    }
  };
  /**
   * Sends an admin's currency change through the Group settings write (#1305), once: the Group is
   * read again whatever the answer, then its currencies, so the screen shows the server's list.
   * Null once the Currencies closed or the session ended meanwhile.
   */
  const sendCurrencyChange = async (
    groupId: string,
    write: { path?: string; options: RequestOptions; outdated: string[] },
  ) => {
    const owner = generation,
      attempt = ++currencyAdminRequest;
    const onPage = () =>
      current(owner) &&
      attempt === currencyAdminRequest &&
      snapshot.screen === 'group' &&
      snapshot.currenciesOpenFor === groupId;
    publish({
      ...snapshot,
      currencyAdmin: { ...snapshot.currencyAdmin, status: 'sending', message: null },
    });
    currencySending = owner;
    const sent = await sendMemberWrite({ groupId, ...write }, owner, onPage, () =>
      publish({ ...snapshot, currencyAdmin: closedCurrencyAdmin() }),
    ).finally(() => {
      if (currencySending === owner) currencySending = null;
    });
    if (!sent) {
      if (
        current(owner) &&
        attempt === currencyAdminRequest &&
        latest().currencyAdmin.status === 'sending'
      )
        publish({ ...snapshot, currencyAdmin: closedCurrencyAdmin() });
      return null;
    }
    return { ...sent, onPage };
  };
  /** The server's own sentence for a refusal with this code, when it sent one. */
  const refusalSentence = (failure: unknown, code: string) =>
    failure instanceof RequestError && failure.code === code
      ? failure.serverMessage?.trim() || null
      : null;
  /**
   * Remove on the confirm (#1309): an admin removes an Extra currency nothing uses, sent once and
   * online. The list shown afterwards is the server's: its answer, or a read after a refusal. A
   * currency still in use, or the Main currency, is refused in the server's sentence and stays;
   * one no longer listed counts as removed already. A dropped request is reported and never sent
   * again; a reply lost on the way back counts as made only once the read shows it gone.
   */
  const removeCurrency = async () => {
    const state = snapshot.currencyAdmin,
      admin = currenciesAdmin();
    if (
      !admin ||
      state.kind !== 'remove' ||
      !state.code ||
      state.groupId !== admin.group.id ||
      (state.status !== 'confirm' && state.status !== 'error')
    )
      return;
    const groupId = admin.group.id,
      code = state.code;
    const sent = await sendCurrencyChange(groupId, {
      path: `${groupCurrenciesPath(groupId)}/${encodeURIComponent(code)}`,
      options: { method: 'DELETE' },
      // The Group, its currencies and its Activity.
      outdated: [`group:${groupId}`, `ledger:${groupId}`],
    });
    if (!sent) return;
    const { failure, answer, replyLost, lostAdminIn, onPage } = sent;
    let settings: ReturnType<typeof groupQueries.currenciesOf> | null = null;
    if (failure === null)
      try {
        // The server's answer is the Group's currencies as they are now: their read.
        settings = groupQueries.currenciesOf(answer);
        const verified = groupQueries.currenciesAnswered(groupId, answer);
        publish({
          ...snapshot,
          groupCurrencies: {
            groupId,
            status: 'ready',
            data: settings,
            message: null,
            refreshedAt: verified.refreshedAt,
            restored: false,
          },
        });
      } catch {
        // Removed; the read below shows it.
      }
    settings ??= await readCurrenciesAgain(groupId, onPage);
    if (!onPage()) return;
    const listed = settings?.extraCurrencies.some((extra) => extra.code === code);
    const done = (words: string) =>
      publish({ ...snapshot, currencyAdmin: closedCurrencyAdmin(words, groupId) });
    if (failure === null || (replyLost && settings && !listed))
      return done(currencyAdminWords.removed(code));
    // Not listed by the server any more: removed already, by another admin or an earlier tap.
    if (settings && !listed) return done(currencyAdminWords.alreadyRemoved(code));
    const latestState = latest().currencyAdmin;
    const refused = (message: string) =>
      publish({ ...snapshot, currencyAdmin: { ...latestState, status: 'refused', message } });
    if (lostAdminIn) return refused(noLongerAdmin(lostAdminIn));
    const sentence =
      refusalSentence(failure, 'CURRENCY_IN_USE') ?? refusalSentence(failure, 'CURRENCY_IS_MAIN');
    if (sentence) return refused(sentence);
    publish({
      ...snapshot,
      currencyAdmin: {
        ...latestState,
        status: 'error',
        message: replyLost
          ? currencyAdminWords.removeDropped(code, !!settings)
          : `${currencyAdminWords.removeFailed(code)} ${
              failure instanceof RequestError && [403, 404].includes(failure.status)
                ? 'Please try again.'
                : expenseFailureMessage(failure, 'Please try again.')
            }`,
      },
    });
  };
  /**
   * Change to … on the Main currency's confirm (#1309): the Group settings write (#1305) with the
   * new Main currency alone, sent once and online. The Group and its currencies are read again
   * whatever the answer, so the screen shows the server's Main currency, lock and Extra
   * currencies. Money recorded meanwhile is refused in the server's words; a currency the server
   * refuses as an Extra one is said at the choice; a dropped request is reported, never resent.
   */
  const changeMainCurrency = async () => {
    const state = snapshot.currencyAdmin,
      admin = currenciesAdmin();
    if (
      !admin ||
      state.kind !== 'main' ||
      !state.code ||
      state.groupId !== admin.group.id ||
      (state.status !== 'confirm' && state.status !== 'error') ||
      admin.settings.mainCurrency.locked
    )
      return;
    const groupId = admin.group.id,
      code = state.code;
    const sent = await sendCurrencyChange(groupId, {
      options: { method: 'PATCH', body: { defaultCurrency: code } },
      // The Group, its ledger reads in their currency, and its figures on Home and the list.
      outdated: [`group:${groupId}`, `ledger:${groupId}`, 'groups', 'home'],
    });
    if (!sent) return;
    const { failure, answer, reread, replyLost, lostAdminIn, onPage } = sent;
    let shown: MobileGroup | null = reread;
    if (failure === null && !reread)
      try {
        // The server's answer stands as the Group's read when the read after it couldn't land.
        shown = parseGroup(answer);
        const verified = groupQueries.groupAnswered(groupId, answer);
        publish({
          ...snapshot,
          detail: { ...snapshot.detail, data: shown, refreshedAt: verified.refreshedAt },
        });
      } catch {
        // Changed; the next read shows it.
      }
    const settings = await readCurrenciesAgain(groupId, onPage);
    if (!onPage()) return;
    const made =
      failure === null ||
      (replyLost && (settings?.mainCurrency.code ?? shown?.defaultCurrency) === code);
    if (made) {
      publish({
        ...snapshot,
        currencyAdmin: closedCurrencyAdmin(currencyAdminWords.mainChanged(code), groupId),
      });
      return;
    }
    const latestState = latest().currencyAdmin;
    const locked = refusalSentence(failure, 'CURRENCY_LOCKED');
    if (lostAdminIn || locked) {
      publish({
        ...snapshot,
        currencyAdmin: {
          ...latestState,
          status: 'refused',
          message: lostAdminIn ? noLongerAdmin(lostAdminIn) : locked,
        },
      });
      return;
    }
    publish({
      ...snapshot,
      currencyAdmin: {
        ...latestState,
        status: 'error',
        message:
          refusalSentence(failure, 'INVALID_GROUP_CURRENCIES') ??
          (replyLost
            ? currencyAdminWords.mainDropped(code, !!settings)
            : `${currencyAdminWords.mainFailed(code)} ${
                failure instanceof RequestError && [403, 404].includes(failure.status)
                  ? 'Please try again.'
                  : expenseFailureMessage(failure, 'Please try again.')
              }`),
      },
    });
  };
  const openHeaderSettings = () => {
    const group = snapshot.detail.data;
    if (!headerScenesEnabled() || snapshot.screen !== 'group' || !group) return;
    const header = readGroupHeader(group.header);
    publish({
      ...snapshot,
      headerSettings: {
        groupId: group.id,
        saved: header,
        draft: { ...header },
        status: 'editing',
        message: null,
      },
    });
  };
  const closeHeaderSettings = () => {
    if (snapshot.headerSettings?.status !== 'saving')
      publish({ ...snapshot, headerSettings: null });
  };
  const chooseHeader = (change: Partial<GroupHeader>) => {
    const state = snapshot.headerSettings;
    if (!state || state.status === 'saving') return;
    const draft = groupHeaderSchema.parse({ ...state.draft, ...change });
    publish({ ...snapshot, headerSettings: { ...state, draft, status: 'editing', message: null } });
  };
  const saveHeader = async () => {
    const state = snapshot.headerSettings;
    if (
      !state ||
      state.status === 'saving' ||
      !headerChanged(state) ||
      snapshot.auth.status !== 'authenticated'
    )
      return false;
    if (snapshot.offline.active) {
      publish({
        ...snapshot,
        headerSettings: {
          ...state,
          status: 'error',
          message: 'Changing the header needs a connection. Your choices have not been saved.',
        },
      });
      return false;
    }
    const owner = generation;
    publish({ ...snapshot, headerSettings: { ...state, status: 'saving', message: null } });
    try {
      await request(`/api/groups/${state.groupId}/header`, owner, {
        method: 'PATCH',
        body: state.draft,
      });
      if (!current(owner)) return false;
      invalidateReads(`group:${state.groupId}`);
      if (snapshot.headerSettings?.groupId !== state.groupId) return true;
      publish({
        ...snapshot,
        headerSettings: {
          ...state,
          saved: state.draft,
          status: 'editing',
          message: 'Header saved for everyone in this Group.',
        },
      });
      await refresh();
      return true;
    } catch (error) {
      if (!current(owner) || error instanceof Superseded) return false;
      if (error instanceof RequestError && error.code === 'FORBIDDEN') {
        invalidateReads(`group:${state.groupId}`);
        await refresh();
      }
      if (!current(owner) || snapshot.headerSettings?.groupId !== state.groupId) return false;
      publish({
        ...snapshot,
        headerSettings: {
          ...state,
          status: 'error',
          message:
            error instanceof RequestError && error.code === 'HEADER_SCENES_DISABLED'
              ? 'Header scenes are unavailable here. Your choices have not been saved.'
              : 'Your header was not saved. ' + expenseFailureMessage(error, 'Please try again.'),
        },
      });
      return false;
    }
  };

  const closeCurrencies = () => {
    // Held while an admin's currency change is sent (#1309).
    if (snapshot.currencyAdmin.status === 'sending') return;
    if (snapshot.currenciesOpenFor) publish({ ...snapshot, currenciesOpenFor: null });
  };

  /** A Group's Tags, a screen over its view: opened from the Group's options. */
  const openTags = (groupId: string) => {
    if (snapshot.screen === 'group' && snapshot.detail.id === groupId)
      publish({ ...snapshot, tagsOpenFor: groupId });
  };
  const closeTags = () => {
    if (snapshot.tagsOpenFor) publish({ ...snapshot, tagsOpenFor: null });
  };

  const manageTags = (groupId: string) => {
    const owner = generation;
    let client: ReturnType<typeof groupTags> | undefined;
    return tagManager({
      client: () => (client ??= groupTags(groupId)),
      groupId,
      current: () => current(owner),
      read: () => snapshot.tagManager,
      publish: (value) => publish({ ...snapshot, tagManager: value }),
    });
  };
  const tagOwners = new Map<string, object>();
  const tagFlights = new Map<string, { active: boolean }>();
  /** Notes whether a Tag change kept for a Group is still unresolved, as it is read or stored. */
  const noteTagRecord = (groupId: string, record: unknown) => {
    if (unresolvedTagRecord(record)) unconfirmedTags.add(groupId);
    else unconfirmedTags.delete(groupId);
  };
  const groupTags = (groupId: string) => {
    objectId.parse(groupId);
    const owner = generation;
    const lease = accountStorage();
    const storage = dependencies.tagRequests;
    if (!lease || !storage)
      throw new Error('Tag recovery storage is unavailable. Restart to try again.');
    const token = tagOwners.get(groupId) ?? {};
    tagOwners.set(groupId, token);
    const busy = tagFlights.get(groupId) ?? { active: false };
    tagFlights.set(groupId, busy);
    const ensure = () => {
      assertCurrent(owner);
      if (tagOwners.get(groupId) !== token || financialCleanup.blocked(lease.accountId, groupId))
        throw new Superseded();
    };
    const online = () => {
      ensure();
      if (snapshot.offline.active || !onlineManager.isOnline())
        throw new Error('Tag changes need a connection. Connect, then check or retry explicitly.');
    };
    const path = tagActionsPath(groupId);
    /** `send` sends it: as it is, or as a display read, which checks the session first offline. */
    const tagRequest = async (target: string, options?: RequestOptions, send = request) => {
      try {
        return await send(target, owner, options);
      } catch (error) {
        if (!(error instanceof RequestError) || error.status !== 403 || error.code !== null)
          throw error;
        // A Tag-role refusal with an unreadable body says nothing about Group membership.
        // Ask the Group itself, bypassing display freshness; its denial performs normal cleanup.
        try {
          const group = parseGroup(await request(`/api/groups/${groupId}`, owner));
          ensure();
          if (
            group.id !== groupId ||
            !group.members.some((member) => member.user.id === lease.accountId)
          ) {
            await forgetGroup(groupId, 403, owner);
            throw new Superseded();
          }
        } catch (membershipError) {
          if (
            membershipError instanceof Superseded ||
            (membershipError instanceof RequestError && [403, 404].includes(membershipError.status))
          )
            throw membershipError;
          // A failed membership check preserves the Group until access can be established.
        }
        throw new RequestError(
          'Tag permissions could not be confirmed. Your Group information is kept; refresh Tags to check again.',
          403,
          'TAG_PERMISSION_UNCONFIRMED',
        );
      }
    };
    const at = account();
    const queryKey = tagActionsKey(at, groupId);
    const options = {
      queryKey,
      // One of the Group's saved reads (#638): saved as its row, retired with its other rows, and
      // offline answered from that row with its own time. Read as every view reads, with the
      // session checked first while offline.
      queryFn: groupQueries.tagsQuery((signal) => {
        ensure();
        return tagRequest(path, { signal }, (target, by, sent) =>
          session.read(target, by, sent?.signal),
        );
      }),
      // A saved copy is never fresh, and neither is a read of them: each open reads them again.
      staleTime: STALE,
      retry: false,
      networkMode: 'always' as const,
      refetchOnReconnect: 'always' as const,
      refetchOnWindowFocus: 'always' as const,
    };
    const client = tagManagement({
      current: ensure,
      online,
      busy,
      key: () => {
        if (!dependencies.newSubmissionKey) throw new Error('Tag recovery is unavailable.');
        return dependencies.newSubmissionKey();
      },
      load: () =>
        lease.write(async () => {
          ensure();
          const record = await storage.load(lease.accountId, groupId);
          noteTagRecord(groupId, record);
          return record;
        }),
      // Noted before the write: a Tags read answering meanwhile is never kept (#638).
      save: (record) =>
        lease.write(() => {
          ensure();
          noteTagRecord(groupId, record);
          return storage.save(lease.accountId, groupId, record);
        }),
      remove: () =>
        lease.write(async () => {
          ensure();
          await storage.remove(lease.accountId, groupId);
          noteTagRecord(groupId, null);
        }),
      read: async () => {
        const owns = queryOwner(queryClient, queryKey);
        const value = await queryClient.fetchQuery(options);
        ensure();
        if (!owns()) throw new Superseded();
        return value;
      },
      check: (requestId) => tagRequest(tagActionCheckPath(groupId, requestId)),
      send: (command) =>
        retirement.tag(groupId, owner, lease, { current: ensure, online }, () =>
          tagRequest(path, { method: 'POST', body: command }),
        ),
    });
    return {
      ...client,
      watch(onSnapshot: (shown: TagRead) => void, onError: (error: unknown) => void) {
        const observer = new QueryObserver(queryClient, options);
        const rebind = () => {
          try {
            ensure();
            observer.setOptions(options);
          } catch {
            stop();
          }
        };
        const unsubscribe = observer.subscribe((result) => {
          try {
            ensure();
            if (result.error) onError(result.error);
            else if (result.data) onSnapshot(tagRead(result.data));
          } catch (error) {
            onError(error);
          }
        });
        const stop = () => {
          unsubscribe();
          observer.destroy();
          observerRebinders.delete(rebind);
        };
        observerRebinders.add(rebind);
        return stop;
      },
    };
  };

  let reviewRun: ReturnType<typeof createReviewRun> | null = null;
  const sharedDrafts = (groupId: string) => {
    const owner = generation;
    const lease = accountStorage();
    const storage = dependencies.draftRequests;
    if (!lease || !storage) throw new Error('Draft request storage unavailable.');
    const ensure = () => {
      assertCurrent(owner);
      if (snapshot.offline.active || !onlineManager.isOnline())
        throw new Error('Connect to use the items in your account.');
    };
    const client = draftCollectionClient(
      groupId,
      async (path, init) => {
        ensure();
        const options: RequestOptions = {
          method: (init?.method ?? 'GET') as RequestOptions['method'],
          serializedBody: init?.body,
          idempotencyKey: init?.headers?.['Idempotency-Key'],
          ...(init?.headers?.['X-Splitbook-Revision']
            ? { revision: Number(init.headers['X-Splitbook-Revision']) }
            : {}),
        };
        try {
          const result = await (path.endsWith('/save')
            ? ledgerWrite(groupId, path, owner, options)
            : request(path, owner, options));
          return result;
        } catch (error) {
          if (
            error instanceof RequestError &&
            error.serverMessage &&
            ([
              'DRAFT_GROUP_LIMIT',
              'STALE_REVISION',
              'REVISION_REQUIRED',
              'IDEMPOTENCY_CONFLICT',
            ].includes(error.code ?? '') ||
              // A save Splitbook couldn't confirm says so in a save's words (#861).
              (path.endsWith('/save') && error.code === 'DRAFT_UNCONFIRMED'))
          )
            throw new RequestError(error.serverMessage, error.status, error.code);
          throw error;
        }
      },
      {
        load: async () => {
          const value = await lease.write(() => storage.load(lease.accountId, groupId));
          return typeof value === 'string' ? value : null;
        },
        save: async (value) => {
          ensure();
          await lease.write(() => storage.save(lease.accountId, groupId, value));
        },
        clear: async () => {
          await lease.write(() => storage.remove(lease.accountId, groupId));
        },
      },
      () => dependencies.newSubmissionKey!(),
      async (source) => {
        const local = dependencies.expenseDrafts;
        if (!local) throw new Error('Local recovery storage unavailable');
        return lease.write(async () => {
          const stored = await local.load(lease.accountId, groupId);
          if (!stored) return;
          const record = parseStoredExpenseDraft(stored, lease.accountId, groupId);
          if (typeof source !== 'string') throw new Error('Local recovery source unavailable.');
          if (
            record.attempt ||
            record.mutation ||
            !sameExpenseDraft(record.draft, JSON.parse(source))
          )
            return { localDraftRetained: true as const };
          await local.remove(lease.accountId, groupId);
        });
      },
    );
    return {
      ...client,
      expense: async (id: string) => {
        ensure();
        return parseExpenseRecord(
          await expenseQueries.recordOf(groupId, id, owner, () => current(owner)),
          groupId,
          id,
        );
      },
      context: async () => {
        ensure();
        return parseExpenseContext(await request(`/api/groups/${groupId}`, owner));
      },
    };
  };
  /**
   * To review read again, with the open Group's items: an item saved or deleted elsewhere then
   * closes its editor there (#436).
   */
  const refreshToReview = async () => {
    const { groupId } = snapshot.sharedDraftCollection;
    await Promise.all([
      toReviewQueries.refresh(),
      groupId && snapshot.auth.user && !snapshot.offline.active && onlineManager.isOnline()
        ? refetchDraftCollection(queryClient, account(), groupId)
        : undefined,
    ]);
  };
  const draftCollection = (groupId: string) => {
    const owner = generation;
    return sharedDraftCollection({
      client: sharedDrafts(groupId),
      queryClient,
      groupId,
      ...account(),
      current: () => current(owner),
      online: () => !snapshot.offline.active && onlineManager.isOnline(),
      now,
      changed: () => toReviewQueries.refresh(),
      // A Group read retired, as adding a currency retires it, reads its items and context again.
      rebindWith: (rebind) => {
        observerRebinders.add(rebind);
        return () => observerRebinders.delete(rebind);
      },
      read: () => snapshot.sharedDraftCollection,
      publish: (value) => publish({ ...snapshot, sharedDraftCollection: value }),
    });
  };
  /** The guided review, from the item the member tapped, when they tapped one (#435). */
  const startReviewRun = async (groupId?: string, firstDraftId?: string) => {
    if (
      !persistentDrafts ||
      snapshot.auth.status !== 'authenticated' ||
      snapshot.offline.active ||
      !onlineManager.isOnline() ||
      snapshot.sharedDraftCollection.busy ||
      snapshot.toReview.run
    )
      return;
    const model = mobileToReview(snapshot, now(), groupId);
    const items = model.groups.flatMap((group) =>
      group.items.flatMap((item) =>
        item.accountItem
          ? [
              {
                groupId: group.groupId,
                groupName: group.groupName,
                currency: group.currency,
                category: group.category,
                item: item.accountItem,
              },
            ]
          : [],
      ),
    );
    if (!items.length) return;
    const tapped = items.findIndex((entry) => entry.item.draft.id === firstDraftId);
    if (tapped > 0) items.unshift(...items.splice(tapped, 1));
    const owner = generation,
      view = route;
    const machine = createReviewRun({
      read: () => snapshot.toReview.run,
      publish: (run) => publish({ ...snapshot, toReview: { ...snapshot.toReview, run } }),
      current: () =>
        current(owner) && route === view && reviewRun === machine && !!snapshot.toReview.run,
      online: () => !snapshot.offline.active && onlineManager.isOnline(),
      client: sharedDrafts,
      refresh: refreshToReview,
      timer: dependencies.timer,
    });
    reviewRun = machine;
    publish({
      ...snapshot,
      toReview: {
        ...snapshot.toReview,
        run: {
          items,
          index: 0,
          outcomes: [],
          context: null,
          busy: false,
          editing: false,
          unkept: null,
          pending: false,
          acknowledged: false,
          deletePrompt: false,
          message: null,
          changed: null,
          matches: [],
          allocation: null,
        },
      },
    });
    await machine.start();
  };
  const closeReviewRun = async () => {
    const closing = reviewRun;
    const unkept = snapshot.toReview.run?.unkept;
    // What is typed is saved first, and a typed save under way ends. Offline, what is typed is
    // kept for Keep my changes, and a save under way isn't waited for (#1289).
    if (!snapshot.offline.active && onlineManager.isOnline()) await reviewRun?.finishEditing();
    else reviewRun?.keepUnsent();
    if (closing !== reviewRun) return;
    // Typing this close couldn't keep stays on screen; the screen asks before leaving it.
    if (!unkept && snapshot.toReview.run?.unkept) return;
    reviewRun = null;
    publish({ ...snapshot, toReview: { ...snapshot.toReview, run: null } });
  };
  const openToReview = async (groupId: string) => {
    if (!persistentDrafts || snapshot.auth.status !== 'authenticated') return;
    const owner = generation;
    await openGroup(groupId);
    if (!current(owner) || snapshot.detail.id !== groupId || snapshot.detail.status === 'denied')
      return;
    publish({ ...snapshot, toReview: { ...snapshot.toReview, groupId } });
    await toReviewQueries.refresh();
  };
  const closeToReview = () => {
    if (!snapshot.sharedDraftCollection.busy)
      publish({ ...snapshot, toReview: { ...snapshot.toReview, groupId: null } });
  };
  const cancelExpenseClose = () =>
    publish({ ...snapshot, expense: { ...snapshot.expense, closePrompt: false } });
  const deleteExpenseAndClose = async () => {
    const editor = snapshot.expense;
    if (
      !editor.closePrompt ||
      editor.attempt ||
      editor.mutation ||
      editor.finishLaterPending ||
      editor.draft?.original
    )
      return;
    const lease = accountStorage();
    if (!lease || !editor.groupId || !dependencies.expenseDrafts || expenseNavigationBlocked())
      return;
    const owner = generation,
      view = route;
    const showing = () => current(owner) && route === view;
    publish({ ...snapshot, expense: { ...editor, status: 'saving' } });
    try {
      if (!(await draftWritten()) || !showing()) {
        if (showing())
          publish({ ...snapshot, expense: { ...snapshot.expense, status: editor.status } });
        return;
      }
      await lease.write(() => dependencies.expenseDrafts!.remove(lease.accountId, editor.groupId!));
      if (!showing()) return;
      publish({
        ...snapshot,
        expense: { ...snapshot.expense, status: editor.status, draft: null, closePrompt: false },
      });
      await closeExpense(true);
    } catch {
      if (showing())
        publish({
          ...snapshot,
          expense: {
            ...snapshot.expense,
            status: editor.status,
            message: 'Could not delete this item. Try again.',
          },
        });
    }
  };
  const keepExpenseAsSharedDraft = async () => {
    const editor = snapshot.expense;
    if (
      !persistentDrafts ||
      !editor.draft ||
      editor.draft.original ||
      editor.mutation ||
      !editor.groupId ||
      editor.status === 'saving'
    )
      return;
    // Resolve an earlier financial submission before any account upload, using its exact
    // identity. Offline keeps that same recovery; reconnect never sends it.
    const keepOnPhone = snapshot.offline.active || !onlineManager.isOnline();
    if (editor.attempt && !keepOnPhone) return saveExpense();
    const uploadOwner = generation;
    const view = route;
    const showing = () => current(uploadOwner) && view === route;
    // Claim the action before the first await. Another tap or Save cannot start alongside it.
    publish({
      ...snapshot,
      expense: { ...editor, closePrompt: false, status: 'saving', message: null },
    });
    if (!(await draftWritten()) || !showing()) {
      if (showing())
        publish({ ...snapshot, expense: { ...snapshot.expense, status: editor.status } });
      return;
    }
    if (keepOnPhone || snapshot.offline.active || !onlineManager.isOnline()) {
      const lease = accountStorage();
      try {
        if (!lease || !dependencies.expenseDrafts) throw new Error('Recovery unavailable');
        // An explicit Finish later keeps even a blank, incomplete form. Null baseline marks
        // it as deliberately retained, while all entries and immutable submissions stay intact.
        await lease.write(() =>
          dependencies.expenseDrafts!.save(lease.accountId, editor.groupId!, {
            version: 1,
            accountId: lease.accountId,
            groupId: editor.groupId,
            draft: editor.draft,
            blank: null,
            attempt: editor.attempt,
            attemptRejected: editor.attemptRejected,
            mutation: editor.mutation,
          }),
        );
        if (!showing()) return;
        publish({
          ...snapshot,
          expense: { ...snapshot.expense, status: editor.status, blank: null },
        });
        await closeExpense(true);
        if (
          !current(uploadOwner) ||
          snapshot.screen !== 'group' ||
          snapshot.detail.id !== editor.groupId
        )
          return;
        publish({
          ...snapshot,
          snackbar: {
            groupId: editor.groupId,
            viewMonth: null,
            viewToReview: true,
            message: finishLaterOffline,
          },
        });
        await toReviewQueries.refresh();
      } catch {
        if (showing())
          publish({
            ...snapshot,
            expense: {
              ...snapshot.expense,
              status: editor.status,
              message: 'Could not keep this item on this phone. Keep editing and try again.',
            },
          });
      }
      return;
    }
    try {
      const d = editor.draft;
      const client = sharedDrafts(editor.groupId);
      const pending = await client.pending();
      if (pending) {
        const retained = JSON.parse(pending);
        if (
          retained.path !== `/api/groups/${editor.groupId}/drafts` ||
          retained.source === undefined
        )
          throw new Error('Check the earlier save in To review before keeping this item.');
        const result = await client.retry();
        if (!showing()) return;
        if (result?.kind !== 'create') throw new Error('Could not confirm the item. Check again.');
        if (result.localDraftRetained) {
          publish({
            ...snapshot,
            expense: {
              ...snapshot.expense,
              status: 'editing',
              finishLaterPending: false,
              message:
                'The earlier version is in To review. Your newer changes are still on this phone.',
            },
          });
          await toReviewQueries.refresh();
          return;
        }
      } else await client.create(draftForExpenseEntry(d), JSON.stringify(d));
      if (!current(uploadOwner) || route !== view) return;
      // The confirmed upload completed this editor; it must not remain a saving task on Group.
      publish({ ...snapshot, expense: emptyExpenseEditor() });
      await openGroup(editor.groupId);
      if (
        !current(uploadOwner) ||
        snapshot.screen !== 'group' ||
        snapshot.detail.id !== editor.groupId
      )
        return;
      publish({
        ...snapshot,
        snackbar: {
          groupId: editor.groupId,
          message: 'Kept in To review',
          viewMonth: null,
          viewToReview: true,
        },
      });
      await toReviewQueries.refresh();
    } catch (error) {
      if (!current(uploadOwner) || route !== view) return;
      const limit = error instanceof RequestError && error.code === 'DRAFT_GROUP_LIMIT';
      const pending = await sharedDrafts(editor.groupId)
        .pending()
        .then(Boolean)
        .catch(() => true);
      if (!showing()) return;
      publish({
        ...snapshot,
        expense: {
          ...snapshot.expense,
          status: 'editing',
          finishLaterPending: pending,
          finishLaterLimit: limit,
          message: limit
            ? DRAFT_GROUP_LIMIT_MESSAGE
            : pending
              ? 'We could not confirm it. Your item is kept on this phone. Check again.'
              : 'Could not keep this item in To review. Your item is still on this phone. Try again.',
        },
      });
    }
  };

  let widgetRestore: Promise<void> | null = null;
  let widgetOpens = 0;
  const navigateWidget = async (target: WidgetTarget, owns: () => boolean) => {
    if (snapshot.widgetPicker && target !== 'choose-group')
      publish({ ...snapshot, widgetPicker: false });
    if (typeof target !== 'string' && target.kind === 'setup') {
      await dependencies.widgets?.openSetup?.(target.widgetId);
      return;
    }
    if (snapshot.auth.status !== 'authenticated') return;
    if (typeof target !== 'string') {
      if (target.kind === 'expense' || target.kind === 'expense-tag') {
        await openExpense(target.groupId);
        const editor = snapshot.expense;
        if (
          target.kind === 'expense-tag' &&
          owns() &&
          snapshot.screen === 'expense' &&
          editor.groupId === target.groupId &&
          editor.status === 'editing' &&
          editor.draft &&
          editor.blank &&
          !editor.attempt &&
          !editor.mutation &&
          !expenseDraftChanged(editor.draft, editor.blank) &&
          !expenseTagPending(editor, snapshot.offline.active) &&
          editor.context?.tags.some(
            (tag) => tag.id === target.tagId && !tag.isArchived && !tag.isDeleted,
          )
        )
          publish({
            ...snapshot,
            expense: {
              ...editor,
              draft: { ...editor.draft, tagId: target.tagId },
              blank: { ...editor.blank, tagId: target.tagId },
            },
          });
      } else {
        await openGroup(
          target.groupId,
          false,
          target.kind === 'expenses' ? 'expenses' : 'balances',
        );
        if (!owns() || heldTaskProtected()) return;
        if (
          target.kind === 'record-payment' &&
          snapshot.detail.status === 'ready' &&
          snapshot.detail.data?.id === target.groupId &&
          !snapshot.detail.data.isArchived
        )
          await openSettlements(target.groupId, null, true);
        if (
          target.kind === 'settle' &&
          target.payment &&
          snapshot.detail.data?.id === target.groupId &&
          [target.payment.from, target.payment.to].includes(snapshot.auth.user!.id)
        )
          await openRecordPayment(target.payment.from, target.payment.to, target.payment.currency);
      }
      return;
    }
    if (target === 'choose-group') {
      await showHome();
      if (snapshot.auth.status === 'authenticated') publish({ ...snapshot, widgetPicker: true });
      return;
    }
    // To review is Home's first card. Returning Home exposes it without a new screen.
    if (target === 'create-group') {
      startCreate();
      return;
    }
    await showHome();
    if (!owns() || heldTaskProtected()) return;
    publish({
      ...snapshot,
      widgetOpen: {
        target: target === 'review' && !persistentDrafts ? 'home' : target,
        sequence: ++widgetOpens,
      },
    });
    if (target === 'review' && persistentDrafts) await toReviewQueries.refresh();
  };
  /**
   * Spending, from the Home card (#1275): this Month on today, while the switch is on. It pages
   * through the twelve Months, a day at a time chosen in the Month shown (#1276).
   */
  const openSpending = () => {
    if (snapshot.auth.status !== 'authenticated' || !spendingOn()) return;
    navigate({
      screen: 'spending',
      month: spendingQueries.currentMonth(),
      day: spendingQueries.today(),
      currency: null,
    });
  };
  /** Another of the twelve Months: this Month opens on today, the others on no day. */
  const showSpendingMonth = (month: string) => {
    if (route.screen !== 'spending' || !spendingQueries.months().includes(month)) return;
    const current = month === spendingQueries.currentMonth();
    navigate({ ...route, month, day: current ? spendingQueries.today() : null });
  };
  /** A day of the Month shown, up to today. */
  const chooseSpendingDay = (day: string) => {
    if (
      route.screen !== 'spending' ||
      !day.startsWith(`${route.month}-`) ||
      day > spendingQueries.today()
    )
      return;
    navigate({ ...route, day });
  };
  const chooseSpendingCurrency = (currency: string) => {
    if (route.screen !== 'spending') return;
    navigate({ ...route, currency });
  };
  const closeWidgetPicker = () => publish({ ...snapshot, widgetPicker: false });
  const chooseWidgetGroup = async (id: string) => {
    if (
      snapshot.auth.status !== 'authenticated' ||
      !snapshot.widgetPicker ||
      !snapshot.groups.data.some((g) => g.id === id && !g.isArchived)
    )
      return;
    closeWidgetPicker();
    await openExpense(id);
  };
  const openWidget = (target: WidgetTarget) => heldUpdate.accept({ source: 'widget', target });
  return {
    closeWidgetPicker,
    chooseWidgetGroup,
    openWidget,
    startReviewRun,
    closeReviewRun,
    reviewRun: () => reviewRun,
    reviewNow: now,
    openToReview,
    closeToReview,
    toReviewModel: (groupId?: string) => mobileToReview(snapshot, now(), groupId),
    refreshToReview,
    openTags,
    closeTags,
    addGroupCurrency,
    openHeaderSettings,
    closeHeaderSettings,
    chooseHeader,
    saveHeader,
    openCurrencies,
    closeCurrencies,
    manageTags,
    groupTags,
    keepExpenseAsSharedDraft,
    cancelExpenseClose,
    deleteExpenseAndClose,
    draftCollection,
    sharedDrafts,
    openActivity,
    selectDestination,
    selectActivity,
    openActivityEvent,
    closeActivityDetail,
    refreshActivity,
    loadMoreActivity,
    loadNewerActivity,
    refreshExpenseHistory,
    loadOlderExpenseHistory,
    loadNewerExpenseHistory,
    reviewExpenseDeletion,
    cancelExpenseDeletion,
    deleteExpense: () => saveExpenseEdit('delete'),
    reconcileExpense,
    reviewLatestExpense,
    acceptCurrentExpense,
    editExpense,
    discardExpenseDraft,
    discardUnconfirmedExpense,
    resumeKeptDraft,
    discardKeptDraft,
    saveExpense,
    openExpense: (
      groupId: string,
      expenseId?: string,
      origin?: { scrollY?: number; anchor?: ScrollAnchor },
    ) => openExpense(groupId, expenseId, origin),
    closeExpense,
    viewSnackbarMonth,
    viewRecordMonth,
    dismissSnackbar,
    resumeExpenseDraft,
    updateExpenseDraft,
    touchExpenseField,
    restore: (quiet = false) => {
      const reading = restore(quiet);
      widgetRestore = reading;
      void reading.finally(() => {
        if (widgetRestore === reading) widgetRestore = null;
      });
      return reading;
    },
    signIn,
    signInWithGoogle,
    startCreate,
    /** Settles once New Group's read of the preferred currency has (#1306). */
    preferredCurrencySettled: () => preferredCurrencyRead,
    openSettings,
    receiveNotification,
    tapNotification,
    consumeHeldNotificationNotice: consumeHeldUpdateNotice,
    dismissPendingNotification: dismissHeldUpdate,
    openPendingNotification: openHeldUpdate,
    refreshNotifications: async () => {
      await notifications.read();
    },
    enableNotifications: notifications.enable,
    disableNotifications: notifications.disable,
    setNotificationCategory: notifications.category,
    retryNotifications: notifications.retry,
    openNotificationSettings: notifications.openSettings,
    openAssistants,
    openProfile,
    retryProfile: () => (route.screen === 'profile' ? profileData.read() : Promise.resolve()),
    editProfile: (patch: Partial<ProfileDraft>) => profileData.edit(patch),
    saveProfile,
    keepEditingProfile: () => profileData.keepEditing(),
    discardProfile,
    dismissProfileSnackbar: () => profileData.dismiss(),
    /**
     * Who To review's words name (#1292): the Connected assistants read online, or this phone's
     * Saved copy of them offline, with no request.
     */
    readReviewAssistants: () =>
      snapshot.offline.active || !onlineManager.isOnline()
        ? assistantsData.restore()
        : assistantsData.read(),
    askDisconnectAssistant: (id: string) => assistantsData.ask(id),
    cancelDisconnectAssistant: () => assistantsData.cancel(),
    disconnectAssistant: () => assistantsData.disconnect(),
    dismissAssistantsSnackbar: () => assistantsData.dismiss(),
    openMembers,
    closeMembers,
    reviewLeaveGroup,
    cancelLeaveGroup,
    leaveGroup,
    changeMemberRole,
    noteMemberGone,
    dismissMemberRoleDone,
    openGroupEdit,
    changeGroupEdit,
    closeGroupEdit,
    keepEditingGroup,
    discardGroupEdit,
    dismissGroupEditDone,
    saveGroupEdit,
    reviewRemoveCurrency,
    openMainCurrencyChange,
    chooseMainCurrency,
    backToMainCurrencies,
    closeCurrencyAdmin,
    dismissCurrencyAdminDone,
    removeCurrency,
    changeMainCurrency,
    reviewRemoveMember,
    cancelRemoveMember,
    removeMember,
    showRemovalBalances,
    reviewStepDown,
    cancelStepDown,
    stepDown,
    showLeaveCheck,
    reviewArchiveGroup: groupArchive.review,
    cancelArchiveGroup: groupArchive.cancel,
    archiveGroup: groupArchive.archive,
    showArchiveCheck: groupArchive.showCheck,
    accountStorage,
    openSettlements,
    openRecordPayment,
    openPendingPayment,
    retrySettlementCheck,
    closeSettlement,
    discardUnconfirmedSettlement,
    selectSettlement,
    updateSettlement,
    recordSettlement,
    acknowledgeSettlement,
    choosePaidCurrency,
    editCrossCurrency,
    restoreSuggestedRate,
    selectSettleAll,
    openSettleAll,
    editBatchRate,
    restoreBatchRate,
    touchSettlementField,
    updateCreation,
    touchCreationField,
    createGroup,
    loadInviteLink,
    openInvite,
    closeInvite,
    startInviteByEmail,
    changeInviteEmail,
    sendInvitation,
    reviewNewInviteLink,
    makeNewInviteLink,
    dismissInviteDone,
    answerInvitation,
    openJoinedGroup,
    dismissInvitationDone: () => homeInvitations.dismissDone(),
    openInvitation,
    joinInvitation,
    retryInvitation,
    invitationSignIn,
    openInvitationGroup,
    cancelInvitation,
    checkCreatedGroups,
    resumeCreationAfterCheck,
    discardCreation,
    openGroup,
    back,
    refresh,
    refreshHome,
    /** Retry on the Spending card: this Month, read again now (#1275). */
    refreshSpending: () => spendingQueries.refresh(),
    openSpending,
    showSpendingMonth,
    chooseSpendingDay,
    chooseSpendingCurrency,
    refreshExpenses,
    refreshBalances,
    selectMonth,
    chooseTripCurrency,
    loadMoreExpenses,
    loadNewerExpenses,
    signOut,
    continueSignedOut,
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => {
      stopTokenChanges?.();
      invalidate();
      disconnect();
      listeners.clear();
      cleanHome({ status: 'signed-out', user: null, message: null });
    },
  };
}

export type MobileController = ReturnType<typeof createMobileController>;
