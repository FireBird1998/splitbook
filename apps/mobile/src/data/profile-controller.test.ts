import { describe, expect, it } from 'vitest';
import { testPhone, until } from '../test-utils/test-phone';
import { fakeSplitbook } from '../test-utils/fake-splitbook';
import { profileNeedsConnection, profileNotConfirmed, profilePath } from './profile';

// #1306: Settings › Account › Your profile. The member changes their display name and preferred
// currency, online only, sent once by Save (ADR 0006). Fictional people and Groups only.
const alexId = 'a00000000000000000000001';
const groupId = 'b00000000000000000000001';

function fixture() {
  const server = fakeSplitbook();
  const phone = testPhone(server);
  const controller = phone.open();
  /** The profile writes sent, as their bodies. */
  const patches = () =>
    server.requests
      .filter((r) => r.method === 'PATCH' && r.path === profilePath)
      .map((r) => r.body);
  const sent = (method: string, path: string) =>
    server.requests.filter((r) => r.method === method && r.url.pathname === path).length;
  return { server, phone, controller, patches, sent };
}
type Fixture = ReturnType<typeof fixture>;

/** Alex signs in, opens Settings, then Your profile, read until it can be edited. */
async function openProfile({ controller }: Fixture) {
  await controller.signIn('alex');
  controller.openSettings();
  controller.openProfile();
  expect(controller.getSnapshot().screen).toBe('profile');
  await until(controller, (s) => s.profile.status !== 'loading');
  return () => controller.getSnapshot().profile;
}

describe('Your profile (#1306)', () => {
  it('opens from Settings with the server’s name, email and preferred currency', async () => {
    const f = fixture();
    f.server.world.preferredCurrency[alexId] = 'JPY';
    const profile = await openProfile(f);
    expect(profile()).toMatchObject({
      status: 'editing',
      saved: { name: 'Alex Rivera', email: 'alex@example.test', preferredCurrency: 'JPY' },
      draft: { name: 'Alex Rivera', preferredCurrency: 'JPY' },
      message: null,
    });
    // Back with nothing changed returns to Settings at once.
    f.controller.back();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'settings',
      profile: { status: 'closed' },
    });
  });

  it('sends nothing until something changed, nor a name the server would refuse', async () => {
    const f = fixture();
    await openProfile(f);
    expect(await f.controller.saveProfile()).toBe(false);
    // Spaces alone are no name; the same name with spaces around it is no change.
    f.controller.editProfile({ name: '   ' });
    expect(await f.controller.saveProfile()).toBe(false);
    f.controller.editProfile({ name: '  Alex Rivera ' });
    expect(await f.controller.saveProfile()).toBe(false);
    f.controller.editProfile({ name: 'x'.repeat(101) });
    expect(await f.controller.saveProfile()).toBe(false);
    expect(f.patches()).toEqual([]);
  });

  it('saves only what changed, then shows the server’s name in Settings, the session and every member list', async () => {
    const f = fixture();
    await openProfile(f);
    // The Group's members, as read before the change.
    await f.controller.openGroup(groupId);
    f.controller.openMembers();
    f.controller.back();
    await f.controller.back();
    f.controller.openSettings();
    f.controller.openProfile();
    await until(f.controller, (s) => s.profile.status === 'editing');
    const sessions = f.sent('GET', '/api/auth/get-session');

    f.controller.editProfile({ name: '  Alex R. ', preferredCurrency: 'EUR' });
    expect(await f.controller.saveProfile()).toBe(true);
    expect(f.patches()).toEqual([{ name: 'Alex R.', preferredCurrency: 'EUR' }]);
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'settings',
      profile: { status: 'closed', snackbar: 'Profile saved' },
      auth: { status: 'authenticated', user: { id: alexId, name: 'Alex R.' } },
    });
    // The session was read again, and agrees.
    expect(f.sent('GET', '/api/auth/get-session')).toBe(sessions + 1);

    // A Group's members are read again when next shown, with the server's name.
    await f.controller.back();
    await f.controller.openGroup(groupId);
    await until(f.controller, (s) => s.detail.status === 'ready');
    const self = f.controller.getSnapshot().detail.data!.members.find((m) => m.user.id === alexId);
    expect(self!.user.name).toBe('Alex R.');

    // Only the name changes the next time: the currency is the server's already.
    await f.controller.back();
    f.controller.openSettings();
    expect(f.controller.getSnapshot().profile.snackbar).toBeNull();
    f.controller.openProfile();
    await until(f.controller, (s) => s.profile.status === 'editing');
    f.controller.editProfile({ name: 'Alex' });
    await f.controller.saveProfile();
    expect(f.patches().at(-1)).toEqual({ name: 'Alex' });
  });

  it('explains a refusal in the server’s words and keeps the changes, sending nothing more', async () => {
    const f = fixture();
    await openProfile(f);
    f.server.reply(
      'PATCH',
      profilePath,
      () =>
        Response.json(
          {
            error: 'Validation error',
            code: 'VALIDATION_ERROR',
            details: [{ path: ['preferredCurrency'], message: 'Choose a supported currency' }],
            status: 422,
          },
          { status: 422 },
        ),
      { once: true },
    );
    f.controller.editProfile({ preferredCurrency: 'EUR' });
    expect(await f.controller.saveProfile()).toBe(false);
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'profile',
      profile: {
        status: 'editing',
        draft: { preferredCurrency: 'EUR' },
        message: 'Your profile wasn’t saved. Choose a supported currency.',
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(f.patches()).toHaveLength(1);
    // Save again is the member's own choice, and it goes through.
    expect(await f.controller.saveProfile()).toBe(true);
    expect(f.patches()).toHaveLength(2);
  });

  it('never resends a Save whose reply was lost: a read says whether it was made', async () => {
    const f = fixture();
    await openProfile(f);
    f.server.fault('PATCH', profilePath, 'lost-reply', { once: true });
    f.controller.editProfile({ name: 'Alex R.' });
    expect(await f.controller.saveProfile()).toBe(false);
    expect(f.patches()).toHaveLength(1);
    expect(f.controller.getSnapshot().profile).toMatchObject({
      status: 'editing',
      draft: { name: 'Alex R.' },
      saved: { name: 'Alex Rivera' },
      message: profileNotConfirmed,
    });
  });

  it('counts a Save as made when its reply was lost but the server shows it', async () => {
    const f = fixture();
    await openProfile(f);
    f.server.reply(
      'PATCH',
      profilePath,
      () => {
        f.server.world.people.alex.name = 'Alex R.';
        throw new TypeError('Network request failed');
      },
      { once: true },
    );
    f.controller.editProfile({ name: 'Alex R.' });
    expect(await f.controller.saveProfile()).toBe(true);
    expect(f.patches()).toHaveLength(1);
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'settings',
      profile: { snackbar: 'Profile saved' },
      auth: { user: { name: 'Alex R.' } },
    });
  });

  it('needs a connection: the row does nothing offline, and Save says so', async () => {
    const f = fixture();
    const profile = await openProfile(f);
    f.controller.editProfile({ name: 'Alex R.' });
    f.phone.connect(false);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(await f.controller.saveProfile()).toBe(false);
    expect(profile()).toMatchObject({ status: 'editing', message: profileNeedsConnection });
    expect(f.patches()).toEqual([]);

    f.controller.discardProfile();
    expect(f.controller.getSnapshot().screen).toBe('settings');
    f.controller.openProfile();
    expect(f.controller.getSnapshot().screen).toBe('settings');
  });

  it('asks before Back throws changes away; Back again keeps editing', async () => {
    const f = fixture();
    const profile = await openProfile(f);
    f.controller.editProfile({ preferredCurrency: 'EUR' });
    f.controller.back();
    expect(f.controller.getSnapshot().screen).toBe('profile');
    expect(profile().discarding).toBe(true);
    f.controller.back();
    expect(profile()).toMatchObject({ discarding: false, draft: { preferredCurrency: 'EUR' } });
    f.controller.back();
    f.controller.keepEditingProfile();
    expect(profile().discarding).toBe(false);
    f.controller.back();
    f.controller.discardProfile();
    expect(f.controller.getSnapshot()).toMatchObject({
      screen: 'settings',
      profile: { status: 'closed', snackbar: null },
    });
    expect(f.patches()).toEqual([]);
  });

  it('holds Back while a Save is under way', async () => {
    const f = fixture();
    await openProfile(f);
    const held = f.server.hold('PATCH', profilePath);
    f.controller.editProfile({ name: 'Alex R.' });
    const saving = f.controller.saveProfile();
    await held.arrived;
    expect(f.controller.getSnapshot().profile.status).toBe('saving');
    f.controller.back();
    f.controller.discardProfile();
    expect(f.controller.getSnapshot().screen).toBe('profile');
    held.release();
    await saving;
    expect(f.controller.getSnapshot().screen).toBe('settings');
  });

  it('says so when the profile can’t be read, and reads it again on Try again', async () => {
    const f = fixture();
    f.server.reply(
      'GET',
      profilePath,
      () => Response.json({ error: 'Something went wrong' }, { status: 500 }),
      { once: true },
    );
    const profile = await openProfile(f);
    expect(profile()).toMatchObject({
      status: 'error',
      message: 'Couldn’t load your profile. Try again.',
    });
    await f.controller.retryProfile();
    expect(profile().status).toBe('editing');
  });
});

describe('a new Group starts in the preferred currency (#1306)', () => {
  it('starts in the preferred currency, as the web’s New Group does', async () => {
    const f = fixture();
    f.server.world.preferredCurrency[alexId] = 'EUR';
    await f.controller.signIn('alex');
    f.controller.startCreate();
    await f.controller.preferredCurrencySettled();
    expect(f.controller.getSnapshot().creation.draft.defaultCurrency).toBe('EUR');
  });

  it('follows a preferred currency just saved', async () => {
    const f = fixture();
    await openProfile(f);
    f.controller.editProfile({ preferredCurrency: 'JPY' });
    await f.controller.saveProfile();
    await f.controller.back();
    f.controller.startCreate();
    await f.controller.preferredCurrencySettled();
    expect(f.controller.getSnapshot().creation.draft.defaultCurrency).toBe('JPY');
  });

  it('never replaces a currency the member chose', async () => {
    const f = fixture();
    f.server.world.preferredCurrency[alexId] = 'EUR';
    await f.controller.signIn('alex');
    const held = f.server.hold('GET', profilePath);
    f.controller.startCreate();
    const starting = f.controller.preferredCurrencySettled();
    await held.arrived;
    f.controller.updateCreation({ defaultCurrency: 'USD' });
    held.release();
    await starting;
    expect(f.controller.getSnapshot().creation.draft.defaultCurrency).toBe('USD');
    // Nor on a later visit to the same form.
    await f.controller.back();
    f.controller.startCreate();
    await f.controller.preferredCurrencySettled();
    expect(f.controller.getSnapshot().creation.draft.defaultCurrency).toBe('USD');
  });

  it('keeps INR when the preference can’t be read', async () => {
    const f = fixture();
    await f.controller.signIn('alex');
    f.server.reply('GET', profilePath, () => Response.json({}, { status: 500 }), { once: true });
    f.controller.startCreate();
    await f.controller.preferredCurrencySettled();
    expect(f.controller.getSnapshot().creation.draft.defaultCurrency).toBe('INR');
  });
});
