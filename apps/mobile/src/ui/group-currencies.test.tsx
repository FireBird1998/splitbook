import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from 'react-test-renderer';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { hermesZoneMoved } from '@splitbook/shared/test-support/hermes-zone';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import type { GroupCurrencySettings } from '@splitbook/shared/group-currency-settings';
import type { GroupCurrenciesState } from '../data/types';
import { largeTextWindows, unreadText } from '../test-utils/layout';
import { keyboardDismissals, setWindow } from '../test-utils/native';
import { closedCurrencyAdmin, type CurrencyAdminState } from '../data/currency-admin';
import { GroupCurrencies, type CurrencyAdminActions } from './group-currencies';
import { refreshedLabel } from './refresh-feedback';
import { ThemeContext } from './theme';

// #722, boards "Group currencies (removing points to the web)" and "Add a currency": a Group's
// currencies, from its options, rendered. Fictional Group and people.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const groupId = 'b00000000000000000000001';
const you = 'a00000000000000000000001',
  sam = 'a00000000000000000000002';
const at = new Date('2026-10-12T10:42:00').getTime();
/** Lisbon & Tokyo: euros used by 11 Expenses and a Settlement, yen by 24 Expenses. */
const lisbon: GroupCurrencySettings = {
  mainCurrency: { code: 'INR', locked: true },
  extraCurrencies: [
    {
      code: 'EUR',
      use: {
        expenses: { count: 11, items: [] },
        settlements: 1,
        toReview: { yours: 0, others: 0 },
      },
      added: { by: { _id: sam, name: 'Sam' }, at: new Date(2026, 9, 1, 12).toISOString() },
    },
    {
      code: 'JPY',
      use: {
        expenses: { count: 24, items: [] },
        settlements: 0,
        toReview: { yours: 0, others: 0 },
      },
      added: { by: { _id: sam, name: 'Sam' }, at: new Date(2026, 9, 5, 12).toISOString() },
    },
  ],
};
const ready = (overrides: Partial<GroupCurrenciesState> = {}): GroupCurrenciesState => ({
  groupId,
  status: 'ready',
  data: lisbon,
  message: null,
  refreshedAt: at,
  restored: false,
  ...overrides,
});

let screen: ReactTestRenderer | null = null;
afterEach(() => {
  act(() => screen?.unmount());
  screen = null;
});
const isHost = (node: ReactTestInstance, name: string) => (node.type as unknown) === name;
const text = (root: ReactTestInstance) =>
  root
    .findAll((node) => isHost(node, 'Text'))
    .flatMap((node) => node.children.filter((child) => typeof child === 'string'))
    .join('');
const pressable = (root: ReactTestInstance, label: string) =>
  root.find((node) => isHost(node, 'Pressable') && node.props.accessibilityLabel === label);
function view(
  props: Partial<Parameters<typeof GroupCurrencies>[0]> = {},
  mode: 'light' | 'dark' = 'light',
) {
  const calls = { onAdd: vi.fn(), onRetry: vi.fn(), onClose: vi.fn() };
  act(() => {
    screen = create(
      <ThemeContext.Provider value={getSemanticTokens(mode)}>
        <GroupCurrencies
          groupName="Lisbon & Tokyo"
          viewerId={you}
          state={ready()}
          offline={false}
          adding={{ groupId, status: 'idle', message: null }}
          now={new Date('2026-10-12T12:00:00')}
          {...calls}
          {...props}
        />
      </ThemeContext.Provider>,
    );
  });
  return { root: screen!.root, ...calls };
}

describe('a Group’s currencies (#722)', () => {
  it('lists the main currency and its lock, then each extra currency with what uses it', () => {
    const { root } = view();
    const shown = text(root);
    expect(shown).toContain(
      'Expenses and payments in Lisbon & Tokyo can use any of these. Nothing is converted.',
    );
    expect(shown).toContain('Main currency');
    expect(shown).toContain('INRIndian RupeeLocked: money is already recorded in INR');
    expect(shown).toContain('Extra currencies');
    expect(shown).toContain('2 of 4');
    expect(shown).toContain(
      'EUREuro11\u00a0Expenses\u00a0· 1\u00a0Settlement\u00a0· added by Sam, 1 Oct',
    );
    expect(shown).toContain(
      'JPYJapanese Yen24\u00a0Expenses\u00a0· whole amounts only\u00a0· added by Sam, 5 Oct',
    );
    expect(shown).toContain(
      'Anyone in the Group can add one. An admin can remove one that nothing uses.',
    );
    // #1309: the "on the web for now" banner and its Open on the web are gone.
    expect(shown).not.toContain('on the web');
    expect(root.findAll((node) => node.props.accessibilityLabel === 'Open on the web')).toEqual([]);
    expect(shown).toContain(`Updated ${refreshedLabel(at)}`);
  });

  it('offers a member who isn’t an admin no Remove and no Change (#1309)', () => {
    const { root } = view({
      state: ready({ data: { ...lisbon, mainCurrency: { code: 'INR', locked: false } } }),
    });
    expect(text(root)).toContain('An admin can change it until the first Expense or payment');
    expect(
      root.findAll(
        (node) =>
          isHost(node, 'Pressable') &&
          /^(Remove|Change)/.test(String(node.props.accessibilityLabel)),
      ),
    ).toEqual([]);
  });

  it('adds one from a search, as the Expense form does', () => {
    const { root, onAdd } = view();
    act(() => pressable(root, 'Add a currency').props.onPress());
    const sheet = root
      .findAll((node) => isHost(node, 'Modal') && node.props.visible === true)
      .find((modal) => text(modal).includes('Add a currency'))!;
    expect(text(sheet)).toContain('Lisbon & Tokyo\u00a0· 2 of 4 extra currencies');
    act(() => pressable(sheet, 'CHF, Swiss Franc').props.onPress());
    act(() => pressable(sheet, 'Add CHF').props.onPress());
    expect(onAdd).toHaveBeenCalledWith('CHF');
  });

  it('offline, shows this phone’s copy with its time, and adding needs a connection', () => {
    const { root } = view({ state: ready({ restored: true }), offline: true });
    expect(text(root)).toContain(`Saved ${refreshedLabel(at)}`);
    const add = pressable(root, 'Add a currency');
    expect(add.props.accessibilityState).toMatchObject({ disabled: true });
    expect(add.props.accessibilityHint).toBe('Adding a currency needs a connection.');
  });

  it('says when this phone keeps no copy of them, and retries', () => {
    const { root, onRetry } = view({
      state: ready({
        status: 'error',
        data: null,
        refreshedAt: null,
        message: 'These currencies aren’t saved on this phone. Connect to load them.',
      }),
      offline: true,
    });
    expect(text(root)).toContain(
      'These currencies aren’t saved on this phone. Connect to load them.',
    );
    act(() => pressable(root, 'Try again').props.onPress());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each(largeTextWindows)('reads in full, $width dp at $fontScale× text', (size) => {
    setWindow(size);
    view();
    const tree = screen!.toJSON() as ReactTestRendererJSON;
    expect(unreadText(tree, size.fontScale, size.width - 32)).toEqual([]);
  });
});

const unlocked: GroupCurrencySettings = {
  ...lisbon,
  mainCurrency: { code: 'INR', locked: false },
};
function adminActions(state: Partial<CurrencyAdminState> = {}): CurrencyAdminActions {
  return {
    state: { ...closedCurrencyAdmin(), ...state },
    onReviewRemove: vi.fn(),
    onRemove: vi.fn(),
    onOpenMainChange: vi.fn(),
    onChooseMain: vi.fn(),
    onBackToMain: vi.fn(),
    onChangeMain: vi.fn(),
    onClose: vi.fn(),
    onDismissDone: vi.fn(),
  };
}
const openSheet = (root: ReactTestInstance, title: string) =>
  root
    .findAll((node) => isHost(node, 'Modal') && node.props.visible === true)
    .find((modal) => text(modal).includes(title))!;
const removing = (status: CurrencyAdminState['status'], message: string | null = null) =>
  adminActions({ groupId, kind: 'remove', status, code: 'JPY', message });
const changing = (status: CurrencyAdminState['status'], message: string | null = null) =>
  adminActions({
    groupId,
    kind: 'main',
    status,
    from: 'INR',
    code: status === 'choosing' ? null : 'USD',
    message,
  });

describe('an admin’s currencies (#1309, board RelACurrencies)', () => {
  it('shows Remove on each Extra currency, the lock as today, and no banner', () => {
    const admin = adminActions();
    const { root } = view({ admin });
    const shown = text(root);
    expect(shown).toContain('INRIndian RupeeLocked: money is already recorded in INR');
    expect(shown).toContain(
      'Anyone in the Group can add one. As an admin you can remove one that nothing uses.',
    );
    expect(shown).not.toContain('on the web');
    expect(pressable(root, 'Remove Euro').props.accessibilityState).toMatchObject({
      disabled: false,
    });
    act(() => pressable(root, 'Remove Japanese Yen').props.onPress());
    expect(admin.onReviewRemove).toHaveBeenCalledWith('JPY');
    // Locked: no Change.
    expect(
      root.findAll(
        (node) =>
          isHost(node, 'Pressable') && /^Change/.test(String(node.props.accessibilityLabel)),
      ),
    ).toEqual([]);
  });

  it('offers Change on a Main currency nothing has locked', () => {
    const admin = adminActions();
    const { root } = view({ admin, state: ready({ data: unlocked }) });
    expect(text(root)).toContain('INRIndian RupeeCan change until the first Expense or payment');
    act(() => pressable(root, 'Change the Main currency, Indian Rupee').props.onPress());
    expect(admin.onOpenMainChange).toHaveBeenCalledTimes(1);
  });

  it('offline, Remove and Change are off with the needs-a-connection note', () => {
    const { root } = view({
      admin: adminActions(),
      state: ready({ data: unlocked, restored: true }),
      offline: true,
    });
    for (const label of ['Remove Euro', 'Change the Main currency, Indian Rupee']) {
      const control = pressable(root, label);
      expect(control.props.accessibilityState).toMatchObject({ disabled: true });
      expect(control.props.accessibilityHint).toBe('Changing currencies needs a connection.');
    }
    expect(text(root)).toContain('Changing currencies needs a connection.');
  });

  it('while a change is sent, nothing else can start', () => {
    const { root } = view({ admin: removing('sending'), state: ready({ data: unlocked }) });
    for (const label of ['Remove Euro', 'Change the Main currency, Indian Rupee', 'Add a currency'])
      expect(pressable(root, label).props.accessibilityState).toMatchObject({ disabled: true });
    const sheet = openSheet(root, 'Remove JPY?');
    expect(pressable(sheet, 'Removing JPY…').props.accessibilityState).toMatchObject({
      disabled: true,
      busy: true,
    });
  });

  it('asks before removing, naming the currency and the Group', () => {
    const admin = removing('confirm');
    const { root } = view({ admin });
    const sheet = openSheet(root, 'Remove JPY?');
    expect(text(sheet)).toContain(
      'Lisbon & Tokyo will no longer offer Japanese Yen for new Expenses and payments. You can add it again later.',
    );
    act(() => pressable(sheet, 'Remove JPY').props.onPress());
    expect(admin.onRemove).toHaveBeenCalledTimes(1);
    act(() => pressable(sheet, 'Cancel').props.onPress());
    expect(admin.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a refusal in the server’s sentence with only OK', () => {
    const admin = adminActions({
      groupId,
      kind: 'remove',
      status: 'refused',
      code: 'EUR',
      message: 'EUR can’t be removed while Lisbon & Tokyo uses it.',
    });
    const { root } = view({ admin });
    const sheet = openSheet(root, 'Remove EUR?');
    expect(text(sheet)).toContain('EUR can’t be removed while Lisbon & Tokyo uses it.');
    expect(sheet.findAll((node) => node.props.accessibilityLabel === 'Remove EUR')).toEqual([]);
    act(() => pressable(sheet, 'OK').props.onPress());
    expect(admin.onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Remove after a failure, saying it', () => {
    const { root } = view({
      admin: removing(
        'error',
        'The connection dropped, so JPY wasn’t removed. Nothing was sent again.',
      ),
    });
    const sheet = openSheet(root, 'Remove JPY?');
    expect(text(sheet)).toContain('The connection dropped, so JPY wasn’t removed.');
    expect(pressable(sheet, 'Remove JPY').props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });

  it('the currency sheet offers neither the Main nor an Extra currency', () => {
    const admin = changing('choosing');
    const { root } = view({ admin, state: ready({ data: unlocked }) });
    const sheet = openSheet(root, 'Change the Main currency');
    expect(text(sheet)).toContain('Lisbon & Tokyo\u00a0· now INR');
    const offered = sheet
      .findAll((node) => isHost(node, 'Pressable') && node.props.accessibilityRole === 'radio')
      .map((node) => String(node.props.accessibilityLabel).slice(0, 3));
    expect(offered).toContain('USD');
    expect(offered).not.toContain('INR');
    expect(offered).not.toContain('EUR');
    expect(offered).not.toContain('JPY');
    expect(pressable(sheet, 'Use').props.accessibilityState).toMatchObject({ disabled: true });
    act(() => pressable(sheet, 'USD, US Dollar').props.onPress());
    act(() => pressable(sheet, 'Use USD').props.onPress());
    expect(admin.onChooseMain).toHaveBeenCalledWith('USD');
  });

  it('blurs the search before its confirm takes the list’s place, so Back still works (#1322)', () => {
    // The confirm is drawn in the same sheet (one native Modal) as the list: a search box that
    // leaves it holding the focus left Android's Back unheard there on a device.
    const admin = changing('choosing');
    const blurredFirst = vi.fn();
    vi.mocked(admin.onChooseMain).mockImplementation(() => blurredFirst(keyboardDismissals()));
    const { root } = view({ admin, state: ready({ data: unlocked }) });
    const sheet = openSheet(root, 'Change the Main currency');
    act(() => sheet.find((node) => isHost(node, 'TextInput')).props.onChangeText('GBP'));
    act(() => pressable(sheet, 'GBP, British Pound').props.onPress());
    expect(keyboardDismissals()).toBe(0);
    act(() => pressable(sheet, 'Use GBP').props.onPress());
    expect(admin.onChooseMain).toHaveBeenCalledWith('GBP');
    expect(blurredFirst).toHaveBeenCalledWith(1);
  });

  it('confirms the change by naming the old and the new currency', () => {
    const admin = changing('confirm');
    const { root } = view({ admin, state: ready({ data: unlocked }) });
    const sheet = openSheet(root, 'Change to USD?');
    expect(text(sheet)).toContain('INRIndian RupeeMain currency now');
    expect(text(sheet)).toContain('USDUS DollarMain currency after the change');
    expect(text(sheet)).toContain(
      'Lisbon & Tokyo’s Main currency changes from Indian Rupee (INR) to US Dollar (USD).',
    );
    act(() => pressable(sheet, 'Change to USD').props.onPress());
    expect(admin.onChangeMain).toHaveBeenCalledTimes(1);
    act(() => pressable(sheet, 'Back').props.onPress());
    expect(admin.onBackToMain).toHaveBeenCalledTimes(1);
  });

  it('says the server’s refusal at the choice', () => {
    const { root } = view({
      admin: changing('error', 'USD is the main currency, so it can’t also be an extra currency.'),
      state: ready({ data: unlocked }),
    });
    expect(text(openSheet(root, 'Change to USD?'))).toContain(
      'USD is the main currency, so it can’t also be an extra currency.',
    );
  });

  it('a locked refusal only closes', () => {
    const admin = changing(
      'refused',
      'Currency cannot change after this Group has financial records.',
    );
    const { root } = view({ admin, state: ready({ data: unlocked }) });
    const sheet = openSheet(root, 'Change the Main currency');
    expect(text(sheet)).toContain('Currency cannot change after this Group has financial records.');
    act(() => pressable(sheet, 'OK').props.onPress());
    expect(admin.onClose).toHaveBeenCalledTimes(1);
  });

  it('says a change was made in a Snackbar', () => {
    const { root } = view({
      admin: adminActions({ groupId, done: 'JPY removed' }),
    });
    expect(text(root)).toContain('JPY removed');
  });
});

const sheetsAt: [string, CurrencyAdminActions][] = [
  ['the screen', adminActions()],
  ['Remove’s confirm', removing('confirm')],
  [
    'Remove refused',
    adminActions({
      groupId,
      kind: 'remove',
      status: 'refused',
      code: 'EUR',
      message: 'EUR can’t be removed while Lisbon & Tokyo uses it.',
    }),
  ],
  ['the currency sheet', changing('choosing')],
  [
    'the change’s confirm',
    changing('error', 'USD is the main currency, so it can’t also be an extra currency.'),
  ],
];
describe.each(['light', 'dark'] as const)(
  'an admin’s currencies at large text in %s (#1309)',
  (mode) => {
    describe.each(sheetsAt)('%s', (_name, admin) => {
      it.each(largeTextWindows)('reads in full, $width dp at $fontScale× text', (size) => {
        setWindow(size);
        view({ admin, state: ready({ data: unlocked }), offline: true }, mode);
        const tree = screen!.toJSON() as ReactTestRendererJSON;
        expect(unreadText(tree, size.fontScale, size.width - 32)).toEqual([]);
      });
    });
  },
);

// #1302: the app started in India and the phone moved to Pago Pago while it ran. Hermes keeps
// India for its dates (#1283); the day a currency was added is the phone's. 20:00 UTC on 31 Dec
// 2026 is 9:00 AM on 31 Dec there (01:30 on 1 Jan 2027 in India), and at 08:00 UTC on 1 Jan 2027
// it is still 31 Dec 2026 there, so the day takes no year.
describe('when a currency was added, after the phone’s zone moves while the app runs (#1302)', () => {
  it('names the phone’s day, with the year only outside the phone’s year', () => {
    onTestFinished(hermesZoneMoved('Asia/Kolkata', 'Pacific/Pago_Pago'));
    const added = {
      ...lisbon,
      extraCurrencies: [
        {
          ...lisbon.extraCurrencies[0]!,
          added: { by: { _id: sam, name: 'Sam' }, at: '2026-12-31T20:00:00.000Z' },
        },
      ],
    };
    const { root } = view({
      state: ready({ data: added }),
      now: new Date('2027-01-01T08:00:00.000Z'),
    });
    expect(text(root)).toContain('added by Sam, 31 Dec');
    expect(text(root)).not.toContain('31 Dec 2026');
  });
});
