import { describe, expect, it } from 'vitest';
import {
  alexId,
  groupId,
  membersFixture,
  refusal,
  samId,
  type Role,
} from '../test-utils/members-fixture';

// An admin removes an Extra currency and changes the Main currency on Android (#1309, board
// RelACurrencies). The fake server below keeps the web's rules: only an admin removes, never a
// currency in use or the Main currency; the Main currency changes only while nothing is recorded,
// and never to one of the Extra currencies. Fictional people and Groups only.
const groupPath = `/api/groups/${groupId}`;
const currenciesPath = `${groupPath}/currencies`;
const removePath = (code: string) => `${currenciesPath}/${code}`;
const noUse = {
  expenses: { count: 0, items: [] },
  settlements: 0,
  toReview: { yours: 0, others: 0 },
};

async function onCurrencies(
  roles: Record<string, Role> = { [alexId]: 'admin', [samId]: 'member' },
  { locked = false, extras = ['EUR', 'JPY'] }: { locked?: boolean; extras?: string[] } = {},
) {
  const f = membersFixture(roles);
  const group = f.group as unknown as Record<string, unknown> & {
    defaultCurrency: string;
    alternateCurrencies: string[];
    members: { user: { _id: string }; role: string }[];
  };
  group.alternateCurrencies = [...extras];
  const server = { locked, inUse: new Set<string>() };
  const settings = () => ({
    mainCurrency: { code: group.defaultCurrency, locked: server.locked },
    extraCurrencies: group.alternateCurrencies.map((code) => ({
      code,
      use: server.inUse.has(code) ? { ...noUse, settlements: 1 } : noUse,
      added: null,
    })),
  });
  const isAdmin = () => group.members.some((m) => m.user._id === alexId && m.role === 'admin');
  let removalAnswer: ((code: string) => Response | undefined) | null = null;
  const removed: string[] = [];
  f.backend.reply('GET', currenciesPath, () => Response.json({ data: settings(), status: 200 }));
  f.backend.reply('DELETE', '*', ({ url }) => {
    const match = /\/currencies\/([A-Z]{3})$/.exec(url.pathname);
    if (!match || !url.pathname.startsWith(currenciesPath)) return undefined;
    const code = match[1]!;
    removed.push(code);
    const special = removalAnswer?.(code);
    if (special) return special;
    if (!isAdmin()) return refusal(403, 'FORBIDDEN', 'Forbidden');
    if (code === group.defaultCurrency)
      return refusal(
        409,
        'CURRENCY_IS_MAIN',
        `${code} is the main currency, so it can’t be removed.`,
      );
    if (!group.alternateCurrencies.includes(code))
      return refusal(
        404,
        'CURRENCY_NOT_LISTED',
        `${code} isn’t one of this Group’s extra currencies.`,
      );
    if (server.inUse.has(code))
      return refusal(
        409,
        'CURRENCY_IN_USE',
        `${code} can’t be removed while Maple House uses it.`,
        {
          use: { ...noUse, settlements: 1 },
        },
      );
    group.alternateCurrencies = group.alternateCurrencies.filter((listed) => listed !== code);
    return Response.json({ data: settings(), status: 200 });
  });
  // The Group settings write keeps the server's currency rules (#719).
  f.answerGroup((body) => {
    const next = body.defaultCurrency;
    if (typeof next !== 'string' || !isAdmin()) return undefined;
    if (server.locked)
      return refusal(
        409,
        'CURRENCY_LOCKED',
        'Currency cannot change after this Group has financial records.',
      );
    if (group.alternateCurrencies.includes(next))
      return Response.json(
        {
          error: `${next} is the main currency, so it can’t also be an extra currency.`,
          status: 422,
          code: 'INVALID_GROUP_CURRENCIES',
          field: 'alternateCurrencies',
        },
        { status: 422 },
      );
    return undefined;
  });
  await f.controller.signIn('alex');
  await f.controller.openGroup(groupId);
  await f.controller.openCurrencies(groupId);
  f.sent();
  return {
    ...f,
    group,
    server,
    removed,
    answerRemoval: (respond: (code: string) => Response | undefined) => {
      removalAnswer = respond;
    },
  };
}
type Fixture = Awaited<ReturnType<typeof onCurrencies>>;
const admin = (f: Fixture) => f.controller.getSnapshot().currencyAdmin;
const extras = (f: Fixture) =>
  f.controller.getSnapshot().groupCurrencies.data?.extraCurrencies.map(({ code }) => code);
const main = (f: Fixture) => f.controller.getSnapshot().groupCurrencies.data?.mainCurrency;
const writes = (f: Fixture) => f.sent().filter((call) => !call.startsWith('GET'));

describe('Removing an Extra currency (#1309)', () => {
  it('asks first, then removes one nothing uses and shows the server’s list', async () => {
    const f = await onCurrencies();
    f.controller.reviewRemoveCurrency('JPY');
    expect(admin(f)).toMatchObject({ groupId, kind: 'remove', status: 'confirm', code: 'JPY' });
    expect(f.sent()).toEqual([]);
    const held = f.backend.hold('DELETE', removePath('JPY'));
    const removing = f.controller.removeCurrency();
    await held.arrived;
    expect(admin(f).status).toBe('sending');
    // Nothing on screen guesses the outcome.
    expect(extras(f)).toEqual(['EUR', 'JPY']);
    held.release();
    await removing;
    expect(extras(f)).toEqual(['EUR']);
    expect(admin(f)).toMatchObject({ status: 'closed', done: 'JPY removed', groupId });
    const sent = f.sent();
    expect(sent.filter((call) => !call.startsWith('GET'))).toEqual([`DELETE ${removePath('JPY')}`]);
    // The Group is read again after the answer.
    expect(sent).toContain(`GET ${groupPath}`);
    f.controller.dismissCurrencyAdminDone();
    expect(admin(f).done).toBeNull();
  });

  it('refuses one in use in the server’s sentence; it stays listed, and nothing more is sent', async () => {
    const f = await onCurrencies();
    f.server.inUse.add('EUR');
    f.controller.reviewRemoveCurrency('EUR');
    await f.controller.removeCurrency();
    expect(admin(f)).toMatchObject({
      status: 'refused',
      code: 'EUR',
      message: 'EUR can’t be removed while Maple House uses it.',
    });
    expect(extras(f)).toEqual(['EUR', 'JPY']);
    await f.controller.removeCurrency();
    expect(writes(f)).toEqual([`DELETE ${removePath('EUR')}`]);
    f.controller.closeCurrencyAdmin();
    expect(admin(f)).toMatchObject({ status: 'closed', done: null });
  });

  it('counts one the server no longer lists as removed already, and shows its list', async () => {
    const f = await onCurrencies();
    f.controller.reviewRemoveCurrency('JPY');
    // Another admin removed it a moment ago.
    f.group.alternateCurrencies = ['EUR'];
    await f.controller.removeCurrency();
    expect(admin(f)).toMatchObject({
      status: 'closed',
      done: 'JPY is no longer one of this Group’s currencies',
    });
    expect(extras(f)).toEqual(['EUR']);
  });

  it('offers nothing to a member who isn’t an admin, or offline', async () => {
    const f = await onCurrencies({ [alexId]: 'member', [samId]: 'admin' });
    f.controller.reviewRemoveCurrency('JPY');
    f.controller.openMainCurrencyChange();
    await f.controller.removeCurrency();
    expect(admin(f).status).toBe('closed');

    const g = await onCurrencies();
    g.backend.online = false;
    await g.controller.refresh();
    expect(g.controller.getSnapshot().offline.active).toBe(true);
    g.controller.reviewRemoveCurrency('JPY');
    g.controller.openMainCurrencyChange();
    expect(admin(g).status).toBe('closed');
    expect(writes(f)).toEqual([]);
    expect(writes(g)).toEqual([]);
  });

  it('explains losing the admin role, keeps the Group, and sends nothing more', async () => {
    const f = await onCurrencies();
    f.controller.reviewRemoveCurrency('JPY');
    f.setRole(alexId, 'member');
    await f.controller.removeCurrency();
    const after = f.controller.getSnapshot();
    expect(after.currencyAdmin).toMatchObject({
      status: 'refused',
      message: 'You’re no longer an admin of Maple House.',
    });
    expect(extras(f)).toEqual(['EUR', 'JPY']);
    // The refusal was the admin role's, not the membership's.
    expect(after.groups.data.map(({ id }) => id)).toEqual([groupId]);
    expect(after.detail).toMatchObject({ status: 'ready', id: groupId });
    await f.controller.removeCurrency();
    expect(writes(f)).toEqual([`DELETE ${removePath('JPY')}`]);
  });

  it('says so when a read meanwhile shows the admin a member', async () => {
    const f = await onCurrencies();
    f.controller.reviewRemoveCurrency('JPY');
    f.setRole(alexId, 'member');
    await f.controller.refresh();
    expect(admin(f)).toMatchObject({
      status: 'refused',
      message: 'You’re no longer an admin of Maple House.',
    });
    await f.controller.removeCurrency();
    expect(writes(f)).toEqual([]);
  });

  it('reports a dropped request and sends nothing again', async () => {
    const f = await onCurrencies();
    f.controller.reviewRemoveCurrency('JPY');
    const dropped = f.backend.hold('DELETE', removePath('JPY'), { at: 'request' });
    const removing = f.controller.removeCurrency();
    await dropped.arrived;
    dropped.release('lost-reply');
    await removing;
    expect(admin(f)).toMatchObject({
      status: 'error',
      code: 'JPY',
      message: 'The connection dropped, so JPY wasn’t removed. Nothing was sent again.',
    });
    expect(extras(f)).toEqual(['EUR', 'JPY']);
    await f.controller.refresh('foreground');
    expect(writes(f)).toEqual([`DELETE ${removePath('JPY')}`]);
    // Remove again, only when asked.
    await f.controller.removeCurrency();
    expect(writes(f)).toEqual([`DELETE ${removePath('JPY')}`]);
    expect(admin(f)).toMatchObject({ status: 'closed', done: 'JPY removed' });
  });

  it('counts a removal whose reply was lost once the server’s list shows it gone', async () => {
    const f = await onCurrencies();
    f.answerRemoval((code) => {
      f.group.alternateCurrencies = f.group.alternateCurrencies.filter((c) => c !== code);
      throw new TypeError('Network request failed');
    });
    f.controller.reviewRemoveCurrency('JPY');
    await f.controller.removeCurrency();
    expect(admin(f)).toMatchObject({ status: 'closed', done: 'JPY removed' });
    expect(extras(f)).toEqual(['EUR']);
    expect(f.removed).toEqual(['JPY']);
  });

  it('keeps Remove to try again after a failure, in the server’s fallback words', async () => {
    const f = await onCurrencies();
    f.answerRemoval(() => Response.json({ error: 'Internal error' }, { status: 500 }));
    f.controller.reviewRemoveCurrency('JPY');
    await f.controller.removeCurrency();
    expect(admin(f)).toMatchObject({ status: 'error', code: 'JPY' });
    expect(admin(f).message).toMatch(/^Couldn’t remove JPY\. /);
  });

  it('sends one change at a time and holds the Currencies while it is sent', async () => {
    const f = await onCurrencies();
    f.controller.reviewRemoveCurrency('JPY');
    const held = f.backend.hold('DELETE', removePath('JPY'));
    const first = f.controller.removeCurrency();
    await held.arrived;
    await f.controller.removeCurrency();
    f.controller.closeCurrencyAdmin();
    f.controller.closeCurrencies();
    f.controller.openMainCurrencyChange();
    expect(f.controller.getSnapshot()).toMatchObject({
      currenciesOpenFor: groupId,
      currencyAdmin: { status: 'sending', kind: 'remove' },
    });
    held.release();
    await first;
    expect(f.removed).toEqual(['JPY']);
  });

  it('a sign-out while removing publishes nothing of it into the next session', async () => {
    const f = await onCurrencies();
    f.controller.reviewRemoveCurrency('JPY');
    const held = f.backend.hold('DELETE', removePath('JPY'));
    const removing = f.controller.removeCurrency();
    await held.arrived;
    await f.controller.signOut();
    held.release();
    await removing;
    await f.controller.signIn('sam');
    expect(f.controller.getSnapshot()).toMatchObject({
      auth: { user: { id: samId } },
      currenciesOpenFor: null,
      currencyAdmin: { status: 'closed', done: null, groupId: null },
    });
  });
});

describe('Changing the Main currency (#1309)', () => {
  it('offers the currencies not listed, confirms by name, then shows the server’s Main currency', async () => {
    const f = await onCurrencies();
    f.controller.openMainCurrencyChange();
    expect(admin(f)).toMatchObject({ kind: 'main', status: 'choosing', from: 'INR', code: null });
    // An Extra currency isn't offered: the server would refuse it.
    f.controller.chooseMainCurrency('EUR');
    f.controller.chooseMainCurrency('INR');
    expect(admin(f).status).toBe('choosing');
    f.controller.chooseMainCurrency('GBP');
    expect(admin(f)).toMatchObject({ status: 'confirm', from: 'INR', code: 'GBP' });
    f.controller.backToMainCurrencies();
    expect(admin(f)).toMatchObject({ status: 'choosing' });
    f.controller.chooseMainCurrency('USD');
    expect(f.sent()).toEqual([]);
    await f.controller.changeMainCurrency();
    expect(f.groupBodies).toEqual([{ defaultCurrency: 'USD' }]);
    expect(writes(f)).toEqual([`PATCH ${groupPath}`]);
    expect(main(f)).toEqual({ code: 'USD', locked: false });
    expect(extras(f)).toEqual(['EUR', 'JPY']);
    expect(f.controller.getSnapshot().detail.data?.defaultCurrency).toBe('USD');
    expect(admin(f)).toMatchObject({ status: 'closed', done: 'The Main currency is now USD' });
  });

  it('is not offered once money is recorded', async () => {
    const f = await onCurrencies(undefined, { locked: true });
    f.controller.openMainCurrencyChange();
    expect(admin(f).status).toBe('closed');
  });

  it('shows the server’s refusal once money was recorded meanwhile, and the lock it now reads', async () => {
    const f = await onCurrencies();
    f.controller.openMainCurrencyChange();
    f.controller.chooseMainCurrency('USD');
    f.server.locked = true;
    await f.controller.changeMainCurrency();
    expect(admin(f)).toMatchObject({
      status: 'refused',
      message: 'Currency cannot change after this Group has financial records.',
    });
    expect(main(f)).toEqual({ code: 'INR', locked: true });
    await f.controller.changeMainCurrency();
    expect(writes(f)).toEqual([`PATCH ${groupPath}`]);
  });

  it('says a read meanwhile found the Main currency locked, and sends nothing', async () => {
    const f = await onCurrencies();
    f.controller.openMainCurrencyChange();
    f.controller.chooseMainCurrency('USD');
    f.server.locked = true;
    await f.controller.openCurrencies(groupId);
    expect(admin(f)).toMatchObject({
      status: 'refused',
      message: 'Money is now recorded in INR, so the Main currency can’t change.',
    });
    await f.controller.changeMainCurrency();
    expect(writes(f)).toEqual([]);
  });

  it('keeps the Extra currency rule: the server’s refusal is said at the choice', async () => {
    const f = await onCurrencies();
    f.controller.openMainCurrencyChange();
    f.controller.chooseMainCurrency('USD');
    // Another member added USD as an Extra currency a moment ago.
    f.group.alternateCurrencies = ['EUR', 'JPY', 'USD'];
    await f.controller.changeMainCurrency();
    expect(admin(f)).toMatchObject({
      status: 'error',
      code: 'USD',
      message: 'USD is the main currency, so it can’t also be an extra currency.',
    });
    expect(main(f)?.code).toBe('INR');
    expect(extras(f)).toEqual(['EUR', 'JPY', 'USD']);
    f.controller.backToMainCurrencies();
    expect(admin(f)).toMatchObject({ status: 'choosing', message: null });
  });

  it('reports a dropped request and sends nothing again', async () => {
    const f = await onCurrencies();
    f.controller.openMainCurrencyChange();
    f.controller.chooseMainCurrency('USD');
    const dropped = f.backend.hold('PATCH', groupPath, { at: 'request' });
    const changing = f.controller.changeMainCurrency();
    await dropped.arrived;
    dropped.release('lost-reply');
    await changing;
    expect(admin(f)).toMatchObject({
      status: 'error',
      message:
        'The connection dropped, so the Main currency wasn’t changed to USD. Nothing was sent again.',
    });
    await f.controller.refresh('foreground');
    expect(writes(f)).toEqual([`PATCH ${groupPath}`]);
  });

  it('counts a change whose reply was lost once the server shows it', async () => {
    const f = await onCurrencies();
    f.answerGroup((body) => {
      f.updateGroup(body);
      throw new TypeError('Network request failed');
    });
    f.controller.openMainCurrencyChange();
    f.controller.chooseMainCurrency('USD');
    await f.controller.changeMainCurrency();
    expect(main(f)?.code).toBe('USD');
    expect(admin(f)).toMatchObject({ status: 'closed', done: 'The Main currency is now USD' });
    expect(f.groupBodies).toHaveLength(1);
  });

  it('explains losing the admin role at a change', async () => {
    const f = await onCurrencies();
    f.controller.openMainCurrencyChange();
    f.controller.chooseMainCurrency('USD');
    f.setRole(alexId, 'member');
    await f.controller.changeMainCurrency();
    expect(admin(f)).toMatchObject({
      status: 'refused',
      message: 'You’re no longer an admin of Maple House.',
    });
    expect(f.controller.getSnapshot().groups.data.map(({ id }) => id)).toEqual([groupId]);
    expect(main(f)?.code).toBe('INR');
  });

  it('closing the Currencies ends the sheet and its Snackbar', async () => {
    const f = await onCurrencies();
    f.controller.openMainCurrencyChange();
    f.controller.closeCurrencies();
    expect(admin(f)).toMatchObject({ status: 'closed', groupId: null });
    await f.controller.openCurrencies(groupId);
    f.controller.reviewRemoveCurrency('JPY');
    await f.controller.removeCurrency();
    expect(admin(f).done).toBe('JPY removed');
    f.controller.closeCurrencies();
    expect(admin(f)).toMatchObject({ done: null, groupId: null });
  });
});
