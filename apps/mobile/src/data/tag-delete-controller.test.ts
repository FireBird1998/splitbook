import { afterEach, describe, expect, it } from 'vitest';
import type { TagCommand } from '@splitbook/shared/tag-management';
import { testPhone } from '../test-utils/test-phone';
import { fakeSplitbook } from '../test-utils/fake-splitbook';
import type { MobileController } from './mobile-controller';

// Alex, an admin of Maple House, a fictional Group, deletes a Tag nobody used (#1310).
const alex = {
  id: 'a00000000000000000000001',
  name: 'Alex',
  email: 'alex@example.test',
  image: null,
};
const groupId = 'b00000000000000000000001';
const groceries = 'c00000000000000000000001';
const snacks = 'c00000000000000000000002';
const oldRent = 'c00000000000000000000003';
const inUse = 'This Tag is used by Expenses or recurring templates and cannot be deleted.';
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ status, ...Object(data) }), { status });

/** Maple House's Tags as the server keeps them, applying each action it accepts. */
function newServer() {
  return {
    tags: [
      { id: groceries, name: 'Groceries', revision: 0, isArchived: false, isDeleted: false },
      { id: snacks, name: 'Snacks', revision: 0, isArchived: false, isDeleted: false },
      { id: oldRent, name: 'Old rent', revision: 0, isArchived: true, isDeleted: false },
    ],
    /** Tags an Expense or a recurring Expense uses: Delete is refused for them. */
    used: new Set<string>(),
    /** A refusal the next action gets, with the server's own sentence. */
    refusal: null as { status: number; code: string; error: string } | null,
    /** Run before the refusal is answered, as another member's change meanwhile. */
    meanwhile: null as null | (() => void),
    receipts: new Map<string, unknown>(),
    loseReply: false,
    /** The next action is lost on its way: the server never sees it. */
    dropRequest: false,
    posts: [] as TagCommand[],
  };
}
let server = newServer();
const snapshot = () => ({ canManage: true, tags: structuredClone(server.tags) });

function phone() {
  const listeners = new Set<(state: { isConnected: boolean }) => void>();
  const backend = fakeSplitbook();
  backend.world.people.alex = alex;
  backend.world.groups = [];
  backend.auth.cookie = () => 'better-auth.session_token=alex.signature';
  backend.reply('*', '*', async ({ url, init }) => {
    const path = url.pathname;
    if (
      ['/api/auth/demo-persona/sign-in', '/api/auth/get-session', '/api/auth/sign-out'].includes(
        path,
      )
    )
      return undefined;
    if (path.endsWith('/tag-actions') && init.method === 'POST') {
      const command = JSON.parse(String(init.body)) as TagCommand;
      server.posts.push(command);
      if (server.dropRequest) {
        server.dropRequest = false;
        throw new TypeError('Network request failed');
      }
      server.meanwhile?.();
      server.meanwhile = null;
      const { intent } = command;
      const tag = server.tags.find((tag) => 'tagId' in intent && tag.id === intent.tagId);
      const refusal =
        server.refusal ??
        (intent.action === 'delete' && tag && server.used.has(tag.id)
          ? { status: 409, code: 'TAG_IN_USE', error: inUse }
          : null);
      if (refusal) {
        server.refusal = null;
        return json(
          { code: refusal.code, error: refusal.error, snapshot: snapshot() },
          refusal.status,
        );
      }
      if (intent.action === 'archive' || intent.action === 'delete') tag!.isArchived = true;
      if (intent.action === 'delete') tag!.isDeleted = true;
      tag!.revision++;
      const receipt = { intent, tagId: tag!.id, appliedAt: '2026-12-18T10:00:00.000Z' };
      server.receipts.set(command.requestId, receipt);
      if (server.loseReply) {
        server.loseReply = false;
        throw new TypeError('Network request failed');
      }
      return json({
        data: { state: 'applied', requestId: command.requestId, receipt, snapshot: snapshot() },
      });
    }
    const checked = /\/tag-actions\/([^/]+)$/.exec(path);
    if (checked) {
      const receipt = server.receipts.get(checked[1]);
      return json({
        data: receipt
          ? { state: 'applied', requestId: checked[1], receipt, snapshot: snapshot() }
          : { state: 'not-applied', requestId: checked[1], snapshot: snapshot() },
      });
    }
    if (path.endsWith('/tag-actions')) return json({ data: snapshot() });
    return json({ data: {} });
  });
  const native = testPhone(backend, {
    origin: 'http://tags.example.test',
    newSubmissionKey: () => crypto.randomUUID(),
    parts: {
      savedQueries: undefined,
      offlineIdentity: undefined,
      pendingInvitation: undefined,
      expenseDrafts: undefined,
      settlementAttempts: undefined,
      draftRequests: undefined,
      groupCreations: undefined,
      netInfo: {
        addEventListener(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      },
    },
  });
  return {
    boot: () => native.open(),
    connect: (isConnected: boolean) => {
      for (const listener of listeners) listener({ isConnected });
    },
  };
}

let controller: MobileController | undefined;
const closers: (() => void)[] = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
  controller?.dispose();
  controller = undefined;
  server = newServer();
});

/** Tags open for Alex, read from the server. */
async function openTags(device = phone()) {
  controller = device.boot();
  await controller.signIn('alex');
  const manager = controller.manageTags(groupId);
  closers.push(manager.open());
  await expect.poll(() => state().snapshot?.tags.length).toBe(3);
  await expect.poll(() => state().busy).toBe(false);
  return { manager, device };
}
const state = () => controller!.getSnapshot().tagManager;
const tag = (id: string) => state().snapshot!.tags.find((tag) => tag.id === id)!;

describe('Deleting a Tag through the controller (#1310)', () => {
  it('asks first, sends the Delete once, and shows the server’s Tags with a short note', async () => {
    const { manager } = await openTags();
    manager.edit(tag(snacks), 'delete');
    expect(state()).toMatchObject({
      deletion: 'confirm',
      edit: { action: 'delete', tagId: snacks, expectedRevision: 0 },
    });
    // Asking sends nothing.
    expect(server.posts).toEqual([]);
    await manager.submit();
    expect(server.posts.map((post) => post.intent)).toEqual([
      { action: 'delete', tagId: snacks, expectedRevision: 0 },
    ]);
    expect(state()).toMatchObject({
      deletion: 'closed',
      edit: null,
      recovery: null,
      message: '',
      done: { receipt: { intent: { action: 'delete', tagId: snacks } } },
    });
    expect(tag(snacks)).toMatchObject({ isDeleted: true });
  });

  it('cancels with nothing sent', async () => {
    const { manager } = await openTags();
    manager.edit(tag(snacks), 'delete');
    manager.cancelEdit();
    expect(state()).toMatchObject({ deletion: 'closed', edit: null });
    expect(server.posts).toEqual([]);
  });

  it('deletes an archived Tag nothing uses', async () => {
    const { manager } = await openTags();
    manager.edit(tag(oldRent), 'delete');
    await manager.submit();
    expect(tag(oldRent).isDeleted).toBe(true);
    expect(state().deletion).toBe('closed');
  });

  it('refuses a Tag in use with the server’s sentence, and archives it instead in one tap', async () => {
    server.used.add(groceries);
    const { manager } = await openTags();
    manager.edit(tag(groceries), 'delete');
    await manager.submit();
    expect(state()).toMatchObject({
      deletion: 'refused',
      message: inUse,
      // Nothing to review: Archive is the way forward.
      reviewRequired: false,
      edit: { action: 'delete', tagId: groceries },
    });
    expect(tag(groceries).isDeleted).toBe(false);
    await manager.archiveInstead();
    expect(server.posts.map((post) => post.intent)).toEqual([
      { action: 'delete', tagId: groceries, expectedRevision: 0 },
      { action: 'archive', tagId: groceries, expectedRevision: 0 },
    ]);
    expect(state()).toMatchObject({
      deletion: 'closed',
      edit: null,
      recovery: null,
      done: { receipt: { intent: { action: 'archive', tagId: groceries } } },
    });
    expect(tag(groceries)).toMatchObject({ isArchived: true, isDeleted: false });
    // Pressed again, Archive it instead sends nothing more.
    await manager.archiveInstead();
    expect(server.posts).toHaveLength(2);
  });

  it('offers only OK when the refused Tag is already archived', async () => {
    server.used.add(oldRent);
    const { manager } = await openTags();
    manager.edit(tag(oldRent), 'delete');
    await manager.submit();
    expect(state()).toMatchObject({ deletion: 'refused', message: inUse });
    await manager.archiveInstead();
    expect(server.posts).toHaveLength(1);
    await manager.acknowledge();
    expect(state()).toMatchObject({ deletion: 'closed', edit: null, recovery: null });
  });

  it('counts a Tag someone else already deleted as gone, and sends nothing more', async () => {
    const { manager } = await openTags();
    manager.edit(tag(snacks), 'delete');
    server.meanwhile = () => {
      server.tags[1]!.isDeleted = true;
      server.tags[1]!.revision++;
    };
    server.refusal = {
      status: 409,
      code: 'TAG_CHANGED',
      error: 'This Tag changed. Review its current state before applying your change.',
    };
    await manager.submit();
    expect(state()).toMatchObject({
      deletion: 'closed',
      gone: 'Snacks',
      edit: null,
      recovery: null,
      message: '',
      reviewRequired: false,
    });
    expect(tag(snacks).isDeleted).toBe(true);
    expect(server.posts).toHaveLength(1);
    manager.dismissGone();
    expect(state().gone).toBeNull();
  });

  it('keeps today’s review for a Tag changed meanwhile, then deletes it at its new revision', async () => {
    const { manager } = await openTags();
    manager.edit(tag(snacks), 'delete');
    const changed = 'This Tag changed. Review its current state before applying your change.';
    server.meanwhile = () => {
      server.tags[1]!.name = 'Snacks and drinks';
      server.tags[1]!.revision++;
    };
    server.refusal = { status: 409, code: 'TAG_CHANGED', error: changed };
    await manager.submit();
    expect(state()).toMatchObject({ deletion: 'review', reviewRequired: true, message: changed });
    await manager.reviewLatest();
    expect(state()).toMatchObject({
      deletion: 'confirm',
      reviewRequired: false,
      edit: { action: 'delete', tagId: snacks, expectedRevision: 1 },
    });
    await manager.submit();
    expect(server.posts.at(-1)!.intent).toEqual({
      action: 'delete',
      tagId: snacks,
      expectedRevision: 1,
    });
    expect(tag(snacks).isDeleted).toBe(true);
  });

  it('keeps today’s handling of the last active Tag', async () => {
    const { manager } = await openTags();
    const last = 'Create or restore another Tag before removing the last active Tag.';
    manager.edit(tag(snacks), 'delete');
    server.refusal = { status: 409, code: 'LAST_ACTIVE_TAG', error: last };
    await manager.submit();
    expect(state()).toMatchObject({ deletion: 'review', reviewRequired: true, message: last });
    await manager.acknowledge();
    expect(state()).toMatchObject({ deletion: 'closed', edit: null });
  });

  it('reports a lost reply and never resends it; Check again finds it made', async () => {
    const device = phone();
    const { manager } = await openTags(device);
    manager.edit(tag(snacks), 'delete');
    server.loseReply = true;
    await manager.submit();
    expect(state()).toMatchObject({
      deletion: 'uncertain',
      recovery: { command: { intent: { action: 'delete', tagId: snacks } } },
    });
    // Coming back online reads the Tags again, and sends nothing.
    device.connect(false);
    device.connect(true);
    await expect.poll(() => state().busy).toBe(false);
    expect(server.posts).toHaveLength(1);
    await manager.check();
    expect(server.posts).toHaveLength(1);
    expect(state()).toMatchObject({
      deletion: 'closed',
      recovery: { confirmed: { state: 'applied' } },
    });
    await manager.acknowledge();
    expect(state()).toMatchObject({ deletion: 'closed', recovery: null });
  });

  it('retries a lost Delete only when asked, with the same request', async () => {
    const { manager } = await openTags();
    manager.edit(tag(snacks), 'delete');
    // Lost before it was applied: Check finds nothing, and Try again makes it.
    server.dropRequest = true;
    await manager.submit();
    expect(state().deletion).toBe('uncertain');
    await manager.check();
    expect(state().deletion).toBe('uncertain');
    await manager.retry();
    expect(server.posts).toHaveLength(2);
    expect(server.posts[1]).toEqual(server.posts[0]);
    expect(state().deletion).toBe('closed');
    expect(tag(snacks).isDeleted).toBe(true);
  });

  it('offline, sends nothing and says it needs a connection', async () => {
    const device = phone();
    const { manager } = await openTags(device);
    manager.edit(tag(snacks), 'delete');
    device.connect(false);
    await manager.submit();
    expect(server.posts).toEqual([]);
    expect(state()).toMatchObject({ deletion: 'confirm', recovery: null });
    expect(state().message).toContain('need a connection');
    device.connect(true);
  });

  it('picks up an unconfirmed Delete on the next visit, to check', async () => {
    const { manager } = await openTags();
    manager.edit(tag(snacks), 'delete');
    server.loseReply = true;
    await manager.submit();
    closers.splice(0).forEach((close) => close());
    const again = controller!.manageTags(groupId);
    closers.push(again.open());
    await expect.poll(() => state().deletion).toBe('uncertain');
    await expect.poll(() => state().busy).toBe(false);
    await again.check();
    expect(state().recovery?.confirmed?.state).toBe('applied');
    expect(server.posts).toHaveLength(1);
  });
});
