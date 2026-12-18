import { notificationTaskProtected } from './data/notification-alerts';
import {
  notificationDevice,
  notificationHint,
  notificationPreferences,
} from './test-utils/notification';
import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from 'react-test-renderer';
import { findHosts, flatten, layoutHeight, unbroken, unreadText } from './test-utils/layout';
import { Alert } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expenseMonthRange } from '@splitbook/shared/expense-day';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import { hermesZoneMoved } from '@splitbook/shared/test-support/hermes-zone';
import { testPhone } from './test-utils/test-phone';
import { fakeSplitbook } from './test-utils/fake-splitbook';
import type { FetchResponse } from './data/types';
import { spendingByDay } from './data/spending-by-day';
import { SEPARATOR } from '@splitbook/shared/separator';
import { refreshedLabel } from './ui/refresh-feedback';
import {
  backListenerCount,
  emitAppState,
  emitURL,
  pressBack,
  setInitialURL,
  setWindow,
} from './test-utils/native';
import { GroupExpensesView } from './ui/group-expenses';
import { Banner, BusyMark } from './ui/compact';
import { GroupActivity } from './ui/group-activity';
import { confirmSheetIn, confirmSheetOpen } from './test-utils/confirm-sheet';

// The real App tree renders through the shared host stand-ins; only native modules are replaced.
// What the mocked `./runtime` serves: the controller under test and the appearance.
const runtime = vi.hoisted(() => ({
  controller: undefined as unknown,
  appearance: { mode: 'light', status: 'ready', message: null },
}));
// The native ScrollView method the stand-ins lack; `renderApp` records scroll requests with it.
const native = { scrollTo: vi.fn() };
vi.mock('react-native-nitro-google-signin', () => ({ GoogleSignInButton: 'GoogleSignInButton' }));
vi.mock('expo-status-bar', () => ({ StatusBar: 'StatusBar' }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
vi.mock('expo-font', () => ({ useFonts: () => [true, null] }));
vi.mock('@expo-google-fonts/outfit/400Regular', () => ({ Outfit_400Regular: 1 }));
vi.mock('@expo-google-fonts/outfit/500Medium', () => ({ Outfit_500Medium: 1 }));
vi.mock('@expo-google-fonts/outfit/600SemiBold', () => ({ Outfit_600SemiBold: 1 }));
vi.mock('@expo-google-fonts/outfit/700Bold', () => ({ Outfit_700Bold: 1 }));
vi.mock('@expo-google-fonts/ibm-plex-mono/500Medium', () => ({ IBMPlexMono_500Medium: 1 }));
vi.mock('./runtime', () => ({
  get controller() {
    return runtime.controller;
  },
  appearance: {
    subscribe: () => () => undefined,
    getSnapshot: () => runtime.appearance,
    restore: async () => undefined,
    select: async () => undefined,
  },
  configurationReady: true,
  environment: {
    label: 'Local development\u00a0· fictional data',
    apiOrigin: 'http://localhost:4138',
    webOrigin: 'http://localhost:4138',
  },
  googleSignInEnabled: false,
}));

// The native notification callbacks; App attaches them only with Android notifications on.
const callbacks = vi.hoisted(() => ({
  attach: vi.fn<(...args: unknown[]) => Promise<() => void>>(async () => () => undefined),
}));
vi.mock('./notification-callbacks', () => ({
  attachNotificationCallbacks: callbacks.attach,
}));

const notificationCallbacksNative = vi.hoisted(() => ({
  DEFAULT_ACTION_IDENTIFIER: 'default',
  setNotificationHandler: vi.fn(),
  registerTaskAsync: vi.fn(async () => undefined),
  getLastNotificationResponseAsync: vi.fn(async () => null),
  clearLastNotificationResponseAsync: vi.fn(async () => undefined),
  addNotificationResponseReceivedListener: vi.fn((listener: (response: unknown) => void) => {
    void listener;
    return { remove: vi.fn() };
  }),
}));
vi.mock('expo-notifications', () => notificationCallbacksNative);

const { default: App } = await import('../App');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'a00000000000000000000002', name: 'Sam Chen', email: 's@x.test', image: null };
const person = { _id: user.id, name: user.name, image: null };
const alex = { _id: 'a00000000000000000000001', name: 'Alex', image: null };
const groupId = 'a00000000000000000000010';
const iso = '2026-09-27T10:00:00.000Z';
const group = {
  _id: groupId,
  createdBy: user.id,
  name: 'Maple House',
  category: 'home',
  defaultCurrency: 'INR',
  members: [{ user: { ...person, email: user.email }, role: 'member', joinedAt: iso }],
  tags: [{ _id: 'c00000000000000000000001', name: 'Shared', isArchived: false, createdAt: iso }],
  createdAt: iso,
  updatedAt: iso,
};
const expense = (id: string, description: string) => ({
  _id: id,
  group: groupId,
  description,
  currency: 'INR',
  amount: 10,
  amountMinor: 1000,
  moneyVersion: 1,
  category: 'food',
  tag: 'Shared',
  tagId: 'c00000000000000000000001',
  date: iso,
  createdAt: iso,
  updatedAt: iso,
  paidBy: [{ user: person, amount: 10, amountMinor: 1000 }],
  splitBetween: [{ user: person, amount: 10, amountMinor: 1000 }],
  splitMethod: 'equal',
});
const page = (rows: unknown[]) => ({
  data: {
    expenses: rows,
    pagination: { page: 1, limit: 20, total: rows.length, totalPages: 1 },
    summary: {
      count: rows.length,
      totalsByCurrency: [{ currency: 'INR', totalAmount: 10 * rows.length }],
      userOwes: 0,
      userGetsBack: 0,
      byMember: [],
    },
  },
  status: 200,
});
const json = (body: unknown, status = 200) => Response.json(body, { status });
const september = expense('b00000000000000000000001', 'September groceries');
const august = expense('b00000000000000000000002', 'August rent');

type Handler = (
  path: string,
  init: RequestInit,
) => FetchResponse | Promise<FetchResponse> | undefined;
const activityPage = {
  status: 200,
  data: {
    activities: [
      {
        _id: 'd00000000000000000000001',
        group: groupId,
        actor: { _id: user.id, name: user.name },
        type: 'expense_added',
        createdAt: iso,
        metadata: { description: 'September groceries', amount: 10, currency: 'INR' },
      },
    ],
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
  },
};

function backend() {
  const device = {
    failDraftWrites: false,
    failDraftRemoval: false,
    submissionKey: 'native-app-test-0001',
  };
  const server = fakeSplitbook();
  server.world.people.sam = user;
  server.auth.cookie = () => 'better-auth.session_token=test.signature';
  server.world.groups = [group];
  server.world.home = { buckets: [{ currency: 'INR', youOwe: 30, youAreOwed: 0 }] };
  server.world.activities[groupId] = activityPage.data.activities;
  server.world.balances[groupId] = {
    currency: 'INR',
    balances: [],
    debts: [],
    byCurrency: [
      {
        currency: 'INR',
        balances: [{ user: person, balance: -30 }],
        debts: [{ from: person, to: alex, amount: 30 }],
      },
    ],
  };
  /** Every request that isn't a read, as "METHOD path". */
  const writes: string[] = [];
  let handler: Handler = () => undefined;
  server.reply('*', '*', ({ path, init }) => {
    if (init.method && init.method !== 'GET') writes.push(`${init.method} ${path}`);
    const override = handler(path, init);
    if (override) return override;
    // Spending by day (#1275): Sam's share of this Month, one rupee day.
    if (path.startsWith('/api/user/spending/days?')) {
      const month = new URL(path, 'http://local').searchParams.get('month')!;
      return json({
        status: 200,
        data: {
          month,
          timeZone: 'UTC',
          currencies: [
            {
              currency: 'INR',
              totalMinor: 235_000,
              dayCount: 1,
              days: [{ day: `${month}-02`, shareMinor: 235_000 }],
              expenses: [],
            },
          ],
        },
      });
    }
    // This fixture computes a Month's page; the fake's world stays unchanged by writes.
    if (path.includes('/expenses?')) {
      const from = new URL(path, 'http://local').searchParams.get('dateFrom');
      return json(page(from === expenseMonthRange('2026-08').dateFrom ? [august] : [september]));
    }
    return undefined;
  });
  const phone = testPhone(server, {
    now: new Date(2026, 8, 27, 12).getTime(),
    newSubmissionKey: () => device.submissionKey,
    parts: {
      notifications: notificationDevice,
      savedQueries: undefined,
      offlineIdentity: undefined,
      pendingInvitation: undefined,
      netInfo: undefined,
      // The phone's own switch, as Settings changes it (#1274).
      spendingByDay,
    },
  });
  phone.stores.expenseDrafts.failPersistently(
    'save',
    new Error('Device storage full'),
    () => device.failDraftWrites,
  );
  phone.stores.expenseDrafts.failPersistently(
    'remove',
    new Error('Device storage failed'),
    () => device.failDraftRemoval,
  );
  const controller = phone.open();
  return {
    controller,
    restart: () => phone.open(),
    clock: phone.clock,
    writes,
    creations: phone.stores.groupCreations.records,
    world: server.world,
    device,
    drafts: phone.stores.expenseDrafts.records,
    payments: phone.stores.settlementAttempts.records,
    use(next: Handler) {
      handler = next;
    },
  };
}

/** Hold one matching request until released. */
function hold() {
  let release!: (response: FetchResponse) => void;
  let arrived!: () => void;
  const reached = new Promise<void>((resolve) => {
    arrived = resolve;
  });
  const response = new Promise<FetchResponse>((resolve) => {
    release = resolve;
  });
  return {
    respond: () => {
      arrived();
      return response;
    },
    reached,
    release,
  };
}

let screen: ReactTestRenderer | null = null;
const consoleError = console.error;
beforeEach(() => {
  // Controller snapshots published between act scopes are the behaviour under test.
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    const message = String(args[0]);
    if (message.includes('not wrapped in act') || message.includes('react-test-renderer')) return;
    consoleError(...args);
  });
});
afterEach(() => {
  act(() => screen?.unmount());
  screen = null;
  native.scrollTo.mockClear();
  vi.restoreAllMocks();
});
const settle = (pending?: Promise<unknown>) =>
  act(async () => {
    await pending;
    for (let tick = 0; tick < 10; tick++) await new Promise((resolve) => setTimeout(resolve, 0));
  });

/** Mounts the App over the controller under test. */
const mount = () =>
  act(async () => {
    // Host stand-ins have no native methods; the Group view's scroll requests are recorded.
    screen = create(<App />, {
      createNodeMock: () => ({ scrollTo: native.scrollTo, focus: () => undefined }),
    });
  });

/** `handler`: the server's answers from the start, for what the App reads as it mounts. */
async function renderApp(handler?: Handler) {
  const harness = backend();
  if (handler) harness.use(handler);
  await harness.controller.signIn('sam');
  runtime.controller = harness.controller;
  await mount();
  await settle();
  const root = () => screen!.root;
  const isHost = (node: ReactTestInstance, name: string) => (node.type as unknown) === name;
  const text = () =>
    unbroken(
      root()
        .findAll((node) => isHost(node, 'Text'))
        .flatMap((node) => node.children.filter((child) => typeof child === 'string'))
        .join(''),
    );
  const pressable = (label: string) =>
    root().find(
      (node) =>
        isHost(node, 'Pressable') && String(node.props.accessibilityLabel ?? '').startsWith(label),
    );
  const refreshControl = () =>
    root().find((node) => isHost(node, 'ScrollView') && node.props.refreshControl).props
      .refreshControl.props as { refreshing: boolean; onRefresh: () => void };
  // The visible screen's; a Group's closed options sheet renders its own after it.
  const scrollView = () => root().findAll((node) => isHost(node, 'ScrollView'))[0];
  const progressbars = () =>
    root().findAll(
      (node) => typeof node.type === 'string' && node.props.accessibilityRole === 'progressbar',
    ).length;
  return {
    ...harness,
    root,
    text,
    pressable,
    refreshControl,
    progressbars,
    press: (label: string) => settle(Promise.resolve(pressable(label).props.onPress())),
    type: (label: string, value: string) =>
      settle(
        Promise.resolve(
          root()
            .find((node) => isHost(node, 'TextInput') && node.props.accessibilityLabel === label)
            .props.onChangeText(value),
        ),
      ),
    /** The member scrolls the visible screen to this offset. */
    scrollTo: (y: number) =>
      act(() => scrollView().props.onScroll({ nativeEvent: { contentOffset: { y } } })),
    /**
     * Scrolling stops at this offset: the drag ends there, or the fling after it does. The
     * throttled scroll events may not have reported it (#219).
     */
    scrollEnd: (y: number, by: 'drag' | 'fling') =>
      act(() =>
        scrollView().props[by === 'drag' ? 'onScrollEndDrag' : 'onMomentumScrollEnd']({
          nativeEvent: { contentOffset: { y } },
        }),
      ),
    /** Native layout reports the visible screen's viewport and content heights. */
    layout: (viewport: number, content: number) =>
      act(() => {
        scrollView().props.onLayout({ nativeEvent: { layout: { height: viewport } } });
        scrollView().props.onContentSizeChange(390, content);
      }),
    /** Android's hardware or gesture Back; returns whether the app handled it. */
    androidBack: async () => {
      let handled = false;
      await settle(
        Promise.resolve().then(() => {
          handled = pressBack();
        }),
      );
      return handled;
    },
    /** Android reports the app returning to the foreground. */
    foreground: () => emitAppState('active'),
    /** The ConfirmSheet open now (#646). */
    asked: () => confirmSheetIn(root()),
    /** Whether a ConfirmSheet is open. */
    asking: () => confirmSheetOpen(root()),
    /** Answers the open ConfirmSheet: its red action, its Cancel or Keep, Back or a tap outside. */
    answer: (how: 'action' | 'cancel' | 'back' | 'outside') =>
      settle(
        Promise.resolve().then(() => {
          const sheet = confirmSheetIn(root());
          return {
            action: sheet.pressAction,
            cancel: sheet.pressCancel,
            back: sheet.pressBack,
            outside: sheet.pressOutside,
          }[how]();
        }),
      ),
    /**
     * Android recreates the activity, as a font size or dark mode change does (#634): React
     * Native unmounts the App and mounts it again in the same JavaScript runtime, over the same
     * controller.
     */
    recreate: async () => {
      act(() => screen!.unmount());
      await mount();
      await settle();
    },
  };
}

describe('App refresh rendering', () => {
  it('keeps Add expense entries mounted through a failed inline check and Retry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const checking = hold(),
      retrying = hold();
    try {
      const app = await renderApp();
      await app.press('Open Maple House');
      vi.setSystemTime(Date.now() + 31_000);
      let reads = 0,
        posts = 0;
      app.use((path, init) => {
        if (path.endsWith('/expenses') && init.method === 'POST') posts += 1;
        if (path === `/api/groups/${groupId}`)
          return ++reads === 1 ? checking.respond() : retrying.respond();
      });
      await app.press('Add expense');
      await checking.reached;
      expect(app.text()).toContain('Checking Group');
      expect(app.progressbars()).toBe(0);
      const amount = app
        .root()
        .find(
          (node) =>
            node.props.accessibilityLabel === 'Amount, Indian Rupee, required' &&
            typeof node.type === 'string',
        );
      await app.type('Amount, Indian Rupee, required', '19.99');
      await app.type('Description, required', 'Phone beta dinner');
      expect(app.pressable('Save expense').props.accessibilityState.disabled).toBe(true);
      checking.release(json({ status: 200, data: { ...group, _id: 'a00000000000000000000099' } }));
      await settle();
      expect(app.text()).toContain('Group not checked');
      await app.press('Retry Group check');
      await retrying.reached;
      await app.type('Description, required', 'Dinner corrected during Retry');
      retrying.release(json({ status: 200, data: group }));
      await settle();
      expect(
        app
          .root()
          .find(
            (node) =>
              node.props.accessibilityLabel === 'Amount, Indian Rupee, required' &&
              typeof node.type === 'string',
          ),
      ).toBe(amount);
      expect(amount.props.value).toBe('19.99');
      expect(app.controller.getSnapshot().expense.draft?.description).toBe(
        'Dinner corrected during Retry',
      );
      expect(app.pressable('Save expense').props.accessibilityState.disabled).toBe(false);
      expect(reads).toBe(2);
      expect(posts).toBe(0);
    } finally {
      checking.release(json({ status: 200, data: group }));
      retrying.release(json({ status: 200, data: group }));
      vi.useRealTimers();
    }
  });

  it('uses the Add expense frame and placeholders until a cold Group has a real currency', async () => {
    const app = await renderApp();
    const checking = hold();
    app.use((path) => (path === `/api/groups/${groupId}` ? checking.respond() : undefined));
    const opening = app.controller.openExpense(groupId);
    await checking.reached;
    await settle();
    expect(app.text()).toContain('Add expense');
    expect(app.text()).toContain('Amount');
    expect(app.progressbars()).toBe(0);
    expect(app.controller.getSnapshot().expense.draft).toBeNull();
    expect(
      app
        .root()
        .findAll((node) => typeof node.type === 'string' && String(node.type) === 'TextInput'),
    ).toHaveLength(0);
    checking.release(json({ status: 200, data: group }));
    await settle(opening);
    expect(app.text()).toContain('Add expense');
    expect(app.controller.getSnapshot().expense.draft?.currency).toBe('INR');
  });
  // #1298: the app started in India and the phone moved to Pago Pago while it ran. Hermes keeps
  // India for its dates (#1283); the app's today is the phone's. At 08:00 UTC on 28 Sep it is
  // 1:30 PM on 28 Sep in India and 9:00 PM on 27 Sep in Pago Pago, the day the Expenses are dated.
  it('heads Expenses dated the phone’s today Today after the phone’s zone moves while the app runs (#1298)', async () => {
    const restore = hermesZoneMoved('Asia/Kolkata', 'Pacific/Pago_Pago');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-09-28T08:00:00.000Z') });
    try {
      const app = await renderApp();
      await app.press('Open Maple House');
      expect(app.text()).toContain(`Today${SEPARATOR}Sun 27 Sep`);
    } finally {
      vi.useRealTimers();
      restore();
    }
  });

  // #1302: a Group screen left open, with nothing read or changed, takes the new day when
  // midnight passes. The Expenses are dated 27 Sep.
  it('heads Expenses by the new day when midnight passes on an open, idle Group screen (#1302)', async () => {
    const midnight = new Date(2026, 8, 28).getTime();
    vi.useFakeTimers({ toFake: ['Date'], now: midnight - 300 });
    try {
      const app = await renderApp();
      await app.press('Open Maple House');
      expect(app.text()).toContain(`Today${SEPARATOR}Sun 27 Sep`);
      vi.setSystemTime(midnight + 1000);
      await vi.waitFor(() => expect(app.text()).toContain(`Yesterday${SEPARATOR}Sun 27 Sep`), {
        timeout: 2500,
        interval: 50,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  // #1302: the same open screen when the phone's zone changes while it shows (#1298 fixed what a
  // screen reads when it draws again). The app started in India, at 00:30 on 28 Sep there; the
  // phone then moves to Pago Pago, where it is 8:00 AM on 27 Sep.
  it('heads Expenses by the phone’s new day when its zone changes on an open, idle Group screen (#1302)', async () => {
    let restore = hermesZoneMoved('Asia/Kolkata', 'Asia/Kolkata');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-09-27T19:00:00.000Z') - 300 });
    try {
      const app = await renderApp();
      await app.press('Open Maple House');
      expect(app.text()).toContain(`Yesterday${SEPARATOR}Sun 27 Sep`);
      restore();
      restore = hermesZoneMoved('Asia/Kolkata', 'Pacific/Pago_Pago');
      vi.setSystemTime(Date.parse('2026-09-27T19:00:01.000Z'));
      await vi.waitFor(() => expect(app.text()).toContain(`Today${SEPARATOR}Sun 27 Sep`), {
        timeout: 2500,
        interval: 50,
      });
    } finally {
      vi.useRealTimers();
      restore();
    }
  });

  // #1302: Activity left open takes the new day at midnight too. Midnight is the one that ends
  // the event's own day, wherever the run is.
  it('heads Activity by the new day when midnight passes on an open, idle Group screen (#1302)', async () => {
    const at = new Date(iso);
    const midnight = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime();
    vi.useFakeTimers({ toFake: ['Date'], now: midnight - 300 });
    try {
      const app = await renderApp();
      await app.press('Open Maple House');
      await app.press('Activity');
      const dayHeadings = () =>
        app
          .root()
          .findAll(
            (node) =>
              (node.type as unknown) === 'Text' && node.props.accessibilityRole === 'header',
          )
          .map((node) => node.children.join(''))
          .filter((heading) => heading === 'Today' || heading === 'Yesterday');
      expect(dayHeadings()).toEqual(['Today']);
      vi.setSystemTime(midnight + 1000);
      await vi.waitFor(() => expect(dayHeadings()).toEqual(['Yesterday']), {
        timeout: 2500,
        interval: 50,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the newest Month and never lists its Expenses under an older Month label', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    expect(app.text()).toContain('September 2026');
    expect(app.text()).toContain('September groceries');

    const groupRead = hold();
    app.use((path) => (path === `/api/groups/${groupId}` ? groupRead.respond() : undefined));
    // Past the display freshness window, so the foreground refresh reads again.
    app.clock.now += 31_000;
    app.foreground();
    await groupRead.reached;
    await settle();
    app.use(() => undefined);
    await app.press('Previous month');
    expect(app.text()).toContain('August 2026');
    expect(app.text()).toContain('August rent');
    expect(app.text()).not.toContain('September groceries');

    groupRead.release(json({ data: group, status: 200 }));
    await settle();
    const shown = app.text();
    expect(shown).toContain('August 2026');
    expect(shown).toContain('1\u00a0expense in August');
    expect(shown).toContain('August rent');
    expect(shown).not.toContain('September');
  });

  // Owner decision 2A (#219): the Expenses and Balances read beside a failed Group read show.
  it('keeps the Group’s details with their time, a message and a retry when its read fails, beside Expenses and Balances read again', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    const verifiedAt = refreshedLabel(app.clock.now);
    app.clock.now += 5 * 60_000;
    // A 500, a server fault: an uncoded 503 now counts as can't reach the server (#231).
    app.use((path) => (path === `/api/groups/${groupId}` ? json({}, 500) : undefined));
    await settle(Promise.resolve(app.refreshControl().onRefresh()));

    const retained = `The server could not complete this request. Please try again. Showing Maple House from ${verifiedAt}.`;
    expect(app.text()).toContain(retained);
    expect(app.text()).toContain('September groceries');
    expect(app.text()).toContain('September 2026');
    expect(app.text()).toContain('1\u00a0expense');
    await app.press('Balances');
    expect(app.text()).toContain(retained);
    expect(app.text()).toContain('You owe₹30.00');
    expect(app.refreshControl().refreshing).toBe(false);

    // A retry is not a pull: it keeps the figures and shows the quiet header status only.
    const retried = hold();
    app.use((path) => (path === `/api/groups/${groupId}` ? retried.respond() : undefined));
    app.pressable('Retry Group').props.onPress();
    await retried.reached;
    await settle();
    expect(app.refreshControl().refreshing).toBe(false);
    // The pull read Expenses and Balances again beside the failed Group read; the retry reads the
    // Expenses beside the Group again (#219), so Balances wait to follow them, with their time.
    expect(app.text()).toContain(`Updated ${refreshedLabel(app.clock.now)}`);
    expect(app.text()).not.toContain('Updating');
    expect(app.text()).toContain('You owe₹30.00');

    app.use(() => undefined);
    retried.release(json({ data: group, status: 200 }));
    await settle();
    expect(app.text()).not.toContain('Showing Maple House from');
    expect(app.text()).not.toContain('· refreshing');
    expect(app.text()).toContain('You owe₹30.00');
    expect(app.refreshControl().refreshing).toBe(false);
    await app.press('Expenses');
    expect(app.text()).toContain('September groceries');
  });

  it('opens a Group whose own read fails as Home lists it, with its Expenses and the failure (2A)', async () => {
    const app = await renderApp();
    app.use((path) => (path === `/api/groups/${groupId}` ? json({}, 500) : undefined));
    await app.press('Open Maple House');
    // The note says what failed and what is current; no time it can't know, no offline icon.
    expect(app.text()).toContain(
      'Couldn’t load Maple House’s details. Expenses and balances below are up to date.',
    );
    expect(app.text()).not.toContain('unknown time');
    expect(app.text()).not.toContain('Couldn’t open this Group');
    const icons = screen!.root
      .findAll((node) => (node.type as unknown) === 'Ionicons')
      .map((node) => node.props.name as string);
    expect(icons).toContain('alert-circle-outline');
    expect(icons).not.toContain('cloud-offline-outline');
    expect(app.pressable('Retry Group')).toBeDefined();
    expect(app.text()).toContain('September groceries');
    await app.press('Balances');
    expect(app.text()).toContain('You owe₹30.00');
  });

  it('says only the Expenses are up to date when Balances aren’t answered beside a failed Group read (2A)', async () => {
    const app = await renderApp();
    app.use((path) =>
      path === `/api/groups/${groupId}` || path === `/api/groups/${groupId}/balances`
        ? json({}, 500)
        : undefined,
    );
    await app.press('Open Maple House');
    expect(app.text()).toContain(
      'Couldn’t load Maple House’s details. Expenses below are up to date.',
    );
    expect(app.text()).not.toContain('Expenses and balances below are up to date.');
    expect(app.text()).toContain('September groceries');
  });

  it('keeps Record disabled, and says why, while the Group’s details can’t be read (2A)', async () => {
    const app = await renderApp();
    // Alex is a member too, so Sam's debt to Alex is a payment Sam can record.
    const both = {
      ...group,
      members: [
        ...group.members,
        { user: { ...alex, email: 'alex@x.test' }, role: 'member', joinedAt: iso },
      ],
    };
    app.use((path) =>
      path === '/api/groups'
        ? json({ data: [both], status: 200 })
        : path === `/api/groups/${groupId}`
          ? json({}, 500)
          : undefined,
    );
    await settle(Promise.resolve(app.refreshControl().onRefresh()));
    await app.press('Open Maple House');
    await app.press('Balances');
    const record = app.pressable('Record your payment to Alex');
    expect(record.props.accessibilityState).toEqual({ disabled: true, busy: false });
    expect(record.props.accessibilityHint).toBe(
      'Record is available once Maple House’s details load.',
    );
    expect(app.text()).toContain('Record is available once Maple House’s details load.');
    await app.press('Record your payment to Alex');
    expect(app.controller.getSnapshot().screen).toBe('group');
  });

  it('reopens a recent Group without a request, then shows it with its time while it is read again', async () => {
    const app = await renderApp();
    const reads: string[] = [];
    app.use((path) => {
      reads.push(path);
      return undefined;
    });
    await app.press('Open Maple House');
    const verifiedAt = refreshedLabel(app.clock.now);
    await app.press('Back to Home');
    reads.length = 0;

    // Within the display freshness window: shown at once, nothing read, no progress cue.
    app.clock.now += 20_000;
    await app.press('Open Maple House');
    app.foreground();
    await settle();
    expect(reads).toEqual([]);
    expect(app.text()).toContain('September groceries');
    expect(app.text()).not.toContain('· refreshing');

    // After it: the same figures stay, labelled with when they were verified.
    await app.press('Back to Home');
    app.clock.now += 31_000;
    const groupRead = hold();
    app.use((path) => (path === `/api/groups/${groupId}` ? groupRead.respond() : undefined));
    await app.press('Open Maple House');
    await groupRead.reached;
    await settle();
    // Read in this session: they say so while they're read again, as the progress bar does (#219).
    expect(app.text()).toContain(`Updated ${verifiedAt}`);
    expect(app.text()).not.toContain('Saved');
    expect(app.text()).toContain('September groceries');
    await app.press('Balances');
    // The Expenses, read beside the Group (#219), have answered: Balances wait to follow them,
    // with their time.
    expect(app.text()).toContain(`Updated ${verifiedAt}`);
    expect(app.text()).not.toContain('Updating');
    expect(app.text()).toContain('You owe₹30.00');
    expect(app.refreshControl().refreshing).toBe(false);
    app.use(() => undefined);
    groupRead.release(json({ data: group, status: 200 }));
    await settle();
    expect(app.text()).not.toContain('· refreshing');
    expect(app.text()).toContain('You owe₹30.00');
  });

  it('turns on the pull indicator for a pull, and keeps an automatic refresh silent', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    const expenses = hold();
    app.use((path) => (path.includes('/expenses?') ? expenses.respond() : undefined));

    app.clock.now += 31_000;
    app.foreground();
    await expenses.reached;
    await settle();
    expect(app.refreshControl().refreshing).toBe(false);
    expect(app.text()).not.toContain('· refreshing');
    expect(app.progressbars()).toBe(0);
    expect(app.text()).toContain('September groceries');
    expenses.release(json(page([september])));
    await settle();

    const pulled = hold();
    app.use((path) => (path.includes('/expenses?') ? pulled.respond() : undefined));
    app.refreshControl().onRefresh();
    await pulled.reached;
    await settle();
    expect(app.refreshControl().refreshing).toBe(true);
    expect(app.text()).not.toContain('· refreshing');
    expect(app.text()).toContain('September groceries');
    pulled.release(json(page([september])));
    await settle();
    expect(app.refreshControl().refreshing).toBe(false);
  });
});

describe('App notification callbacks (#839)', () => {
  beforeEach(() => callbacks.attach.mockClear());
  afterEach(() => vi.unstubAllEnvs());
  it('attaches no native notification handler while Android notifications are off', async () => {
    vi.stubEnv('EXPO_PUBLIC_ANDROID_NOTIFICATIONS_ENABLED', '');
    await renderApp();
    expect(callbacks.attach).not.toHaveBeenCalled();
  });
  it('attaches them once when Android notifications are on', async () => {
    vi.stubEnv('EXPO_PUBLIC_ANDROID_NOTIFICATIONS_ENABLED', 'true');
    await renderApp();
    expect(callbacks.attach).toHaveBeenCalledTimes(1);
  });
});

describe('App Settings notification permission on resume', () => {
  afterEach(() => vi.unstubAllEnvs());

  async function settingsWithPermission(initial: 'granted' | 'blocked') {
    vi.stubEnv('EXPO_PUBLIC_ANDROID_NOTIFICATIONS_ENABLED', 'true');
    let permission = initial;
    const read = vi
      .spyOn(notificationDevice, 'permission')
      .mockImplementation(async () => permission);
    const prompt = vi.spyOn(notificationDevice, 'requestPermission');
    const token = vi.spyOn(notificationDevice, 'token');
    const clear = vi.spyOn(notificationDevice, 'clear');
    const requests: string[] = [];
    const app = await renderApp((path, init) => {
      if (!path.startsWith('/api/notifications/device')) return undefined;
      requests.push(init.method ?? 'GET');
      return json({ data: { ...notificationPreferences, payments: false } });
    });
    await app.press('Account and settings');
    return {
      app,
      read,
      prompt,
      token,
      clear,
      requests,
      setPermission: (value: typeof initial) => {
        permission = value;
      },
    };
  }

  it.each([
    ['blocked', 'granted'],
    ['granted', 'blocked'],
  ] as const)(
    'reflects %s → %s on the open Settings screen with one local read',
    async (initial, next) => {
      const { app, read, prompt, token, clear, requests, setPermission } =
        await settingsWithPermission(initial);
      const banner = 'Android is blocking notifications';
      if (initial === 'blocked') {
        expect(app.text()).toContain(banner);
        await app.press('Open Android settings');
      } else expect(app.text()).not.toContain(banner);
      const confirmed = app.controller.getSnapshot().notifications.confirmed;
      const requestCount = requests.length;
      const writes = app.writes.length;
      for (const mock of [read, prompt, token, clear]) mock.mockClear();
      await settle(Promise.resolve(emitAppState('background')));
      setPermission(next);
      await settle(Promise.resolve(emitAppState('active')));
      expect(app.controller.getSnapshot().screen).toBe('settings');
      if (next === 'granted') {
        expect(app.text()).toContain('On for all your Groups');
        expect(app.text()).not.toContain(banner);
      } else {
        expect(app.text()).toContain('Blocked by Android');
        expect(app.text()).toContain(banner);
        expect(app.pressable('Open Android settings')).toBeTruthy();
      }
      expect(app.controller.getSnapshot().notifications.confirmed).toEqual(confirmed);
      expect(read).toHaveBeenCalledOnce();
      expect(prompt).not.toHaveBeenCalled();
      expect(token).not.toHaveBeenCalled();
      expect(clear).not.toHaveBeenCalled();
      expect(requests).toHaveLength(requestCount);
      expect(app.writes).toHaveLength(writes);
    },
  );

  it('does no notification work on resume away from Settings', async () => {
    const { app, read, requests, setPermission } = await settingsWithPermission('granted');
    await app.androidBack();
    expect(app.controller.getSnapshot().screen).not.toBe('settings');
    const requestCount = requests.length;
    read.mockClear();
    await settle(Promise.resolve(emitAppState('background')));
    setPermission('blocked');
    await settle(Promise.resolve(emitAppState('active')));
    expect(read).not.toHaveBeenCalled();
    expect(requests).toHaveLength(requestCount);
  });
});

// #1274: the phone switch, as Settings shows it; the module keeps it for the whole file.
describe('App Settings: Spending by day', () => {
  it('is off at first and turns on from its row, which then says what it counts', async () => {
    const { spendingByDay } = await import('./data/spending-by-day');
    const app = await renderApp();
    try {
      await app.press('Account and settings');
      expect(app.pressable('Spending by day, ').props.accessibilityState).toMatchObject({
        checked: false,
      });
      expect(app.text()).toContain('Off. Home shows your balances and Groups, as it does today.');
      await app.press('Spending by day, ');
      expect(spendingByDay.getSnapshot().enabled).toBe(true);
      expect(app.pressable('Spending by day, ').props.accessibilityState).toMatchObject({
        checked: true,
      });
      expect(app.text()).toContain(
        'On. It counts your share of each Expense. Payments between members are left out.',
      );
    } finally {
      await spendingByDay.select(false);
    }
  });

  it('turned on, puts this Month’s card directly under Your balances, and nothing while off (#1275)', async () => {
    const app = await renderApp();
    try {
      expect(app.text()).not.toContain(`Spending${SEPARATOR}`);
      await app.press('Account and settings');
      await app.press('Spending by day, ');
      await app.androidBack();
      await vi.waitFor(() => expect(app.text()).toContain('₹2,350.00'));
      const text = app.text(),
        card = text.indexOf(`Spending${SEPARATOR}September`);
      expect(text.indexOf('Your balances')).toBeLessThan(card);
      expect(card).toBeLessThan(text.indexOf('Maple House'));
      expect(
        app
          .root()
          .findAll(
            (node) =>
              node.props.accessibilityLabel ===
              'Spending, September. Your share ₹2,350.00. 1\u00a0day with spending. See each day',
          ).length,
      ).toBeGreaterThan(0);
      await spendingByDay.select(false);
      await vi.waitFor(() => expect(app.text()).not.toContain(`Spending${SEPARATOR}`));
    } finally {
      await spendingByDay.select(false);
    }
  });
});

describe('App Spending (#1275, #1276)', () => {
  it('opens from the Home card on this Month, and Back returns Home', async () => {
    const app = await renderApp();
    try {
      await app.press('Account and settings');
      await app.press('Spending by day, ');
      await app.androidBack();
      await vi.waitFor(() => expect(app.text()).toContain('See each day'));
      await app.press('Spending, September');
      await vi.waitFor(() => expect(app.text()).toContain('September 2026'));
      expect(app.controller.getSnapshot().screen).toBe('spending');
      expect(app.text()).toContain(`Your share so far${SEPARATOR}1\u00a0day with spending`);
      expect(app.text()).not.toContain('Your balances');
      expect(await app.androidBack()).toBe(true);
      expect(app.controller.getSnapshot().screen).toBe('groups');
      expect(app.text()).toContain('See each day');
    } finally {
      await spendingByDay.select(false);
    }
  });
});

describe('App Settings sign-out', () => {
  it('lists in Settings everything the sign-out confirmation says is cleared', async () => {
    const app = await renderApp();
    await app.press('Account and settings');
    const panel = app.text();
    expect(panel).toContain('Expense drafts');
    expect(panel).toContain('unresolved payment records and save recovery keys');

    await app.press('Sign out');
    const { title, message } = app.asked();
    expect(title).toBe('Sign out on this device?');
    const [, cleared, advice] = /^Your (.+) will be cleared\. (.+)$/.exec(message!)!;
    expect(panel).toContain(`Sign-out clears your ${cleared} from this device.`);
    // Any interrupted save, not only a Group creation.
    expect(panel).toContain(advice);
    expect(advice).toContain('If a save was interrupted');
  });

  // #646: the app's own sheet, not a stock dialog; only its red action signs out.
  it('asks in a sheet, where Back, a tap outside and Cancel keep the member signed in', async () => {
    const app = await renderApp();
    await app.press('Account and settings');
    const before = app.writes.length;
    for (const how of ['back', 'outside', 'cancel'] as const) {
      await app.press('Sign out');
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(app.asked().labels).toEqual(['Cancel', 'Cancel', 'Sign out']);
      await app.answer(how);
      expect(app.asking()).toBe(false);
      expect(app.writes).toHaveLength(before);
      expect(app.controller.getSnapshot().auth.status).toBe('authenticated');
    }
    await app.press('Sign out');
    await app.answer('action');
    expect(app.asking()).toBe(false);
    expect(app.writes.slice(before)).toEqual(['POST /api/auth/sign-out']);
    expect(app.controller.getSnapshot().auth.status).not.toBe('authenticated');
  });

  it('sends to the web only what Android can’t do, and Tags are managed here (#640)', async () => {
    const app = await renderApp();
    await app.press('Account and settings');
    const panel = app.text();
    expect(panel).toContain(
      'Export a statement, set up recurring Expenses or see Insights in the connected web app.',
    );
    expect(panel).not.toContain('Change roles or remove Group members');
    expect(panel).not.toContain('Tags in the connected web app');
  });

  it('offers Try again and Continue, and no account, when the server doesn’t confirm (#202)', async () => {
    const app = await renderApp();
    const revokes: (string | null)[] = [];
    let answer = 503;
    app.use((path, init) => {
      if (path !== '/api/auth/sign-out') return undefined;
      revokes.push(new Headers(init.headers).get('Cookie'));
      return json({ success: answer === 200 }, answer);
    });
    await app.press('Account and settings');
    await app.press('Sign out');
    await app.answer('action');
    expect(app.text()).toContain('Couldn’t sign out of the server');
    expect(app.text()).not.toContain('Sam Chen');
    expect(app.text()).not.toContain('Maple House');
    expect(revokes).toEqual(['better-auth.session_token=test.signature']);

    await app.press('Try again');
    expect(revokes).toHaveLength(2);
    expect(app.text()).toContain('Couldn’t sign out of the server');

    await app.press('Continue');
    expect(revokes).toHaveLength(2);
    expect(app.text()).not.toContain('Couldn’t sign out of the server');
    expect(app.text()).toContain('Shared expenses.');
    expect(app.text()).not.toContain('Maple House');

    // The next restore revokes the kept cookie, and the sign-in screen stays.
    answer = 200;
    await settle(app.controller.restore());
    expect(revokes).toEqual([
      'better-auth.session_token=test.signature',
      'better-auth.session_token=test.signature',
      'better-auth.session_token=test.signature',
    ]);
    expect(app.text()).toContain('Shared expenses.');
    expect(app.text()).not.toContain('Couldn’t sign out of the server');
  });

  it.each(['the link', 'the return to the app'] as const)(
    'says an invitation opened offline after Continue is saved, when %s comes first (#286)',
    async (first) => {
      const app = await renderApp();
      app.use((path) =>
        path === '/api/auth/sign-out' ? json({ success: false }, 503) : undefined,
      );
      await app.press('Account and settings');
      await app.press('Sign out');
      await app.answer('action');
      await app.press('Continue');
      expect(app.text()).not.toContain('Your invitation is saved');

      // Offline, Sam's link opens the app, which also returns it to the foreground.
      app.use(() => Promise.reject(new TypeError('Network request failed')));
      const open = () => app.controller.openInvitation('http://localhost:4138/join/deadbeef');
      if (first === 'the link') {
        const opening = open();
        app.foreground();
        await settle(opening);
      } else {
        app.foreground();
        await settle(open());
      }
      expect(app.text()).toContain(
        'Your invitation is saved. Sign in to continue, then choose whether to join.',
      );
      expect(app.text()).toContain('Shared expenses.');
      expect(app.text()).not.toContain('Maple House');
    },
  );
});

describe('App Group being created', () => {
  it('discards an uncertain Group from Home only after confirming', async () => {
    const app = await renderApp();
    app.use((path, init) =>
      path === '/api/groups' && init.method === 'POST'
        ? Promise.reject(new Error('Response lost after commit'))
        : undefined,
    );
    app.controller.startCreate();
    app.controller.updateCreation({ name: 'Cabin Weekend' });
    await settle(app.controller.createGroup());
    expect(app.text()).toContain('The Group may have been created.');
    expect(app.creations.size).toBe(1);

    const writes = app.writes.length;
    // Back, as Cancel, keeps the form and its saved submission (#646).
    await app.press('Discard this form');
    expect(app.asked()).toMatchObject({
      title: 'Discard this Group form?',
      cancel: 'Cancel',
      action: 'Discard',
    });
    expect(app.asked().message).toContain('sends nothing');
    await app.answer('back');
    expect(app.asking()).toBe(false);
    expect(app.text()).toContain('The Group may have been created.');
    expect(app.creations.size).toBe(1);
    await app.press('Discard this form');
    await app.answer('action');
    expect(app.text()).not.toContain('The Group may have been created.');
    expect(app.creations.size).toBe(0);
    expect(app.writes).toHaveLength(writes);
  });

  // #646: the app's own sheet; Back and Keep editing keep the entries.
  it('asks in a sheet before the Group form’s Cancel clears it', async () => {
    const app = await renderApp();
    app.controller.startCreate();
    app.controller.updateCreation({ name: 'Cabin Weekend' });
    await settle();
    for (const how of ['back', 'cancel'] as const) {
      await app.press('Cancel');
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(app.asked()).toMatchObject({
        title: 'Discard this Group form?',
        message: 'Your unsaved entries will be cleared.',
        cancel: 'Keep editing',
        action: 'Discard',
      });
      await app.answer(how);
      expect(app.asking()).toBe(false);
      expect(app.controller.getSnapshot()).toMatchObject({
        screen: 'create',
        creation: { draft: { name: 'Cabin Weekend' } },
      });
    }
    await app.press('Cancel');
    await app.answer('action');
    expect(app.controller.getSnapshot().creation.draft.name).toBe('');
  });

  it('opens a new Group on “No expenses yet”, without a pull (#189)', async () => {
    const app = await renderApp();
    const createdId = 'a00000000000000000000020';
    const created = {
      ...group,
      _id: createdId,
      name: 'Cabin Weekend',
      category: 'trip',
      members: [{ user: { ...person, email: user.email }, role: 'admin', joinedAt: iso }],
    };
    app.use((path, init) => {
      if (path === '/api/groups' && init.method === 'POST')
        return json({ data: created, status: 201 }, 201);
      if (path === `/api/groups/${createdId}`) return json({ data: created, status: 200 });
      if (path.startsWith(`/api/groups/${createdId}/expenses?`)) return json(page([]));
      if (path === `/api/groups/${createdId}/balances`)
        return json({
          data: { currency: 'INR', balances: [], debts: [], byCurrency: [] },
          status: 200,
        });
      return undefined;
    });
    app.controller.startCreate();
    app.controller.updateCreation({ name: 'Cabin Weekend' });
    await settle(app.controller.createGroup());
    expect(app.text()).toContain('Cabin Weekend');
    expect(app.text()).toContain('No expenses yet');
    expect(app.refreshControl().refreshing).toBe(false);
  });
});

describe('App Group Activity refresh', () => {
  it('Android Back restores the payment event’s scroll position', async () => {
    const app = await renderApp();
    app.use((path) =>
      path.includes('/activity?')
        ? json({
            ...activityPage,
            data: {
              ...activityPage.data,
              activities: [
                {
                  ...activityPage.data.activities[0],
                  type: 'settlement_recorded',
                  metadata: { amount: 10, currency: 'INR', paidByName: 'Sam', paidToName: 'Alex' },
                },
              ],
            },
          })
        : undefined,
    );
    await app.press('Open Maple House');
    await app.press('Activity');
    await app.scrollTo(900);
    await settle(app.controller.openActivityEvent('d00000000000000000000001', { scrollY: 900 }));
    native.scrollTo.mockClear();
    expect(await app.androidBack()).toBe(true);
    await app.layout(700, 2100);
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 900, animated: false });
  });

  async function onActivity() {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Activity');
    expect(app.text()).toContain('September groceries');
    return app;
  }

  it('shows only the native pull indicator for a pull on Activity', async () => {
    const app = await onActivity();
    const read = hold();
    app.use((path) => (path.includes('/activity?') ? read.respond() : undefined));
    app.refreshControl().onRefresh();
    await read.reached;
    await settle();
    expect(app.refreshControl().refreshing).toBe(true);
    expect(app.progressbars()).toBe(0);
    expect(app.text()).not.toContain('Updating…');
    expect(app.text()).toContain('September groceries');

    app.use(() => undefined);
    read.release(json(activityPage));
    await settle();
    expect(app.refreshControl().refreshing).toBe(false);
  });

  it('keeps an automatic refresh of Activity silent, and shows a retry with one bar', async () => {
    const app = await onActivity();
    const read = hold();
    app.use((path) => (path.includes('/activity?') ? read.respond() : undefined));
    // Past the display freshness window: inside it, the foreground reads nothing (#222, M1-6).
    app.clock.now += 31_000;
    app.foreground();
    await read.reached;
    await settle();
    expect(app.refreshControl().refreshing).toBe(false);
    expect(app.text()).not.toContain('Refreshing');
    expect(app.progressbars()).toBe(0);
    expect(app.text()).toContain('September groceries');
    read.release(json(activityPage));
    await settle();

    const retried = hold();
    app.use((path) => (path.includes('/activity?') ? retried.respond() : undefined));
    await app.press('Group options');
    app.pressable('Refresh').props.onPress();
    await retried.reached;
    await settle();
    // Read in this session: "Updated", and the progress bar says it is read again (#222).
    expect(app.text()).toMatch(/Updated \d/);
    expect(app.progressbars()).toBe(1);
    app.use(() => undefined);
    retried.release(json(activityPage));
    await settle();
    expect(app.text()).not.toContain('· refreshing');
    expect(app.progressbars()).toBe(0);
  });
});

describe('App Trip strip', () => {
  it('sits at the top of a Trip’s scrolling Expenses, and only a Trip’s', async () => {
    const app = await renderApp();
    const tripId = 'a00000000000000000000011';
    const trip = {
      ...group,
      _id: tripId,
      name: 'Goa Friends Trip',
      category: 'trip',
      startDate: '2026-09-17T00:00:00.000Z',
      endDate: '2026-09-20T00:00:00.000Z',
    };
    const lunch = { ...expense('b00000000000000000000011', 'Beach shack lunch'), group: tripId };
    const reads: Record<string, unknown> = {
      '/api/groups': { data: [group, trip], status: 200 },
      [`/api/groups/${tripId}`]: { data: trip, status: 200 },
      [`/api/groups/${tripId}/balances`]: {
        data: { currency: 'INR', balances: [], debts: [], byCurrency: [] },
        status: 200,
      },
    };
    app.use((path) =>
      path.startsWith(`/api/groups/${tripId}/expenses?`)
        ? json(page([lunch]))
        : path in reads
          ? json(reads[path])
          : undefined,
    );
    await settle(app.controller.refresh());
    const strips = (root: ReactTestInstance = screen!.root) =>
      root.findAll(
        (node) => (node.type as unknown) === 'View' && node.props.accessibilityRole === 'image',
      );

    await app.press('Open Maple House');
    expect(app.text()).toContain('September groceries');
    expect(strips()).toHaveLength(0);
    await app.press('Back to Home');

    await app.press('Open Goa Friends Trip');
    expect(app.text()).toContain('Beach shack lunch');
    const [strip, ...others] = strips();
    expect(others).toHaveLength(0);
    expect(strip.props.accessibilityLabel).toBe(
      'Trip from GOA to TRI, 17 to 20 September, 1\u00a0member',
    );
    // Part of the scrolling content, so it scrolls away, and above the Expenses summary.
    const content = screen!.root.findAll((node) => (node.type as unknown) === 'ScrollView')[0];
    expect(strips(content)).toHaveLength(1);
    const shown = app.text();
    expect(shown.indexOf('17–20 Sep')).toBeGreaterThan(-1);
    expect(shown.indexOf('17–20 Sep')).toBeLessThan(shown.indexOf('Spent'));
  });
});

describe('App invitations on Home (#1308)', () => {
  const goaId = 'a00000000000000000000020',
    invitationId = 'd00000000000000000000009';
  const goa = { ...group, _id: goaId, name: 'Goa trip', category: 'trip' };
  /** Sam's pending invitation to Goa trip, from Alex; Join adds Sam to it on the server. */
  const invited = (world: () => { groups: unknown[] }) => {
    let pending = true;
    const handler: Handler = (path, init) => {
      if (path === '/api/invitations')
        return json({
          status: 200,
          data: pending
            ? [
                {
                  _id: invitationId,
                  group: { _id: goaId, name: 'Goa trip', category: 'trip' },
                  invitedBy: { _id: alex._id, name: 'Alex Rivera', email: 'a@x.test' },
                  invitedEmail: user.email,
                  status: 'pending',
                  token: 'secret',
                  expiresAt: '2030-01-01T00:00:00.000Z',
                },
              ]
            : [],
        });
      if (path === `/api/invitations/${invitationId}` && init.method === 'POST') {
        pending = false;
        if ((JSON.parse(String(init.body)) as { action: string }).action === 'accept')
          world().groups.push(goa);
        return json({ status: 200, data: { message: 'Invitation accepted' } });
      }
      return undefined;
    };
    return handler;
  };

  it('shows the card above the Groups; Join lists the Group and its Snackbar opens it', async () => {
    // The world is read only when Join is answered, after the App has rendered.
    const app: Awaited<ReturnType<typeof renderApp>> = await renderApp(invited(() => app.world));
    await settle(Promise.resolve(app.controller.refresh('pull')));
    const text = app.text();
    expect(text).toMatch(/Invitations\s·\s1/);
    expect(text).toMatch(/Alex Rivera invited you\s·\sTrip/);
    expect(text.indexOf('Goa trip')).toBeLessThan(text.indexOf('Maple House'));
    const writes = app.writes.length;
    await app.press('Join Goa trip');
    expect(app.writes.slice(writes)).toEqual([`POST /api/invitations/${invitationId}`]);
    expect(app.text()).toContain('You joined Goa trip');
    expect(app.text()).not.toMatch(/Invitations\s·/);
    expect(app.controller.getSnapshot().groups.data.map(({ name }) => name)).toContain('Goa trip');
    // The Snackbar's own Open, not a Group row's "Open …".
    const open = app
      .root()
      .find(
        (node) =>
          (node.type as unknown) === 'Pressable' && node.props.accessibilityLabel === 'Open',
      );
    await settle(Promise.resolve(open.props.onPress()));
    expect(app.controller.getSnapshot()).toMatchObject({ screen: 'group', detail: { id: goaId } });
  });

  it('Decline removes the card with a Snackbar and no Undo', async () => {
    // The world is read only when Join is answered, after the App has rendered.
    const app: Awaited<ReturnType<typeof renderApp>> = await renderApp(invited(() => app.world));
    await settle(Promise.resolve(app.controller.refresh('pull')));
    await app.press('Decline the invitation to Goa trip');
    expect(app.text()).toContain('Invitation declined');
    expect(app.text()).not.toContain('Goa trip');
    expect(app.text()).not.toContain('Undo');
  });
});

describe('App Members and Group details', () => {
  const openMembers = async (app: Awaited<ReturnType<typeof renderApp>>) => {
    await app.press('Group options');
    await app.press('Members and Group details');
    expect(app.text()).toContain('Members and details');
  };
  const selected = (app: Awaited<ReturnType<typeof renderApp>>) =>
    ['Expenses', 'Balances', 'Activity'].filter(
      (label) => app.pressable(label).props.accessibilityState.selected,
    );

  it('opens from ⋮ as a full screen, and Android Back returns to the destination and scroll', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Balances');
    await app.scrollTo(240);
    await openMembers(app);
    expect(app.text()).toContain('Sam Chen\u00a0· YouMember');
    expect(app.text()).toContain('Expenses shown byMonth');
    expect(() => app.pressable('Balances')).toThrow();

    expect(await app.androidBack()).toBe(true);
    expect(selected(app)).toEqual(['Balances']);
    expect(app.text()).toContain('You owe₹30.00');
    await app.layout(700, 1600);
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 240, animated: false });
  });

  it('the back arrow returns to Activity', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Activity');
    await openMembers(app);
    await app.press('Back to Group');
    expect(selected(app)).toEqual(['Activity']);
    expect(app.text()).toContain('September groceries');
  });

  it('invites from the page through the Invite sheet and the share sheet', async () => {
    const { Share } = await import('react-native');
    const app = await renderApp();
    const inviteUrl = 'http://localhost:4138/join/deadbeef';
    app.use((path) =>
      path === `/api/groups/${groupId}/invite-link`
        ? json({
            data: { inviteCode: 'deadbeef', inviteUrl, expiresAt: '2030-01-15T12:00:00.000Z' },
            status: 200,
          })
        : undefined,
    );
    await app.press('Open Maple House');
    await openMembers(app);
    await app.press('Invite people');
    // Invite opens the Invite sheet (#1307); Share invite link shares as Invite did.
    expect(app.text()).toContain('Invite to Maple House');
    // Mid-month, so the month and year read the same in every time zone.
    expect(app.text()).toMatch(/expires 1[56]\sJan 2030/);
    await app.press('Share invite link');
    expect(Share.share).toHaveBeenLastCalledWith({
      message: `Join our Group on Splitbook: ${inviteUrl}`,
      title: 'Splitbook invitation',
    });
    expect(app.text()).toContain('Members and details');
  });

  it('opens the Invite sheet from the Group’s top bar too, and Back closes it (#1307)', async () => {
    const { Share } = await import('react-native');
    const app = await renderApp();
    const inviteUrl = 'http://localhost:4138/join/deadbeef';
    app.use((path) =>
      path === `/api/groups/${groupId}/invite-link`
        ? json({
            data: { inviteCode: 'deadbeef', inviteUrl, expiresAt: '2030-01-01T00:00:00.000Z' },
            status: 200,
          })
        : undefined,
    );
    await app.press('Open Maple House');
    const shares = vi.mocked(Share.share).mock.calls.length;
    await app.press('Invite people');
    expect(app.controller.getSnapshot().invite).toMatchObject({ status: 'open', screen: 'group' });
    expect(vi.mocked(Share.share).mock.calls.length).toBe(shares);
    await settle(Promise.resolve(app.controller.back()));
    expect(app.controller.getSnapshot().invite.status).toBe('closed');
    expect(app.controller.getSnapshot().screen).toBe('group');
  });

  it('stops showing the Group and its members once a foreground read is refused', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await openMembers(app);
    expect(app.text()).toContain('Sam Chen\u00a0· YouMember');
    // An admin removed Sam on the web while Splitbook was in the background.
    app.use((path) =>
      path === `/api/groups/${groupId}`
        ? json({}, 403)
        : path === '/api/groups'
          ? json({ data: [], status: 200 })
          : undefined,
    );
    // Past the display freshness window, so the foreground refresh reads again.
    app.clock.now += 31_000;
    app.foreground();
    await settle();
    const shown = app.text();
    expect(shown).toContain('Members and details');
    expect(shown).toContain('You no longer have access to this group.');
    expect(shown).not.toContain('Sam Chen');
    expect(shown).not.toContain('Maple House');
    expect(shown).not.toContain('Expenses shown by');
  });
});

describe('App return from an Expense', () => {
  /** `date` is the Date sheet's steps from this Month, such as ['Sunday 20 September 2026']. */
  const addExpense = async (app: Awaited<ReturnType<typeof renderApp>>, date: string[]) => {
    const resolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
      this: Intl.DateTimeFormat,
    ) {
      return { ...resolvedOptions.call(this), locale: 'en-IN' };
    });
    await app.press('Add expense');
    await app.type('Amount, Indian Rupee, required', '12.50');
    await app.type('Description, required', 'Weekly groceries');
    await app.press('Date: ');
    for (const step of date) await app.press(step);
    await app.press('Close Date, keeping your entries');
    await app.press('Tag, required: Choose a Tag');
    await app.press('Tag: Shared');
  };
  const created = (path: string, init: RequestInit) =>
    path === `/api/groups/${groupId}/expenses` && init.method === 'POST'
      ? json({ status: 201, data: { _id: 'b00000000000000000000009', group: groupId } }, 201)
      : undefined;

  it('offers a save that may already be recorded to check, not as a draft to resume', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    app.use((path, init) =>
      path === `/api/groups/${groupId}/expenses` && init.method === 'POST'
        ? Promise.reject(new Error('The response was lost after sending'))
        : undefined,
    );
    await addExpense(app, ['Sunday 20 September 2026']);
    await app.press('Save expense');
    app.use(() => undefined);
    await app.press('Back to Group');

    expect(app.text()).toContain('Save not confirmed');
    expect(() => app.pressable('Resume draft')).toThrow();
    expect(() => app.pressable('Add expense')).toThrow();
    expect(app.pressable('Open to check').props.accessibilityRole).toBe('button');
    await app.press('Check save');
    // The form opens on its locked recovery, without the resume prompt.
    expect(app.text()).toContain('Details are locked until the save is confirmed.');
    expect(app.text()).not.toContain('Resume save recovery');
  });

  it('Android Back returns to the same Group, Month and scroll position', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Previous month');
    await app.scrollTo(420);
    await app.press('Add expense');
    expect(app.text()).toContain('Add expense');
    await app.type('Description, required', 'Kept for later');

    expect(await app.androidBack()).toBe(true);
    expect(app.text()).toContain('August 2026');
    expect(app.text()).toContain('August rent');
    expect(app.text()).not.toContain('September groceries');
    await app.layout(700, 1600);
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 420, animated: false });

    // Leaving never discarded the draft: Expenses offers it, and resuming skips the prompt.
    expect(app.text()).toContain('Draft: Kept for later');
    expect(() => app.pressable('Add expense')).toThrow();
    // The banner and the floating button both resume it.
    const resume = screen!.root.findAll(
      (node) =>
        (node.type as unknown) === 'Pressable' && node.props.accessibilityLabel === 'Resume draft',
    );
    expect(resume).toHaveLength(2);
    await settle(Promise.resolve(resume[1].props.onPress()));
    expect(app.text()).toContain('Add expense');
    expect(app.text()).not.toContain('Unfinished draft');
  });

  it('discards a kept draft from Expenses only after confirming', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Add expense');
    await app.type('Description, required', 'Kept for later');
    await app.press('Back to Group');
    expect(app.text()).toContain('Draft: Kept for later');

    const before = app.writes.length;
    await app.press('Discard draft');
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(app.asked().title).toBe('Discard this expense draft?');
    expect(app.asked().labels).toEqual(['Keep draft', 'Keep draft', 'Discard']);
    // A tap outside keeps it (#646).
    await app.answer('outside');
    expect(app.asking()).toBe(false);
    expect(app.text()).toContain('Draft: Kept for later');
    expect(app.drafts.size).toBe(1);
    await app.press('Discard draft');
    await app.answer('action');
    expect(app.text()).not.toContain('Draft: Kept for later');
    expect(app.drafts.size).toBe(0);
    expect(app.writes).toHaveLength(before);
    expect(app.pressable('Add expense').props.accessibilityRole).toBe('button');
  });

  // #674: the Expense's Discard alert said "draft" while everything around it said "item".
  it.each([
    ['off', 'draft'],
    ['on', 'item'],
  ] as const)(
    'asks before discarding an Expense in the To review rollout’s words (review flag %s)',
    async (flag, word) => {
      vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', flag === 'on' ? 'true' : 'false');
      try {
        const app = await renderApp();
        await app.press('Open Maple House');
        await app.press('Add expense');
        await app.type('Description, required', 'Weekly groceries');
        const before = app.writes.length;
        await app.press('Expense options');
        await app.press(`Discard ${word}, Removes these entries from this device`);

        expect(app.asked()).toMatchObject({
          title: `Discard this expense ${word}?`,
          message: 'Your saved entries will be removed from this device.',
          cancel: `Keep ${word}`,
          action: 'Discard',
        });
        const description = () =>
          app
            .root()
            .find(
              (node) =>
                (node.type as unknown) === 'TextInput' &&
                node.props.accessibilityLabel === 'Description, required',
            ).props.value;
        expect(description()).toBe('Weekly groceries');
        // Its Keep, and Android Back, keep the entries (#646).
        await app.answer('cancel');
        expect(description()).toBe('Weekly groceries');
        await app.press('Expense options');
        await app.press(`Discard ${word}, Removes these entries from this device`);
        await app.answer('back');
        expect(app.asking()).toBe(false);
        expect(description()).toBe('Weekly groceries');
        expect(app.drafts.size).toBe(1);
        await app.press('Expense options');
        await app.press(`Discard ${word}, Removes these entries from this device`);
        await app.answer('action');
        expect(app.writes).toHaveLength(before);
        // Discarding opens the form again, empty.
        expect(description()).toBe('');
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  // #331: on the emulator Home moved up 3dp when its progress bar went.
  it('keeps the progress bar’s room on Home when nothing loads', async () => {
    const app = await renderApp();
    expect(app.progressbars()).toBe(0);
    const json = screen!.toJSON() as ReactTestRendererJSON;
    // The host that holds Home's scrolling content, and what sits just above it.
    const [frame] = findHosts(json, () => true).filter((node) =>
      (node.children ?? []).some(
        (child) => typeof child !== 'string' && child.type === 'ScrollView',
      ),
    );
    const children = frame!.children as ReactTestRendererJSON[];
    const slot = children[children.findIndex((child) => child.type === 'ScrollView') - 1]!;
    expect(slot.props.accessibilityRole).toBeUndefined();
    expect(layoutHeight(slot)).toBe(3);
  });

  // #331: a settled card is shorter than one with an amount; Home's last read shapes the wait.
  it('shapes the Balances placeholder as settled when Home last read the member settled there', async () => {
    const app = await renderApp();
    app.use((path) =>
      path === '/api/user/balances'
        ? json({
            data: {
              buckets: [],
              groups: [{ groupId, balances: [{ currency: 'INR', balance: 0 }] }],
            },
            status: 200,
          })
        : undefined,
    );
    await app.press('Refresh Home');
    const read = hold();
    app.use((path) => (path === `/api/groups/${groupId}/balances` ? read.respond() : undefined));
    await app.press('Open Maple House');
    await app.press('Balances');
    const [placeholder] = app
      .root()
      .findAll(
        (node) =>
          typeof node.type === 'string' &&
          node.props.accessibilityLabel === 'Loading balances' &&
          node.props.accessibilityRole !== 'progressbar',
      );
    // No line as tall as an amount (35dp); a "Settled up" line (20dp) instead.
    const heights = placeholder!
      .findAll((node) => typeof node.type === 'string')
      .map((node) => (node.props.style as { height?: number } | undefined)?.height);
    expect(heights).not.toContain(35);
    expect(heights).toContain(20);
    read.release(json({ data: { byCurrency: [] }, status: 200 }));
    await settle();
  });

  // #331: the record's skeleton takes the shape of what the list row already says about it.
  it('opens an Expense from its row over a skeleton of that record', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    const read = hold();
    app.use((path) =>
      path === `/api/groups/${groupId}/expenses/${september._id}` ? read.respond() : undefined,
    );
    await app.press('September groceries');
    await read.reached;
    const opening = app
      .root()
      .findAll(
        (node) =>
          typeof node.type === 'string' &&
          node.props.accessibilityLabel === 'Opening this Expense…',
      );
    expect(opening).toHaveLength(1);
    const laidOut = opening[0]
      .findAll((node) => (node.type as unknown) === 'Text')
      .flatMap((node) => node.children.filter((child) => typeof child === 'string'));
    // Its texts are laid out, unseen, under the skeleton: the row's, not a stand-in's.
    expect(laidOut).toContain('September groceries');
    expect(laidOut).toContain('₹10.00');
    expect(opening[0].props.accessibilityState).toEqual({ busy: true });
    read.release(json({ status: 200, data: { ...september, revision: 0, isDeleted: false } }));
    await settle();
    expect(app.text()).toContain('You paid your share');
  });

  // The navigation map: Edit → Save → back to the record (#635).
  it('returns to the Expense’s record after its edit is saved, with the note, and Back goes to the Group', async () => {
    const app = await renderApp();
    let saved = { ...september, revision: 0, isDeleted: false };
    const patches: unknown[] = [];
    app.use((path, init) => {
      if (path === `/api/groups/${groupId}/expenses/${september._id}`) {
        if (init.method === 'PATCH') {
          patches.push(JSON.parse(String(init.body)));
          saved = { ...saved, description: 'September groceries and milk', revision: 1 };
        }
        return json({ status: 200, data: saved });
      }
      if (path.includes('/expenses?')) return json(page([saved]));
    });
    await app.press('Open Maple House');
    await app.press('September groceries');
    await app.press('Edit expense');
    await app.type('Description, required', 'September groceries and milk');
    await app.press('Save changes');

    expect(patches).toEqual([{ description: 'September groceries and milk' }]);
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'expense',
      expense: { status: 'detail', requestedExpenseId: september._id },
    });
    expect(app.text()).toContain('Expense updated.');
    expect(app.text()).toContain('September groceries and milk');
    expect(app.text()).toContain('You paid your share');
    expect(app.pressable('Edit expense')).toBeDefined();

    expect(await app.androidBack()).toBe(true);
    expect(app.controller.getSnapshot().screen).toBe('group');
    expect(app.text()).toContain('September 2026');
    expect(app.text()).toContain('September groceries and milk');
  });

  // Owner decision (#655): the record's note offers "View in {Month}", which opens Expenses at
  // the edited Expense's Month with its row highlighted.
  it.each(['light', 'dark'] as const)(
    'offers View in the edited Expense’s Month on its record, a full-size button at 130%% text in %s, that opens Expenses there with the row highlighted',
    async (mode) => {
      setWindow({ fontScale: 1.3 });
      const appearance = runtime.appearance;
      runtime.appearance = { ...appearance, mode };
      try {
        const app = await renderApp();
        const moved = {
          ...september,
          date: '2026-08-15T00:00:00.000Z',
          revision: 1,
          isDeleted: false,
        };
        let edited = false;
        app.use((path, init) => {
          if (path === `/api/groups/${groupId}/expenses/${september._id}`) {
            if (init.method === 'PATCH') edited = true;
            return json({
              status: 200,
              data: edited ? moved : { ...september, revision: 0, isDeleted: false },
            });
          }
          if (path.includes('/expenses?') && edited) {
            const from = new URL(path, 'http://local').searchParams.get('dateFrom');
            return json(
              page(from === expenseMonthRange('2026-08').dateFrom ? [august, moved] : []),
            );
          }
        });
        await app.press('Open Maple House');
        await app.press('September groceries');
        await app.press('Edit expense');
        await settle(app.controller.updateExpenseDraft({ date: '2026-08-15' }));
        await app.press('Save changes');
        expect(app.controller.getSnapshot()).toMatchObject({
          screen: 'expense',
          expense: { status: 'detail', viewMonth: '2026-08' },
        });
        expect(app.text()).toContain('Expense updated.');
        // The Month as the Expenses tab spells it, on the note's own colours in this appearance.
        const action = app.pressable('View in August 2026');
        expect(action.props.accessibilityLabel).toBe('View in August 2026');
        expect(action.props.accessibilityRole).toBe('button');
        expect(action.props.style({ pressed: false }).minHeight).toBe(48);
        const note = app
          .root()
          .findAll(
            (node) =>
              typeof node.type === 'string' &&
              flatten(node.props.style).backgroundColor === getSemanticTokens(mode).info.bg,
          )
          .find((node) => node.findAll((inner) => inner === action).length > 0);
        expect(note).toBeDefined();

        await app.press('View in August 2026');
        expect(app.controller.getSnapshot()).toMatchObject({
          screen: 'group',
          destination: 'expenses',
          financial: { month: '2026-08' },
        });
        expect(app.text()).toContain('August 2026');
        expect(screen!.root.findByType(GroupExpensesView).props.savedExpenseId).toBe(september._id);
      } finally {
        runtime.appearance = appearance;
      }
    },
  );

  // Owner decision for #664: × on an edit begun on the record returns to that record, keeping the
  // edit, which the record offers beside the saved Expense. Every other close names the Group.
  it.each(['light', 'dark'] as const)(
    'names where × goes on each path, and offers the kept edit on the record, in %s at 130% text',
    async (mode) => {
      setWindow({ width: 360, height: 640, fontScale: 1.3 });
      const appearance = runtime.appearance;
      runtime.appearance = { ...appearance, mode };
      try {
        const app = await renderApp();
        app.use((path) =>
          path === `/api/groups/${groupId}/expenses/${september._id}`
            ? json({ status: 200, data: { ...september, revision: 0, isDeleted: false } })
            : undefined,
        );
        /** The ×'s label: an icon button, named for TalkBack only. */
        const close = () =>
          app
            .root()
            .findAll(
              (node) =>
                (node.type as unknown) === 'Pressable' &&
                /, keeping your /.test(String(node.props.accessibilityLabel)),
            )
            .map((node) => node.props.accessibilityLabel as string);
        const pressClose = async () => {
          const [button] = app
            .root()
            .findAll(
              (node) =>
                (node.type as unknown) === 'Pressable' &&
                /, keeping your /.test(String(node.props.accessibilityLabel)),
            );
          await settle(Promise.resolve(button.props.onPress()));
        };
        const drawn = (node: ReactTestRendererJSON | string): string =>
          typeof node === 'string' ? node : (node.children ?? []).map(drawn).join('');
        /** The top bar, which keeps the title and Group beside × at this size (#639). */
        const topBar = () =>
          findHosts(
            screen!.toJSON(),
            (props, type) => type === 'View' && flatten(props.style).minHeight === 64,
          )[0] as ReactTestRendererJSON;
        await app.press('Open Maple House');

        // A new Expense: back to the Group.
        await app.press('Add expense');
        expect(close()).toEqual(['Back to Group, keeping your draft']);
        expect(unreadText(topBar(), 1.3, 360, { cutOnce: true })).toEqual([]);
        await pressClose();
        expect(app.controller.getSnapshot().screen).toBe('group');

        // Edit on the record: back to the Expense.
        await app.press('September groceries');
        await app.press('Edit expense');
        await app.type('Description, required', 'September groceries and milk');
        expect(close()).toEqual(['Back to the Expense, keeping your draft']);
        expect(unreadText(topBar(), 1.3, 360, { cutOnce: true })).toEqual([]);
        await pressClose();
        expect(app.controller.getSnapshot()).toMatchObject({
          screen: 'expense',
          expense: {
            status: 'detail',
            draft: { description: 'September groceries' },
            groupDraft: { description: 'September groceries and milk' },
          },
        });
        // The saved Expense, not the edit, with the edit offered as a kept one is today.
        expect(app.text()).toContain('September groceries');
        expect(app.text()).not.toContain('September groceries and milk');
        expect(app.text()).toContain('Unfinished draft');
        expect(app.pressable('Resume draft').props.accessibilityRole).toBe('button');
        expect(app.pressable('Discard draft').props.accessibilityRole).toBe('button');
        const [offer] = findHosts(
          screen!.toJSON(),
          (props, type) =>
            type === 'View' &&
            flatten(props.style).backgroundColor === getSemanticTokens(mode).info.bg,
        ).filter((node) => drawn(node as ReactTestRendererJSON).includes('Unfinished draft'));
        expect(offer).toBeDefined();
        // In the record's column, inset 16dp from each edge.
        expect(unreadText(offer, 1.3, 360 - 32, { cutOnce: true })).toEqual([]);
        expect(unreadText(topBar(), 1.3, 360, { cutOnce: true })).toEqual([]);
        // A font size or dark mode change recreates the activity: the record and offer stay.
        await app.recreate();
        expect(app.text()).toContain('Unfinished draft');

        // Resumed there, the edit still closes to the Expense.
        await app.press('Resume draft');
        expect(close()).toEqual(['Back to the Expense, keeping your draft']);
        await pressClose();
        expect(app.controller.getSnapshot().expense).toMatchObject({
          status: 'detail',
          groupDraft: { description: 'September groceries and milk' },
        });
        // Back from the record goes to the Group, which offers the kept edit.
        expect(await app.androidBack()).toBe(true);
        expect(app.text()).toContain('Draft: September groceries and milk');

        // The Expense's row, with its kept edit: back to the Group.
        await app.press('September groceries');
        expect(app.text()).toContain('Unfinished draft');
        expect(close()).toEqual(['Back to Group, keeping your draft']);
        await app.press('Resume draft');
        expect(close()).toEqual(['Back to Group, keeping your draft']);
        await pressClose();
        expect(app.controller.getSnapshot().screen).toBe('group');

        // The Group's kept-draft banner: back to the Group.
        const [banner] = app
          .root()
          .findAll(
            (node) =>
              (node.type as unknown) === 'Pressable' &&
              node.props.accessibilityLabel === 'Resume draft',
          );
        await settle(Promise.resolve(banner.props.onPress()));
        expect(app.controller.getSnapshot().expense.status).toBe('editing');
        expect(close()).toEqual(['Back to Group, keeping your draft']);
        expect(unreadText(topBar(), 1.3, 360, { cutOnce: true })).toEqual([]);
        await pressClose();
        expect(app.controller.getSnapshot().screen).toBe('group');

        // Home's draft row: back to the Group.
        expect(await app.androidBack()).toBe(true);
        await app.press('Draft, September groceries and milk');
        await app.press('Resume draft');
        expect(close()).toEqual(['Back to Group, keeping your draft']);
        await pressClose();
        expect(app.controller.getSnapshot()).toMatchObject({
          screen: 'group',
          detail: { id: groupId },
        });
      } finally {
        runtime.appearance = appearance;
      }
    },
  );

  it('the top-bar back arrow names the Group it returns to', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Add expense');
    await app.press('Back to Group');
    expect(app.text()).toContain('September 2026');
    expect(app.text()).toContain('September groceries');
  });

  /** Activity names September groceries; its event opens the record from 300 down. */
  const openFromActivity = async (app: Awaited<ReturnType<typeof renderApp>>) => {
    const [event] = activityPage.data.activities;
    app.use((path) =>
      path.startsWith(`/api/groups/${groupId}/activity?`)
        ? json({
            ...activityPage,
            data: {
              ...activityPage.data,
              activities: [{ ...event, metadata: { ...event.metadata, expenseId: september._id } }],
            },
          })
        : path === `/api/groups/${groupId}/expenses/${september._id}`
          ? json({ status: 200, data: { ...september, revision: 0, isDeleted: false } })
          : undefined,
    );
    await app.press('Open Maple House');
    await app.press('Activity');
    await app.scrollTo(300);
    await app.press('You added September groceries');
  };

  it('opens an Expense from its Activity event, and Back returns to Activity at the same place', async () => {
    const app = await renderApp();
    await openFromActivity(app);
    expect(app.text()).toContain('September groceries');
    expect(app.text()).toContain('You paid your share');
    expect(app.pressable('Back to Activity')).toBeTruthy();

    expect(await app.androidBack()).toBe(true);
    expect(app.text()).toContain('Changes in this Group');
    await app.layout(700, 1600);
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 300, animated: false });
  });

  it('settles on the nearest place when the Activity it returns to is shorter', async () => {
    const app = await renderApp();
    await openFromActivity(app);
    expect(await app.androidBack()).toBe(true);
    await app.layout(700, 800);
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 100, animated: false });
    // Activity is shown, so content that grows later doesn't move the member.
    native.scrollTo.mockClear();
    await app.layout(700, 1600);
    expect(native.scrollTo).not.toHaveBeenCalled();
  });

  it('confirms a save in the Month shown without offering another Month', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    app.use(created);
    await addExpense(app, ['Sunday 20 September 2026']);
    await app.press('Save expense');

    expect(app.text()).toContain('Expense saved\u00a0· Weekly groceries');
    expect(app.text()).toContain('September 2026');
    expect(() => app.pressable('View in')).toThrow();
  });

  it('keeps the Month after saving into another and switches only when asked', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    app.use(created);
    await addExpense(app, ['Previous month', 'Saturday 15 August 2026']);
    await app.press('Save expense');

    expect(app.text()).toContain('Expense saved\u00a0· Weekly groceries');
    expect(app.text()).toContain('September 2026');
    expect(app.text()).toContain('September groceries');
    await app.press('View in August');
    expect(app.text()).toContain('August 2026');
    expect(app.text()).toContain('August rent');
    expect(app.text()).not.toContain('Expense saved');
  });
});

/** Native parent-relative coordinates through either of Card's body shapes. */
function layNativeRow(pressed: ReactTestInstance, rowY: number, height = 60, originY = 80) {
  let node: ReactTestInstance | null = pressed;
  const places: ReactTestInstance[] = [];
  while (node && places.length < 4) {
    if ((node.type as unknown) === 'View' && node.props.onLayout) places.push(node);
    node = node.parent;
  }
  let parent = places[1].parent;
  while (parent && typeof parent.type !== 'string') parent = parent.parent;
  const dayY = Number(flatten(parent!.props.style).borderWidth ?? 0);
  // The fade body is itself laid out inside the Card; direct day children need no intermediate y.
  if (parent!.props.onLayout) {
    let card = parent!.parent;
    while (card && typeof card.type !== 'string') card = card.parent;
    act(() =>
      parent!.props.onLayout({
        nativeEvent: {
          layout: {
            y: Number(flatten(card!.props.style).borderWidth ?? 0),
            height,
          },
        },
      }),
    );
  }
  act(() =>
    places.forEach((place, index) =>
      place.props.onLayout({
        nativeEvent: { layout: { y: [rowY, dayY, 200, originY][index], height } },
      }),
    ),
  );
  return parent!.type;
}

describe('App Expense window (#219)', () => {
  // September has 6 pages of 20 fictional Expenses.
  const septemberPage = (number: number) => ({
    ...page(
      Array.from({ length: 20 }, (_, row) =>
        expense(
          `e${String(number * 100 + row).padStart(23, '0')}`,
          `Fictional row ${number}-${row + 1}`,
        ),
      ),
    ),
  });
  const sixPages = (path: string) => {
    if (!path.includes('/expenses?')) return undefined;
    const number = Number(new URL(path, 'http://local').searchParams.get('page'));
    const answer = septemberPage(number);
    answer.data.pagination = { page: number, limit: 20, total: 120, totalPages: 6 };
    answer.data.summary = { ...answer.data.summary, count: 120 };
    return json(answer);
  };

  const layReturnRow = (
    app: Awaited<ReturnType<typeof renderApp>>,
    label: string,
    rowY: number,
  ) => {
    layNativeRow(app.pressable(label), rowY);
  };

  it.each(['deleted', 'moved to another Month'])(
    'falls back to the clamped offset when its anchor was %s (#225)',
    async () => {
      const app = await renderApp();
      const anchorId = `e${String(5 * 100).padStart(23, '0')}`;
      const expenseId = `e${String(5 * 100 + 4).padStart(23, '0')}`;
      let gone = false;
      app.use((path) => {
        if (path === `/api/groups/${groupId}/expenses/${expenseId}`)
          return json({
            status: 200,
            data: { ...expense(expenseId, 'Fictional row 5-5'), revision: 0, isDeleted: false },
          });
        if (!path.includes('/expenses?')) return undefined;
        const number = Number(new URL(path, 'http://local').searchParams.get('page'));
        const answer = septemberPage(number);
        answer.data.pagination = { page: number, limit: 20, total: 120, totalPages: 6 };
        answer.data.summary = { ...answer.data.summary, count: 120 };
        if (gone)
          answer.data.expenses = answer.data.expenses.filter(
            (row) => !(row && typeof row === 'object' && '_id' in row && row._id === anchorId),
          );
        return json(answer);
      });
      await app.press('Open Maple House');
      for (let number = 2; number <= 6; number++) await app.press('Load more expenses');
      layReturnRow(app, 'Fictional row 5-1,', 4200);
      await app.scrollTo(4500);
      await app.press('Fictional row 5-5');
      expect(app.controller.getSnapshot().expense.returnTo?.anchor?.key).toBe(anchorId);
      gone = true;
      await app.androidBack();
      native.scrollTo.mockClear();
      await app.layout(700, 1200);
      await settle(new Promise((resolve) => setTimeout(resolve, 0)));
      expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 500, animated: false });
    },
  );

  it.each(['drag', 'Month change'])(
    'cancels a row return after layout when the member chooses a %s (#225)',
    async (choice) => {
      const app = await renderApp();
      const expenseId = `e${String(5 * 100 + 4).padStart(23, '0')}`;
      app.use((path) =>
        path === `/api/groups/${groupId}/expenses/${expenseId}`
          ? json({
              status: 200,
              data: { ...expense(expenseId, 'Fictional row 5-5'), revision: 0, isDeleted: false },
            })
          : sixPages(path),
      );
      await app.press('Open Maple House');
      for (let number = 2; number <= 6; number++) await app.press('Load more expenses');
      layReturnRow(app, 'Fictional row 5-1,', 4200);
      await app.scrollTo(4500);
      await app.press('Fictional row 5-5');
      await app.androidBack();
      native.scrollTo.mockClear();
      let selection: Promise<unknown> | undefined;
      // Deliver layout and the member's input before yielding to the queued return timer.
      // Awaiting layout first can let that timer scroll before the cancellation under test.
      act(() => {
        layReturnRow(app, 'Fictional row 5-1,', 4500);
        void app.layout(700, 6500);
        if (choice === 'drag')
          app
            .root()
            .findAll((node) => (node.type as unknown) === 'ScrollView')[0]
            .props.onScrollBeginDrag();
        else selection = app.controller.selectMonth('2026-08');
      });
      await settle(selection);
      expect(native.scrollTo).not.toHaveBeenCalled();
      // Subsequent native layout callbacks cannot resurrect the cancelled return.
      await app.layout(700, 7000);
      await settle(new Promise((resolve) => setTimeout(resolve, 0)));
      expect(native.scrollTo).not.toHaveBeenCalled();
    },
  );

  it('keeps the same row point when Back changes a faded Card to direct children (#225 coordinate)', async () => {
    const app = await renderApp();
    const expenseId = `e${String(5 * 100 + 4).padStart(23, '0')}`;
    const first = hold();
    let pendingFirst = true;
    app.use((path) =>
      pendingFirst && path.includes('/expenses?')
        ? first.respond()
        : path === `/api/groups/${groupId}/expenses/${expenseId}`
          ? json({
              status: 200,
              data: { ...expense(expenseId, 'Fictional row 5-5'), revision: 0, isDeleted: false },
            })
          : sixPages(path),
    );
    await app.press('Open Maple House');
    await first.reached;
    await settle();
    pendingFirst = false;
    first.release(sixPages(`/api/groups/${groupId}/expenses?page=1`)!);
    await settle();
    for (let number = 2; number <= 6; number++) await app.press('Load more expenses');
    const layNative = (label: string, rowY: number) => layNativeRow(app.pressable(label), rowY);
    expect(layNative('Fictional row 5-1,', 4200)).toBe('AnimatedView');
    layNative('Fictional row 5-5', 4440);
    await app.layout(700, 6500);
    await app.scrollTo(4500);
    await app.press('Fictional row 5-5');
    await app.androidBack();
    native.scrollTo.mockClear();
    expect(layNative('Fictional row 5-1,', 4500)).toBe('View');
    layNative('Fictional row 5-5', 4740);
    await app.layout(700, 6500);
    await settle(new Promise((resolve) => setTimeout(resolve, 0)));
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 4800, animated: false });
  });

  it('returns to the first visible Expense row after layouts above it grow (#225)', async () => {
    const app = await renderApp();
    const expenseId = `e${String(5 * 100 + 4).padStart(23, '0')}`;
    app.use((path) =>
      path === `/api/groups/${groupId}/expenses/${expenseId}`
        ? json({
            status: 200,
            data: { ...expense(expenseId, 'Fictional row 5-5'), revision: 0, isDeleted: false },
          })
        : sixPages(path),
    );
    await app.press('Open Maple House');
    for (let number = 2; number <= 6; number++) await app.press('Load more expenses');
    layReturnRow(app, 'Fictional row 5-1,', 4200);
    layReturnRow(app, 'Fictional row 5-5', 4440);
    await app.layout(700, 6500);
    await app.scrollTo(4500);
    await app.press('Fictional row 5-5');
    expect(app.controller.getSnapshot().expense.status).toBe('detail');
    expect(app.controller.getSnapshot().expense.returnTo?.anchor).toEqual({
      key: `e${String(5 * 100).padStart(23, '0')}`,
      offset: 19,
    });
    await app.androidBack();
    native.scrollTo.mockClear();
    // The first visible row moved down by 300 dp; Back keeps the same point in that row.
    layReturnRow(app, 'Fictional row 5-1,', 4500);
    layReturnRow(app, 'Fictional row 5-5', 4740);
    await app.layout(700, 6500);
    await settle(new Promise((resolve) => setTimeout(resolve, 0)));
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 4800, animated: false });
  });

  it('keeps the row on screen when the newest page drops: it scrolls from where the slide began', async () => {
    const app = await renderApp();
    app.use(sixPages);
    await app.press('Open Maple House');
    for (let number = 2; number <= 5; number += 1) await app.press('Load more expenses');
    await app.scrollTo(5000);
    native.scrollTo.mockClear();
    await app.press('Load more expenses');
    expect(app.text()).toContain('Fictional row 6-20');
    expect(app.text()).not.toContain('Fictional row 1-1');
    // The list is shorter now, so Android has already clamped the offset before the shift lands.
    await app.scrollTo(4200);
    const view = screen!.root.findByType(GroupExpensesView);
    act(() => view.props.onShift(-1140));
    expect(native.scrollTo).toHaveBeenLastCalledWith({
      y: 5000 - 1140,
      animated: false,
    });
    // Only the slide's own shift starts from there.
    act(() => view.props.onShift(-60));
    expect(native.scrollTo).toHaveBeenLastCalledWith({
      y: 5000 - 1140 - 60,
      animated: false,
    });
  });

  // The device check of 3087a26 (#219): the last throttled scroll event came up to 50 dp before
  // where a drag or fling stopped, and the view moved by as much.
  it.each(['drag', 'fling'] as const)(
    'shifts from where the %s stopped, which the last scroll event can miss',
    async (by) => {
      const app = await renderApp();
      app.use(sixPages);
      await app.press('Open Maple House');
      for (let number = 2; number <= 5; number += 1) await app.press('Load more expenses');
      await app.scrollTo(4968);
      await app.scrollEnd(5000, by);
      native.scrollTo.mockClear();
      await app.press('Load more expenses');
      const view = screen!.root.findByType(GroupExpensesView);
      act(() => view.props.onShift(-1140));
      expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 5000 - 1140, animated: false });
    },
  );

  it('moves the view down by the rows Load newer brings back above the one on screen', async () => {
    const app = await renderApp();
    app.use(sixPages);
    await app.press('Open Maple House');
    for (let number = 2; number <= 6; number += 1) await app.press('Load more expenses');
    await app.scrollTo(40);
    await app.scrollEnd(60, 'fling');
    native.scrollTo.mockClear();
    await app.press('Load newer expenses');
    expect(app.text()).toContain('Fictional row 1-1');
    const view = screen!.root.findByType(GroupExpensesView);
    act(() => view.props.onShift(1140));
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 60 + 1140, animated: false });
  });

  // The device recheck of a31f3e8 (#219): an edit at the list's end came back one row short, as the
  // list dropped Load more while its window was read again. The edit returns to its record first
  // (#635), and Back from there to the list.
  it('returns an edit made at the list’s end to its place: the list keeps Load more while read again', async () => {
    const app = await renderApp();
    app.use(sixPages);
    await app.press('Open Maple House');
    for (let number = 2; number <= 5; number += 1) await app.press('Load more expenses');
    await app.scrollTo(4980);
    await app.scrollEnd(5000, 'fling');
    const id = `e${String(5 * 100 + 18).padStart(23, '0')}`;
    const record = { ...expense(id, 'Fictional row 5-19'), revision: 0, isDeleted: false };
    let edited = false;
    /** The window's pages, with the edited row once the edit is saved. */
    const pages = (path: string) => {
      if (!path.includes('/expenses?')) return undefined;
      const number = Number(new URL(path, 'http://local').searchParams.get('page'));
      const answer = septemberPage(number);
      answer.data.pagination = { page: number, limit: 20, total: 120, totalPages: 6 };
      answer.data.summary = { ...answer.data.summary, count: 120 };
      answer.data.expenses = (answer.data.expenses as ReturnType<typeof expense>[]).map((row) =>
        edited && row._id === id ? { ...row, description: 'Fictional row 5-19 r' } : row,
      );
      return json(answer);
    };
    // Once the member goes Back, the window's pages answer only when released.
    let holding = false;
    const held: (() => void)[] = [];
    app.use((path, init) => {
      if (path === `/api/groups/${groupId}/expenses/${id}`) {
        if (init.method === 'PATCH') edited = true;
        return json({
          status: 200,
          data: edited ? { ...record, description: 'Fictional row 5-19 r', revision: 1 } : record,
        });
      }
      if (holding && path.includes('/expenses?'))
        return new Promise<FetchResponse>((resolve) => held.push(() => resolve(pages(path)!)));
      return pages(path);
    });
    await app.press('Fictional row 5-19');
    await settle(app.controller.editExpense());
    await settle(app.controller.updateExpenseDraft({ description: 'Fictional row 5-19 r' }));
    await settle(app.controller.saveExpense());
    expect(app.text()).toContain('Expense updated.');
    holding = true;
    native.scrollTo.mockClear();
    const returning = app.controller.back();
    await settle();
    // Back on Expenses while the window is read again: Load more holds its place, disabled, so
    // the list is as long as when the member left it, and the return lands where it began.
    expect(held.length).toBeGreaterThan(0);
    expect(app.pressable('Load more expenses').props.accessibilityState).toEqual({
      disabled: true,
      busy: false,
    });
    await app.layout(700, 5700);
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 5000, animated: false });
    holding = false;
    while (held.length) {
      held.shift()!();
      await settle();
    }
    await settle(Promise.resolve(returning));
    expect(app.text()).toContain('Fictional row 5-19 r');
    expect(app.pressable('Load more expenses').props.accessibilityState).toEqual({
      disabled: false,
      busy: false,
    });
  });

  it('returns to where scrolling stopped after an Expense opened from the list', async () => {
    const app = await renderApp();
    const opened = `e${String(102).padStart(23, '0')}`;
    app.world.expenseRecords[groupId] = {
      [opened]: { ...expense(opened, 'Fictional row 1-3'), revision: 0, isDeleted: false },
    };
    app.use(sixPages);
    await app.press('Open Maple House');
    await app.scrollTo(220);
    await app.scrollEnd(240, 'drag');
    await app.press('Fictional row 1-3');
    expect(await app.androidBack()).toBe(true);
    await app.layout(700, 2600);
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 240, animated: false });
  });
});
describe('App Activity window (#222)', () => {
  // Maple House has 6 pages of 20 fictional events.
  const sixPages = (path: string) => {
    if (!path.startsWith(`/api/groups/${groupId}/activity?`)) return undefined;
    const number = Number(new URL(path, 'http://local').searchParams.get('page'));
    const [event] = activityPage.data.activities;
    return json({
      status: 200,
      data: {
        activities: Array.from({ length: 20 }, (_, row) => ({
          ...event,
          _id: `d${String(number * 100 + row).padStart(23, '0')}`,
          metadata: { ...event.metadata, description: `Fictional event ${number}-${row + 1}` },
        })),
        pagination: { page: number, limit: 20, total: 120, totalPages: 6 },
      },
    });
  };

  it('returns to the same Activity row after its Expense opens from a slid window (#225)', async () => {
    const app = await renderApp();
    const expenseId = september._id;
    app.use((path) => {
      if (path === `/api/groups/${groupId}/expenses/${expenseId}`)
        return json({ status: 200, data: { ...september, revision: 0, isDeleted: false } });
      if (!path.startsWith(`/api/groups/${groupId}/activity?`)) return undefined;
      const number = Number(new URL(path, 'http://local').searchParams.get('page'));
      const [event] = activityPage.data.activities;
      return json({
        status: 200,
        data: {
          activities: Array.from({ length: 20 }, (_, row) => ({
            ...event,
            _id: `d${String(number * 100 + row).padStart(23, '0')}`,
            metadata: {
              ...event.metadata,
              expenseId,
              description: `Fictional event ${number}-${row + 1}`,
            },
          })),
          pagination: { page: number, limit: 20, total: 120, totalPages: 6 },
        },
      });
    });
    await app.press('Open Maple House');
    await app.press('Activity');
    for (let number = 2; number <= 6; number++) await app.press('Load older activity');
    const lay = (rowY: number) =>
      layNativeRow(app.pressable('You added Fictional event 5-5,'), rowY, 160);
    lay(4200);
    await app.layout(700, 6500);
    await app.scrollTo(4500);
    await app.press('You added Fictional event 5-5,');
    expect(app.controller.getSnapshot().expense.status).toBe('detail');
    expect(app.controller.getSnapshot().expense.returnTo?.anchor).toEqual({
      key: `d${String(5 * 100 + 4).padStart(23, '0')}`,
      offset: 19,
    });
    await app.androidBack();
    native.scrollTo.mockClear();
    lay(4500);
    await app.layout(700, 6500);
    await settle(new Promise((resolve) => setTimeout(resolve, 0)));
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 4800, animated: false });
  });

  it('keeps the event on screen when the newest page drops: it scrolls from where the slide began', async () => {
    const app = await renderApp();
    app.use(sixPages);
    await app.press('Open Maple House');
    await app.press('Activity');
    for (let number = 2; number <= 5; number += 1) await app.press('Load older activity');
    await app.scrollTo(4968);
    await app.scrollEnd(5000, 'fling');
    native.scrollTo.mockClear();
    await app.press('Load older activity');
    expect(app.text()).toContain('Fictional event 6-20');
    expect(app.text()).not.toContain('Fictional event 1-1');
    expect(app.pressable('Load newer activity')).toBeTruthy();
    // The list is shorter now, so Android has already clamped the offset before the shift lands.
    await app.scrollTo(4200);
    const view = screen!.root.findByType(GroupActivity);
    act(() => view.props.onShift(-1140));
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 5000 - 1140, animated: false });
    // Only the slide's own shift starts from there.
    act(() => view.props.onShift(-60));
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 5000 - 1140 - 60, animated: false });
  });

  // The device check of 99f96d6 (A15): at the list's end, a foreground past the window with
  // Splitbook out of reach. Load older stays, below the events kept; what moved the list there
  // was the offline banner shown above it.
  it('keeps Load older at the list end when a foreground re-read fails offline', async () => {
    const app = await renderApp();
    app.use(sixPages);
    await app.press('Open Maple House');
    await app.press('Activity');
    for (let number = 2; number <= 5; number += 1) await app.press('Load older activity');
    app.clock.now += 34_000;
    app.use(() => Promise.reject(new TypeError('Network request failed')));
    app.foreground();
    await settle();
    expect(app.text()).toContain('Couldn’t update Activity');
    expect(app.text()).toContain('Fictional event 5-20');
    const older = app.pressable('Load older activity');
    expect(older.props.accessibilityState).toMatchObject({ disabled: true });
    // Back online, it is offered again once the events are read.
    app.use(sixPages);
    await settle(app.controller.refresh('pull'));
    expect(app.pressable('Load older activity').props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });

  // The device checks of 99f96d6 (A11j-l) and 048bf59 (R2): a payment recorded on page 2 opened
  // in the list's place, and Back returned to the list's top, every time once the same event was
  // opened again without scrolling (R2b, R2h, R2j, R2l). It opens over the list instead.
  it.each(['the top bar', 'the detail', 'Android'] as const)(
    'returns to the payment it opened from Back on %s, opened twice without scrolling',
    async (by) => {
      const app = await renderApp();
      app.use((path) => {
        const answer = sixPages(path);
        if (!answer || !path.includes('page=2&')) return answer;
        // Page 2's first event is a payment, which opens what was recorded.
        return answer.json().then((body: typeof activityPage) => {
          const [first, ...rest] = body.data.activities;
          const payment = {
            ...first,
            type: 'settlement_recorded',
            metadata: { paidByName: 'Sam', paidToName: 'Alex', amount: 100, currency: 'INR' },
          };
          return json({ ...body, data: { ...body.data, activities: [payment, ...rest] } });
        });
      });
      await app.press('Open Maple House');
      await app.press('Activity');
      await app.press('Load older activity');
      await app.scrollTo(1700);
      await app.scrollEnd(1700, 'fling');
      const scrollViews = () =>
        app.root().findAll((node) => (node.type as unknown) === 'ScrollView');
      const textOf = (node: ReactTestInstance) =>
        node
          .findAll((child) => (child.type as unknown) === 'Text')
          .flatMap((child) => child.children.filter((part) => typeof part === 'string'))
          .join('');
      native.scrollTo.mockClear();
      for (let round = 1; round <= 2; round += 1) {
        await app.press('You recorded a payment');
        const [under, ...others] = scrollViews();
        const cover = others.find((view) =>
          textOf(view).includes('This records a payment made outside Splitbook.'),
        );
        expect(cover).toBeDefined();
        // It fills the list's place, in the View that holds the list: never measured, so never
        // over the top bar, short of the navigation, or 0 high (#222's UI review of 32e99ad).
        const [place] = findHosts(screen!.toJSON(), (_props, type) => type === 'View').filter(
          (node) =>
            (node.children ?? []).filter(
              (child) => typeof child !== 'string' && child.type === 'ScrollView',
            ).length === 2,
        );
        expect(flatten(place?.props.style)).toEqual({ flex: 1 });
        const [, over] = place!.children as ReactTestRendererJSON[];
        expect(flatten(over.props.style)).toEqual({
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          backgroundColor: expect.any(String),
        });
        // The list stays mounted under it with every row, out of TalkBack's reach.
        expect(under.props.importantForAccessibility).toBe('no-hide-descendants');
        expect(textOf(under)).toContain('Fictional event 2-20');
        const backs = app
          .root()
          .findAll(
            (node) =>
              (node.type as unknown) === 'Pressable' &&
              node.props.accessibilityLabel === 'Back to Activity',
          );
        if (by === 'Android') expect(await app.androidBack()).toBe(true);
        else await settle(Promise.resolve(backs[by === 'the top bar' ? 0 : 1].props.onPress()));
        const [shown, ...rest] = scrollViews();
        expect(rest.some((view) => textOf(view).includes('This records a payment'))).toBe(false);
        expect(shown.props.importantForAccessibility).toBe('auto');
        expect(textOf(shown)).toContain('Fictional event 2-20');
        // Never shortened or scrolled, it is where the member left it.
        expect(native.scrollTo).not.toHaveBeenCalled();
      }
      // And the App still knows where that is: a slide moves the view from there.
      act(() => screen!.root.findByType(GroupActivity).props.onShift(10));
      expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 1710, animated: false });
    },
  );

  it('moves the view down by the events Load newer brings back above the one on screen', async () => {
    const app = await renderApp();
    app.use(sixPages);
    await app.press('Open Maple House');
    await app.press('Activity');
    for (let number = 2; number <= 6; number += 1) await app.press('Load older activity');
    await app.scrollTo(40);
    await app.scrollEnd(60, 'drag');
    native.scrollTo.mockClear();
    await app.press('Load newer activity');
    expect(app.text()).toContain('Fictional event 1-1');
    const view = screen!.root.findByType(GroupActivity);
    act(() => view.props.onShift(1140));
    expect(native.scrollTo).toHaveBeenLastCalledWith({ y: 60 + 1140, animated: false });
  });
});
describe('App invitation', () => {
  it('stays on the invitation while Joining Group…, then opens the joined Group', async () => {
    const app = await renderApp();
    const joinedId = 'a00000000000000000000020';
    const post = hold();
    app.use((path, init) => {
      if (path === '/api/join/deadbeef')
        return init.method === 'POST'
          ? post.respond()
          : json({
              data: { _id: joinedId, name: 'Cedar Flat', category: 'home', memberCount: 2 },
              status: 200,
            });
      if (path === `/api/groups/${joinedId}`)
        return json({ data: { ...group, _id: joinedId, name: 'Cedar Flat' }, status: 200 });
    });
    await settle(app.controller.openInvitation('http://localhost:4138/join/deadbeef'));
    await app.press('Join Group');
    await post.reached;
    expect(app.pressable('Back to Home').props.accessibilityState).toEqual({ disabled: true });
    expect(await app.androidBack()).toBe(true);
    expect(app.text()).toContain('Joining Group…');

    post.release(json({ data: { groupId: joinedId }, status: 201 }, 201));
    await settle();
    expect(app.text()).not.toContain('You’re invited');
    expect(app.text()).toContain('Cedar FlatHousehold\u00a0· 1\u00a0member\u00a0· INR');
  });
});

describe('App Home', () => {
  it('shows each Group’s balance and resumes a draft in its Group’s form', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Add expense');
    await app.type('Amount, Indian Rupee, required', '12.50');
    await app.type('Description, required', 'Kept for later');
    expect(await app.androidBack()).toBe(true);

    // Past the display freshness window, so Home reads its balances again.
    app.clock.now += 31_000;
    app.use((path) =>
      path === '/api/user/balances'
        ? json({
            status: 200,
            data: {
              buckets: [{ currency: 'INR', youOwe: 30, youAreOwed: 0 }],
              groups: [{ groupId, balances: [{ currency: 'INR', balance: -30 }] }],
            },
          })
        : undefined,
    );
    expect(await app.androidBack()).toBe(true);
    expect(app.pressable('Open Maple House').props.accessibilityLabel).toBe(
      'Open Maple House, Household\u00a0· 1\u00a0member, You owe ₹30.00',
    );
    expect(app.text()).toContain('Continue where you left off');

    // Direct entry: Back returns to that Group's Expenses.
    await app.press('Draft, Kept for later, ₹12.50, Maple House');
    expect(app.text()).toContain('Unfinished draft');
    expect(await app.androidBack()).toBe(true);
    expect(app.text()).toContain('September groceries');
    expect(app.pressable('Back to Home')).toBeTruthy();
  });

  it.each(['light', 'dark'])(
    'keeps Continue rows with the review flag off at 130%% in %s',
    async (mode) => {
      const previous = runtime.appearance;
      vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'false');
      runtime.appearance = { ...previous, mode };
      setWindow({ width: 360, height: 640, fontScale: 1.3 });
      try {
        const app = await renderApp();
        const calls: string[] = [];
        app.use((path) => {
          calls.push(path);
          return undefined;
        });
        await app.press('Open Maple House');
        await app.press('Add expense');
        await app.type('Amount, Indian Rupee, required', '12.50');
        await app.type('Description, required', 'Phone-only groceries');
        expect(await app.androidBack()).toBe(true);
        expect(await app.androidBack()).toBe(true);
        expect(app.text()).toContain('Continue where you left off');
        expect(app.text()).not.toContain('To review');
        expect(calls.some((path) => path.includes('/to-review'))).toBe(false);
        await app.press('Draft, Phone-only groceries, ₹12.50, Maple House');
        expect(app.controller.getSnapshot().expense.draft?.description).toBe(
          'Phone-only groceries',
        );
      } finally {
        vi.unstubAllEnvs();
        runtime.appearance = previous;
      }
    },
  );

  it('leaves Back on Home to Android, so the app closes', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    expect(await app.androidBack()).toBe(true);
    expect(app.pressable('Open Maple House')).toBeTruthy();

    // Not handled: Android's own Back runs and leaves the app.
    expect(backListenerCount()).not.toBe(0);
    expect(await app.androidBack()).toBe(false);
    expect(app.pressable('Open Maple House')).toBeTruthy();
  });
});

it('shows the waiting invitation while Android Back protects an unstored draft', async () => {
  const app = await renderApp();
  await app.press('Open Maple House');
  await settle(app.controller.openExpense(groupId));
  app.device.failDraftWrites = true;
  await settle(app.controller.updateExpenseDraft({ description: 'Dinner', amount: '10' }));
  await settle(app.controller.openInvitation('http://localhost:4138/join/deadbeef'));
  expect(app.text()).toContain('Invitation waiting');
  expect(app.text()).toContain('Could not save your draft on this device');
  expect(await app.androidBack()).toBe(true);
  expect(app.controller.getSnapshot()).toMatchObject({
    screen: 'expense',
    expense: { draft: { description: 'Dinner' }, persistence: 'error' },
  });
  expect(app.text()).toContain('Invitation waiting');
});

it('asks before discarding a lost Group’s unconfirmed Expense and sends nothing', async () => {
  const app = await renderApp();
  await settle(app.controller.openExpense(groupId));
  await settle(
    app.controller.updateExpenseDraft({
      description: 'Dinner',
      amount: '10',
      tagId: 'c00000000000000000000001',
    }),
  );
  app.use((path, init) =>
    path === `/api/groups/${groupId}/expenses` && init.method === 'POST'
      ? Promise.reject(new TypeError('Reply lost'))
      : undefined,
  );
  await settle(app.controller.saveExpense());
  expect(app.drafts.size).toBe(1);
  app.use((path) =>
    path === `/api/groups/${groupId}`
      ? json({ status: 403, error: 'Access removed' }, 403)
      : undefined,
  );
  await settle(app.controller.refresh('retry'));
  expect(app.text()).toContain('check the Group’s Expenses before saving again');
  await app.press('Discard unconfirmed save');
  expect(app.asked().message).toContain('may already be recorded');
  expect(app.drafts.size).toBe(1);
  expect(app.asked().cancel).toBe('Cancel');
  // Cancel keeps the save and its retry identity (#646).
  const writes = app.writes.length;
  await app.answer('cancel');
  expect(app.drafts.size).toBe(1);
  await app.press('Discard unconfirmed save');
  app.device.failDraftRemoval = true;
  await app.answer('action');
  expect(app.drafts.size).toBe(1);
  expect(app.text()).toContain('Could not remove this Group');
  app.device.failDraftRemoval = false;
  await app.press('Discard unconfirmed save');
  await app.answer('action');
  expect(app.drafts.size).toBe(0);
  // Discarding sends nothing.
  expect(app.writes).toHaveLength(writes);
  expect(app.controller.getSnapshot().screen).toBe('groups');
});

// #683: with the To review rollout on, this alert still said "draft" while the form said "item".
it.each([
  ['off', 'draft'],
  ['on', 'item'],
] as const)(
  'asks before discarding a refused retry in the To review rollout’s words (review flag %s)',
  async (flag, word) => {
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', flag === 'on' ? 'true' : 'false');
    try {
      const app = await renderApp();
      await settle(app.controller.openExpense(groupId));
      await settle(
        app.controller.updateExpenseDraft({
          description: 'Dinner',
          amount: '10',
          tagId: 'c00000000000000000000001',
        }),
      );
      // The first save's reply is lost; Splitbook then refuses its retry.
      let refuse = false;
      app.use((path, init) =>
        path === `/api/groups/${groupId}/expenses` && init.method === 'POST'
          ? refuse
            ? json({ status: 409, error: 'This retry no longer matches its save.' }, 409)
            : Promise.reject(new TypeError('Reply lost'))
          : undefined,
      );
      await settle(app.controller.saveExpense());
      refuse = true;
      await settle(app.controller.saveExpense());
      await app.press('Discard unconfirmed save');

      const { title, message, labels } = app.asked();
      expect(title).toBe('Discard this unconfirmed save?');
      expect(message).toBe(
        `Check this Group’s Expenses first. If this Expense is already there, discard this save and don’t save the ${word} again. If it isn’t, discard this save, then correct the ${word} and save it. Discarding sends nothing.`,
      );
      expect(labels).toEqual(['Cancel', 'Cancel', 'Discard']);
    } finally {
      vi.unstubAllEnvs();
    }
  },
);

it('asks before discarding a lost Group’s unconfirmed payment', async () => {
  const app = await renderApp();
  let denied = false;
  app.use((path, init) => {
    if (path === `/api/groups/${groupId}`)
      return denied
        ? json({ status: 403, error: 'Access removed' }, 403)
        : json({
            status: 200,
            data: {
              ...group,
              members: [
                ...group.members,
                { user: { ...alex, email: 'alex@example.test' }, role: 'member', joinedAt: iso },
              ],
            },
          });
    if (path.endsWith('/settlements') && init.method === 'POST')
      return Promise.reject(new TypeError('Reply lost'));
  });
  await settle(app.controller.openSettlements(groupId));
  app.controller.selectSettlement(user.id, alex._id, 'INR');
  await settle(app.controller.recordSettlement());
  expect(app.payments.size).toBe(1);
  denied = true;
  await settle(app.controller.refresh('retry'));
  await app.press('Discard unconfirmed payment');
  expect(app.asked().title).toBe('Discard this unconfirmed payment?');
  expect(app.asked().message).toContain('may already be recorded');
  expect(app.payments.size).toBe(1);
  // Back keeps the payment's retry (#646).
  const writes = app.writes.length;
  await app.answer('back');
  expect(app.asking()).toBe(false);
  expect(app.payments.size).toBe(1);
  await app.press('Discard unconfirmed payment');
  await app.answer('action');
  expect(app.payments.size).toBe(0);
  expect(app.writes).toHaveLength(writes);
  expect(app.controller.getSnapshot().screen).toBe('groups');
});

// #646: the app's own sheet; Keep my version, Back or a tap outside keep the member's version.
it('asks in a sheet before using the saved version, and only its action takes it', async () => {
  const app = await renderApp();
  const id = september._id;
  const record = { ...september, revision: 0, notes: '', isDeleted: false, editHistory: [] };
  const theirs = { ...record, description: 'September groceries and milk', revision: 1 };
  let saved = record;
  app.use((path, init) => {
    if (path !== `/api/groups/${groupId}/expenses/${id}`) return undefined;
    if (init.method === 'PATCH') {
      saved = theirs;
      return json({ code: 'STALE_REVISION', status: 409 }, 409);
    }
    return json({ status: 200, data: saved });
  });
  await settle(app.controller.openExpense(groupId, id));
  await settle(app.controller.editExpense());
  await settle(app.controller.updateExpenseDraft({ description: 'Mine' }));
  await settle(app.controller.saveExpense());
  const writes = app.writes.length;
  for (const how of ['cancel', 'back', 'outside'] as const) {
    await app.press('Use the saved version');
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(app.asked()).toMatchObject({
      title: 'Use the saved version?',
      message: 'Your version is removed from this device.',
      cancel: 'Keep my version',
      action: 'Use saved version',
    });
    await app.answer(how);
    expect(app.asking()).toBe(false);
    expect(app.controller.getSnapshot().expense.draft?.description).toBe('Mine');
  }
  await app.press('Use the saved version');
  await app.answer('action');
  expect(app.controller.getSnapshot().expense).toMatchObject({
    status: 'detail',
    draft: { description: 'September groceries and milk' },
  });
  expect(app.writes).toHaveLength(writes);
});

describe('Android Group Tag management', () => {
  it('opens from admin Group options, creates a Tag and confirms it in a short note', async () => {
    const app = await renderApp();
    app.device.submissionKey = '00000000-0000-4000-8000-000000000001';
    let tags = [
      {
        id: 'c00000000000000000000001',
        name: 'Shared',
        revision: 0,
        isArchived: false,
        isDeleted: false,
      },
    ];
    const sent: unknown[] = [];
    app.use((path, init) => {
      if (path === '/api/groups/' + groupId)
        return json({
          status: 200,
          data: { ...group, members: [{ ...group.members[0], role: 'admin' }] },
        });
      if (path === '/api/groups/' + groupId + '/tag-actions') {
        if (init.method === 'POST') {
          const command = JSON.parse(String(init.body));
          sent.push(command);
          const tagId = 'c00000000000000000000002';
          tags = [
            ...tags,
            {
              id: tagId,
              name: command.intent.name,
              revision: 0,
              isArchived: false,
              isDeleted: false,
            },
          ];
          return json({
            data: {
              state: 'applied',
              requestId: command.requestId,
              receipt: { intent: command.intent, tagId, appliedAt: iso },
              snapshot: { canManage: true, tags },
            },
          });
        }
        return json({ data: { canManage: true, tags } });
      }
    });
    await settle(app.controller.openGroup(groupId));
    act(() => app.pressable('Group options').props.onPress());
    await settle();
    act(() => app.pressable('Manage Tags').props.onPress());
    await settle();
    act(() => app.pressable('New Tag').props.onPress());
    act(() =>
      app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.onChangeText('Villa'),
    );
    act(() => app.pressable('Create Tag').props.onPress());
    await settle();
    expect(sent).toEqual([
      { requestId: app.device.submissionKey, intent: { action: 'create', name: 'Villa' } },
    ]);
    expect(app.text()).toContain('Villa created');
    expect(app.text()).toContain('Active\u00a0· 2');
    expect(app.text()).not.toContain('Your change went through');
    app.controller.dispose();
  });
});

async function tagApp(
  initialTags: {
    id: string;
    name: string;
    revision: number;
    isArchived: boolean;
    isDeleted: boolean;
  }[],
) {
  const app = await renderApp();
  app.device.submissionKey = '00000000-0000-4000-8000-000000000001';
  const server = {
    tags: initialTags,
    submitted: [] as {
      requestId: string;
      intent: { action: string; name?: string; tagId?: string; expectedRevision?: number };
    }[],
    stale: false,
    lastActive: false,
  };
  app.use((path, init) => {
    if (path === '/api/groups/' + groupId)
      return json({
        status: 200,
        data: { ...group, members: [{ ...group.members[0], role: 'admin' }] },
      });
    if (path === '/api/groups/' + groupId + '/tag-actions') {
      if (init.method === 'POST') {
        const command = JSON.parse(String(init.body));
        server.submitted.push(command);
        if (server.lastActive)
          return json(
            {
              code: 'LAST_ACTIVE_TAG',
              error: 'Create or restore another active Tag first.',
              snapshot: { canManage: true, tags: server.tags },
            },
            409,
          );
        if (server.stale) {
          server.stale = false;
          server.tags = server.tags.map((tag) => ({ ...tag, name: 'Lodge', revision: 1 }));
          app.device.submissionKey = '00000000-0000-4000-8000-000000000002';
          return json(
            {
              code: 'TAG_CHANGED',
              error: 'This Tag changed. Review its current state.',
              snapshot: { canManage: true, tags: server.tags },
            },
            409,
          );
        }
        const tagId = command.intent.tagId ?? 'c00000000000000000000002';
        server.tags = server.tags.map((tag) =>
          tag.id === tagId
            ? {
                ...tag,
                name: command.intent.name ?? tag.name,
                isArchived: command.intent.action === 'restore' ? false : tag.isArchived,
                revision: tag.revision + 1,
              }
            : tag,
        );
        return json({
          data: {
            state: 'applied',
            requestId: command.requestId,
            receipt: { intent: command.intent, tagId, appliedAt: iso },
            snapshot: { canManage: true, tags: server.tags },
          },
        });
      }
      return json({ data: { canManage: true, tags: server.tags } });
    }
  });
  await settle(app.controller.openGroup(groupId));
  act(() => app.pressable('Group options').props.onPress());
  await settle();
  act(() => app.pressable('Manage Tags').props.onPress());
  await settle();
  return { ...app, server };
}

describe('Android Tag correction and close behavior', () => {
  it('preserves stale rename text and requires explicit review before a new request', async () => {
    const app = await tagApp([
      {
        id: 'c00000000000000000000001',
        name: 'Shared',
        revision: 0,
        isArchived: false,
        isDeleted: false,
      },
    ]);
    app.server.stale = true;
    act(() => app.pressable('Shared, active. Opens Rename').props.onPress());
    act(() => app.pressable('Rename, Saved Expenses show the new name').props.onPress());
    act(() =>
      app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.onChangeText('Villa'),
    );
    act(() => app.pressable('Save name').props.onPress());
    await settle();
    expect(app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.value).toBe('Villa');
    expect(app.text()).toContain('Not saved');
    expect(app.text()).toContain('Currently Lodge');
    expect(app.pressable('Save name').props.disabled).toBe(true);
    act(() => app.pressable('See the latest').props.onPress());
    await settle();
    expect(app.server.submitted).toHaveLength(1);
    act(() => app.pressable('Save name').props.onPress());
    await settle();
    expect(app.server.submitted).toEqual([
      {
        requestId: '00000000-0000-4000-8000-000000000001',
        intent: {
          action: 'rename',
          tagId: 'c00000000000000000000001',
          expectedRevision: 0,
          name: 'Villa',
        },
      },
      {
        requestId: '00000000-0000-4000-8000-000000000002',
        intent: {
          action: 'rename',
          tagId: 'c00000000000000000000001',
          expectedRevision: 1,
          name: 'Villa',
        },
      },
    ]);
    app.controller.dispose();
  });

  it('offers Restore for an archived Tag’s name as it is typed, never sending a create', async () => {
    const app = await tagApp([
      {
        id: 'c00000000000000000000001',
        name: 'Villa',
        revision: 3,
        isArchived: true,
        isDeleted: false,
      },
    ]);
    act(() => app.pressable('New Tag').props.onPress());
    act(() =>
      app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.onChangeText('villa'),
    );
    await settle();
    expect(app.server.submitted).toEqual([]);
    expect(app.text()).toContain('Villa is archived. Restore it to keep its Expenses together.');
    act(() => app.pressable('Restore Villa').props.onPress());
    await settle();
    expect(app.server.submitted).toEqual([
      {
        requestId: '00000000-0000-4000-8000-000000000001',
        intent: { action: 'restore', tagId: 'c00000000000000000000001', expectedRevision: 3 },
      },
    ]);
    expect(app.text()).toContain('Villa restored');
    app.controller.dispose();
  });

  it('asks before discarding a typed name, including Android Back, and keeps Tags open', async () => {
    const app = await tagApp([]);
    act(() => app.pressable('New Tag').props.onPress());
    act(() =>
      app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.onChangeText('Villa'),
    );
    // Back reaches the sheet on top: the name's.
    const sheet = app
      .root()
      .findAll((node) => (node.type as unknown) === 'Modal')
      .find((node) => node.props.visible && node.props.transparent);
    act(() => sheet!.props.onRequestClose());
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(confirmSheetIn(app.root())).toMatchObject({
      title: 'Discard this name?',
      message: 'Your new name isn’t saved.',
      cancel: 'Keep editing',
      action: 'Discard',
    });
    expect(app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.value).toBe('Villa');
    expect(app.server.submitted).toEqual([]);
    // Back on the question keeps the name, and the name's sheet (#646).
    act(() => confirmSheetIn(app.root()).pressBack());
    await settle();
    expect(confirmSheetOpen(app.root())).toBe(false);
    expect(app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.value).toBe('Villa');
    act(() => sheet!.props.onRequestClose());
    act(() => confirmSheetIn(app.root()).pressAction());
    await settle();
    // The sheet closed; Tags stays open until its own Close.
    expect(app.text()).toContain('Active\u00a0· 0');
    act(() => app.pressable('Close Tags').props.onPress());
    await settle();
    expect(app.text()).not.toContain('Active\u00a0· 0');
    act(() => app.pressable('Group options').props.onPress());
    act(() => app.pressable('Manage Tags').props.onPress());
    await settle();
    act(() => app.pressable('New Tag').props.onPress());
    expect(app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.value).toBe('');
    app.controller.dispose();
  });
});

describe('Tag permissions and archive review in App', () => {
  it('offers a regular member the Tags to look at, not to manage', async () => {
    const app = await renderApp();
    await settle(app.controller.openGroup(groupId));
    act(() => app.pressable('Group options').props.onPress());
    await settle();
    expect(
      app
        .root()
        .findAll(
          (node) =>
            (node.type as unknown) === 'Pressable' &&
            String(node.props.accessibilityLabel).startsWith('Manage Tags'),
        ),
    ).toEqual([]);
    expect(app.pressable('Tags, See this Group’s Tags')).toBeTruthy();
    app.controller.dispose();
  });

  it('explains archive effects before confirmation and shows a last-active rejection', async () => {
    // Two active Tags here; another admin archives the other one first, on the server.
    const app = await tagApp([
      {
        id: 'c00000000000000000000001',
        name: 'Shared',
        revision: 0,
        isArchived: false,
        isDeleted: false,
      },
      {
        id: 'c00000000000000000000003',
        name: 'Spare',
        revision: 0,
        isArchived: false,
        isDeleted: false,
      },
    ]);
    app.server.lastActive = true;
    act(() => app.pressable('Shared, active. Opens Rename').props.onPress());
    act(() => app.pressable('Archive, Stop offering it').props.onPress());
    expect(app.server.submitted).toEqual([]);
    expect(app.text()).toContain('Saved Expenses keep it, with their history.');
    expect(app.text()).toContain('Drafts using it need another Tag before they’re saved.');
    expect(
      app
        .root()
        .findAll(
          (node) =>
            (node.type as unknown) === 'Pressable' &&
            String(node.props.accessibilityLabel).startsWith('Delete'),
        ),
    ).toEqual([]);
    act(() => app.pressable('Archive Tag').props.onPress());
    await settle();
    expect(app.server.submitted).toEqual([
      {
        requestId: '00000000-0000-4000-8000-000000000001',
        intent: { action: 'archive', tagId: 'c00000000000000000000001', expectedRevision: 0 },
      },
    ]);
    expect(app.text()).toContain('Not saved');
    expect(app.text()).toContain('Create or restore another active Tag first.');
    expect(app.pressable('Archive Tag').props.disabled).toBe(true);
    app.controller.dispose();
  });
});

it('lets a demoted member Check their original action after a restart without enabling Tag writes', async () => {
  const app = await renderApp();
  app.device.submissionKey = '00000000-0000-4000-8000-000000000001';
  let admin = true;
  let receipt: unknown;
  let posts = 0;
  const tagId = 'c00000000000000000000002';
  const tags = [
    { id: tagId, name: 'Renamed later', revision: 1, isArchived: false, isDeleted: false },
  ];
  app.use((path, init) => {
    if (path === '/api/groups/' + groupId)
      return json({
        status: 200,
        data: { ...group, members: [{ ...group.members[0], role: admin ? 'admin' : 'member' }] },
      });
    if (path === '/api/groups/' + groupId + '/tag-actions') {
      if (init.method === 'POST') {
        posts++;
        const command = JSON.parse(String(init.body));
        receipt = {
          state: 'applied',
          requestId: command.requestId,
          receipt: { intent: command.intent, tagId, appliedAt: iso },
        };
        return Promise.reject(new TypeError('Controlled lost reply'));
      }
      return json({ data: { canManage: admin, tags } });
    }
    if (path === '/api/groups/' + groupId + '/tag-actions/' + app.device.submissionKey)
      return json({ data: { ...Object(receipt), snapshot: { canManage: admin, tags } } });
  });
  await settle(app.controller.openGroup(groupId));
  act(() => app.pressable('Group options').props.onPress());
  act(() => app.pressable('Manage Tags').props.onPress());
  await settle();
  act(() => app.pressable('New Tag').props.onPress());
  act(() => app.root().findByProps({ accessibilityLabel: 'Tag name' }).props.onChangeText('Villa'));
  act(() => app.pressable('Create Tag').props.onPress());
  await settle();
  act(() => app.pressable('Close Tags').props.onPress());
  await settle();
  act(() => screen!.unmount());
  admin = false;
  const restarted = app.restart();
  runtime.controller = restarted;
  await restarted.restore();
  await act(async () => {
    screen = create(<App />);
  });
  await settle(restarted.openGroup(groupId));
  act(() => app.pressable('Group options').props.onPress());
  expect(
    app
      .root()
      .findAll(
        (node) =>
          (node.type as unknown) === 'Pressable' &&
          String(node.props.accessibilityLabel).startsWith('Manage Tags'),
      ),
  ).toEqual([]);
  act(() => app.pressable('Tags, See this Group’s Tags').props.onPress());
  await settle();
  expect(app.text()).toContain('Creating Villa isn’t confirmed');
  expect(app.pressable('Try again').props.disabled).toBe(true);
  expect(
    app
      .root()
      .findAll(
        (node) =>
          (node.type as unknown) === 'Pressable' && node.props.accessibilityLabel === 'New Tag',
      ),
  ).toEqual([]);
  act(() => app.pressable('Check again').props.onPress());
  await settle();
  expect(posts).toBe(1);
  expect(app.text()).toContain('Your change went through');
  expect(app.text()).toContain('Villa created. It’s now called Renamed later.');
  expect(restarted.getSnapshot().detail.data?.id).toBe(groupId);
  restarted.dispose();
});

// A font size change, and on some phones a dark mode change, makes Android recreate the activity.
// React Native then mounts the App again in the same JavaScript runtime, over the controller that
// still holds where the member is (#634).
describe('App after Android recreates the activity (#634)', () => {
  it('stays on the Group’s Balances on the Month chosen, and reads them again as on a return to the app', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Previous month');
    await app.press('Balances');
    const reads: string[] = [];
    app.use((path) => {
      reads.push(path);
      return undefined;
    });
    // Past the display freshness window, so a return to the foreground reads again.
    app.clock.now += 31_000;

    await app.recreate();
    // The session isn't checked again; what the screen shows is read again.
    expect(reads).not.toContain('/api/auth/get-session');
    expect(reads).toContain(`/api/groups/${groupId}/balances`);
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'group',
      destination: 'balances',
      detail: { id: groupId },
      financial: { groupId, month: '2026-08' },
    });
    expect(app.text()).toContain('You owe₹30.00');
    await app.press('Expenses');
    expect(app.text()).toContain('August 2026');
    expect(app.text()).toContain('August rent');
  });

  it('keeps Add expense open with its entries', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    await app.press('Add expense');
    await app.type('Amount, Indian Rupee, required', '19.99');
    await app.type('Description, required', 'Phone beta dinner');

    await app.recreate();
    expect(app.controller.getSnapshot().screen).toBe('expense');
    const field = (label: string) =>
      app
        .root()
        .find((node) => node.props.accessibilityLabel === label && typeof node.type === 'string');
    expect(field('Amount, Indian Rupee, required').props.value).toBe('19.99');
    expect(field('Description, required').props.value).toBe('Phone beta dinner');
    expect(await app.androidBack()).toBe(true);
    expect(app.text()).toContain('Draft: Phone beta dinner');
  });

  it('keeps an Expense’s record open', async () => {
    const app = await renderApp();
    await app.press('Open Maple House');
    app.use((path) =>
      path === `/api/groups/${groupId}/expenses/${september._id}`
        ? json({ status: 200, data: { ...september, revision: 0, isDeleted: false } })
        : undefined,
    );
    await app.press('September groceries');
    expect(app.text()).toContain('You paid your share');

    await app.recreate();
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'expense',
      expense: { status: 'detail', requestedExpenseId: september._id },
    });
    expect(app.text()).toContain('You paid your share');
  });

  it('keeps Settings open', async () => {
    const app = await renderApp();
    await app.press('Account and settings');

    await app.recreate();
    expect(app.controller.getSnapshot().screen).toBe('settings');
    expect(app.text()).toContain('Expense drafts');
  });

  it('keeps the Group’s Tags open, and closing them returns to the Group', async () => {
    const app = await tagApp([
      {
        id: 'c00000000000000000000001',
        name: 'Shared',
        revision: 0,
        isArchived: false,
        isDeleted: false,
      },
    ]);
    expect(app.text()).toContain('Active\u00a0· 1');

    await app.recreate();
    expect(app.text()).toContain('Active\u00a0· 1');
    act(() => app.pressable('Close Tags').props.onPress());
    await settle();
    expect(() => app.pressable('Close Tags')).toThrow();
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'group',
      detail: { id: groupId },
    });
    app.controller.dispose();
  });

  it('never opens the link that started the app a second time', async () => {
    const joinedId = 'a00000000000000000000020';
    let previews = 0;
    setInitialURL('http://localhost:4138/join/deadbeef');
    const app = await renderApp((path, init) => {
      if (path === '/api/join/deadbeef') {
        if (init.method === 'POST') return json({ data: { groupId: joinedId }, status: 201 }, 201);
        previews += 1;
        return json({
          data: { _id: joinedId, name: 'Cedar Flat', category: 'home', memberCount: 2 },
          status: 200,
        });
      }
      if (path === `/api/groups/${joinedId}`)
        return json({ data: { ...group, _id: joinedId, name: 'Cedar Flat' }, status: 200 });
    });
    expect(app.text()).toContain('You’re invited');
    await app.press('Join Group');
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'group',
      detail: { id: joinedId },
    });

    await app.recreate();
    expect(app.text()).not.toContain('You’re invited');
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'group',
      detail: { id: joinedId },
    });
    expect(previews).toBe(1);
  });

  // An activity Android destroyed while the process lived (Don't keep activities, or a task
  // swiped away) is created again by a newly tapped link, which arrives as the new activity's
  // launch link: Android sends no new-intent event for it.
  it('opens a new link that starts the activity again, and the same link only once', async () => {
    const previews = { deadbeef: 0, cafef00d: 0 };
    const invitation = (code: keyof typeof previews, name: string) => {
      previews[code] += 1;
      return json({
        data: { _id: 'a00000000000000000000020', name, category: 'home', memberCount: 2 },
        status: 200,
      });
    };
    setInitialURL('http://localhost:4138/join/deadbeef');
    const app = await renderApp((path, init) => {
      if (init.method && init.method !== 'GET') return undefined;
      if (path === '/api/join/deadbeef') return invitation('deadbeef', 'Cedar Flat');
      if (path === '/api/join/cafef00d') return invitation('cafef00d', 'Birch Lane');
    });
    expect(app.text()).toContain('Cedar Flat');
    await app.press('Not now');
    expect(app.controller.getSnapshot().screen).toBe('groups');

    // The same launch link, on a recreated activity: already handled.
    await app.recreate();
    expect(app.controller.getSnapshot().screen).toBe('groups');
    expect(previews).toEqual({ deadbeef: 1, cafef00d: 0 });

    // A new activity, started by another link.
    setInitialURL('http://localhost:4138/join/cafef00d');
    await app.recreate();
    expect(app.controller.getSnapshot().screen).toBe('invite');
    expect(app.text()).toContain('You’re invited');
    expect(app.text()).toContain('Birch Lane');
    expect(previews).toEqual({ deadbeef: 1, cafef00d: 1 });
  });

  it('keeps the Record payment sheet open over Balances', async () => {
    // Alex is a member too, so Sam's debt to Alex is a payment Sam can record.
    const both = {
      ...group,
      members: [
        ...group.members,
        { user: { ...alex, email: 'alex@x.test' }, role: 'member', joinedAt: iso },
      ],
    };
    const app = await renderApp((path) =>
      path === '/api/groups'
        ? json({ data: [both], status: 200 })
        : path === `/api/groups/${groupId}`
          ? json({ data: both, status: 200 })
          : undefined,
    );
    await app.press('Open Maple House');
    await app.press('Balances');
    await app.press('Record your payment to Alex');
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'settlement',
      settlement: { groupId },
    });

    await app.recreate();
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'settlement',
      destination: 'balances',
      settlement: { groupId },
    });
    expect(app.text()).toContain('Record payment');
  });
});

describe('Account → Connected assistants (#622)', () => {
  it('opens from Account, titled for the member whose assistants they are', async () => {
    const app = await renderApp((path) => {
      if (path === '/api/auth/mcp/connections')
        return json({
          resource: 'http://localhost:4100/api/mcp',
          connections: [
            {
              id: 'c1',
              clientId: 'https://helper.example.test/client.json',
              name: 'Fictional Helper',
              scopes: ['ledger:read'],
              access: 'Ledger',
              lastUsedAt: null,
              excludedGroupIds: [],
            },
          ],
          nextOffset: null,
        });
      if (path === '/api/user/assistant-groups')
        return json({ status: 200, data: { groups: [{ id: groupId, rule: 'allowed' }] } });
      return undefined;
    });
    await app.press('Account and settings');
    await app.press('Connected assistants');
    const shown = app.text();
    expect(shown).toContain('Account\u00a0· Sam Chen');
    expect(shown).toContain('Fictional Helper');
    expect(shown).toContain('Read only\u00a0· 1 of 1\u00a0Group');
    expect(app.pressable('Back to Settings')).toBeTruthy();
  });

  it('says only that it’s offline above “not saved on this phone”', async () => {
    const app = await renderApp((path) => {
      if (path === '/api/auth/mcp/connections')
        return json({
          resource: 'http://localhost:4100/api/mcp',
          connections: [
            {
              id: 'c1',
              clientId: 'https://helper.example.test/client.json',
              name: 'Fictional Helper',
              scopes: ['ledger:read'],
              access: 'Ledger',
              lastUsedAt: null,
              excludedGroupIds: [],
            },
          ],
          nextOffset: null,
        });
      if (path === '/api/user/assistant-groups')
        return json({ status: 200, data: { groups: [{ id: groupId, rule: 'allowed' }] } });
      return undefined;
    });
    await app.press('Account and settings');
    await app.press('Connected assistants');
    // Splitbook stops answering as Disconnect is sent: its Saved copy went first.
    app.use(() => Promise.reject(new TypeError('Network request failed')));
    await app.press('Disconnect Fictional Helper, helper.example.test');
    await settle(app.controller.disconnectAssistant());
    expect(app.text()).toContain('Couldn’t confirm the disconnection.');
    app.controller.cancelDisconnectAssistant();
    await settle(app.controller.refresh('pull'));
    const shown = app.text();
    expect(shown).toContain('Connected assistants aren’t saved on this phone.');
    expect(shown).toContain('You’re offline');
    expect(shown).not.toContain('was saved on this device');
  });
});

describe('Account → Your profile (#1306)', () => {
  it('opens from your name, asks before Back drops a change, and saves to Settings with a Snackbar', async () => {
    const app = await renderApp();
    await app.press('Account and settings');
    expect(app.text()).toContain('Tap your name to change it or your preferred currency.');
    expect(app.text()).not.toContain('Change roles or remove Group members');
    await app.press('Your profile, Sam Chen');
    expect(app.text()).toContain('Your profile');
    expect(app.text()).toContain('Shown to everyone in your Groups.');
    expect(app.pressable('Save').props.accessibilityState).toMatchObject({ disabled: true });

    await app.type('Display name', 'Sam C.');
    expect(app.pressable('Save').props.accessibilityState).toMatchObject({ disabled: false });
    // Back with a change asks; Keep editing keeps it.
    expect(await app.androidBack()).toBe(true);
    expect(app.asked().title).toBe('Discard your changes?');
    await app.answer('cancel');
    expect(app.asking()).toBe(false);
    expect(app.controller.getSnapshot().profile.draft.name).toBe('Sam C.');

    await app.press('Save');
    await settle(Promise.resolve());
    const shown = app.text();
    expect(app.controller.getSnapshot().screen).toBe('settings');
    expect(shown).toContain('Profile saved');
    expect(shown).toContain('Sam C.');
  });
});

describe('held update Banner in screen content', () => {
  afterEach(() => vi.unstubAllEnvs());
  it.each(['close', 'save', 'finish later'] as const)(
    'shows the held Banner after a background receipt, foreground callback tap and %s',
    async (exit) => {
      vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
      vi.stubEnv('EXPO_PUBLIC_ANDROID_NOTIFICATIONS_ENABLED', 'true');
      const realCallbacks = await vi.importActual<typeof import('./notification-callbacks')>(
        './notification-callbacks',
      );
      callbacks.attach.mockImplementationOnce((...args) =>
        realCallbacks.attachNotificationCallbacks(
          ...(args as Parameters<typeof realCallbacks.attachNotificationCallbacks>),
        ),
      );
      const app = await renderApp((path, init) => {
        if (path.startsWith('/api/notifications/device'))
          return json({ data: notificationPreferences });
        if (path === `/api/groups/${groupId}/expenses` && init.method === 'POST')
          return json({ status: 201, data: { _id: september._id, group: groupId } }, 201);
        if (path === `/api/groups/${groupId}/drafts` && init.method === 'POST') {
          const values = JSON.parse(String(init.body)).drafts[0];
          return json(
            {
              data: [
                {
                  id: 'e00000000000000000000001',
                  groupId,
                  revision: 0,
                  state: 'active',
                  preparedBy: { kind: 'member' },
                  changedBy: { kind: 'member' },
                  createdAt: iso,
                  updatedAt: iso,
                  missingFields: [],
                  values,
                },
              ],
            },
            201,
          );
        }
        if (path === `/api/groups/${groupId}/drafts`) return json({ data: [] });
        return undefined;
      });
      await app.press('Open Maple House');
      // A member has previously checked To review in this Group.
      await settle(app.controller.openToReview(groupId));
      expect(notificationTaskProtected(app.controller.getSnapshot())).toBe(true);
      await settle(Promise.resolve(app.controller.closeToReview()));
      expect(notificationTaskProtected(app.controller.getSnapshot())).toBe(false);
      layNativeRow(app.pressable('September groceries,'), 0);
      await app.layout(400, 1400);
      await app.scrollTo(0);
      await app.press('Add expense');
      expect(app.controller.getSnapshot().expense.returnTo).toMatchObject({
        scrollY: 0,
        anchor: { key: september._id },
      });
      if (exit !== 'close')
        await settle(
          app.controller.updateExpenseDraft({
            description: 'Dinner',
            amount: '10',
            tagId: 'c00000000000000000000001',
          }),
        );
      const envelope = {
        ...notificationHint(user.id, groupId, app.clock.now),
        kind: 'expense_updated',
      };
      await settle(Promise.resolve(emitAppState('background')));
      await settle(
        app.controller.receiveNotification(envelope, { visible: false }).then((show) => {
          expect(show).toBe(true);
        }),
      );
      await settle(Promise.resolve(emitAppState('active')));
      expect(notificationTaskProtected(app.controller.getSnapshot())).toBe(true);
      const response = {
        actionIdentifier: 'default',
        notification: {
          request: {
            identifier: `expense-updated:${envelope.eventId}`,
            content: { data: envelope },
          },
        },
      };
      const clearCount =
        notificationCallbacksNative.clearLastNotificationResponseAsync.mock.calls.length;
      await settle(
        Promise.resolve(
          notificationCallbacksNative.addNotificationResponseReceivedListener.mock.calls.at(-1)![0](
            response,
          ),
        ),
      );
      expect(notificationCallbacksNative.clearLastNotificationResponseAsync).toHaveBeenCalledTimes(
        clearCount + 1,
      );
      expect(app.controller.getSnapshot().notificationOpening.status).toBe('held');
      expect(app.text()).not.toContain('An update is ready');
      expect(app.text()).toContain('Update held until you finish');
      if (exit === 'close') await app.press('Back to Group');
      else if (exit === 'save') await app.press('Save expense');
      else await app.press('Finish later');
      expect(app.controller.getSnapshot()).toMatchObject({
        screen: 'group',
        destination: 'expenses',
      });
      expect(app.controller.getSnapshot()).toMatchObject({
        notificationOpening: { status: 'held' },
        toReview: { groupId: null, run: null },
        sharedDraftCollection: { groupId, busy: false },
        settlement: { status: 'idle' },
        creation: { status: 'editing' },
        tagsOpenFor: null,
        currenciesOpenFor: null,
        tagManager: { edit: null, recovery: null, busy: false },
        leave: { status: 'closed' },
      });
      expect(app.controller.getSnapshot().expense.status).toBe(
        exit === 'close' ? 'editing' : exit === 'save' ? 'saved' : 'idle',
      );
      expect(notificationTaskProtected(app.controller.getSnapshot())).toBe(false);
      expect(app.text()).toContain('An update is ready');
      expect(app.pressable('Open')).toBeTruthy();
      expect(app.pressable('Not now')).toBeTruthy();
      native.scrollTo.mockClear();
      // Native layout reports the new Banner and its gap above the same Expense row.
      // Keeping the old row at its old viewport position would scroll the Banner out of view.
      layNativeRow(app.pressable('September groceries,'), 0, 60, 200);
      await app.layout(400, 1520);
      await settle();
      // Finish later opens a fresh Group at zero; Close and Save restore the previous view.
      expect(native.scrollTo.mock.calls.at(-1)?.[0]?.y ?? 0).toBe(0);
      native.scrollTo.mockClear();
      await app.scrollTo(180);
      layNativeRow(app.pressable('September groceries,'), 0, 60, 220);
      await app.layout(400, 1540);
      await settle();
      expect(native.scrollTo).not.toHaveBeenCalled();
    },
  );
  async function heldBanner(
    destination: 'Home' | 'Group' | 'Group event',
    status: 'held' | 'opening' | 'error' | 'idle',
  ) {
    const app = await renderApp((path) =>
      path.startsWith('/api/notifications/device')
        ? json({ data: notificationPreferences })
        : undefined,
    );
    await settle(app.controller.openGroup(groupId));
    await settle(app.controller.openExpense(groupId));
    await settle(app.controller.tapNotification(notificationHint(user.id, groupId, app.clock.now)));
    expect(app.controller.getSnapshot().notificationOpening.status).toBe('held');
    const owner = app.controller.getSnapshot().heldNotification!;
    await settle(app.controller.closeExpense());
    if (destination === 'Home') await app.androidBack();
    if (destination === 'Group event') {
      await settle(app.controller.selectDestination('activity'));
      await settle(app.controller.openActivityEvent('d00000000000000000000001', { scrollY: 0 }));
    }
    let opening: Promise<void> | undefined;
    const checking = hold();
    if (status === 'opening' || status === 'error') {
      app.use((path) =>
        path === `/api/groups/${groupId}`
          ? status === 'opening'
            ? checking.respond()
            : json({ error: 'Fictional unavailable read' }, 500)
          : undefined,
      );
      opening = app.controller.openPendingNotification();
      await settle(status === 'opening' ? checking.reached : opening);
    } else if (status === 'idle') app.controller.dismissPendingNotification(owner);
    expect(app.controller.getSnapshot().notificationOpening.status).toBe(status);
    return {
      app,
      owner,
      finish: async () => {
        app.use(() => undefined);
        checking.release(json({ data: group }));
        await settle(opening);
      },
    };
  }
  for (const mode of ['light', 'dark'] as const) {
    for (const destination of ['Home', 'Group', 'Group event'] as const) {
      it.each(['held', 'opening', 'error', 'idle'] as const)(
        `${mode} ${destination}: %s`,
        async (status) => {
          runtime.appearance = { mode, status: 'ready', message: null };
          const { app, owner, finish } = await heldBanner(destination, status);
          const readSnapshot = app.controller.getSnapshot;
          const copies = new WeakMap<
            ReturnType<typeof readSnapshot>,
            ReturnType<typeof readSnapshot>
          >();
          // Change only legacy copy, keeping snapshots stable and every real state visible
          // to React and the flow monitor while the access request is in flight.
          const snapshotRead = vi.spyOn(app.controller, 'getSnapshot').mockImplementation(() => {
            const current = readSnapshot();
            if (!copies.has(current))
              copies.set(current, {
                ...current,
                notificationOpening: {
                  ...current.notificationOpening,
                  message: 'Legacy controller message',
                },
              });
            return copies.get(current)!;
          });
          const open = vi.spyOn(app.controller, 'openPendingNotification').mockResolvedValue();
          const dismiss = vi
            .spyOn(app.controller, 'dismissPendingNotification')
            .mockImplementation(() => {});
          try {
            act(() => screen!.unmount());
            await mount();
            const banners = app
              .root()
              .findAllByType(Banner)
              .filter(
                (node) =>
                  ['An update is ready', 'Couldn’t open the update'].includes(node.props.title) ||
                  node.props.message === 'Checking Group access…',
              );
            expect(banners).toHaveLength(status === 'idle' ? 0 : 1);
            expect(app.text()).not.toContain('Legacy controller message');
            if (status === 'idle') return;
            const banner = banners[0];
            expect(banner.props.standing).toBe(true);
            expect(banner.props.tone).toBe(status === 'error' ? 'error' : 'info');
            let ancestor = banner.parent;
            while (ancestor && (ancestor.type as unknown) !== 'ScrollView')
              ancestor = ancestor.parent;
            expect(ancestor, 'Banner belongs inside the screen scroll content').not.toBeNull();
            const colors = getSemanticTokens(mode);
            const host = banner.findAll((node) => (node.type as unknown) === 'View')[0];
            expect(host.props.style.backgroundColor).toBe(
              status === 'error' ? colors.negative.bg : colors.info.bg,
            );
            expect(host.props.accessibilityState.busy).toBe(status === 'opening');
            if (status === 'opening') {
              expect(banner.findAllByType(BusyMark)).toHaveLength(1);
              expect(banner.findAll((node) => (node.type as unknown) === 'Pressable')).toHaveLength(
                0,
              );
            } else {
              expect(banner.props.message).toBe(
                status === 'held'
                  ? 'From a notification you opened earlier.'
                  : 'Check your connection and try again.',
              );
              await settle(
                Promise.resolve(
                  banner
                    .find(
                      (node) =>
                        (node.type as unknown) === 'Pressable' &&
                        node.props.accessibilityLabel === (status === 'held' ? 'Open' : 'Retry'),
                    )
                    .props.onPress(),
                ),
              );
              expect(open).toHaveBeenCalledOnce();
              await app.press('Not now');
              expect(dismiss).toHaveBeenCalledExactlyOnceWith(owner);
            }
          } finally {
            snapshotRead.mockRestore();
            await finish();
          }
        },
      );
    }
  }
  it('hides the standing Banner while a protected sheet is open', async () => {
    const app = await renderApp();
    const snapshot = {
      ...app.controller.getSnapshot(),
      tagsOpenFor: groupId,
      heldNotification: { generation: 1, accountId: user.id },
      notificationOpening: { status: 'held' as const, message: 'Legacy controller message' },
    };
    vi.spyOn(app.controller, 'getSnapshot').mockReturnValue(snapshot);
    act(() => screen!.unmount());
    await mount();
    expect(app.text()).not.toContain('An update is ready');
    expect(app.text()).not.toContain('Legacy controller message');
  });
});

describe('held widget link through the background app lifecycle', () => {
  afterEach(() => vi.unstubAllEnvs());
  it.each(['close', 'save', 'finish later'] as const)(
    'offers the widget on the Group after %s',
    async (exit) => {
      vi.stubEnv('EXPO_PUBLIC_ANDROID_WIDGETS_ENABLED', 'true');
      vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'development');
      vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
      const app = await renderApp((path, init) => {
        if (path === `/api/groups/${groupId}/expenses` && init.method === 'POST')
          return json({ status: 201, data: { _id: september._id, group: groupId } }, 201);
        if (path === `/api/groups/${groupId}/drafts` && init.method === 'POST') {
          const values = JSON.parse(String(init.body)).drafts[0];
          return json(
            {
              data: [
                {
                  id: 'e00000000000000000000001',
                  groupId,
                  revision: 0,
                  state: 'active',
                  preparedBy: { kind: 'member' },
                  changedBy: { kind: 'member' },
                  createdAt: iso,
                  updatedAt: iso,
                  missingFields: [],
                  values,
                },
              ],
            },
            201,
          );
        }
        if (path === `/api/groups/${groupId}/drafts`) return json({ data: [] });
        return undefined;
      });
      await app.press('Open Maple House');
      await settle(app.controller.openToReview(groupId));
      await settle(Promise.resolve(app.controller.closeToReview()));
      layNativeRow(app.pressable('September groceries,'), 0);
      await app.layout(400, 1400);
      await app.scrollTo(0);
      await app.press('Add expense');
      if (exit !== 'close')
        await settle(
          app.controller.updateExpenseDraft({
            description: 'Unfinished widget groceries',
            amount: '10',
            tagId: 'c00000000000000000000001',
          }),
        );
      const draft = structuredClone(app.controller.getSnapshot().expense.draft);
      await settle(Promise.resolve(emitAppState('background')));
      await settle(Promise.resolve(emitURL(`splitbook-dev://widget/group/${groupId}/group`)));
      await settle(Promise.resolve(emitAppState('active')));
      expect(app.controller.getSnapshot()).toMatchObject({
        screen: 'expense',
        expense: { draft },
        notificationOpening: { status: 'held' },
      });
      expect(app.text()).toContain('Widget held until you finish');
      expect(app.text()).not.toContain('Ready to open');
      expect(app.text()).not.toContain('An update is ready');
      if (exit === 'close') await app.press('Back to Group');
      else if (exit === 'save') await app.press('Save expense');
      else await app.press('Finish later');
      expect(notificationTaskProtected(app.controller.getSnapshot())).toBe(false);
      expect(app.text()).toContain('Ready to open');
      expect(app.text()).toContain('From a widget you tapped earlier.');
      expect(app.pressable('Open')).toBeTruthy();
      expect(app.pressable('Not now')).toBeTruthy();
      native.scrollTo.mockClear();
      layNativeRow(app.pressable('September groceries,'), 0, 60, 200);
      await app.layout(400, 1520);
      await settle();
      expect(native.scrollTo.mock.calls.at(-1)?.[0]?.y ?? 0).toBe(0);
      native.scrollTo.mockClear();
      await app.scrollTo(180);
      layNativeRow(app.pressable('September groceries,'), 0, 60, 220);
      await app.layout(400, 1540);
      await settle();
      expect(native.scrollTo).not.toHaveBeenCalled();
      await app.press('Open');
      expect(app.controller.getSnapshot()).toMatchObject({
        screen: 'group',
        destination: 'balances',
        notificationOpening: { status: 'idle' },
      });
    },
  );
});

describe('source-specific held copy', () => {
  it.each(['widget-notification', 'notification-widget'] as const)(
    'uses the newest source for Snackbar and Banner after %s',
    async (order) => {
      const app = await renderApp((path) =>
        path.startsWith('/api/notifications/device')
          ? json({ data: notificationPreferences })
          : undefined,
      );
      await app.press('Open Maple House');
      await app.press('Add expense');
      const draft = structuredClone(app.controller.getSnapshot().expense.draft);
      const widget = () => app.controller.openWidget({ kind: 'group', groupId });
      const notification = () =>
        app.controller.tapNotification(notificationHint(user.id, groupId, app.clock.now));
      const firstIsWidget = order === 'widget-notification';
      await settle(firstIsWidget ? widget() : notification());
      expect(app.text()).toContain(
        firstIsWidget ? 'Widget held until you finish' : 'Update held until you finish',
      );
      const owner = app.controller.getSnapshot().heldNotification;
      await settle(firstIsWidget ? notification() : widget());
      expect(app.controller.getSnapshot().heldNotification).toBe(owner);
      expect(app.controller.getSnapshot().heldNotificationNotice).toBeNull();
      expect(app.controller.getSnapshot().expense.draft).toEqual(draft);
      expect(app.text()).toContain(
        firstIsWidget ? 'Update held until you finish' : 'Widget held until you finish',
      );
      expect(app.text()).not.toContain(
        firstIsWidget ? 'Widget held until you finish' : 'Update held until you finish',
      );
      await app.press('Back to Group');
      expect(app.text()).toContain(firstIsWidget ? 'An update is ready' : 'Ready to open');
      expect(app.text()).toContain(
        firstIsWidget
          ? 'From a notification you opened earlier.'
          : 'From a widget you tapped earlier.',
      );
      expect(app.pressable('Open')).toBeTruthy();
      expect(app.pressable('Not now')).toBeTruthy();
    },
  );

  it('keeps widget-specific copy on a failed open and allows Retry', async () => {
    let failing = false;
    let finishCheck: (() => void) | undefined;
    const app = await renderApp((path) =>
      failing && path === `/api/groups/${groupId}`
        ? new Promise((resolve) => {
            finishCheck = () => resolve(json({ error: 'Unavailable' }, 500));
          })
        : undefined,
    );
    await app.press('Open Maple House');
    await app.press('Add expense');
    await settle(app.controller.openWidget({ kind: 'group', groupId }));
    await app.press('Back to Group');
    failing = true;
    await app.press('Open');
    expect(app.text()).toContain('Checking Group access…');
    expect(app.text()).not.toContain('Ready to open');
    expect(finishCheck).toBeTypeOf('function');
    await settle(Promise.resolve(finishCheck!()));
    expect(app.text()).toContain('Couldn’t open this');
    expect(app.text()).toContain('Check your connection and try again.');
    expect(app.pressable('Not now')).toBeTruthy();
    failing = false;
    await app.press('Retry');
    expect(app.controller.getSnapshot()).toMatchObject({
      screen: 'group',
      destination: 'balances',
      notificationOpening: { status: 'idle' },
    });
  });
});

it('mounts one selected preview and releases the Group scene while Header settings are open', async () => {
  vi.stubEnv('EXPO_PUBLIC_HEADER_SCENES_ENABLED', 'true');
  try {
    const app = await renderApp((path) =>
      path === `/api/groups/${groupId}`
        ? json({
            status: 200,
            data: { ...group, header: { style: 'scene', scene: 'beach', time: 'day' } },
          })
        : undefined,
    );
    await app.press('Open Maple House');
    const scenes = () =>
      app
        .root()
        .findAll(
          (node) => (node.type as unknown) === 'View' && node.props.accessibilityRole === 'image',
        );
    await vi.waitFor(
      async () => {
        await settle();
        expect(scenes()).toHaveLength(1);
      },
      { timeout: 5000 },
    );
    await app.press('Group options');
    await app.press('Header scene');
    await vi.waitFor(
      async () => {
        await settle();
        expect(scenes()).toHaveLength(1);
        // The one scene is the settings preview, not the Group's scene left mounted behind it.
        expect(app.text()).toContain('Preview');
      },
      { timeout: 5000 },
    );
    await vi.waitFor(
      async () => {
        await settle();
        expect(app.root().findAll((node) => (node.type as unknown) === 'Image')).toHaveLength(4);
      },
      { timeout: 5000 },
    );
    await app.press('Back to Group');
    await vi.waitFor(
      async () => {
        await settle();
        expect(scenes()).toHaveLength(1);
      },
      { timeout: 5000 },
    );
    expect(app.root().findAll((node) => (node.type as unknown) === 'Image')).toHaveLength(0);
  } finally {
    vi.unstubAllEnvs();
  }
});
