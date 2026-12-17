import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { CURRENCIES, getCurrency } from '@splitbook/shared/currency';
import type { MobileController } from '../data/mobile-controller';
import {
  PROFILE_NAME_MAX,
  profileNameError,
  profileNeedsConnection,
  profileSavable,
  type ProfileDraft,
  type ProfileState,
} from '../data/profile';
import type { SessionUser } from '../data/types';
import {
  Banner,
  CompactAvatar,
  CompactButton,
  CompactText,
  ConfirmSheet,
  LinearProgress,
  Snackbar,
  TopBar,
  radius,
  useTap,
} from './compact';
import { CurrencyPicker, matchCurrencies } from './currency-picker';
import { ActionBar } from './expense-form';
import { Field } from './group-workflows';
import { useDismissAfter } from './group-snackbar';
import { OfflineNotice } from './offline-notice';
import { Copy, Icon } from './primitives';
import { fonts, useTheme } from './theme';
import { useConnected } from './use-connected';
import { useMobileSnapshot } from './use-mobile-snapshot';

/** A field's caption, and what sits beside it on the right, such as the name's length. */
function Help({ children, side }: { children: string; side?: { text: string; label: string } }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <CompactText variant="small" tone="secondary" style={{ flex: 1 }}>
        {children}
      </CompactText>
      {side ? (
        <CompactText variant="caption" tone="muted" accessibilityLabel={side.label}>
          {side.text}
        </CompactText>
      ) : null}
    </View>
  );
}

/** A field's label, as the app's other fields show theirs. */
function Label({ children }: { children: string }) {
  return <Copy style={{ fontFamily: fonts.medium, fontSize: 14 }}>{children}</Copy>;
}

export interface ProfileFormProps {
  state: ProfileState;
  /** The signed-in member, who heads the screen while the profile is read. */
  user: SessionUser;
  offline: boolean;
  onChange: (patch: Partial<ProfileDraft>) => void;
  onRetry: () => void;
}

/**
 * Your profile's content (#1306, board RelAProfile): the member, Display name with its length,
 * the sign-in email shown locked, and Preferred currency, chosen from the app's currency list.
 * The parent supplies the top bar, scrolling and the Save bar.
 */
export function ProfileForm({ state, user, offline, onChange, onRetry }: ProfileFormProps) {
  const theme = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [search, setSearch] = useState('');
  const tap = useTap();
  const currencies = useMemo(() => matchCurrencies(CURRENCIES, search), [search]);
  const header = state.saved ?? user;
  const editable = state.status === 'editing';
  const nameError = editable ? profileNameError(state.draft.name) : null;
  const currency = getCurrency(state.draft.preferredCurrency);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}>
        <CompactAvatar name={header.name} large />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <CompactText variant="heading" accessibilityRole="header">
            {header.name}
          </CompactText>
          <CompactText variant="small" tone="secondary">
            {header.email}
          </CompactText>
        </View>
      </View>

      {state.status === 'loading' ? <LinearProgress label="Loading your profile" /> : null}
      {state.status === 'error' ? (
        <Banner tone="error" message={state.message ?? 'Couldn’t load your profile. Try again.'}>
          {offline ? null : (
            <CompactButton label="Try again" variant="text" dense onPress={onRetry} />
          )}
        </Banner>
      ) : null}

      {state.status === 'editing' || state.status === 'saving' ? (
        <>
          <View style={{ gap: 7 }}>
            <Field
              label="Display name"
              value={state.draft.name}
              onChangeText={(name) => onChange({ name })}
              maxLength={PROFILE_NAME_MAX}
              autoCapitalize="words"
              autoComplete="name"
              returnKeyType="done"
              editable={editable}
              error={nameError}
            />
            <Help
              side={{
                text: `${state.draft.name.length}/${PROFILE_NAME_MAX}`,
                label: `${state.draft.name.length} of ${PROFILE_NAME_MAX} characters`,
              }}
            >
              Shown to everyone in your Groups.
            </Help>
          </View>

          <View style={{ gap: 7 }}>
            <Label>Email</Label>
            <View
              accessible
              accessibilityLabel={`Email, ${state.saved?.email ?? user.email}. Your sign-in email can’t be changed here.`}
              style={{
                minHeight: 52,
                paddingHorizontal: 15,
                paddingVertical: 13,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.surfaceMuted,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <CompactText selectable tone="secondary" style={{ flex: 1 }}>
                {state.saved?.email ?? user.email}
              </CompactText>
              <Icon name="lock-closed-outline" size={18} />
            </View>
            <Help>Your sign-in email can’t be changed here.</Help>
          </View>

          <View style={{ gap: 7 }}>
            <Label>Preferred currency</Label>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Preferred currency, ${state.draft.preferredCurrency}${currency ? `, ${currency.name}` : ''}`}
              accessibilityHint="Choose the currency a new Group you create starts in"
              accessibilityState={{ disabled: !editable }}
              disabled={!editable}
              {...tap.on(() => {
                setSearch('');
                setChoosing(true);
              })}
              style={({ pressed }) => ({
                minHeight: 52,
                paddingHorizontal: 14,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: radius.tile,
                backgroundColor:
                  !editable || (pressed && !tap.dragged) ? theme.surfaceMuted : theme.surface,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              })}
            >
              <CompactText style={{ fontFamily: fonts.mono }}>
                {state.draft.preferredCurrency}
              </CompactText>
              <CompactText tone="secondary" style={{ flex: 1 }}>
                {currency?.name}
              </CompactText>
              <Icon name="chevron-forward" size={18} />
            </Pressable>
            <Help>A new Group you create starts in this currency.</Help>
          </View>

          {state.message && state.status === 'editing' ? (
            <Banner tone="error" message={state.message} />
          ) : null}
        </>
      ) : null}

      <CurrencyPicker
        visible={choosing}
        title="Preferred currency"
        currencies={currencies}
        search={search}
        onSearch={setSearch}
        selected={state.draft.preferredCurrency}
        onChoose={(preferredCurrency) => onChange({ preferredCurrency })}
        onClose={() => setChoosing(false)}
      />
    </View>
  );
}

/** Save in thumb reach: off until something changed, and while offline, which it says. */
export function ProfileSaveBar({
  state,
  offline,
  onSave,
}: {
  state: ProfileState;
  offline: boolean;
  onSave: () => void;
}) {
  if (state.status !== 'editing' && state.status !== 'saving') return null;
  return (
    <ActionBar>
      {offline ? (
        <CompactText variant="small" tone="secondary" accessibilityLiveRegion="polite">
          {profileNeedsConnection}
        </CompactText>
      ) : null}
      <CompactButton
        label="Save"
        block
        disabled={offline || !profileSavable(state)}
        busy={state.status === 'saving' ? 'Saving…' : undefined}
        onPress={onSave}
      />
    </ActionBar>
  );
}

/** "Profile saved", on Settings after a save, for a few seconds. */
export function ProfileSnackbar({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  const notice = useMemo(() => ({ message }), [message]);
  useDismissAfter(notice, 4000, onDismiss);
  return <Snackbar message={message} bottom={24} />;
}

/** Settings › Account › Your profile: the whole screen, over Settings (#1306). */
export function ProfileRoute({ controller }: { controller: MobileController }) {
  const theme = useTheme();
  const connected = useConnected();
  const state = useMobileSnapshot(
    controller,
    (snapshot) => ({
      profile: snapshot.profile,
      user: snapshot.auth.user,
      offline: snapshot.offline,
    }),
    (a, b) => a.profile === b.profile && a.user === b.user && a.offline === b.offline,
  );
  if (!state.user) return null;
  const offline = state.offline.active || !connected;
  return (
    <>
      <TopBar
        title="Your profile"
        leading={{
          kind: 'back',
          label: 'Back to Settings',
          onPress: () => void controller.back(),
          disabled: state.profile.status === 'saving',
        }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          style={{ backgroundColor: theme.bg }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 4,
            paddingBottom: 24,
            gap: 12,
          }}
        >
          <OfflineNotice state={state.offline} savedShown={false} />
          <ProfileForm
            state={state.profile}
            user={state.user}
            offline={offline}
            onChange={controller.editProfile}
            onRetry={() => void controller.retryProfile()}
          />
        </ScrollView>
        <ProfileSaveBar
          state={state.profile}
          offline={offline}
          onSave={() => void controller.saveProfile()}
        />
      </KeyboardAvoidingView>
      {state.profile.discarding ? (
        <ConfirmSheet
          title="Discard your changes?"
          message="Your changes to your profile haven’t been saved."
          action="Discard"
          cancel="Keep editing"
          onConfirm={controller.discardProfile}
          onCancel={controller.keepEditingProfile}
        />
      ) : null}
    </>
  );
}
