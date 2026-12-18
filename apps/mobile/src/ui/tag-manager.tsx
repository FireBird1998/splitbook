import { useHeldUpdateModalNotice } from './held-update-surface';
import type { TextInputInstance, ScrollViewInstance, ViewInstance } from 'react-native';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Modal,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSyncExternalStoreWithSelector } from 'use-sync-external-store/with-selector';
import type { ManagedTag, TagIntent, TagSnapshot } from '@splitbook/shared/tag-management';
import type { MobileController } from '../data/mobile-controller';
import {
  notAppliedTagMessage,
  refreshFailedTagMessage,
  reviewedTagChangeMessage,
  reviewedTagMessage,
  unconfirmedTagMessage,
  type TagManagerState,
} from '../data/tag-manager';
import { ReadTime } from './financial-views';
import { useDismissAfter } from './group-snackbar';
import { NotAvailableOffline } from './offline-notice';
import { Icon, type IconName } from './primitives';
import {
  Banner,
  BottomSheet,
  Card,
  CompactButton,
  CompactText,
  Divider,
  IconTile,
  LinearProgress,
  ListRow,
  OptionRow,
  SectionHeader,
  Snackbar,
  TopBar,
  progressHeight,
  useConfirm,
} from './compact';
import { useStartWhileUnfocused } from './start-while-unfocused';
import { fonts, useTheme } from './theme';
import { SEPARATOR } from '@splitbook/shared/separator';

/** What archiving does, a line each, so the member can see it at a glance before they confirm. */
export const archiveEffects: { icon: IconName; text: string }[] = [
  { icon: 'receipt-outline', text: 'Saved Expenses keep it, with their history.' },
  { icon: 'bookmark-outline', text: 'Drafts using it need another Tag before they’re saved.' },
  {
    icon: 'repeat-outline',
    text: 'Recurring Expenses using it pause until they get an active Tag.',
  },
];
/** How long a sheet takes to slide in, so the keyboard comes up for its name box. */
const sheetSettles = 600;
/** How long a change's short confirmation stays. */
export const doneShownFor = 4000;

const nameOf = (snapshot: TagSnapshot | null, tagId: string) =>
  snapshot?.tags.find((tag) => tag.id === tagId)?.name;

/** "Renaming Rent to House rent": a change sent, whose outcome isn't known. */
function changing(intent: TagIntent, snapshot: TagSnapshot | null) {
  const name = 'tagId' in intent ? nameOf(snapshot, intent.tagId) : undefined;
  switch (intent.action) {
    case 'create':
      return `Creating ${intent.name}`;
    case 'rename':
      return name && name !== intent.name
        ? `Renaming ${name} to ${intent.name}`
        : `Renaming to ${intent.name}`;
    case 'archive':
      return `Archiving ${name ?? 'a Tag'}`;
    case 'restore':
      return `Restoring ${name ?? 'a Tag'}`;
    case 'delete':
      return `Deleting ${name ?? 'a Tag'}`;
  }
}
/** "Rent archived": a change that went through, named as the server has it now. */
function changed(intent: TagIntent, snapshot: TagSnapshot | null) {
  const name = 'tagId' in intent ? (nameOf(snapshot, intent.tagId) ?? 'The Tag') : '';
  switch (intent.action) {
    case 'create':
      return `${intent.name} created`;
    case 'rename':
      return `Renamed to ${intent.name}`;
    case 'archive':
      return `${name} archived`;
    case 'restore':
      return `${name} restored`;
    case 'delete':
      return `${name} deleted`;
  }
}

/**
 * The Tag's name: at its start while the member isn't in the box, so a long name isn't cut off
 * at large text; the cursor is theirs once focused. Its own component, so a closed edit drops
 * its focus state.
 */
function TagNameBox({
  name,
  editable,
  invalid,
  inputRef,
  onChangeText,
  onSubmit,
}: {
  name: string;
  editable: boolean;
  invalid: boolean;
  inputRef: Ref<TextInputInstance>;
  onChangeText: (name: string) => void;
  /** The keyboard's Done: saves when the name can be saved. */
  onSubmit: () => void;
}) {
  const theme = useTheme();
  const start = useStartWhileUnfocused();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      ref={inputRef}
      accessibilityLabel="Tag name"
      value={name}
      maxLength={50}
      editable={editable}
      onChangeText={onChangeText}
      selection={start.selection}
      onFocus={() => {
        setFocused(true);
        start.onFocus();
      }}
      onBlur={() => {
        setFocused(false);
        start.onBlur();
      }}
      // Focused, the whole name is selected, as Android's rename boxes do: typing replaces it,
      // and a tap places the cursor. Otherwise the cursor would sit at the start (#554).
      selectTextOnFocus
      placeholder="For example, Groceries"
      placeholderTextColor={theme.textMuted}
      autoCapitalize="sentences"
      returnKeyType="done"
      onSubmitEditing={onSubmit}
      submitBehavior="blurAndSubmit"
      style={{
        color: theme.text,
        fontFamily: fonts.regular,
        fontSize: 16,
        minHeight: 52,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: theme.surface,
        borderWidth: invalid || focused ? 2 : 1,
        borderColor: invalid
          ? theme.negative.main
          : focused
            ? theme.brand.main
            : theme.borderStrong,
        borderRadius: 12,
      }}
    />
  );
}

/** A change's short note: it stays for Android's accessibility timeout, which can extend it. */
function DoneNote({
  done,
  onDismiss,
}: {
  done: NonNullable<TagManagerState['done']>;
  onDismiss: () => void;
}) {
  useDismissAfter(done, doneShownFor, onDismiss);
  return <Snackbar message={changed(done.receipt.intent, done.snapshot)} bottom={24} />;
}

/** A Tag someone had already deleted when this member went to: gone, as they asked (#1310). */
function GoneNote({ name, onDismiss }: { name: string; onDismiss: () => void }) {
  const notice = useMemo(() => ({ name }), [name]);
  useDismissAfter(notice, doneShownFor, onDismiss);
  return <Snackbar message={`${name} was already deleted`} bottom={24} />;
}

/** A Tag's Delete (#1310): in red, last, and it asks first. */
function DeleteOption({
  tag,
  busy,
  onPress,
}: {
  tag: ManagedTag;
  busy: boolean;
  onPress: (tag: ManagedTag) => void;
}) {
  return (
    <OptionRow
      icon="trash-outline"
      tone="negative"
      title="Delete"
      meta="You’ll be asked to confirm"
      disabled={busy}
      accessibilityLabel={`Delete ${tag.name}, you’ll be asked to confirm`}
      onPress={() => onPress(tag)}
    />
  );
}

/** A note under the name box: what the name does, or why it can't be used, and its length. */
function NameNote({ error, hint, length }: { error?: string; hint: string; length: number }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      {/* Always there, so the screen reader hears a clash as it appears, and when it clears. */}
      <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        {error ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
            <Icon name="alert-circle-outline" size={16} color={theme.status.negative} />
            <CompactText variant="small" style={{ flex: 1, color: theme.status.negative }}>
              {error}
            </CompactText>
          </View>
        ) : (
          <CompactText variant="caption" tone="secondary">
            {hint}
          </CompactText>
        )}
      </View>
      <CompactText variant="caption" tone="muted" accessibilityLabel={`${length} of 50 characters`}>
        {length}/50
      </CompactText>
    </View>
  );
}

/**
 * A Group's Tags: one row each, Active then Archived. An admin taps a row for its options, and
 * renames, creates or archives in a sheet; restoring needs no second step. A change that goes
 * through shows a short confirmation. A change whose reply was lost, or an earlier one found on
 * this device, stays in a banner until the member checks or dismisses it (#584's recovery).
 */
export function TagManager({
  controller,
  groupId,
  groupName,
  accountId,
  onClose,
  offline,
  recoveryOnly = false,
}: {
  controller: MobileController;
  groupId: string;
  groupName: string;
  accountId: string;
  offline: boolean;
  /** A member who isn't an admin: they see the Tags and can check an earlier action. */
  recoveryOnly?: boolean;
  onClose(): void;
}) {
  const heldNotice = useHeldUpdateModalNotice();
  const theme = useTheme();
  const manager = useMemo(() => controller.manageTags(groupId), [controller, groupId, accountId]);
  const state = useSyncExternalStoreWithSelector(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
    (snapshot) => snapshot.tagManager,
  );
  useEffect(() => manager.open(), [manager]);
  const { snapshot, recovery, edit, duplicate, busy, reviewRequired, message, done } = state;
  const { refreshedAt, saved, unsaved, deletion, gone } = state;
  // Splitbook out of reach, and no copy of the Tags on this phone: it says so, and nothing else
  // promises or lists them (#638).
  const notSaved = !snapshot && unsaved;
  /** The Tag whose options sheet is open. */
  const [selected, setSelected] = useState<string | null>(null);
  const [pulled, setPulled] = useState(false);
  const nameBox = useRef<TextInputInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<ViewInstance>(null);
  /** Each listed Tag's row, to bring back into view and to the screen reader after a change. */
  const rows = useRef(new Map<string, ViewInstance | null>());
  /** The Tag a sheet was opened from, to return to when it closes. */
  const openedFrom = useRef<string | null>(null);
  /** The member just opened a name to type: a kept one, found on opening, waits for a tap. */
  const typing = useRef(false);

  const unresolved = !!recovery && !recovery.confirmed && !recovery.rejected;
  // A saved copy offers no change: its revisions and permission wait for a live read (#638).
  const canChange = !offline && !saved && !recoveryOnly && !!snapshot?.canManage && !recovery;
  const tags = snapshot?.tags.filter((tag) => !tag.isDeleted) ?? [];
  const active = tags.filter((tag) => !tag.isArchived);
  const archived = tags.filter((tag) => tag.isArchived);
  const selectedTag = selected ? (tags.find((tag) => tag.id === selected) ?? null) : null;
  // An edit shows in its sheet until its outcome is known: a lost reply moves to the banner.
  const editing = !recoveryOnly && edit && !unresolved && !recovery?.confirmed ? edit : null;
  const editedTag = editing && 'tagId' in editing ? tags.find((t) => t.id === editing.tagId) : null;
  // Going offline, or losing admin, closes a Tag's options: they'd offer what can't be done.
  useEffect(() => {
    if (!canChange) setSelected(null);
  }, [canChange]);
  /** What a sheet's button is doing, so it says "Saving…" only while it saves. */
  const [working, setWorking] = useState<'save' | 'review' | 'instead' | null>(null);
  useEffect(() => {
    if (!busy) setWorking(null);
  }, [busy]);
  // Delete's confirm, and what follows it: the in-use refusal, or a change to review (#1310).
  // Archive it instead stays in this sheet while it's sent; a refused Archive shows its own.
  const archivingInstead = busy && working === 'instead' && editing?.action === 'archive';
  const deletingTag = (!!editing && editing.action === 'delete') || archivingInstead;
  const refused = (deletingTag && deletion === 'refused') || archivingInstead;
  // The server's refusal stays in its sheet while Archive it instead is sent.
  const refusal = useRef('');
  if (deletion === 'refused' && message) refusal.current = message;
  const refusedMessage = deletion === 'refused' ? message : archivingInstead ? refusal.current : '';
  const deleteName =
    editedTag?.name ??
    (editing && 'tagId' in editing ? nameOf(snapshot, editing.tagId) : undefined) ??
    'this Tag';
  // The only active Tag stays, as the server keeps it: create or restore another first.
  const lastActive = !!editedTag && !editedTag.isArchived && active.length <= 1;
  const [confirm, confirmation] = useConfirm();
  const discard = (then: () => void) => {
    if (manager.dirty())
      confirm({
        title: 'Discard this name?',
        message: 'Your new name isn’t saved.',
        action: 'Discard',
        cancel: 'Keep editing',
        onConfirm: then,
      });
    else then();
  };
  const close = () => discard(onClose);
  // A refused change kept from an earlier visit goes with its edit: there's nothing left to send.
  const cancelEdit = () =>
    recovery?.rejected ? void manager.acknowledge() : discard(manager.cancelEdit);

  /** Bring a Tag's row into view and to the screen reader. */
  const reveal = (tagId: string | null) => {
    const row = tagId ? rows.current.get(tagId) : null;
    const container = content.current;
    if (!row || !container) return;
    if (typeof row.measureLayout === 'function')
      row.measureLayout(
        container,
        (_x, y, _w, height) => {
          scroll.current?.scrollTo({ y: Math.max(0, y + height / 2 - 240), animated: true });
        },
        () => undefined,
      );
    AccessibilityInfo.sendAccessibilityEvent(row, 'focus');
  };
  // A finished change: back to its Tag (a new one included), and the note clears itself.
  useLayoutEffect(() => {
    if (!done) return;
    reveal(done.receipt.tagId);
    openedFrom.current = null;
  }, [done]);
  // A sheet closed without a change: back to the Tag it was opened from.
  useLayoutEffect(() => {
    if (editing || selected || busy || done || !openedFrom.current) return;
    reveal(openedFrom.current);
    openedFrom.current = null;
  }, [editing, selected, busy, done]);
  // The name box takes the keyboard once its sheet is up.
  const nameEditing = editing && 'name' in editing ? `${editing.action}` : null;
  useEffect(() => {
    if (!nameEditing || !typing.current) return;
    typing.current = false;
    const focus = () => nameBox.current?.focus();
    // Android raises the keyboard only for a box focused once its sheet's window has the focus:
    // after the sheet has slid in. Coming from a Tag's options, whose sheet is still leaving,
    // the first focus can go unheard, so a box still without its keyboard asks once more.
    const first = setTimeout(focus, sheetSettles);
    const again = setTimeout(() => {
      if (Keyboard.isVisible()) return;
      nameBox.current?.blur();
      focus();
    }, 2 * sheetSettles);
    return () => {
      clearTimeout(first);
      clearTimeout(again);
    };
  }, [nameEditing]);

  const askDelete = (tag: ManagedTag) => {
    setSelected(null);
    manager.edit(tag, 'delete');
  };
  const options = (tag: ManagedTag) => {
    openedFrom.current = tag.id;
    setSelected(tag.id);
  };
  const row = (tag: ManagedTag, index: number) => (
    <View key={tag.id}>
      {index > 0 && <Divider inset={66} />}
      <ListRow
        rowRef={(view) => {
          rows.current.set(tag.id, view);
        }}
        leading={<IconTile icon="pricetag-outline" tone={tag.isArchived ? 'neutral' : 'brand'} />}
        title={tag.name}
        // Greyed as no longer offered; the row isn't dimmed, so its ⋮ keeps full contrast.
        titleTone={tag.isArchived ? 'secondary' : 'primary'}
        titleLines={3}
        meta={tag.isArchived ? 'Not offered on new Expenses' : undefined}
        highlighted={done?.receipt.tagId === tag.id}
        trailing={
          canChange ? (
            <Icon name="ellipsis-vertical" size={20} color={theme.textMuted} />
          ) : undefined
        }
        // Open while the list updates too: its options wait for the update, then act.
        onPress={canChange ? () => options(tag) : undefined}
        accessibilityLabel={
          canChange
            ? `${tag.name}, ${tag.isArchived ? 'archived. Opens Restore and Delete' : active.length > 1 ? 'active. Opens Rename, Archive and Delete' : 'active. Opens Rename'}`
            : `${tag.name}, ${tag.isArchived ? 'archived' : 'active'}`
        }
      />
    </View>
  );

  // A name typed that another Tag already has: said as it's typed, not after sending.
  const typed = editing && 'name' in editing ? editing.name.trim() : '';
  const clash =
    editing && 'name' in editing && typed
      ? (tags.find(
          (tag) =>
            tag.name.toLowerCase() === typed.toLowerCase() &&
            (editing.action === 'create' || tag.id !== editing.tagId),
        ) ?? null)
      : null;
  const taken = clash ?? (duplicate && !duplicate.isDeleted ? duplicate : null);
  const nameError = taken
    ? taken.isArchived
      ? `${taken.name} is archived. Restore it to keep its Expenses together.`
      : 'An active Tag already uses this name.'
    : undefined;
  // A sheet's own message: a refusal to review, or what went wrong sending it.
  const sheetMessage =
    message && !taken && message !== unconfirmedTagMessage && message !== notAppliedTagMessage
      ? message
      : '';
  const reviewed = sheetMessage === reviewedTagMessage || sheetMessage === reviewedTagChangeMessage;
  const sheetBanner = reviewRequired ? (
    <Banner tone="warning" title="Not saved" message={message || 'This Tag changed.'}>
      <CompactButton
        label="See the latest"
        variant="text"
        dense
        busy={busy && working === 'review' ? 'Checking…' : undefined}
        disabled={busy || offline}
        onPress={() => {
          setWorking('review');
          void manager.reviewLatest();
        }}
      />
    </Banner>
  ) : sheetMessage ? (
    <Banner tone={reviewed ? 'info' : 'error'} message={sheetMessage} />
  ) : null;
  const sending = busy && !!editing && working === 'save';
  // One sheet at a time; each draws its content only while it shows.
  const naming = !!editing && 'name' in editing;
  // Restoring needs no second step; a refused or unsent one comes back here to retry.
  const confirming =
    !!editing &&
    !archivingInstead &&
    (editing.action === 'archive' ||
      (editing.action === 'restore' && (reviewRequired || !!sheetMessage)));
  const canSave =
    canChange &&
    !busy &&
    !reviewRequired &&
    !!typed &&
    !taken &&
    !(editing?.action === 'rename' && typed === editedTag?.name);
  // Why Save can't be used yet, for the screen reader.
  const saveHint = offline
    ? 'Changing Tags needs a connection'
    : reviewRequired
      ? 'See the latest first'
      : !typed
        ? 'Enter a name first'
        : taken
          ? 'Choose a name no other Tag uses'
          : editing?.action === 'rename' && typed === editedTag?.name
            ? 'Change the name to save it'
            : undefined;
  const save = () => {
    setWorking('save');
    void manager.submit();
  };

  // The screen's own message, when no sheet is showing it.
  // A failed first read has its own banner, with Try again.
  const screenMessage =
    !editing &&
    message &&
    message !== unconfirmedTagMessage &&
    message !== notAppliedTagMessage &&
    !(message === refreshFailedTagMessage && !snapshot)
      ? message
      : '';
  const confirmed = recovery?.confirmed?.state === 'applied' ? recovery.confirmed : null;
  const confirmedNow = confirmed ? nameOf(confirmed.snapshot, confirmed.receipt.tagId) : undefined;
  const confirmedIntent = confirmed?.receipt.intent;
  const since =
    confirmed && confirmedIntent && confirmedIntent.action !== 'delete'
      ? !confirmed.snapshot.tags.some((t) => t.id === confirmed.receipt.tagId && !t.isDeleted)
        ? ' It has since been removed.'
        : 'name' in confirmedIntent && confirmedNow && confirmedNow !== confirmedIntent.name
          ? ` It’s now called ${confirmedNow}.`
          : ''
      : '';

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <TopBar
          title="Tags"
          subtitle={snapshot ? `${groupName}${SEPARATOR}${active.length} active` : groupName}
          leading={{ kind: 'close', label: 'Close Tags', onPress: close }}
        />
        <View style={{ height: progressHeight }}>
          {busy && snapshot ? <LinearProgress label="Updating Tags" /> : null}
          {busy && notSaved ? <LinearProgress label="Loading Tags" /> : null}
        </View>
        <ScrollView
          ref={scroll}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
          refreshControl={
            <RefreshControl
              refreshing={pulled}
              onRefresh={() => {
                if (busy || offline) return;
                setPulled(true);
                void manager.refresh().finally(() => setPulled(false));
              }}
              tintColor={theme.brand.main}
              colors={[theme.brand.main]}
            />
          }
        >
          <View ref={content} style={{ gap: 12 }}>
            <CompactText variant="small" tone="secondary" style={{ paddingHorizontal: 2 }}>
              Everyone in {groupName} picks from these when adding an Expense.
            </CompactText>
            {offline && snapshot && (
              <Banner
                tone="offline"
                message="You’re offline. You can see the Tags; changing them needs a connection."
              />
            )}
            {/* When the Tags shown were read, offline or as this phone's copy, as every saved
                Group screen says it: "Saved" for this phone's copy, never current (#638). */}
            {snapshot && refreshedAt !== null && (offline || saved) ? (
              <View style={{ paddingHorizontal: 2 }}>
                <ReadTime refreshedAt={refreshedAt} restored={saved} offline={offline} />
              </View>
            ) : null}
            {snapshot && !snapshot.canManage && !screenMessage && (
              <Banner
                tone="info"
                standing
                message="Only Group admins can change Tags. You can use any active Tag on your Expenses."
              />
            )}
            {unresolved && (
              <Banner
                tone="warning"
                title={`${changing(recovery.command.intent, snapshot)} isn’t confirmed`}
                message={
                  message === notAppliedTagMessage
                    ? message
                    : 'We didn’t hear back, so it may already be done. Checking changes nothing, and trying again can’t do it twice.'
                }
              >
                <CompactButton
                  label="Check again"
                  variant="text"
                  dense
                  disabled={busy || offline}
                  onPress={() => void manager.check()}
                />
                <CompactButton
                  label="Try again"
                  variant="text"
                  dense
                  disabled={busy || offline || recoveryOnly || !snapshot?.canManage}
                  onPress={() => void manager.retry()}
                />
              </Banner>
            )}
            {confirmed && confirmedIntent && (
              <Banner
                tone="info"
                standing
                title="Your change went through"
                message={`${changed(confirmedIntent, confirmed.snapshot)}.${since}`}
              >
                <CompactButton
                  label="OK"
                  variant="text"
                  dense
                  disabled={busy}
                  onPress={() => void manager.acknowledge()}
                />
              </Banner>
            )}
            {recovery?.rejected && !editing && (
              <Banner
                tone="error"
                title={`${changing(recovery.command.intent, snapshot)} didn’t happen`}
                message={recovery.rejected.message}
              >
                <CompactButton
                  label="OK"
                  variant="text"
                  dense
                  disabled={busy}
                  onPress={() => void manager.acknowledge()}
                />
              </Banner>
            )}
            {!!screenMessage && <Banner tone="error" message={screenMessage} />}
            {notSaved ? (
              <NotAvailableOffline
                compact
                message="This Group’s Tags aren’t saved on this phone. Connect to load them."
                onRetry={() => void manager.refresh()}
              />
            ) : null}
            {!snapshot && !busy && !notSaved && (
              <Banner tone="error" message="The Tags couldn’t be loaded.">
                <CompactButton
                  label="Try again"
                  variant="text"
                  dense
                  disabled={offline}
                  onPress={() => void manager.refresh()}
                />
              </Banner>
            )}

            {!notSaved && (
              <View style={{ gap: 6 }}>
                <SectionHeader
                  title={snapshot ? `Active${SEPARATOR}${active.length}` : 'Active'}
                  trailing={
                    canChange ? (
                      <CompactButton
                        label="New Tag"
                        icon="add"
                        variant="text"
                        dense
                        disabled={busy}
                        onPress={() => {
                          openedFrom.current = null;
                          typing.current = true;
                          manager.newTag();
                        }}
                      />
                    ) : undefined
                  }
                />
                <Card
                  loading={!snapshot && busy ? 'Loading Tags' : undefined}
                  skeleton={{ rows: 4, dividers: true }}
                >
                  {active.length ? (
                    active.map(row)
                  ) : snapshot ? (
                    <View style={{ padding: 14 }}>
                      <CompactText tone="secondary">
                        No active Tags. Create or restore one to use on new Expenses.
                      </CompactText>
                    </View>
                  ) : null}
                </Card>
              </View>
            )}
            {archived.length > 0 && (
              <View style={{ gap: 6 }}>
                <SectionHeader title={`Archived${SEPARATOR}${archived.length}`} />
                <Card>{archived.map(row)}</Card>
              </View>
            )}
          </View>
        </ScrollView>
        {heldNotice}
        {done && <DoneNote done={done} onDismiss={manager.dismissDone} />}
        {gone && !done ? <GoneNote name={gone} onDismiss={manager.dismissGone} /> : null}

        <BottomSheet
          visible={!!selectedTag && !editing && canChange}
          title={selectedTag?.name ?? ''}
          titleLines={3}
          subtitle={selectedTag?.isArchived ? 'Archived Tag' : 'Active Tag'}
          doneLabel="Close"
          dismissLabel={`Close ${selectedTag?.name ?? 'the Tag'}`}
          onDone={() => setSelected(null)}
        >
          {/* Its actions wait while the list updates: the sheet stays until one can act. */}
          {selectedTag ? (
            <Card>
              {selectedTag.isArchived ? (
                <>
                  <OptionRow
                    icon="arrow-undo-outline"
                    title="Restore"
                    meta="Offer it on new Expenses again"
                    disabled={busy}
                    onPress={() => {
                      setSelected(null);
                      void manager.restore(selectedTag);
                    }}
                  />
                  <Divider inset={66} />
                  <DeleteOption tag={selectedTag} busy={busy} onPress={askDelete} />
                </>
              ) : (
                <>
                  <OptionRow
                    icon="create-outline"
                    title="Rename"
                    meta="Saved Expenses show the new name"
                    disabled={busy}
                    onPress={() => {
                      setSelected(null);
                      typing.current = true;
                      manager.edit(selectedTag, 'rename');
                    }}
                  />
                  <Divider inset={66} />
                  {active.length > 1 ? (
                    <OptionRow
                      icon="archive-outline"
                      title="Archive"
                      meta="Stop offering it. Saved Expenses keep it."
                      disabled={busy}
                      onPress={() => {
                        setSelected(null);
                        manager.edit(selectedTag, 'archive');
                      }}
                    />
                  ) : (
                    <OptionRow
                      icon="archive-outline"
                      tone="neutral"
                      title="Archive"
                      meta="A Group needs one active Tag. Create or restore another Tag first."
                      accessibilityLabel="Archive, unavailable. A Group needs one active Tag. Create or restore another Tag first."
                    />
                  )}
                  <Divider inset={66} />
                  {active.length > 1 ? (
                    <DeleteOption tag={selectedTag} busy={busy} onPress={askDelete} />
                  ) : (
                    <OptionRow
                      icon="trash-outline"
                      tone="neutral"
                      title="Delete"
                      meta="Keep one active Tag. Create or restore another Tag first."
                      accessibilityLabel={`Delete ${selectedTag.name}, unavailable. Keep one active Tag. Create or restore another Tag first.`}
                    />
                  )}
                </>
              )}
            </Card>
          ) : null}
        </BottomSheet>

        <BottomSheet
          visible={naming}
          title={editing?.action === 'create' ? 'New Tag' : 'Rename Tag'}
          subtitle={editedTag ? `Currently ${editedTag.name}` : undefined}
          doneLabel="Cancel"
          dismissLabel="Close without saving"
          dismissible={!sending}
          onDone={cancelEdit}
          footer={
            !naming ? null : taken?.isArchived ? (
              <CompactButton
                label={`Restore ${taken.name}`}
                block
                busy={sending ? 'Restoring…' : undefined}
                disabled={offline || (!canChange && !reviewRequired)}
                hint={offline ? 'Changing Tags needs a connection' : undefined}
                onPress={() => {
                  setWorking('save');
                  void (clash ? manager.restore(taken) : manager.restoreDuplicate());
                }}
              />
            ) : (
              <CompactButton
                label={editing?.action === 'create' ? 'Create Tag' : 'Save name'}
                block
                busy={sending ? 'Saving…' : undefined}
                disabled={!canSave && !sending}
                hint={canSave ? undefined : saveHint}
                onPress={save}
              />
            )
          }
        >
          {naming ? sheetBanner : null}
          {editing && 'name' in editing ? (
            <View style={{ gap: 6 }}>
              <CompactText variant="caption" tone="secondary" weight="medium">
                Name
              </CompactText>
              <TagNameBox
                inputRef={nameBox}
                name={editing.name}
                editable={!busy && !offline && !!snapshot?.canManage}
                invalid={!!nameError}
                onChangeText={manager.enter}
                onSubmit={() => {
                  if (canSave) save();
                }}
              />
              <NameNote
                error={nameError}
                hint={
                  editing.action === 'create'
                    ? 'Members can pick it on new Expenses'
                    : 'Saved Expenses show the new name'
                }
                length={editing.name.length}
              />
            </View>
          ) : null}
        </BottomSheet>

        <BottomSheet
          visible={confirming}
          title={editing?.action === 'restore' ? 'Restore this Tag?' : 'Archive this Tag?'}
          doneLabel="Cancel"
          dismissLabel="Close without changing it"
          dismissible={!sending}
          onDone={cancelEdit}
          footer={
            confirming && (
              <CompactButton
                label={editing?.action === 'restore' ? 'Restore Tag' : 'Archive Tag'}
                block
                busy={
                  sending
                    ? editing?.action === 'restore'
                      ? 'Restoring…'
                      : 'Archiving…'
                    : undefined
                }
                disabled={!canChange || reviewRequired}
                hint={
                  offline
                    ? 'Changing Tags needs a connection'
                    : reviewRequired
                      ? 'See the latest first'
                      : undefined
                }
                onPress={save}
              />
            )
          }
        >
          {confirming ? sheetBanner : null}
          {confirming && editedTag ? (
            <CompactText variant="heading">{editedTag.name}</CompactText>
          ) : null}
          {!confirming ? null : editing?.action === 'archive' ? (
            <>
              {archiveEffects.map((effect) => (
                <View
                  key={effect.icon}
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      backgroundColor: theme.surfaceMuted,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name={effect.icon} size={18} color={theme.textSecondary} />
                  </View>
                  <CompactText style={{ flex: 1, paddingTop: 5 }}>{effect.text}</CompactText>
                </View>
              ))}
              <CompactText variant="small" tone="secondary">
                You can restore it from Archived at any time.
              </CompactText>
            </>
          ) : (
            <CompactText>Members can pick it on new Expenses again.</CompactText>
          )}
        </BottomSheet>
        <BottomSheet
          visible={deletingTag}
          title={`Delete ${deleteName}?`}
          titleLines={3}
          doneLabel={refused ? 'Close' : 'Cancel'}
          dismissLabel={`${refused ? 'Close' : 'Cancel'}, keeping ${deleteName}`}
          dismissible={!sending && !archivingInstead}
          onDone={cancelEdit}
          footer={
            !deletingTag ? null : refused ? (
              editedTag && !editedTag.isArchived ? (
                <CompactButton
                  label="Archive it instead"
                  icon="archive-outline"
                  variant="tonal"
                  block
                  busy={archivingInstead ? 'Archiving…' : undefined}
                  disabled={busy || offline || !snapshot?.canManage}
                  hint={offline ? 'Changing Tags needs a connection' : undefined}
                  accessibilityLabel={`Archive ${deleteName} instead`}
                  onPress={() => {
                    setWorking('instead');
                    void manager.archiveInstead();
                  }}
                />
              ) : (
                <CompactButton
                  label="OK"
                  variant="tonal"
                  block
                  disabled={busy}
                  onPress={cancelEdit}
                />
              )
            ) : (
              <CompactButton
                label="Delete Tag"
                icon="trash-outline"
                destructive
                block
                busy={sending ? 'Deleting…' : undefined}
                disabled={!canChange || reviewRequired || lastActive}
                hint={
                  offline
                    ? 'Changing Tags needs a connection'
                    : reviewRequired
                      ? 'See the latest first'
                      : lastActive
                        ? 'Keep one active Tag. Create or restore another Tag first.'
                        : undefined
                }
                accessibilityLabel={`Delete ${deleteName}`}
                onPress={save}
              />
            )
          }
        >
          {!deletingTag ? null : refused ? (
            <>
              {refusedMessage ? <Banner tone="error" message={refusedMessage} /> : null}
              {editedTag?.isArchived ? (
                <CompactText>{`${deleteName} is already archived, so it isn’t offered on new Expenses.`}</CompactText>
              ) : null}
            </>
          ) : (
            <>
              {sheetBanner}
              <CompactText>{`${deleteName} will be removed from ${groupName}. This can’t be undone.`}</CompactText>
            </>
          )}
        </BottomSheet>
        {/* After the name's sheet, so it opens over it. */}
        {confirmation}
      </SafeAreaView>
    </Modal>
  );
}
