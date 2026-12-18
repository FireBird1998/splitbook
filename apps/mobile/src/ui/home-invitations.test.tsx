import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import {
  emptyInvitations,
  invitationWords,
  type HomeInvitationsState,
} from '../data/home-invitations';
import type { Invitation } from '../data/invite';
import { largeTextWindows, unreadText } from '../test-utils/layout';
import { setWindow } from '../test-utils/native';
import { ThemeContext } from './theme';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { HomeInvitations, InvitationSnackbar } = await import('./home-invitations');

// Invitations on Home (#1308, board RelAInvitations). Fictional people and Groups only.
const invitation = (
  id: string,
  name: string,
  category: string | null = 'trip',
  inviter: string | null = 'Sam Chen',
): Invitation => ({
  id,
  email: 'priya@example.test',
  status: 'pending',
  expiresAt: new Date('2026-12-25T12:00:00.000Z'),
  group: { id: `b0000000000000000000000${id.slice(-1)}`, name, category },
  invitedBy: inviter ? { name: inviter, email: null, image: null } : null,
});
const goa = invitation('d00000000000000000000001', 'Goa trip');
const cabin = invitation('d00000000000000000000002', 'Cabin weekend', 'other', 'Alex Rivera');
const listing = (more: Partial<HomeInvitationsState> = {}): HomeInvitationsState => ({
  ...emptyInvitations(),
  rows: [goa],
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
const text = (node: ReactTestInstance) =>
  node
    .findAll((n) => isHost(n, 'Text'))
    .map((n) =>
      n.children
        .filter((c): c is string => typeof c === 'string')
        .join('')
        .replace(/[\u00a0\u200a]/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('|');
const button = (root: ReactTestInstance, label: string) => {
  const found = root.findAll(
    (node) =>
      isHost(node, 'Pressable') &&
      node.props.accessibilityRole === 'button' &&
      node.props.accessibilityLabel === label,
  );
  expect(found).toHaveLength(1);
  return found[0];
};
const buttons = (root: ReactTestInstance) =>
  root
    .findAll((node) => isHost(node, 'Pressable') && node.props.accessibilityRole === 'button')
    .map((node) => node.props.accessibilityLabel as string);
const disabled = (node: ReactTestInstance) => node.props.accessibilityState?.disabled === true;

function card(state: HomeInvitationsState, { offline = false } = {}) {
  const props = { state, offline, onJoin: vi.fn(), onDecline: vi.fn() };
  act(() => {
    renderer = create(<HomeInvitations {...props} />);
  });
  return { root: renderer!.root, ...props };
}

describe('Invitations on Home', () => {
  it('shows nothing while there are none', () => {
    card(emptyInvitations());
    expect(renderer!.toJSON()).toBeNull();
  });

  it('shows each one above the Groups: the Group, who invited, Decline and Join', () => {
    const { root, onJoin, onDecline } = card(listing());
    expect(text(root)).toBe('Invitations · 1|Goa trip|Sam Chen invited you · Trip|Decline|Join');
    // TalkBack reads the Group and the inviter together, and each action names the Group.
    expect(
      root.findAll(
        (node) =>
          typeof node.type === 'string' &&
          node.props.accessibilityLabel === 'Goa trip, Sam Chen invited you · Trip',
      ),
    ).toHaveLength(1);
    expect(buttons(root)).toEqual(['Decline the invitation to Goa trip', 'Join Goa trip']);
    act(() => button(root, 'Join Goa trip').props.onPress());
    act(() => button(root, 'Decline the invitation to Goa trip').props.onPress());
    expect(onJoin).toHaveBeenCalledWith(goa.id);
    expect(onDecline).toHaveBeenCalledWith(goa.id);
    expect(
      root.findAll((node) => isHost(node, 'Text') && node.props.accessibilityRole === 'header'),
    ).toHaveLength(1);
  });

  it('lists several, and says only what the server sent', () => {
    const unnamed = invitation('d00000000000000000000003', 'Book club', null, null);
    const { root } = card(listing({ rows: [goa, cabin, unnamed] }));
    expect(text(root)).toBe(
      'Invitations · 3|Goa trip|Sam Chen invited you · Trip|Decline|Join' +
        '|Cabin weekend|Alex Rivera invited you · General|Decline|Join' +
        '|Book club|You’re invited|Decline|Join',
    );
  });

  it('joining shows progress on the row, and both its buttons go; the others wait', () => {
    const { root } = card(listing({ rows: [goa, cabin], status: 'joining', answering: goa.id }));
    expect(text(root)).toContain('Goa trip|Sam Chen invited you · Trip|Joining Goa trip…|Cabin');
    expect(
      root.findAll(
        (node) =>
          typeof node.type === 'string' &&
          node.props.accessibilityRole === 'progressbar' &&
          node.props.accessibilityLabel === 'Joining Goa trip…',
      ),
    ).toHaveLength(1);
    expect(buttons(root)).toEqual([
      'Decline the invitation to Cabin weekend',
      'Join Cabin weekend',
    ]);
    expect(disabled(button(root, 'Join Cabin weekend'))).toBe(true);
  });

  it('declining says so on the row', () => {
    const { root } = card(listing({ status: 'declining', answering: goa.id }));
    expect(text(root)).toContain(invitationWords.declining('Goa trip'));
    expect(buttons(root)).toEqual([]);
  });

  it('offline, the buttons are disabled with the note', () => {
    const { root, onJoin } = card(listing(), { offline: true });
    expect(text(root)).toContain(invitationWords.needsConnection);
    expect(disabled(button(root, 'Join Goa trip'))).toBe(true);
    expect(disabled(button(root, 'Decline the invitation to Goa trip'))).toBe(true);
    expect(onJoin).not.toHaveBeenCalled();
  });

  it('a failure stays on its row, with the buttons to try again', () => {
    const message = invitationWords.joinNotSent('Goa trip');
    const { root } = card(listing({ notice: { invitationId: goa.id, message } }));
    const alert = root.findAll(
      (node) => isHost(node, 'Text') && node.props.accessibilityRole === 'alert',
    );
    expect(alert.map(text)).toEqual([message]);
    expect(disabled(button(root, 'Join Goa trip'))).toBe(false);
  });

  it('expired or already answered: the row is gone and the server’s sentence shows once', () => {
    const { root } = card(
      listing({ rows: [], notice: { invitationId: null, message: 'Invitation has expired' } }),
    );
    expect(text(root)).toBe('Invitation has expired');
    expect(buttons(root)).toEqual([]);
  });
});

describe('Its Snackbar', () => {
  const snackbar = (done: NonNullable<HomeInvitationsState['done']>) => {
    const props = { done, onOpen: vi.fn(), onDismiss: vi.fn() };
    act(() => {
      renderer = create(<InvitationSnackbar {...props} />);
    });
    return { root: renderer!.root, ...props };
  };

  it('after a join, offers Open', () => {
    const { root, onOpen } = snackbar({
      kind: 'joined',
      message: 'You joined Goa trip',
      groupId: 'b00000000000000000000001',
    });
    expect(text(root)).toBe('You joined Goa trip|Open');
    act(() => button(root, 'Open').props.onPress());
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('after a decline, says so with no Undo', () => {
    const { root } = snackbar({ kind: 'declined', message: 'Invitation declined', groupId: null });
    expect(text(root)).toBe('Invitation declined');
    expect(buttons(root)).toEqual([]);
  });
});

describe.each(['light', 'dark'] as const)('Invitations on Home at large text in %s', (mode) => {
  const long = invitation(
    'd00000000000000000000004',
    'Goa trip with the cousins from Bengaluru',
    'trip',
    'Venkataraghavan Subramanian',
  );
  const states: [string, HomeInvitationsState, boolean][] = [
    ['several', listing({ rows: [long, cabin] }), false],
    ['offline', listing({ rows: [long] }), true],
    ['joining', listing({ rows: [long], status: 'joining', answering: long.id }), false],
    [
      'a failure on its row',
      listing({
        rows: [long],
        notice: {
          invitationId: long.id,
          message: invitationWords.joinUnknown('Splitbook', long.group!.name),
        },
      }),
      false,
    ],
    [
      'the server’s sentence',
      listing({
        rows: [cabin],
        notice: { invitationId: null, message: 'Invitation is no longer pending' },
      }),
      false,
    ],
  ];
  it.each(
    largeTextWindows.flatMap((size) =>
      states.map(([name, state, offline]) => ({ size, name, state, offline })),
    ),
  )('reads $name in full, $size.width dp at $size.fontScale× text', ({ size, state, offline }) => {
    setWindow(size);
    act(() => {
      renderer = create(
        <ThemeContext.Provider value={getSemanticTokens(mode)}>
          <HomeInvitations state={state} offline={offline} onJoin={vi.fn()} onDecline={vi.fn()} />
        </ThemeContext.Provider>,
      );
    });
    const tree = renderer!.toJSON() as ReactTestRendererJSON | ReactTestRendererJSON[];
    for (const node of Array.isArray(tree) ? tree : [tree])
      expect(unreadText(node, size.fontScale, size.width - 32)).toEqual([]);
  });
});
