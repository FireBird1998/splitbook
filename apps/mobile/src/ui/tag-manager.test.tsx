import type { ReactElement } from 'react';
import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MobileController } from '../data/mobile-controller';
import { testPhone } from '../test-utils/test-phone';
import { fakeSplitbook } from '../test-utils/fake-splitbook';
import type { MobileFetch } from '../data/types';
import { getSemanticTokens } from '@splitbook/shared/design-tokens';
import type { TagCommand } from '@splitbook/shared/tag-management';
import { AccessibilityInfo } from 'react-native';
import {
  findHosts,
  flatten,
  hairSpace,
  labelRuns,
  largeTextWindows,
  layoutHeight,
  layoutWidth,
  unreadText,
} from '../test-utils/layout';
import { setWindow } from '../test-utils/native';
import { TagManager, doneShownFor } from './tag-manager';
import { ThemeContext } from './theme';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Alex, an admin of Harbour Flat, a fictional Group, renames its one long Tag.
const alex = {
  id: 'a00000000000000000000001',
  name: 'Alex',
  email: 'alex@example.test',
  image: null,
};
const groupId = 'b00000000000000000000001';
const tagId = 'c00000000000000000000001';
const longName = 'Shared groceries and household supplies for the flat';
const json = (data: unknown, status = 200, cookie?: string) =>
  new Response(JSON.stringify({ status, ...Object(data) }), {
    status,
    headers: cookie ? { 'Set-Cookie': cookie } : {},
  });

const archivedId = 'c00000000000000000000002';
/** Harbour Flat's Tags as the server keeps them, applying each Tag action it accepts. */
let server = newServer();
function newServer() {
  return {
    tags: [
      { id: tagId, name: longName, revision: 0, isArchived: false, isDeleted: false },
      { id: archivedId, name: 'Old rent', revision: 0, isArchived: true, isDeleted: false },
    ],
    /** A refusal the next Tag action gets instead of being applied, with the server's words. */
    refusal: null as { status: number; code: string; error?: string } | null,
    /** Whether Alex is still an admin of Harbour Flat. */
    admin: true,
    /** Each applied action's receipt, by its request id, for Check again. */
    receipts: new Map<string, unknown>(),
    /** The next applied action's reply is lost on the way back. */
    loseReply: false,
    /** Held until released: the next action's reply, or a read of the Tags. */
    holdPost: null as Promise<void> | null,
    holdRead: null as Promise<void> | null,
    /** Reads of the Tags fail, as a server error with no message of its own. */
    failRead: false,
  };
}
/** A promise and the call that settles it, to hold a reply until the test lets it go. */
function held() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}
const snapshot = () => ({ canManage: server.admin, tags: structuredClone(server.tags) });

const answerTagRequest: MobileFetch = async (url, init) => {
  const path = new URL(url).pathname;
  if (path.endsWith('/tag-actions') && init.method === 'POST') {
    const command = JSON.parse(String(init.body)) as TagCommand;
    if (server.refusal)
      return json(
        {
          code: server.refusal.code,
          error: server.refusal.error ?? 'Tag action refused',
          snapshot: snapshot(),
        },
        server.refusal.status,
      );
    await server.holdPost;
    const { intent } = command;
    let tag = server.tags.find((tag) => 'tagId' in intent && tag.id === intent.tagId);
    if (intent.action === 'create') {
      tag = {
        id: 'c0000000000000000000000' + (server.tags.length + 1),
        name: intent.name,
        revision: -1,
        isArchived: false,
        isDeleted: false,
      };
      server.tags.push(tag);
    }
    if (intent.action === 'rename') tag!.name = intent.name;
    if (intent.action === 'archive' || intent.action === 'restore')
      tag!.isArchived = intent.action === 'archive';
    if (intent.action === 'delete') tag!.isArchived = tag!.isDeleted = true;
    tag!.revision++;
    const receipt = { intent, tagId: tag!.id, appliedAt: '2026-10-18T10:00:00.000Z' };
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
  if (path.endsWith('/tag-actions')) {
    await server.holdRead;
    if (server.failRead) return json({}, 500);
    return json({ data: snapshot() });
  }
  return json({ data: {} });
};

/** Only this file's Tag command/receipt ledger is special; sessions belong to the fake. */
function tagBackend() {
  const backend = fakeSplitbook();
  backend.world.people.alex = alex;
  backend.world.groups = [];
  backend.auth.cookie = () => 'better-auth.session_token=alex.signature';
  backend.reply('*', '*', ({ url, init }) => {
    if (
      ['/api/auth/demo-persona/sign-in', '/api/auth/get-session', '/api/auth/sign-out'].includes(
        url.pathname,
      )
    )
      return undefined;
    // The original unsupported reads returned malformed empty data; retain that answer for #1075.
    return answerTagRequest(url.href, init);
  });
  return backend;
}

let controller: MobileController | undefined;
let renderer: ReactTestRenderer | undefined;
afterEach(() => {
  server = newServer();
  act(() => {
    renderer?.unmount();
  });
  renderer = undefined;
  controller?.dispose();
  controller = undefined;
});

const settle = () =>
  act(async () => {
    for (let tick = 0; tick < 20; tick++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
const labelled = (label: string) =>
  renderer!.root.find(
    (node: ReactTestInstance) =>
      typeof node.type === 'string' && node.props.accessibilityLabel === label,
  );

/** A native view as the tests see it: its element, where it is laid out, what was asked of it. */
interface NativeView {
  element: ReactElement<Record<string, unknown>>;
  y: number;
  focus: ReturnType<typeof vi.fn>;
  scrollTo: ReturnType<typeof vi.fn>;
  measureLayout: ReturnType<typeof vi.fn>;
}
/** Every native view handed out; each sits 100 below the one made before it. */
let views: NativeView[] = [];
/** The views measured to scroll to, in order. */
let measured: NativeView[] = [];
const nativeViews = () => ({
  createNodeMock: (element: ReactElement<Record<string, unknown>>): NativeView => {
    const y = 100 * (views.length + 1);
    const view: NativeView = {
      element,
      y,
      focus: vi.fn(),
      scrollTo: vi.fn(),
      measureLayout: vi.fn((_relativeTo: unknown, onSuccess: (x: number, y: number) => void) => {
        measured.push(view);
        onSuccess(0, y);
      }),
    };
    views.push(view);
    return view;
  },
});
/** Whether an element shows this text anywhere inside it, as its text or a row's title. */
const shows = (node: unknown, text: string): boolean =>
  node === text ||
  (Array.isArray(node) && node.some((child) => shows(child, text))) ||
  (typeof node === 'object' &&
    node !== null &&
    'props' in node &&
    ((node as { props: { title?: unknown } }).props.title === text ||
      shows((node as { props: { children?: unknown } }).props.children, text)));

/** Alex's Tags at 200% text, once they are read. */
async function openManageTags(offline = false) {
  const phone = testPhone(tagBackend(), {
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
      netInfo: undefined,
    },
  });
  controller = phone.open();
  await controller.signIn('alex');
  await showManageTags(offline);
}

/** The screen as the app renders it, online or not. */
const tagsScreen = (offline: boolean) => (
  <TagManager
    controller={controller!}
    groupId={groupId}
    groupName="Harbour Flat"
    accountId={alex.id}
    offline={offline}
    onClose={vi.fn()}
  />
);

/** Tags on screen, as opening it from the Group does. */
async function showManageTags(offline = false) {
  views = [];
  measured = [];
  vi.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
  setWindow({ width: 360, height: 780, fontScale: 2 });
  act(() => {
    renderer = create(tagsScreen(offline), nativeViews());
  });
  await settle();
}

/** Press a control by its spoken label, and let what it starts finish. */
const press = async (label: string) => {
  await act(async () => labelled(label).props.onPress());
  await settle();
};
/** Press a control in the sheet that's showing, such as its Cancel. */
const pressInSheet = async (label: string) => {
  const sheet = renderer!.root.find(
    (node: ReactTestInstance) =>
      String(node.type) === 'Modal' && node.props.transparent && node.props.visible,
  );
  await act(async () =>
    sheet
      .find(
        (node: ReactTestInstance) =>
          typeof node.type === 'string' && node.props.accessibilityLabel === label,
      )
      .props.onPress(),
  );
  await settle();
};
/** Whether a control with this spoken label is on screen. */
const offered = (label: string) =>
  renderer!.root.findAll(
    (node: ReactTestInstance) =>
      typeof node.type === 'string' && node.props.accessibilityLabel === label,
  ).length > 0;
/** Every text on screen, joined. */
const screenText = () =>
  renderer!.root
    .findAll((node: ReactTestInstance) => String(node.type) === 'Text')
    .map((node) => [node.props.children].flat().join(''))
    .join('\n');
/** The bottom sheet showing, by its title: one at a time. */
const sheetTitle = () =>
  renderer!.root
    .findAll(
      (node: ReactTestInstance) =>
        String(node.type) === 'Modal' && node.props.transparent && node.props.visible,
    )
    .map(
      (modal) =>
        modal.find(
          (node: ReactTestInstance) =>
            String(node.type) === 'Text' && node.props.accessibilityRole === 'header',
        ).props.children,
    );
/** Whether the Tag name box was focused, which raises the keyboard. */
const typed = () =>
  views.some(
    (view) => view.element.props.accessibilityLabel === 'Tag name' && view.focus.mock.calls.length,
  );
/** What the screen reader was last moved to. */
const announced = () =>
  (
    vi.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.at(-1)?.[0] as
      | NativeView
      | undefined
  )?.element;
/** Long enough for a sheet to slide in and its name box to take the keyboard. */
const sheetIn = () => act(() => new Promise((resolve) => setTimeout(resolve, 650)));
/** The long-named Tag's row: "Opens Rename", or "Opens Rename, Archive and Delete" beside another. */
const row = `${longName}, active. Opens Rename`;
/** Press a Tag's row by the start of its spoken label: its name and state. */
const pressRow = async (label: string) => {
  const found = renderer!.root.find(
    (node: ReactTestInstance) =>
      typeof node.type === 'string' &&
      typeof node.props.onPress === 'function' &&
      String(node.props.accessibilityLabel ?? '').startsWith(label),
  );
  await act(async () => found.props.onPress());
  await settle();
};
/** Whether a Tag's row offers its options: a control whose spoken label starts so. */
const rowOffered = (label: string) =>
  renderer!.root.findAll(
    (node: ReactTestInstance) =>
      typeof node.type === 'string' &&
      typeof node.props.onPress === 'function' &&
      String(node.props.accessibilityLabel ?? '').startsWith(label),
  ).length > 0;

describe('Renaming a Tag (#554)', () => {
  it('opens a long name at its start, and leaves the cursor to the member while typing', async () => {
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    const box = () => labelled('Tag name');
    expect(box().props.value).toBe(longName);
    // Android otherwise opens a filled single-line box at its end, cutting off the start.
    expect(box().props.selection).toEqual({ start: 0, end: 0 });
    act(() => box().props.onFocus());
    expect(box().props.selection).toBeUndefined();
    act(() => box().props.onBlur());
    expect(box().props.selection).toEqual({ start: 0, end: 0 });
  });

  it('selects the whole name once focused, so typing replaces it instead of going before it', async () => {
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    expect(labelled('Tag name').props.selectTextOnFocus).toBe(true);
  });
});

describe('Tags on a phone (#562)', () => {
  it('keeps its content inside the safe area, clear of the status bar and gesture bar', async () => {
    await openManageTags();
    const heading = renderer!.root.find(
      (node: ReactTestInstance) => String(node.type) === 'Text' && node.props.children === 'Tags',
    );
    let area: ReactTestInstance | null = heading.parent;
    while (area && String(area.type) !== 'SafeAreaView') area = area.parent;
    expect(area, 'a SafeAreaView around the heading').not.toBeNull();
    // Every edge: a full-screen Modal draws under the status bar and the gesture bar.
    expect(area!.props.edges).toBeUndefined();
    // The list's own scroll view, not one of its sheets'.
    const scroll = renderer!.root.find(
      (node: ReactTestInstance) =>
        String(node.type) === 'ScrollView' && !!node.props.refreshControl,
    );
    expect(area!.findAll((node) => node === scroll)).toHaveLength(1);
    // The inset is the gap above the content now, not a fixed guess at the status bar.
    expect(scroll.props.contentContainerStyle).not.toHaveProperty('paddingTop');
  });
});

describe('A Tag’s options, in sheets over the list', () => {
  it('lists each Tag once, with its options a tap away instead of buttons under every Tag', async () => {
    await openManageTags();
    expect(screenText()).toContain('Active\u00a0· 1');
    expect(screenText()).toContain('Archived\u00a0· 1');
    expect(offered(`Rename ${longName}`)).toBe(false);
    expect(offered(`Archive ${longName}`)).toBe(false);
    await pressRow(row);
    expect(sheetTitle()).toEqual([longName]);
    expect(offered('Rename, Saved Expenses show the new name')).toBe(true);
  });

  it('opens Rename in its sheet with the keyboard, and goes back to the Tag on Cancel', async () => {
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    expect(sheetTitle()).toEqual(['Rename Tag']);
    await sheetIn();
    expect(typed()).toBe(true);
    await pressInSheet('Cancel');
    expect(sheetTitle()).toEqual([]);
    expect(shows(announced(), longName)).toBe(true);
  });

  it('confirms a saved rename in a short note, with nothing to dismiss, and goes to the Tag', async () => {
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    act(() => labelled('Tag name').props.onChangeText('Weekly groceries'));
    await press('Save name');
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).toContain('Renamed to Weekly groceries');
    expect(screenText()).not.toContain('Your change went through');
    expect(shows(announced(), 'Weekly groceries')).toBe(true);
    // Nothing is kept on the device to check later: the change is done.
    expect(controller!.getSnapshot().tagManager.recovery).toBeNull();
  });

  it('saves a name from the keyboard’s Done, and only a name that can be saved', async () => {
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    // Unchanged: Done does nothing.
    await act(async () => labelled('Tag name').props.onSubmitEditing());
    await settle();
    expect(sheetTitle()).toEqual(['Rename Tag']);
    act(() => labelled('Tag name').props.onChangeText('Weekly groceries'));
    await act(async () => labelled('Tag name').props.onSubmitEditing());
    await settle();
    expect(screenText()).toContain('Renamed to Weekly groceries');
  });

  it('says a name is taken as it is typed, and offers to restore an archived Tag instead', async () => {
    await openManageTags();
    await press('New Tag');
    act(() => labelled('Tag name').props.onChangeText('old RENT'));
    expect(screenText()).toContain(
      'Old rent is archived. Restore it to keep its Expenses together.',
    );
    expect(offered('Create Tag')).toBe(false);
    await press('Restore Old rent');
    expect(screenText()).toContain('Old rent restored');
    expect(screenText()).toContain('Active\u00a0· 2');
  });

  it('restores an archived Tag in one step, with nothing to type', async () => {
    await openManageTags();
    await press('Old rent, archived. Opens Restore and Delete');
    expect(sheetTitle()).toEqual(['Old rent']);
    await press('Restore, Offer it on new Expenses again');
    await sheetIn();
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).toContain('Old rent restored');
    expect(typed()).toBe(false);
  });

  it('keeps Archive from the only active Tag, saying why, and explains it before archiving', async () => {
    await openManageTags();
    await pressRow(row);
    expect(offered('Archive, Stop offering it. Saved Expenses keep it.')).toBe(false);
    expect(screenText()).toContain(
      'A Group needs one active Tag. Create or restore another Tag first.',
    );
    await press(`Close ${longName}`);
    await press('Old rent, archived. Opens Restore and Delete');
    await press('Restore, Offer it on new Expenses again');
    await pressRow(row);
    await press('Archive, Stop offering it. Saved Expenses keep it.');
    // A long name wraps in the body, where the title would cut it off.
    expect(sheetTitle()).toEqual(['Archive this Tag?']);
    expect(screenText()).toContain(longName);
    expect(screenText()).toContain('Saved Expenses keep it, with their history.');
    expect(screenText()).toContain('Drafts using it need another Tag before they’re saved.');
    expect(screenText()).toContain(
      'Recurring Expenses using it pause until they get an active Tag.',
    );
    await press('Archive Tag');
    expect(screenText()).toContain(`${longName} archived`);
    expect(server.tags.find((tag) => tag.id === tagId)!.isArchived).toBe(true);
  });

  it('leaves a kept, refused rename in its sheet when Tags opens again, without the keyboard', async () => {
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    act(() => labelled('Tag name').props.onChangeText('Weekly groceries'));
    server.refusal = { status: 409, code: 'AMBIGUOUS_TAG' };
    await press('Save name');
    act(() => renderer!.unmount());
    await showManageTags();
    expect(labelled('Tag name').props.value).toBe('Weekly groceries');
    expect(screenText()).toContain('Not saved');
    // Nothing was tapped, so no keyboard comes up by itself.
    await sheetIn();
    expect(typed()).toBe(false);
  });
});

describe('Tags that can’t be changed here', () => {
  it('shows them offline, read only, and says changing them needs a connection', async () => {
    await openManageTags(true);
    expect(screenText()).toContain(
      'You’re offline. You can see the Tags; changing them needs a connection.',
    );
    expect(screenText()).toContain(longName);
    expect(offered('New Tag')).toBe(false);
    // Each Tag is listed, and none opens options.
    expect(rowOffered(`${longName}, active`)).toBe(false);
    expect(offered('Old rent, archived. Opens Restore and Delete')).toBe(false);
  });

  it('shows them to a member who isn’t an admin, with nothing to change', async () => {
    server.admin = false;
    await openManageTags();
    expect(screenText()).toContain(
      'Only Group admins can change Tags. You can use any active Tag on your Expenses.',
    );
    expect(offered('New Tag')).toBe(false);
    expect(screenText()).toContain('Old rent');
    // Each row is still read as one, with its state.
    expect(offered('Old rent, archived')).toBe(true);
    expect(offered(`${longName}, active`)).toBe(true);
    expect(rowOffered(`${longName}, active`)).toBe(false);
    expect(offered('Old rent, archived. Opens Restore and Delete')).toBe(false);
  });
});

describe('Replies that are lost, late or slow', () => {
  const rename = async (to: string) => {
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    act(() => labelled('Tag name').props.onChangeText(to));
  };

  it('moves a change whose reply was lost out of its sheet, to a banner to check or retry', async () => {
    await openManageTags();
    await rename('Weekly groceries');
    server.loseReply = true;
    await press('Save name');
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).toContain('isn’t confirmed');
    expect(screenText()).toContain('Weekly groceries');
    expect(offered('Check again')).toBe(true);
    expect(offered('Try again')).toBe(true);
    // The server did apply it: checking finds its receipt, and sends nothing.
    await press('Check again');
    expect(screenText()).toContain('Your change went through');
    expect(screenText()).toContain('Renamed to Weekly groceries.');
    await press('OK');
    expect(screenText()).not.toContain('Your change went through');
    expect(controller!.getSnapshot().tagManager.recovery).toBeNull();
  });

  it('keeps a reply that comes after the screen closed, and shows it on the next visit', async () => {
    await openManageTags();
    await rename('Weekly groceries');
    const reply = held();
    server.holdPost = reply.promise;
    await press('Save name');
    act(() => renderer!.unmount());
    reply.release();
    await settle();
    await showManageTags();
    expect(screenText()).toContain('Your change went through');
    expect(screenText()).toContain('Renamed to Weekly groceries.');
  });

  it('holds a Tag’s options while the list updates, instead of dropping the tap', async () => {
    await openManageTags();
    const read = held();
    server.holdRead = read.promise;
    const list = renderer!.root.find(
      (node: ReactTestInstance) =>
        String(node.type) === 'ScrollView' && !!node.props.refreshControl,
    );
    act(() => list.props.refreshControl.props.onRefresh());
    await settle();
    // Tapped while the list updates: the options open, their actions waiting for it.
    await pressRow(row);
    expect(sheetTitle()).toEqual([longName]);
    expect(labelled('Rename, Saved Expenses show the new name').props.accessibilityState).toEqual({
      disabled: true,
      busy: false,
    });
    await press('Rename, Saved Expenses show the new name');
    expect(sheetTitle()).toEqual([longName]);
    read.release();
    await settle();
    await press('Rename, Saved Expenses show the new name');
    expect(sheetTitle()).toEqual(['Rename Tag']);
  });

  it('closes a Tag’s options on going offline, and leaves them closed on coming back', async () => {
    await openManageTags();
    await pressRow(row);
    expect(sheetTitle()).toEqual([longName]);
    act(() => renderer!.update(tagsScreen(true)));
    await settle();
    expect(sheetTitle()).toEqual([]);
    act(() => renderer!.update(tagsScreen(false)));
    await settle();
    expect(sheetTitle()).toEqual([]);
  });
});

describe('The name box', () => {
  it('says an active Tag already has the name, and holds Create until it changes', async () => {
    await openManageTags();
    await press('New Tag');
    act(() => labelled('Tag name').props.onChangeText(longName.toUpperCase()));
    expect(screenText()).toContain('An active Tag already uses this name.');
    expect(labelled('Create Tag').props.accessibilityState.disabled).toBe(true);
    expect(labelled('Create Tag').props.accessibilityHint).toBe('Choose a name no other Tag uses');
    act(() => labelled('Tag name').props.onChangeText('Weekly groceries'));
    expect(screenText()).not.toContain('An active Tag already uses this name.');
    expect(labelled('Create Tag').props.accessibilityState.disabled).toBe(false);
  });

  it('takes 50 characters at most, and counts them', async () => {
    await openManageTags();
    await press('New Tag');
    expect(labelled('Tag name').props.maxLength).toBe(50);
    act(() => labelled('Tag name').props.onChangeText('x'.repeat(50)));
    expect(screenText()).toContain('50/50');
    expect(offered('50 of 50 characters')).toBe(true);
  });
});

describe('A change’s short note', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('goes after its time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    act(() => labelled('Tag name').props.onChangeText('Weekly groceries'));
    await press('Save name');
    expect(screenText()).toContain('Renamed to Weekly groceries');
    act(() => {
      vi.advanceTimersByTime(doneShownFor);
    });
    await settle();
    expect(screenText()).not.toContain('Renamed to Weekly groceries');
  });

  it('stays longer when Android’s accessibility timeout asks for more time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const recommended = vi
      .spyOn(AccessibilityInfo, 'getRecommendedTimeoutMillis')
      .mockResolvedValue(3 * doneShownFor);
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    act(() => labelled('Tag name').props.onChangeText('Weekly groceries'));
    await press('Save name');
    expect(recommended).toHaveBeenCalledWith(doneShownFor);
    act(() => {
      vi.advanceTimersByTime(doneShownFor);
    });
    await settle();
    expect(screenText()).toContain('Renamed to Weekly groceries');
    act(() => {
      vi.advanceTimersByTime(2 * doneShownFor);
    });
    await settle();
    expect(screenText()).not.toContain('Renamed to Weekly groceries');
    recommended.mockRestore();
  });

  it('leaves no timer behind when the screen closes first', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const set = vi.spyOn(globalThis, 'setTimeout');
    const cleared = vi.spyOn(globalThis, 'clearTimeout');
    await openManageTags();
    await pressRow(row);
    await press('Rename, Saved Expenses show the new name');
    act(() => labelled('Tag name').props.onChangeText('Weekly groceries'));
    await press('Save name');
    const index = set.mock.calls.findIndex(([, delay]) => delay === doneShownFor);
    expect(index).toBeGreaterThanOrEqual(0);
    const timer = set.mock.results[index]!.value;
    act(() => renderer!.unmount());
    expect(cleared).toHaveBeenCalledWith(timer);
    set.mockRestore();
    cleared.mockRestore();
  });
});

describe('What the screen says', () => {
  it('says a failed read is a failed refresh, not a change to check', async () => {
    await openManageTags();
    server.failRead = true;
    const list = renderer!.root.find(
      (node: ReactTestInstance) =>
        String(node.type) === 'ScrollView' && !!node.props.refreshControl,
    );
    act(() => list.props.refreshControl.props.onRefresh());
    await settle();
    expect(screenText()).toContain('Couldn’t refresh the Tags. Pull down to try again.');
    expect(screenText()).not.toContain('hear back');
    // The Tags already read stay listed.
    expect(screenText()).toContain(longName);
  });

  it('after a refused Archive, says the Tag is up to date without a name to keep', async () => {
    await openManageTags();
    await pressRow('Old rent, archived');
    await press('Restore, Offer it on new Expenses again');
    await pressRow(`${longName}, active`);
    await press('Archive, Stop offering it. Saved Expenses keep it.');
    server.refusal = { status: 409, code: 'TAG_CHANGED' };
    await press('Archive Tag');
    expect(screenText()).toContain('Not saved');
    server.refusal = null;
    await press('See the latest');
    expect(screenText()).toContain('Updated to the latest. Try again when you’re ready.');
    expect(screenText()).not.toContain('Your name is kept');
  });

  it('reads out a name clash as it appears, from a note that is always there', async () => {
    await openManageTags();
    await press('New Tag');
    /** The name box's note: the one polite live region on screen. */
    const note = () =>
      renderer!.root.find(
        (node: ReactTestInstance) =>
          typeof node.type === 'string' && node.props.accessibilityLiveRegion === 'polite',
      );
    const says = (text: string) =>
      note().findAll(
        (node: ReactTestInstance) => String(node.type) === 'Text' && node.props.children === text,
      ).length > 0;
    const before = note();
    expect(says('Members can pick it on new Expenses')).toBe(true);
    act(() => labelled('Tag name').props.onChangeText(longName));
    // The same region, now with the clash: a screen reader hears the change.
    expect(note()).toBe(before);
    expect(says('An active Tag already uses this name.')).toBe(true);
  });

  it('wraps a long Tag name in its row, instead of cutting it off', async () => {
    await openManageTags();
    const title = renderer!.root.find(
      (node: ReactTestInstance) => String(node.type) === 'Text' && node.props.children === longName,
    );
    // At 200% it takes as many lines as it needs (#639).
    expect(title.props.numberOfLines).toBe(0);
  });
});

/** Alex's Tags read, then laid out again at this size and in this appearance. */
async function showTagsAt(size: (typeof largeTextWindows)[number], mode: 'light' | 'dark') {
  await openManageTags();
  setWindow(size);
  act(() =>
    renderer!.update(
      <ThemeContext.Provider value={getSemanticTokens(mode)}>
        {tagsScreen(false)}
      </ThemeContext.Provider>,
    ),
  );
  await settle();
}

// #639: on the emulator at density 160, "ACTIVE · 6" drew "ACTIVE ·" and "ARCHIVED · 3"
// "ARCHIVED ·", at 100% and 130%: each section's title is as wide as its words, and Android,
// laying it out again to draw it, wrapped the count out of sight. They keep room to spare.
describe.each(['light', 'dark'] as const)('Tags at large text in %s (#639)', (mode) => {
  it.each(largeTextWindows)(
    'keeps each section’s count whole, $width dp at $fontScale× text',
    async (size) => {
      await showTagsAt(size, mode);
      for (const label of ['Active\u00a0· 1', 'Archived\u00a0· 1', 'New Tag'])
        expect(labelRuns(renderer!.root, label), label).toEqual([[label, hairSpace]]);
    },
  );
});

/** The visible sheet's header: its title, any subtitle, and its action. */
const sheetHeader = () => {
  const [modal] = findHosts(
    renderer!.toJSON(),
    (props, type) => type === 'Modal' && props.transparent === true && props.visible === true,
  );
  const [area] = findHosts(modal!, (props) => props.testID === 'sheet-drag-area');
  return area!.children![1] as ReactTestRendererJSON;
};

// #639: at 200% on a 360dp phone a long Tag's name stopped after three lines in its row, and in
// its options' title. From 150% it takes the lines it needs; at 130% three lines still hold it.
// The Rename sheet's "Currently …" subtitle reads in full beside Cancel at every size: its
// second line in the QA screenshot was covered by the keyboard's floating suggestion, which the
// layout can't move.
describe.each(['light', 'dark'] as const)('a long Tag at large text in %s (#639)', (mode) => {
  it.each(largeTextWindows)(
    'reads in full in its row, its options and Rename, $width dp at $fontScale× text',
    async (size) => {
      await showTagsAt(size, mode);
      const rows = findHosts(
        renderer!.toJSON(),
        (props, type) => type === 'Pressable' && flatten(props.style).minHeight === 60,
      );
      expect(rows.length).toBeGreaterThan(0);
      // Each row lies in a Card inset 16dp from the screen's edges, inside its 1dp border.
      for (const tagRow of rows)
        expect(unreadText(tagRow, size.fontScale, size.width - 34)).toEqual([]);
      await pressRow(row);
      expect(unreadText(sheetHeader(), size.fontScale, size.width)).toEqual([]);
      await press('Rename, Saved Expenses show the new name');
      expect(sheetTitle()).toEqual(['Rename Tag']);
      expect(unreadText(sheetHeader(), size.fontScale, size.width)).toEqual([]);
    },
  );
});

/**
 * This phone, whose stores outlive the app as SQLite and SecureStore do (#638): Alex signs in
 * online and may open Tags, then the app starts again without a connection.
 */
function coldPhone() {
  const backend = tagBackend();
  const phone = testPhone(backend, {
    origin: 'http://tags.example.test',
    newSubmissionKey: () => crypto.randomUUID(),
    parts: {
      pendingInvitation: undefined,
      expenseDrafts: undefined,
      settlementAttempts: undefined,
      draftRequests: undefined,
      groupCreations: undefined,
      netInfo: undefined,
    },
  });
  delete phone.stores.savedQueries.retainGroups;
  const boot = () => phone.open();
  return {
    boot,
    /** Whether this phone keeps Harbour Flat's Tags. */
    keepsTags: () =>
      phone.stores.savedQueries.records.has(`${alex.id}/api/groups/${groupId}/tag-actions`),
    /** The app is closed and started again, without a connection. */
    async restartOffline() {
      act(() => renderer?.unmount());
      renderer = undefined;
      controller?.dispose();
      backend.online = false;
      controller = boot();
      await controller.restore();
      expect(controller.getSnapshot()).toMatchObject({
        auth: { status: 'authenticated' },
        offline: { active: true },
      });
    },
  };
}

/** Tags at 130% text on a 360dp phone, in light or dark, as the app shows it now. */
async function showTagsIn(mode: 'light' | 'dark') {
  views = [];
  measured = [];
  setWindow({ width: 360, height: 780, fontScale: 1.3 });
  const offline = controller!.getSnapshot().offline.active;
  act(() => {
    renderer = create(
      <ThemeContext.Provider value={getSemanticTokens(mode)}>
        {tagsScreen(offline)}
      </ThemeContext.Provider>,
      nativeViews(),
    );
  });
  await settle();
}

/** The content's width on a 360dp phone: its 16dp padding each side. */
const room = 360 - 32;
/** The laid-out text node that says exactly this, a pill's hair space aside. */
const textHost = (text: string) =>
  findHosts(renderer!.toJSON() as ReactTestRendererJSON, (_props, type) => type === 'Text').find(
    (node) => (node.children ?? []).join('').replace(hairSpace, '') === text,
  );

describe.each(['light', 'dark'] as const)(
  'Tags after a cold offline start, at 130 percent text in %s (#638)',
  (mode) => {
    it('lists the saved Tags read only, with when they were saved, and never a load error', async () => {
      const phone = coldPhone();
      controller = phone.boot();
      await controller.signIn('alex');
      await showTagsIn(mode);
      expect(screenText()).toContain(longName);
      await vi.waitFor(() => expect(phone.keepsTags()).toBe(true));
      await phone.restartOffline();
      await showTagsIn(mode);
      // The banner's promise is kept: the saved Tags are listed, Active then Archived.
      expect(screenText()).toContain(
        'You’re offline. You can see the Tags; changing them needs a connection.',
      );
      expect(screenText()).toContain(longName);
      expect(screenText()).toContain('Old rent');
      expect(screenText()).toContain('Harbour Flat\u00a0· 1 active');
      // This phone's copy says so, with its time, as every saved Group screen does.
      const status = screenText()
        .split('\n')
        .map((line) => line.replace(hairSpace, ''))
        .find((line) => line.startsWith('Saved '));
      expect(status, 'a "Saved …" status').toBeDefined();
      expect(screenText()).not.toMatch(/^Updated /m);
      // Never the load error, nor a refresh to retry, beside the promise.
      expect(screenText()).not.toContain('The Tags couldn’t be loaded.');
      expect(screenText()).not.toContain('Couldn’t refresh the Tags');
      expect(screenText()).not.toContain('Not available offline');
      expect(offered('Try again')).toBe(false);
      // Nothing can be changed offline.
      expect(offered('New Tag')).toBe(false);
      expect(rowOffered(`${longName}, active. Opens`)).toBe(false);
      // The status stays on one line inside the content at 130%: nothing is cut off.
      const badge = textHost(status!)!;
      expect(layoutWidth(badge, 1.3)).toBeLessThanOrEqual(room);
      expect(layoutHeight(badge, 1.3, room)).toBe(layoutHeight(badge, 1.3));
      // The saved list keeps #639's layout: each section's count whole, and the long Tag's
      // name read in full in its row, inside its Card's border. Read only, a row is a View.
      for (const label of ['Active\u00a0· 1', 'Archived\u00a0· 1'])
        expect(labelRuns(renderer!.root, label), label).toEqual([[label, hairSpace]]);
      const rows = findHosts(
        renderer!.toJSON(),
        (props, type) =>
          ['View', 'Pressable'].includes(type) &&
          flatten(props.style).minHeight === 60 &&
          flatten(props.style).paddingHorizontal === 14,
      );
      expect(rows.length).toBeGreaterThan(0);
      for (const tagRow of rows) expect(unreadText(tagRow, 1.3, 360 - 34)).toEqual([]);
    });

    it('says the Tags aren’t saved on this phone, without the banner’s promise or a load error', async () => {
      const phone = coldPhone();
      controller = phone.boot();
      await controller.signIn('alex');
      await phone.restartOffline();
      await showTagsIn(mode);
      expect(screenText()).toContain('Not available offline');
      expect(screenText()).toContain(
        'This Group’s Tags aren’t saved on this phone. Connect to load them.',
      );
      // Neither the promise that they can be seen, nor a load failure, nor an empty list.
      expect(screenText()).not.toContain('You can see the Tags');
      expect(screenText()).not.toContain('The Tags couldn’t be loaded.');
      const headings = renderer!.root
        .findAll(
          (node: ReactTestInstance) =>
            String(node.type) === 'Text' && node.props.accessibilityRole === 'header',
        )
        .map((node) => [node.props.children].flat().join(''));
      expect(headings).toContain('Not available offline');
      expect(headings.filter((heading) => /^(Active|Archived)\b/.test(heading))).toEqual([]);
      expect(screenText()).not.toContain('No active Tags');
      expect(offered('New Tag')).toBe(false);
      // Its message wraps inside the card at 130%, beside the card's icon, never past its edge.
      const message = textHost(
        'This Group’s Tags aren’t saved on this phone. Connect to load them.',
      )!;
      expect(layoutWidth(message, 1.3)).toBeGreaterThan(room - 52);
      expect(layoutHeight(message, 1.3, room - 52)).toBeGreaterThan(layoutHeight(message, 1.3));
      // Try again reads the Tags again, and nothing else.
      expect(labelled('Try again').props.disabled).toBeFalsy();
    });
  },
);

describe.each(['light', 'dark'] as const)('an archived Tag in %s (#646)', (mode) => {
  it('greys its name only: the ⋮ beside it keeps its full contrast', async () => {
    await openManageTags();
    await showTagsIn(mode);
    const tokens = getSemanticTokens(mode);
    const json = renderer!.toJSON() as ReactTestRendererJSON;
    const read = (node: ReactTestRendererJSON | string): string =>
      typeof node === 'string' ? node : (node.children ?? []).map(read).join('');
    // The outer text of the name: a title cut at its tail nests its words in a second text.
    const nameColor = (name: string) =>
      flatten(
        findHosts(json, (_props, type) => type === 'Text').find((node) => read(node) === name)!
          .props.style,
      ).color;
    expect(nameColor('Old rent')).toBe(tokens.textSecondary);
    expect(nameColor(longName)).toBe(tokens.text);
    // The row itself isn't dimmed, and its ⋮ is drawn as an active Tag's is.
    const row = (label: string) =>
      findHosts(json, (props) => props.accessibilityLabel === label)[0]!;
    const archived = row('Old rent, archived. Opens Restore and Delete');
    const active = row(`${longName}, active. Opens Rename`);
    expect(flatten(archived.props.style).opacity).toBeUndefined();
    const menu = (node: ReactTestRendererJSON) =>
      findHosts(
        node,
        (props, type) => type === 'Ionicons' && props.name === 'ellipsis-vertical',
      ).map((icon) => icon.props.color);
    expect(menu(archived)).toEqual([tokens.textMuted]);
    expect(menu(archived)).toEqual(menu(active));
  });
});

// #1310 (RelAArchiveAndTag, phones 4 to 6): Tag options gain Delete, which asks first and names
// the Tag; a Tag in use is refused in the server's words, with Archive offered instead.
const snacksId = 'c00000000000000000000009';
const inUse = 'This Tag is used by Expenses or recurring templates and cannot be deleted.';
/** Alex's Tags with Snacks beside the long-named one, so neither is the last active Tag. */
async function openWithSnacks(offline = false) {
  server.tags.push({
    id: snacksId,
    name: 'Snacks',
    revision: 0,
    isArchived: false,
    isDeleted: false,
  });
  await openManageTags(offline);
}
const posts = () => [...server.receipts.values()].length;
/** The sheet showing, as laid out. */
const shownSheet = () =>
  findHosts(
    renderer!.toJSON(),
    (props, type) => type === 'Modal' && props.transparent === true && props.visible === true,
  )[0];

describe('Deleting a Tag (#1310)', () => {
  it('offers Delete in red under Rename and Archive, saying it asks first', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    expect(sheetTitle()).toEqual(['Snacks']);
    const options = renderer!.root
      .findAll(
        (node: ReactTestInstance) =>
          typeof node.type === 'string' &&
          typeof node.props.onPress === 'function' &&
          /^(Rename|Archive|Delete)\b/.test(String(node.props.accessibilityLabel ?? '')),
      )
      .map((node) => String(node.props.accessibilityLabel));
    expect(options).toEqual([
      'Rename, Saved Expenses show the new name',
      'Archive, Stop offering it. Saved Expenses keep it.',
      'Delete Snacks, you’ll be asked to confirm',
    ]);
    expect(screenText()).toContain('You’ll be asked to confirm');
    const title = renderer!.root.find(
      (node: ReactTestInstance) => String(node.type) === 'Text' && node.props.children === 'Delete',
    );
    expect(flatten(title.props.style).color).toBe(getSemanticTokens('light').status.negative);
  });

  it('offers Delete under Restore for an archived Tag', async () => {
    await openManageTags();
    await press('Old rent, archived. Opens Restore and Delete');
    expect(offered('Restore, Offer it on new Expenses again')).toBe(true);
    expect(offered('Delete Old rent, you’ll be asked to confirm')).toBe(true);
  });

  it('keeps Delete from the only active Tag, saying why', async () => {
    await openManageTags();
    await pressRow(row);
    expect(offered(`Delete ${longName}, you’ll be asked to confirm`)).toBe(false);
    expect(
      offered(
        `Delete ${longName}, unavailable. Keep one active Tag. Create or restore another Tag first.`,
      ),
    ).toBe(true);
  });

  it('asks first, naming the Tag and its Group, and Cancel sends nothing', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    expect(sheetTitle()).toEqual(['Delete Snacks?']);
    expect(screenText()).toContain(
      'Snacks will be removed from Harbour Flat. This can’t be undone.',
    );
    // The red Delete Tag sits in the footer, in thumb reach, named for the screen reader.
    expect(labelled('Delete Snacks').props.accessibilityState).toEqual({
      disabled: false,
      busy: false,
    });
    await pressInSheet('Cancel, keeping Snacks');
    expect(sheetTitle()).toEqual([]);
    expect(posts()).toBe(0);
    expect(screenText()).toContain('Snacks');
  });

  it('closes the confirm first on Android Back, leaving Tags open', async () => {
    await openWithSnacks();
    const onClose = vi.fn();
    act(() =>
      renderer!.update(
        <TagManager
          controller={controller!}
          groupId={groupId}
          groupName="Harbour Flat"
          accountId={alex.id}
          offline={false}
          onClose={onClose}
        />,
      ),
    );
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    const sheet = renderer!.root.find(
      (node: ReactTestInstance) =>
        String(node.type) === 'Modal' && node.props.transparent && node.props.visible,
    );
    await act(async () => sheet.props.onRequestClose());
    await settle();
    expect(sheetTitle()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
    expect(posts()).toBe(0);
  });

  it('deletes the Tag: it leaves the list, and a short note says so, with no Undo', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    await press('Delete Snacks');
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).toContain('Snacks deleted');
    expect(rowOffered('Snacks,')).toBe(false);
    expect(offered('Undo')).toBe(false);
    expect(screenText()).toContain('Active · 1');
    expect(server.tags.find((tag) => tag.id === snacksId)!.isDeleted).toBe(true);
  });

  it('holds the sheet while Delete is sent, its button busy', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    const reply = held();
    server.holdPost = reply.promise;
    act(() => labelled('Delete Snacks').props.onPress());
    await settle();
    expect(labelled('Deleting…').props.accessibilityState).toEqual({ disabled: true, busy: true });
    const sheet = renderer!.root.find(
      (node: ReactTestInstance) =>
        String(node.type) === 'Modal' && node.props.transparent && node.props.visible,
    );
    const cancel = sheet.find(
      (node: ReactTestInstance) =>
        typeof node.type === 'string' && node.props.accessibilityLabel === 'Cancel',
    );
    expect(cancel.props.accessibilityState.disabled).toBe(true);
    reply.release();
    await settle();
    expect(screenText()).toContain('Snacks deleted');
  });

  it('refuses a Tag in use in the server’s words, and archives it instead in one tap', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    server.refusal = { status: 409, code: 'TAG_IN_USE', error: inUse };
    await press('Delete Snacks');
    expect(sheetTitle()).toEqual(['Delete Snacks?']);
    expect(screenText()).toContain(inUse);
    expect(screenText()).not.toContain('Not saved');
    expect(offered('Delete Snacks')).toBe(false);
    expect(offered('Close, keeping Snacks')).toBe(true);
    server.refusal = null;
    await press('Archive Snacks instead');
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).toContain('Snacks archived');
    expect(server.tags.find((tag) => tag.id === snacksId)).toMatchObject({
      isArchived: true,
      isDeleted: false,
    });
  });

  it('says a refused, archived Tag is already archived, and offers only OK', async () => {
    await openManageTags();
    await press('Old rent, archived. Opens Restore and Delete');
    await press('Delete Old rent, you’ll be asked to confirm');
    server.refusal = { status: 409, code: 'TAG_IN_USE', error: inUse };
    await press('Delete Old rent');
    expect(screenText()).toContain(inUse);
    expect(screenText()).toContain(
      'Old rent is already archived, so it isn’t offered on new Expenses.',
    );
    expect(offered('Archive Old rent instead')).toBe(false);
    await pressInSheet('OK');
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).not.toContain(inUse);
  });

  it('keeps today’s review for a Tag changed meanwhile', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    server.refusal = { status: 409, code: 'TAG_CHANGED' };
    await press('Delete Snacks');
    expect(screenText()).toContain('Not saved');
    expect(labelled('Delete Snacks').props.accessibilityHint).toBe('See the latest first');
    server.refusal = null;
    await press('See the latest');
    expect(screenText()).toContain('Updated to the latest. Try again when you’re ready.');
    await press('Delete Snacks');
    expect(screenText()).toContain('Snacks deleted');
  });

  it('says a Tag someone else already deleted is gone', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    const snacks = server.tags.find((tag) => tag.id === snacksId)!;
    snacks.isDeleted = snacks.isArchived = true;
    server.refusal = { status: 409, code: 'TAG_CHANGED' };
    await press('Delete Snacks');
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).toContain('Snacks was already deleted');
    expect(rowOffered('Snacks,')).toBe(false);
  });

  it('moves a Delete whose reply was lost to a banner, to check rather than resend', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    server.loseReply = true;
    await press('Delete Snacks');
    expect(sheetTitle()).toEqual([]);
    expect(screenText()).toContain('Deleting Snacks isn’t confirmed');
    await press('Check again');
    expect(screenText()).toContain('Your change went through');
    expect(screenText()).toContain('Snacks deleted.');
    expect(screenText()).not.toContain('It has since been removed.');
  });

  it('disables Delete offline, saying it needs a connection', async () => {
    await openWithSnacks();
    await press('Snacks, active. Opens Rename, Archive and Delete');
    await press('Delete Snacks, you’ll be asked to confirm');
    act(() => renderer!.update(tagsScreen(true)));
    await settle();
    expect(sheetTitle()).toEqual(['Delete Snacks?']);
    expect(labelled('Delete Snacks').props.accessibilityState.disabled).toBe(true);
    expect(labelled('Delete Snacks').props.accessibilityHint).toBe(
      'Changing Tags needs a connection',
    );
    expect(posts()).toBe(0);
  });
});

describe.each(['light', 'dark'] as const)('Deleting a Tag at large text in %s (#1310)', (mode) => {
  it.each(largeTextWindows)(
    'reads its options, confirm and refusal in full, $width dp at $fontScale× text',
    async (size) => {
      server.tags.push({
        id: snacksId,
        name: longName.replace('Shared', 'Weekly'),
        revision: 0,
        isArchived: false,
        isDeleted: false,
      });
      await showTagsAt(size, mode);
      const name = longName.replace('Shared', 'Weekly');
      await pressRow(`${name}, active`);
      expect(unreadText(shownSheet()!, size.fontScale, size.width)).toEqual([]);
      await press(`Delete ${name}, you’ll be asked to confirm`);
      expect(sheetTitle()).toEqual([`Delete ${name}?`]);
      expect(unreadText(shownSheet()!, size.fontScale, size.width)).toEqual([]);
      server.refusal = { status: 409, code: 'TAG_IN_USE', error: inUse };
      await press(`Delete ${name}`);
      expect(screenText()).toContain(inUse);
      expect(unreadText(shownSheet()!, size.fontScale, size.width)).toEqual([]);
    },
  );
});
