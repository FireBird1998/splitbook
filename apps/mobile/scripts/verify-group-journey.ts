/**
 * Ticket #52: public controller actions over real, isolated HTTP persistence.
 * Only uniquely named Groups created by this run may be archived during cleanup.
 * No database access, fixture resets, remote targets, or credential/link logging.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createMobileController, currentMonthKey, type MobileFetch } from '../src/data';
import { decodeStoredSession } from '../src/data/cookies';
import { parseInvitations } from '../src/data/invite';
import { localOrigin } from './verification-origin';
import { observe, reportVerifierFailure } from './verify-report';

const alexId = 'a00000000000000000000001';
const samId = 'a00000000000000000000002';
const priyaId = 'a00000000000000000000003';
const id = z.string().regex(/^[a-f\d]{24}$/i);
const groupRead = z.object({
  status: z.literal(200),
  data: z.object({
    members: z.array(z.object({ user: z.object({ _id: id }), role: z.string() })),
  }),
});
const groupList = z.object({
  status: z.literal(200),
  data: z.array(
    z.object({
      _id: id,
      name: z.string(),
      createdBy: id,
      members: z.array(z.object({ user: z.object({ _id: id }), role: z.string() })),
    }),
  ),
});

async function verify() {
  const apiBaseUrl = localOrigin();
  const runId = randomUUID();
  const householdName = `Mobile 52 household ${runId}`;
  const uncertainName = `Mobile 52 response loss ${runId}`;
  const resendName = `Mobile 52 transport resend ${runId}`;
  const restartName = `Mobile 203 restart while uncertain ${runId}`;
  const ownNames = new Set<string>();
  const checks: string[] = [];
  let archivedCount = 0;

  const makeActor = () => {
    let cookie: string | null = null;
    let pendingCode: string | null = null;
    // This device's account storage, kept across a restart like the app's own storage.
    let accountOwner: string | null = null;
    let cleanupPending = false;
    const groupCreations = new Map<string, unknown>();
    let requests = 0;
    // Every request the controller sends, as its method and path, in order.
    const sent: string[] = [];
    // The body of each Group settings write (#1305), in order.
    const groupPatchBodies: unknown[] = [];
    let createPosts = 0;
    let joinPosts = 0;
    let invitePosts = 0;
    let loseCreateResponse = false;
    let resendCreate = false;
    const createKeys: (string | null)[] = [];
    let loseInviteResponse = false;
    const transport: MobileFetch = async (url, init) => {
      requests += 1;
      const target = new URL(url);
      observe(target.origin === apiBaseUrl, 'A request attempted to leave the local backend.', {
        host: target.hostname,
      });
      sent.push(`${init.method ?? 'GET'} ${target.pathname}`);
      if (init.method === 'PATCH' && /^\/api\/groups\/[a-f\d]{24}$/i.test(target.pathname))
        groupPatchBodies.push(JSON.parse(String(init.body)));
      const creating = init.method === 'POST' && target.pathname === '/api/groups';
      const joining = init.method === 'POST' && target.pathname.startsWith('/api/join/');
      const generating = init.method === 'POST' && target.pathname.endsWith('/invite-link');
      if (creating) createPosts += 1;
      if (creating) createKeys.push(new Headers(init.headers).get('Idempotency-Key'));
      if (joining) joinPosts += 1;
      if (generating) invitePosts += 1;
      if (creating && resendCreate) {
        // Android's OkHttp resends an identical request after a pooled connection
        // drops the response. The first request really commits before it is resent.
        resendCreate = false;
        const lost = await fetch(url, { ...init, redirect: 'error' });
        await lost.arrayBuffer();
        observe(lost.status === 201, 'The first create before the resend did not commit.', {
          status: lost.status,
        });
        createPosts += 1;
        createKeys.push(new Headers(init.headers).get('Idempotency-Key'));
      }
      const response = await fetch(url, { ...init, redirect: 'error' });
      if (response.ok && ((creating && loseCreateResponse) || (generating && loseInviteResponse))) {
        // The real server has committed and completed its response. Lose only
        // delivery to the controller; never substitute persistence with a mock.
        await response.arrayBuffer();
        if (creating) loseCreateResponse = false;
        if (generating) loseInviteResponse = false;
        throw new Error('Simulated response loss after successful server completion.');
      }
      return response;
    };
    const dependencies = {
      fetch: transport,
      credentials: {
        load: async () => cookie,
        save: async (value: string) => {
          cookie = value;
        },
        clear: async () => {
          cookie = null;
        },
      },
      pendingInvitation: {
        load: async () => pendingCode,
        save: async (value: string) => {
          pendingCode = value;
        },
        clear: async () => {
          pendingCode = null;
        },
      },
      groupCreations: {
        load: async (accountId: string) => structuredClone(groupCreations.get(accountId) ?? null),
        save: async (accountId: string, value: unknown) => {
          groupCreations.set(accountId, structuredClone(value));
        },
        remove: async (accountId: string) => {
          groupCreations.delete(accountId);
        },
        clear: async () => {
          groupCreations.clear();
        },
      },
      accountLocal: {
        owner: {
          load: async () => accountOwner,
          save: async (value: string) => {
            accountOwner = value;
          },
          clear: async () => {
            accountOwner = null;
          },
        },
        cleanupMarker: {
          load: async () => cleanupPending,
          mark: async () => {
            cleanupPending = true;
          },
          clear: async () => {
            cleanupPending = false;
          },
        },
        stores: [{ clear: async () => groupCreations.clear() }],
      },
    };
    const build = () =>
      createMobileController(
        {
          apiBaseUrl,
          authOrigin: apiBaseUrl,
          inviteOrigin: apiBaseUrl,
          developmentPersonaEnabled: true,
        },
        { ...dependencies, newSubmissionKey: randomUUID },
      );
    let controller = build();
    return {
      get controller() {
        return controller;
      },
      get requests() {
        return requests;
      },
      get sent() {
        return sent;
      },
      get groupPatchBodies() {
        return groupPatchBodies;
      },
      get createPosts() {
        return createPosts;
      },
      get createKeys() {
        return createKeys;
      },
      get joinPosts() {
        return joinPosts;
      },
      get invitePosts() {
        return invitePosts;
      },
      get pendingCode() {
        return pendingCode;
      },
      loseNextCreateResponse() {
        loseCreateResponse = true;
      },
      resendNextCreate() {
        resendCreate = true;
      },
      loseNextInviteResponse() {
        loseInviteResponse = true;
      },
      restart() {
        controller.dispose();
        controller = build();
      },
      async authorized(path: string, method = 'GET', body?: unknown) {
        // The saved session is the cookie and, once verified, its account (#200).
        const session = cookie && decodeStoredSession(cookie, apiBaseUrl.startsWith('https:'));
        observe(session, 'The authorized read or cleanup has no session.', { path });
        observe(path.startsWith('/api/'), 'Only local API requests are permitted.', { path });
        return fetch(`${apiBaseUrl}${path}`, {
          method,
          headers: {
            Cookie: session.cookie,
            Origin: apiBaseUrl,
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          credentials: 'omit',
          redirect: 'error',
          signal: AbortSignal.timeout(20_000),
        });
      },
    };
  };

  const alex = makeActor();
  const sam = makeActor();
  const discoverOwnGroups = async () => {
    const response = await alex.authorized('/api/groups');
    observe(response.status === 200, 'Could not read Groups for this run.', {
      status: response.status,
    });
    return groupList
      .parse(await response.json())
      .data.filter(
        (group) =>
          ownNames.has(group.name) &&
          group.createdBy === alexId &&
          group.members.some((member) => member.user._id === alexId && member.role === 'admin'),
      );
  };

  try {
    await alex.controller.signIn('alex');
    observe(alex.controller.getSnapshot().auth.user?.id === alexId, 'Alex did not sign in.', {
      user: alex.controller.getSnapshot().auth.user?.id ?? null,
    });
    ownNames.add(householdName);
    alex.controller.startCreate();
    // New Group reads the preferred currency (#1306); it lands before the create is sent.
    await alex.controller.preferredCurrencySettled();
    alex.controller.updateCreation({
      name: householdName,
      description: 'Fictional native invitation verification.',
      category: 'home',
      defaultCurrency: 'INR',
      startDate: '',
      endDate: '',
    });
    const beforeCreate = alex.sent.length;
    await alex.controller.createGroup();
    const ownGroups = await discoverOwnGroups();
    const household = ownGroups.find((group) => group.name === householdName);
    observe(household, 'The created Household was absent from an authorized read.', {
      found: false,
      groups: ownGroups.map((group) => group.name),
    });
    observe(
      ownGroups.filter((group) => group.name === householdName).length === 1,
      'Creation saved more than one Household.',
      { named: ownGroups.filter((group) => group.name === householdName).length },
    );
    // Nothing opens it again: a confirmed create opens the Group the way Home does (#189).
    const opened = alex.controller.getSnapshot();
    const created = opened.detail;
    observe(
      opened.screen === 'group' && created.status === 'ready' && created.data?.id === household._id,
      'Created Group detail did not open.',
      { screen: opened.screen, status: created.status, id: created.data?.id ?? null },
    );
    observe(
      created.data.category === 'home' && created.data.defaultCurrency === 'INR',
      'Theme or currency did not persist.',
      { category: created.data.category, currency: created.data.defaultCurrency },
    );
    observe(
      created.data.startDate === null && created.data.endDate === null,
      'Household unexpectedly acquired Trip dates.',
      { startDate: created.data.startDate, endDate: created.data.endDate },
    );
    observe(
      created.data.members.length === 1 &&
        created.data.members[0].user.id === alexId &&
        created.data.members[0].role === 'admin',
      'The creator was not the sole initial admin.',
      {
        members: created.data.members.map((member) => ({ id: member.user.id, role: member.role })),
      },
    );
    checks.push('Household creation and authorized persisted read-back');
    const householdPath = `/api/groups/${household._id}`;
    assert.deepEqual(
      alex.sent.slice(beforeCreate),
      [
        'POST /api/groups',
        `GET ${householdPath}`,
        `GET ${householdPath}/expenses`,
        `GET ${householdPath}/balances`,
        // Then the Groups list, on purpose: the create made the saved list obsolete, so it is read
        // again once the Group has opened, as after a join, and an offline restart lists it (#283).
        'GET /api/groups',
      ],
      'The created Household was not read, then its Expenses, then its Balances, then the Groups list.',
    );
    const { financial } = opened;
    observe(
      financial.groupId === household._id &&
        financial.month === currentMonthKey() &&
        financial.expenses.month === financial.month &&
        financial.expenses.status === 'ready' &&
        financial.expenses.data.length === 0 &&
        financial.balances.status === 'ready',
      'The created Household did not open on the current Month with its Expenses and Balances.',
      {
        groupId: financial.groupId,
        month: financial.month,
        expensesMonth: financial.expenses.month,
        expenses: financial.expenses.status,
        rows: financial.expenses.data.length,
        balances: financial.balances.status,
      },
    );
    checks.push(
      'A created Household opens on the current Month with its Expenses and Balances read, with no openGroup',
    );

    const invitationUrl = await alex.controller.loadInviteLink();
    observe(invitationUrl, 'No invitation link was returned.', { invitationUrl });
    const invitation = new URL(invitationUrl);
    observe(
      invitation.origin === apiBaseUrl && /^\/join\/[a-f\d]{8}$/.test(invitation.pathname),
      'The invitation was not a canonical local web link.',
      {
        local: invitation.origin === apiBaseUrl,
        joinPath: /^\/join\/[a-f\d]{8}$/.test(invitation.pathname),
      },
    );
    const generations = alex.invitePosts;
    observe(
      (await alex.controller.loadInviteLink()) === invitationUrl &&
        alex.invitePosts === generations,
      'Reading the current invite unexpectedly rotated it.',
      { invitePosts: alex.invitePosts, generations },
    );
    checks.push('Canonical invite link and reuse without rotation');
    await alex.controller.signOut();

    await sam.controller.restore();
    await sam.controller.openInvitation(invitationUrl);
    observe(
      sam.controller.getSnapshot().invitation.preview?.id === household._id,
      'Anonymous invitation preview did not load.',
      { preview: sam.controller.getSnapshot().invitation.preview?.id ?? null },
    );
    observe(
      sam.controller.getSnapshot().auth.status === 'signed-out' && sam.joinPosts === 0,
      'Opening a public preview changed membership or authentication.',
      { status: sam.controller.getSnapshot().auth.status, joinPosts: sam.joinPosts },
    );
    observe(sam.pendingCode, 'The invitation destination was not retained.', {
      pendingCode: sam.pendingCode ?? null,
    });
    sam.restart();
    await sam.controller.restore();
    observe(
      sam.controller.getSnapshot().invitation.preview?.id === household._id,
      'The pending invitation did not survive a controller restart.',
      { preview: sam.controller.getSnapshot().invitation.preview?.id ?? null },
    );
    await sam.controller.signIn('sam');
    observe(sam.controller.getSnapshot().auth.user?.id === samId, 'Sam did not sign in.', {
      user: sam.controller.getSnapshot().auth.user?.id ?? null,
    });
    observe(
      sam.controller.getSnapshot().invitation.preview?.id === household._id,
      'Sign-in lost the pending invitation.',
      { preview: sam.controller.getSnapshot().invitation.preview?.id ?? null },
    );
    observe(sam.joinPosts === 0, 'Sign-in automatically joined the Group.', {
      joinPosts: sam.joinPosts,
    });
    const beforeJoining = (await sam.authorized(`/api/groups/${household._id}`)).status;
    observe(
      beforeJoining === 403,
      'Preview or sign-in granted membership before explicit joining.',
      { status: beforeJoining },
    );
    await sam.controller.joinInvitation();
    await sam.controller.openGroup(household._id);
    const joined = sam.controller.getSnapshot().detail;
    observe(
      joined.status === 'ready' &&
        joined.data !== null &&
        joined.data.members.some((member) => member.user.id === samId),
      'Explicit joining did not grant authorized Group access.',
      {
        status: joined.status,
        members: joined.data?.members.map((member) => member.user.id) ?? null,
      },
    );
    observe(joined.data.members.length === 2, 'Joining produced an unexpected member count.', {
      members: joined.data.members.length,
    });
    checks.push('Public preview, restart/auth continuation, and explicit joining');

    await sam.controller.openInvitation(invitationUrl);
    await sam.controller.joinInvitation();
    await sam.controller.openGroup(household._id);
    observe(
      sam.controller.getSnapshot().detail.data?.members.length === 2,
      'Reopening an invitation duplicated membership.',
      { members: sam.controller.getSnapshot().detail.data?.members.length ?? null },
    );
    await alex.controller.signIn('alex');
    await alex.controller.openGroup(household._id);
    observe(
      alex.controller.getSnapshot().detail.data?.members.length === 2,
      'The creator could not read the joined member.',
      { members: alex.controller.getSnapshot().detail.data?.members.length ?? null },
    );
    checks.push('Existing-member reopening and both personas reading the same Group');

    // #1252: on Members, Alex makes Sam an admin, then a member again, each read back from the
    // server. Sam, made a member while his own Members page still showed him as an admin, is
    // refused (403) as a refusal: his phone keeps the Group and shows the member's view.
    const serverRole = async (userId: string) => {
      const response = await alex.authorized(`/api/groups/${household._id}`);
      observe(response.status === 200, 'Could not read the Household back.', {
        status: response.status,
      });
      return groupRead
        .parse(await response.json())
        .data.members.find((member) => member.user._id === userId)?.role;
    };
    alex.controller.openMembers();
    const samName = alex.controller
      .getSnapshot()
      .detail.data?.members.find((member) => member.user.id === samId)?.user.name;
    observe(samName, 'Alex’s Members page did not list Sam.', {});
    await alex.controller.changeMemberRole(samId, 'admin');
    observe(
      alex.controller.getSnapshot().memberRole.done === `${samName} is now an admin` &&
        alex.controller.getSnapshot().detail.data?.members.find((m) => m.user.id === samId)
          ?.role === 'admin' &&
        (await serverRole(samId)) === 'admin',
      'Make admin did not reach the server or was not read back.',
      { snapshot: alex.controller.getSnapshot().memberRole.status },
    );
    await sam.controller.openGroup(household._id);
    sam.controller.openMembers();
    // Sam read the Group moments ago, as a member: Retry reads it again, now as an admin.
    await sam.controller.refresh();
    observe(
      sam.controller.getSnapshot().detail.data?.members.find((m) => m.user.id === samId)?.role ===
        'admin',
      'Sam’s Members page did not show him as an admin after a fresh read.',
      {},
    );
    await alex.controller.changeMemberRole(samId, 'member');
    observe(
      alex.controller.getSnapshot().memberRole.done === `${samName} is now a member` &&
        (await serverRole(samId)) === 'member',
      'Make member did not reach the server or was not read back.',
      { snapshot: alex.controller.getSnapshot().memberRole.status },
    );
    const samPatches = () =>
      sam.sent.filter((call) => call.startsWith('PATCH ') && call.includes('/members/')).length;
    const samPatchesBefore = samPatches();
    await sam.controller.changeMemberRole(alexId, 'member');
    const samView = sam.controller.getSnapshot();
    observe(
      samPatches() === samPatchesBefore + 1 &&
        samView.memberRole.status === 'failed' &&
        samView.memberRole.message === `You’re no longer an admin of ${householdName}.` &&
        samView.detail.status === 'ready' &&
        samView.detail.data?.members.find((m) => m.user.id === samId)?.role === 'member' &&
        samView.groups.data.some((group) => group.id === household._id) &&
        (await serverRole(alexId)) === 'admin',
      'A role change refused for a lost admin role was not handled as a refusal.',
      {
        patches: samPatches() - samPatchesBefore,
        status: samView.memberRole.status,
        detail: samView.detail.status,
      },
    );
    checks.push('Make admin and Make member read back, and a lost admin role refused in place');

    // #1305: on Members, Alex edits the Household's name and description; only those two fields
    // are sent, the page shows what the server read back, and Activity records it. Sam, a member
    // again, is offered no edit and sends nothing. Alex then puts the name back for the checks
    // after this one, sending the name alone.
    const groupDetails = z.object({
      status: z.literal(200),
      data: z.object({ name: z.string(), description: z.string().optional() }),
    });
    const serverDetails = async () => {
      const response = await alex.authorized(`/api/groups/${household._id}`);
      observe(response.status === 200, 'Could not read the Household’s details back.', {
        status: response.status,
      });
      return groupDetails.parse(await response.json()).data;
    };
    const editedName = `${householdName} edited`;
    const editedDescription = `Edited on Android ${runId}`;
    const bodiesBefore = alex.groupPatchBodies.length;
    alex.controller.openGroupEdit();
    observe(
      alex.controller.getSnapshot().groupEdit.status === 'editing',
      'Edit Group details did not open for an admin.',
      { status: alex.controller.getSnapshot().groupEdit.status },
    );
    alex.controller.changeGroupEdit({ name: editedName, description: editedDescription });
    await alex.controller.saveGroupEdit();
    const edited = alex.controller.getSnapshot();
    const editedOnServer = await serverDetails();
    observe(
      edited.groupEdit.status === 'closed' &&
        edited.groupEdit.done === 'Group details saved' &&
        edited.detail.data?.name === editedName &&
        edited.detail.data?.description === editedDescription &&
        editedOnServer.name === editedName &&
        editedOnServer.description === editedDescription,
      'Edit Group details did not reach the server or was not read back.',
      {
        status: edited.groupEdit.status,
        message: edited.groupEdit.message,
        shownName: edited.detail.data?.name === editedName,
        serverName: editedOnServer.name === editedName,
      },
    );
    assert.deepEqual(alex.groupPatchBodies.slice(bodiesBefore), [
      { name: editedName, description: editedDescription },
    ]);
    const activity = await alex.authorized(`/api/groups/${household._id}/activity`);
    observe(
      activity.status === 200 && (await activity.text()).includes('group_updated'),
      'Activity did not record the Group details change.',
      { status: activity.status },
    );
    const samGroupWrites = () =>
      sam.sent.filter((call) => call === `PATCH /api/groups/${household._id}`).length;
    const samWritesBefore = samGroupWrites();
    sam.controller.openGroupEdit();
    await sam.controller.saveGroupEdit();
    observe(
      sam.controller.getSnapshot().groupEdit.status === 'closed' &&
        samGroupWrites() === samWritesBefore,
      'A member who is not an admin could edit Group details.',
      { status: sam.controller.getSnapshot().groupEdit.status },
    );
    alex.controller.openGroupEdit();
    alex.controller.changeGroupEdit({ name: householdName });
    await alex.controller.saveGroupEdit();
    observe(
      alex.controller.getSnapshot().detail.data?.name === householdName &&
        (await serverDetails()).name === householdName,
      'Putting the Household’s name back did not reach the server.',
      { status: alex.controller.getSnapshot().groupEdit.status },
    );
    assert.deepEqual(alex.groupPatchBodies.slice(bodiesBefore + 1), [{ name: householdName }]);
    await sam.controller.back();
    await alex.controller.back();
    checks.push('Edit Group details sends only the changes, is read back and is admin only');

    // #1309: the Household's Currencies, with nothing recorded yet. Alex adds EUR and JPY, then
    // changes the Main currency to USD and back, each read back from the server. Sam, a member,
    // is offered neither Remove nor Change and sends nothing; the server refuses his removal. Alex
    // confirms a change to GBP, but records an Expense of his own in EUR before sending it: the
    // server refuses the change as locked, and the screen then reads the lock. Removing EUR is
    // refused in the server's sentence and it stays; JPY, which nothing uses, is removed.
    const householdCurrencies = `/api/groups/${household._id}/currencies`;
    const currencySettings = z.object({
      status: z.literal(200),
      data: z.object({
        mainCurrency: z.object({ code: z.string(), locked: z.boolean() }),
        extraCurrencies: z.array(z.object({ code: z.string() })),
      }),
    });
    const serverCurrencies = async () => {
      const response = await alex.authorized(householdCurrencies);
      observe(response.status === 200, 'Could not read the Household’s currencies back.', {
        status: response.status,
      });
      const { data } = currencySettings.parse(await response.json());
      return { main: data.mainCurrency, extras: data.extraCurrencies.map(({ code }) => code) };
    };
    const alexCurrencies = () => alex.controller.getSnapshot().groupCurrencies.data;
    const changeMain = async (code: string) => {
      alex.controller.openMainCurrencyChange();
      alex.controller.chooseMainCurrency(code);
      await alex.controller.changeMainCurrency();
    };
    await alex.controller.openCurrencies(household._id);
    observe(
      alexCurrencies()?.mainCurrency.code === 'INR' &&
        alexCurrencies()?.mainCurrency.locked === false,
      'The Household’s Currencies did not open unlocked in INR.',
      { main: alexCurrencies()?.mainCurrency ?? null },
    );
    for (const code of ['EUR', 'JPY'])
      observe(await alex.controller.addGroupCurrency(code), 'Could not add an Extra currency.', {
        code,
      });
    const mainBodiesBefore = alex.groupPatchBodies.length;
    await changeMain('USD');
    const toUsd = await serverCurrencies();
    observe(
      alex.controller.getSnapshot().currencyAdmin.done === 'The Main currency is now USD' &&
        alexCurrencies()?.mainCurrency.code === 'USD' &&
        alex.controller.getSnapshot().detail.data?.defaultCurrency === 'USD' &&
        toUsd.main.code === 'USD' &&
        toUsd.extras.join() === 'EUR,JPY',
      'Changing the Main currency did not reach the server or was not read back.',
      {
        status: alex.controller.getSnapshot().currencyAdmin.status,
        message: alex.controller.getSnapshot().currencyAdmin.message,
        server: toUsd.main.code,
      },
    );
    await changeMain('INR');
    observe(
      alexCurrencies()?.mainCurrency.code === 'INR' &&
        (await serverCurrencies()).main.code === 'INR',
      'Changing the Main currency back to INR did not reach the server.',
      { status: alex.controller.getSnapshot().currencyAdmin.status },
    );
    assert.deepEqual(alex.groupPatchBodies.slice(mainBodiesBefore), [
      { defaultCurrency: 'USD' },
      { defaultCurrency: 'INR' },
    ]);
    const samCurrencyWrites = () =>
      sam.sent.filter(
        (call) =>
          (call.startsWith('DELETE ') && call.includes('/currencies/')) ||
          call === `PATCH /api/groups/${household._id}`,
      ).length;
    const samCurrencyWritesBefore = samCurrencyWrites();
    await sam.controller.openGroup(household._id);
    await sam.controller.openCurrencies(household._id);
    sam.controller.reviewRemoveCurrency('JPY');
    await sam.controller.removeCurrency();
    sam.controller.openMainCurrencyChange();
    await sam.controller.changeMainCurrency();
    observe(
      sam.controller.getSnapshot().currenciesOpenFor === household._id &&
        sam.controller.getSnapshot().currencyAdmin.status === 'closed' &&
        samCurrencyWrites() === samCurrencyWritesBefore,
      'A member who is not an admin could remove a currency or change the Main currency.',
      { status: sam.controller.getSnapshot().currencyAdmin.status },
    );
    const samRemoval = await sam.authorized(`${householdCurrencies}/JPY`, 'DELETE');
    observe(samRemoval.status === 403, 'The server let a member remove an Extra currency.', {
      status: samRemoval.status,
    });
    sam.controller.closeCurrencies();
    // Confirmed before the Expense, sent after it: the phone still shows the Main currency unlocked.
    alex.controller.openMainCurrencyChange();
    alex.controller.chooseMainCurrency('GBP');
    const currencyTagId = z
      .object({ data: z.object({ tags: z.array(z.object({ _id: id })) }) })
      .parse(await (await alex.authorized(`/api/groups/${household._id}`)).json()).data.tags[0]._id;
    // Alex's own Expense, paid and shared by him alone, so no balance is left between them.
    const euroExpense = await alex.authorized(`/api/groups/${household._id}/expenses`, 'POST', {
      description: 'Mobile 1309 euro cost',
      amount: 12,
      currency: 'EUR',
      date: new Date().toISOString(),
      category: 'other',
      tagId: currencyTagId,
      paidBy: [{ user: alexId, amount: 12 }],
      splitMethod: 'unequal',
      splitBetween: [{ user: alexId, amount: 12 }],
    });
    observe(euroExpense.status === 201, 'Could not record an Expense in EUR.', {
      status: euroExpense.status,
    });
    await alex.controller.changeMainCurrency();
    const lockedChange = alex.controller.getSnapshot().currencyAdmin;
    observe(
      lockedChange.status === 'refused' &&
        lockedChange.message === 'Currency cannot change after this Group has financial records.' &&
        alexCurrencies()?.mainCurrency.locked === true &&
        (await serverCurrencies()).main.code === 'INR',
      'A Main currency change after money was recorded was not refused in the server’s words.',
      { status: lockedChange.status, message: lockedChange.message },
    );
    alex.controller.closeCurrencyAdmin();
    alex.controller.reviewRemoveCurrency('EUR');
    await alex.controller.removeCurrency();
    const inUse = alex.controller.getSnapshot().currencyAdmin;
    observe(
      inUse.status === 'refused' &&
        inUse.message === `EUR can’t be removed while ${householdName} uses it.` &&
        alexCurrencies()?.extraCurrencies.some(({ code }) => code === 'EUR') === true &&
        (await serverCurrencies()).extras.includes('EUR'),
      'Removing a currency in use was not refused in the server’s sentence.',
      { status: inUse.status, message: inUse.message },
    );
    alex.controller.closeCurrencyAdmin();
    alex.controller.reviewRemoveCurrency('JPY');
    await alex.controller.removeCurrency();
    const afterCurrencyRemoval = await serverCurrencies();
    observe(
      alex.controller.getSnapshot().currencyAdmin.done === 'JPY removed' &&
        alexCurrencies()
          ?.extraCurrencies.map(({ code }) => code)
          .join() === 'EUR' &&
        afterCurrencyRemoval.extras.join() === 'EUR',
      'Removing an unused Extra currency did not reach the server or was not read back.',
      {
        status: alex.controller.getSnapshot().currencyAdmin.status,
        message: alex.controller.getSnapshot().currencyAdmin.message,
        server: afterCurrencyRemoval.extras,
      },
    );
    const currencyActivity = await alex.authorized(`/api/groups/${household._id}/activity`);
    const currencyActivityText = await currencyActivity.text();
    observe(
      currencyActivity.status === 200 &&
        currencyActivityText.includes('alternateCurrencies') &&
        currencyActivityText.includes('defaultCurrency'),
      'Activity did not record the currency changes.',
      { status: currencyActivity.status },
    );
    alex.controller.closeCurrencies();
    checks.push(
      'An admin changes the Main currency until money is recorded and removes an unused Extra currency; in use, locked and member refusals hold',
    );

    // #1253: Alex removes Sam on Members. Sam owes him first, so the server refuses in its own
    // words, with Balances; once Sam has paid him back, the removal goes through and is read back.
    // Sam then rejoins by the invite link, for the checks after this one.
    const householdTags = z.object({ data: z.object({ tags: z.array(z.object({ _id: id })) }) });
    const tagId = householdTags.parse(
      await (await alex.authorized(`/api/groups/${household._id}`)).json(),
    ).data.tags[0]._id;
    const pays = async (payer: typeof alex, payerId: string, forId: string) => {
      const response = await payer.authorized(`/api/groups/${household._id}/expenses`, 'POST', {
        description: 'Mobile 1253 shared cost',
        amount: 300,
        currency: 'INR',
        date: new Date().toISOString(),
        category: 'other',
        tagId,
        paidBy: [{ user: payerId, amount: 300 }],
        splitMethod: 'unequal',
        splitBetween: [{ user: forId, amount: 300 }],
      });
      observe(response.status === 201, 'Could not record an Expense for the removal check.', {
        status: response.status,
      });
    };
    await pays(alex, alexId, samId);
    alex.controller.openMembers();
    alex.controller.reviewRemoveMember(samId);
    await alex.controller.removeMember();
    const notSettled = alex.controller.getSnapshot().memberRemoval;
    observe(
      notSettled.status === 'refused' &&
        notSettled.code === 'OPEN_BALANCE' &&
        notSettled.check === 'balances' &&
        !!notSettled.message?.startsWith(`${samName} owes`) &&
        notSettled.message.endsWith('Settle up before removing them.') &&
        (await serverRole(samId)) === 'member',
      'Removing a member who isn’t settled up was not refused in the server’s words.',
      { status: notSettled.status, code: notSettled.code, check: notSettled.check },
    );
    alex.controller.cancelRemoveMember();
    await pays(sam, samId, alexId);
    alex.controller.reviewRemoveMember(samId);
    await alex.controller.removeMember();
    const afterRemoval = alex.controller.getSnapshot();
    observe(
      afterRemoval.memberRemoval.status === 'closed' &&
        afterRemoval.memberRole.done === `${samName} was removed from ${householdName}` &&
        !afterRemoval.detail.data?.members.some((m) => m.user.id === samId) &&
        (await serverRole(samId)) === undefined,
      'The removal did not reach the server or was not read back.',
      { removal: afterRemoval.memberRemoval.status, done: afterRemoval.memberRole.done },
    );
    await alex.controller.back();
    await sam.controller.openInvitation(invitationUrl);
    await sam.controller.joinInvitation();
    observe((await serverRole(samId)) === 'member', 'Sam could not rejoin after the removal.', {});
    checks.push('A removal refused while not settled up, then made and read back');

    const beforeRejectedLink = sam.requests;
    await sam.controller.openInvitation('https://unsupported.example.invalid/join/00000000');
    observe(
      sam.requests === beforeRejectedLink,
      'An unsupported invite origin reached the transport.',
      { requests: sam.requests - beforeRejectedLink },
    );
    observe(
      sam.controller.getSnapshot().invitation.status === 'invalid',
      'An unsupported invite origin was not rejected.',
      { status: sam.controller.getSnapshot().invitation.status },
    );
    let unavailableUrl: string | null = null;
    for (const code of ['00000000', 'ffffffff', '11111111']) {
      const response = await fetch(`${apiBaseUrl}/api/join/${code}`, {
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 404) {
        unavailableUrl = `${apiBaseUrl}/join/${code}`;
        break;
      }
    }
    observe(unavailableUrl, 'The unavailable-link fixture candidates unexpectedly exist.', {
      unavailableUrl,
    });
    await sam.controller.openInvitation(unavailableUrl);
    observe(
      sam.controller.getSnapshot().invitation.status === 'invalid',
      'An invalid or expired invitation did not show the unavailable state.',
      { status: sam.controller.getSnapshot().invitation.status },
    );
    checks.push('Unsupported origins rejected before fetch and unavailable invite recovery');

    ownNames.add(uncertainName);
    alex.controller.startCreate();
    // New Group reads the preferred currency (#1306); it lands before the create is sent.
    await alex.controller.preferredCurrencySettled();
    alex.controller.updateCreation({
      name: uncertainName,
      description: 'Response lost after a real server commit.',
      category: 'home',
      defaultCurrency: 'INR',
      startDate: '',
      endDate: '',
    });
    const beforeUncertainCreate = alex.createPosts;
    alex.loseNextCreateResponse();
    await alex.controller.createGroup();
    const uncertain = alex.controller.getSnapshot().creation;
    observe(
      uncertain.status === 'uncertain' && uncertain.draft.name === uncertainName,
      'A lost create response did not retain an uncertain form.',
      { status: uncertain.status, name: uncertain.draft.name },
    );
    await alex.controller.createGroup();
    observe(
      alex.createPosts === beforeUncertainCreate + 1,
      'The unresolved Group create was submitted again.',
      { createPosts: alex.createPosts - beforeUncertainCreate },
    );
    const afterResponseLoss = await discoverOwnGroups();
    const reconciled = afterResponseLoss.filter((group) => group.name === uncertainName);
    observe(
      reconciled.length === 1,
      'Authorized Group reads did not find exactly one committed Group.',
      { committed: reconciled.length },
    );
    checks.push(
      'Committed create response loss, retained input, blocked resubmit, and read reconciliation',
    );

    // After reviewing Groups, an explicit retry of unchanged details reuses the key.
    alex.controller.resumeCreationAfterCheck();
    await alex.controller.createGroup();
    const retried = alex.controller.getSnapshot();
    observe(
      alex.createPosts === beforeUncertainCreate + 2 &&
        alex.createKeys.at(-1) === alex.createKeys.at(-2) &&
        retried.screen === 'group' &&
        retried.detail.data?.id === reconciled[0]._id,
      'An explicit retry did not return the Group its lost response created.',
      {
        createPosts: alex.createPosts - beforeUncertainCreate,
        keys: alex.createKeys.slice(-2),
        screen: retried.screen,
        opened: retried.detail.data?.id ?? null,
        committed: reconciled[0]?._id,
      },
    );
    const retriedSaved = (await discoverOwnGroups()).filter(
      (group) => group.name === uncertainName,
    ).length;
    observe(retriedSaved === 1, 'An explicit retry of a committed create saved a second Group.', {
      saved: retriedSaved,
    });
    const timesListed = () =>
      alex.controller.getSnapshot().groups.data.filter((group) => group.id === reconciled[0]._id)
        .length;
    observe(timesListed() === 1, 'An explicit retry listed the returned Group twice.', {
      listed: timesListed(),
    });
    await alex.controller.back();
    observe(timesListed() === 1, 'Returning to Groups listed the retried Group twice.', {
      listed: timesListed(),
    });
    checks.push('Explicit retry of a committed create returns the same Group, listed once');

    ownNames.add(resendName);
    alex.controller.startCreate();
    // New Group reads the preferred currency (#1306); it lands before the create is sent.
    await alex.controller.preferredCurrencySettled();
    alex.controller.updateCreation({
      name: resendName,
      description: 'An identical request resent after its response was lost.',
      category: 'home',
      defaultCurrency: 'INR',
      startDate: '',
      endDate: '',
    });
    const beforeResend = alex.createPosts;
    alex.resendNextCreate();
    await alex.controller.createGroup();
    const resent = await discoverOwnGroups();
    const resentGroups = resent.filter((group) => group.name === resendName);
    observe(
      alex.createPosts === beforeResend + 2 &&
        alex.createKeys.at(-1) !== null &&
        alex.createKeys.at(-1) === alex.createKeys.at(-2),
      'The resent create did not carry the same Idempotency-Key twice.',
      { createPosts: alex.createPosts - beforeResend, keys: alex.createKeys.slice(-2) },
    );
    observe(
      resentGroups.length === 1 &&
        alex.controller.getSnapshot().detail.data?.id === resentGroups[0]._id,
      'A transport-level resend of Group creation saved a second Group.',
      { saved: resentGroups.length, opened: alex.controller.getSnapshot().detail.data?.id ?? null },
    );
    checks.push('Transport-level resend of a committed create saves one Group');

    // The app restarts while a create is uncertain: it reopens uncertain, and resubmitting
    // the same details reuses the stored key.
    ownNames.add(restartName);
    alex.controller.startCreate();
    // New Group reads the preferred currency (#1306); it lands before the create is sent.
    await alex.controller.preferredCurrencySettled();
    alex.controller.updateCreation({
      name: restartName,
      description: 'Response lost after a real server commit, then the app restarted.',
      category: 'home',
      defaultCurrency: 'INR',
      startDate: '',
      endDate: '',
    });
    const beforeRestart = alex.createPosts;
    alex.loseNextCreateResponse();
    await alex.controller.createGroup();
    alex.restart();
    await alex.controller.restore();
    const reopened = alex.controller.getSnapshot().creation;
    observe(
      reopened.status === 'uncertain' && reopened.draft.name === restartName,
      'A restart lost the Group being created.',
      { status: reopened.status, name: reopened.draft.name },
    );
    observe(alex.createPosts === beforeRestart + 1, 'Restoring sent the Group create again.', {
      createPosts: alex.createPosts - beforeRestart,
    });
    alex.controller.resumeCreationAfterCheck();
    await alex.controller.createGroup();
    const restartedGroups = (await discoverOwnGroups()).filter(
      (group) => group.name === restartName,
    );
    observe(
      alex.createPosts === beforeRestart + 2 &&
        alex.createKeys.at(-1) !== null &&
        alex.createKeys.at(-1) === alex.createKeys.at(-2),
      'The resubmit after a restart did not reuse the stored Idempotency-Key.',
      { createPosts: alex.createPosts - beforeRestart, keys: alex.createKeys.slice(-2) },
    );
    observe(
      restartedGroups.length === 1 &&
        alex.controller.getSnapshot().detail.data?.id === restartedGroups[0]._id,
      'A resubmit after a restart saved a second Group.',
      {
        saved: restartedGroups.length,
        opened: alex.controller.getSnapshot().detail.data?.id ?? null,
      },
    );
    checks.push('A Group being created survives a restart, and its resubmit saves one Group');

    await alex.controller.openGroup(reconciled[0]._id);
    const beforeLostInvite = alex.invitePosts;
    alex.loseNextInviteResponse();
    await alex.controller.loadInviteLink();
    observe(
      alex.invitePosts === beforeLostInvite + 1,
      'Invite generation was not attempted once.',
      { invitePosts: alex.invitePosts - beforeLostInvite },
    );
    const recoveredUrl = await alex.controller.loadInviteLink();
    observe(
      recoveredUrl && alex.invitePosts === beforeLostInvite + 1,
      'Lost invite generation was not recovered by reading the existing link.',
      { recovered: Boolean(recoveredUrl), invitePosts: alex.invitePosts - beforeLostInvite },
    );
    checks.push('Committed invite-generation response loss recovered without another generation');

    // #1307: on the Household's Members, Alex opens the Invite sheet and invites Priya by email.
    // The server keeps a pending invitation, which Priya's own read of her invitations shows;
    // inviting her again is refused in the server's words, at the field, and sends once. Then Alex
    // makes a new link: it replaces the old one, whose code no longer joins.
    const priyaEmail = 'priya.demo@splitbook.local';
    const invitePath = `/api/groups/${household._id}/invite`;
    const invitationSends = () => alex.sent.filter((call) => call === `POST ${invitePath}`).length;
    const settled = async (done: () => boolean, what: string) => {
      const deadline = Date.now() + 10_000;
      while (!done() && Date.now() < deadline) await new Promise((wake) => setTimeout(wake, 50));
      observe(done(), `${what} did not settle.`, {});
    };
    await alex.controller.openGroup(household._id);
    alex.controller.openMembers();
    alex.controller.openInvite();
    await settled(
      () => alex.controller.getSnapshot().invite.linkKnown,
      'The Invite sheet’s link read',
    );
    alex.controller.startInviteByEmail();
    alex.controller.changeInviteEmail(priyaEmail);
    const sendsBefore = invitationSends();
    await alex.controller.sendInvitation();
    const sentInvite = alex.controller.getSnapshot().invite;
    observe(
      sentInvite.status === 'closed' &&
        sentInvite.done?.message === `Invitation sent to ${priyaEmail}` &&
        invitationSends() === sendsBefore + 1,
      'Invite by email did not send one invitation and confirm it.',
      {
        status: sentInvite.status,
        message: sentInvite.message,
        error: sentInvite.emailError,
        sends: invitationSends() - sendsBefore,
      },
    );
    // The Groups Priya is invited to in this run, whose invitations the clean-up declines.
    const invitedGroupIds = new Set<string>([household._id]);
    const priya = makeActor();
    try {
      await priya.controller.signIn('priya');
      const pendingFor = async () => {
        const response = await priya.authorized('/api/invitations');
        observe(response.status === 200, 'Priya could not read her invitations.', {
          status: response.status,
        });
        return parseInvitations(await response.json()).filter(
          (invitation) => invitation.group?.id === household._id,
        );
      };
      const pending = await pendingFor();
      /** Priya's pending invitations to `groupId`, as the server reads them for her. */
      const pendingInvitationsFor = async (groupId: string) => {
        const response = await priya.authorized('/api/invitations');
        observe(response.status === 200, 'Priya could not read her invitations.', {
          status: response.status,
        });
        return parseInvitations(await response.json()).filter(
          (invitation) => invitation.group?.id === groupId,
        );
      };
      observe(
        pending.length === 1 &&
          pending[0].email === priyaEmail &&
          pending[0].status === 'pending' &&
          pending[0].invitedBy?.name !== undefined,
        'The invitee’s invitations did not show the pending invitation.',
        { found: pending.length, status: pending[0]?.status ?? null },
      );
      // Inviting her again is refused, at the field, in the server's words; sent once.
      alex.controller.openInvite();
      alex.controller.startInviteByEmail();
      alex.controller.changeInviteEmail(priyaEmail);
      await alex.controller.sendInvitation();
      const again = alex.controller.getSnapshot().invite;
      observe(
        again.status === 'email' &&
          again.emailError === 'This person has already been invited' &&
          invitationSends() === sendsBefore + 2,
        'Inviting the same address again was not refused at the field.',
        { status: again.status, error: again.emailError, sends: invitationSends() - sendsBefore },
      );
      observe((await pendingFor()).length === 1, 'A refused invitation added another.', {});
      alex.controller.closeInvite();
      alex.controller.closeInvite();
      checks.push('Invite by email keeps a pending invitation the invitee reads; again is refused');

      // Make a new link: asked first, sent once; the old code no longer joins.
      const currentCode = async () => {
        const response = await alex.authorized(`/api/groups/${household._id}/invite-link`);
        observe(response.status === 200, 'Could not read the current invite link.', {
          status: response.status,
        });
        return ((await response.json()) as { data: { inviteCode: string | null } }).data.inviteCode;
      };
      const oldCode = await currentCode();
      observe(oldCode !== null, 'The Household had no invite link to replace.', {});
      alex.controller.openInvite();
      await settled(
        () => alex.controller.getSnapshot().invite.linkKnown,
        'The Invite sheet’s link read',
      );
      const generationsBefore = alex.invitePosts;
      alex.controller.reviewNewInviteLink();
      observe(alex.invitePosts === generationsBefore, 'Make a new link sent before asking.', {});
      await alex.controller.makeNewInviteLink();
      const renewed = alex.controller.getSnapshot().invite;
      const newCode = await currentCode();
      observe(
        renewed.status === 'closed' &&
          renewed.done?.message === 'New invite link ready' &&
          alex.invitePosts === generationsBefore + 1 &&
          newCode !== null &&
          newCode !== oldCode &&
          renewed.link?.code === newCode,
        'Make a new link did not replace the link once.',
        {
          status: renewed.status,
          message: renewed.message,
          generations: alex.invitePosts - generationsBefore,
          replaced: newCode !== oldCode,
        },
      );
      const oldJoin = await priya.authorized(`/api/join/${oldCode}`, 'POST');
      await oldJoin.arrayBuffer();
      observe(oldJoin.status === 404, 'The replaced invite link still joined.', {
        status: oldJoin.status,
      });
      const members = groupRead.parse(
        await (await alex.authorized(`/api/groups/${household._id}`)).json(),
      ).data.members;
      observe(
        !members.some((member) => member.user._id === priyaId),
        'The replaced invite link added Priya.',
        {},
      );
      checks.push('Make a new link replaces the link once, and the old code no longer joins');

      // #1308: Priya's Home shows Alex's invitation to the Household; she joins it through the
      // controller, sent once, and the Group is in her list from the server and she is a member.
      const homeInvitation = (groupId: string) =>
        priya.controller
          .getSnapshot()
          .homeInvitations.rows.find((invitation) => invitation.group?.id === groupId);
      const answersSent = (invitationId: string) =>
        priya.sent.filter((call) => call === `POST /api/invitations/${invitationId}`).length;
      const membersOf = async (groupId: string) =>
        groupRead
          .parse(await (await alex.authorized(`/api/groups/${groupId}`)).json())
          .data.members.map((member) => member.user._id);
      await priya.controller.refresh('pull');
      await settled(
        () => homeInvitation(household._id) !== undefined,
        'Priya’s Home invitations read',
      );
      const toHousehold = homeInvitation(household._id)!;
      observe(
        toHousehold.group?.name === householdName &&
          toHousehold.group.category === 'home' &&
          toHousehold.invitedBy !== null,
        'Priya’s Home did not show the Household’s invitation with who invited her.',
        { name: toHousehold.group?.name === householdName, category: toHousehold.group?.category },
      );
      await priya.controller.answerInvitation(toHousehold.id, 'accept');
      const joined = priya.controller.getSnapshot();
      observe(
        joined.homeInvitations.status === 'idle' &&
          joined.homeInvitations.done?.kind === 'joined' &&
          joined.homeInvitations.done.groupId === household._id &&
          homeInvitation(household._id) === undefined &&
          joined.groups.data.some((group) => group.id === household._id) &&
          answersSent(toHousehold.id) === 1,
        'Join on Home did not join the Household once and list it from the server.',
        {
          status: joined.homeInvitations.status,
          done: joined.homeInvitations.done?.kind ?? null,
          notice: joined.homeInvitations.notice?.message ?? null,
          listed: joined.groups.data.some((group) => group.id === household._id),
          sends: answersSent(toHousehold.id),
        },
      );
      observe(
        (await membersOf(household._id)).includes(priyaId),
        'The server did not make Priya a member of the Household.',
        {},
      );
      checks.push(
        'Join on Home joins once; the Group is listed from the server and she is a member',
      );

      // A second invitation, to a Trip of this run's, she declines; answering an invitation she
      // already declined elsewhere shows the server's refusal and sends once.
      const tripName = `Mobile 1308 invitation ${runId}`;
      ownNames.add(tripName);
      const created = await alex.authorized('/api/groups', 'POST', {
        name: tripName,
        category: 'trip',
        defaultCurrency: 'INR',
      });
      observe(created.status === 201, 'Alex could not create the Trip to invite Priya to.', {
        status: created.status,
      });
      const tripId = id.parse(((await created.json()) as { data: { _id: unknown } }).data._id);
      invitedGroupIds.add(tripId);
      const inviteToTrip = async () => {
        const response = await alex.authorized(`/api/groups/${tripId}/invite`, 'POST', {
          email: priyaEmail,
        });
        await response.arrayBuffer();
        observe(response.status === 201, 'Alex could not invite Priya to the Trip.', {
          status: response.status,
        });
        await priya.controller.refresh('pull');
        await settled(() => homeInvitation(tripId) !== undefined, 'Priya’s Home invitations read');
        return homeInvitation(tripId)!;
      };
      const toTrip = await inviteToTrip();
      observe(toTrip.group?.category === 'trip', 'The Trip’s invitation lost its Theme.', {});
      await priya.controller.answerInvitation(toTrip.id, 'decline');
      const declined = priya.controller.getSnapshot();
      const stillPending = (await pendingInvitationsFor(tripId)).length;
      observe(
        declined.homeInvitations.done?.message === 'Invitation declined' &&
          homeInvitation(tripId) === undefined &&
          !declined.groups.data.some((group) => group.id === tripId) &&
          answersSent(toTrip.id) === 1 &&
          stillPending === 0,
        'Decline on Home did not decline the invitation once.',
        {
          done: declined.homeInvitations.done?.kind ?? null,
          sends: answersSent(toTrip.id),
          pending: stillPending,
        },
      );
      observe(!(await membersOf(tripId)).includes(priyaId), 'Declining made Priya a member.', {});
      const reinvited = await inviteToTrip();
      // Answered elsewhere, as on her other device, before she taps Join here.
      const elsewhere = await priya.authorized(`/api/invitations/${reinvited.id}`, 'POST', {
        action: 'decline',
      });
      await elsewhere.arrayBuffer();
      observe(elsewhere.status === 200, 'Priya could not decline the invitation elsewhere.', {
        status: elsewhere.status,
      });
      await priya.controller.answerInvitation(reinvited.id, 'accept');
      const refused = priya.controller.getSnapshot().homeInvitations;
      observe(
        refused.notice?.message === 'Invitation is no longer pending' &&
          refused.done === null &&
          homeInvitation(tripId) === undefined &&
          answersSent(reinvited.id) === 1 &&
          !(await membersOf(tripId)).includes(priyaId),
        'Answering an invitation already answered did not show the server’s refusal once.',
        { notice: refused.notice?.message ?? null, sends: answersSent(reinvited.id) },
      );
      checks.push('Decline on Home declines once; an invitation already answered is refused');
    } finally {
      // Priya declines this run's invitations, so her Home keeps none of them.
      if (priya.controller.getSnapshot().auth.status === 'authenticated') {
        const response = await priya.authorized('/api/invitations');
        if (response.ok)
          for (const invitation of parseInvitations(await response.json()).filter((each) =>
            invitedGroupIds.has(each.group?.id ?? ''),
          ))
            await (
              await priya.authorized(`/api/invitations/${invitation.id}`, 'POST', {
                action: 'decline',
              })
            ).arrayBuffer();
        await priya.controller.signOut();
      }
      priya.controller.dispose();
    }
    alex.controller.closeMembers();
    // #1311: Sam, a member, is offered no Archive Group, and the server refuses him one; Alex, an
    // admin, archives the Household (created by this run) from Members in the app, once.
    const listedForAlex = async () =>
      groupList
        .parse(await (await alex.authorized('/api/groups')).json())
        .data.some((group) => group._id === household._id);
    const archiveCalls = (actor: typeof alex) =>
      actor.sent.filter((call) => call === `DELETE /api/groups/${household._id}`).length;
    await sam.controller.openGroup(household._id);
    sam.controller.openMembers();
    const samArchivesBefore = archiveCalls(sam);
    await sam.controller.reviewArchiveGroup();
    await sam.controller.archiveGroup();
    observe(
      sam.controller.getSnapshot().groupArchive.status === 'closed' &&
        archiveCalls(sam) === samArchivesBefore,
      'A member who is not an admin was offered Archive Group.',
      { status: sam.controller.getSnapshot().groupArchive.status },
    );
    const samRefused = await sam.authorized(`/api/groups/${household._id}`, 'DELETE');
    observe(
      samRefused.status === 403 && (await listedForAlex()),
      'The server let a member who is not an admin archive the Group.',
      { status: samRefused.status },
    );
    await sam.controller.back();
    await alex.controller.openGroup(household._id);
    alex.controller.openMembers();
    await alex.controller.reviewArchiveGroup();
    observe(
      alex.controller.getSnapshot().groupArchive.status === 'confirm',
      'Archive Group did not ask an admin first.',
      { status: alex.controller.getSnapshot().groupArchive.status },
    );
    const alexArchivesBefore = archiveCalls(alex);
    await alex.controller.archiveGroup();
    const afterArchive = alex.controller.getSnapshot();
    observe(
      archiveCalls(alex) === alexArchivesBefore + 1 &&
        afterArchive.screen === 'groups' &&
        afterArchive.homeSnackbar?.message === `${householdName} was archived` &&
        !afterArchive.groups.data.some((group) => group.id === household._id) &&
        !(await listedForAlex()),
      'Archive Group did not reach the server once, or the Group stayed listed.',
      {
        archives: archiveCalls(alex) - alexArchivesBefore,
        screen: afterArchive.screen,
        status: afterArchive.groupArchive.status,
        message: afterArchive.groupArchive.message,
      },
    );
    checks.push('Archive Group is admin only, sent once from Members, and leaves the Groups list');

    // #578 (from #184): once Alex archives the Household, Sam's Expense is refused over HTTP and
    // the app treats the Group as one it lost: it says so and leaves Home.
    const refused = await sam.authorized(`/api/groups/${household._id}/expenses`, 'POST', {
      description: 'After the archive',
      amount: 10,
      currency: 'INR',
      category: 'other',
      date: new Date().toISOString(),
      paidBy: [{ user: samId, amount: 10 }],
      splitMethod: 'equal',
      splitBetween: [{ user: samId }],
      tag: 'General',
    });
    const refusal = (await refused.json()) as { code?: unknown };
    observe(
      refused.status === 409 && refusal.code === 'GROUP_ARCHIVED',
      'An archived Group did not refuse a new Expense with 409 GROUP_ARCHIVED.',
      { status: refused.status, code: refusal.code ?? null },
    );
    // Sam's app, restarted, reads the Group again: it says it was archived and leaves Home.
    sam.restart();
    await sam.controller.restore();
    await sam.controller.openGroup(household._id);
    const gone = sam.controller.getSnapshot();
    observe(
      gone.detail.status === 'denied' &&
        gone.detail.message === 'This Group was archived, so nothing more can be saved in it.' &&
        !gone.groups.data.some((group) => group.id === household._id),
      'The app kept showing an archived Group.',
      {
        status: gone.detail.status,
        message: gone.detail.message,
        listed: gone.groups.data.some((group) => group.id === household._id),
      },
    );
    checks.push('An archived Group refuses a new Expense (409 GROUP_ARCHIVED) and leaves Home');
  } finally {
    try {
      if (ownNames.size) {
        if (alex.controller.getSnapshot().auth.user?.id !== alexId)
          await alex.controller.signIn('alex');
        // Discover ids only via an authorized read. A matching unique run name,
        // creator id, and admin membership are all required before archiving.
        for (const group of await discoverOwnGroups()) {
          const response = await alex.authorized(`/api/groups/${group._id}`, 'DELETE');
          observe(
            response.status === 200,
            'Cleanup could not archive a Group created by this run.',
            { status: response.status },
          );
          archivedCount += 1;
        }
        const remaining = await discoverOwnGroups();
        observe(
          remaining.length === 0,
          'A Group created by this run remained in active Groups after cleanup.',
          { remaining: remaining.map((group) => group.name) },
        );
      }
    } finally {
      await Promise.all([alex.controller.signOut(), sam.controller.signOut()]);
      alex.controller.dispose();
      sam.controller.dispose();
    }
  }
  console.log(
    `PASS: ${checks.length} real HTTP Group/invitation journey checks; ${archivedCount} run-owned Groups archived.`,
  );
  for (const check of checks) console.log(`- ${check}`);
}

void verify().catch((error: unknown) =>
  reportVerifierFailure(
    error,
    'the local Group journey could not complete. Check the isolated backend and cleanup state.',
  ),
);
