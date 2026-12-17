import { View } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import { closedProfile, type ProfileState } from '../data/profile';
import { findHosts, largeTextWindows, unreadText } from '../test-utils/layout';
import { setWindow } from '../test-utils/native';
import { ProfileForm, ProfileSaveBar } from './profile-screen';
import { SettingsScreen } from './settings-screen';
import { ThemeContext } from './theme';

// #1306, board RelAProfile: Settings › Account › Your profile, rendered as the controller's state
// shows it, light and dark, at 100%, 130% and 200% text. Fictional account only.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const user = {
  id: 'a00000000000000000000001',
  name: 'Alex Rivera',
  email: 'alex@example.com',
  image: null,
};
const saved = { name: 'Alex Rivera', email: 'alex@example.com', preferredCurrency: 'INR' };
const editing = (next: Partial<ProfileState> = {}): ProfileState => ({
  ...closedProfile(),
  status: 'editing',
  saved,
  draft: { name: saved.name, preferredCurrency: saved.preferredCurrency },
  ...next,
});

let renderer: ReactTestRenderer | null = null;
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
});

function render(
  state: ProfileState,
  { offline = false, mode = 'light' }: { offline?: boolean; mode?: 'light' | 'dark' } = {},
) {
  const actions = { onChange: vi.fn(), onRetry: vi.fn(), onSave: vi.fn() };
  act(() => {
    renderer = create(
      <ThemeContext.Provider value={getSemanticTokens(mode)}>
        <View>
          <ProfileForm
            state={state}
            user={user}
            offline={offline}
            onChange={actions.onChange}
            onRetry={actions.onRetry}
          />
          <ProfileSaveBar state={state} offline={offline} onSave={actions.onSave} />
        </View>
      </ThemeContext.Provider>,
    );
  });
  return actions;
}

const texts = () =>
  renderer!.root
    .findAll((node: ReactTestInstance) => String(node.type) === 'Text')
    .map((node) =>
      [node.props.children]
        .flat()
        .filter((child) => typeof child === 'string' || typeof child === 'number')
        .join('')
        // As read: without the zero-width breaks after hyphens, or a label's room to spare.
        .replace(/[\u200b\u200a]/g, ''),
    );
const pressable = (label: string) =>
  renderer!.root.find(
    (node: ReactTestInstance) =>
      (node.type as unknown) === 'Pressable' && node.props.accessibilityLabel === label,
  );
const save = () => pressable('Save');
const nameInput = () =>
  renderer!.root.find(
    (node: ReactTestInstance) =>
      String(node.type) === 'TextInput' && node.props.accessibilityLabel === 'Display name',
  );

describe('Your profile (#1306)', () => {
  it('reads as the board: the member, Display name with its length, the email locked, Preferred currency', () => {
    render(editing());
    const shown = texts();
    for (const line of [
      'Alex Rivera',
      'alex@example.com',
      'Display name',
      'Shown to everyone in your Groups.',
      '11/100',
      'Email',
      'Your sign-in email can’t be changed here.',
      'Preferred currency',
      'INR',
      'Indian Rupee',
      'A new Group you create starts in this currency.',
      'Save',
    ])
      expect(shown).toContain(line);
    expect(nameInput().props.value).toBe('Alex Rivera');
    expect(nameInput().props.maxLength).toBe(100);
    // The email is shown, never offered as a field to type in.
    expect(
      renderer!.root.findAll(
        (node: ReactTestInstance) =>
          String(node.type) === 'TextInput' && node.props.value === 'alex@example.com',
      ),
    ).toEqual([]);
  });

  it('keeps Save off until something changed', () => {
    const actions = render(editing());
    expect(save().props.accessibilityState).toMatchObject({ disabled: true });
    act(() => renderer!.unmount());
    const changed = render(editing({ draft: { name: 'Alex R.', preferredCurrency: 'EUR' } }));
    expect(texts()).toContain('7/100');
    expect(texts()).toContain('Euro');
    expect(save().props.accessibilityState).toMatchObject({ disabled: false });
    act(() => save().props.onPress());
    expect(changed.onSave).toHaveBeenCalledOnce();
    expect(actions.onSave).not.toHaveBeenCalled();
  });

  it('says what’s wrong with a name at the field, and keeps Save off', () => {
    render(editing({ draft: { name: '  ', preferredCurrency: 'INR' } }));
    expect(texts()).toContain('Name is required');
    expect(save().props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('types into the name, and opens the app’s currency list to choose one', () => {
    const actions = render(editing());
    act(() => nameInput().props.onChangeText('Alex R.'));
    expect(actions.onChange).toHaveBeenCalledWith({ name: 'Alex R.' });
    act(() => pressable('Preferred currency, INR, Indian Rupee').props.onPress());
    const [list] = findHosts(
      renderer!.toJSON() as never,
      (props, type) => type === 'Modal' && props.visible === true,
    );
    expect(list).toBeTruthy();
    const euro = renderer!.root.find(
      (node: ReactTestInstance) =>
        (node.type as unknown) === 'Pressable' &&
        node.props.accessibilityRole === 'radio' &&
        node.props.accessibilityLabel === 'EUR, Euro',
    );
    expect(pressable('INR, Indian Rupee').props.accessibilityState).toMatchObject({
      checked: true,
    });
    act(() => euro.props.onPress());
    expect(actions.onChange).toHaveBeenLastCalledWith({ preferredCurrency: 'EUR' });
  });

  it('shows Saving… on Save, which can’t be pressed again', () => {
    render(editing({ status: 'saving', draft: { name: 'Alex R.', preferredCurrency: 'INR' } }));
    const busy = pressable('Saving…');
    expect(busy.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(nameInput().props.editable).toBe(false);
  });

  it('explains a Save that didn’t go through', () => {
    render(
      editing({
        draft: { name: 'Alex R.', preferredCurrency: 'INR' },
        message: 'Your profile wasn’t saved. Choose a supported currency.',
      }),
    );
    expect(texts()).toContain('Your profile wasn’t saved. Choose a supported currency.');
    expect(save().props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('turns Save off offline and says it needs a connection', () => {
    render(editing({ draft: { name: 'Alex R.', preferredCurrency: 'INR' } }), { offline: true });
    expect(texts()).toContain('Changing your profile needs a connection.');
    expect(save().props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('offers Try again when the profile couldn’t be read, and no Save', () => {
    const actions = render({
      ...closedProfile(),
      status: 'error',
      message: 'Couldn’t load your profile. Try again.',
    });
    expect(texts()).toContain('Couldn’t load your profile. Try again.');
    expect(texts()).not.toContain('Save');
    act(() => pressable('Try again').props.onPress());
    expect(actions.onRetry).toHaveBeenCalledOnce();
  });
});

describe.each(['light', 'dark'] as const)('Your profile at large text in %s (#1306)', (mode) => {
  it.each([{ width: 412, fontScale: 1 }, ...largeTextWindows])(
    'reads in full, $width dp at $fontScale× text',
    (size) => {
      setWindow(size);
      render(
        editing({
          draft: { name: 'Alex R.', preferredCurrency: 'EUR' },
          message: 'Your profile wasn’t saved. Choose a supported currency.',
        }),
        { mode, offline: true },
      );
      // The screen's content lies 16dp in from each edge.
      expect(unreadText(renderer!.toJSON() as never, size.fontScale, size.width - 32)).toEqual([]);
    },
  );
});

describe('Settings › Account (#1306)', () => {
  function renderSettings(profile?: { onOpen: () => void; offline: boolean }) {
    act(() => {
      renderer = create(
        <ThemeContext.Provider value={getSemanticTokens('light')}>
          <SettingsScreen
            spendingByDay={{ enabled: false, message: null, onChange: vi.fn() }}
            user={user}
            appearance="system"
            onAppearanceChange={vi.fn()}
            preferenceStatus="ready"
            preferenceMessage={null}
            onRetryPreference={vi.fn()}
            environment={{
              label: 'Local',
              apiOrigin: 'http://127.0.0.1:4100',
              webOrigin: 'http://127.0.0.1:4100',
            }}
            onOpenWeb={vi.fn()}
            onSignOut={vi.fn()}
            profile={profile}
          />
        </ThemeContext.Provider>,
      );
    });
  }

  it('opens Your profile from your name, and says what it’s for', () => {
    const onOpen = vi.fn();
    renderSettings({ onOpen, offline: false });
    expect(texts()).toContain('Tap your name to change it or your preferred currency.');
    const row = pressable('Your profile, Alex Rivera, alex@example.com');
    expect(row.props.accessibilityState).toMatchObject({ disabled: false });
    act(() => row.props.onPress());
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('waits for a connection offline, and says so', () => {
    const onOpen = vi.fn();
    renderSettings({ onOpen, offline: true });
    expect(texts()).toContain('Changing your profile needs a connection.');
    const row = pressable('Your profile, Alex Rivera, alex@example.com');
    expect(row.props.accessibilityState).toMatchObject({ disabled: true });
    expect(row.props.disabled).toBe(true);
  });

  it('no longer says roles are changed on the web', () => {
    renderSettings({ onOpen: vi.fn(), offline: false });
    const all = texts().join('\n');
    expect(all).not.toContain('Change roles or remove Group members');
    expect(all).toContain(
      'Export a statement, set up recurring Expenses or see Insights in the connected web app.',
    );
  });
});
