import { memo } from 'react';
import { View } from 'react-native';
import { getGroupTheme } from '@splitbook/shared/group-themes';
import { SEPARATOR } from '@splitbook/shared/separator';
import type { GroupCategory } from '@splitbook/shared/types';
import {
  invitationDetail,
  invitationGroup,
  invitationWords,
  type HomeInvitationsState,
  type InvitationDone,
} from '../data/home-invitations';
import type { Invitation } from '../data/invite';
import {
  Banner,
  Card,
  CompactButton,
  CompactText,
  Divider,
  IconTile,
  LinearProgress,
  SectionHeader,
  Snackbar,
} from './compact';
import { groupThemeIcons } from './group-icon';
import { useDismissAfter } from './group-snackbar';

/** Leading icon tile (40) plus the row's padding and gap, as Home's Group rows inset theirs. */
const rowInset = 66;

function InvitationRow({
  invitation,
  state,
  offline,
  onJoin,
  onDecline,
}: {
  invitation: Invitation;
  state: HomeInvitationsState;
  offline: boolean;
  onJoin: (id: string) => void;
  onDecline: (id: string) => void;
}) {
  const name = invitationGroup(invitation),
    detail = invitationDetail(invitation);
  const theme = getGroupTheme((invitation.group?.category ?? 'other') as GroupCategory);
  const busy = state.answering === invitation.id && state.status !== 'idle';
  const words =
    busy && state.status === 'joining'
      ? invitationWords.joining(name)
      : busy
        ? invitationWords.declining(name)
        : null;
  const notice = state.notice?.invitationId === invitation.id ? state.notice.message : null;
  // One answer at a time, online only: the other rows wait while one is sent.
  const disabled = offline || state.status !== 'idle';
  return (
    <View style={{ gap: 10, paddingHorizontal: 14, paddingVertical: 12 }}>
      <View
        accessible
        accessibilityLabel={`${name}, ${detail}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <IconTile icon={groupThemeIcons[theme.id]} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <CompactText weight="semibold">{name}</CompactText>
          <CompactText variant="small" tone="secondary">
            {detail}
          </CompactText>
        </View>
      </View>
      {notice ? (
        <CompactText accessibilityRole="alert" variant="small" tone="negative">
          {notice}
        </CompactText>
      ) : null}
      {words ? (
        // Joining or declining: both buttons go until the server answers.
        <View style={{ gap: 8 }}>
          <LinearProgress label={words} />
          <CompactText variant="small" tone="secondary">
            {words}
          </CompactText>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <CompactButton
              label="Decline"
              accessibilityLabel={invitationWords.declineLabel(name)}
              variant="tonal"
              dense
              block
              disabled={disabled}
              onPress={() => onDecline(invitation.id)}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <CompactButton
              label="Join"
              accessibilityLabel={invitationWords.joinLabel(name)}
              dense
              block
              disabled={disabled}
              onPress={() => onJoin(invitation.id)}
            />
          </View>
        </View>
      )}
    </View>
  );
}

/**
 * Invitations on Home (#1308, board RelAInvitations): a card above the Groups, only while there
 * is at least one, each with Decline and Join. The server's sentence for an invitation that
 * expired or was already answered is said once where its row was. Offline the buttons are
 * disabled with the note: an invitation is answered only online.
 */
export const HomeInvitations = memo(function HomeInvitations({
  state,
  offline,
  onJoin,
  onDecline,
}: {
  state: HomeInvitationsState;
  offline: boolean;
  onJoin: (id: string) => void;
  onDecline: (id: string) => void;
}) {
  const shown = state.rows.filter((row) => row.group);
  const banner =
    state.notice && !shown.some(({ id }) => id === state.notice!.invitationId)
      ? state.notice.message
      : null;
  if (!shown.length && !banner) return null;
  return (
    <View style={{ gap: 6 }}>
      {banner ? <Banner tone="error" message={banner} /> : null}
      {shown.length ? (
        <>
          <SectionHeader
            title={`${invitationWords.section}${SEPARATOR}${shown.length}`}
            below={offline}
            trailing={
              offline ? (
                <CompactText variant="caption" tone="secondary">
                  {invitationWords.needsConnection}
                </CompactText>
              ) : undefined
            }
          />
          <Card>
            {shown.map((invitation, index) => (
              <View key={invitation.id}>
                {index > 0 ? <Divider inset={rowInset} /> : null}
                <InvitationRow
                  invitation={invitation}
                  state={state}
                  offline={offline}
                  onJoin={onJoin}
                  onDecline={onDecline}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </View>
  );
});

/** "You joined Goa trip" with Open, or "Invitation declined" with no Undo. */
export function InvitationSnackbar({
  done,
  onOpen,
  onDismiss,
}: {
  done: InvitationDone;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  useDismissAfter(done, done.kind === 'joined' ? 10_000 : 6_000, onDismiss);
  return (
    <Snackbar
      message={done.message}
      bottom={16}
      action={
        done.kind === 'joined' && done.groupId
          ? { label: invitationWords.open, onPress: onOpen }
          : undefined
      }
    />
  );
}
