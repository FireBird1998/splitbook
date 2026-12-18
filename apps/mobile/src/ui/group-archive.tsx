import { View } from 'react-native';
import {
  archiveConsequences,
  archiveDiscardsDraft,
  archiveIsFinal,
  archiveNeedsConnection,
  type GroupArchiveState,
} from '../data/group-archive';
import type { MobileGroup } from '../data/types';
import { Banner, BottomSheet, CompactButton, CompactText, LinearProgress } from './compact';

/** Archive Group (#1311): the confirm's state and what each of its buttons does. */
export interface GroupArchiveActions {
  state: GroupArchiveState;
  offline: boolean;
  /** Archive Group at the foot of Members: asks first. */
  onOpen: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** Go to Balances or Go to Expenses, where what blocks archiving shows. */
  onCheck: () => void;
}

/**
 * The quiet red text button under Leave Group, for admins only (RelAArchiveAndTag, phone 1).
 * Offline it is off, with the needs-a-connection note.
 */
export function ArchiveGroupButton({ archive }: { archive: GroupArchiveActions }) {
  return (
    <>
      <CompactButton
        label="Archive Group"
        variant="text"
        destructive
        block
        disabled={archive.offline}
        hint={archive.offline ? archiveNeedsConnection : undefined}
        onPress={archive.onOpen}
      />
      {archive.offline ? (
        <CompactText variant="small" tone="secondary">
          {archiveNeedsConnection}
        </CompactText>
      ) : null}
    </>
  );
}

/**
 * Archive Group's confirm (RelAArchiveAndTag, phone 2): it names the Group and says it disappears
 * for every member, its Expenses and payments are kept, and it can't be brought back. Cancel is
 * at the top; the red Archive Group sits in the footer, in thumb reach. A save or payment that may
 * already be recorded blocks it and offers where it shows; losing the admin role leaves only
 * Close. Not dismissible while archiving.
 */
export function ArchiveGroupSheet({
  group,
  archive,
}: {
  group: MobileGroup;
  archive: GroupArchiveActions;
}) {
  const { state, offline } = archive;
  const archiving = state.status === 'archiving';
  const ended = state.status === 'blocked' || state.status === 'refused';
  const ready = state.status === 'confirm' || state.status === 'error';
  const close = state.status === 'refused' ? 'Close' : 'Cancel';
  return (
    <BottomSheet
      visible={state.status !== 'closed' && state.groupId === group.id}
      title={`Archive ${group.name}?`}
      titleLines={3}
      doneLabel={close}
      dismissLabel={`${close}, keeping ${group.name}`}
      dismissible={!archiving}
      onDone={archive.onCancel}
      footer={
        <>
          {state.check ? (
            <CompactButton
              label={state.check === 'balances' ? 'Go to Balances' : 'Go to Expenses'}
              variant="tonal"
              block
              onPress={archive.onCheck}
            />
          ) : null}
          {ended ? null : (
            <CompactButton
              label="Archive Group"
              icon="archive-outline"
              destructive
              block
              disabled={!ready || offline}
              hint={offline ? archiveNeedsConnection : undefined}
              onPress={archive.onConfirm}
            />
          )}
          {!ended && offline ? (
            <CompactText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
              {archiveNeedsConnection}
            </CompactText>
          ) : null}
        </>
      }
    >
      {state.status === 'checking' || archiving ? (
        <View style={{ marginHorizontal: -20 }}>
          <LinearProgress
            label={archiving ? 'Archiving this Group' : 'Checking this device for unsaved work'}
          />
        </View>
      ) : null}
      {state.status === 'refused' ? null : (
        <>
          <CompactText>{archiveConsequences(group.name, group.members.length)}</CompactText>
          <CompactText weight="semibold">{archiveIsFinal}</CompactText>
        </>
      )}
      {state.draft && state.status !== 'blocked' && state.status !== 'refused' ? (
        <Banner tone="info" message={archiveDiscardsDraft} />
      ) : null}
      {state.message ? <Banner tone={ended ? 'warning' : 'error'} message={state.message} /> : null}
    </BottomSheet>
  );
}
