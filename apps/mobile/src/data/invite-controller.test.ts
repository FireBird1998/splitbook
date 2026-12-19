import { describe, expect, it } from 'vitest';
import {
  alexId,
  groupId,
  onMembersPage,
  refusal,
  samId,
  type MembersFixture,
} from '../test-utils/members-fixture';
import { inviteWords } from './invite';

// The Invite sheet on Android (#1307): share the link, invite by email, make a new link. Fictional
// people and Groups only.
const linkPath = `/api/groups/${groupId}/invite-link`,
  invitePath = `/api/groups/${groupId}/invite`;
const origin = 'http://localhost:4147';

/** The server's invite link and email invitations, as the web keeps them. */
function inviting(f: MembersFixture, { code = 'deadbeef' as string | null } = {}) {
  const server = {
    code,
    expiresAt: '2026-11-22T12:00:00.000Z',
    pending: [] as string[],
    inviteBodies: [] as unknown[],
    nextCodes: ['cafe1234', 'beef5678'],
  };
  const link = () =>
    server.code
      ? {
          inviteCode: server.code,
          inviteUrl: `${origin}/join/${server.code}`,
          expiresAt: server.expiresAt,
        }
      : { inviteCode: null, inviteUrl: null, expiresAt: null };
  f.backend.reply('GET', linkPath, () => Response.json({ data: link(), status: 200 }));
  f.backend.reply('POST', linkPath, () => {
    server.code = server.nextCodes.shift()!;
    server.expiresAt = '2026-11-22T13:00:00.000Z';
    return Response.json({ data: link(), status: 201 }, { status: 201 });
  });
  f.backend.reply('POST', invitePath, ({ body }) => {
    server.inviteBodies.push(body);
    const email = String((body as { email?: unknown }).email).toLowerCase();
    if (server.pending.includes(email))
      return refusal(409, 'ALREADY_INVITED', 'This person has already been invited');
    server.pending.push(email);
    return Response.json(
      {
        data: {
          _id: 'd00000000000000000000001',
          group: { _id: groupId, name: 'Maple House', category: 'home' },
          invitedBy: { _id: alexId, name: 'Alex Rivera', email: 'alex@example.test', image: null },
          invitedEmail: email,
          status: 'pending',
          token: 'secret',
          expiresAt: '2026-11-22T12:00:00.000Z',
        },
        status: 201,
      },
      { status: 201 },
    );
  });
  return server;
}

const roles = { [alexId]: 'member', [samId]: 'admin' } as const;
const invite = (f: MembersFixture) => f.controller.getSnapshot().invite;
const writes = (f: MembersFixture) => f.sent().filter((call) => !call.startsWith('GET'));
/** Lets a read the sheet started land. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
async function offline(f: MembersFixture) {
  f.backend.online = false;
  await f.controller.refresh();
  expect(f.controller.getSnapshot().offline.active).toBe(true);
}

describe('Invite opens the Invite sheet', () => {
  it('opens on Members for any member, and reads the current link for its expiry', async () => {
    const f = await onMembersPage(roles);
    inviting(f);
    f.controller.openInvite();
    expect(invite(f)).toMatchObject({
      groupId,
      screen: 'members',
      status: 'open',
      linkKnown: false,
    });
    await settle();
    expect(invite(f).link).toEqual({
      code: 'deadbeef',
      url: `${origin}/join/deadbeef`,
      expiresAt: new Date('2026-11-22T12:00:00.000Z'),
    });
    expect(invite(f).linkKnown).toBe(true);
    // A read, never a write.
    expect(f.sent()).toEqual([`GET ${linkPath}`]);
  });

  it('opens over the Group’s own page too', async () => {
    const f = await onMembersPage(roles);
    inviting(f);
    await f.controller.back();
    expect(f.controller.getSnapshot().screen).toBe('group');
    f.controller.openInvite();
    expect(invite(f)).toMatchObject({ screen: 'group', status: 'open' });
    await f.controller.back();
    expect(invite(f).status).toBe('closed');
    expect(f.controller.getSnapshot().screen).toBe('group');
  });

  it('shows no date when there is no link, or it has expired', async () => {
    const f = await onMembersPage(roles);
    const server = inviting(f, { code: null });
    f.controller.openInvite();
    await settle();
    expect(invite(f)).toMatchObject({ link: null, linkKnown: true });
    f.controller.closeInvite();
    server.code = 'deadbeef';
    server.expiresAt = '2026-11-15T11:00:00.000Z';
    f.controller.openInvite();
    await settle();
    expect(invite(f)).toMatchObject({ link: null, linkKnown: true });
  });

  it('offline, opens with nothing read, and its choices send nothing', async () => {
    const f = await onMembersPage(roles);
    inviting(f);
    await offline(f);
    f.sent();
    f.controller.openInvite();
    expect(invite(f)).toMatchObject({ status: 'open', link: null, linkKnown: false });
    f.controller.startInviteByEmail();
    f.controller.reviewNewInviteLink();
    expect(invite(f).status).toBe('open');
    expect(f.sent()).toEqual([]);
  });

  it('Back closes the top-most sheet first, then the Invite sheet, then the page', async () => {
    const f = await onMembersPage(roles);
    inviting(f);
    f.controller.openInvite();
    f.controller.startInviteByEmail();
    f.controller.changeInviteEmail('priya@example.test');
    await f.controller.back();
    expect(invite(f)).toMatchObject({ status: 'open', email: '' });
    f.controller.reviewNewInviteLink();
    await f.controller.back();
    expect(invite(f).status).toBe('open');
    await f.controller.back();
    expect(invite(f).status).toBe('closed');
    expect(f.controller.getSnapshot().screen).toBe('members');
    expect(writes(f)).toEqual([]);
  });

  it('closes once the page is left', async () => {
    const f = await onMembersPage(roles);
    inviting(f);
    f.controller.openInvite();
    f.controller.closeInvite();
    f.controller.openInvite();
    f.controller.closeMembers();
    expect(invite(f).status).toBe('closed');
  });
});

describe('Invite by email', () => {
  const onEmail = async () => {
    const f = await onMembersPage(roles);
    const server = inviting(f);
    f.controller.openInvite();
    await settle();
    f.controller.startInviteByEmail();
    f.sent();
    return { f, server };
  };

  it('sends one trimmed address once, then closes with a Snackbar naming it', async () => {
    const { f, server } = await onEmail();
    f.controller.changeInviteEmail('  Priya@Example.com ');
    const held = f.backend.hold('POST', invitePath);
    const sending = f.controller.sendInvitation();
    await held.arrived;
    expect(invite(f).status).toBe('sending');
    // A second tap while it is sent sends nothing.
    await f.controller.sendInvitation();
    held.release();
    await sending;
    expect(server.inviteBodies).toEqual([{ email: 'Priya@Example.com' }]);
    expect(f.sent()).toEqual([`POST ${invitePath}`]);
    expect(invite(f)).toMatchObject({
      status: 'closed',
      groupId,
      screen: 'members',
      done: { kind: 'sent', message: 'Invitation sent to priya@example.com' },
    });
    f.controller.dismissInviteDone();
    expect(invite(f).done).toBeNull();
  });

  it('says an address isn’t valid at the field, and sends nothing', async () => {
    const { f } = await onEmail();
    await f.controller.sendInvitation();
    f.controller.changeInviteEmail('priya@');
    await f.controller.sendInvitation();
    expect(invite(f)).toMatchObject({ status: 'email', emailError: inviteWords.invalidEmail });
    f.controller.changeInviteEmail('priya@example.com');
    expect(invite(f).emailError).toBeNull();
    expect(writes(f)).toEqual([]);
  });

  it('says already invited at the field in the server’s words', async () => {
    const { f, server } = await onEmail();
    server.pending.push('priya@example.com');
    f.controller.changeInviteEmail('priya@example.com');
    await f.controller.sendInvitation();
    expect(invite(f)).toMatchObject({
      status: 'email',
      email: 'priya@example.com',
      emailError: 'This person has already been invited',
      message: null,
      done: null,
    });
  });

  it('says the server’s refusal of the address at the field', async () => {
    const { f } = await onEmail();
    f.backend.reply(
      'POST',
      invitePath,
      () => refusal(422, 'VALIDATION_ERROR', 'Invalid email address'),
      { once: true },
    );
    f.controller.changeInviteEmail('priya@example.com');
    await f.controller.sendInvitation();
    expect(invite(f)).toMatchObject({ status: 'email', emailError: inviteWords.invalidEmail });
  });

  it('reports a dropped request at the sheet and never sends it again', async () => {
    const { f, server } = await onEmail();
    f.controller.changeInviteEmail('priya@example.com');
    const held = f.backend.hold('POST', invitePath);
    const sending = f.controller.sendInvitation();
    await held.arrived;
    held.release('lost-reply');
    await sending;
    expect(invite(f)).toMatchObject({
      status: 'email',
      emailError: null,
      message: inviteWords.sendLost('Splitbook'),
    });
    expect(writes(f)).toEqual([`POST ${invitePath}`]);
    // Sending again, on the member's tap, is refused as already invited: it went.
    await f.controller.sendInvitation();
    expect(invite(f).emailError).toBe('This person has already been invited');
    expect(server.pending).toEqual(['priya@example.com']);
  });

  it('with every reply lost, never says nothing was sent again (#1323)', async () => {
    const { f, server } = await onEmail();
    f.controller.changeInviteEmail('priya@example.com');
    f.backend.reply(
      'POST',
      invitePath,
      ({ body }) => {
        // The first request is kept; Android's HTTP layer resends it, unseen by the app, and every
        // reply is lost. The server refuses the resends, so one invitation is kept.
        const email = String((body as { email?: unknown }).email).toLowerCase();
        if (!server.pending.includes(email)) server.pending.push(email);
        throw new TypeError('Network request failed');
      },
      { once: true },
    );
    await f.controller.sendInvitation();
    expect(writes(f)).toEqual([`POST ${invitePath}`]);
    expect(server.pending).toEqual(['priya@example.com']);
    expect(invite(f)).toMatchObject({
      status: 'email',
      emailError: null,
      message:
        'The connection dropped before Splitbook answered, so the invitation may have been sent. Sending again won’t invite them twice.',
    });
    expect(invite(f).message).not.toContain('Nothing was sent again');
  });

  it('keeps the address after a failure, with the reason', async () => {
    const { f } = await onEmail();
    f.backend.reply(
      'POST',
      invitePath,
      () => refusal(500, 'INTERNAL_ERROR', 'Internal server error'),
      { once: true },
    );
    f.controller.changeInviteEmail('priya@example.com');
    await f.controller.sendInvitation();
    expect(invite(f)).toMatchObject({ status: 'email', email: 'priya@example.com' });
    expect(invite(f).message).toMatch(/^The invitation wasn’t sent\. /);
  });

  it('sends nothing once offline', async () => {
    const { f } = await onEmail();
    f.controller.changeInviteEmail('priya@example.com');
    await offline(f);
    f.sent();
    await f.controller.sendInvitation();
    expect(invite(f).status).toBe('email');
    expect(f.sent()).toEqual([]);
  });

  it('closes once the Group refuses this member', async () => {
    const { f } = await onEmail();
    f.backend.reply('POST', invitePath, () => refusal(403, 'FORBIDDEN', 'Forbidden'), {
      once: true,
    });
    f.controller.changeInviteEmail('priya@example.com');
    await f.controller.sendInvitation();
    expect(invite(f).status).toBe('closed');
  });
});

describe('Make a new link', () => {
  const onConfirm = async () => {
    const f = await onMembersPage(roles);
    const server = inviting(f);
    f.controller.openInvite();
    await settle();
    f.controller.reviewNewInviteLink();
    f.sent();
    return { f, server };
  };

  it('asks first, then replaces the link once and offers to share the new one', async () => {
    const { f, server } = await onConfirm();
    expect(invite(f).status).toBe('confirm');
    expect(writes(f)).toEqual([]);
    const held = f.backend.hold('POST', linkPath);
    const making = f.controller.makeNewInviteLink();
    await held.arrived;
    expect(invite(f).status).toBe('renewing');
    await f.controller.makeNewInviteLink();
    held.release();
    await making;
    expect(server.code).toBe('cafe1234');
    expect(f.sent()).toEqual([`POST ${linkPath}`]);
    expect(invite(f)).toMatchObject({
      status: 'closed',
      done: { kind: 'link', message: 'New invite link ready' },
      link: { code: 'cafe1234' },
    });
  });

  it('Keep the current link sends nothing', async () => {
    const { f } = await onConfirm();
    f.controller.closeInvite();
    expect(invite(f).status).toBe('open');
    expect(writes(f)).toEqual([]);
  });

  it('settles a lost reply by reading the link again, never by posting again', async () => {
    const { f, server } = await onConfirm();
    const held = f.backend.hold('POST', linkPath);
    const making = f.controller.makeNewInviteLink();
    await held.arrived;
    held.release('lost-reply');
    await making;
    expect(f.sent()).toEqual([`POST ${linkPath}`, `GET ${linkPath}`]);
    expect(server.code).toBe('cafe1234');
    expect(invite(f)).toMatchObject({
      status: 'closed',
      done: { kind: 'link', message: 'New invite link ready' },
    });
  });

  it('says no new link was made when the link read again is the old one', async () => {
    const { f, server } = await onConfirm();
    f.backend.fault('POST', linkPath, 'lost-reply', { once: true });
    await f.controller.makeNewInviteLink();
    expect(f.sent()).toEqual([`POST ${linkPath}`, `GET ${linkPath}`]);
    expect(server.code).toBe('deadbeef');
    expect(invite(f)).toMatchObject({
      status: 'confirm',
      message: inviteWords.renewNotMade,
      done: null,
    });
  });

  it('says it may have been made when the link before wasn’t known', async () => {
    const f = await onMembersPage(roles);
    inviting(f);
    // The read for the expiry didn't land.
    f.backend.reply('GET', linkPath, () => refusal(500, 'INTERNAL_ERROR', 'Internal error'), {
      once: true,
    });
    f.controller.openInvite();
    await settle();
    expect(invite(f).linkKnown).toBe(false);
    f.controller.reviewNewInviteLink();
    f.backend.fault('POST', linkPath, 'lost-reply', { once: true });
    await f.controller.makeNewInviteLink();
    expect(invite(f)).toMatchObject({
      status: 'confirm',
      message: inviteWords.renewUnknown('Splitbook'),
      linkKnown: true,
    });
  });

  it('keeps the question after a refusal, with the reason', async () => {
    const { f } = await onConfirm();
    f.backend.reply('POST', linkPath, () => refusal(500, 'INTERNAL_ERROR', 'Internal error'), {
      once: true,
    });
    await f.controller.makeNewInviteLink();
    expect(invite(f).status).toBe('confirm');
    expect(invite(f).message).toMatch(/^No new link was made\. /);
    expect(writes(f)).toEqual([`POST ${linkPath}`]);
  });
});
