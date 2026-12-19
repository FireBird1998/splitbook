import { describe, expect, it } from 'vitest';
import { alexId, groupId, membersFixture, refusal } from '../test-utils/members-fixture';
import { invitationFixture } from '../test-utils/fake-splitbook';
import { SEPARATOR } from '@splitbook/shared/separator';
import { invitationDetail, invitationWords } from './home-invitations';

// Invitations on Home (#1308, board RelAInvitations): Alex has been invited by email to Groups
// he isn't in, and answers on Home with Join or Decline. Fictional people and Groups only.
const goaId = 'b00000000000000000000007',
  cabinId = 'b00000000000000000000008';
const firstId = 'd00000000000000000000001',
  secondId = 'd00000000000000000000002';
const invitationsPath = '/api/invitations';
const answerPath = (id: string) => `/api/invitations/${id}`;
const iso = '2026-11-15T12:00:00.000Z';

/** A Group Alex isn't in yet, with Sam as its admin. */
const invitedGroup = (_id: string, name: string, category: string) => ({
  _id,
  name,
  createdBy: 'a00000000000000000000002',
  category,
  defaultCurrency: 'INR',
  members: [
    {
      user: { _id: 'a00000000000000000000002', name: 'Sam Chen', email: 'sam@example.test' },
      role: 'admin',
      joinedAt: iso,
    },
  ],
  createdAt: iso,
  updatedAt: iso,
});

/** Alex's phone, with these invitations pending on the server; not yet signed in. */
function invited(which: ('goa' | 'cabin')[] = ['goa']) {
  const f = membersFixture({ [alexId]: 'member' });
  const goa = invitedGroup(goaId, 'Goa trip', 'trip'),
    cabin = invitedGroup(cabinId, 'Cabin weekend', 'other');
  f.backend.world.invitedGroups = [goa, cabin];
  f.backend.world.balances[goaId] = { byCurrency: [] };
  f.backend.world.expenses[goaId] = f.backend.world.expenses[groupId];
  f.backend.world.invitations = which.map((name) =>
    name === 'goa'
      ? invitationFixture(goaId, 'alex@example.test', { _id: firstId })
      : invitationFixture(cabinId, 'alex@example.test', {
          _id: secondId,
          createdAt: '2026-11-14T12:00:00.000Z',
        }),
  );
  return f;
}
type Fixture = ReturnType<typeof invited>;
const state = (f: Fixture) => f.controller.getSnapshot().homeInvitations;
const shown = (f: Fixture) => state(f).rows.map((row) => row.group?.name);
const writes = (f: Fixture) => f.sent().filter((call) => !call.startsWith('GET'));
const listed = (f: Fixture) => f.controller.getSnapshot().groups.data.map(({ name }) => name);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const answered = (f: Fixture, id = firstId) =>
  f.backend.requests.filter((r) => r.method === 'POST' && r.url.pathname === answerPath(id));

/** Signed in as Alex, on Home, once its reads have landed. */
async function onHome(which?: ('goa' | 'cabin')[]) {
  const f = invited(which);
  await f.controller.signIn('alex');
  await settle();
  return f;
}

describe('Home reads pending invitations', () => {
  it('reads them once the Groups are listed, online only, and keeps no saved copy', async () => {
    const f = invited();
    await f.controller.signIn('alex');
    await settle();
    const sent = f.sent();
    expect(sent).toContain(`GET ${invitationsPath}`);
    expect(sent.indexOf(`GET ${invitationsPath}`)).toBeGreaterThan(sent.indexOf('GET /api/groups'));
    expect(sent.filter((call) => call === `GET ${invitationsPath}`)).toHaveLength(1);
    expect(state(f)).toMatchObject({ status: 'idle', answering: null, notice: null, done: null });
    expect(state(f).rows).toEqual([
      expect.objectContaining({
        id: firstId,
        group: { id: goaId, name: 'Goa trip', category: 'trip' },
        invitedBy: expect.objectContaining({ name: 'Sam Chen' }),
      }),
    ]);
    expect(invitationDetail(state(f).rows[0])).toBe(`Sam Chen invited you${SEPARATOR}Trip`);
    // Never kept on this phone.
    expect(JSON.stringify([...f.cache.entries()])).not.toContain(invitationsPath);
  });

  it('with none pending, Home is unchanged', async () => {
    const f = await onHome([]);
    expect(state(f).rows).toEqual([]);
    expect(listed(f)).toEqual(['Maple House']);
  });

  it('lists several, newest first', async () => {
    const f = await onHome(['goa', 'cabin']);
    expect(shown(f)).toEqual(['Goa trip', 'Cabin weekend']);
    expect(invitationDetail(state(f).rows[1])).toBe(`Sam Chen invited you${SEPARATOR}General`);
  });

  it('reads them again on a pull, and not again on return within the stale window', async () => {
    const f = await onHome([]);
    f.sent();
    f.backend.world.invitations = [invitationFixture(goaId, 'alex@example.test', { _id: firstId })];
    await f.controller.refresh('pull');
    await settle();
    expect(f.sent()).toContain(`GET ${invitationsPath}`);
    expect(shown(f)).toEqual(['Goa trip']);
    await f.controller.openGroup(groupId);
    await f.controller.back();
    await settle();
    expect(f.controller.getSnapshot().screen).toBe('groups');
    expect(f.sent()).not.toContain(`GET ${invitationsPath}`);
  });

  it('a failed read leaves Home and the invitations as they were', async () => {
    const f = await onHome();
    f.backend.reply('GET', invitationsPath, () => refusal(500, 'INTERNAL_ERROR', 'Server error'));
    await f.controller.refresh('pull');
    await settle();
    expect(shown(f)).toEqual(['Goa trip']);
    expect(f.controller.getSnapshot().groups.status).toBe('ready');
  });

  it('a session that starts offline reads none, and the read follows the connection', async () => {
    const f = await onHome([]);
    f.backend.online = false;
    await f.controller.refresh();
    expect(f.controller.getSnapshot().offline.active).toBe(true);
    f.backend.world.invitations = [invitationFixture(goaId, 'alex@example.test', { _id: firstId })];
    f.sent();
    await f.controller.refresh();
    expect(f.sent()).not.toContain(`GET ${invitationsPath}`);
    expect(state(f).rows).toEqual([]);
    f.backend.online = true;
    await f.controller.refresh('pull');
    await settle();
    expect(shown(f)).toEqual(['Goa trip']);
  });
});

describe('Join', () => {
  it('shows progress, then the Group is listed from the server and the Snackbar offers Open', async () => {
    const f = await onHome();
    f.sent();
    const reply = f.backend.hold('POST', answerPath(firstId));
    const joining = f.controller.answerInvitation(firstId, 'accept');
    expect(state(f)).toMatchObject({ status: 'joining', answering: firstId });
    // One answer at a time: a second tap, or Decline, sends nothing more.
    await f.controller.answerInvitation(firstId, 'accept');
    await f.controller.answerInvitation(firstId, 'decline');
    await reply.arrived;
    reply.release();
    await joining;
    await settle();
    expect(answered(f)).toHaveLength(1);
    expect(answered(f)[0].body).toEqual({ action: 'accept' });
    expect(state(f)).toMatchObject({
      status: 'idle',
      answering: null,
      rows: [],
      notice: null,
      done: { kind: 'joined', message: 'You joined Goa trip', groupId: goaId },
    });
    const sent = f.sent();
    expect(sent.filter((call) => !call.startsWith('GET'))).toEqual([`POST ${answerPath(firstId)}`]);
    // The Groups and the invitations are read again from the server, never guessed.
    expect(sent).toContain('GET /api/groups');
    expect(sent).toContain(`GET ${invitationsPath}`);
    expect(listed(f)).toContain('Goa trip');
    // Open opens the Group joined; the Snackbar goes.
    await f.controller.openJoinedGroup();
    expect(f.controller.getSnapshot()).toMatchObject({ screen: 'group', detail: { id: goaId } });
    expect(state(f).done).toBeNull();
  });

  it('its Snackbar goes when dismissed, or when Home is left', async () => {
    const f = await onHome(['goa', 'cabin']);
    await f.controller.answerInvitation(firstId, 'accept');
    f.controller.dismissInvitationDone();
    expect(state(f).done).toBeNull();
    await f.controller.answerInvitation(secondId, 'decline');
    expect(state(f).done).not.toBeNull();
    await f.controller.openGroup(groupId);
    expect(state(f).done).toBeNull();
  });

  it('the other rows wait while one is answered, and stay usable after', async () => {
    const f = await onHome(['goa', 'cabin']);
    const reply = f.backend.hold('POST', answerPath(firstId));
    const joining = f.controller.answerInvitation(firstId, 'accept');
    await f.controller.answerInvitation(secondId, 'decline');
    expect(answered(f, secondId)).toHaveLength(0);
    reply.release();
    await joining;
    expect(shown(f)).toEqual(['Cabin weekend']);
    await f.controller.answerInvitation(secondId, 'decline');
    expect(answered(f, secondId)).toHaveLength(1);
    expect(shown(f)).toEqual([]);
  });
});

describe('Decline', () => {
  it('removes the row with a Snackbar and no Undo; the Groups are unchanged', async () => {
    const f = await onHome();
    f.sent();
    await f.controller.answerInvitation(firstId, 'decline');
    expect(answered(f)[0].body).toEqual({ action: 'decline' });
    expect(writes(f)).toEqual([`POST ${answerPath(firstId)}`]);
    expect(state(f)).toMatchObject({
      status: 'idle',
      rows: [],
      done: { kind: 'declined', message: invitationWords.declined, groupId: null },
    });
    expect(f.backend.world.invitations[0].status).toBe('declined');
    expect(listed(f)).toEqual(['Maple House']);
    // Nothing to open.
    await f.controller.openJoinedGroup();
    expect(f.controller.getSnapshot().screen).toBe('groups');
  });
});

describe('Expired, already answered or gone', () => {
  it.each([
    [
      'expired',
      (f: Fixture) => {
        f.backend.world.invitations[0].expiresAt = '2020-01-01T00:00:00.000Z';
      },
      'Invitation has expired',
    ],
    [
      'already answered elsewhere',
      (f: Fixture) => {
        f.backend.world.invitations[0].status = 'declined';
      },
      'Invitation is no longer pending',
    ],
    [
      'gone',
      (f: Fixture) => {
        f.backend.reply('POST', answerPath(firstId), () =>
          refusal(404, 'NOT_FOUND', 'Invitation not found'),
        );
      },
      'Invitation not found',
    ],
  ])(
    '%s: the row goes, and the server’s sentence is said once',
    async (_name, change, sentence) => {
      const f = await onHome(['goa', 'cabin']);
      change(f);
      await f.controller.answerInvitation(firstId, 'accept');
      expect(answered(f)).toHaveLength(1);
      expect(state(f)).toMatchObject({
        status: 'idle',
        notice: { invitationId: null, message: sentence },
        done: null,
      });
      expect(shown(f)).toEqual(['Cabin weekend']);
      expect(listed(f)).not.toContain('Goa trip');
      // A pull ends the sentence; the row doesn't come back.
      await f.controller.refresh('pull');
      await settle();
      expect(state(f).notice).toBeNull();
      expect(shown(f)).toEqual(['Cabin weekend']);
    },
  );
});

describe('Failures are said, and nothing is sent again', () => {
  it('a refusal keeps the row with a way to try again, sent only on the tap', async () => {
    const f = await onHome();
    f.backend.reply(
      'POST',
      answerPath(firstId),
      () => refusal(500, 'INTERNAL_ERROR', 'Server error'),
      { once: true },
    );
    await f.controller.answerInvitation(firstId, 'accept');
    expect(state(f)).toMatchObject({ status: 'idle', notice: { invitationId: firstId } });
    expect(state(f).notice?.message).toMatch(/^You haven’t joined Goa trip\. /);
    expect(shown(f)).toEqual(['Goa trip']);
    await settle();
    expect(answered(f)).toHaveLength(1);
    // Join again, tapped: sent once more, and joins.
    await f.controller.answerInvitation(firstId, 'accept');
    expect(answered(f)).toHaveLength(2);
    expect(state(f).done?.kind).toBe('joined');
  });

  it('a dropped request is read back, never resent: still pending, so not joined', async () => {
    const f = await onHome();
    f.backend.fault('POST', answerPath(firstId), 'lost-reply', { once: true });
    f.sent();
    await f.controller.answerInvitation(firstId, 'accept');
    expect(answered(f)).toHaveLength(1);
    expect(f.sent()).toEqual([`POST ${answerPath(firstId)}`, `GET ${invitationsPath}`]);
    expect(state(f)).toMatchObject({
      status: 'idle',
      notice: { invitationId: firstId, message: invitationWords.joinNotSent('Goa trip') },
      done: null,
    });
    expect(shown(f)).toEqual(['Goa trip']);
  });

  it('a lost reply after the server joined is settled by reading again: joined', async () => {
    const f = await onHome();
    f.backend.reply(
      'POST',
      answerPath(firstId),
      () => {
        // The server makes the change, as it does on accept; its reply never arrives.
        const world = f.backend.world,
          goa = world.invitedGroups.find(({ _id }) => _id === goaId)!;
        world.invitations[0].status = 'accepted';
        goa.members.push({
          user: { _id: alexId, name: 'Alex Rivera', email: 'alex@example.test' },
          role: 'member',
          joinedAt: iso,
        });
        world.groups.push(goa);
        world.groupsByAccount[alexId].push(goa);
        throw new TypeError('Network request failed');
      },
      { once: true },
    );
    await f.controller.answerInvitation(firstId, 'accept');
    expect(answered(f)).toHaveLength(1);
    expect(state(f)).toMatchObject({
      status: 'idle',
      notice: null,
      done: { kind: 'joined', groupId: goaId },
    });
    expect(listed(f)).toContain('Goa trip');
  });

  it('a resent join refused as no longer pending is settled by reading again: joined (#1323)', async () => {
    const f = await onHome(['goa', 'cabin']);
    f.backend.reply(
      'POST',
      answerPath(firstId),
      () => {
        // The first request joined; its reply was lost, and OkHttp's resend is refused.
        const world = f.backend.world,
          goa = world.invitedGroups.find(({ _id }) => _id === goaId)!;
        world.invitations[0].status = 'accepted';
        goa.members.push({
          user: { _id: alexId, name: 'Alex Rivera', email: 'alex@example.test' },
          role: 'member',
          joinedAt: iso,
        });
        world.groups.push(goa);
        world.groupsByAccount[alexId].push(goa);
        return refusal(400, 'INVITATION_NOT_PENDING', 'Invitation is no longer pending');
      },
      { once: true },
    );
    f.sent();
    await f.controller.answerInvitation(firstId, 'accept');
    await settle();
    expect(answered(f)).toHaveLength(1);
    expect(writes(f)).toEqual([`POST ${answerPath(firstId)}`]);
    expect(state(f)).toMatchObject({
      status: 'idle',
      notice: null,
      done: { kind: 'joined', message: 'You joined Goa trip', groupId: goaId },
    });
    expect(shown(f)).toEqual(['Cabin weekend']);
    // Home lists the Group from the server, without a refresh.
    expect(listed(f)).toContain('Goa trip');
  });

  it.each([
    [
      'answers 500',
      (f: Fixture) => f.backend.fault('GET', '/api/groups', { status: 500, body: 'empty' }),
    ],
    ['loses its reply', (f: Fixture) => f.backend.fault('GET', '/api/groups', 'lost-reply')],
  ])(
    'a join refused as no longer pending whose Groups read %s may have joined (#1323)',
    async (_name, failGroups) => {
      const f = await onHome();
      f.backend.reply(
        'POST',
        answerPath(firstId),
        () => {
          failGroups(f);
          return refusal(400, 'INVITATION_NOT_PENDING', 'Invitation is no longer pending');
        },
        { once: true },
      );
      await f.controller.answerInvitation(firstId, 'accept');
      await settle();
      expect(answered(f)).toHaveLength(1);
      // Neither joined nor refused: it can't be known, so it says so and keeps the row.
      expect(state(f)).toMatchObject({
        status: 'idle',
        done: null,
        notice: {
          invitationId: firstId,
          message: invitationWords.joinUnknown('Splitbook', 'Goa trip'),
        },
      });
      expect(shown(f)).toEqual(['Goa trip']);
    },
  );

  it('a lost reply after the server declined is settled by reading again: declined', async () => {
    const f = await onHome();
    f.backend.reply(
      'POST',
      answerPath(firstId),
      () => {
        f.backend.world.invitations[0].status = 'declined';
        throw new TypeError('Network request failed');
      },
      { once: true },
    );
    await f.controller.answerInvitation(firstId, 'decline');
    expect(answered(f)).toHaveLength(1);
    expect(state(f)).toMatchObject({ rows: [], done: { kind: 'declined' }, notice: null });
  });

  it('a lost reply with no read after it says it may have joined, and keeps the row', async () => {
    const f = await onHome();
    f.backend.fault('POST', answerPath(firstId), 'lost-reply', { once: true });
    f.backend.fault('GET', invitationsPath, 'lost-reply', { once: true });
    await f.controller.answerInvitation(firstId, 'accept');
    expect(answered(f)).toHaveLength(1);
    expect(state(f)).toMatchObject({
      status: 'idle',
      notice: {
        invitationId: firstId,
        message: invitationWords.joinUnknown('Splitbook', 'Goa trip'),
      },
    });
    expect(shown(f)).toEqual(['Goa trip']);
  });

  it('a decline’s dropped request is said, and the row stays', async () => {
    const f = await onHome();
    f.backend.fault('POST', answerPath(firstId), 'lost-reply', { once: true });
    await f.controller.answerInvitation(firstId, 'decline');
    expect(state(f).notice).toEqual({
      invitationId: firstId,
      message: invitationWords.declineNotSent,
    });
    expect(shown(f)).toEqual(['Goa trip']);
  });
});

describe('Offline', () => {
  it('keeps what was read this session, and its answers send nothing', async () => {
    const f = await onHome();
    f.backend.online = false;
    await f.controller.refresh();
    expect(f.controller.getSnapshot().offline.active).toBe(true);
    f.sent();
    await f.controller.answerInvitation(firstId, 'accept');
    await f.controller.answerInvitation(firstId, 'decline');
    expect(f.sent()).toEqual([]);
    expect(state(f)).toMatchObject({
      status: 'idle',
      rows: [expect.objectContaining({ id: firstId })],
    });
  });
});

describe('A new session', () => {
  it('signing out keeps nothing of the invitations', async () => {
    const f = await onHome();
    await f.controller.signOut();
    expect(state(f)).toMatchObject({ rows: [], status: 'idle', done: null, notice: null });
  });
});
