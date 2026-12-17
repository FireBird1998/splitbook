import type { GroupCategory } from '@splitbook/shared/types';
import { updateGroupSchema } from '@splitbook/shared/validators/group';
import type { MobileGroup } from './types';

/**
 * Edit Group details (#1305): what an admin can change on Android, as the edit screen holds it.
 * Dates are `YYYY-MM-DD`, or empty for none; only a Trip shows them.
 */
export interface GroupEditFields {
  name: string;
  description: string;
  category: GroupCategory;
  startDate: string;
  endDate: string;
}
export type GroupEditField = 'name' | 'description' | 'startDate' | 'endDate';
export type GroupEditErrors = Partial<Record<GroupEditField, string>>;

/**
 * The edit screen over Members and Group details (#1305). 'discard' asks before unsaved edits are
 * thrown away; 'saving' while the server is asked, sent once; 'refused' once nothing more can be
 * sent, such as after losing the admin role; 'error' keeps the edits after a failure, to try
 * again only when the admin asks. `done` is Members' Snackbar after a save, kept once closed.
 */
export interface GroupEditState {
  groupId: string | null;
  status: 'closed' | 'editing' | 'discard' | 'saving' | 'refused' | 'error';
  /** The Group's details as the screen opened on them: what a change is measured against. */
  saved: GroupEditFields | null;
  draft: GroupEditFields | null;
  message: string | null;
  /** The server's refusal of a field, at that field, until it is changed. */
  serverErrors: GroupEditErrors;
  done: string | null;
}

/** Nothing open; `done` is the Snackbar a save leaves on its Group's Members page. */
export const closedGroupEdit = (
  done: string | null = null,
  groupId: string | null = null,
): GroupEditState => ({
  groupId: done ? groupId : null,
  status: 'closed',
  saved: null,
  draft: null,
  message: null,
  serverErrors: {},
  done,
});

/** A Group's date, stored at midnight UTC, as its day key; empty for none. */
const dayKey = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : '');

export const groupEditFields = (group: MobileGroup): GroupEditFields => ({
  name: group.name,
  description: group.description ?? '',
  category: group.category,
  startDate: dayKey(group.startDate),
  endDate: dayKey(group.endDate),
});

export const NAME_LIMIT = 100;
export const DESCRIPTION_LIMIT = 500;
export const groupEditWords = {
  nameEmpty: 'Enter a name.',
  nameLong: `Keep the name to ${NAME_LIMIT} characters or fewer.`,
  descriptionLong: `Keep the description to ${DESCRIPTION_LIMIT} characters or fewer.`,
  endBeforeStart: 'The end date can’t be before the start date.',
  invalidDate: 'Choose a real date.',
} as const;

/** The Trip's dates count only while the Theme is Trip: the screen shows them only then. */
const showsDates = (fields: GroupEditFields) => fields.category === 'trip';

/**
 * Only what changed, as the server takes it (`updateGroupSchema`): a trimmed name and description,
 * the Theme, and a Trip's dates. Main currency and extra currencies are never sent from here.
 */
export function groupEditChanges(saved: GroupEditFields, draft: GroupEditFields) {
  const changes: {
    name?: string;
    description?: string;
    category?: GroupCategory;
    startDate?: string | null;
    endDate?: string | null;
  } = {};
  const name = draft.name.trim(),
    description = draft.description.trim();
  if (name !== saved.name.trim()) changes.name = name;
  if (description !== saved.description.trim()) changes.description = description;
  if (draft.category !== saved.category) changes.category = draft.category;
  if (showsDates(draft)) {
    if (draft.startDate !== saved.startDate) changes.startDate = draft.startDate || null;
    if (draft.endDate !== saved.endDate) changes.endDate = draft.endDate || null;
  }
  return changes;
}

export const groupEditChanged = (state: Pick<GroupEditState, 'saved' | 'draft'>) =>
  !!state.saved &&
  !!state.draft &&
  Object.keys(groupEditChanges(state.saved, state.draft)).length > 0;

/**
 * The server's limits, checked on the whole draft with its own schema so no rule is written twice:
 * name 1 to 100 characters, description up to 500, and an end date not before the start date.
 * Each problem is said at its field in Android's words.
 */
export function groupEditErrors(draft: GroupEditFields): GroupEditErrors {
  const errors: GroupEditErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = groupEditWords.nameEmpty;
  const dates = showsDates(draft);
  const checked = updateGroupSchema.safeParse({
    ...(name ? { name } : {}),
    description: draft.description.trim(),
    ...(dates ? { startDate: draft.startDate || null, endDate: draft.endDate || null } : {}),
  });
  if (checked.success) return errors;
  for (const issue of checked.error.issues) {
    const field = issue.path[0];
    if (field === 'name') errors.name ??= groupEditWords.nameLong;
    else if (field === 'description') errors.description ??= groupEditWords.descriptionLong;
    else if (field === 'startDate') errors.startDate ??= groupEditWords.invalidDate;
    else if (field === 'endDate')
      errors.endDate ??=
        issue.code === 'custom' && draft.startDate && draft.endDate
          ? groupEditWords.endBeforeStart
          : groupEditWords.invalidDate;
  }
  return errors;
}

/** Whether the Group read now shows every change sent, as a save whose reply was lost may have made. */
export function groupEditShown(group: MobileGroup, sent: ReturnType<typeof groupEditChanges>) {
  const now = groupEditFields(group);
  return (
    (sent.name === undefined || now.name === sent.name) &&
    (sent.description === undefined || now.description === sent.description) &&
    (sent.category === undefined || now.category === sent.category) &&
    (sent.startDate === undefined || now.startDate === (sent.startDate ?? '')) &&
    (sent.endDate === undefined || now.endDate === (sent.endDate ?? ''))
  );
}

/** A server refusal of fields (422), each at its field in Android's words. */
export function groupEditServerErrors(details: unknown, draft: GroupEditFields): GroupEditErrors {
  const errors: GroupEditErrors = {};
  if (!Array.isArray(details)) return errors;
  const local = groupEditErrors(draft);
  for (const detail of details) {
    const field = (detail as { path?: unknown[] } | null)?.path?.[0];
    if (field === 'name') errors.name = local.name ?? groupEditWords.nameLong;
    else if (field === 'description')
      errors.description = local.description ?? groupEditWords.descriptionLong;
    else if (field === 'startDate')
      errors.startDate = local.startDate ?? groupEditWords.invalidDate;
    else if (field === 'endDate') errors.endDate = local.endDate ?? groupEditWords.endBeforeStart;
  }
  return errors;
}
