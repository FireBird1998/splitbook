import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { SEPARATOR } from '@splitbook/shared/separator';
import { inviteWords, liveInviteLink, type InviteState } from '../data/invite';
import { PRODUCT_NAME } from '../product';
import {
  Banner,
  BottomSheet,
  Card,
  CompactButton,
  CompactText,
  Divider,
  LinearProgress,
  OptionRow,
  Snackbar,
  radius,
} from './compact';
import { spellDay } from './day-format';
import { useDismissAfter } from './group-snackbar';
import { FieldError } from './group-workflows';
import { fonts, useTheme } from './theme';

/** What the Invite sheet's controls do (#1307, board RelAInvite). */
export interface InviteActions {
  state: InviteState;
  groupName: string;
  offline: boolean;
  /** Share invite link: the sheet closes, and Android's share sheet opens, as Invite did. */
  onShare: () => void;
  onEmail: () => void;
  onChangeEmail: (email: string) => void;
  onSend: () => void;
  onNewLink: () => void;
  onConfirmNewLink: () => void;
  /** Close, Cancel, Keep the current link and Back: the top-most sheet closes. */
  onClose: () => void;
  /** The new link's Snackbar's Share. */
  onShareNewLink: () => void;
  onDismissDone: () => void;
}

export const inviteNoEmailNote = `No email is sent. They’ll see the invitation on their ${PRODUCT_NAME} Home when they sign in with this address.`;
export const newLinkExplanation =
  'The current link stops working straight away. Anyone who hasn’t joined yet will need the new one.';
/** How long a Snackbar stays, unless Android's accessibility timeout extends it. */
const doneShownFor = 4000;
const linkShownFor = 8000;

/**
 * Share invite link's line: who can join, and, once the server has said it, when the link expires:
 * "· expires 22 Dec", with the year when it isn't this year's. Never a date the phone doesn't know.
 */
export function shareLinkMeta(state: Pick<InviteState, 'link' | 'linkKnown'>, now = Date.now()) {
  const link = state.linkKnown ? liveInviteLink(state.link, now) : null;
  if (!link) return 'Anyone with the link can join';
  const year = link.expiresAt.getFullYear() !== new Date(now).getFullYear();
  return `Anyone with the link can join${SEPARATOR}expires ${spellDay(link.expiresAt, { year, together: true })}`;
}

/** The address box, its label above and its problem under it. */
function EmailField({
  value,
  error,
  editable,
  onChange,
  onSubmit,
}: {
  value: string;
  error: string | null;
  editable: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <CompactText variant="small" weight="semibold" tone="secondary" accessible={false}>
        Email address
      </CompactText>
      <TextInput
        value={value}
        // It wraps, so a long address reads in full at large text; Return sends, never a new line.
        onChangeText={(typed) => onChange(typed.replace(/[\r\n]+/g, ''))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        editable={editable}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
        returnKeyType="send"
        multiline
        submitBehavior="blurAndSubmit"
        accessibilityLabel="Email address"
        accessibilityHint={error ?? undefined}
        selectionColor={theme.brand.main}
        style={{
          minHeight: 52,
          paddingHorizontal: 14,
          paddingVertical: 13,
          borderRadius: radius.tile,
          borderWidth: error || focused ? 2 : 1,
          borderColor: error
            ? theme.status.negative
            : focused
              ? theme.brand.main
              : theme.borderStrong,
          backgroundColor: theme.surface,
          color: theme.text,
          fontFamily: fonts.regular,
          fontSize: 16,
          lineHeight: 22,
          opacity: editable ? 1 : 0.65,
        }}
      />
      <FieldError message={error ?? undefined} />
    </View>
  );
}

/** The needs-a-connection note, under what it holds. */
function OfflineNote() {
  return (
    <CompactText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
      {inviteWords.needsConnection}
    </CompactText>
  );
}

/** A sent invitation's Snackbar, or the new link's, with Share. */
function InviteSnackbar({
  done,
  bottom,
  onShare,
  onDismiss,
}: {
  done: NonNullable<InviteState['done']>;
  bottom?: number;
  onShare: () => void;
  onDismiss: () => void;
}) {
  const notice = useMemo(() => ({ ...done }), [done]);
  useDismissAfter(notice, done.kind === 'link' ? linkShownFor : doneShownFor, onDismiss);
  return (
    <Snackbar
      message={done.message}
      bottom={bottom}
      action={done.kind === 'link' ? { label: 'Share', onPress: onShare } : undefined}
    />
  );
}

/**
 * The Invite sheet (#1307): Share invite link first, so today's path costs one more tap; Invite by
 * email; Make a new link, which asks first. Each is a sheet in its turn, the address sheet and the
 * question over the three choices, so Back and Cancel go back to them. Primary actions are
 * full-width in the footer, in thumb reach. Offline the choices are off, with the note.
 */
export function InviteSheet({
  invite,
  snackbarBottom,
}: {
  invite: InviteActions;
  /** The Snackbar's offset from the bottom: above a Group's bottom navigation by default. */
  snackbarBottom?: number;
}) {
  const { state, offline } = invite;
  const sending = state.status === 'sending',
    renewing = state.status === 'renewing';
  const email = state.status === 'email' || sending;
  /** TalkBack hears an option's line, and offline why it can't be chosen. */
  const spoken = (title: string, meta: string) =>
    offline ? `${title}, ${meta}. ${inviteWords.needsConnection}` : undefined;
  const shareMeta = shareLinkMeta(state),
    emailMeta = `They’ll find it in ${PRODUCT_NAME} when they sign in`,
    newLinkMeta = 'The current link stops working';
  const confirm = state.status === 'confirm' || renewing;
  return (
    <>
      <BottomSheet
        visible={state.status === 'open'}
        title={`Invite to ${invite.groupName}`}
        doneLabel="Close"
        dismissLabel="Close invite options"
        onDone={invite.onClose}
      >
        <Card>
          <OptionRow
            icon="share-social-outline"
            title="Share invite link"
            meta={shareMeta}
            disabled={offline}
            accessibilityLabel={spoken('Share invite link', shareMeta)}
            onPress={invite.onShare}
          />
          <Divider inset={66} />
          <OptionRow
            icon="mail-outline"
            title="Invite by email"
            meta={emailMeta}
            disabled={offline}
            accessibilityLabel={spoken('Invite by email', emailMeta)}
            onPress={invite.onEmail}
          />
          <Divider inset={66} />
          <OptionRow
            icon="link-outline"
            title="Make a new link"
            meta={newLinkMeta}
            disabled={offline}
            accessibilityLabel={spoken('Make a new link', newLinkMeta)}
            onPress={invite.onNewLink}
          />
        </Card>
        {offline ? <OfflineNote /> : null}
      </BottomSheet>
      <BottomSheet
        visible={email}
        title="Invite by email"
        doneLabel="Cancel"
        dismissLabel="Cancel, sending no invitation"
        dismissible={!sending}
        onDone={invite.onClose}
        footer={
          <>
            <CompactButton
              label="Send invitation"
              icon="send-outline"
              block
              disabled={sending || offline || !state.email.trim() || !!state.emailError}
              hint={offline ? inviteWords.needsConnection : undefined}
              onPress={invite.onSend}
            />
            {offline ? <OfflineNote /> : null}
          </>
        }
      >
        {sending ? (
          <View style={{ marginHorizontal: -20 }}>
            <LinearProgress label="Sending the invitation" />
          </View>
        ) : null}
        {state.message ? <Banner tone="error" message={state.message} /> : null}
        <EmailField
          value={state.email}
          error={state.emailError}
          editable={!sending}
          onChange={invite.onChangeEmail}
          onSubmit={invite.onSend}
        />
        <Banner tone="info" message={inviteNoEmailNote} />
      </BottomSheet>
      <BottomSheet
        visible={confirm}
        title="Make a new invite link?"
        titleLines={3}
        doneLabel="Cancel"
        dismissLabel="Cancel, keeping the current link"
        dismissible={!renewing}
        onDone={invite.onClose}
        footer={
          <>
            <CompactButton
              label="Make a new link"
              icon="link-outline"
              block
              disabled={renewing || offline}
              hint={offline ? inviteWords.needsConnection : undefined}
              onPress={invite.onConfirmNewLink}
            />
            <CompactButton
              label="Keep the current link"
              variant="tonal"
              block
              disabled={renewing}
              onPress={invite.onClose}
            />
            {offline ? <OfflineNote /> : null}
          </>
        }
      >
        {renewing ? (
          <View style={{ marginHorizontal: -20 }}>
            <LinearProgress label="Making a new link" />
          </View>
        ) : null}
        {state.message ? <Banner tone="error" message={state.message} /> : null}
        <CompactText>{newLinkExplanation}</CompactText>
      </BottomSheet>
      {state.done ? (
        <InviteSnackbar
          done={state.done}
          bottom={snackbarBottom}
          onShare={invite.onShareNewLink}
          onDismiss={invite.onDismissDone}
        />
      ) : null}
    </>
  );
}
