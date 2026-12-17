import type { ReactElement } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import type {
  LeaveGroupState,
  MemberRemovalState,
  MemberRoleState,
  MobileGroup,
  StepDownState,
} from '../data/types';
import {
  archiveDiscardsDraft,
  archiveNeedsConnection,
  closedGroupArchive,
  type GroupArchiveState,
} from '../data/group-archive';
import { findHosts, largeTextWindows, unreadText } from '../test-utils/layout';
import { setWindow } from '../test-utils/native';
import { ThemeContext } from './theme';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { GroupMembers } = await import('./group-members');

// Archive Group on Android (#1311, board RelAArchiveAndTag phones 1 to 3). Fictional people only.
const you = 'a00000000000000000000001',
  meeraId = 'a00000000000000000000002',
  samId = 'a00000000000000000000003';
const member = (id: string, name: string, role: 'admin' | 'member') => ({
  user: { id, name, email: `${id}@x.test`, image: null },
  role,
  joinedAt: new Date(),
});
const goa: MobileGroup = {
  id: 'b00000000000000000000001',
  name: 'Goa trip',
  description: 'Four days on the coast. Flights are separate.',
  category: 'trip',
  defaultCurrency: 'INR',
  alternateCurrencies: [],
  latestExpenseCurrency: null,
  members: [
    member(you, 'Alex Rivera', 'admin'),
    member(meeraId, 'Meera Iyer', 'member'),
    member(samId, 'Sam Chen', 'admin'),
  ],
  startDate: new Date('2026-12-12T00:00:00.000Z'),
  endDate: new Date('2026-12-16T00:00:00.000Z'),
  createdAt: new Date(),
  updatedAt: new Date(),
};
const open = (more: Partial<GroupArchiveState> = {}): GroupArchiveState => ({
  ...closedGroupArchive(),
  groupId: goa.id,
  status: 'confirm',
  ...more,
});

let renderer: ReactTestRenderer | undefined;
afterEach(() => {
  act(() => {
    renderer?.unmount();
  });
  renderer = undefined;
  setWindow({ width: 412, height: 915, fontScale: 1 });
});
const isHost = (node: ReactTestInstance, name: string) => (node.type as unknown) === name;
const one = <T,>(nodes: T[]) => {
  expect(nodes).toHaveLength(1);
  return nodes[0];
};
const text = (node: ReactTestInstance) =>
  node
    .findAll((n) => isHost(n, 'Text'))
    .flatMap((n) => n.children.filter((c): c is string => typeof c === 'string'))
    .join('');
const inSheet = (node: ReactTestInstance | null): boolean =>
  !!node && (isHost(node, 'Modal') || inSheet(node.parent));
const pressable = (root: ReactTestInstance, label: string) =>
  root.findAll(
    (node) =>
      typeof node.type === 'string' &&
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  );
const disabled = (node: ReactTestInstance) => node.props.accessibilityState?.disabled === true;
/** The Archive confirm. */
const sheet = (root: ReactTestInstance) =>
  one(root.findAll((node) => isHost(node, 'Modal') && text(node).startsWith('Archive Goa trip?')));
/** Archive Group at the foot of the page, outside every sheet. */
const pageButton = (root: ReactTestInstance) =>
  pressable(root, 'Archive Group').filter((node) => !inSheet(node));

const closedLeave: LeaveGroupState = {
  groupId: null,
  status: 'closed',
  code: null,
  message: null,
  draft: false,
  check: null,
};
const idleRole: MemberRoleState = {
  groupId: null,
  userId: null,
  name: null,
  role: null,
  status: 'idle',
  message: null,
  done: null,
};
const closedRemoval: MemberRemovalState = {
  groupId: null,
  userId: null,
  name: null,
  status: 'closed',
  code: null,
  message: null,
  check: null,
};
const closedStepDown: StepDownState = { groupId: null, status: 'closed', message: null };

function page({
  currentUserId = you,
  offline = false,
  state = closedGroupArchive(),
  group = goa,
  mode = 'light' as 'light' | 'dark',
} = {}) {
  const archive = {
    state,
    offline,
    onOpen: vi.fn(),
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    onCheck: vi.fn(),
  };
  const element: ReactElement = (
    <ThemeContext.Provider value={getSemanticTokens(mode)}>
      <GroupMembers
        group={group}
        currentUserId={currentUserId}
        back={{ label: 'Back to Group', onPress: vi.fn() }}
        invite={{ onPress: vi.fn(), disabled: false, offline }}
        leave={{
          state: closedLeave,
          offline,
          onOpen: vi.fn(),
          onConfirm: vi.fn(),
          onCancel: vi.fn(),
          onCheck: vi.fn(),
        }}
        roles={{
          state: idleRole,
          offline,
          onChange: vi.fn(),
          onMemberGone: vi.fn(),
          onDismissDone: vi.fn(),
        }}
        removal={{
          state: closedRemoval,
          offline,
          onReview: vi.fn(),
          onConfirm: vi.fn(),
          onCancel: vi.fn(),
          onCheck: vi.fn(),
          onOpenWeb: vi.fn(),
        }}
        stepDown={{
          state: closedStepDown,
          offline,
          onReview: vi.fn(),
          onConfirm: vi.fn(),
          onCancel: vi.fn(),
        }}
        archive={archive}
      />
    </ThemeContext.Provider>
  );
  act(() => {
    renderer = create(element);
  });
  return { root: renderer!.root, archive };
}

describe('Archive Group on Members (#1311)', () => {
  it('gives admins a quiet red Archive Group under Leave Group, which asks first', () => {
    const { root, archive } = page();
    const button = one(pageButton(root));
    expect(disabled(button)).toBe(false);
    // Under Leave Group, last on the page.
    const order = text(root);
    expect(order.indexOf('Leave Group')).toBeLessThan(order.lastIndexOf('Archive Group'));
    act(() => button.props.onPress());
    expect(archive.onOpen).toHaveBeenCalledOnce();
    expect(sheet(root).props.visible).toBe(false);
  });

  it('offers other members no Archive Group', () => {
    const { root } = page({ currentUserId: meeraId });
    expect(pageButton(root)).toEqual([]);
    expect(sheet(root).props.visible).toBe(false);
  });

  it('shows Archive Group off offline, with the needs-a-connection note', () => {
    const { root, archive } = page({ offline: true });
    const button = one(pageButton(root));
    expect(disabled(button)).toBe(true);
    expect(button.props.accessibilityHint).toBe(archiveNeedsConnection);
    expect(text(root)).toContain(archiveNeedsConnection);
    expect(archive.onOpen).not.toHaveBeenCalled();
  });
});

describe('the Archive confirm (#1311)', () => {
  it('names the Group, says the three consequences, and puts Archive Group in the footer', () => {
    const { root, archive } = page({ state: open() });
    const confirm = sheet(root);
    expect(confirm.props.visible).toBe(true);
    expect(text(confirm)).toContain(
      'Goa trip will disappear for all 3 members. Its Expenses and payments are kept, but nobody can add or change anything.',
    );
    expect(text(confirm)).toContain('It can’t be brought back in the app.');
    // Cancel is at the top; it keeps the Group.
    const cancel = one(pressable(confirm, 'Cancel, keeping Goa trip'));
    act(() => cancel.props.onPress());
    expect(archive.onCancel).toHaveBeenCalledOnce();
    const go = one(pressable(confirm, 'Archive Group'));
    expect(disabled(go)).toBe(false);
    act(() => go.props.onPress());
    expect(archive.onConfirm).toHaveBeenCalledOnce();
  });

  it('counts the members as the Group was read', () => {
    const { root } = page({
      state: open(),
      group: { ...goa, members: goa.members.slice(0, 1) },
    });
    expect(text(sheet(root))).toContain('Goa trip will disappear for you, its only member.');
  });

  it('says a kept draft will be discarded', () => {
    const { root } = page({ state: open({ draft: true }) });
    expect(text(sheet(root))).toContain(archiveDiscardsDraft);
  });

  it('is busy while archiving: Archive Group off and the sheet not dismissible', () => {
    const { root } = page({ state: open({ status: 'archiving' }) });
    const confirm = sheet(root);
    expect(
      confirm.findAll((node) => node.props.accessibilityLabel === 'Archiving this Group').length,
    ).toBeGreaterThan(0);
    expect(disabled(one(pressable(confirm, 'Archive Group')))).toBe(true);
    const cancel = one(pressable(confirm, 'Cancel, keeping Goa trip'));
    expect(disabled(cancel)).toBe(true);
  });

  it('is off offline, with the note', () => {
    const { root } = page({ state: open(), offline: true });
    const go = one(pressable(sheet(root), 'Archive Group'));
    expect(disabled(go)).toBe(true);
    expect(go.props.accessibilityHint).toBe(archiveNeedsConnection);
  });

  it('shows a dropped request and offers Archive Group again', () => {
    const message = 'The connection dropped, so Goa trip wasn’t archived. Nothing was sent again.';
    const { root } = page({ state: open({ status: 'error', message }) });
    const confirm = sheet(root);
    expect(text(confirm)).toContain(message);
    expect(disabled(one(pressable(confirm, 'Archive Group')))).toBe(false);
  });

  it('after losing the admin role says so and offers only Close', () => {
    const message = 'You’re no longer an admin of Goa trip. It wasn’t archived.';
    const { root } = page({ state: open({ status: 'refused', message }) });
    const confirm = sheet(root);
    expect(text(confirm)).toContain(message);
    expect(text(confirm)).not.toContain('will disappear');
    expect(pressable(confirm, 'Archive Group')).toEqual([]);
    expect(pressable(confirm, 'Close, keeping Goa trip')).toHaveLength(1);
  });

  it('blocks on a save that may be recorded and offers where it shows', () => {
    const { root, archive } = page({
      state: open({ status: 'blocked', check: 'balances', message: 'A payment…' }),
    });
    const confirm = sheet(root);
    expect(pressable(confirm, 'Archive Group')).toEqual([]);
    act(() => one(pressable(confirm, 'Go to Balances')).props.onPress());
    expect(archive.onCheck).toHaveBeenCalledOnce();
  });
});

describe.each(['light', 'dark'] as const)('Archive Group at large text in %s (#1311)', (mode) => {
  it.each(largeTextWindows)('reads in full, $width dp at $fontScale× text', (size) => {
    setWindow(size);
    page({
      state: open({ draft: true, status: 'error', message: 'Goa trip wasn’t archived.' }),
      mode,
    });
    const [modal] = findHosts(
      renderer!.toJSON() as never,
      (props, type) => type === 'Modal' && props.visible === true,
    );
    expect(modal).toBeDefined();
    expect(unreadText(modal!, size.fontScale, size.width)).toEqual([]);
  });
});
