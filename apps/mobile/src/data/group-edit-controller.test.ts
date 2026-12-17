import {
  alexId,
  groupId,
  onMembersPage,
  refusal,
  samId,
  type GroupDetails,
  type MembersFixture,
  type Role,
} from '../test-utils/members-fixture';
import { describe, expect, it } from 'vitest';

// An admin edits a Group's name, description, Theme and Trip dates on Android (#1305). Fictional
// people and Groups only.
const goaTrip: GroupDetails = {
  name: 'Goa trip',
  category: 'trip',
  description: 'Four days on the coast. Flights are separate.',
  startDate: '2026-12-12T00:00:00.000Z',
  endDate: '2026-12-16T00:00:00.000Z',
};
const onMembers = (
  roles: Record<string, Role> = { [alexId]: 'admin', [samId]: 'member' },
  details: GroupDetails = goaTrip,
) => onMembersPage(roles, details);
type Fixture = MembersFixture;
const groupPath = `/api/groups/${groupId}`;
const edit = (f: Fixture) => f.controller.getSnapshot().groupEdit;
const shown = (f: Fixture) => f.controller.getSnapshot().detail.data;
const writes = (f: Fixture) => f.sent().filter((call) => !call.startsWith('GET'));

describe('Editing Group details', () => {
  it('opens on the Group’s details as shown, for an admin', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    expect(edit(f)).toMatchObject({
      groupId,
      status: 'editing',
      saved: {
        name: 'Goa trip',
        description: 'Four days on the coast. Flights are separate.',
        category: 'trip',
        startDate: '2026-12-12',
        endDate: '2026-12-16',
      },
      message: null,
      done: null,
    });
    expect(edit(f).draft).toEqual(edit(f).saved);
    expect(f.sent()).toEqual([]);
  });

  it('does not open for a member who isn’t an admin, or offline', async () => {
    const f = await onMembers({ [alexId]: 'member', [samId]: 'admin' });
    f.controller.openGroupEdit();
    expect(edit(f).status).toBe('closed');

    const g = await onMembers();
    g.backend.online = false;
    await g.controller.refresh();
    expect(g.controller.getSnapshot().offline.active).toBe(true);
    g.controller.openGroupEdit();
    expect(edit(g).status).toBe('closed');
  });

  it('sends only the changed fields, then shows the server’s details and a Snackbar', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: '  Goa trip 2026 ' });
    const held = f.backend.hold('PATCH', groupPath);
    const saving = f.controller.saveGroupEdit();
    await held.arrived;
    expect(edit(f).status).toBe('saving');
    // Nothing on screen guesses the outcome.
    expect(shown(f)?.name).toBe('Goa trip');
    held.release();
    await saving;

    expect(f.groupBodies).toEqual([{ name: 'Goa trip 2026' }]);
    expect(f.sent()).toEqual([`PATCH ${groupPath}`, `GET ${groupPath}`]);
    const after = f.controller.getSnapshot();
    expect(after.screen).toBe('members');
    expect(after.detail.data?.name).toBe('Goa trip 2026');
    expect(after.groupEdit).toMatchObject({ status: 'closed', done: 'Group details saved' });
    // The Group list shows the new name the next time it is read.
    await f.controller.back();
    await f.controller.back();
    expect(f.controller.getSnapshot().groups.data.find(({ id }) => id === groupId)?.name).toBe(
      'Goa trip 2026',
    );
  });

  it('sends the description, Theme and dates that changed, and nothing else', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ description: 'Five days now.', endDate: '2026-12-17' });
    await f.controller.saveGroupEdit();
    expect(f.groupBodies).toEqual([{ description: 'Five days now.', endDate: '2026-12-17' }]);
    expect(shown(f)?.endDate?.toISOString()).toBe('2026-12-17T00:00:00.000Z');

    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ category: 'home', startDate: '2026-12-01' });
    await f.controller.saveGroupEdit();
    // A Theme without dates sends no dates: the screen doesn't show them.
    expect(f.groupBodies.at(-1)).toEqual({ category: 'home' });
    expect(shown(f)?.category).toBe('home');
    expect(Object.keys(f.groupBodies.at(-1)!)).not.toContain('defaultCurrency');
  });

  it('saves nothing until something changed, and nothing the server’s limits refuse', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    await f.controller.saveGroupEdit();
    f.controller.changeGroupEdit({ name: '   ' });
    await f.controller.saveGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa', startDate: '2026-12-20' });
    await f.controller.saveGroupEdit();
    f.controller.changeGroupEdit({ startDate: '2026-12-12', description: 'x'.repeat(501) });
    await f.controller.saveGroupEdit();
    expect(writes(f)).toEqual([]);
    expect(edit(f).status).toBe('editing');
  });

  it('saves once: a second Save while the first runs sends nothing', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa 2026' });
    const held = f.backend.hold('PATCH', groupPath);
    const first = f.controller.saveGroupEdit();
    await held.arrived;
    await f.controller.saveGroupEdit();
    f.controller.changeGroupEdit({ name: 'Other' });
    held.release();
    await first;
    expect(f.groupBodies).toEqual([{ name: 'Goa 2026' }]);
  });

  it('asks before unsaved edits go: Keep editing keeps them, Discard sends nothing', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    await f.controller.back();
    expect(edit(f).status).toBe('discard');
    // Back on the question keeps editing.
    await f.controller.back();
    expect(edit(f)).toMatchObject({ status: 'editing', draft: { name: 'Goa trip 2026' } });
    f.controller.closeGroupEdit();
    f.controller.keepEditingGroup();
    expect(edit(f).status).toBe('editing');
    f.controller.closeGroupEdit();
    f.controller.discardGroupEdit();
    expect(edit(f).status).toBe('closed');
    expect(f.controller.getSnapshot().screen).toBe('members');
    expect(writes(f)).toEqual([]);
  });

  it('closes at once without edits, and Back then leaves Members as before', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip ' });
    // Only spaces added: nothing to save, nothing to ask.
    await f.controller.back();
    expect(edit(f).status).toBe('closed');
    await f.controller.back();
    expect(f.controller.getSnapshot().screen).toBe('group');
  });

  it('reports a dropped request, keeps the edits and sends nothing again', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    const dropped = f.backend.hold('PATCH', groupPath, { at: 'request' });
    const saving = f.controller.saveGroupEdit();
    await dropped.arrived;
    dropped.release('lost-reply');
    await saving;
    expect(edit(f)).toMatchObject({
      status: 'error',
      draft: { name: 'Goa trip 2026' },
      message: 'The connection dropped, so your changes weren’t saved. Nothing was sent again.',
    });
    expect(shown(f)?.name).toBe('Goa trip');
    // Coming back to the foreground reads again; it never sends the save again.
    await f.controller.refresh('foreground');
    expect(writes(f)).toEqual([`PATCH ${groupPath}`]);
    // Save again, only when asked: the server gets it this time.
    await f.controller.saveGroupEdit();
    expect(writes(f)).toEqual([`PATCH ${groupPath}`]);
    expect(f.groupBodies).toEqual([{ name: 'Goa trip 2026' }]);
    expect(edit(f)).toMatchObject({ status: 'closed', done: 'Group details saved' });
  });

  it('counts a save whose reply was lost once the server shows it made', async () => {
    const f = await onMembers();
    f.answerGroup((body) => {
      f.updateGroup(body);
      throw new TypeError('Network request failed');
    });
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ description: 'Five days now.' });
    await f.controller.saveGroupEdit();
    expect(shown(f)?.description).toBe('Five days now.');
    expect(edit(f)).toMatchObject({ status: 'closed', done: 'Group details saved' });
    expect(f.groupBodies).toHaveLength(1);
  });

  it('explains a failure and keeps the edits', async () => {
    const f = await onMembers();
    f.answerGroup(() => Response.json({ error: 'Internal error' }, { status: 500 }));
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    await f.controller.saveGroupEdit();
    expect(edit(f)).toMatchObject({ status: 'error', draft: { name: 'Goa trip 2026' } });
    expect(edit(f).message).toMatch(/^Your changes weren’t saved\. /);
    // A change clears it, and Back then asks first.
    f.controller.changeGroupEdit({ name: 'Goa trip 2027' });
    expect(edit(f)).toMatchObject({ status: 'editing', message: null });
    await f.controller.back();
    expect(edit(f).status).toBe('discard');
  });

  it('says a field the server refused at that field', async () => {
    const f = await onMembers();
    f.answerGroup(() =>
      Response.json(
        {
          error: 'Validation error',
          code: 'VALIDATION_ERROR',
          status: 422,
          details: [{ path: ['endDate'], message: 'End date must be on or after start date' }],
        },
        { status: 422 },
      ),
    );
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ endDate: '2026-12-20' });
    await f.controller.saveGroupEdit();
    expect(edit(f)).toMatchObject({
      status: 'error',
      serverErrors: { endDate: 'The end date can’t be before the start date.' },
      message: 'Your changes weren’t saved. Check the fields marked.',
    });
    f.controller.changeGroupEdit({ endDate: '2026-12-21' });
    expect(edit(f).serverErrors).toEqual({});
  });

  it('explains losing the admin role at a save, shows the member’s view, and sends nothing more', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    // Another admin made Alex a member a moment ago.
    f.setRole(alexId, 'member');
    await f.controller.saveGroupEdit();
    const after = f.controller.getSnapshot();
    expect(after.groupEdit).toMatchObject({
      status: 'refused',
      message: 'You’re no longer an admin of Goa trip. Your changes weren’t saved.',
    });
    expect(after.detail.data?.members.find(({ user }) => user.id === alexId)?.role).toBe('member');
    // The Group stays: the refusal was the admin role's, not the membership's.
    expect(after.groups.data.map(({ id }) => id)).toEqual([groupId]);
    await f.controller.saveGroupEdit();
    expect(writes(f)).toEqual([`PATCH ${groupPath}`]);
    // Back closes it without asking: there is nothing left to save.
    await f.controller.back();
    expect(edit(f).status).toBe('closed');
  });

  it('keeps the Group when the write is refused: only the Group’s own read decides access', async () => {
    const f = await onMembers();
    f.answerGroup(() => refusal(403, 'FORBIDDEN', 'Forbidden'));
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    await f.controller.saveGroupEdit();
    const after = f.controller.getSnapshot();
    // Still an admin by the read after it: a failure, the edits kept to try again.
    expect(after.groupEdit).toMatchObject({ status: 'error', draft: { name: 'Goa trip 2026' } });
    expect(after.detail).toMatchObject({ status: 'ready', id: groupId });
    expect(after.groups.data.map(({ id }) => id)).toEqual([groupId]);
    expect([...f.cache.keys()].some((key) => key.includes(groupId))).toBe(true);
  });

  it('says so when a read meanwhile shows the admin a member', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    f.setRole(alexId, 'member');
    await f.controller.refresh();
    expect(edit(f)).toMatchObject({
      status: 'refused',
      message: 'You’re no longer an admin of Goa trip. Your changes weren’t saved.',
    });
    await f.controller.saveGroupEdit();
    expect(writes(f)).toEqual([]);
  });

  it('sends nothing offline, and nothing later', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    f.backend.online = false;
    await f.controller.refresh();
    expect(f.controller.getSnapshot().offline.active).toBe(true);
    f.sent();
    await f.controller.saveGroupEdit();
    expect(edit(f)).toMatchObject({ status: 'editing', draft: { name: 'Goa trip 2026' } });
    f.backend.online = true;
    await f.controller.refresh();
    expect(writes(f)).toEqual([]);
  });

  it('leaving the page ends the Snackbar', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    await f.controller.saveGroupEdit();
    expect(edit(f).done).toBe('Group details saved');
    f.controller.dismissGroupEditDone();
    expect(edit(f).done).toBeNull();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2027' });
    await f.controller.saveGroupEdit();
    await f.controller.back();
    expect(f.controller.getSnapshot().screen).toBe('group');
    expect(edit(f)).toMatchObject({ status: 'closed', done: null, groupId: null });
  });

  it('holds Back while saving', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    const held = f.backend.hold('PATCH', groupPath);
    const saving = f.controller.saveGroupEdit();
    await held.arrived;
    await f.controller.back();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'members',
      groupEdit: { status: 'saving' },
    });
    held.release();
    await saving;
    expect(edit(f).status).toBe('closed');
  });

  it('a sign-out while saving publishes nothing of it into the next session', async () => {
    const f = await onMembers();
    f.controller.openGroupEdit();
    f.controller.changeGroupEdit({ name: 'Goa trip 2026' });
    const held = f.backend.hold('PATCH', groupPath);
    const saving = f.controller.saveGroupEdit();
    await held.arrived;
    await f.controller.signOut();
    held.release();
    await saving;
    await f.controller.signIn('sam');
    expect(f.controller.getSnapshot()).toMatchObject({
      auth: { user: { id: samId } },
      screen: 'groups',
      groupEdit: { status: 'closed', done: null, groupId: null },
    });
  });
});
