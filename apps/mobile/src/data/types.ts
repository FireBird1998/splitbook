import type { MemberRole } from '@splitbook/shared/types';
import type { GroupHeader } from '@splitbook/shared/group-header';
import type { TagManagerState } from './tag-manager';
import type { AssistantsState } from './assistants';
import type { ToReviewState } from './to-review';
import type { SharedDraftCollectionState } from './shared-draft-collection';
import type { OfflineIdentityStore } from './offline-cache';
import type { ActivityState } from './activity';
import type { AccountGroupRecordStore } from './account-record-storage';
import type { SavedQueryRecords } from './saved-copy-budget';
import type { PendingPayment, SettlementState } from './settlement';
import type { ExpenseDraftStore, ExpenseEditor } from './expense-draft';
import type { GroupValidation } from './group-draft';
import type { GroupCategory } from '@splitbook/shared/types';
import type { GroupCurrencySettings } from '@splitbook/shared/group-currency-settings';
import type { TripSummaryRead } from '@splitbook/shared/trip-summary-read';

/** A development persona the local backend seeds. */
export type PersonaId = 'alex' | 'sam' | 'priya';
/** A way to sign in: a development persona, or Google for the invited beta. */
export type SignInOption = PersonaId | 'google';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

/** A Group's member: their email only reaches the Group's admin, and each member their own (#517). */
export interface GroupMemberUser {
  id: string;
  name: string;
  email: string | null;
  image: string | null;
}

export interface MobileGroup {
  header?: GroupHeader;
  id: string;
  name: string;
  description: string;
  category: GroupCategory;
  /** The main currency. */
  defaultCurrency: string;
  /** The Group's extra currencies, which an Expense may also be in (#710, #720). */
  alternateCurrencies: string[];
  /** The member's latest Expense's currency in this Group, where a new Expense starts (#720). */
  latestExpenseCurrency: string | null;
  /** Set when the server says it was archived: the app treats it as a Group it lost (#578). */
  isArchived?: true;
  members: Array<{
    user: GroupMemberUser;
    role: 'admin' | 'member';
    joinedAt: Date;
  }>;
  startDate: Date | null;
  endDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error' | 'denied';

export interface FinancialPerson {
  id: string | null;
  name: string;
  image: string | null;
}

export interface HomeCurrencyBalance {
  currency: string;
  youOwe: number;
  youAreOwed: number;
}

/**
 * `status` describes the latest request; `data` stays while the same authorized
 * view refreshes. `refreshedAt` is when that data was last read successfully.
 */
export interface ReadFreshness {
  refreshedAt: number | null;
  /** Retained after a ledger change, such as recurring materialization, and not yet re-read. */
  stale: boolean;
}

/** The member's balance in one of a Group's currencies: negative owes, positive is owed. */
export interface HomeGroupBalance {
  currency: string;
  balance: number;
}

export interface HomeFinancialState extends ReadFreshness {
  status: LoadStatus;
  data: HomeCurrencyBalance[] | null;
  /**
   * From the same response, by Group id: the currencies the member isn't settled in. An empty
   * list is settled up; a Group without an entry is unknown.
   */
  byGroup: Record<string, HomeGroupBalance[]>;
  message: string | null;
  /**
   * The figures shown are this device's saved copy, restored with their own time (ADR 0006,
   * AMEND-2), not an answer the server gave in this session: they say "Saved", never "Updated"
   * (#332). Unset is the same as false.
   */
  restored?: boolean;
}

/** An Expense draft kept on this device, as Home lists it to resume. */
export interface ExpenseDraftSummary {
  groupId: string;
  /** From the saved Groups list. */
  groupName: string;
  /** The saved Expense the draft edits; null for a new Expense. */
  expenseId: string | null;
  description: string;
  /** As typed, so it may not be a valid amount yet. */
  amount: string;
  currency: string;
  date?: string;
  /** A save or change was sent without a confirmed result, so it may already be recorded. */
  unconfirmed: boolean;
}

/** Who owes whom, and how much: a Suggested payment, or a Debt before simplifying. */
export interface OwedAmount {
  from: FinancialPerson;
  to: FinancialPerson;
  amount: number;
}

export interface GroupCurrencyBalance {
  currency: string;
  balances: { user: FinancialPerson; balance: number }[];
  /** The Suggested payments (the wire's legacy name). */
  debts: OwedAmount[];
  /** Each Debt before simplifying (#612); absent in an older reply or Saved copy. */
  debtsBeforeSimplifying?: OwedAmount[];
}

export interface MobileExpense {
  preparedBy?: { kind: 'assistant'; name: string };
  id: string;
  groupId: string;
  description: string;
  currency: string;
  amount: number;
  amountMinor: number;
  date: Date;
  createdAt: Date;
  updatedAt: Date;
  category: string;
  tag: string;
  tagId: string | null;
  paidBy: { user: FinancialPerson; amount: number; amountMinor: number }[];
  splitBetween: { user: FinancialPerson; amount: number; amountMinor: number }[];
  splitMethod: 'equal' | 'unequal' | 'percentage' | 'shares' | 'exact';
}

export interface ExpenseWindowSummary {
  /** The Group's default currency applies to contribution figures only. */
  currency: string;
  count: number;
  totalsByCurrency: { currency: string; totalAmount: number }[];
  userOwes: number;
  userGetsBack: number;
  byMember: { user: FinancialPerson; paid: number; share: number; net: number }[];
}

export interface GroupFinancialState {
  groupId: string | null;
  /** Local calendar YYYY-MM, or null for all time. */
  month: string | null;
  expenses: {
    status: LoadStatus;
    data: MobileExpense[];
    summary: ExpenseWindowSummary | null;
    pagination: { page: number; limit: number; total: number; totalPages: number } | null;
    message: string | null;
    moreStatus: 'idle' | 'loading' | 'error';
    moreMessage: string | null;
    /** The Month these Expenses belong to; content is never shown or kept under another. */
    month: string | null;
    /** The oldest verification time among the pages listed (#215). */
    refreshedAt: number | null;
    /**
     * A page listed is this device's saved copy, restored with its own time (ADR 0006, AMEND-2),
     * not an answer the server gave in this session: the list says "Saved", never "Updated"
     * (#219, as Home's figures since #332). Unset is the same as false.
     */
    restored?: boolean;
    /**
     * A change written in this Group made the rows shown out of date: they're shown until read
     * again, saying so (#219). Unset before any change.
     */
    changed?: boolean;
    /**
     * The first page listed: past 1 once the list has slid past 5 pages, when Load newer reads
     * the page before it (M7-2). `pagination` is the last page listed.
     */
    firstPage?: number;
    /** Load newer, at the top of the list: reading the page before the window, or failed to. */
    newerStatus?: 'idle' | 'loading' | 'error';
    newerMessage?: string | null;
  };
  /** All-time; never filtered by `month`. */
  balances: ReadFreshness & {
    status: LoadStatus;
    data: GroupCurrencyBalance[] | null;
    message: string | null;
    /** The figures shown are this device's saved copy, as `expenses.restored` (#219). */
    restored?: boolean;
    /**
     * A change written in this Group made them out of date: no payment is offered on them until
     * they're read again after it (#219). Unset before any change.
     */
    changed?: boolean;
    /**
     * With no Group to show (owner decision 2A, #219): the server answered these Balances in this
     * open, so they're up to date beside the Group's failure. Never a saved copy. Unset otherwise.
     */
    answeredThisOpen?: boolean;
  };
  /**
   * A Trip's summary (#730), read for a Trip in more than one currency: its All time card shows
   * one currency at a time, with what was spent in each. Unset for any other Group.
   */
  trip?: TripSummaryState;
}

/** A Trip's whole-trip figures in one currency, as the Trip summary read answers them (#729). */
export type TripSummaryState = ReadFreshness & {
  status: LoadStatus;
  /** The latest answer, in its own currency: never shown under another (`chosen`). */
  data: TripSummaryRead | null;
  message: string | null;
  /** The figures shown are this device's saved copy: "Saved", not "Updated" (#219). */
  restored?: boolean;
  /** The currency the member chose on the switch; null: the one the read opened on. */
  chosen: string | null;
};

/** The three Group-scoped places the bottom navigation switches between. */
export type GroupDestination = 'expenses' | 'balances' | 'activity';

/** A row’s position in the view, held only in the in-memory route (#225). */
export interface ScrollAnchor {
  key: string;
  /** Distance from the row’s top into the view’s scroll offset. */
  offset: number;
}

/**
 * Where a full-screen Expense task returns: captured when it opens from that Group's view.
 * `null` is direct entry, which returns to the Group at its default Month.
 */
export interface GroupReturnContext {
  groupId: string;
  /** The Month shown at entry; null for All time or a Group without a Month lens. */
  month: string | null;
  /** The Group view's vertical scroll offset at entry. */
  scrollY: number;
  anchor?: ScrollAnchor;
  /** The last Expense page at entry, read again from firstPage on return. */
  pages: number;
  /**
   * The first Expense page listed at entry, only when the list had slid past the newest page: a
   * save made then returns to the newest page instead (#215).
   */
  firstPage?: number;
  /** The bottom-navigation destination at entry; Back and close return to it. */
  destination: GroupDestination;
  /** The last Activity page at entry, read again from activityFirstPage on return. */
  activityPages: number;
  /** The first Activity page at entry, only after its window slid. */
  activityFirstPage?: number;
}

/**
 * The pages a return to a Group view reads again until a read has shown them, so the position
 * it scrolls back to still exists: the Expense pages of the Month it left, and Activity's pages
 * when it returns to Activity.
 */
export interface GroupReread {
  groupId: string;
  /**
   * `pages`: the last Expense page to read again. `first`: the window's first page, when it had
   * slid past the newest page; reading starts there (#219, owner decision 1A).
   */
  expenses: { month: string | null; pages: number; first?: number } | null;
  activity: { pages: number; first?: number } | null;
}

/**
 * Where the member is: the screen and its parameters (ADR 0006, M8-2). The controller's
 * `navigate` is its only writer, so reads never move the member, and the end of a session clears
 * all of it. The snapshot's `screen`, a Group's `destination` and `restoreScroll` are derived
 * from it.
 */
export type Route =
  | { screen: 'groups' }
  | {
      screen: 'group';
      groupId: string;
      destination: GroupDestination;
      /** Set by a return from a task over the Group: where its view scrolls back to. */
      restoreScroll: { groupId: string; y: number; request: number; anchor?: ScrollAnchor } | null;
      /** Kept on Members and the Record payment sheet over this Group too. */
      reread: GroupReread | null;
    }
  | {
      screen: 'expense';
      groupId: string;
      /** Where Back and a confirmed change return; null after direct entry. */
      returnTo: GroupReturnContext | null;
      /** Opened from a day on Spending (#1276): Back returns there, as it was. */
      spending?: SpendingRoute;
    }
  | {
      screen: 'members';
      groupId: string;
      /** The Group destination underneath, which Back returns to. */
      destination: GroupDestination;
      returnTo: GroupReturnContext | null;
      reread: GroupReread | null;
    }
  | { screen: 'settlement'; groupId: string; reread: GroupReread | null }
  | { screen: 'invite' }
  | { screen: 'create' }
  | { screen: 'settings' }
  /** Account → Connected assistants, over Settings (#622). */
  | { screen: 'assistants' }
  /** Account → Your profile, over Settings (#1306). */
  | { screen: 'profile' }
  | SpendingRoute;

/**
 * Spending, opened from the Home card while Spending by day is on (#1275): a Month of it, the
 * day chosen in it and the currency shown (#1276).
 */
export interface SpendingRoute {
  screen: 'spending';
  /** `YYYY-MM`: this Month or one of the eleven before it. */
  month: string;
  /** `YYYY-MM-DD` in that Month, up to today; null for none. */
  day: string | null;
  /** The currency's tab; null for the Month's first. */
  currency: string | null;
}

/** Confirms a ledger change on the Group view it returned to. */
export interface GroupSnackbar {
  groupId: string;
  message: string;
  /** The saved Expense's Month when it differs from the Month shown; offered, never switched to. */
  viewMonth: string | null;
  /** The saved Expense, highlighted on Expenses while this shows. */
  expenseId?: string;
  viewToReview?: boolean;
}

/**
 * This Group's Expense draft kept on the device (one per Group, ADR 0004), read so Expenses
 * can offer it without opening it.
 */
export interface KeptDraft {
  groupId: string;
  /** Null when the stored record can't be read; opening it explains why. */
  draft: {
    description: string;
    /** The entered amount when it is a valid one. */
    amount: number | null;
    currency: string;
    /** Changes to a saved Expense rather than a new one. */
    edit: boolean;
  } | null;
  /** A save or change that may already be recorded: finished from here, never discarded. */
  unconfirmed: boolean;
}

/**
 * Leave Group's confirm sheet over Members and Group details. Leaving needs a connection, a
 * settled-up member, and nothing on this device for that Group that may already be recorded.
 */
export interface LeaveGroupState {
  /** Explicitly reviewed permanent deletion if this member is the last one. */
  deleteIfLastMember?: boolean;
  groupId: string | null;
  /**
   * 'checking' reads what this device keeps for the Group; 'blocked' is a save or payment that
   * may already be recorded, so nothing is sent; 'refused' is the server's answer (`code`);
   * 'error' is any other failure, after which Leave Group can be tried again.
   */
  status: 'closed' | 'checking' | 'confirm' | 'leaving' | 'blocked' | 'refused' | 'error';
  /** Why the server refused: OPEN_BALANCE, LAST_ADMIN, LEAVE_CONFLICT or RECURRING_EXPENSE_PROBLEM. */
  code: string | null;
  message: string | null;
  /** This Group's Expense draft is kept on this device; leaving discards it. */
  draft: boolean;
  /** The Group destination that shows what blocks leaving, such as Balances for an open balance. */
  check: GroupDestination | null;
}

/**
 * An admin's change to another member's role on Members and Group details (#1252). Sent at once,
 * with no confirm: 'changing' while the server is asked, then the Group as the server has it.
 * 'failed' explains a refusal or a failure above the Group's details; nothing is sent again.
 */
export interface MemberRoleState {
  groupId: string | null;
  /** The member whose role is being changed, or whose change failed. */
  userId: string | null;
  /** Their name when the change began, for the words that follow it. */
  name: string | null;
  /** The role being given. */
  role: MemberRole | null;
  status: 'idle' | 'changing' | 'failed';
  message: string | null;
  /**
   * Members' last confirmation, a Snackbar naming the person, until dismissed or left: a role
   * change, a removal (#1253), or a member found gone.
   */
  done: string | null;
}

/**
 * Remove from Group, a sheet over Members and Group details (#1253). It asks first; 'removing'
 * while the server is asked and the sheet can't be dismissed; 'refused' is the server's answer
 * (`code`), with a way forward where there is one (`check`); 'error' is any other failure, after
 * which Remove can be tried again. Nothing is queued or sent again on its own.
 */
export interface MemberRemovalState {
  groupId: string | null;
  userId: string | null;
  /** Their name when the sheet opened, for its title and words. */
  name: string | null;
  status: 'closed' | 'confirm' | 'removing' | 'refused' | 'error';
  /** Why the server refused: OPEN_BALANCE, RECURRING_EXPENSE_PROBLEM, REMOVAL_CONFLICT, LAST_ADMIN or FORBIDDEN. */
  code: string | null;
  message: string | null;
  /** Where what blocks it is fixed: the Group's Balances, or the Group on the web. */
  check: 'balances' | 'web' | null;
}

/**
 * Step down to member, a sheet over Members and Group details (#1254): an admin's own role change,
 * offered while another admin exists. It asks first; 'stepping' while the server is asked;
 * 'refused' is the server's answer, such as the last admin after a race; 'error' any other
 * failure, after which it can be tried again. Nothing is queued or sent again on its own.
 */
export interface StepDownState {
  groupId: string | null;
  status: 'closed' | 'confirm' | 'stepping' | 'refused' | 'error';
  message: string | null;
}

/** Confirms something that ended on Home, such as leaving a Group. Leaving Home ends it. */
export interface HomeSnackbar {
  message: string;
}

export interface GroupDraft {
  name: string;
  description: string;
  category: GroupCategory;
  defaultCurrency: string;
  /** The extra currencies a new Trip starts with (#723). */
  extraCurrencies: string[];
  startDate: string;
  endDate: string;
}

export interface GroupCreation {
  draft: GroupDraft;
  status: 'editing' | 'saving' | 'error' | 'uncertain';
  message: string | null;
  validation: GroupValidation;
  /**
   * The immutable identity of the last submission, stored on this device before it is sent.
   * Sending the same details again reuses it, also after a restart.
   */
  attempt: { key: string; body: string } | null;
  /** The member chose the main currency: a preferred currency read later never replaces it. */
  currencyChosen?: boolean;
}

export interface InvitationPreview {
  id: string;
  name: string;
  category: GroupCategory;
  memberCount: number;
}

export interface PendingInvitationStore {
  load(): Promise<string | null>;
  save(code: string): Promise<void>;
  clear(): Promise<void>;
}

/**
 * A currency being added to a Group (#722), from the Expense form or the Group's Currencies: what
 * the server answered, if it refused.
 */
export interface CurrencyAddState {
  groupId: string | null;
  status: 'idle' | 'adding' | 'error';
  message: string | null;
}

/**
 * A Group's currencies as its Currencies show them (#722): the main currency and its lock, and
 * each extra currency with what uses it and who added it. One of the Group's saved reads.
 */
export interface GroupCurrenciesState {
  groupId: string | null;
  status: LoadStatus;
  data: GroupCurrencySettings | null;
  message: string | null;
  refreshedAt: number | null;
  /** This phone's copy: "Saved", not "Updated" (#219). */
  restored?: boolean;
}

/**
 * One Month of Spending by day as this phone has it (#1274): the server's reply, or this
 * phone's saved copy of it with its own time, never fresh.
 */
export interface SpendingMonthState {
  /** `YYYY-MM`. */
  month: string;
  status: 'loading' | 'ready' | 'error';
  data: import('@splitbook/shared/spending-by-day-read').SpendingByDayRead | null;
  /** When the figures shown were verified: the server's answer, or the saved copy's time. */
  refreshedAt: number | null;
  /** The figures are this phone's saved copy: "Saved", not "Updated". */
  restored: boolean;
  /** Splitbook can't be reached and this phone keeps no copy of the Month. */
  unsaved: boolean;
  message: string | null;
}

/** Spending by day (#1271): the phone's switch, and the Month Home reads while it is on. */
export interface SpendingState {
  enabled: boolean;
  /** The phone's date, `YYYY-MM-DD`, on the clock and in the zone that decide its Month. */
  today: string | null;
  /** This Month on the phone's clock and in its zone, while the switch is on and signed in. */
  current: SpendingMonthState | null;
  /** The Spending screen's Month, day and currency, while it shows (#1276). */
  screen: SpendingScreenState | null;
}

export interface SpendingScreenState extends Omit<SpendingRoute, 'screen'> {
  /** The twelve Months it pages through, oldest first: this Month and the eleven before it. */
  months: readonly string[];
  read: SpendingMonthState;
}

export interface HeldNotificationOwner {
  generation: number;
  accountId: string;
}

export interface MobileSnapshot {
  widgetPicker?: boolean;
  widgetOpen?: {
    target: import('@splitbook/shared/balances-widget').WidgetTarget;
    sequence: number;
  };
  heldNotification: HeldNotificationOwner | null;
  heldNotificationNotice: HeldNotificationOwner | null;
  /** Source of the latest held destination, used for its feedback copy. */
  heldNotificationSource: 'widget' | 'notification' | null;
  notifications: import('./notification-controls').NotificationControls;
  notificationOpening: import('./notification-alerts').NotificationOpening;
  /** Account → Connected assistants (#622): its list, Saved copy and Disconnect. */
  assistants: AssistantsState;
  /** Account → Your profile (#1306): its read, draft and Save. */
  profile: import('./profile').ProfileState;
  /** Spending by day (#1274): the switch, and this Month's saved read. */
  spending: SpendingState;
  tagManager: TagManagerState;
  currencyAdd: CurrencyAddState;
  /** The Group whose Currencies show over its view (#722); they close with it. */
  headerSettings: import('./header-settings').HeaderSettings | null;
  currenciesOpenFor: string | null;
  groupCurrencies: GroupCurrenciesState;
  /** An admin's removal of an Extra currency or Main currency change there (#1309). */
  currencyAdmin: import('./currency-admin').CurrencyAdminState;
  /**
   * The Group whose Tags screen is open over its view. Leaving that view closes it, and it stays
   * open when Android recreates the activity, which mounts the App again (#634).
   */
  tagsOpenFor: string | null;
  sharedDraftCollection: SharedDraftCollectionState;
  toReview: ToReviewState;
  offline: { active: boolean; refreshedAt: number | null; message: string | null };
  /**
   * The view (`shownView`) a running pull-to-refresh started on. Only that view shows the pull
   * indicator; foreground refreshes and retries never set this.
   */
  pull: string | null;
  /** Likewise for an automatic (foreground) refresh, which its view never announces. */
  automatic: string | null;
  /**
   * `restoring` with a user is the cold-start check: the saved Home of the account that last
   * signed in on this device is shown, and nothing is sent until the session is confirmed.
   *
   * `sign-out-unconfirmed`: this device is signed out, but the server hasn't confirmed revoking
   * the session. Nothing of the account shows; Try again re-sends the revoke (`restore`), and
   * Continue (`continueSignedOut`) sends nothing more.
   */
  auth:
    | {
        status: 'restoring' | 'signed-out' | 'authenticated' | 'error' | 'sign-out-unconfirmed';
        user: SessionUser | null;
        message: string | null;
      }
    | {
        status: 'signing-in';
        user: SessionUser | null;
        message: string | null;
        /** The option chosen, which the sign-in screen shows busy (#335). */
        option: SignInOption;
      };
  /** 'members' is the Group's Members and Group details page; Back returns to the Group. */
  screen: Route['screen'];
  /**
   * The Group destination shown while `screen` is 'group'. Back from an Expense task returns
   * to the destination it opened from; a confirmed change returns to Expenses, except an edit
   * begun on its record, which returns to that record (#635).
   */
  destination: GroupDestination;
  expense: ExpenseEditor;
  /**
   * Asks the Group view to scroll back to where the member was after a full-screen task
   * returns to it. `request` changes once per return.
   */
  restoreScroll: Extract<Route, { screen: 'group' }>['restoreScroll'];
  snackbar: GroupSnackbar | null;
  homeSnackbar: HomeSnackbar | null;
  /** Leave Group, a sheet over Members and Group details. */
  leave: LeaveGroupState;
  /**
   * An admin's change to a member's role, on Members and Group details. Its `done` is the page's
   * Snackbar, which a removal shares (#1253).
   */
  memberRole: MemberRoleState;
  /** Remove from Group, a sheet over Members and Group details. */
  memberRemoval: MemberRemovalState;
  /** Step down to member, a sheet over Members and Group details. */
  stepDown: StepDownState;
  /** Edit Group details, a screen over Members and Group details (#1305), and its Snackbar. */
  groupEdit: import('./group-edit').GroupEditState;
  /** The Invite sheet over a Group or its Members page (#1307), and its Snackbar. */
  invite: import('./invite').InviteState;
  /** Home's pending invitations, answered with Join or Decline (#1308), and their Snackbar. */
  homeInvitations: import('./home-invitations').HomeInvitationsState;
  /** Archive Group, a confirm over Members and Group details (#1311). */
  groupArchive: import('./group-archive').GroupArchiveState;
  settlement: SettlementState;
  /** The current Group's unconfirmed payment, kept for an explicit retry from Balances. */
  pendingPayment: PendingPayment | null;
  /** The current Group's kept Expense draft, offered from Expenses. */
  keptDraft: KeptDraft | null;
  activity: ActivityState;
  home: HomeFinancialState;
  /** This account's Expense drafts in listed Groups, unconfirmed saves first, then by Group. */
  drafts: ExpenseDraftSummary[];
  financial: GroupFinancialState;
  creation: GroupCreation;
  share: {
    status: 'idle' | 'loading' | 'ready' | 'error';
    url: string | null;
    message: string | null;
  };
  invitation: {
    code: string | null;
    status: 'idle' | 'loading' | 'ready' | 'joining' | 'error' | 'invalid' | 'denied';
    preview: InvitationPreview | null;
    message: string | null;
  };
  groups: {
    status: LoadStatus;
    data: MobileGroup[];
    message: string | null;
    /** A list has been read for this account, from the server or this device; it may be empty. */
    loaded: boolean;
    /** The list shown is this device's saved copy, as Home's figures can be (#332). */
    restored?: boolean;
  };
  detail: {
    status: LoadStatus;
    id: string | null;
    /** Kept, with `refreshedAt`, while the same Group refreshes or after a failed refresh. */
    data: MobileGroup | null;
    message: string | null;
    refreshedAt: number | null;
    /** The Group shown is this device's saved copy, as a Group's figures can be (#219). */
    restored?: boolean;
  };
}

export interface MobileConfig {
  /** Backend origin, without /api. May use an emulator's address for a local server. */
  apiBaseUrl: string;
  /** The origin configured as trusted by the backend, which can differ on an emulator. */
  authOrigin: string;
  /** Exact web origin allowed to supply invitations for this build's environment. */
  inviteOrigin?: string;
  /** The caller must combine __DEV__ with an explicit development-persona setting. */
  developmentPersonaEnabled: boolean;
  /** Public server audience for native Google identity tokens. Staging requires HTTPS. */
  googleWebClientId?: string;
  /** Expected public backend marker, checked before sending credentials. */
  googleEnvironment?: 'staging' | 'production';
}

export interface CredentialStore {
  /** Store one signed session cookie, scoped to this backend. Never a raw session token. */
  load(): Promise<string | null>;
  save(cookie: string): Promise<void>;
  clear(): Promise<void>;
}

export interface AccountLocalStorage {
  owner: {
    load(): Promise<string | null>;
    save(accountId: string): Promise<void>;
    clear(): Promise<void>;
  };
  /**
   * Backend-scoped tombstone: a restart must finish cleanup before restoring a session. While it
   * is set, the saved session cookie is only ever sent to revoke it, and stays until the server
   * confirms that.
   */
  cleanupMarker: {
    load(): Promise<boolean>;
    mark(): Promise<void>;
    clear(): Promise<void>;
  };
  /**
   * The same tombstone for a sign-out, kept outside SecureStore (the account-record database), so
   * a restart still finishes the sign-out when SecureStore failed to write the marker or to clear
   * the cookie. Never one of `stores`: the purge must not remove it. `invitationCleared`: that
   * sign-out has already cleared the saved invitation, so a retry keeps one opened since.
   */
  signOutRecord?: {
    load(): Promise<{ invitationCleared: boolean } | null>;
    mark(record: { invitationCleared: boolean }): Promise<void>;
    clear(): Promise<void>;
  };
  /**
   * Saved copies this device couldn't remove (#212), kept outside the stores that failed: each
   * scope with when. The next start deletes them before anything reads a saved copy. One of
   * `stores` too, so the purge removes it with them.
   */
  untrustedCopies?: {
    load(): Promise<unknown>;
    save(record: { accountId: string; scopes: Record<string, number> }): Promise<void>;
    clear(): Promise<void>;
  };
  /** Lost Group records awaiting deletion, kept outside their financial databases (#212). */
  financialCleanup?: {
    load(): Promise<unknown>;
    save(record: { accountId: string; groupIds: string[] }): Promise<void>;
    clear(): Promise<void>;
  };
  /** Register at startup. Each store clears all its account keys for this backend. */
  stores: readonly { clear(): Promise<void> }[];
}

/**
 * A Group submission whose reply may never have arrived, one per account: its key, body and
 * draft, stored before it is sent and kept until it is confirmed or discarded.
 */
export interface GroupCreationStore {
  load(accountId: string): Promise<unknown | null>;
  save(accountId: string, value: unknown): Promise<void>;
  remove(accountId: string): Promise<void>;
  clear(): Promise<void>;
}

/** Capture before asynchronous work. Retired sessions cannot write account data. */
export interface AccountStorageLease {
  accountId: string;
  write<T>(operation: () => Promise<T>): Promise<T>;
  /** Same generation checks, on the independent saved-copy lane. */
  writeSavedCopy<T>(operation: () => Promise<T>): Promise<T>;
}

export interface CookieHeaders {
  get(name: string): string | null;
  getSetCookie?(): string[];
}

export interface FetchResponse {
  ok: boolean;
  status: number;
  headers: CookieHeaders;
  json(): Promise<unknown>;
}

export type MobileFetch = (url: string, init: RequestInit) => Promise<FetchResponse>;

/** Runs `run` once after `ms` milliseconds, unless the function it returns is called first. */
export type MobileTimer = (run: () => void, ms: number) => () => void;

export type GoogleIdentityResult =
  | { status: 'success'; idToken: string; nonce: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

/** Connectivity drives the online manager; reachability recovery only prompts reads (ADR 0006). */
export interface NetworkState {
  addEventListener(
    listener: (state: {
      isConnected: boolean | null;
      isInternetReachable?: boolean | null;
    }) => void,
  ): () => void;
}

export interface MobileDependencies {
  /**
   * Spending by day's switch (#1274), kept on this phone outside the account's stores. While it
   * is off, or absent, nothing is read for the feature.
   */
  spendingByDay?: {
    getSnapshot(): { enabled: boolean };
    subscribe(listener: () => void): () => void;
  };
  widgets?: import('./widget-copy').WidgetsNative;
  notifications?: import('./notification-controls').NotificationNative;
  /** Native identity acquisition only. The controller owns the app session. */
  googleSignIn?: () => Promise<GoogleIdentityResult>;
  /**
   * The persister's rows (ADR 0006, M3-1): one saved copy per query (a list's, per page), keyed by
   * its path, for the Groups list, Home's figures and each Group's view. Its `list` finds a
   * Group's rows to remove them together. Register it in `accountLocal.stores` too.
   */
  savedQueries?: SavedQueryRecords;
  /** Reconnecting reads the screen's queries again (M1-4); NetInfo, or a fake in tests. */
  netInfo?: NetworkState;
  offlineIdentity?: OfflineIdentityStore;
  fetch: MobileFetch;
  credentials: CredentialStore;
  pendingInvitation?: PendingInvitationStore;
  accountLocal?: AccountLocalStorage;
  /**
   * The controller's clock: Months, dates, session expiry and saved copies' ages. Display reads
   * are verified, and stay fresh, on TanStack Query's clock, `Date.now` (ADR 0006, AMEND-2).
   */
  now?: () => number;
  /** Runs each request's 20-second timeout. Defaults to the platform's own `setTimeout`. */
  timer?: MobileTimer;
  /**
   * How long a verified read is shown again without another request when navigating
   * or returning to the foreground: the query cache's stale time. Defaults to
   * `DISPLAY_FRESHNESS_MS`. Pull-to-refresh, Retry and confirmed changes always read again;
   * it never extends session or access.
   */
  displayFreshnessMs?: number;
  draftRequests?: AccountGroupRecordStore;
  /** Durable Tag intents; register in accountLocal.stores for account cleanup. */
  tagRequests?: AccountGroupRecordStore;
  expenseDrafts?: ExpenseDraftStore;
  settlementAttempts?: AccountGroupRecordStore;
  /** Register it in `accountLocal.stores` too, so sign-out and account change remove it. */
  groupCreations?: GroupCreationStore;
  newSubmissionKey?: () => string;
}
