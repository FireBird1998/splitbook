import type { ReactElement } from 'react';
import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import type {
  LeaveGroupState,
  MemberRemovalState,
  MemberRoleState,
  MobileGroup,
  StepDownState,
} from '../data/types';
import { closedGroupEdit, type GroupEditFields, type GroupEditState } from '../data/group-edit';
import { findHosts, largeTextWindows, unreadText } from '../test-utils/layout';
import { setWindow } from '../test-utils/native';
import { ThemeContext } from './theme';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { GroupMembers, tripDatesText } = await import('./group-members');
const { GroupEditScreen, groupEditNeedsConnection } = await import('./group-edit');

// Edit Group details on Android (#1305, board RelAEditGroup). Fictional people and Groups only.
const you = 'a00000000000000000000001',
  samId = 'a00000000000000000000002';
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
  members: [member(you, 'Alex Rivera', 'admin'), member(samId, 'Sam Chen', 'member')],
  startDate: new Date('2026-12-12T00:00:00.000Z'),
  endDate: new Date('2026-12-16T00:00:00.000Z'),
  createdAt: new Date(),
  updatedAt: new Date(),
};
const fields: GroupEditFields = {
  name: 'Goa trip',
  description: 'Four days on the coast. Flights are separate.',
  category: 'trip',
  startDate: '2026-12-12',
  endDate: '2026-12-16',
};
const editing = (draft: Partial<GroupEditFields> = {}, more: Partial<GroupEditState> = {}) =>
  ({
    ...closedGroupEdit(),
    groupId: goa.id,
    status: 'editing',
    saved: fields,
    draft: { ...fields, ...draft },
    ...more,
  }) satisfies GroupEditState;

let renderer: ReactTestRenderer | undefined;
afterEach(() => {
  act(() => {
    renderer?.unmount();
  });
  renderer = undefined;
  setWindow({ width: 412, height: 915, fontScale: 1 });
});
function render(element: ReactElement) {
  act(() => {
    renderer = create(element);
  });
  return renderer!.root;
}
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
const labelled = (root: ReactTestInstance, label: string) =>
  root.findAll(
    (node) =>
      typeof node.type === 'string' &&
      node.props.accessibilityLabel === label &&
      (typeof node.props.onPress === 'function' || isHost(node, 'TextInput')),
  );
const button = (root: ReactTestInstance, label: string) => one(labelled(root, label));
const press = (root: ReactTestInstance, label: string) =>
  act(() => {
    button(root, label).props.onPress();
  });
const disabled = (node: ReactTestInstance) => node.props.accessibilityState?.disabled === true;
/** A sheet, a Modal, by the words it starts with. */
const modal = (root: ReactTestInstance, starts: string) =>
  one(root.findAll((node) => isHost(node, 'Modal') && text(node).startsWith(starts)));

function screen(
  state: GroupEditState = editing(),
  { offline = false, groupName = 'Goa trip' } = {},
) {
  const props = {
    groupName,
    state,
    offline,
    onChange: vi.fn(),
    onSave: vi.fn(),
    onClose: vi.fn(),
    onKeepEditing: vi.fn(),
    onDiscard: vi.fn(),
  };
  return { root: render(<GroupEditScreen {...props} />), props };
}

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
function members({
  currentUserId = you,
  offline = false,
  state = closedGroupEdit(),
  group = goa,
}: {
  currentUserId?: string;
  offline?: boolean;
  state?: GroupEditState;
  group?: MobileGroup;
} = {}) {
  const edit = {
    state,
    offline,
    onOpen: vi.fn(),
    onChange: vi.fn(),
    onSave: vi.fn(),
    onClose: vi.fn(),
    onKeepEditing: vi.fn(),
    onDiscard: vi.fn(),
    onDismissDone: vi.fn(),
  };
  const root = render(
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
      edit={edit}
    />,
  );
  return { root, edit };
}

describe('Group details on Members (#1305)', () => {
  it('gives admins Edit on the Details header, which opens the edit screen', () => {
    const { root, edit } = members();
    const headers = root.findAll(
      (node) => typeof node.type === 'string' && node.props.accessibilityRole === 'header',
    );
    expect(headers.map(text)).toContain('Details ');
    expect(disabled(button(root, 'Edit Group details'))).toBe(false);
    press(root, 'Edit Group details');
    expect(edit.onOpen).toHaveBeenCalledOnce();
  });

  it('offers other members no Edit; the rows stay read-only', () => {
    const { root } = members({ currentUserId: samId });
    expect(labelled(root, 'Edit Group details')).toEqual([]);
    expect(text(root)).toContain('Details');
  });

  it('shows Edit off offline, with the needs-a-connection note', () => {
    const { root, edit } = members({ offline: true });
    const edit0 = button(root, 'Edit Group details');
    expect(disabled(edit0)).toBe(true);
    expect(edit0.props.accessibilityHint).toBe(groupEditNeedsConnection);
    expect(text(root)).toContain(groupEditNeedsConnection);
    expect(edit.onOpen).not.toHaveBeenCalled();
  });

  it('shows a Trip’s dates between its currency and description', () => {
    const { root } = members();
    const rows = root
      .findAll(
        (node) =>
          typeof node.type === 'string' &&
          node.props.accessible === true &&
          /^(Theme|Currency|Dates|Description): /.test(node.props.accessibilityLabel ?? ''),
      )
      .map((node) => node.props.accessibilityLabel);
    expect(rows).toEqual([
      'Theme: Trip',
      'Currency: INR',
      'Dates: 12 – 16 Dec 2026',
      'Description: Four days on the coast. Flights are separate.',
    ]);
  });

  it('spells a Trip’s dates across Months and years, and either alone', () => {
    const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
    expect(tripDatesText(day('2026-12-28'), day('2027-01-03'))).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(tripDatesText(day('2026-11-28'), day('2026-12-03'))).toBe('28 Nov – 3 Dec 2026');
    expect(tripDatesText(day('2026-12-12'), day('2026-12-12'))).toBe('12 Dec 2026');
    expect(tripDatesText(day('2026-12-12'), null)).toBe('From 12 Dec 2026');
    expect(tripDatesText(null, null)).toBeNull();
  });

  it('confirms a save with a Snackbar', () => {
    const { root } = members({ state: closedGroupEdit('Group details saved', goa.id) });
    expect(text(root)).toContain('Group details saved');
  });
});

describe('Edit Group (#1305)', () => {
  it('is titled for the Group, with Name, Description, Theme and the Trip’s dates', () => {
    const { root, props } = screen();
    expect(text(root)).toContain('Edit Group');
    expect(text(root)).toContain('Goa trip');
    for (const label of ['Name', 'Description'])
      expect(one(labelled(root, label)).type).toBe('TextInput');
    expect(button(root, 'Theme, Trip')).toBeTruthy();
    expect(button(root, 'Trip starts, 12 Dec 2026')).toBeTruthy();
    expect(button(root, 'Trip ends, 16 Dec 2026')).toBeTruthy();
    expect(text(root)).toContain('Trip days follow these dates.');
    expect(text(root)).toContain('8/100');
    expect(text(root)).toContain('45/500');
    // Every field says its count to TalkBack.
    expect(button(root, 'Name').props.accessibilityHint).toBe('8 of 100 characters.');
    press(root, 'Back to Members and details');
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('keeps Save off until something changed, then on in the bottom bar', () => {
    const { root, props } = screen();
    expect(disabled(button(root, 'Save changes'))).toBe(true);
    act(() => {
      button(root, 'Name').props.onChangeText('Goa trip 2026');
    });
    expect(props.onChange).toHaveBeenCalledWith({ name: 'Goa trip 2026' });

    const changed = screen(editing({ name: 'Goa trip 2026' }));
    expect(disabled(button(changed.root, 'Save changes'))).toBe(false);
    press(changed.root, 'Save changes');
    expect(changed.props.onSave).toHaveBeenCalledOnce();
  });

  it('keeps Save off while saving, and locks the fields', () => {
    const { root } = screen(editing({ name: 'Goa trip 2026' }, { status: 'saving' }));
    // A busy button reads what it is doing, and can't be pressed.
    expect(button(root, 'Saving…').props.accessibilityState).toMatchObject({ busy: true });
    expect(button(root, 'Name').props.editable).toBe(false);
    expect(disabled(button(root, 'Theme, Trip'))).toBe(true);
  });

  it('says each problem at its field, and keeps Save off', () => {
    const { root } = screen(editing({ name: '', endDate: '2026-12-10' }));
    expect(text(root)).toContain('Enter a name.');
    expect(text(root)).toContain('The end date can’t be before the start date.');
    expect(text(root)).not.toContain('Trip days follow these dates.');
    expect(button(root, 'Name').props.accessibilityHint).toBe('Enter a name. 0 of 100 characters.');
    expect(disabled(button(root, 'Save changes'))).toBe(true);
  });

  it('shows a field the server refused at that field, and a failure above the fields', () => {
    const { root } = screen(
      editing(
        { endDate: '2026-12-20' },
        {
          status: 'error',
          message: 'Your changes weren’t saved. Check the fields marked.',
          serverErrors: { endDate: 'The end date can’t be before the start date.' },
        },
      ),
    );
    expect(text(root)).toContain('Your changes weren’t saved. Check the fields marked.');
    expect(text(root)).toContain('The end date can’t be before the start date.');
  });

  it('leaves out the dates for a Theme without them', () => {
    const { root } = screen(editing({ category: 'home' }));
    expect(button(root, 'Theme, Household')).toBeTruthy();
    expect(labelled(root, 'Trip starts, 12 Dec 2026')).toEqual([]);
    expect(text(root)).not.toContain('Trip days follow these dates.');
  });

  it('opens the Themes, the current one ticked, and choosing one changes the draft', () => {
    const { root, props } = screen();
    press(root, 'Theme, Trip');
    const sheet = modal(root, 'Theme');
    expect(sheet.props.visible).toBe(true);
    expect(text(sheet)).toContain('Dates, Trip days and a Trip summary');
    for (const label of [
      'Trip, Dates, Trip days and a Trip summary, chosen',
      'Household, Expenses shown by Month',
      'Couple, Two people sharing costs',
      'Work, Costs shared with colleagues',
    ])
      expect(labelled(sheet, label)).toHaveLength(1);
    act(() => {
      one(labelled(sheet, 'Household, Expenses shown by Month')).props.onPress();
    });
    expect(props.onChange).toHaveBeenCalledWith({ category: 'home' });
    expect(modal(root, 'Theme').props.visible).toBe(false);
  });

  it('chooses a date from the calendar', () => {
    const { root, props } = screen();
    press(root, 'Trip ends, 16 Dec 2026');
    const sheet = modal(root, 'Trip ends');
    expect(sheet.props.visible).toBe(true);
    // A day reads ", today" too when it is the phone's today.
    const day = (label: string) =>
      sheet.findAll(
        (node) =>
          typeof node.type === 'string' &&
          typeof node.props.onPress === 'function' &&
          String(node.props.accessibilityLabel).startsWith(label),
      );
    act(() => {
      one(day('Wednesday 23 December 2026')).props.onPress();
    });
    expect(props.onChange).toHaveBeenCalledWith({ endDate: '2026-12-23' });
  });

  it('asks before discarding: Keep editing is safe, Discard is red', () => {
    const { root, props } = screen(editing({ name: 'Goa trip 2026' }, { status: 'discard' }));
    const sheet = modal(root, 'Discard your changes?');
    expect(sheet.props.visible).toBe(true);
    expect(text(sheet)).toContain('Your changes to Goa trip haven’t been saved.');
    act(() => {
      one(labelled(sheet, 'Keep editing')).props.onPress();
    });
    expect(props.onKeepEditing).toHaveBeenCalledOnce();
    act(() => {
      one(labelled(sheet, 'Discard')).props.onPress();
    });
    expect(props.onDiscard).toHaveBeenCalledOnce();
  });

  it('hands Android Back to the controller, which asks first', () => {
    const { root, props } = screen(editing({ name: 'Goa trip 2026' }));
    const page = root.findAll((node) => isHost(node, 'Modal'))[0];
    act(() => page.props.onRequestClose());
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('offline keeps the edits and Save off, with the note', () => {
    const { root } = screen(editing({ name: 'Goa trip 2026' }), { offline: true });
    const save = button(root, 'Save changes');
    expect(disabled(save)).toBe(true);
    expect(save.props.accessibilityHint).toBe(groupEditNeedsConnection);
    expect(text(root)).toContain(groupEditNeedsConnection);
  });

  it('says losing the admin role, with nothing to save', () => {
    const words = 'You’re no longer an admin of Goa trip. Your changes weren’t saved.';
    const { root } = screen(
      editing({ name: 'Goa trip 2026' }, { status: 'refused', message: words }),
    );
    expect(text(root)).toContain(words);
    expect(disabled(button(root, 'Save changes'))).toBe(true);
    expect(button(root, 'Name').props.editable).toBe(false);
  });

  it('shows nothing once closed', () => {
    const { root } = screen(closedGroupEdit());
    expect(root.findAll((node) => isHost(node, 'Modal'))).toEqual([]);
  });
});

type Json = ReactTestRendererJSON | ReactTestRendererJSON[] | null;
/** The screen's own Modal, without the sheets that lie over it. */
const withoutSheets = (node: Json): Json =>
  node && !Array.isArray(node)
    ? {
        ...node,
        children:
          node.children
            ?.filter(
              (child) =>
                typeof child === 'string' ||
                child.type !== 'Modal' ||
                child.props.animationType === 'slide',
            )
            .map((child) =>
              typeof child === 'string' ? child : (withoutSheets(child) as never),
            ) ?? null,
      }
    : node;

describe.each(['light', 'dark'] as const)('Edit Group at large text in %s (#1305)', (mode) => {
  it.each(largeTextWindows)('reads in full, $width dp at $fontScale× text', (size) => {
    setWindow(size);
    act(() => {
      renderer = create(
        <ThemeContext.Provider value={getSemanticTokens(mode)}>
          <GroupEditScreen
            groupName="Goa trip"
            state={editing({ name: '', endDate: '2026-12-10' })}
            offline
            onChange={vi.fn()}
            onSave={vi.fn()}
            onClose={vi.fn()}
            onKeepEditing={vi.fn()}
            onDiscard={vi.fn()}
          />
        </ThemeContext.Provider>,
      );
    });
    const tree = withoutSheets(renderer!.toJSON() as ReactTestRendererJSON);
    expect(unreadText(tree as ReactTestRendererJSON, size.fontScale, size.width - 32)).toEqual([]);
    // The two dates stack at large text, each as wide as the screen.
    const dates = findHosts(
      tree as ReactTestRendererJSON,
      (props) =>
        typeof props.accessibilityLabel === 'string' &&
        /^Trip (starts|ends)/.test(props.accessibilityLabel),
    );
    expect(dates).toHaveLength(2);
  });
});
