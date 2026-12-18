import {
  alexId,
  groupId,
  onMembersPage,
  priyaId,
  refusal,
  samId,
  type GroupDetails,
  type MembersFixture,
  type Role,
} from '../test-utils/members-fixture';
import { describe, expect, it } from 'vitest';
import type { ExpenseDraft } from './expense-draft';
import { archiveConsequences } from './group-archive';
import { groupArchived } from './transport';

// An admin archives a Group on Android (#1311). Fictional people and Groups only.
const goaTrip: GroupDetails = { name: 'Goa trip', category: 'trip' };
const onMembers = (
  roles: Record<string, Role> = { [alexId]: 'admin', [samId]: 'member', [priyaId]: 'admin' },
) => onMembersPage(roles, goaTrip);
type Fixture = MembersFixture;
const groupPath = `/api/groups/${groupId}`;
const archive = (f: Fixture) => f.controller.getSnapshot().groupArchive;
const writes = (f: Fixture) => f.sent().filter((call) => !call.startsWith('GET'));
const keptHere = (f: Fixture) => [...f.cache.keys()].some((key) => key.includes(groupId));
const draft: ExpenseDraft = {
  amount: '420',
  currency: 'INR',
  description: 'Snacks',
  date: '2026-11-15',
  payerId: alexId,
  multiPayer: false,
  payers: [],
  splitMethod: 'equal',
  splitValues: {},
  participantIds: [alexId, samId],
  category: 'food',
  tagId: '',
  notes: '',
};
const keep = (f: Fixture, record: object) =>
  f.drafts.set(`${alexId}${groupId}`, { version: 1, accountId: alexId, groupId, ...record });

describe('Archive Group', () => {
  it('opens its confirm for an admin, sending nothing', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    expect(archive(f)).toEqual({
      groupId,
      status: 'confirm',
      message: null,
      draft: false,
      check: null,
    });
    expect(f.sent()).toEqual([]);
  });

  it('is not offered to a member who isn’t an admin, nor offline', async () => {
    const f = await onMembers({ [alexId]: 'member', [samId]: 'admin' });
    await f.controller.reviewArchiveGroup();
    await f.controller.archiveGroup();
    expect(archive(f).status).toBe('closed');
    expect(f.archiveRequests()).toBe(0);

    const g = await onMembers();
    g.backend.online = false;
    await g.controller.refresh();
    expect(g.controller.getSnapshot().offline.active).toBe(true);
    await g.controller.reviewArchiveGroup();
    expect(archive(g).status).toBe('closed');
  });

  it('archives once, forgets the Group here and lands on Home with a Snackbar', async () => {
    const f = await onMembers();
    expect(keptHere(f)).toBe(true);
    await f.controller.reviewArchiveGroup();
    // Every state on the way Home: the page being left never reads as lost access.
    const seen: { detail: string; message: string | null }[] = [];
    const stop = f.controller.subscribe(() => {
      const shown = f.controller.getSnapshot();
      seen.push({ detail: shown.detail.status, message: shown.detail.message });
    });
    await f.controller.archiveGroup();
    stop();
    expect(seen.filter(({ detail }) => detail === 'denied')).toEqual([]);
    const sent = f.sent();
    expect(sent.filter((call) => !call.startsWith('GET'))).toEqual([`DELETE ${groupPath}`]);
    // Home is read again from the server: never a local guess. Its invitations (#1308) are read
    // once the Groups are listed, which may come after this point: that read has its own tests.
    expect(
      sent
        .slice(sent.indexOf(`DELETE ${groupPath}`) + 1)
        .filter((call) => call !== 'GET /api/invitations'),
    ).toEqual(['GET /api/groups', 'GET /api/user/balances']);
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'groups',
      detail: { id: null, data: null },
      groupArchive: { status: 'closed', groupId: null },
      groups: { status: 'ready', data: [] },
      home: { status: 'ready' },
      homeSnackbar: { message: 'Goa trip was archived' },
    });
    expect(keptHere(f)).toBe(false);
    // The Snackbar belongs to Home.
    f.controller.startCreate();
    expect(f.controller.getSnapshot().homeSnackbar).toBeNull();
  });

  it('holds while archiving: a second tap, Cancel and Back wait for the answer', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    const held = f.backend.hold('DELETE', groupPath);
    const archiving = f.controller.archiveGroup();
    await held.arrived;
    expect(archive(f).status).toBe('archiving');
    await f.controller.archiveGroup();
    f.controller.cancelArchiveGroup();
    await f.controller.back();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'members',
      groupArchive: { status: 'archiving' },
    });
    held.release();
    await archiving;
    expect(f.archiveRequests()).toBe(1);
    expect(f.controller.getSnapshot().screen).toBe('groups');
  });

  it('Back closes the confirm before leaving the page', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    await f.controller.back();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'members',
      groupArchive: { status: 'closed' },
    });
    await f.controller.back();
    expect(f.controller.getSnapshot().screen).toBe('group');
    expect(writes(f)).toEqual([]);
  });

  it('reports a dropped request, reads the Group again and sends nothing again', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    const dropped = f.backend.hold('DELETE', groupPath, { at: 'request' });
    const archiving = f.controller.archiveGroup();
    await dropped.arrived;
    dropped.release('lost-reply');
    await archiving;
    expect(archive(f)).toMatchObject({
      status: 'error',
      message: 'The connection dropped, so Goa trip wasn’t archived. Nothing was sent again.',
    });
    expect(f.sent()).toEqual([`DELETE ${groupPath}`, `GET ${groupPath}`]);
    // Coming back to the foreground reads again; it never sends the archive again.
    await f.controller.refresh('foreground');
    expect(writes(f)).toEqual([]);
    expect(f.archiveRequests()).toBe(0);
    // Archive Group again, only when tapped.
    await f.controller.archiveGroup();
    expect(f.archiveRequests()).toBe(1);
    expect(f.controller.getSnapshot().homeSnackbar).toEqual({ message: 'Goa trip was archived' });
  });

  it('counts an archive whose reply was lost once the Group reads archived', async () => {
    const f = await onMembers();
    f.answerArchive(() => {
      f.archiveGroup();
      throw new TypeError('Network request failed');
    });
    await f.controller.reviewArchiveGroup();
    await f.controller.archiveGroup();
    expect(f.archiveRequests()).toBe(1);
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'groups',
      groups: { data: [] },
      homeSnackbar: { message: 'Goa trip was archived' },
    });
    expect(keptHere(f)).toBe(false);
  });

  it('says the archive may be made when neither it nor the read after it answered', async () => {
    const f = await onMembers();
    f.answerArchive(() => {
      throw new TypeError('Network request failed');
    });
    f.backend.fault('GET', groupPath, 'lost-reply', { once: true });
    await f.controller.reviewArchiveGroup();
    await f.controller.archiveGroup();
    expect(archive(f)).toMatchObject({
      status: 'error',
      message:
        'The connection dropped before Splitbook answered, so Goa trip may already be archived. Nothing was sent again.',
    });
    expect(f.controller.getSnapshot().groups.data.map(({ id }) => id)).toEqual([groupId]);
  });

  it('explains losing the admin role, keeps the Group and sends nothing more', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    // Another admin made Alex a member a moment ago.
    f.setRole(alexId, 'member');
    await f.controller.archiveGroup();
    const after = f.controller.getSnapshot();
    expect(after.groupArchive).toMatchObject({
      status: 'refused',
      message: 'You’re no longer an admin of Goa trip. It wasn’t archived.',
    });
    expect(after.detail.data?.members.find(({ user }) => user.id === alexId)?.role).toBe('member');
    // The refusal was the admin role's, not the membership's: the Group stays.
    expect(after.groups.data.map(({ id }) => id)).toEqual([groupId]);
    expect(keptHere(f)).toBe(true);
    await f.controller.archiveGroup();
    expect(f.archiveRequests()).toBe(1);
    await f.controller.back();
    expect(archive(f).status).toBe('closed');
  });

  it('says so when a read meanwhile shows the admin a member', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    f.setRole(alexId, 'member');
    await f.controller.refresh();
    expect(archive(f)).toMatchObject({
      status: 'refused',
      message: 'You’re no longer an admin of Goa trip. It wasn’t archived.',
    });
    await f.controller.archiveGroup();
    expect(f.archiveRequests()).toBe(0);
  });

  it('explains another failure and offers Archive Group again', async () => {
    const f = await onMembers();
    f.answerArchive(() => Response.json({ error: 'Internal error' }, { status: 500 }));
    await f.controller.reviewArchiveGroup();
    await f.controller.archiveGroup();
    expect(archive(f)).toMatchObject({
      status: 'error',
      message:
        'Goa trip wasn’t archived. The server could not complete this request. Please try again.',
    });
    expect(f.controller.getSnapshot().screen).toBe('members');
    expect(f.archiveRequests()).toBe(1);
  });

  it('closes the confirm when the member no longer has access, as on any denial', async () => {
    const f = await onMembers();
    f.answerArchive(() => {
      f.removeMember(alexId);
      return refusal(403, 'FORBIDDEN', 'Forbidden');
    });
    await f.controller.reviewArchiveGroup();
    await f.controller.archiveGroup();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'members',
      groupArchive: { status: 'closed' },
      groups: { data: [] },
      detail: { status: 'denied', data: null },
    });
  });

  it('sends nothing offline, and nothing later', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    f.backend.online = false;
    await f.controller.refresh();
    expect(f.controller.getSnapshot().offline.active).toBe(true);
    await f.controller.archiveGroup();
    expect(archive(f).status).toBe('confirm');
    f.backend.online = true;
    await f.controller.refresh();
    expect(f.archiveRequests()).toBe(0);
  });

  it('a sign-out while archiving publishes nothing of it into the next session', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    const held = f.backend.hold('DELETE', groupPath);
    const archiving = f.controller.archiveGroup();
    await held.arrived;
    await f.controller.signOut();
    held.release();
    await archiving;
    await f.controller.signIn('sam');
    expect(f.controller.getSnapshot()).toMatchObject({
      auth: { user: { id: samId } },
      screen: 'groups',
      homeSnackbar: null,
      groupArchive: { status: 'closed', groupId: null },
    });
  });
});

describe('Archive Group and what this phone keeps', () => {
  it('blocks archiving while an Expense save may already be recorded, and offers Expenses', async () => {
    const f = await onMembers();
    // A draft that can't be read may hold such a save.
    keep(f, { draft: 'unreadable' });
    await f.controller.reviewArchiveGroup();
    expect(archive(f)).toMatchObject({
      status: 'blocked',
      check: 'expenses',
      message:
        'An Expense save in this Group isn’t confirmed yet. Check it on Expenses first: it may already be recorded and change your balance.',
    });
    await f.controller.archiveGroup();
    expect(f.archiveRequests()).toBe(0);
    await f.controller.showArchiveCheck();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'group',
      destination: 'expenses',
      groupArchive: { status: 'closed' },
    });
  });

  it('blocks archiving while a payment may already be recorded, and offers Balances', async () => {
    const f = await onMembers();
    f.payments.set(`${alexId}${groupId}`, {
      version: 1,
      accountId: alexId,
      groupId,
      key: 'settlement-key-1',
      body: '{}',
    });
    await f.controller.reviewArchiveGroup();
    expect(archive(f)).toMatchObject({ status: 'blocked', check: 'balances' });
    await f.controller.archiveGroup();
    expect(f.archiveRequests()).toBe(0);
  });

  it('checks again before sending, so a save that appeared meanwhile still blocks', async () => {
    const f = await onMembers();
    await f.controller.reviewArchiveGroup();
    keep(f, { draft: 'unreadable' });
    await f.controller.archiveGroup();
    expect(f.archiveRequests()).toBe(0);
    expect(archive(f)).toMatchObject({ status: 'blocked', check: 'expenses' });
  });

  it('says a draft will be discarded, and discards it once archived', async () => {
    const f = await onMembers();
    keep(f, { draft });
    await f.controller.reviewArchiveGroup();
    expect(archive(f)).toMatchObject({ status: 'confirm', draft: true });
    await f.controller.archiveGroup();
    expect(f.drafts.size).toBe(0);
    expect(f.controller.getSnapshot()).toMatchObject({ screen: 'groups', drafts: [] });
  });

  it('keeps the draft when the archive is refused', async () => {
    const f = await onMembers();
    keep(f, { draft });
    await f.controller.reviewArchiveGroup();
    f.setRole(alexId, 'member');
    await f.controller.archiveGroup();
    expect(f.drafts.size).toBe(1);
  });
});

describe('A Group archived by another admin', () => {
  it('drops from a member’s phone on its next read, with the archived sentence', async () => {
    const f = await onMembers({ [alexId]: 'member', [samId]: 'admin' });
    expect(keptHere(f)).toBe(true);
    f.archiveGroup();
    await f.controller.refresh();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'members',
      groups: { data: [] },
      detail: { status: 'denied', data: null, message: groupArchived },
    });
    expect(keptHere(f)).toBe(false);
    await f.controller.back();
    expect(f.controller.getSnapshot()).toMatchObject({ screen: 'groups', groups: { data: [] } });
  });
});

describe('the confirm’s words', () => {
  it('names who the Group disappears for, by the member count read', () => {
    expect(archiveConsequences('Goa trip', 3)).toBe(
      'Goa trip will disappear for all 3 members. Its Expenses and payments are kept, but nobody can add or change anything.',
    );
    expect(archiveConsequences('Goa trip', 2)).toMatch(
      /^Goa trip will disappear for both members\./,
    );
    expect(archiveConsequences('Goa trip', 1)).toMatch(
      /^Goa trip will disappear for you, its only member\./,
    );
  });
});
