import { testPhone } from './test-phone';
import { fakeSplitbook } from './fake-splitbook';

// Maple House on a fake Splitbook, for an admin's changes on Members and Group details: role
// changes (#1252) and removals (#1253). Fictional people and Groups only.
export const alexId = 'a00000000000000000000001',
  samId = 'a00000000000000000000002',
  priyaId = 'a00000000000000000000003';
export const groupId = 'b00000000000000000000001';
const iso = '2026-11-15T12:00:00.000Z',
  now = Date.parse(iso);
const person = (id: string, name: string, slug: string) => ({
  id,
  name,
  email: `${slug}@example.test`,
  image: null,
});
const alex = person(alexId, 'Alex Rivera', 'alex'),
  sam = person(samId, 'Sam Chen', 'sam'),
  priya = person(priyaId, 'Priya Shah', 'priya');
export type Role = 'admin' | 'member';
type WireGroups = ReturnType<typeof fakeSplitbook>['world']['groupsByAccount'][string];

/** The Group's own details a fixture may start from, such as a Trip with its dates (#1305). */
export interface GroupDetails {
  name?: string;
  category?: string;
  description?: string;
  startDate?: string | null;
  endDate?: string | null;
}

/** Maple House with these members and roles; Alex's phone open on it, not yet signed in. */
export function membersFixture(roles: Record<string, Role>, details: GroupDetails = {}) {
  const people = [alex, sam, priya].filter(({ id }) => roles[id]);
  const group = {
    _id: groupId,
    name: 'Maple House',
    createdBy: alexId,
    category: 'home',
    defaultCurrency: 'INR',
    ...details,
    members: people.map(({ id, ...user }) => ({
      user: { ...user, _id: id },
      role: roles[id],
      joinedAt: iso,
    })),
    tags: [],
    createdAt: iso,
    updatedAt: iso,
  };
  const backend = fakeSplitbook();
  backend.world.people.alex = alex;
  backend.world.people.sam = sam;
  backend.world.people.priya = priya;
  backend.world.groups = [group];
  // An archived Group leaves every member's list and Home figures; its own read says archived.
  // A test may still set either outright.
  // The list is one array, so a Group the server adds to it (a joined invitation) stays listed.
  let listed: WireGroups = [group],
    listedOutright = false,
    home: unknown = null;
  Object.defineProperty(backend.world.groupsByAccount, alexId, {
    get: () => (listedOutright || !archived() ? listed : listed.filter((entry) => entry !== group)),
    set: (value: WireGroups) => {
      listed = value;
      listedOutright = true;
    },
  });
  Object.defineProperty(backend.world, 'home', {
    get: () => home ?? { buckets: [], groups: archived() ? [] : [{ groupId, balances: [] }] },
    set: (value: unknown) => {
      home = value;
    },
  });
  backend.world.expenses[groupId] = {
    expenses: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    summary: { count: 0, totalsByCurrency: [], userOwes: 0, userGetsBack: 0, byMember: [] },
  };
  backend.world.balances[groupId] = { byCurrency: [] };
  /** What the server holds: a change it made shows in every later read. */
  const setRole = (userId: string, role: Role) => {
    const member = group.members.find(({ user }) => user._id === userId);
    if (member) member.role = role;
  };
  const removeMember = (userId: string) => {
    group.members = group.members.filter(({ user }) => user._id !== userId);
  };
  /** Archive Group as the server makes it (#1311): admins only; nothing brings it back. */
  const archived = () => (group as { isArchived?: boolean }).isArchived === true;
  const archiveGroup = () => {
    (group as { isArchived?: boolean }).isArchived = true;
  };
  const memberRoute = new RegExp(`^/api/groups/${groupId}/members/([a-f\\d]{24})$`);
  let roleAnswer: ((userId: string, role: Role) => Response | undefined) | null = null,
    removalAnswer: ((userId: string) => Response | undefined) | null = null,
    groupAnswer: ((body: Record<string, unknown>) => Response | undefined) | null = null,
    archiveAnswer: (() => Response | undefined) | null = null;
  let archiveRequests = 0;
  const roleBodies: unknown[] = [],
    groupBodies: Record<string, unknown>[] = [];
  /** The server's Group settings write (#1305): admins only, the fields sent, the Group back. */
  const updateGroup = (body: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(body))
      (group as unknown as Record<string, unknown>)[key] =
        (key === 'startDate' || key === 'endDate') && typeof value === 'string'
          ? new Date(value).toISOString()
          : value;
    (group as unknown as Record<string, unknown>).updatedAt = new Date(now + 60_000).toISOString();
  };
  backend.reply('PATCH', `/api/groups/${groupId}`, (request) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    groupBodies.push(body);
    const special = groupAnswer?.(body);
    if (special) return special;
    const self = group.members.find(({ user }) => user._id === alexId);
    if (self?.role !== 'admin')
      return Response.json({ error: 'Forbidden', code: 'FORBIDDEN', status: 403 }, { status: 403 });
    updateGroup(body);
    return Response.json({ data: group, status: 200 });
  });
  backend.reply('DELETE', `/api/groups/${groupId}`, () => {
    archiveRequests++;
    const special = archiveAnswer?.();
    if (special) return special;
    const self = group.members.find(({ user }) => user._id === alexId);
    if (self?.role !== 'admin')
      return Response.json({ error: 'Forbidden', code: 'FORBIDDEN', status: 403 }, { status: 403 });
    archiveGroup();
    return Response.json({ data: { message: 'Group archived' }, status: 200 });
  });
  backend.reply('PATCH', '*', ({ url, body }) => {
    const match = memberRoute.exec(url.pathname);
    if (!match) return undefined;
    roleBodies.push(body);
    const role = body?.role as Role;
    const special = roleAnswer?.(match[1], role);
    if (special) return special;
    setRole(match[1], role);
    return Response.json({ data: group, status: 200 });
  });
  backend.reply('DELETE', '*', ({ url }) => {
    const match = memberRoute.exec(url.pathname);
    if (!match) return undefined;
    const special = removalAnswer?.(match[1]);
    if (special) return special;
    removeMember(match[1]);
    return Response.json({ data: { message: 'Member removed' }, status: 200 });
  });
  const phone = testPhone(backend, {
    origin: 'http://localhost:4147',
    now,
    parts: {
      pendingInvitation: undefined,
      draftRequests: undefined,
      tagRequests: undefined,
      groupCreations: undefined,
      netInfo: undefined,
      newSubmissionKey: undefined,
    },
  });
  phone.stores.owner.value = alexId;
  const controller = phone.open();
  let seen = 0;
  return {
    controller,
    backend,
    roleBodies,
    groupBodies,
    updateGroup,
    group,
    setRole,
    removeMember,
    /** How the server answers the next role changes; undefined lets it make the change. */
    answerRole: (respond: (userId: string, role: Role) => Response | undefined) => {
      roleAnswer = respond;
    },
    /** How the server answers the next Group settings writes; undefined lets it make them. */
    answerGroup: (respond: (body: Record<string, unknown>) => Response | undefined) => {
      groupAnswer = respond;
    },
    /** Another admin archives the Group on the server (#1311). */
    archiveGroup,
    /** Archive Group requests the server got. */
    archiveRequests: () => archiveRequests,
    /** How the server answers the next archive requests; undefined lets it archive. */
    answerArchive: (respond: () => Response | undefined) => {
      archiveAnswer = respond;
    },
    /** How the server answers the next removals; undefined lets it remove them. */
    answerRemoval: (respond: (userId: string) => Response | undefined) => {
      removalAnswer = respond;
    },
    /** Requests made since the last call, as "METHOD /path". */
    sent: () => {
      const all = backend.sent({ query: false });
      const fresh = all.slice(seen);
      seen = all.length;
      return fresh;
    },
    cache: phone.stores.savedQueries.records,
    /** This phone's Expense drafts and unconfirmed payments, by account and Group. */
    drafts: phone.stores.expenseDrafts.records,
    payments: phone.stores.settlementAttempts.records,
  };
}
export type MembersFixture = ReturnType<typeof membersFixture>;

/** Signed in as Alex, on Maple House's Members and Group details. */
export async function onMembersPage(roles: Record<string, Role>, details: GroupDetails = {}) {
  const f = membersFixture(roles, details);
  await f.controller.signIn('alex');
  await f.controller.openGroup(groupId);
  f.controller.openMembers();
  f.sent();
  return f;
}

/** A refusal as the server answers it. */
export const refusal = (status: number, code: string, error: string, extra: object = {}) =>
  Response.json({ error, status, code, ...extra }, { status });
