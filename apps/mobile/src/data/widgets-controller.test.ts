import { readWidgetGroup, widgetSetupGroups } from '@splitbook/shared/widget-membership';
import { manualTimer } from '../test-utils/transport-faults';
import type { MobileTimer } from './types';
import { widgetPeople } from '@splitbook/shared/widget-people';
import { personWidget } from '@splitbook/shared/person-widget';
import { overviewWidget } from '@splitbook/shared/overview-widget';
import { widgetDimensions } from '../test-utils/widget-size';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MobileController } from './mobile-controller';
import { testPhone } from '../test-utils/test-phone';
import { fakeSplitbook } from '../test-utils/fake-splitbook';
import { expenseReceipt } from '../test-utils/expense-receipt';
import { notificationTaskProtected } from './notification-alerts';
import type { WidgetCopy, WidgetSession } from '@splitbook/shared/balances-widget';
import { groupWidget, type WidgetRecentPart } from '@splitbook/shared/group-widget';
import { createWidgetCopy } from './widget-copy';
import { quickWidget } from '@splitbook/shared/quick-widget';
import { parseExpensePageResponse } from '@splitbook/shared/expense-page-read';

const alex = { id: 'a00000000000000000000001', name: 'Alex Rivera', email: 'alex@example.test' };
const sam = { id: 'a00000000000000000000002', name: 'Sam Chen', email: 'sam@example.test' };
const tagId = 'e00000000000000000000001';
const groupId = 'b00000000000000000000001';
const controllers: MobileController[] = [];
const verified = Date.parse('2026-11-08T04:11:00Z');
function fixture(extraMembers: (typeof alex)[] = [], recentAdapter = false, timer?: MobileTimer) {
  let recentPlacements = 0;
  let recentSelectionFailure = false;
  let nativeCopy: WidgetCopy | null = null;
  const privacyEvents: { event: string; copy: WidgetCopy | null }[] = [];
  let user = alex,
    expired = false,
    owed = 2400;
  const extraGroups: ReturnType<typeof group>[] = [];
  let homeOverride: { buckets: unknown[]; groups?: unknown[] } | null = null;
  let listedGroupIds: string[] | null = null;
  let groupBalances: unknown = { byCurrency: [] };
  let refused = 0;
  let removedPerson: string | null = null;
  const setups: number[] = [];
  let offlineAfterSave = false;
  let noGroups = false;
  let archived = false;
  let trip = false;
  let theme = 'home';
  let monthStatus = 0;
  let hold: Promise<void> | undefined;
  let holdRead: Promise<void> | undefined;
  let readArrived: (() => void) | undefined;
  let groupTags = [
    { _id: tagId, name: 'Groceries', createdAt: '2026-11-01T00:00:00Z', isArchived: false },
  ];
  const requests: { path: string; method: string; query?: string }[] = [];
  const copies: WidgetCopy[] = [];
  let widgetSession: WidgetSession = { status: 'signed-out' };
  const events: string[] = [];
  const sessionCopies: { status: WidgetSession['status']; copy: WidgetCopy | null }[] = [];
  const group = () => ({
    _id: groupId,
    name: 'Maple House',
    isArchived: archived,
    createdBy: user.id,
    category: trip ? 'trip' : theme,
    startDate: trip ? '2026-11-08T00:00:00Z' : null,
    endDate: trip ? '2026-11-10T00:00:00Z' : null,
    defaultCurrency: 'INR',
    tags: groupTags,
    members: [
      { user: { ...user, _id: user.id }, role: 'admin', joinedAt: '2026-11-01T00:00:00Z' },
      ...[
        alex,
        sam,
        { id: 'a00000000000000000000003', name: 'Priya Shah', email: 'priya@example.test' },
        ...extraMembers,
      ]
        .filter((person) => person.id !== user.id && person.id !== removedPerson)
        .map((person) => ({
          user: { ...person, _id: person.id },
          role: 'member',
          joinedAt: '2026-11-01T00:00:00Z',
        })),
    ],
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  });
  const additionalGroups: ReturnType<typeof group>[] = [];
  const backend = fakeSplitbook();
  backend.world.people.alex = { ...alex, image: null };
  backend.world.people.sam = { ...sam, image: null };
  backend.auth.cookie = () => 'better-auth.session_token=fictional.signature';
  Object.defineProperty(backend.world, 'groups', {
    get: () => [group(), ...additionalGroups, ...extraGroups],
  });
  for (const id of [alex.id, sam.id])
    Object.defineProperty(backend.world.groupsByAccount, id, {
      get: () =>
        (noGroups || archived ? [] : [group(), ...additionalGroups, ...extraGroups]).filter(
          (row) => !listedGroupIds || listedGroupIds.includes(row._id),
        ),
    });
  Object.defineProperty(backend.world.balances, groupId, { get: () => groupBalances });
  Object.defineProperty(backend.world, 'home', {
    get: () =>
      homeOverride ?? {
        buckets: [
          { currency: 'INR', youOwe: 1480, youAreOwed: owed, net: owed - 1480 },
          { currency: 'EUR', youOwe: 0, youAreOwed: 40, net: 40 },
        ],
        groups: [
          { groupId, name: 'Maple House', balances: [{ currency: 'INR', balance: owed - 1480 }] },
        ],
      },
  });
  backend.world.toReview = { total: 0, groups: [] };
  backend.world.pages[`/api/groups/${groupId}/currencies`] = {
    mainCurrency: { code: 'INR', locked: true },
    extraCurrencies: [],
  };
  backend.reply('*', '*', ({ url, init }) => {
    const path = url.pathname;
    requests.push({ path, method: init.method ?? 'GET', query: url.search });
    if (path === '/api/auth/demo-persona/sign-in') {
      user = JSON.parse(String(init.body)).personaId === 'sam' ? sam : alex;
      return undefined;
    }
    if (['/api/auth/get-session', '/api/auth/sign-out'].includes(path)) return undefined;
    if (expired) return Response.json({ error: 'Session expired' }, { status: 401 });
    if (path.endsWith('/expenses') && url.searchParams.has('dateFrom') && monthStatus)
      return Response.json({ error: 'Month read failed' }, { status: monthStatus });
    if (path === `/api/groups/${groupId}` && refused)
      return Response.json({ error: 'Not a member' }, { status: refused });
    if (path === `/api/groups/${groupId}`) return Response.json({ status: 200, data: group() });
    if (path.endsWith('/expenses') && init.method === 'POST') {
      owed = 2500;
      if (offlineAfterSave) backend.online = false;
      return Response.json({
        status: 201,
        data: {
          _id: 'c00000000000000000000001',
          group: groupId,
          ...JSON.parse(String(init.body)),
          revision: 1,
          isDeleted: false,
          createdAt: '2026-11-08T00:00:00Z',
          updatedAt: '2026-11-08T00:00:00Z',
        },
      });
    }
    if (path === `/api/groups/${groupId}/expenses/c00000000000000000000001`)
      return Response.json({
        status: 200,
        data: {
          _id: 'c00000000000000000000001',
          group: groupId,
          createdBy: alex.id,
          description: 'Saved groceries',
          amount: 100,
          amountMinor: 10000,
          moneyVersion: 1,
          currency: 'INR',
          category: 'food',
          tag: 'Groceries',
          tagId,
          date: '2026-11-08T00:00:00Z',
          paidBy: [{ user: { ...alex, _id: alex.id }, amount: 100, amountMinor: 10000 }],
          splitBetween: [{ user: { ...alex, _id: alex.id }, amount: 100, amountMinor: 10000 }],
          splitMethod: 'equal',
          revision: 1,
          isDeleted: false,
          createdAt: '2026-11-08T00:00:00Z',
          updatedAt: '2026-11-08T00:00:00Z',
        },
      });
    if (path.endsWith('/expenses') && !url.searchParams.has('includeRecent')) {
      const value = backend.world.expenses[groupId];
      if (value && typeof value === 'object') {
        const ordinary = { ...(value as Record<string, unknown>) };
        delete ordinary.recent;
        return Response.json({ status: 200, data: ordinary });
      }
    }
    if (path === `/api/groups/${groupId}/balances` || path.endsWith('/expenses')) return undefined;
    return undefined;
  });
  const native = testPhone(backend, {
    origin: 'http://localhost:4986',
    newSubmissionKey: () => 'widget-expense-fictional-986',
    parts: {
      timer,
      pendingInvitation: undefined,
      draftRequests: undefined,
      tagRequests: undefined,
      groupCreations: undefined,
      netInfo: undefined,
      widgets: {
        readCopy: async () => {
          const copy = structuredClone(nativeCopy);
          readArrived?.();
          await holdRead;
          return copy;
        },
        ...(recentAdapter
          ? {
              recentSelections: async (
                accountId: string,
              ): Promise<Record<string, WidgetRecentPart | null>> => {
                if (recentSelectionFailure) throw new Error('Native placement read failed');
                return recentPlacements && accountId === alex.id
                  ? { [groupId]: nativeCopy?.recents?.[groupId] ?? null }
                  : {};
              },
            }
          : {}),
        openSetup: async (id) => {
          setups.push(id);
        },
        write: async (copy) => {
          await hold;
          nativeCopy = structuredClone(copy);
          copies.push(structuredClone(copy));
          events.push('write:' + copy.accountId);
        },
        clear: async () => {
          nativeCopy = null;
          privacyEvents.push({ event: 'clear', copy: null });
          events.push('clear');
        },
        setSession: async (state) => {
          sessionCopies.push({ status: state.status, copy: structuredClone(nativeCopy) });
          privacyEvents.push({ event: state.status, copy: structuredClone(nativeCopy) });
          events.push(state.status);
          widgetSession = structuredClone(state);
        },
        redraw: async () => {
          events.push('redraw');
        },
      },
    },
  });
  const clear = native.stores.savedQueries.clear;
  native.stores.savedQueries.clear = async () => {
    await clear();
    events.push('account-purged');
  };
  native.stores.owner.value = alex.id;
  delete native.stores.savedQueries.retainGroups;
  const make = () => {
    const controller = native.open();
    controllers.push(controller);
    return controller;
  };
  return {
    make,
    recentPlacements: (count: number) => {
      recentPlacements = count;
      if (!count && nativeCopy?.recents) delete nativeCopy.recents[groupId];
    },
    currentCopy: () => nativeCopy,
    blockRead: () => {
      let release!: () => void, arrive!: () => void;
      holdRead = new Promise<void>((resolve) => {
        release = resolve;
      });
      const arrived = new Promise<void>((resolve) => {
        arrive = resolve;
      });
      readArrived = arrive;
      return {
        arrived,
        release: () => {
          readArrived = undefined;
          holdRead = undefined;
          release();
        },
      };
    },
    failRecentSelection: (failed: boolean) => {
      recentSelectionFailure = failed;
    },
    backend,
    privacyEvents,
    expenses: (withPayment = false) => {
      const row = expenseReceipt(
        group(),
        {
          description: 'Private beach lunch',
          amount: 30,
          currency: 'INR',
          category: 'food',
          date: '2026-11-08',
          tagId,
          paidBy: [{ user: sam.id, amount: 30 }],
          splitMethod: 'equal',
          splitBetween: [{ user: alex.id }, { user: sam.id }],
        },
        'c00000000000000000000002',
        sam.id,
      );
      backend.world.expenses[groupId] = {
        expenses: [
          { ...row, editHistory: [{ description: 'Old hidden history' }] },
          {
            ...row,
            _id: 'c00000000000000000000003',
            description: 'Deleted private meal',
            isDeleted: true,
          },
        ],
        pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
        summary: {
          count: 2,
          totalsByCurrency: [{ currency: 'INR', totalAmount: 60 }],
          userOwes: 30,
          userGetsBack: 0,
          byMember: [],
        },
        recent: {
          expenses: [
            {
              _id: row._id,
              group: row.group,
              description: row.description,
              amount: row.amount,
              amountMinor: row.amountMinor,
              moneyVersion: row.moneyVersion,
              currency: row.currency,
              date: row.date,
              createdAt: row.createdAt,
              paidBy: row.paidBy,
            },
          ],
          settlements: withPayment
            ? [
                {
                  _id: 'f00000000000000000000001',
                  group: groupId,
                  paidBy: { _id: sam.id, name: sam.name },
                  paidTo: { _id: alex.id, name: alex.name },
                  amount: 500,
                  amountMinor: 50000,
                  moneyVersion: 1,
                  currency: 'INR',
                  paidCurrency: 'JPY',
                  amountPaidMinor: 84000,
                  createdAt: '2026-11-08T04:00:00Z',
                },
              ]
            : [],
        },
      };
    },
    month: (count = 12) => {
      backend.world.expenses[groupId] = {
        expenses: [],
        pagination: { page: 1, limit: 20, total: count, totalPages: 1 },
        summary: {
          count,
          totalsByCurrency: [
            { currency: 'INR', totalAmount: 23540 },
            { currency: 'JPY', totalAmount: 42000 },
          ],
          userOwes: 0,
          userGetsBack: 0,
          byMember: [{ user: { _id: alex.id, name: alex.name }, paid: 0, share: 7850, net: -7850 }],
        },
      };
    },
    theme: (value: string) => {
      theme = value;
    },
    monthFails: (status: number) => {
      monthStatus = status;
    },
    trip: () => {
      trip = true;
    },
    group,
    addGroup: (value: ReturnType<typeof group>) => additionalGroups.push(value),
    drafts: native.stores.expenseDrafts,
    phone: native,
    listGroups: (ids: string[]) => {
      listedGroupIds = ids;
    },
    addOverviewGroup: (id: string, name: string) => {
      extraGroups.push({ ...group(), _id: id, name });
    },
    home: (value: { buckets: unknown[]; groups?: unknown[] }) => {
      homeOverride = value;
    },
    setups,
    removePerson: (id: string) => {
      removedPerson = id;
    },
    archive: () => {
      archived = true;
    },
    noGroups: () => {
      noGroups = true;
    },
    groupBalances: (value: unknown) => {
      groupBalances = value;
    },
    offlineAfterSave: () => {
      offlineAfterSave = true;
    },
    refuse: (status: number) => {
      refused = status;
    },
    blockWrite: () => {
      let release!: () => void;
      hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      return release;
    },
    copies,
    storedCopy: () => nativeCopy,
    groupTags: (value: typeof groupTags) => {
      groupTags = value;
    },
    record: () => ({ copy: nativeCopy, session: widgetSession }),
    requests,
    events,
    sessionCopies,
    offline: () => {
      backend.online = false;
    },
    online: () => {
      backend.online = true;
    },
    expire: () => {
      expired = true;
    },
    recover: () => {
      expired = false;
    },
    owe: (amount: number) => {
      owed = amount;
    },
  };
}
afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.dispose());
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
describe('Balances widget at the controller seam', () => {
  it('projects Home in currency order with its original verification time and no To review count when Drafts are off', async () => {
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'false');
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture();
    await f.make().signIn('alex');
    await vi.waitFor(() =>
      expect(f.copies.at(-1)).toMatchObject({
        accountId: alex.id,
        home: {
          verifiedAt: verified,
          groupCount: 1,
          currencies: [
            { currency: 'INR', owedMinor: 240000, oweMinor: 148000 },
            { currency: 'EUR', owedMinor: 4000, oweMinor: 0 },
          ],
        },
      }),
    );
    expect(f.copies.at(-1)).not.toHaveProperty('review');
  });
});

it('includes a separately verified To review count only while Drafts are on', async () => {
  vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.review).toMatchObject({ count: 0, verifiedAt: expect.any(Number) }),
  );
  c.dispose();
});
it('opens Home and To review after the session check, including cold start', async () => {
  vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  c.dispose();
  const restart = f.make();
  const checking = restart.restore();
  const opening = restart.openWidget('review');
  await checking;
  await opening;
  expect(restart.getSnapshot()).toMatchObject({
    auth: { status: 'authenticated' },
    screen: 'groups',
    widgetOpen: { target: 'review' },
  });
  await restart.openWidget('home');
  await restart.signOut();
  await restart.openWidget('sign-in');
  expect(restart.getSnapshot()).toMatchObject({ auth: { status: 'signed-out' }, screen: 'groups' });
  restart.dispose();
});
it('restores the original verification time from saved Home reads', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home?.verifiedAt).toBe(verified));
  const count = f.copies.length;
  c.dispose();
  f.offline();
  vi.spyOn(Date, 'now').mockReturnValue(verified + 60_000);
  const restart = f.make();
  await restart.restore();
  await vi.waitFor(() => expect(f.copies.length).toBeGreaterThan(count));
  expect(restart.getSnapshot().auth.status).toBe('authenticated');
  expect(f.copies.at(-1)?.home?.verifiedAt).toBe(verified);
  restart.dispose();
});
it('purges before the signed-out redraw and never redraws an older queued copy afterwards', async () => {
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home).toBeTruthy());
  f.events.length = 0;
  await c.signOut();
  expect(f.events.indexOf('clear')).toBeGreaterThanOrEqual(0);
  expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
  expect(f.events.at(-1)).toBe('redraw');
  c.dispose();
});
it('keeps the copy on a 401 and refills it for the same account', async () => {
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home).toBeTruthy());
  f.events.length = 0;
  f.expire();
  await c.refreshHome();
  await vi.waitFor(() => expect(f.events).toContain('expired'));
  expect(f.events).not.toContain('clear');
  f.recover();
  f.owe(2500);
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home?.currencies[0]?.owedMinor).toBe(250000));
  c.dispose();
});
it('clears the old account before writing the next account’s copy', async () => {
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home).toBeTruthy());
  f.events.length = 0;
  await c.signIn('sam');
  await vi.waitFor(() => expect(f.copies.at(-1)?.accountId).toBe(sam.id));
  expect(f.events.indexOf('write:' + sam.id)).toBeGreaterThan(f.events.indexOf('clear'));
  expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
  c.dispose();
});

it('updates from the Home read after a member saves an Expense, never from the submitted amount', async () => {
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home?.currencies[0]?.owedMinor).toBe(240000));
  await c.openExpense(groupId);
  await c.updateExpenseDraft({ description: 'Weekly groceries', amount: '100', tagId });
  await c.saveExpense();
  expect(c.getSnapshot().expense.status).toBe('saved');
  await c.back();
  await vi.waitFor(() => expect(f.copies.at(-1)?.home?.currencies[0]?.owedMinor).toBe(250000));
});
it('waits for an already running saved-copy write before purging and cancels the remaining writes', async () => {
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home).toBeTruthy());
  const release = f.blockWrite();
  f.owe(2500);
  await c.refreshHome();
  f.events.length = 0;
  const signingOut = c.signOut();
  await Promise.resolve();
  expect(f.events).not.toContain('clear');
  release();
  await signingOut;
  const signedOut = f.events.indexOf('signed-out');
  expect(signedOut).toBeGreaterThan(f.events.indexOf('account-purged'));
  expect(f.events.slice(signedOut)).toEqual(['signed-out', 'redraw']);
});
it('hides a 401 immediately even while a saved-copy write is still running', async () => {
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.copies.at(-1)?.home).toBeTruthy());
  const release = f.blockWrite();
  f.owe(2500);
  await c.refreshHome();
  f.events.length = 0;
  f.expire();
  await c.refreshHome();
  try {
    await vi.waitFor(() => expect(f.events).toContain('expired'));
    expect(f.events).not.toContain('clear');
  } finally {
    release();
  }
});

it('projects a Group and its Balances reads into the widget copy with both verification times', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  const controller = f.make();
  await controller.signIn('alex');
  await controller.openGroup(groupId);
  await controller.refreshBalances();
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.groups?.[groupId]).toMatchObject({
      id: groupId,
      name: 'Maple House',
      theme: 'home',
      archived: false,
      mainCurrency: 'INR',
      verifiedAt: verified,
      balancesVerifiedAt: verified,
      currencies: [],
    }),
  );
  expect(f.copies.at(-1)?.savedGroups?.rows.map((g) => g.id)).toEqual([groupId]);
});

for (const status of [403, 404])
  it(`removes the Group widget part after a refused read (${status})`, async () => {
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await c.refreshBalances();
    await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeDefined());
    expect(f.copies.at(-1)?.tags?.[groupId]?.rows).toEqual([{ id: tagId, name: 'Groceries' }]);
    f.refuse(status);
    await c.openGroup(groupId, false);
    await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeUndefined());
    expect(f.copies.at(-1)?.lostGroupIds).toContain(groupId);
    expect(f.copies.at(-1)?.tags?.[groupId]).toBeUndefined();
  });
it('restores Group widget parts and offline setup with their original saved verification times', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    first = f.make();
  await first.signIn('alex');
  await first.openGroup(groupId);
  await first.refreshBalances();
  await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeDefined());
  first.dispose();
  f.offline();
  vi.spyOn(Date, 'now').mockReturnValue(verified + 3600000);
  const restarted = f.make();
  await restarted.restore();
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.groups?.[groupId]?.balancesVerifiedAt).toBe(verified),
  );
  expect(f.copies.at(-1)?.savedGroups?.rows.map((g) => g.id)).toEqual([groupId]);
});

it('a widget payment tap opens the chosen payment without sending a Settlement request', async () => {
  const f = fixture(),
    c = f.make(),
    priya = { _id: 'a00000000000000000000003', name: 'Priya Shah' };
  f.groupBalances({
    byCurrency: [
      {
        currency: 'INR',
        balances: [
          { user: { _id: alex.id, name: alex.name }, balance: -1060 },
          { user: priya, balance: 1060 },
        ],
        debts: [{ from: { _id: alex.id, name: alex.name }, to: priya, amount: 1060 }],
      },
    ],
  });
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(overview(f).payments).toHaveLength(1));
  await c.back();
  await c.openWidget(overview(f).payments[0]!.target);
  expect(c.getSnapshot().screen).toBe('settlement');
  expect(c.getSnapshot().settlement.draft).toMatchObject({
    paidBy: alex.id,
    paidTo: priya._id,
    currency: 'INR',
    amount: '1060',
  });
  expect(f.requests.filter((r) => r.method === 'POST' && r.path.includes('/settlements'))).toEqual(
    [],
  );
});
it('a widget Add expense tap resumes the Group’s unfinished draft', async () => {
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openExpense(groupId);
  await c.updateExpenseDraft({ description: 'Unfinished groceries', amount: '123', tagId });
  await c.back();
  await c.openWidget({ kind: 'expense', groupId });
  expect(c.getSnapshot().screen).toBe('expense');
  expect(c.getSnapshot().expense.draft).toMatchObject({
    description: 'Unfinished groceries',
    amount: '123',
  });
});

it('removes a Group widget part when a save retires its saved copies, until the next successful read', async () => {
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await c.refreshBalances();
  await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeDefined());
  await c.openExpense(groupId);
  await c.updateExpenseDraft({ description: 'Groceries', amount: '100', tagId });
  f.offlineAfterSave();
  await c.saveExpense();
  await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeUndefined());
  expect(f.copies.at(-1)?.lostGroupIds).not.toContain(groupId);
});
it('Ask each time opens a Group picker after restoration, and choosing resumes the same draft', async () => {
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openExpense(groupId);
  await c.updateExpenseDraft({ description: 'Widget unfinished', amount: '123', tagId });
  await c.back();
  await c.openWidget('choose-group');
  expect(c.getSnapshot().widgetPicker).toBe(true);
  await c.chooseWidgetGroup(groupId);
  expect(c.getSnapshot().widgetPicker).toBe(false);
  expect(c.getSnapshot().expense.draft).toMatchObject({
    description: 'Widget unfinished',
    amount: '123',
  });
});

it('opens Ask each time from a cold start with no Groups, then hands Create a Group to the app', async () => {
  const f = fixture();
  f.noGroups();
  const first = f.make();
  await first.signIn('alex');
  first.dispose();
  const cold = f.make();
  await cold.openWidget('choose-group');
  expect(cold.getSnapshot().widgetPicker).toBe(true);
  expect(cold.getSnapshot().groups.data).toEqual([]);
  cold.closeWidgetPicker();
  await cold.openWidget('create-group');
  expect(cold.getSnapshot().screen).toBe('create');
});
it('closes an open widget picker when a chosen-Group widget opens its Expense', async () => {
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openWidget('choose-group');
  await c.openWidget({ kind: 'expense', groupId });
  expect(c.getSnapshot().widgetPicker).toBe(false);
  expect(c.getSnapshot().screen).toBe('expense');
});

it('holds a widget tap during Add expense and offers it after close without changing the draft', async () => {
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openExpense(groupId);
  await c.updateExpenseDraft({ description: 'Still entering groceries', amount: '123', tagId });
  const form = c.getSnapshot().expense;
  const before = f.requests.length;
  await c.openWidget('home');
  expect(c.getSnapshot()).toMatchObject({
    screen: 'expense',
    notificationOpening: { status: 'held' },
  });
  expect(c.getSnapshot().expense).toBe(form);
  expect(f.requests.slice(before)).toEqual([]);
  const owner = c.getSnapshot().heldNotification;
  expect(c.getSnapshot().heldNotificationNotice).toBe(owner);
  expect(owner).not.toBeNull();
  await c.closeExpense();
  expect(c.getSnapshot().notificationOpening.status).toBe('held');
  await c.openPendingNotification();
  expect(c.getSnapshot()).toMatchObject({
    screen: 'groups',
    notificationOpening: { status: 'idle' },
    heldNotification: null,
  });
});

it.each(
  (
    [
      'Add expense',
      'edit',
      'payment',
      'To review',
      'Group form',
      'Tags',
      'Currencies',
      'Leave Group',
    ] as const
  ).flatMap((task) =>
    (
      [
        'home',
        'review',
        'choose-group',
        'record-payment',
        'settle',
        'expense',
        'expense-tag',
        'group',
      ] as const
    ).map((destination) => ({
      task,
      destination,
    })),
  ),
)(
  'holds $destination with the entire protected $task task unchanged',
  async ({ task, destination }) => {
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    if (task === 'Add expense') {
      await c.openExpense(groupId);
      await c.updateExpenseDraft({ description: 'Unfinished', amount: '123', tagId });
    }
    if (task === 'edit') {
      await c.openExpense(groupId, 'c00000000000000000000001');
      await c.editExpense();
      await c.updateExpenseDraft({ description: 'Unfinished edit' });
      expect(c.getSnapshot().expense.status, c.getSnapshot().expense.message ?? '').toBe('editing');
    }
    if (task === 'payment') {
      f.groupBalances({
        byCurrency: [
          {
            currency: 'INR',
            balances: [
              { user: { _id: alex.id, name: alex.name }, balance: -100 },
              { user: { _id: sam.id, name: sam.name }, balance: 100 },
            ],
            debts: [
              {
                from: { _id: alex.id, name: alex.name },
                to: { _id: sam.id, name: sam.name },
                amount: 100,
              },
            ],
          },
        ],
      });
      await c.selectDestination('balances');
      await c.openRecordPayment(alex.id, sam.id, 'INR');
      expect(c.getSnapshot().screen).toBe('settlement');
    }
    if (task === 'To review') await c.openToReview(groupId);
    if (task === 'Group form') {
      c.startCreate();
      await c.preferredCurrencySettled();
      c.updateCreation({ name: 'Unfinished Group' });
    }
    if (task === 'Tags') c.openTags(groupId);
    if (task === 'Currencies') await c.openCurrencies(groupId);
    if (task === 'Leave Group') {
      c.openMembers();
      await c.reviewLeaveGroup();
    }
    const before = c.getSnapshot();
    expect(notificationTaskProtected(before)).toBe(true);
    const count = f.requests.length;
    await c.openWidget(
      destination === 'expense-tag'
        ? { kind: 'expense-tag', groupId, tagId }
        : destination === 'expense'
          ? { kind: 'expense', groupId }
          : destination === 'settle'
            ? { kind: 'settle', groupId, payment: { from: alex.id, to: sam.id, currency: 'INR' } }
            : destination === 'record-payment'
              ? { kind: 'record-payment', groupId }
              : destination === 'group'
                ? { kind: 'group', groupId }
                : destination,
    );
    const after = c.getSnapshot();
    expect(after.screen).toBe(before.screen);
    expect(after.detail).toBe(before.detail);
    for (const key of [
      'expense',
      'settlement',
      'creation',
      'toReview',
      'tagManager',
      'groupCurrencies',
      'leave',
    ] as const)
      expect(after[key]).toBe(before[key]);
    expect(after.tagsOpenFor).toBe(before.tagsOpenFor);
    expect(after.currenciesOpenFor).toBe(before.currenciesOpenFor);
    expect(after.notificationOpening.status).toBe('held');
    expect(after.heldNotificationNotice).toBe(after.heldNotification);
    expect(after.heldNotification).not.toBeNull();
    expect(f.requests.slice(count)).toEqual([]);
  },
);
it.each(['sign out', 'account change'] as const)(
  'drops a held widget tap on %s',
  async (action) => {
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    c.startCreate();
    await c.openWidget('home');
    const owner = c.getSnapshot().heldNotification!;
    if (action === 'sign out') await c.signOut();
    else {
      f.groupTags([
        { _id: tagId, name: 'Sam only Tag', isArchived: false, createdAt: '2026-11-01T00:00:00Z' },
      ]);
      await c.signIn('sam');
    }
    expect(c.getSnapshot().heldNotification).toBeNull();
    expect(c.getSnapshot().notificationOpening.status).toBe('idle');
    c.dismissPendingNotification(owner);
    await c.openPendingNotification();
    expect(c.getSnapshot().heldNotification).toBeNull();
  },
);

it('keeps the last Group balance as final when an authoritative read says it is archived', async () => {
  const f = fixture(),
    c = f.make();
  f.groupBalances({
    byCurrency: [
      {
        currency: 'INR',
        balances: [
          { user: { _id: alex.id, name: alex.name }, balance: -12 },
          { user: { _id: sam.id, name: sam.name }, balance: 12 },
        ],
        debts: [
          {
            from: { _id: alex.id, name: alex.name },
            to: { _id: sam.id, name: sam.name },
            amount: 12,
          },
        ],
      },
    ],
  });
  await c.signIn('alex');
  await c.openGroup(groupId);
  await c.refreshBalances();
  await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeDefined());
  const original = f.copies.at(-1)!.groups![groupId]!;
  f.archive();
  await c.openWidget({ kind: 'group', groupId });
  await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]?.archived).toBe(true));
  const copy = f.copies.at(-1)!;
  expect(copy.lostGroupIds).not.toContain(groupId);
  expect(copy.groups![groupId]).toMatchObject({
    currencies: original.currencies,
    verifiedAt: original.verifiedAt,
    balancesVerifiedAt: original.balancesVerifiedAt,
  });
  const session = { status: 'authenticated' as const, accountId: alex.id, loading: false };
  const setup = { widgetId: 7, accountId: alex.id, groupId };
  expect(
    groupWidget(
      copy.groups![groupId],
      { ...setup, kind: 'group' },
      widgetDimensions('4x2'),
      session,
      verified,
    ),
  ).toMatchObject({ state: 'archived', final: true, addExpense: false });
  expect(
    quickWidget(copy, { ...setup, kind: 'quick' }, { width: 172, height: 104 }, session),
  ).toMatchObject({
    state: 'archived',
    title: 'Group archived',
    subtitle: 'Choose another',
  });
  expect(c.getSnapshot().detail.data).toBeNull();
  expect(c.getSnapshot().detail.message).toBe(
    'This Group was archived, so nothing more can be saved in it.',
  );
});

it('stores first names and two initials so members with the same first name remain distinct', async () => {
  const shah = { _id: 'a00000000000000000000003', name: 'Priya Shah' };
  const kapoor = { _id: 'a00000000000000000000004', name: 'Priya Kapoor' };
  const f = fixture([{ id: kapoor._id, name: kapoor.name, email: 'kapoor@example.test' }]);
  const c = f.make();
  f.groupBalances({
    byCurrency: [
      {
        currency: 'INR',
        balances: [
          { user: { _id: alex.id, name: alex.name }, balance: -30 },
          { user: shah, balance: 10 },
          { user: kapoor, balance: 20 },
        ],
        debts: [
          { from: { _id: alex.id, name: alex.name }, to: shah, amount: 10 },
          { from: { _id: alex.id, name: alex.name }, to: kapoor, amount: 20 },
        ],
      },
    ],
  });
  await c.signIn('alex');
  await c.openGroup(groupId);
  await c.refreshBalances();
  await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeDefined());
  const part = f.copies.at(-1)!.groups![groupId];
  expect(part.currencies[0].payments).toMatchObject([
    { fromName: 'Alex', fromInitials: 'AR', toName: 'Priya', toInitials: 'PS' },
    { fromName: 'Alex', fromInitials: 'AR', toName: 'Priya', toInitials: 'PK' },
  ]);
  expect(JSON.stringify(part)).not.toMatch(/Rivera|Shah|Kapoor/);
  const session = { status: 'authenticated' as const, accountId: alex.id, loading: false };
  const setup = { kind: 'group' as const, widgetId: 7, accountId: alex.id, groupId };
  expect(
    groupWidget(part, setup, widgetDimensions('4x2'), session, verified).payments,
  ).toMatchObject([
    { firstName: 'Priya', initials: 'PS' },
    { firstName: 'Priya', initials: 'PK' },
  ]);
});

it('keeps Trip calendar dates from the existing Group read and its verification time', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  f.trip();
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.groups?.[groupId]?.tripDates).toEqual({
      start: '2026-11-08',
      end: '2026-11-10',
    }),
  );
  expect(f.copies.at(-1)?.groups?.[groupId]?.verifiedAt).toBe(verified);
  expect(f.requests.filter((r) => r.path === `/api/groups/${groupId}`)).toHaveLength(1);
});

it.each(['sign out', 'account change', '403', '404', '401'] as const)(
  'applies the Widget copy purge rules to Trip dates on %s',
  async (action) => {
    const f = fixture();
    f.trip();
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() =>
      expect(f.copies.at(-1)?.groups?.[groupId]?.tripDates?.start).toBe('2026-11-08'),
    );
    f.events.length = 0;
    if (action === 'sign out' || action === 'account change') {
      if (action === 'sign out') await c.signOut();
      else await c.signIn('sam');
      expect(f.events.indexOf('clear')).toBeGreaterThanOrEqual(0);
      expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
    } else if (action === '401') {
      const saved = structuredClone(f.copies.at(-1));
      f.expire();
      await c.openGroup(groupId, false);
      await vi.waitFor(() => expect(f.events).toContain('expired'));
      expect(f.events).not.toContain('clear');
      expect(f.copies.at(-1)).toEqual(saved);
    } else {
      f.refuse(Number(action));
      await c.openGroup(groupId, false);
      await vi.waitFor(() => expect(f.copies.at(-1)?.groups?.[groupId]).toBeUndefined());
      expect(f.copies.at(-1)?.lostGroupIds).toContain(groupId);
    }
  },
);

it('saves a Month summary from the existing page read with its own time and exact currency amounts', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  f.month();
  const c = f.make();
  await c.signIn('alex');
  const groupTime = verified + 60_000;
  clock.mockReturnValue(groupTime);
  await c.openGroup(groupId);
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.months?.[groupId]).toEqual({
      month: '2026-11',
      verifiedAt: groupTime,
      count: 12,
      mainCurrency: 'INR',
      mainCurrencyOnly: true,
      totals: [
        { currency: 'INR', totalMinor: 2354000 },
        { currency: 'JPY', totalMinor: 42000 },
      ],
      shareMinor: 785000,
    }),
  );
  expect(f.requests.filter((r) => r.path.endsWith('/expenses'))).toHaveLength(1);
  expect(f.requests.filter((r) => r.path === `/api/groups/${groupId}`)).toHaveLength(1);
  clock.mockReturnValue(groupTime + 60_000);
  await c.refreshBalances();
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.groups?.[groupId]?.balancesVerifiedAt).toBe(groupTime + 60_000),
  );
  expect(f.copies.at(-1)?.months?.[groupId]?.verifiedAt).toBe(groupTime);
});

it('restores the current Month summary with the time of its saved read after restarting offline', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  f.month();
  const first = f.make();
  await first.signIn('alex');
  await first.openGroup(groupId);
  await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]?.shareMinor).toBe(785000));
  first.dispose();
  f.offline();
  vi.spyOn(Date, 'now').mockReturnValue(verified + 3_600_000);
  const restarted = f.make();
  await restarted.restore();
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.months?.[groupId]).toMatchObject({
      month: '2026-11',
      shareMinor: 785000,
      verifiedAt: verified,
    }),
  );
});

it('keeps the current Month copy when another Month is read, without relabelling its figures', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  f.month();
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]).toBeDefined());
  const original = structuredClone(f.copies.at(-1)?.months?.[groupId]);
  f.month(7);
  await c.selectMonth('2026-10');
  expect(c.getSnapshot().financial.month).toBe('2026-10');
  expect(f.copies.at(-1)?.months?.[groupId]).toEqual(original);
});

it.each(['sign out', 'account change', '403', '404', '401'] as const)(
  'applies the Widget copy purge rules to the Month on %s',
  async (action) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture();
    f.month();
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]).toBeDefined());
    f.events.length = 0;
    if (action === 'sign out' || action === 'account change') {
      if (action === 'sign out') await c.signOut();
      else await c.signIn('sam');
      expect(f.events.indexOf('clear')).toBeGreaterThanOrEqual(0);
      expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
      if (action === 'account change') {
        await vi.waitFor(() => expect(f.copies.at(-1)?.accountId).toBe(sam.id));
        expect(f.copies.at(-1)?.months?.[groupId]).toBeUndefined();
      }
    } else if (action === '401') {
      const saved = structuredClone(f.copies.at(-1));
      f.expire();
      await c.openGroup(groupId, false);
      await vi.waitFor(() => expect(f.events).toContain('expired'));
      expect(f.events).not.toContain('clear');
      expect(f.copies.at(-1)).toEqual(saved);
    } else {
      f.refuse(Number(action));
      await c.openGroup(groupId, false);
      await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]).toBeUndefined());
      expect(f.copies.at(-1)?.groups?.[groupId]).toBeUndefined();
      expect(f.copies.at(-1)?.lostGroupIds).toContain(groupId);
    }
  },
);

it.each(['sign out', 'account change', '403', '404', '401'] as const)(
  'keeps Tags, Trip dates, Months, payments, Finish later and Recent under the same purge rule on %s',
  async (action) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
    const f = fixture([], true);
    f.trip();
    f.expenses();
    const recent = parseExpensePageResponse({
      status: 200,
      data: f.backend.world.expenses[groupId],
    }).recent;
    f.month();
    f.groupBalances(paymentBalances);
    const month = parseExpensePageResponse({
      status: 200,
      data: f.backend.world.expenses[groupId],
    });
    f.backend.world.expenses[groupId] = { ...month, recent };
    f.recentPlacements(1);
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await c.openExpense(groupId);
    await c.updateExpenseDraft({
      description: 'Private unfinished groceries',
      amount: '123',
      tagId,
    });
    await c.closeExpense(true);
    await vi.waitFor(() => {
      expect(f.storedCopy()?.tags?.[groupId]?.rows).toEqual([{ id: tagId, name: 'Groceries' }]);
      expect(f.storedCopy()?.groups?.[groupId]?.tripDates).toEqual({
        start: '2026-11-08',
        end: '2026-11-10',
      });
      expect(f.storedCopy()?.months?.[groupId]?.shareMinor).toBe(785000);
      expect(f.storedCopy()?.groups?.[groupId]?.currencies[0]?.payments).toEqual([
        expect.objectContaining({ from: alex.id, to: sam.id, amountMinor: 10000 }),
      ]);
      expect(f.storedCopy()?.finishLater).toEqual({ groupId, groupName: 'Maple House' });
      expect(f.storedCopy()?.review?.count).toBe(1);
      expect(overview(f).payments).toHaveLength(1);
      expect(overview(f).finishLater?.groupName).toBe('Maple House');
      expect(f.storedCopy()?.recents?.[groupId]?.rows[0]?.description).toBe('Private beach lunch');
    });
    const saved = structuredClone(f.storedCopy());
    f.events.length = 0;
    f.sessionCopies.length = 0;
    if (action === 'sign out' || action === 'account change') {
      if (action === 'sign out') await c.signOut();
      else await c.signIn('sam');
      expect(f.sessionCopies.find((event) => event.status === 'signed-out')?.copy).toBeNull();
      expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
      expect(f.events.lastIndexOf('redraw')).toBeGreaterThan(f.events.indexOf('signed-out'));
      if (action === 'sign out') expect(f.storedCopy()).toBeNull();
      else {
        await vi.waitFor(() => expect(f.storedCopy()?.accountId).toBe(sam.id));
        expect(f.storedCopy()?.groups?.[groupId]?.tripDates).toBeUndefined();
        expect(f.storedCopy()?.months?.[groupId]).toBeUndefined();
        expect(f.storedCopy()?.groups?.[groupId]).toBeUndefined();
        expect(f.storedCopy()?.finishLater).toBeUndefined();
        expect(f.storedCopy()?.recents?.[groupId]).toBeUndefined();
      }
    } else if (action === '401') {
      f.expire();
      await c.openGroup(groupId, false);
      await vi.waitFor(() => expect(f.events).toContain('expired'));
      expect(f.events).not.toContain('clear');
      expect(f.storedCopy()).toEqual(saved);
      expect(f.sessionCopies.find((event) => event.status === 'expired')?.copy).toEqual(saved);
    } else {
      f.refuse(Number(action));
      await c.openGroup(groupId, false);
      await vi.waitFor(() => {
        expect(f.storedCopy()?.lostGroupIds).toContain(groupId);
        expect(f.storedCopy()?.tags?.[groupId]).toBeUndefined();
        expect(f.storedCopy()?.groups?.[groupId]?.tripDates).toBeUndefined();
        expect(f.storedCopy()?.months?.[groupId]).toBeUndefined();
        expect(f.storedCopy()?.groups?.[groupId]).toBeUndefined();
        expect(f.storedCopy()?.finishLater).toBeUndefined();
        expect(f.storedCopy()?.recents?.[groupId]).toBeUndefined();
      });
    }
    await vi.waitFor(() => {
      expect(overview(f).payments).toEqual([]);
      expect(overview(f).finishLater).toBeNull();
    });
  },
);

it('keeps the Month section even if the separate Balances read fails', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  f.month();
  f.groupBalances({ byCurrency: null });
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]?.shareMinor).toBe(785000));
  expect(f.copies.at(-1)?.groups?.[groupId]).toBeUndefined();
});

it('retires the saved Month after a save until the existing Month read succeeds again', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  f.month();
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]).toBeDefined());
  await c.openExpense(groupId);
  await c.updateExpenseDraft({ description: 'Groceries', amount: '100', tagId });
  f.offlineAfterSave();
  await c.saveExpense();
  await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]).toBeUndefined());
});

it('saves an empty Month as zero spending and keeps a missing member share absent', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture();
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.months?.[groupId]).toMatchObject({
      count: 0,
      totals: [{ currency: 'INR', totalMinor: 0 }],
      verifiedAt: verified,
    }),
  );
  expect(f.copies.at(-1)?.months?.[groupId]).not.toHaveProperty('shareMinor');
});

it.each(['trip', 'other', 'work', 'couple'] as const)(
  'reads the current Month for a %s Group and keeps its All time screen',
  async (theme) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture();
    f.theme(theme);
    f.month();
    const c = f.make();
    await c.signIn('alex');
    const before = f.requests.length;
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]?.shareMinor).toBe(785000));
    expect(c.getSnapshot().financial.month).toBeNull();
    expect(c.getSnapshot().financial.expenses.month).toBeNull();
    expect(f.requests.slice(before).filter((r) => r.method === 'GET')).toHaveLength(
      theme === 'trip' ? 5 : 4,
    );
    expect(
      f.requests
        .slice(before)
        .filter((r) => r.path.endsWith('/expenses') && r.query?.includes('dateFrom=2026-11-01')),
    ).toHaveLength(1);
    expect(f.copies.at(-1)?.months?.[groupId]?.verifiedAt).toBe(verified);
  },
);

it.each(['trip', 'other'] as const)(
  'keeps the %s Group’s Month time after an offline restart and a failed refresh',
  async (theme) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture();
    f.theme(theme);
    f.month();
    const first = f.make();
    await first.signIn('alex');
    await first.openGroup(groupId);
    await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]).toBeDefined());
    f.monthFails(500);
    vi.spyOn(Date, 'now').mockReturnValue(verified + 60_000);
    await first.openGroup(groupId, false);
    expect(f.copies.at(-1)?.months?.[groupId]?.verifiedAt).toBe(verified);
    first.dispose();
    f.offline();
    const restarted = f.make();
    await restarted.restore();
    await restarted.openGroup(groupId);
    await vi.waitFor(() =>
      expect(f.copies.at(-1)?.months?.[groupId]).toMatchObject({
        verifiedAt: verified,
        shareMinor: 785000,
      }),
    );
    expect(restarted.getSnapshot().financial.month).toBeNull();
  },
);

it.each([true, false])(
  'does not project a cached Month after the Group is forgotten, denied=%s',
  async (denied) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture();
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    const copies: WidgetCopy[] = [];
    const monthRead = vi.fn(() => ({
      month: '2026-11',
      read: {
        source: 'network' as const,
        refreshedAt: verified,
        value: {
          status: 200,
          data: {
            expenses: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
            summary: { count: 0, totalsByCurrency: [], userOwes: 0, userGetsBack: 0 },
          },
        },
      },
    }));
    const copy = createWidgetCopy(
      {
        write: async (value) => {
          copies.push(value);
        },
        clear: async () => {},
        setSession: async () => {},
        redraw: async () => {},
      },
      () => ({
        accountId: alex.id,
        write: (operation) => operation(),
        writeSavedCopy: (operation) => operation(),
      }),
      () => undefined,
      () => null,
      undefined,
      () => verified,
      () => null,
      () => true,
      monthRead,
    );
    copy.forgetGroup(groupId, denied);
    copy.update(c.getSnapshot());
    await copy.idle();
    expect(monthRead).not.toHaveBeenCalled();
    expect(copies.at(-1)?.months?.[groupId]).toBeUndefined();
  },
);

it.each(['trip', 'other'] as const)(
  'purges a %s Group when its additional Month read is refused',
  async (theme) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture();
    f.theme(theme);
    f.month();
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]).toBeDefined());
    f.monthFails(403);
    await c.openGroup(groupId, false);
    await vi.waitFor(() => expect(f.copies.at(-1)?.lostGroupIds).toContain(groupId));
    expect(f.copies.at(-1)?.months?.[groupId]).toBeUndefined();
    expect(f.copies.at(-1)?.groups?.[groupId]).toBeUndefined();
  },
);

it('uses the newly reported phone zone for the app Month read and the saved Widget copy', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-01T00:30:00Z'));
  const resolve = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...resolve.call(this), timeZone: 'Pacific/Honolulu' };
  });
  const f = fixture();
  f.theme('other');
  f.month();
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.copies.at(-1)?.months?.[groupId]?.month).toBe('2026-10'));
  expect(f.requests.some((r) => r.query?.includes('dateFrom=2026-10-01'))).toBe(true);
});

it('Quick actions Record payment opens Settle up with nothing filled, including when all square', async () => {
  const f = fixture(),
    c = f.make();
  f.groupBalances({
    byCurrency: [
      {
        currency: 'INR',
        balances: [
          { user: { _id: alex.id, name: alex.name }, balance: 0 },
          { user: { _id: sam.id, name: sam.name }, balance: 0 },
        ],
        debts: [],
      },
    ],
  });
  await c.signIn('alex');
  await c.openWidget({ kind: 'record-payment', groupId });
  expect(c.getSnapshot().settlement.balances.flatMap((b) => b.debts)).toEqual([]);
  expect(c.getSnapshot().settlement.balances).toHaveLength(1);
  expect(c.getSnapshot().screen).toBe('settlement');
  expect(c.getSnapshot().settlement).toMatchObject({ status: 'ready', chosen: null, draft: null });
  expect(
    f.requests.filter((r) => r.method !== 'GET' && r.path !== '/api/auth/demo-persona/sign-in'),
  ).toEqual([]);
});

it('keeps active Tags in the Widget copy after a Group read, without reading balances or making another request', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  f.groupTags([{ _id: tagId, name: 'Food', isArchived: false, createdAt: '2026-11-01T00:00:00Z' }]);
  vi.spyOn(Date, 'now').mockReturnValue(verified + 1000);
  const before = f.requests.length;
  await c.openExpense(groupId);
  await vi.waitFor(() =>
    expect(f.copies.at(-1)?.tags?.[groupId]?.rows).toEqual([{ id: tagId, name: 'Food' }]),
  );
  expect(f.requests.slice(before).filter((r) => r.path === `/api/groups/${groupId}`)).toHaveLength(
    1,
  );
  expect(f.requests.slice(before).some((r) => r.path.endsWith('/balances'))).toBe(false);
});

it('a Tag shortcut sets a new Expense Tag and never replaces an unfinished draft', async () => {
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openWidget({ kind: 'expense-tag', groupId, tagId });
  expect(c.getSnapshot().expense.draft?.tagId).toBe(tagId);
  await c.updateExpenseDraft({ description: 'Kept draft', tagId: '' });
  await c.back();
  await c.openWidget({ kind: 'expense-tag', groupId, tagId });
  expect(c.getSnapshot().expense.draft).toMatchObject({ description: 'Kept draft', tagId: '' });
});

it.each(['sign out', 'account change', '401'] as const)(
  'active Tag copies follow the account purge rule on %s',
  async (action) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openExpense(groupId);
    await c.closeExpense();
    await vi.waitFor(() =>
      expect(f.storedCopy()?.tags?.[groupId]?.rows).toEqual([{ id: tagId, name: 'Groceries' }]),
    );
    f.events.length = 0;
    if (action === '401') {
      f.expire();
      await c.refreshHome();
      await vi.waitFor(() => expect(f.events).toContain('expired'));
      expect(f.storedCopy()?.tags?.[groupId]?.rows).toHaveLength(1);
      expect(f.events).not.toContain('clear');
      const view = quickWidget(
        f.storedCopy(),
        { kind: 'quick', widgetId: 8, accountId: alex.id, groupId, tagIds: [tagId] },
        { width: 360, height: 104 },
        { status: 'expired' },
      );
      expect(JSON.stringify(view)).not.toContain('Groceries');
    } else {
      if (action === 'sign out') await c.signOut();
      else {
        f.groupTags([
          {
            _id: tagId,
            name: 'Sam only Tag',
            isArchived: false,
            createdAt: '2026-11-01T00:00:00Z',
          },
        ]);
        await c.signIn('sam');
      }
      expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
      if (action === 'sign out') expect(f.storedCopy()).toBeNull();
      else {
        await vi.waitFor(() =>
          expect(f.storedCopy()?.tags?.[groupId]?.rows).toEqual([
            { id: tagId, name: 'Sam only Tag' },
          ]),
        );
      }
    }
  },
);

it('a fresh Group read replaces active Tags, removing archived and deleted Tags', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId, false);
  await vi.waitFor(() => expect(f.storedCopy()?.tags?.[groupId]?.rows).toHaveLength(1));
  clock.mockReturnValue(verified + 1000);
  f.groupTags([
    { _id: tagId, name: 'Groceries', createdAt: '2026-11-01T00:00:00Z', isArchived: true },
  ]);
  await c.openGroup(groupId, false);
  await vi.waitFor(() => expect(f.storedCopy()?.tags?.[groupId]?.rows).toEqual([]));
});

it('keeps the active Tags supplied by the existing Groups list before any Group is opened', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() =>
    expect(f.storedCopy()?.tags?.[groupId]).toEqual({
      verifiedAt: verified,
      rows: [{ id: tagId, name: 'Groceries' }],
    }),
  );
  expect(f.requests.filter((request) => request.path === `/api/groups/${groupId}`)).toEqual([]);
});

it('a newer Groups list retires a Tag without an older open Group read restoring it', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openExpense(groupId);
  await c.closeExpense();
  clock.mockReturnValue(verified + 1000);
  f.groupTags([
    { _id: tagId, name: 'Groceries', createdAt: '2026-11-01T00:00:00Z', isArchived: true },
  ]);
  await c.checkCreatedGroups();
  await vi.waitFor(() =>
    expect(f.storedCopy()?.tags?.[groupId]).toEqual({ verifiedAt: verified + 1000, rows: [] }),
  );
});

it('Tag-only entry leaves no stored draft or protected task and the next shortcut applies', async () => {
  const f = fixture(),
    c = f.make();
  const second = 'e00000000000000000000002';
  f.groupTags(
    [tagId, second].map((id, i) => ({
      _id: id,
      name: i ? 'Rent' : 'Food',
      isArchived: false,
      createdAt: '2026-11-01T00:00:00Z',
    })),
  );
  await c.signIn('alex');
  await c.openWidget({ kind: 'expense-tag', groupId, tagId });
  expect(c.getSnapshot().expense.draft?.tagId).toBe(tagId);
  await c.back();
  expect(await f.drafts.load(alex.id, groupId)).toBeNull();
  expect(notificationTaskProtected(c.getSnapshot())).toBe(false);
  await c.openWidget({ kind: 'expense-tag', groupId, tagId: second });
  expect(c.getSnapshot().expense.draft?.tagId).toBe(second);
  await c.back();
  await c.openWidget({ kind: 'expense', groupId });
  expect(c.getSnapshot().expense.draft?.tagId).toBe('');
  expect(await f.drafts.load(alex.id, groupId)).toBeNull();
});

it.each(['archived', 'another Group'])(
  'a shortcut for %s Tag opens without assigning or storing it',
  async (kind) => {
    const f = fixture(),
      c = f.make();
    if (kind === 'archived')
      f.groupTags([
        { _id: tagId, name: 'Old', isArchived: true, createdAt: '2026-11-01T00:00:00Z' },
      ]);
    if (kind === 'another Group')
      f.addGroup({
        ...f.group(),
        _id: 'b00000000000000000000002',
        name: 'Another Group',
        tags: [
          {
            _id: 'e00000000000000000000099',
            name: 'Foreign Tag',
            isArchived: false,
            createdAt: '2026-11-01T00:00:00Z',
          },
        ],
      });
    await c.signIn('alex');
    await c.openWidget({
      kind: 'expense-tag',
      groupId,
      tagId: kind === 'archived' ? tagId : 'e00000000000000000000099',
    });
    expect(c.getSnapshot().screen).toBe('expense');
    expect(c.getSnapshot().expense.draft?.tagId).toBe('');
    await c.back();
    expect(await f.drafts.load(alex.id, groupId)).toBeNull();
  },
);

it.each(['older', 'equal'] as const)(
  'a refused Group stays lost with an %s trusted read until a newer one arrives',
  async (age) => {
    let time = verified;
    vi.spyOn(Date, 'now').mockImplementation(() => time);
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openExpense(groupId);
    let envelope = {
      source: 'network' as const,
      refreshedAt: time,
      value: { status: 200, data: f.group() },
    };
    const copies: WidgetCopy[] = [];
    const write = async <T>(operation: () => Promise<T>) => operation();
    const projection = createWidgetCopy(
      {
        write: async (copy) => {
          copies.push(copy);
        },
        clear: async () => {},
        setSession: async () => {},
        redraw: async () => {},
      },
      () => ({ accountId: alex.id, write, writeSavedCopy: write }),
      () => undefined,
      () => null,
      undefined,
      () => time,
      () => ({
        group: envelope,
        balances: {
          source: 'network',
          refreshedAt: time,
          value: { status: 200, data: { byCurrency: [] } },
        },
      }),
    );
    projection.update(c.getSnapshot());
    await projection.idle();
    expect(copies.at(-1)?.tags?.[groupId]?.rows).toHaveLength(1);
    time += 1000;
    projection.forgetGroup(groupId, true);
    if (age === 'equal') envelope.refreshedAt = time;
    projection.update(c.getSnapshot());
    await projection.idle();
    expect(copies.at(-1)?.lostGroupIds).toContain(groupId);
    expect(copies.at(-1)?.tags?.[groupId]).toBeUndefined();
    expect(copies.at(-1)?.groups?.[groupId]).toBeUndefined();
    time += 1;
    envelope = { ...envelope, refreshedAt: time };
    projection.update(c.getSnapshot());
    await projection.idle();
    expect(copies.at(-1)?.lostGroupIds).not.toContain(groupId);
    expect(copies.at(-1)?.tags?.[groupId]?.rows).toHaveLength(1);
  },
);

const paymentBalances = {
  byCurrency: [
    {
      currency: 'INR',
      balances: [
        { user: { _id: alex.id, name: alex.name }, balance: -100 },
        { user: { _id: sam.id, name: sam.name }, balance: 100 },
      ],
      debts: [
        {
          from: { _id: alex.id, name: alex.name },
          to: { _id: sam.id, name: sam.name },
          amount: 100,
        },
      ],
    },
  ],
};
const overview = (f: ReturnType<typeof fixture>) => {
  const r = f.record();
  return overviewWidget(
    r.copy,
    { kind: 'balances', widgetId: 27 },
    { width: 360, height: 584 },
    r.session,
    verified + 60000,
  );
};
it('keeps a read Group’s own Suggested payments without any placed Group widget, with its read time', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  f.groupBalances(paymentBalances);
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.record().copy?.home).toBeTruthy());
  vi.spyOn(Date, 'now').mockReturnValue(verified + 60000);
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(overview(f).payments).toHaveLength(1));
  expect(overview(f).payments[0]).toMatchObject({
    groupName: 'Maple House',
    amount: '₹100.00',
    verifiedAt: verified + 60000,
    target: { kind: 'settle', groupId, payment: { from: alex.id, to: sam.id, currency: 'INR' } },
  });
  expect(f.record().copy?.home?.verifiedAt).toBe(verified);
  const n = f.requests.length;
  overview(f);
  expect(f.requests).toHaveLength(n);
});
it.each(['sign-out', 'account-change', 'denied', '401'] as const)(
  'guards Overview payments after %s',
  async (reason) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture(),
      c = f.make();
    f.groupBalances(paymentBalances);
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(overview(f).payments).toHaveLength(1));
    const before = f.record().copy;
    f.events.length = 0;
    if (reason === 'sign-out') await c.signOut();
    if (reason === 'account-change') await c.signIn('sam');
    if (reason === 'denied') {
      f.refuse(403);
      await c.openGroup(groupId, false);
    }
    if (reason === '401') {
      f.expire();
      await c.refreshHome();
    }
    await vi.waitFor(() => expect(overview(f).payments).toEqual([]));
    if (reason === '401') {
      expect(f.record().copy).toEqual(before);
      expect(f.record().session.status).toBe('expired');
      expect(f.events).not.toContain('clear');
    } else if (reason === 'denied') {
      expect(f.record().copy?.groups?.[groupId]).toBeUndefined();
    } else {
      expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
      if (reason === 'sign-out') expect(f.record().copy).toBeNull();
      if (reason === 'account-change') expect(f.record().copy?.groups ?? {}).toEqual({});
    }
  },
);

it('keeps Suggested payments when Balances is read by a payment check without opening the Group', async () => {
  const f = fixture();
  f.groupBalances(paymentBalances);
  const c = f.make();
  await c.signIn('alex');
  await c.openWidget({
    kind: 'settle',
    groupId,
    payment: { from: alex.id, to: sam.id, currency: 'INR' },
  });
  expect(c.getSnapshot().screen).toBe('settlement');
  await vi.waitFor(() =>
    expect(overview(f).payments).toMatchObject([{ groupId, amount: '₹100.00' }]),
  );
});

it.each(['Overview', 'Group', 'Person'] as const)(
  'refuses an old %s payment tap after its Group was archived elsewhere',
  async (source) => {
    const f = fixture(),
      c = f.make();
    f.groupBalances({
      byCurrency: [
        {
          currency: 'INR',
          balances: [
            { user: { _id: alex.id, name: alex.name }, balance: -12 },
            { user: { _id: sam.id, name: sam.name }, balance: 12 },
          ],
          debts: [
            {
              from: { _id: alex.id, name: alex.name },
              to: { _id: sam.id, name: sam.name },
              amount: 12,
            },
          ],
        },
      ],
    });
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(overview(f).payments).toHaveLength(1));
    const record = f.record();
    const groupPayment = groupWidget(
      record.copy!.groups![groupId],
      { kind: 'group', widgetId: 7, accountId: alex.id, groupId },
      { width: 360, height: 344 },
      record.session,
      verified,
    ).payments[0]!.payment;
    const target =
      source === 'Overview'
        ? overview(f).payments[0]!.target
        : source === 'Person'
          ? personWidget(
              record.copy,
              {
                kind: 'person',
                widgetId: 88,
                accountId: alex.id,
                person: { id: sam.id, firstName: 'Sam', initials: 'SC' },
              },
              { width: 360, height: 224 },
              record.session,
              verified,
            ).payments[0]!.target
          : { kind: 'settle' as const, groupId, payment: groupPayment! };
    await c.back();
    f.archive();
    const before = f.requests.length;
    await c.openWidget(target);
    expect(c.getSnapshot().screen).toBe('group');
    expect(c.getSnapshot().detail.data).toBeNull();
    expect(c.getSnapshot().detail.message).toBe(
      'This Group was archived, so nothing more can be saved in it.',
    );
    expect(c.getSnapshot().settlement.status).toBe('idle');
    expect(f.requests.slice(before).filter((r) => r.path === `/api/groups/${groupId}`)).not.toEqual(
      [],
    );
    expect(f.requests.slice(before).filter((r) => r.path.includes('/settlements'))).toEqual([]);
  },
);

describe('Overview Finish later copy', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    vi.stubEnv('TZ', 'Asia/Kolkata');
  });
  it.each([
    { description: '', amount: '' },
    { description: 'Private offline entry', amount: '123' },
  ])(
    'copies an explicit offline Finish later choice without its typed facts ($description)',
    async (entries) => {
      vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
      const f = fixture(),
        c = f.make();
      await c.signIn('alex');
      await c.openExpense(groupId);
      await c.updateExpenseDraft(entries);
      f.offline();
      await c.refresh();
      expect(c.getSnapshot().offline.active).toBe(true);
      await c.keepExpenseAsSharedDraft();
      expect(c.getSnapshot().screen).toBe('group');
      await vi.waitFor(() =>
        expect(f.record().copy?.finishLater).toEqual({ groupId, groupName: 'Maple House' }),
      );
      expect(await f.phone.stores.expenseDrafts.load(alex.id, groupId)).toMatchObject({
        version: 1,
        blank: null,
        draft: entries,
      });
      expect(
        f.requests.filter(
          (r) =>
            r.method === 'POST' && (r.path.endsWith('/expenses') || r.path.includes('/drafts')),
        ),
      ).toEqual([]);
      f.online();
      await c.back();
      await c.refreshHome();
      await vi.waitFor(() => expect(overview(f).finishLater?.groupName).toBe('Maple House'));
    },
  );
  it('writes only the Group of a Finish later draft, and the Overview tap resumes its device entries', async () => {
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openExpense(groupId);
    await c.updateExpenseDraft({
      description: 'Private unfinished groceries',
      amount: '123',
      tagId,
    });
    await c.closeExpense(true);
    await vi.waitFor(() =>
      expect(f.copies.at(-1)).toHaveProperty('finishLater', { groupId, groupName: 'Maple House' }),
    );
    const copy = f.copies.at(-1)!;
    expect(JSON.stringify(copy)).not.toContain('Private unfinished groceries');
    expect(JSON.stringify(copy)).not.toContain('"amount":"123"');
    const view = overviewWidget(
      copy,
      { kind: 'balances', widgetId: 7 },
      { width: 360, height: 464 },
      f.record().session,
      Date.now(),
    );
    expect(view.finishLater?.groupName).toBe('Maple House');
    await c.openWidget(view.finishLater!.target);
    expect(c.getSnapshot().expense.draft).toMatchObject({
      description: 'Private unfinished groceries',
      amount: '123',
    });
    expect(f.requests.filter((r) => r.method === 'POST' && r.path.endsWith('/expenses'))).toEqual(
      [],
    );
  });

  it.each(['save', 'discard'] as const)(
    'redraws without the device draft after %s, including an earlier Home summary',
    async (action) => {
      vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
      const f = fixture(),
        c = f.make();
      await c.signIn('alex');
      await c.openExpense(groupId);
      await c.updateExpenseDraft({ description: 'Unfinished', amount: '100', tagId });
      await c.closeExpense(true);
      await c.back();
      await vi.waitFor(() => expect(f.record().copy?.finishLater?.groupId).toBe(groupId));
      await c.openWidget({ kind: 'expense', groupId });
      if (c.getSnapshot().expense.status === 'resume') c.resumeExpenseDraft();
      const n = f.events.length;
      if (action === 'save') await c.saveExpense();
      else await c.discardExpenseDraft();
      await vi.waitFor(() => expect(f.record().copy?.finishLater).toBeUndefined());
      expect(f.events.slice(n)).toContain('redraw');
      expect(await f.phone.stores.expenseDrafts.load(alex.id, groupId)).toBeNull();
    },
  );
  it.each(['sign-out', 'account-change', 'denied', '401'] as const)(
    'guards the Finish later Group after %s',
    async (reason) => {
      vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
      const f = fixture(),
        c = f.make();
      await c.signIn('alex');
      await c.openExpense(groupId);
      await c.updateExpenseDraft({ description: 'Private entry', amount: '100', tagId });
      await c.closeExpense(true);
      await c.back();
      await vi.waitFor(() => expect(f.record().copy?.finishLater?.groupId).toBe(groupId));
      const before = f.record().copy;
      f.events.length = 0;
      if (reason === 'sign-out') await c.signOut();
      if (reason === 'account-change') await c.signIn('sam');
      if (reason === 'denied') {
        f.refuse(403);
        await c.openGroup(groupId, false);
      }
      if (reason === '401') {
        f.expire();
        await c.refreshHome();
      }
      await vi.waitFor(() => expect(overview(f).finishLater).toBeNull());
      if (reason === '401') {
        expect(f.record().copy).toEqual(before);
        expect(f.record().session.status).toBe('expired');
        expect(f.events).not.toContain('clear');
      } else if (reason === 'denied') expect(f.record().copy?.finishLater).toBeUndefined();
      else {
        expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
        expect(f.record().copy?.finishLater).toBeUndefined();
      }
    },
  );
  it('restores the same account’s device draft offline without exposing another account’s entry', async () => {
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openExpense(groupId);
    await c.updateExpenseDraft({ description: 'Kept on this phone', amount: '100', tagId });
    await c.closeExpense(true);
    await c.back();
    await vi.waitFor(() => expect(f.record().copy?.finishLater?.groupId).toBe(groupId));
    f.offline();
    const restarted = f.make();
    await restarted.restore();
    await vi.waitFor(() => expect(f.record().copy?.finishLater?.groupId).toBe(groupId));
    expect(f.record().copy?.accountId).toBe(alex.id);
  });
});

it('writes Recent only for a placed opt-in, with no extra request, full name or history', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture([], true);
  f.expenses();
  const c = f.make();
  await c.signIn('alex');
  const requests = f.requests.length;
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.months?.[groupId]).toBeDefined());
  expect(f.requests.slice(requests).filter((r) => r.method === 'GET')).toHaveLength(3);
  expect(JSON.stringify(f.currentCopy())).not.toContain('Private beach lunch');
  f.recentPlacements(1);
  await c.back();
  const warm = f.requests.length;
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(1));
  expect(f.requests.slice(warm).filter((r) => r.path.endsWith('/expenses'))).toHaveLength(1);
  expect(f.requests.slice(warm).find((r) => r.path.endsWith('/expenses'))?.query).toContain(
    'includeRecent=1',
  );
  expect(f.currentCopy()?.recents?.[groupId]).toMatchObject({
    verifiedAt: verified,
    rows: [{ description: 'Private beach lunch', payer: 'Sam', amountMinor: 3000 }],
  });
  for (const secret of ['Sam Chen', 'Old hidden history', 'Deleted private meal'])
    expect(JSON.stringify(f.currentCopy())).not.toContain(secret);
});

it.each(['trip', 'other'])(
  'enriches only the All time first page for a %s Group, not its Month summary',
  async (theme) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture([], true);
    f.theme(theme);
    f.expenses();
    f.recentPlacements(1);
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    const pages = f.requests.filter((r) => r.path.endsWith('/expenses'));
    expect(pages).toHaveLength(2);
    expect(pages.filter((r) => r.query?.includes('includeRecent=1'))).toHaveLength(1);
    expect(pages.find((r) => r.query?.includes('dateFrom='))?.query).not.toContain(
      'includeRecent=1',
    );
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(1));
  },
);

it('does not repeat Recent on load-more pages or a historical Month', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture([], true);
  f.expenses();
  f.recentPlacements(1);
  const data = parseExpensePageResponse({ status: 200, data: f.backend.world.expenses[groupId] });
  f.backend.reply('GET', `/api/groups/${groupId}/expenses`, ({ url }) => {
    const page = structuredClone(data);
    page.pagination = {
      page: Number(url.searchParams.get('page')),
      limit: 20,
      total: 21,
      totalPages: 2,
    };
    page.summary.count = 21;
    if (!url.searchParams.has('includeRecent')) delete page.recent;
    return Response.json({ status: 200, data: page });
  });
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  expect(c.getSnapshot().financial.expenses).toMatchObject({
    status: 'ready',
    pagination: { page: 1, totalPages: 2 },
  });
  await c.loadMoreExpenses();
  await c.selectMonth('2026-10');
  const pages = f.backend.requests.filter((r) => r.url.pathname.endsWith('/expenses'));
  expect(pages.map((r) => r.url.searchParams.get('page'))).toEqual(['1', '2', '1']);
  expect(pages.map((r) => r.url.searchParams.get('includeRecent'))).toEqual(['1', null, null]);
});

it('a newly opted-in Household reads the canonical Month while a historical Month stays shown', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture([], true);
  f.expenses();
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await c.selectMonth('2026-10');
  f.recentPlacements(1);
  const before = f.requests.length;
  await c.openGroup(groupId);
  expect(c.getSnapshot().financial.month).toBe('2026-10');
  const pages = f.requests.slice(before).filter((r) => r.path.endsWith('/expenses'));
  expect(pages).toHaveLength(1);
  expect(pages[0]?.query).toContain('dateFrom=2026-11-01');
  expect(pages[0]?.query).toContain('includeRecent=1');
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(1));
});

it('requests Recent again after opting out, restarting with a saved enriched page and opting in', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture([], true);
  f.expenses();
  f.recentPlacements(1);
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await c.selectMonth(null);
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(1));
  f.recentPlacements(0);
  await c.openSettings();
  await vi.waitFor(() => expect(f.currentCopy()?.recents).toEqual({}));
  c.dispose();
  const restarted = f.make();
  await restarted.restore();
  // A saved enriched All time page remains beside a warm ordinary current-Month page.
  f.backend.online = false;
  await restarted.openGroup(groupId);
  await restarted.selectMonth(null);
  f.backend.online = true;
  await restarted.selectMonth('2026-11');
  await restarted.back();
  f.recentPlacements(1);
  const before = f.requests.length;
  await restarted.openGroup(groupId);
  expect(f.requests.slice(before).filter((r) => r.query?.includes('includeRecent=1'))).toHaveLength(
    1,
  );
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(1));
});

it.each(['off', 'removed'] as const)(
  'removes descriptions when the last Recent widget is %s, retaining them while another opts in',
  async () => {
    const f = fixture([], true);
    f.expenses();
    f.recentPlacements(2);
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]).toBeDefined());
    f.recentPlacements(1);
    await c.back();
    await c.openGroup(groupId);
    expect(f.currentCopy()?.recents?.[groupId]).toBeDefined();
    f.recentPlacements(0);
    await c.back();
    await c.openGroup(groupId);
    await vi.waitFor(() =>
      expect(JSON.stringify(f.currentCopy())).not.toContain('Private beach lunch'),
    );
  },
);

it.each(['sign out', 'account change'] as const)(
  'purges Recent before the signed-out redraw on %s',
  async (action) => {
    const f = fixture([], true);
    f.expenses();
    f.recentPlacements(1);
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]).toBeDefined());
    f.privacyEvents.length = 0;
    if (action === 'sign out') await c.signOut();
    else await c.signIn('sam');
    const cleared = f.privacyEvents.findIndex((e) => e.event === 'clear');
    expect(cleared).toBeGreaterThanOrEqual(0);
    const signedOut = f.privacyEvents.findIndex((e) => e.event === 'signed-out');
    expect(signedOut).toBeGreaterThan(cleared);
    expect(f.privacyEvents[signedOut].copy).toBeNull();
  },
);

it.each([403, 404])('purges Recent when a Group read is refused with %s', async (status) => {
  const f = fixture([], true);
  f.expenses();
  f.recentPlacements(1);
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]).toBeDefined());
  f.refuse(status);
  await c.openGroup(groupId, false);
  await vi.waitFor(() => expect(f.currentCopy()?.lostGroupIds).toContain(groupId));
  expect(JSON.stringify(f.currentCopy())).not.toContain('Private beach lunch');
});

it('hides Recent on a 401 while preserving its saved part and verification time', async () => {
  const f = fixture([], true);
  f.expenses();
  f.recentPlacements(1);
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]).toBeDefined());
  const before = f.currentCopy()?.recents?.[groupId];
  f.events.length = 0;
  f.expire();
  await c.refreshHome();
  await vi.waitFor(() => expect(f.events).toContain('expired'));
  expect(f.currentCopy()?.recents?.[groupId]).toEqual(before);
  expect(f.events).not.toContain('clear');
});

it('reads saved payments with the opt-in first page, retaining exact paid-currency money and first names', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture([], true);
  f.expenses(true);
  f.recentPlacements(1);
  const c = f.make();
  await c.signIn('alex');
  const before = f.requests.length;
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(2));
  expect(f.requests.slice(before).filter((r) => r.method === 'GET')).toHaveLength(3);
  const expenseReads = f.requests.slice(before).filter((r) => r.path.endsWith('/expenses'));
  expect(expenseReads).toHaveLength(1);
  expect(expenseReads[0].query).toContain('includeRecent=1');
  expect(f.currentCopy()?.recents?.[groupId]?.rows[0]).toMatchObject({
    kind: 'settlement',
    description: 'Sam paid you',
    payer: 'Sam',
    amountMinor: 84000,
    currency: 'JPY',
  });
  for (const secret of ['Sam Chen', 'Alex Rivera', 'Private payment note'])
    expect(JSON.stringify(f.currentCopy())).not.toContain(secret);
});

it('an unfinished Expense never enters Recent', async () => {
  const f = fixture([], true);
  f.expenses();
  f.recentPlacements(1);
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]).toBeDefined());
  await c.openExpense(groupId);
  await c.updateExpenseDraft({ description: 'Unfinished private meal', amount: '10', tagId });
  expect(JSON.stringify(f.currentCopy())).not.toContain('Unfinished private meal');
  expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(1);
});

it.each([60_000, -60_000])(
  'only a canonical Month replaces an older All time Recent list after a %s ms clock change',
  async (delta) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture([], true);
    f.expenses(true);
    f.recentPlacements(1);
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await c.selectMonth(null);
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(2));
    clock.mockReturnValue(verified + delta);
    f.backend.world.expenses[groupId] = {
      expenses: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      summary: { count: 0, totalsByCurrency: [], userOwes: 0, userGetsBack: 0, byMember: [] },
      recent: { expenses: [], settlements: [] },
    };
    await c.selectMonth('2026-10');
    expect(
      f.requests.findLast((r) => r.query?.includes('dateFrom=2026-10-01'))?.query,
    ).not.toContain('includeRecent=1');
    expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(2);
    await c.selectMonth('2026-11');
    await c.refreshExpenses();
    await vi.waitFor(() =>
      expect(f.currentCopy()?.recents?.[groupId]).toEqual({
        verifiedAt: verified + delta,
        rows: [],
      }),
    );
    expect(JSON.stringify(f.currentCopy())).not.toContain('Private beach lunch');
    clock.mockReturnValue(verified + delta + 31_000);
    await c.openSettings();
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toEqual([]));
    expect(JSON.stringify(f.currentCopy())).not.toContain('Private beach lunch');
    c.dispose();
    f.offline();
    const restarted = f.make();
    await restarted.restore();
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toEqual([]));
    expect(JSON.stringify(f.currentCopy())).not.toContain('Private beach lunch');
  },
);

it('unsaved To review descriptions never enter the opted-in Widget copy', async () => {
  vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
  const f = fixture([], true);
  f.expenses();
  f.recentPlacements(1);
  const draft = {
    id: 'e00000000000000000000009',
    groupId,
    revision: 0,
    state: 'active',
    preparedBy: { kind: 'member' },
    changedBy: { kind: 'member' },
    values: {
      description: 'Unsaved To review secret',
      amount: 10,
      currency: 'INR',
      date: '2026-11-08',
    },
    missingFields: [],
    createdAt: '2026-11-08T00:00:00Z',
    updatedAt: '2026-11-08T00:00:00Z',
  };
  f.backend.world.toReview = {
    total: 1,
    groups: [
      {
        groupId,
        groupName: 'Maple House',
        currency: 'INR',
        category: 'home',
        count: 1,
        items: [{ draft, problems: [], duplicates: [] }],
      },
    ],
  };
  f.backend.world.pages[`/api/groups/${groupId}/drafts`] = [draft];
  const c = f.make();
  await c.signIn('alex');
  await c.openToReview(groupId);
  expect(c.getSnapshot().toReview.read.total).toBe(1);
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]?.rows).toHaveLength(1));
  expect(JSON.stringify(f.currentCopy())).not.toContain('Unsaved To review secret');
});

it('a Recent widget tap opens the Group Expenses without an individual Expense or editor', async () => {
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await c.openWidget({ kind: 'expenses', groupId });
  expect(c.getSnapshot()).toMatchObject({ screen: 'group', destination: 'expenses' });
  expect(c.getSnapshot().detail.data?.id).toBe(groupId);
});

it.each(['placement', 'money'] as const)(
  'a Recent %s failure still writes the other widget parts, session and redraw',
  async (fault) => {
    const f = fixture([], true);
    f.expenses(true);
    f.recentPlacements(1);
    const c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]).toBeDefined());
    f.events.length = 0;
    if (fault === 'placement') f.failRecentSelection(true);
    else {
      const value = f.backend.world.expenses[groupId];
      const recent = (value as { recent: { expenses: { amountMinor: number }[] } }).recent;
      recent.expenses[0].amountMinor = 1.5;
    }
    await c.openGroup(groupId, false);
    await vi.waitFor(() => expect(f.events).toContain('redraw'));
    expect(f.events).toContain('authenticated');
    expect(f.currentCopy()?.home).toBeDefined();
    expect(f.currentCopy()?.groups?.[groupId]).toBeDefined();
    expect(f.currentCopy()?.months?.[groupId]).toBeDefined();
    expect(f.currentCopy()?.recents).toEqual({});
    f.failRecentSelection(false);
    f.expenses(true);
    await c.openGroup(groupId, false);
    await vi.waitFor(() => expect(f.currentCopy()?.recents?.[groupId]).toBeDefined());
  },
);
it('keeps the Recent prompt for an old server without a complete enrichment', async () => {
  const f = fixture([], true);
  f.expenses();
  f.recentPlacements(1);
  delete (f.backend.world.expenses[groupId] as { recent?: unknown }).recent;
  const c = f.make();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.currentCopy()?.groups?.[groupId]).toBeDefined());
  expect(f.currentCopy()?.recents?.[groupId]).toBeUndefined();
  const view = groupWidget(
    f.currentCopy()?.groups?.[groupId],
    { kind: 'group', widgetId: 7, accountId: alex.id, groupId, showRecentExpenses: true },
    { width: 360, height: 344 },
    { status: 'authenticated', accountId: alex.id, loading: false },
    Date.now(),
  );
  expect(view.recent?.prompt).toBe('Open the Group to update');
  expect(view.recent?.rows).toEqual([]);
});

describe('Overview Groups copy', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    vi.stubEnv('TZ', 'Asia/Kolkata');
  });
  it('keeps every Group’s Home balances with Home’s own time without needing a Group widget or Group read', async () => {
    const f = fixture(),
      c = f.make();
    const second = 'b00000000000000000000002';
    f.addOverviewGroup(second, 'Lisbon & Tokyo');
    f.home({
      buckets: [
        { currency: 'INR', youOwe: 0, youAreOwed: 920 },
        { currency: 'JPY', youOwe: 3000, youAreOwed: 0 },
      ],
      groups: [
        { groupId, balances: [{ currency: 'INR', balance: 920 }] },
        { groupId: second, balances: [{ currency: 'JPY', balance: -3000 }] },
      ],
    });
    await c.signIn('alex');
    await vi.waitFor(() =>
      expect(f.record().copy?.home).toHaveProperty('byGroup', {
        [groupId]: [{ currency: 'INR', balanceMinor: 92000 }],
        [second]: [{ currency: 'JPY', balanceMinor: -3000 }],
      }),
    );
    expect(f.record().copy?.home?.verifiedAt).toBe(verified);
    expect(f.record().copy?.groups ?? {}).toEqual({});
    expect(
      f.requests.filter(
        (r) => r.path === `/api/groups/${groupId}` || r.path === `/api/groups/${groupId}/balances`,
      ),
    ).toEqual([]);
    const view = overview(f);
    expect(view.groups[0]).toMatchObject({
      name: 'Maple House',
      amounts: ['₹920.00'],
      target: { kind: 'group', groupId },
    });
    await c.openWidget(view.groups[0].target);
    expect(c.getSnapshot()).toMatchObject({ screen: 'group', detail: { id: groupId } });
  });
});

describe('Overview Group balance lifetime', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    vi.stubEnv('TZ', 'Asia/Kolkata');
  });
  it.each(['sign-out', 'account-change', 'denied', '401'] as const)(
    'guards Home’s per-Group copy after %s',
    async (reason) => {
      const f = fixture(),
        c = f.make();
      const second = 'b00000000000000000000002';
      if (reason === 'denied') {
        f.addOverviewGroup(second, 'Cedar House');
        f.home({
          buckets: [{ currency: 'INR', youOwe: 0, youAreOwed: 990 }],
          groups: [
            { groupId, balances: [{ currency: 'INR', balance: 920 }] },
            { groupId: second, balances: [{ currency: 'INR', balance: 70 }] },
          ],
        });
      }
      await c.signIn('alex');
      await vi.waitFor(() =>
        expect(f.record().copy?.home?.byGroup?.[groupId]).toEqual([
          { currency: 'INR', balanceMinor: 92000 },
        ]),
      );
      if (reason === 'denied')
        await vi.waitFor(() =>
          expect(f.record().copy?.home?.byGroup?.[second]).toEqual([
            { currency: 'INR', balanceMinor: 7000 },
          ]),
        );
      const before = f.record().copy;
      f.events.length = 0;
      if (reason === 'sign-out') await c.signOut();
      if (reason === 'account-change') {
        f.home({
          buckets: [{ currency: 'INR', youOwe: 120, youAreOwed: 0 }],
          groups: [{ groupId, balances: [{ currency: 'INR', balance: -120 }] }],
        });
        await c.signIn('sam');
      }
      if (reason === 'denied') {
        f.refuse(403);
        f.listGroups([second]);
        f.home({
          buckets: [{ currency: 'INR', youOwe: 0, youAreOwed: 70 }],
          groups: [{ groupId: second, balances: [{ currency: 'INR', balance: 70 }] }],
        });
        await c.openGroup(groupId, false);
        await c.back();
        await c.refreshHome();
      }
      if (reason === '401') {
        f.expire();
        await c.refreshHome();
      }
      if (reason === '401') {
        await vi.waitFor(() => expect(f.record().session.status).toBe('expired'));
        expect(overview(f).groups).toEqual([]);
        expect(f.record().copy).toEqual(before);
        expect(f.events).not.toContain('clear');
      } else if (reason === 'denied') {
        await vi.waitFor(() => expect(f.record().copy?.home?.byGroup?.[groupId]).toBeUndefined());
        await vi.waitFor(() =>
          expect(f.record().copy?.savedGroups?.rows.map((g) => g.id)).toEqual([second]),
        );
        expect(f.record().copy?.home?.byGroup).toEqual({
          [second]: [{ currency: 'INR', balanceMinor: 7000 }],
        });
        expect(overview(f).groups.map((g) => g.name)).toEqual(['Cedar House']);
      } else {
        expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
        if (reason === 'sign-out') expect(f.record().copy).toBeNull();
        else {
          await vi.waitFor(() => expect(f.record().copy?.accountId).toBe(sam.id));
          expect(f.record().copy?.home?.byGroup?.[groupId]).toEqual([
            { currency: 'INR', balanceMinor: -12000 },
          ]);
        }
      }
    },
  );
  it('restores each Group’s original Home time on a cold offline restart', async () => {
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await vi.waitFor(() => expect(f.record().copy?.home?.byGroup?.[groupId]).toHaveLength(1));
    const n = f.copies.length;
    f.offline();
    const cold = f.make();
    await cold.restore();
    await vi.waitFor(() => expect(f.copies.length).toBeGreaterThan(n));
    expect(f.record().copy?.home).toMatchObject({
      verifiedAt: verified,
      byGroup: { [groupId]: [{ currency: 'INR', balanceMinor: 92000 }] },
    });
    expect(cold.getSnapshot().home.restored).toBe(true);
  });
});

describe('combined Widget copy account and Group rules', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    vi.stubEnv('TZ', 'Asia/Kolkata');
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
  });
  it.each(['sign-out', 'account-change', '403', '404', '401'] as const)(
    'keeps people, Tags, Recent, Trip dates, Month, payments, Finish later and Home figures together on %s',
    async (reason) => {
      const f = fixture([], true);
      f.trip();
      f.expenses();
      const recent = parseExpensePageResponse({
        status: 200,
        data: f.backend.world.expenses[groupId],
      }).recent;
      f.month();
      const month = parseExpensePageResponse({
        status: 200,
        data: f.backend.world.expenses[groupId],
      });
      f.backend.world.expenses[groupId] = { ...month, recent };
      f.recentPlacements(1);
      f.groupBalances(paymentBalances);
      f.home({
        buckets: [{ currency: 'INR', youOwe: 100, youAreOwed: 0, net: -100 }],
        groups: [{ groupId, name: 'Maple House', balances: [{ currency: 'INR', balance: -100 }] }],
      });
      const c = f.make();
      await c.signIn('alex');
      await c.openGroup(groupId);
      await c.openExpense(groupId);
      await c.updateExpenseDraft({ description: 'Private phone entry', amount: '100', tagId });
      await c.closeExpense(true);
      await c.back();
      await vi.waitFor(() =>
        expect(f.record().copy).toMatchObject({
          accountId: alex.id,
          groupPeople: {
            [groupId]: {
              verifiedAt: verified,
              people: [
                { id: alex.id, firstName: 'Alex', initials: 'AR' },
                { id: sam.id, firstName: 'Sam', initials: 'SC' },
                { id: 'a00000000000000000000003', firstName: 'Priya', initials: 'PS' },
              ],
            },
          },
          tags: { [groupId]: { rows: [{ id: tagId, name: 'Groceries' }] } },
          recents: {
            [groupId]: { rows: [expect.objectContaining({ description: 'Private beach lunch' })] },
          },
          groups: {
            [groupId]: {
              tripDates: { start: '2026-11-08', end: '2026-11-10' },
              currencies: [
                {
                  currency: 'INR',
                  balanceMinor: -10000,
                  payments: [{ from: alex.id, to: sam.id, amountMinor: 10000 }],
                },
              ],
            },
          },
          months: { [groupId]: { month: '2026-11', count: 12, shareMinor: 785000 } },
          finishLater: { groupId, groupName: 'Maple House' },
          home: { byGroup: { [groupId]: [{ currency: 'INR', balanceMinor: -10000 }] } },
          savedGroups: { rows: [expect.objectContaining({ id: groupId })] },
        }),
      );
      const before = structuredClone(f.record().copy);
      expect(JSON.stringify(before)).not.toContain('Private phone entry');
      f.events.length = 0;
      f.sessionCopies.length = 0;
      if (reason === 'sign-out') await c.signOut();
      else if (reason === 'account-change') {
        f.home({
          buckets: [],
          groups: [{ groupId, name: 'Maple House', balances: [] }],
        });
        await c.signIn('sam');
      } else if (reason === '401') {
        f.expire();
        await c.openGroup(groupId, false);
      } else {
        f.refuse(Number(reason));
        await c.openGroup(groupId, false);
      }
      if (reason === '401') {
        await vi.waitFor(() => expect(f.record().session.status).toBe('expired'));
        expect(f.events).not.toContain('clear');
        expect(f.sessionCopies.find((event) => event.status === 'expired')?.copy).toEqual(before);
        expect(f.record().copy).toEqual(before);
        expect(
          personWidget(
            f.record().copy,
            {
              kind: 'person',
              widgetId: 88,
              accountId: alex.id,
              person: { id: sam.id, firstName: 'Sam', initials: 'SC' },
            },
            { width: 360, height: 224 },
            f.record().session,
            verified,
          ),
        ).toMatchObject({ state: 'expired', name: null, payments: [] });
        expect(overview(f)).toMatchObject({
          state: 'expired',
          payments: [],
          groups: [],
          finishLater: null,
        });
        expect(
          groupWidget(
            f.record().copy?.groups?.[groupId],
            { kind: 'group', widgetId: 7, accountId: alex.id, groupId, showRecentExpenses: true },
            { width: 360, height: 584 },
            f.record().session,
            verified,
            1,
            f.record().copy?.months?.[groupId],
            f.record().copy?.recents?.[groupId],
          ),
        ).toMatchObject({
          state: 'expired',
          name: null,
          tripDay: null,
          month: null,
          recent: null,
          payments: [],
        });
      } else if (reason === '403' || reason === '404') {
        await vi.waitFor(() => expect(f.record().copy?.lostGroupIds).toContain(groupId));
        expect(f.record().copy?.groups?.[groupId]).toBeUndefined();
        expect(f.record().copy?.months?.[groupId]).toBeUndefined();
        expect(f.record().copy?.tags?.[groupId]).toBeUndefined();
        expect(f.record().copy?.groupPeople?.[groupId]).toBeUndefined();
        expect(f.record().copy?.recents?.[groupId]).toBeUndefined();
        expect(f.record().copy?.finishLater).toBeUndefined();
        expect(f.record().copy?.home?.byGroup?.[groupId]).toBeUndefined();
        expect(f.record().copy?.savedGroups?.rows).not.toEqual(
          expect.arrayContaining([expect.objectContaining({ id: groupId })]),
        );
        expect(overview(f)).toMatchObject({ payments: [], groups: [], finishLater: null });
      } else {
        expect(f.sessionCopies.find((event) => event.status === 'signed-out')?.copy).toBeNull();
        expect(f.events.indexOf('clear')).toBeGreaterThanOrEqual(0);
        expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
        expect(f.events.lastIndexOf('redraw')).toBeGreaterThan(f.events.indexOf('signed-out'));
        if (reason === 'sign-out') expect(f.record().copy).toBeNull();
        else {
          await vi.waitFor(() => expect(f.record().copy?.accountId).toBe(sam.id));
          await vi.waitFor(() =>
            expect(f.record().copy?.groupPeople?.[groupId]?.people).toEqual([
              { id: sam.id, firstName: 'Sam', initials: 'SC' },
              { id: alex.id, firstName: 'Alex', initials: 'AR' },
              { id: 'a00000000000000000000003', firstName: 'Priya', initials: 'PS' },
            ]),
          );
          expect(
            personWidget(
              f.record().copy,
              {
                kind: 'person',
                widgetId: 88,
                accountId: alex.id,
                person: { id: sam.id, firstName: 'Sam', initials: 'SC' },
              },
              { width: 360, height: 224 },
              f.record().session,
              verified,
            ),
          ).toMatchObject({ state: 'other-account', name: null, payments: [] });
          expect(f.record().copy?.groups).toEqual({});
          expect(f.record().copy?.months).toEqual({});
          expect(f.record().copy?.recents?.[groupId]).toBeUndefined();
          expect(f.record().copy?.home?.byGroup).toEqual({ [groupId]: [] });
          expect(f.record().copy?.finishLater).toBeUndefined();
          expect(f.events.indexOf('write:' + sam.id)).toBeGreaterThan(f.events.indexOf('clear'));
        }
      }
    },
  );
});

it('saves every shared Group’s people before Balances is opened, with no surnames or email', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  await c.signIn('alex');
  await vi.waitFor(() =>
    expect(f.record().copy).toMatchObject({
      groupPeople: {
        [groupId]: {
          name: 'Maple House',
          archived: false,
          verifiedAt: verified,
          people: [
            { id: alex.id, firstName: 'Alex', initials: 'AR' },
            { id: sam.id, firstName: 'Sam', initials: 'SC' },
            { id: 'a00000000000000000000003', firstName: 'Priya', initials: 'PS' },
          ],
        },
      },
    }),
  );
  const saved = (f.record().copy as WidgetCopy & { groupPeople: unknown }).groupPeople;
  expect(JSON.stringify(saved)).not.toMatch(/Rivera|Chen|Shah|email|@/);
  expect(f.requests.some((r) => r.path === `/api/groups/${groupId}/balances`)).toBe(false);
});

it.each(['sign-out', 'account-change', 'denied', '401'] as const)(
  'guards saved people after %s',
  async (reason) => {
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await vi.waitFor(() => expect(f.record().copy?.groupPeople?.[groupId]?.people).toHaveLength(3));
    const before = f.record().copy!.groupPeople;
    f.events.length = 0;
    if (reason === 'sign-out') await c.signOut();
    if (reason === 'account-change') await c.signIn('sam');
    if (reason === 'denied') {
      f.refuse(403);
      await c.openGroup(groupId, false);
    }
    if (reason === '401') {
      f.expire();
      await c.refreshHome();
    }
    if (reason === '401') {
      await vi.waitFor(() => expect(f.record().session.status).toBe('expired'));
      expect(f.record().copy?.groupPeople).toEqual(before);
      expect(f.events).not.toContain('clear');
    } else if (reason === 'denied') {
      await vi.waitFor(() => expect(f.record().copy?.groupPeople?.[groupId]).toBeUndefined());
      expect(f.record().copy?.lostGroupIds).toContain(groupId);
    } else {
      expect(f.events.indexOf('signed-out')).toBeGreaterThan(f.events.indexOf('clear'));
      if (reason === 'sign-out') expect(f.record().copy).toBeNull();
      else {
        expect(f.record().copy?.accountId).toBe(sam.id);
        expect(f.events.indexOf('write:' + sam.id)).toBeGreaterThan(f.events.indexOf('clear'));
      }
    }
  },
);
it('restores the people’s original verification time without needing a saved Balances read', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    first = f.make();
  await first.signIn('alex');
  await vi.waitFor(() => expect(f.record().copy?.groupPeople?.[groupId]).toBeDefined());
  first.dispose();
  f.offline();
  vi.spyOn(Date, 'now').mockReturnValue(verified + 3600000);
  const count = f.copies.length;
  await f.make().restore();
  await vi.waitFor(() => expect(f.copies.length).toBeGreaterThan(count));
  expect(f.record().copy?.groupPeople?.[groupId]?.verifiedAt).toBe(verified);
  expect(f.record().copy?.groupPeople?.[groupId]?.people.map((p) => p.firstName)).toEqual([
    'Alex',
    'Sam',
    'Priya',
  ]);
});

it('a Person line opens the matching Group payment, through the shared target, without recording it', async () => {
  const f = fixture(),
    c = f.make();
  f.groupBalances(paymentBalances);
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
  const line = personWidget(
    f.record().copy,
    {
      kind: 'person',
      widgetId: 88,
      accountId: alex.id,
      person: { id: sam.id, firstName: 'Sam', initials: 'SC' },
    },
    { width: 360, height: 224 },
    f.record().session,
    verified,
  ).payments[0];
  expect(line.amount).toBe('₹100.00');
  await c.back();
  await c.openWidget(line.target);
  expect(c.getSnapshot().screen).toBe('settlement');
  expect(c.getSnapshot().settlement.draft).toMatchObject({
    paidBy: alex.id,
    paidTo: sam.id,
    currency: 'INR',
    amount: '100',
  });
  expect(f.requests.filter((r) => r.method === 'POST' && r.path.includes('/settlements'))).toEqual(
    [],
  );
});

it.each([403, 404])(
  'confirms a removed member with %s before purging every omitted Group part',
  async (status) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(verified);
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await vi.waitFor(() => expect(f.record().copy?.groupPeople?.[groupId]).toBeDefined());
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
    await c.back();
    f.listGroups([]);
    f.refuse(status);
    const start = f.backend.requests.length;
    clock.mockReturnValue(verified + 1000);
    await c.refresh('pull');
    await vi.waitFor(() => expect(f.record().copy?.savedGroups?.rows).toEqual([]));
    expect(f.record().copy?.groupPeople?.[groupId]).toBeUndefined();
    expect(f.record().copy?.peopleRefusedAt?.[groupId]).toBe(verified + 1000);
    expect(f.record().copy?.lostGroupIds).toContain(groupId);
    expect(widgetSetupGroups(f.record().copy)).toEqual([]);
    expect(
      groupWidget(
        readWidgetGroup(f.record().copy, alex.id, groupId),
        { kind: 'group', widgetId: 7, accountId: alex.id, groupId },
        { width: 360, height: 224 },
        f.record().session,
        verified,
      ).state,
    ).toBe('lost-access');
    expect(
      f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
    ).toHaveLength(1);
    expect(widgetPeople(f.record().copy, alex.id)).toEqual([]);
    expect(f.record().copy?.groups?.[groupId]).toBeUndefined();
    expect(f.record().copy?.tags?.[groupId]).toBeUndefined();
    expect(f.record().copy?.months?.[groupId]).toBeUndefined();
    // A new live Home is authoritative even while Group membership remains fenced.
    expect(f.record().copy?.home?.currencies).toEqual([
      { currency: 'INR', owedMinor: 240000, oweMinor: 148000 },
      { currency: 'EUR', owedMinor: 4000, oweMinor: 0 },
    ]);
  },
);

it('retires a departed person’s lines from a fresh Group read even when the older Groups list and Balances still name them, and Choose another opens setup', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  f.groupBalances(paymentBalances);
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
  f.removePerson(sam.id);
  await c.openGroup(groupId, false);
  await c.back();
  await vi.waitFor(() =>
    expect(f.record().copy?.groupPeople?.[groupId].people.some((p) => p.id === sam.id)).toBe(false),
  );
  const result = personWidget(
    f.record().copy,
    {
      kind: 'person',
      widgetId: 88,
      accountId: alex.id,
      person: { id: sam.id, firstName: 'Sam', initials: 'SC' },
    },
    { width: 360, height: 224 },
    f.record().session,
    verified,
  );
  expect(result.state).toBe('no-shared-group');
  expect(result.payments).toEqual([]);
  await c.openWidget(result.target);
  expect(f.setups).toEqual([88]);
  expect(f.requests.filter((r) => r.method === 'POST' && r.path.includes('/settlements'))).toEqual(
    [],
  );
});

it.each(['open', 'refresh', 'members'] as const)(
  'explains the archived reason on the %s Group screen, rather than a membership loss',
  async (source) => {
    const f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    if (source === 'members') c.openMembers();
    f.archive();
    if (source === 'open') await c.openGroup(groupId, false);
    else await c.refresh('pull');
    expect(c.getSnapshot().detail.data).toBeNull();
    expect(c.getSnapshot().detail.message).toBe(
      'This Group was archived, so nothing more can be saved in it.',
    );
  },
);

it('confirms a list omission as archived and preserves the Group widget’s verified final balance', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  f.groupBalances(paymentBalances);
  f.month();
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
  const before = structuredClone(f.record().copy!.groups![groupId]);
  await c.back();
  f.archive();
  const start = f.requests.length;
  await c.refresh('pull');
  await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]?.archived).toBe(true));
  const copy = f.record().copy!;
  expect(copy.groups![groupId]).toMatchObject({
    currencies: before.currencies,
    verifiedAt: before.verifiedAt,
    balancesVerifiedAt: before.balancesVerifiedAt,
  });
  expect(copy.groupPeople?.[groupId]?.archived).toBe(true);
  expect(copy.tags?.[groupId]).toBeDefined();
  expect(copy.months?.[groupId]).toBeDefined();
  expect(copy.lostGroupIds).not.toContain(groupId);
  expect(
    groupWidget(
      copy.groups![groupId],
      { kind: 'group', accountId: alex.id, widgetId: 7, groupId },
      { width: 360, height: 224 },
      f.record().session,
      verified,
    ),
  ).toMatchObject({ state: 'archived', final: true, balance: expect.stringContaining('₹100.00') });
  expect(overview(f).payments).toEqual([]);
  expect(widgetPeople(copy, alex.id)).toEqual([]);
  expect(
    quickWidget(
      copy,
      { kind: 'quick', widgetId: 8, accountId: alex.id, groupId },
      { width: 360, height: 224 },
      f.record().session,
    ).state,
  ).toBe('archived');
  expect(f.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`)).toHaveLength(
    1,
  );
});

it.each(['success', '500'] as const)(
  'keeps saved lines and a real Finish later prompt after a partial list with %s confirmation',
  async (outcome) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    vi.stubEnv('EXPO_PUBLIC_PERSISTENT_DRAFTS_ENABLED', 'true');
    const f = fixture([], true),
      c = f.make();
    f.groupBalances(paymentBalances);
    await c.signIn('alex');
    await c.openGroup(groupId);
    await c.openExpense(groupId);
    await c.updateExpenseDraft({ description: 'Unfinished groceries', amount: '123', tagId });
    await c.closeExpense(true);
    await vi.waitFor(() => expect(f.record().copy?.finishLater?.groupId).toBe(groupId));
    const before = structuredClone(f.record().copy!);
    await c.back();
    f.listGroups([]);
    if (outcome === '500')
      f.backend.reply(
        'GET',
        `/api/groups/${groupId}`,
        () => Response.json({ error: 'Failed' }, { status: 500 }),
        { once: true },
      );
    const start = f.backend.requests.length;
    await c.refresh('pull');
    await vi.waitFor(() =>
      expect(overview(f).finishLater).toMatchObject({
        groupName: 'Maple House',
        target: { kind: 'expense', groupId },
      }),
    );
    expect(f.record().copy?.finishLater).toEqual(before.finishLater);
    expect(f.record().copy?.savedGroups?.rows.some((g) => g.id === groupId)).toBe(true);
    expect(f.record().copy?.groups).toEqual(before.groups);
    expect(f.record().copy?.groupPeople).toEqual(before.groupPeople);
    expect(f.record().copy?.tags).toEqual(before.tags);
    expect(overview(f).payments).toHaveLength(1);
    expect(
      overviewWidget(
        f.record().copy,
        { kind: 'balances', widgetId: 7 },
        { width: 360, height: 464 },
        f.record().session,
        verified,
      ).groups.some((g) => g.id === groupId),
    ).toBe(true);
    expect(widgetPeople(f.record().copy, alex.id).some((p) => p.id === sam.id)).toBe(true);
    expect(
      quickWidget(
        f.record().copy,
        { kind: 'quick', widgetId: 8, accountId: alex.id, groupId },
        { width: 360, height: 224 },
        f.record().session,
      ).state,
    ).toBe('normal');
    await vi.waitFor(() =>
      expect(
        f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
      ).toHaveLength(1),
    );
  },
);

it.each(['offline', '500', 'timeout', '401'] as const)(
  'keeps omitted widget parts after a %s confirmation and tries once on the next trusted list',
  async (fault) => {
    vi.spyOn(Date, 'now').mockReturnValue(verified);
    const timers = manualTimer(),
      f = fixture([], false, timers.timer),
      c = f.make();
    f.groupBalances(paymentBalances);
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
    const original = structuredClone(f.record().copy!.groups![groupId]);
    await c.back();
    f.listGroups([]);
    if (fault === 'offline')
      f.backend.fault('GET', `/api/groups/${groupId}`, 'offline', { once: true });
    if (fault === 'timeout')
      f.backend.fault('GET', `/api/groups/${groupId}`, 'headers', { once: true });
    if (fault === '500' || fault === '401')
      f.backend.reply(
        'GET',
        `/api/groups/${groupId}`,
        () => Response.json({ error: 'Not available' }, { status: Number(fault) }),
        { once: true },
      );
    const start = f.backend.requests.length;
    const refresh = c.refresh('pull');
    await vi.waitFor(() =>
      expect(
        f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
      ).toHaveLength(1),
    );
    if (fault === 'timeout') timers.elapse(20_000);
    await refresh;
    expect(f.record().copy?.groups?.[groupId]).toEqual(original);
    expect(f.record().copy?.lostGroupIds).not.toContain(groupId);
    expect(f.record().copy?.peopleRefusedAt?.[groupId]).toBeUndefined();
    if (fault === '401') {
      expect(f.record().session.status).toBe('expired');
      await c.signIn('alex');
    } else await c.refresh('pull');
    await vi.waitFor(() =>
      expect(
        f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
      ).toHaveLength(2),
    );
    expect(f.record().copy?.groups?.[groupId]).toEqual(original);
    expect(f.record().copy?.savedGroups?.rows.some((g) => g.id === groupId)).toBe(true);
  },
);

it.each(['sign-out', 'account-change'] as const)(
  'ignores an omitted Group’s in-flight refusal after %s',
  async (change) => {
    const f = fixture(),
      c = f.make();
    f.groupBalances(paymentBalances);
    await c.signIn('alex');
    await c.openGroup(groupId);
    await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
    await c.back();
    f.listGroups([]);
    f.backend.reply(
      'GET',
      `/api/groups/${groupId}`,
      () => Response.json({ error: 'Not a member' }, { status: 403 }),
      { once: true },
    );
    const held = f.backend.hold('GET', `/api/groups/${groupId}`);
    const refresh = c.refresh('pull');
    await vi.waitFor(() =>
      expect(
        f.backend.requests.filter((r) => r.path === `/api/groups/${groupId}`).length,
      ).toBeGreaterThan(1),
    );
    await held.arrived;
    if (change === 'sign-out') await c.signOut();
    else await c.signIn('sam');
    held.release();
    await refresh;
    if (change === 'sign-out')
      expect(f.record()).toEqual({ copy: null, session: { status: 'signed-out' } });
    else {
      expect(f.record().copy?.accountId).toBe(sam.id);
      expect(f.record().copy?.groups?.[groupId]).toBeUndefined();
      expect(f.record().copy?.lostGroupIds).not.toContain(groupId);
      expect(f.record().copy?.peopleRefusedAt?.[groupId]).toBeUndefined();
    }
  },
);

it('keeps a Group included by the next trusted list when the phone clock moved backwards', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(verified);
  const f = fixture(),
    c = f.make();
  f.groupBalances(paymentBalances);
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
  const original = structuredClone(f.record().copy!.groups![groupId]);
  await c.back();
  clock.mockReturnValue(verified + 1000);
  f.listGroups([]);
  const omittedAt = f.backend.requests.length;
  await c.refresh('pull');
  await vi.waitFor(() =>
    expect(
      f.backend.requests.slice(omittedAt).filter((r) => r.path === `/api/groups/${groupId}`),
    ).toHaveLength(1),
  );
  clock.mockReturnValue(verified - 1000);
  f.listGroups([groupId]);
  const start = f.backend.requests.length;
  await c.refresh('pull');
  expect(f.record().copy?.groups?.[groupId]).toEqual(original);
  expect(f.record().copy?.groupPeople?.[groupId]).toBeDefined();
  expect(f.record().copy?.savedGroups?.rows.some((g) => g.id === groupId)).toBe(true);
  expect(
    f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
  ).toEqual([]);
});

it('confirms omitted Groups sequentially, once each, sharing a confirmation while a list refresh is in flight', async () => {
  const second = 'b00000000000000000000002',
    f = fixture(),
    c = f.make();
  f.addOverviewGroup(second, 'Goa Friends Trip');
  await c.signIn('alex');
  await vi.waitFor(() => expect(f.record().copy?.groupPeople?.[second]).toBeDefined());
  f.listGroups([]);
  const held = f.backend.hold('GET', `/api/groups/${groupId}`),
    start = f.backend.requests.length;
  const a = c.refresh('pull');
  await vi.waitFor(() =>
    expect(
      f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
    ).toHaveLength(1),
  );
  await held.arrived;
  const b = c.refresh('foreground');
  expect(
    f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
  ).toHaveLength(1);
  expect(
    f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${second}`),
  ).toHaveLength(0);
  held.release();
  await Promise.all([a, b]);
  expect(
    f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
  ).toHaveLength(1);
  await vi.waitFor(() =>
    expect(
      f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${second}`),
    ).toHaveLength(1),
  );
});

it('ignores an old native restore arriving after account invalidation, before the new account copy is written', async () => {
  const f = fixture(),
    c = f.make();
  f.groupBalances(paymentBalances);
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
  c.dispose();
  const held = f.blockRead(),
    restarted = f.make();
  const restoring = restarted.restore();
  await held.arrived;
  const changed = restarted.signIn('sam');
  expect(restarted.getSnapshot().auth.status).toBe('signing-in');
  held.release();
  await Promise.all([restoring, changed]);
  await vi.waitFor(() => expect(f.record().copy?.accountId).toBe(sam.id));
  expect(f.record().copy?.groups?.[groupId]).toBeUndefined();
});

it('does not confirm a listed Group when its delayed first native restore completes during the list check', async () => {
  const f = fixture(),
    c = f.make();
  f.groupBalances(paymentBalances);
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.record().copy?.groups?.[groupId]).toBeDefined());
  c.dispose();
  const held = f.blockRead(),
    restarted = f.make(),
    start = f.requests.length;
  const restoring = restarted.restore();
  await held.arrived;
  await vi.waitFor(() =>
    expect(f.requests.slice(start).some((r) => r.path === '/api/groups')).toBe(true),
  );
  held.release();
  await restoring;
  expect(f.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`)).toHaveLength(
    0,
  );
  expect(f.record().copy?.groups?.[groupId]).toBeDefined();
});

it('confirms a warm Home-only Group even when trimming the next partial list clears Home first', async () => {
  const f = fixture(),
    c = f.make(),
    omitted = 'b00000000000000000000009';
  await c.signIn('alex');
  f.addOverviewGroup(omitted, 'Cabin Weekend');
  f.listGroups([groupId]);
  f.home({
    buckets: [{ currency: 'INR', youOwe: 30, youAreOwed: 0, net: -30 }],
    groups: [
      { groupId: omitted, name: 'Cabin Weekend', balances: [{ currency: 'INR', balance: -30 }] },
    ],
  });
  await c.refresh('pull');
  await vi.waitFor(() =>
    expect(f.record().copy?.home?.byGroup?.[omitted]).toEqual([
      { currency: 'INR', balanceMinor: -3000 },
    ]),
  );
  expect(f.record().copy?.groupPeople?.[omitted]).toBeUndefined();
  const home = f.backend.hold('GET', '/api/user/balances'),
    start = f.backend.requests.length;
  const refreshing = c.refresh('pull');
  try {
    await vi.waitFor(() =>
      expect(
        f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${omitted}`),
      ).toHaveLength(1),
    );
  } finally {
    home.release();
    await refreshing;
  }
});

it('never writes a pre-refusal widget snapshot after a native read finishes late', async () => {
  const f = fixture([], true),
    c = f.make();
  f.month();
  f.groupBalances(paymentBalances);
  await c.signIn('alex');
  await c.openGroup(groupId);
  await vi.waitFor(() => expect(f.record().copy?.months?.[groupId]).toBeDefined());
  const held = f.blockRead(),
    refreshing = c.refreshHome();
  try {
    await held.arrived;
    f.refuse(403);
    await c.openGroup(groupId, false);
    expect(c.getSnapshot().detail.status).toBe('denied');
    const start = f.copies.length;
    held.release();
    await refreshing;
    await vi.waitFor(() => expect(f.record().copy?.lostGroupIds).toContain(groupId));
    expect(f.copies.slice(start).length).toBeGreaterThan(0);
    for (const copy of f.copies.slice(start)) {
      expect(copy.groups?.[groupId]).toBeUndefined();
      expect(copy.groupPeople?.[groupId]).toBeUndefined();
      expect(copy.tags?.[groupId]).toBeUndefined();
      expect(copy.months?.[groupId]).toBeUndefined();
      expect(copy.home).toBeNull();
      expect(copy.lostGroupIds).toContain(groupId);
      expect(copy.peopleRefusedAt?.[groupId]).toBeDefined();
    }
  } finally {
    held.release();
  }
});

it.each(['archived', 'pending'] as const)(
  'dates the catalogue by its latest trusted list while retaining an omitted %s Group',
  async (state) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(verified),
      f = fixture(),
      c = f.make();
    await c.signIn('alex');
    await c.openGroup(groupId);
    await c.back();
    await vi.waitFor(() => expect(f.record().copy?.savedGroups?.verifiedAt).toBe(verified));
    const oldList = await f.phone.stores.savedQueries.load(alex.id, '/api/groups');
    f.listGroups([]);
    if (state === 'archived') f.archive();
    else
      f.backend.reply('GET', `/api/groups/${groupId}`, () =>
        Response.json({ error: 'Failed' }, { status: 500 }),
      );
    clock.mockReturnValue(verified + 60_000);
    await c.refresh('pull');
    await vi.waitFor(() =>
      expect(f.record().copy?.savedGroups).toMatchObject({
        verifiedAt: verified + 60_000,
        rows: [{ id: groupId, archived: state === 'archived' }],
      }),
    );
    c.dispose();
    await f.phone.stores.savedQueries.save(alex.id, '/api/groups', oldList);
    f.offline();
    const restarted = f.make();
    await restarted.restore();
    expect(f.record().copy?.savedGroups?.verifiedAt).toBe(verified + 60_000);
    f.online();
    clock.mockReturnValue(verified + 120_000);
    await restarted.refresh('pull');
    await vi.waitFor(() =>
      expect(f.record().copy?.savedGroups?.verifiedAt).toBe(verified + 120_000),
    );
  },
);

it.each(['403', 'archived'] as const)(
  'publishes and saves lists without waiting for a held %s confirmation, and keeps checks sequential across lists',
  async (outcome) => {
    const second = 'b00000000000000000000002',
      f = fixture(),
      c = f.make();
    f.addOverviewGroup(second, 'Cabin Weekend');
    await c.signIn('alex');
    await c.openGroup(groupId);
    await c.back();
    await vi.waitFor(() => expect(f.record().copy?.groupPeople?.[second]).toBeDefined());
    f.listGroups([second]);
    f.backend.reply('GET', `/api/groups/${groupId}`, () =>
      outcome === '403'
        ? Response.json({ error: 'Not a member' }, { status: 403 })
        : Response.json({ status: 200, data: { ...f.backend.world.groups[0], isArchived: true } }),
    );
    const held = f.backend.hold('GET', `/api/groups/${groupId}`),
      start = f.backend.requests.length;
    let firstDone = false,
      secondDone = false;
    const first = c.refresh('pull').then(() => {
      firstDone = true;
    });
    let next: Promise<void> | undefined;
    try {
      await held.arrived;
      await vi.waitFor(() => expect(firstDone).toBe(true));
      expect(c.getSnapshot().groups.data.map((g) => g.id)).toEqual([second]);
      expect(await f.phone.stores.savedQueries.load(alex.id, '/api/groups')).toMatchObject({
        value: { data: [{ _id: second }] },
      });
      f.listGroups([]);
      next = c.refresh('pull').then(() => {
        secondDone = true;
      });
      await vi.waitFor(() => expect(secondDone).toBe(true));
      expect(c.getSnapshot().groups.data).toEqual([]);
      expect(
        f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${groupId}`),
      ).toHaveLength(1);
      expect(
        f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${second}`),
      ).toHaveLength(0);
      held.release();
      await vi.waitFor(() => {
        if (outcome === '403') expect(f.record().copy?.lostGroupIds).toContain(groupId);
        else expect(f.record().copy?.groups?.[groupId]?.archived).toBe(true);
        expect(
          f.backend.requests.slice(start).filter((r) => r.path === `/api/groups/${second}`),
        ).toHaveLength(1);
      });
    } finally {
      held.release();
      await Promise.all([first, next]);
    }
  },
);
