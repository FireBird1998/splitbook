import {
  tagSnapshotSchema,
  isDefinitiveTagRejection,
  type ManagedTag,
  type TagActionResult,
  type TagSnapshot,
} from '@splitbook/shared/tag-management';
import type { tagManagement, MobileTagIntent, TagRead, TagRecovery } from './tag-management';
import { RequestError, Superseded } from './transport';

/**
 * Delete a Tag (#1310), a step of its own: asked first ('confirm'), sent once ('deleting'). The
 * server's in-use refusal leaves nothing to send and offers Archive ('refused'); a Tag that
 * changed meanwhile, or the last active one, is reviewed as other changes are ('review'); a lost
 * reply waits for Check again or Try again ('uncertain'). Each ends 'closed', as leaving does.
 */
export type TagDeletion = 'closed' | 'confirm' | 'deleting' | 'refused' | 'review' | 'uncertain';

export interface TagManagerState {
  groupId: string | null;
  snapshot: TagSnapshot | null;
  /**
   * When the Tags shown were read: by the server, or this phone's saved copy (`saved`), which is
   * never presented as current (#638). Null until a read answers.
   */
  refreshedAt: number | null;
  saved: boolean;
  /** Splitbook couldn't be reached, and this phone keeps no copy of the Tags (#638). */
  unsaved: boolean;
  recovery: TagRecovery | null;
  result: TagActionResult | null;
  edit: MobileTagIntent | null;
  originalName: string;
  duplicate: ManagedTag | null;
  reviewRequired: boolean;
  busy: boolean;
  message: string;
  /**
   * A change the member just made on this screen, confirmed: its recovery copy is already gone,
   * so nothing waits for them to dismiss it. An earlier action, found or checked, stays in
   * `recovery` until they do.
   */
  done: Extract<TagActionResult, { state: 'applied' }> | null;
  /** Where Delete a Tag stands (#1310). */
  deletion: TagDeletion;
  /** A Tag this member went to delete that someone had already deleted: it's gone, as asked. */
  gone: string | null;
}
/** Said when a sent change got no reply: it may have happened, so the member checks first. */
export const unconfirmedTagMessage =
  'We didn’t hear back, so it may already be done. Check again before trying again.';
/** Said once a refused change's Tag is read again: the member's typing is kept. */
export const reviewedTagMessage =
  'Updated to the latest. Your name is kept; save it when you’re ready.';
/** Said once a refused Archive or Restore is read again: there was nothing typed to keep. */
export const reviewedTagChangeMessage = 'Updated to the latest. Try again when you’re ready.';
/** Said when a check finds the change hasn't happened: trying again is what makes it. */
export const notAppliedTagMessage =
  'It hasn’t happened yet. Checking changed nothing; Try again to make the change.';
/** Said when reading the Tags failed: a read changes nothing, so nothing is left to check. */
export const refreshFailedTagMessage = 'Couldn’t refresh the Tags. Pull down to try again.';
/**
 * Said when the Tags shown couldn't be read again, Splitbook out of reach, and this phone no
 * longer keeps a copy of them: true of what stays on screen, as other screens say it (#638).
 */
export const notKeptTagMessage =
  'Couldn’t refresh the Tags, and this phone no longer keeps a copy of them.';
/** Splitbook couldn't be reached, and this phone had no saved copy of the Tags to answer with. */
const unreachable = (error: unknown) =>
  error instanceof RequestError && error.code === 'OFFLINE_UNAVAILABLE';

/** A read of the Tags that failed, told apart from a change whose reply was lost. */
class TagReadFailed extends Error {
  constructor(readonly reason: unknown) {
    super(refreshFailedTagMessage);
  }
}
export const emptyTagManager = (): TagManagerState => ({
  groupId: null,
  snapshot: null,
  refreshedAt: null,
  saved: false,
  unsaved: false,
  recovery: null,
  result: null,
  edit: null,
  originalName: '',
  duplicate: null,
  reviewRequired: false,
  busy: false,
  message: '',
  done: null,
  deletion: 'closed',
  gone: null,
});

const nameOf = (snapshot: TagSnapshot | null, tagId: string) =>
  snapshot?.tags.find((tag) => tag.id === tagId)?.name;

/** A view of controller-owned reads and durable action recovery; closure drops late UI replies. */
export function tagManager({
  client,
  groupId,
  read,
  publish,
  current,
}: {
  client(): ReturnType<typeof tagManagement> & {
    watch(shown: (read: TagRead) => void, error: (error: unknown) => void): () => void;
  };
  groupId: string;
  read(): TagManagerState;
  publish(value: TagManagerState): void;
  current(): boolean;
}) {
  let mounted = false;
  const update = (patch: Partial<TagManagerState>) => {
    if (mounted && current()) publish({ ...read(), ...patch });
  };
  const permitted = () => !!read().snapshot?.canManage && !read().busy;
  const recover = async () => {
    const recovery = await client().recovery();
    update({ recovery });
    return recovery;
  };
  /** The Tags a read answered, from the server or this phone's saved copy, with their time. */
  const shown = ({ snapshot, refreshedAt, saved }: TagRead) =>
    update({ snapshot, refreshedAt, saved, unsaved: false });
  /** Tags the server sent with a change's outcome: read now, never this phone's copy. */
  const served = (snapshot: TagSnapshot) => ({
    snapshot,
    refreshedAt: Date.now(),
    saved: false,
    unsaved: false,
  });
  const refresh = async () => {
    let answer: TagRead;
    try {
      answer = await client().read();
    } catch (error) {
      throw error instanceof Superseded ? error : new TagReadFailed(error);
    }
    shown(answer);
  };
  const failure = (error: unknown) => {
    if (error instanceof Superseded) return;
    if (error instanceof TagReadFailed) {
      const reason = error.reason;
      // Out of reach, with no copy here: nothing failed to load, the phone keeps none (#638).
      if (unreachable(reason) && !read().snapshot) {
        update({ unsaved: true, message: '' });
        return;
      }
      // Any other failure is the server's or the answer's, not about what this phone keeps.
      update({
        unsaved: false,
        message: unreachable(reason)
          ? notKeptTagMessage
          : reason instanceof RequestError && reason.serverMessage
            ? reason.serverMessage
            : refreshFailedTagMessage,
      });
      return;
    }
    const parsed =
      error instanceof RequestError
        ? tagSnapshotSchema.safeParse(Object(error.details).snapshot)
        : null;
    const edit = read().edit;
    const duplicate =
      parsed?.success && edit && 'name' in edit
        ? (parsed.data.tags.find(
            (tag) =>
              !tag.isDeleted &&
              tag.name.toLowerCase() === edit.name.trim().toLowerCase() &&
              (edit.action === 'create' || tag.id !== edit.tagId),
          ) ?? null)
        : null;
    update({
      ...(parsed?.success ? { ...served(parsed.data), duplicate } : {}),
      ...(error instanceof RequestError &&
      ['TAG_ADMIN_REQUIRED', 'TAG_PERMISSION_UNCONFIRMED'].includes(error.code ?? '')
        ? { snapshot: read().snapshot ? { ...read().snapshot!, canManage: false } : null }
        : {}),
      // The in-use refusal leaves nothing to review: Delete offers Archive instead (#1310).
      reviewRequired:
        (error instanceof RequestError &&
          isDefinitiveTagRejection(error.status, error.code) &&
          read().deletion !== 'refused') ||
        read().reviewRequired,
      message:
        error instanceof RequestError
          ? ['TAG_ADMIN_REQUIRED', 'TAG_PERMISSION_UNCONFIRMED'].includes(error.code ?? '')
            ? error.message
            : (error.serverMessage ?? unconfirmedTagMessage)
          : error instanceof Error && !('issues' in error)
            ? error.message
            : unconfirmedTagMessage,
    });
  };
  const run = async (work: () => Promise<void>) => {
    if (!mounted || !current() || read().busy) return;
    update({ busy: true, message: '' });
    try {
      await work();
    } catch (error) {
      failure(error);
    } finally {
      try {
        await recover();
      } catch (error) {
        failure(error);
      }
      update({ busy: false });
    }
  };
  const showResult = (result: TagActionResult) => {
    update({
      result,
      ...served(result.snapshot),
      ...(result.state === 'applied' ? { edit: null, reviewRequired: false, duplicate: null } : {}),
      message: result.state === 'not-applied' ? notAppliedTagMessage : '',
    });
  };
  /**
   * A change made here and confirmed: its recovery copy goes, and a short note says so. A reply
   * that comes after the screen closed keeps the copy, so the next visit shows the outcome.
   */
  const finish = async (result: TagActionResult) => {
    showResult(result);
    if (result.state !== 'applied' || !mounted || !current()) return;
    await client().acknowledge();
    update({ recovery: null, result: null, done: result });
  };
  const setEdit = (edit: MobileTagIntent) => {
    if (!permitted() || read().recovery) return;
    update({
      edit,
      originalName: 'name' in edit ? edit.name : '',
      duplicate: null,
      reviewRequired: false,
      result: null,
      message: '',
      done: null,
      gone: null,
      deletion: edit.action === 'delete' ? 'confirm' : 'closed',
    });
  };
  /**
   * Where a Delete that didn't go through leaves it (#1310). A Tag already deleted elsewhere is
   * gone, as asked: its refusal is let go and the Tags shown are the server's. In use, Archive is
   * offered; any other refusal is reviewed. A change sent without a reply waits to be checked;
   * one that was never sent goes back to its confirm.
   */
  const deleteFailed = async (error: unknown, tagId: string, name: string | undefined) => {
    if (error instanceof RequestError && isDefinitiveTagRejection(error.status, error.code)) {
      const parsed = tagSnapshotSchema.safeParse(Object(error.details).snapshot);
      if (
        error.code === 'TAG_CHANGED' &&
        parsed.success &&
        !parsed.data.tags.some((tag) => tag.id === tagId && !tag.isDeleted)
      ) {
        await client().acknowledge();
        update({
          ...served(parsed.data),
          recovery: null,
          result: null,
          edit: null,
          duplicate: null,
          reviewRequired: false,
          message: '',
          deletion: 'closed',
          gone: name ?? 'The Tag',
        });
        return true;
      }
      update({ deletion: error.code === 'TAG_IN_USE' ? 'refused' : 'review' });
      return false;
    }
    let unresolved = false;
    try {
      const record = await client().recovery();
      unresolved = !!record && !record.confirmed && !record.rejected;
    } catch {
      unresolved = true;
    }
    update({ deletion: unresolved ? 'uncertain' : 'confirm' });
    return false;
  };
  /**
   * Sends a Delete, or its exact retry, and settles where it leaves the member: a Delete made here
   * ends in its short note; a retried one shows its outcome as any retried change does.
   */
  const sendDelete = async (
    send: () => Promise<TagActionResult>,
    settle: (result: TagActionResult) => unknown = finish,
  ) => {
    const edit = read().recovery?.command.intent ?? read().edit;
    if (!edit || edit.action !== 'delete') return settle(await send());
    const name = nameOf(read().snapshot, edit.tagId);
    update({ deletion: 'deleting', gone: null });
    let result: TagActionResult;
    try {
      result = await send();
    } catch (error) {
      if (await deleteFailed(error, edit.tagId, name)) return;
      throw error;
    }
    await settle(result);
    update({ deletion: 'closed' });
  };
  const submit = () =>
    run(async () => {
      const { edit, snapshot, reviewRequired } = read();
      if (!edit || !snapshot?.canManage || reviewRequired || read().recovery) return;
      if ('name' in edit) {
        if (!edit.name.trim() || edit.name.trim().length > 50)
          throw new Error('Enter a Tag name with 1–50 characters.');
        const duplicate = snapshot.tags.find(
          (tag) =>
            !tag.isDeleted &&
            tag.name.toLowerCase() === edit.name.trim().toLowerCase() &&
            (edit.action === 'create' || tag.id !== edit.tagId),
        );
        if (duplicate) {
          update({
            duplicate,
            message: duplicate.isArchived
              ? 'This name belongs to an Archived Tag. Restore that Tag to keep its history.'
              : 'An active Tag already uses this name. Choose another name.',
          });
          return;
        }
      }
      await sendDelete(() => client().submit(edit));
      await refresh();
    });
  return {
    open() {
      mounted = true;
      publish({ ...emptyTagManager(), groupId });
      let stop: (() => void) | undefined;
      void run(async () => {
        stop = client().watch(shown, (error) =>
          failure(error instanceof Superseded ? error : new TagReadFailed(error)),
        );
        const recovery = await recover();
        if (recovery?.confirmed) update({ result: recovery.confirmed });
        // A Delete sent on an earlier visit, its outcome unknown, waits to be checked (#1310).
        if (
          recovery?.command.intent.action === 'delete' &&
          !recovery.confirmed &&
          !recovery.rejected
        )
          update({ edit: recovery.command.intent, deletion: 'uncertain' });
        if (recovery?.rejected && recovery.command.intent.action !== 'delete')
          update({
            edit: recovery.command.intent,
            originalName: '',
            reviewRequired: true,
            message: recovery.rejected.message,
          });
        await refresh();
      });
      return () => {
        mounted = false;
        stop?.();
      };
    },
    refresh: () => run(refresh),
    newTag: () => setEdit({ action: 'create', name: '' }),
    /** An archived Tag back in use: nothing to confirm or type, so it goes straight away. */
    restore(tag: ManagedTag) {
      if (tag.isDeleted || !tag.isArchived || !permitted() || read().recovery) return;
      setEdit({ action: 'restore', tagId: tag.id, expectedRevision: tag.revision });
      return submit();
    },
    dismissDone: () => update({ done: null }),
    dismissGone: () => update({ gone: null }),
    edit(tag: ManagedTag, action: 'rename' | 'archive' | 'restore' | 'delete') {
      if (tag.isDeleted) return;
      setEdit(
        action === 'rename'
          ? { action, tagId: tag.id, expectedRevision: tag.revision, name: tag.name }
          : { action, tagId: tag.id, expectedRevision: tag.revision },
      );
    },
    enter(name: string) {
      const edit = read().edit;
      if (!read().busy && edit && 'name' in edit && (!read().recovery || read().recovery?.rejected))
        update({ edit: { ...edit, name }, duplicate: null });
    },
    dirty() {
      const edit = read().edit;
      return !!(
        edit &&
        'name' in edit &&
        edit.name !== read().originalName &&
        (!read().recovery || read().recovery?.rejected)
      );
    },
    cancelEdit() {
      if (!read().busy && !read().recovery)
        update({
          edit: null,
          duplicate: null,
          reviewRequired: false,
          message: '',
          deletion: 'closed',
        });
    },
    submit,
    check: () =>
      run(async () => {
        const result = await client().check();
        showResult(result);
        // A Delete is made once its receipt is found; until then it waits as it was (#1310).
        if (result.state === 'applied' && read().deletion === 'uncertain')
          update({ deletion: 'closed' });
        await refresh();
      }),
    retry: () =>
      run(async () => {
        if (read().recovery?.command.intent.action === 'delete') {
          await sendDelete(() => client().retry(), showResult);
          await refresh();
          return;
        }
        showResult(await client().retry());
        await refresh();
      }),
    acknowledge: () =>
      run(async () => {
        await client().acknowledge();
        update({
          recovery: null,
          result: null,
          edit: null,
          reviewRequired: false,
          duplicate: null,
          deletion: 'closed',
        });
        await refresh();
      }),
    reviewLatest: () =>
      run(async () => {
        await refresh();
        const edit = read().edit;
        if (!edit || !read().snapshot?.canManage) return;
        if (edit.action !== 'create') {
          const tag = read().snapshot!.tags.find((tag) => tag.id === edit.tagId && !tag.isDeleted);
          // Deleted meanwhile: what the member asked for is done (#1310).
          if (!tag && edit.action === 'delete') {
            await client().acknowledge();
            update({
              recovery: null,
              edit: null,
              reviewRequired: false,
              message: '',
              deletion: 'closed',
              gone: nameOf(read().snapshot, edit.tagId) ?? 'The Tag',
            });
            return;
          }
          if (!tag)
            throw new Error(
              'name' in edit
                ? 'This Tag is no longer available. Your entered name is kept.'
                : 'This Tag is no longer available.',
            );
          update({ edit: { ...edit, expectedRevision: tag.revision } });
        }
        await client().acknowledge();
        update({
          recovery: null,
          reviewRequired: false,
          message: 'name' in edit ? reviewedTagMessage : reviewedTagChangeMessage,
          ...(edit.action === 'delete' ? { deletion: 'confirm' as const } : {}),
        });
      }),
    /**
     * The in-use refusal's way forward (#1310): Archive the Tag instead, as the member's own one
     * tap, sent once. What follows is what Archive shows. An archived Tag offers nothing here.
     */
    archiveInstead: () =>
      run(async () => {
        const edit = read().edit;
        if (read().deletion !== 'refused' || !edit || edit.action !== 'delete') return;
        const tag = read().snapshot?.tags.find((tag) => tag.id === edit.tagId && !tag.isDeleted);
        if (!tag || tag.isArchived || !read().snapshot?.canManage) return;
        if (read().recovery) await client().acknowledge();
        const archive = {
          action: 'archive' as const,
          tagId: tag.id,
          expectedRevision: tag.revision,
        };
        update({
          recovery: null,
          result: null,
          edit: archive,
          originalName: '',
          duplicate: null,
          reviewRequired: false,
          message: '',
          deletion: 'closed',
        });
        await finish(await client().submit(archive));
        await refresh();
      }),
    restoreDuplicate: () =>
      run(async () => {
        const tag = read().duplicate;
        if (!tag || !read().snapshot?.canManage || !tag.isArchived || tag.isDeleted) return;
        if (read().recovery) await client().acknowledge();
        await finish(
          await client().submit({
            action: 'restore',
            tagId: tag.id,
            expectedRevision: tag.revision,
          }),
        );
        await refresh();
      }),
  };
}
