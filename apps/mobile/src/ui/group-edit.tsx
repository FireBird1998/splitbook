import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GROUP_THEME_LIST, getGroupTheme } from '@splitbook/shared/group-themes';
import type { GroupCategory } from '@splitbook/shared/types';
import {
  DESCRIPTION_LIMIT,
  NAME_LIMIT,
  groupEditChanged,
  groupEditErrors,
  type GroupEditFields,
  type GroupEditState,
} from '../data/group-edit';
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
  TopBar,
  radius,
  useLargeText,
  useTap,
} from './compact';
import { DateSheet } from './date-sheet';
import { spellDayKey } from './day-format';
import { FieldError } from './group-workflows';
import { Icon, type IconName } from './primitives';
import { fonts, useTheme } from './theme';

/** Each Theme's icon, as Group details shows it. */
export const themeIcons: Record<GroupCategory, IconName> = {
  trip: 'airplane-outline',
  home: 'home-outline',
  couple: 'heart-outline',
  work: 'briefcase-outline',
  other: 'layers-outline',
};

/** What each Theme brings, as the Theme sheet says it (RelAEditGroup board 5). */
const themeMeta: Record<GroupCategory, string> = {
  trip: 'Dates, Trip days and a Trip summary',
  home: 'Expenses shown by Month',
  couple: 'Two people sharing costs',
  work: 'Costs shared with colleagues',
  other: 'No extras',
};

export const groupEditNeedsConnection = 'Changing Group details needs a connection.';

/** A label, its box and, under it, its problem on the left and the count on the right. */
function CountedField({
  label,
  value,
  limit,
  error,
  multiline = false,
  editable,
  onChange,
}: {
  label: string;
  value: string;
  limit: number;
  error?: string;
  multiline?: boolean;
  editable: boolean;
  onChange: (value: string) => void;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const count = `${value.length}/${limit}`;
  return (
    <View style={{ gap: 6 }}>
      <CompactText variant="small" weight="semibold" tone="secondary" accessible={false}>
        {label}
      </CompactText>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        maxLength={limit}
        multiline={multiline}
        editable={editable}
        autoCapitalize="sentences"
        accessibilityLabel={label}
        accessibilityHint={`${error ? `${error} ` : ''}${value.length} of ${limit} characters.`}
        selectionColor={theme.brand.main}
        placeholderTextColor={theme.textSecondary}
        style={[
          {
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
          },
          multiline && { minHeight: 96, textAlignVertical: 'top' },
        ]}
      />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <FieldError message={error} />
        </View>
        <CompactText
          variant="caption"
          tone={error ? 'negative' : 'secondary'}
          accessible={false}
          importantForAccessibility="no"
        >
          {count}
        </CompactText>
      </View>
    </View>
  );
}

/** A field that opens a choice, such as the Theme sheet or a date, showing what is chosen. */
function PickField({
  label,
  value,
  icon,
  error,
  disabled,
  hint,
  onPress,
}: {
  label: string;
  value: string;
  icon?: IconName;
  error?: boolean;
  disabled: boolean;
  hint: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const tap = useTap();
  return (
    <View style={{ gap: 6, flex: 1, minWidth: 0 }}>
      <CompactText variant="small" weight="semibold" tone="secondary" accessible={false}>
        {label}
      </CompactText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        accessibilityHint={hint}
        accessibilityState={{ disabled }}
        disabled={disabled}
        {...tap.on(onPress)}
        style={({ pressed }) => ({
          minHeight: 52,
          paddingLeft: 14,
          paddingRight: 8,
          borderRadius: radius.tile,
          borderWidth: error ? 2 : 1,
          borderColor: error ? theme.status.negative : theme.borderStrong,
          backgroundColor: pressed && !tap.dragged ? theme.surfaceMuted : theme.surface,
          opacity: disabled ? 0.65 : 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        })}
      >
        {icon ? <Icon name={icon} size={20} color={theme.brand.main} /> : null}
        <CompactText style={{ flex: 1, minWidth: 0 }}>{value}</CompactText>
        <Icon name="chevron-forward-outline" size={20} color={theme.textMuted} />
      </Pressable>
    </View>
  );
}

/** "12 Dec 2026", or that it isn't set. */
const spelled = (day: string) => (day ? spellDayKey(day, { year: true }) : 'Not set');

/**
 * Edit Group details (#1305, board RelAEditGroup): Name, Description, Theme and, for a Trip, its
 * dates. Save sits in the bottom bar, off until something changed and while saving; problems are
 * said at their field. Back with unsaved edits asks first. Offline the edits stay and Save waits
 * for a connection; nothing is sent on its own.
 */
export function GroupEditScreen({
  groupName,
  state,
  offline,
  onChange,
  onSave,
  onClose,
  onKeepEditing,
  onDiscard,
}: {
  /** The Group's name as Members shows it. */
  groupName: string;
  state: GroupEditState;
  offline: boolean;
  onChange: (change: Partial<GroupEditFields>) => void;
  onSave: () => void;
  /** Back and the arrow: asks first when there are unsaved edits. */
  onClose: () => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const theme = useTheme();
  const large = useLargeText();
  const [choosing, setChoosing] = useState<'theme' | 'startDate' | 'endDate' | null>(null);
  const draft = state.draft;
  if (state.status === 'closed' || !draft) return null;
  const saving = state.status === 'saving';
  const refused = state.status === 'refused';
  const locked = saving || refused;
  const local = groupEditErrors(draft);
  const errors = { ...local, ...state.serverErrors };
  const changed = groupEditChanged(state);
  const valid = Object.keys(local).length === 0;
  const trip = draft.category === 'trip';
  const theme0 = getGroupTheme(draft.category);
  const datesError = errors.endDate ?? errors.startDate;
  const choose = (change: Partial<GroupEditFields>) => {
    onChange(change);
    setChoosing(null);
  };
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <TopBar
          title="Edit Group"
          subtitle={groupName}
          leading={{ kind: 'back', label: 'Back to Members and details', onPress: onClose }}
        />
        <View style={{ height: 4 }}>
          {saving ? <LinearProgress label="Saving Group details" /> : null}
        </View>
        {/* The keyboard leaves room for what's typed: the fields and Save shrink above it. */}
        <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
          <ScrollView
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 16 }}
          >
            {state.message ? (
              <Banner tone={refused ? 'warning' : 'error'} message={state.message} />
            ) : null}
            <CountedField
              label="Name"
              value={draft.name}
              limit={NAME_LIMIT}
              error={errors.name}
              editable={!locked}
              onChange={(name) => onChange({ name })}
            />
            <CountedField
              label="Description"
              value={draft.description}
              limit={DESCRIPTION_LIMIT}
              error={errors.description}
              multiline
              editable={!locked}
              onChange={(description) => onChange({ description })}
            />
            <View style={{ flexDirection: 'row' }}>
              <PickField
                label="Theme"
                value={theme0.label}
                icon={themeIcons[draft.category]}
                disabled={locked}
                hint="Opens the Themes"
                onPress={() => setChoosing('theme')}
              />
            </View>
            {trip ? (
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: large ? 'column' : 'row', gap: 10 }}>
                  <PickField
                    label="Trip starts"
                    value={spelled(draft.startDate)}
                    error={!!errors.startDate}
                    disabled={locked}
                    hint="Opens a calendar"
                    onPress={() => setChoosing('startDate')}
                  />
                  <PickField
                    label="Trip ends"
                    value={spelled(draft.endDate)}
                    error={!!errors.endDate}
                    disabled={locked}
                    hint="Opens a calendar"
                    onPress={() => setChoosing('endDate')}
                  />
                </View>
                {datesError ? (
                  <FieldError message={datesError} />
                ) : (
                  <CompactText variant="small" tone="secondary">
                    Trip days follow these dates.
                  </CompactText>
                )}
              </View>
            ) : null}
          </ScrollView>
          <View
            style={{
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: 16,
              gap: 8,
              borderTopWidth: 1,
              borderColor: theme.border,
              backgroundColor: theme.surface,
            }}
          >
            {offline && !refused ? (
              <CompactText variant="small" tone="secondary" style={{ textAlign: 'center' }}>
                {groupEditNeedsConnection}
              </CompactText>
            ) : null}
            <CompactButton
              block
              label="Save changes"
              busy={saving ? 'Saving…' : undefined}
              disabled={!changed || !valid || locked || offline}
              hint={offline ? groupEditNeedsConnection : undefined}
              onPress={onSave}
            />
          </View>
        </KeyboardAvoidingView>
        <BottomSheet
          visible={choosing === 'theme'}
          title="Theme"
          doneLabel="Close"
          dismissLabel="Close the Themes, keeping this one"
          onDone={() => setChoosing(null)}
        >
          <Card>
            {GROUP_THEME_LIST.map((option, index) => {
              const chosen = option.id === draft.category;
              return (
                <View key={option.id}>
                  {index > 0 ? <Divider inset={66} /> : null}
                  <ListRow
                    leading={<IconTile icon={themeIcons[option.id]} />}
                    title={option.label}
                    meta={themeMeta[option.id]}
                    metaLines={3}
                    trailing={
                      chosen ? (
                        <Icon name="checkmark" size={22} color={theme.brand.main} />
                      ) : undefined
                    }
                    accessibilityLabel={`${option.label}, ${themeMeta[option.id]}${
                      chosen ? ', chosen' : ''
                    }`}
                    onPress={() => choose({ category: option.id })}
                  />
                </View>
              );
            })}
          </Card>
        </BottomSheet>
        <DateSheet
          visible={choosing === 'startDate' || choosing === 'endDate'}
          title={choosing === 'endDate' ? 'Trip ends' : 'Trip starts'}
          value={choosing === 'endDate' ? draft.endDate : draft.startDate}
          locked={locked}
          onChange={(day) =>
            onChange(choosing === 'endDate' ? { endDate: day } : { startDate: day })
          }
          onDone={() => setChoosing(null)}
        />
        <BottomSheet
          visible={state.status === 'discard'}
          title="Discard your changes?"
          doneLabel="Close"
          dismissLabel="Close, keeping your changes"
          onDone={onKeepEditing}
          footer={
            <>
              <CompactButton label="Keep editing" variant="tonal" block onPress={onKeepEditing} />
              <CompactButton
                label="Discard"
                variant="tonal"
                destructive
                block
                onPress={onDiscard}
              />
            </>
          }
        >
          <CompactText>Your changes to {groupName} haven’t been saved.</CompactText>
        </BottomSheet>
      </SafeAreaView>
    </Modal>
  );
}
