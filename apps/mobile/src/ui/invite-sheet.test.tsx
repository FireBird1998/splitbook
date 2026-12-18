import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import { closedInvite, inviteWords, type InviteState } from '../data/invite';
import { largeTextWindows, unreadText } from '../test-utils/layout';
import { setWindow } from '../test-utils/native';
import { ThemeContext } from './theme';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { InviteSheet, inviteNoEmailNote, newLinkExplanation, shareLinkMeta } =
  await import('./invite-sheet');

// The Invite sheet on Android (#1307, board RelAInvite). Fictional people and Groups only.
const groupId = 'b00000000000000000000001';
const link = {
  code: 'deadbeef',
  url: 'http://localhost:4138/join/deadbeef',
  // Local noon, so the day reads the same in every time zone.
  expiresAt: new Date(2026, 11, 22, 12),
};
const now = Date.parse('2026-12-18T12:00:00.000Z');
const opened = (more: Partial<InviteState> = {}): InviteState => ({
  ...closedInvite(),
  groupId,
  screen: 'members',
  status: 'open',
  link,
  linkKnown: true,
  ...more,
});

let renderer: ReactTestRenderer | undefined;
afterEach(() => {
  act(() => {
    renderer?.unmount();
  });
  renderer = undefined;
  setWindow({ width: 412, height: 915, fontScale: 1 });
  vi.useRealTimers();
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
    .join('')
    .replace(/\u00a0/g, ' ');
/** A sheet, a Modal, by its title. */
const modal = (root: ReactTestInstance, title: string) =>
  one(root.findAll((node) => isHost(node, 'Modal') && text(node).startsWith(title)));
const control = (root: ReactTestInstance, label: string) =>
  one(
    root.findAll(
      (node) =>
        typeof node.type === 'string' &&
        // An option's label goes on with its line; a sheet's scrim says more than Close.
        (node.props.accessibilityLabel === label ||
          (isHost(node, 'Pressable') &&
            node.props.accessibilityRole === 'button' &&
            String(node.props.accessibilityLabel ?? '').startsWith(`${label}, `) &&
            !['Close', 'Cancel'].includes(label))) &&
        (isHost(node, 'Pressable') || isHost(node, 'TextInput')),
    ),
  );
/** A progress line, read by its label. */
const progress = (root: ReactTestInstance, label: string) =>
  root.findAll((node) => typeof node.type === 'string' && node.props.accessibilityLabel === label)
    .length > 0;
const disabled = (node: ReactTestInstance) => node.props.accessibilityState?.disabled === true;

function sheet(state: InviteState, { offline = false, snackbarBottom = 24 } = {}) {
  const invite = {
    state,
    groupName: 'Goa trip',
    offline,
    onShare: vi.fn(),
    onEmail: vi.fn(),
    onChangeEmail: vi.fn(),
    onSend: vi.fn(),
    onNewLink: vi.fn(),
    onConfirmNewLink: vi.fn(),
    onClose: vi.fn(),
    onShareNewLink: vi.fn(),
    onDismissDone: vi.fn(),
  };
  act(() => {
    renderer = create(<InviteSheet invite={invite} snackbarBottom={snackbarBottom} />);
  });
  return { root: renderer!.root, invite };
}

describe('The Invite sheet', () => {
  it('offers Share invite link first, then Invite by email and Make a new link', () => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    const { root, invite } = sheet(opened());
    const options = modal(root, 'Invite to Goa trip');
    expect(options.props.visible).toBe(true);
    expect(text(options).replace(/Close\s/, 'Close')).toBe(
      'Invite to Goa tripClose' +
        'Share invite linkAnyone with the link can join · expires 22 Dec' +
        'Invite by emailThey’ll find it in Splitbook when they sign in' +
        'Make a new linkThe current link stops working',
    );
    act(() => control(options, 'Share invite link').props.onPress());
    act(() => control(options, 'Invite by email').props.onPress());
    act(() => control(options, 'Make a new link').props.onPress());
    act(() => control(options, 'Close').props.onPress());
    expect(invite.onShare).toHaveBeenCalledOnce();
    expect(invite.onEmail).toHaveBeenCalledOnce();
    expect(invite.onNewLink).toHaveBeenCalledOnce();
    expect(invite.onClose).toHaveBeenCalledOnce();
    // TalkBack hears each option's line with it.
    expect(control(options, 'Share invite link').props.accessibilityLabel).toBe(
      'Share invite link, Anyone with the link can join\u00a0· expires 22\u00a0Dec',
    );
  });

  it('shows no date it doesn’t know: not read yet, none, or expired', () => {
    expect(shareLinkMeta({ link, linkKnown: false }, now)).toBe('Anyone with the link can join');
    expect(shareLinkMeta({ link: null, linkKnown: true }, now)).toBe(
      'Anyone with the link can join',
    );
    expect(shareLinkMeta({ link, linkKnown: true }, Date.parse('2026-12-23T00:00:00Z'))).toBe(
      'Anyone with the link can join',
    );
    // Another year's date says its year.
    expect(
      shareLinkMeta(
        { link: { ...link, expiresAt: new Date(2027, 0, 2, 12) }, linkKnown: true },
        now,
      ).replace(/\u00a0/g, ' '),
    ).toBe('Anyone with the link can join · expires 2 Jan 2027');
  });

  it('offline, turns the three choices off, with the needs-a-connection note', () => {
    const { root } = sheet(opened({ link: null, linkKnown: false }), { offline: true });
    const options = modal(root, 'Invite to Goa trip');
    for (const label of ['Share invite link', 'Invite by email', 'Make a new link']) {
      const option = control(options, label);
      expect(disabled(option)).toBe(true);
      expect(option.props.accessibilityLabel).toContain(inviteWords.needsConnection);
    }
    expect(text(options)).toContain(inviteWords.needsConnection);
    expect(text(options)).not.toContain('expires');
  });

  it('hands Android Back to the top-most sheet, which closes it', () => {
    const { root, invite } = sheet(opened({ status: 'email' }));
    expect(modal(root, 'Invite to Goa trip').props.visible).toBe(false);
    const email = modal(root, 'Invite by email');
    expect(email.props.visible).toBe(true);
    act(() => email.props.onRequestClose());
    expect(invite.onClose).toHaveBeenCalledOnce();
  });

  it('shows nothing once closed', () => {
    const { root } = sheet(closedInvite());
    expect(root.findAll((node) => isHost(node, 'Modal') && node.props.visible)).toEqual([]);
  });
});

describe('Invite by email', () => {
  it('takes one address, says no email is sent, and keeps Send off until there is one', () => {
    const { root, invite } = sheet(opened({ status: 'email' }));
    const email = modal(root, 'Invite by email');
    expect(text(email)).toContain('Email address');
    expect(text(email)).toContain(inviteNoEmailNote);
    expect(inviteNoEmailNote).toBe(
      'No email is sent. They’ll see the invitation on their Splitbook Home when they sign in with this address.',
    );
    const field = control(email, 'Email address');
    expect(field.props.keyboardType).toBe('email-address');
    expect(field.props.autoCapitalize).toBe('none');
    act(() => field.props.onChangeText('priya@example.com'));
    expect(invite.onChangeEmail).toHaveBeenCalledWith('priya@example.com');
    expect(disabled(control(email, 'Send invitation'))).toBe(true);
    // Cancel goes back to the three choices.
    act(() => control(email, 'Cancel').props.onPress());
    expect(invite.onClose).toHaveBeenCalledOnce();
  });

  it('sends from the full-width button in the footer', () => {
    const { root, invite } = sheet(opened({ status: 'email', email: 'priya@example.com' }));
    const send = control(modal(root, 'Invite by email'), 'Send invitation');
    expect(disabled(send)).toBe(false);
    act(() => send.props.onPress());
    expect(invite.onSend).toHaveBeenCalledOnce();
  });

  it('says already invited at the field, and keeps Send off until the address changes', () => {
    const { root } = sheet(
      opened({
        status: 'email',
        email: 'priya@example.com',
        emailError: 'This person has already been invited',
      }),
    );
    const email = modal(root, 'Invite by email');
    expect(text(email)).toContain('This person has already been invited');
    expect(control(email, 'Email address').props.accessibilityHint).toBe(
      'This person has already been invited',
    );
    expect(disabled(control(email, 'Send invitation'))).toBe(true);
  });

  it('while sending, holds the sheet and its button, with progress', () => {
    const { root } = sheet(opened({ status: 'sending', email: 'priya@example.com' }));
    const email = modal(root, 'Invite by email');
    expect(email.props.visible).toBe(true);
    expect(progress(email, 'Sending the invitation')).toBe(true);
    expect(disabled(control(email, 'Send invitation'))).toBe(true);
    expect(disabled(control(email, 'Cancel'))).toBe(true);
    expect(control(email, 'Email address').props.editable).toBe(false);
  });

  it('reports a dropped request on the sheet, keeping the address', () => {
    const message = inviteWords.sendLost('Splitbook');
    const { root } = sheet(opened({ status: 'email', email: 'priya@example.com', message }));
    const email = modal(root, 'Invite by email');
    expect(text(email)).toContain(message);
    expect(control(email, 'Email address').props.value).toBe('priya@example.com');
  });

  it('offline, keeps Send off with the note', () => {
    const { root } = sheet(opened({ status: 'email', email: 'priya@example.com' }), {
      offline: true,
    });
    const email = modal(root, 'Invite by email');
    expect(disabled(control(email, 'Send invitation'))).toBe(true);
    expect(text(email)).toContain(inviteWords.needsConnection);
  });
});

describe('Make a new link', () => {
  it('asks first: Make a new link, or Keep the current link', () => {
    const { root, invite } = sheet(opened({ status: 'confirm' }));
    const confirm = modal(root, 'Make a new invite link?');
    expect(confirm.props.visible).toBe(true);
    expect(text(confirm)).toContain(newLinkExplanation);
    act(() => control(confirm, 'Make a new link').props.onPress());
    expect(invite.onConfirmNewLink).toHaveBeenCalledOnce();
    act(() => control(confirm, 'Keep the current link').props.onPress());
    expect(invite.onClose).toHaveBeenCalledOnce();
  });

  it('while it is made, holds the sheet, with progress; a failure is said on it', () => {
    const making = sheet(opened({ status: 'renewing' }));
    const confirm = modal(making.root, 'Make a new invite link?');
    expect(progress(confirm, 'Making a new link')).toBe(true);
    expect(disabled(control(confirm, 'Make a new link'))).toBe(true);
    expect(disabled(control(confirm, 'Keep the current link'))).toBe(true);
    act(() => renderer?.unmount());
    const failed = sheet(opened({ status: 'confirm', message: inviteWords.renewNotMade }));
    expect(text(modal(failed.root, 'Make a new invite link?'))).toContain(inviteWords.renewNotMade);
  });
});

describe('The Invite sheet’s Snackbars', () => {
  const snackbars = (root: ReactTestInstance) =>
    root.findAll((node) => (node.type as { name?: string }).name === 'Snackbar');

  it('names the address an invitation went to, without an action', () => {
    const { root } = sheet(
      closedInvite(
        { kind: 'sent', message: inviteWords.sent('priya@example.com') },
        groupId,
        'members',
      ),
    );
    const snackbar = one(snackbars(root));
    expect(snackbar.props).toMatchObject({
      message: 'Invitation sent to priya@example.com',
      bottom: 24,
      action: undefined,
    });
  });

  it('offers to share a new link', () => {
    const { root, invite } = sheet(
      closedInvite({ kind: 'link', message: inviteWords.newLinkReady }, groupId, 'members'),
    );
    const snackbar = one(snackbars(root));
    expect(snackbar.props.message).toBe('New invite link ready');
    act(() => snackbar.props.action.onPress());
    expect(invite.onShareNewLink).toHaveBeenCalledOnce();
  });
});

describe.each(['light', 'dark'] as const)(
  'The Invite sheet at large text in %s (#1307)',
  (mode) => {
    const states: [string, InviteState, boolean][] = [
      ['the three choices, offline', opened(), true],
      [
        'the address, refused',
        opened({
          status: 'email',
          email: 'venkataraghavan.subramanian@example.com',
          emailError: 'This person has already been invited',
          message: inviteWords.sendLost('Splitbook'),
        }),
        false,
      ],
      [
        'the question, failed',
        opened({ status: 'confirm', message: inviteWords.renewUnknown('Splitbook') }),
        true,
      ],
    ];
    it.each(
      largeTextWindows.flatMap((size) =>
        states.map(([name, state, offline]) => ({ size, name, state, offline })),
      ),
    )(
      'reads $name in full, $size.width dp at $size.fontScale× text',
      ({ size, state, offline }) => {
        setWindow(size);
        act(() => {
          renderer = create(
            <ThemeContext.Provider value={getSemanticTokens(mode)}>
              <InviteSheet
                invite={{
                  state,
                  groupName: 'Goa trip with the cousins from Bengaluru',
                  offline,
                  onShare: vi.fn(),
                  onEmail: vi.fn(),
                  onChangeEmail: vi.fn(),
                  onSend: vi.fn(),
                  onNewLink: vi.fn(),
                  onConfirmNewLink: vi.fn(),
                  onClose: vi.fn(),
                  onShareNewLink: vi.fn(),
                  onDismissDone: vi.fn(),
                }}
              />
            </ThemeContext.Provider>,
          );
        });
        const tree = renderer!.toJSON() as ReactTestRendererJSON | ReactTestRendererJSON[];
        for (const node of Array.isArray(tree) ? tree : [tree])
          expect(unreadText(node, size.fontScale, size.width - 32)).toEqual([]);
      },
    );
  },
);
