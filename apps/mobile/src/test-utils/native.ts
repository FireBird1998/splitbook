import { vi } from 'vitest';

// Stand-ins for React Native, react-native-safe-area-context and Ionicons, mocked for every test
// file by `./setup.ts`. Components render as host names ('View', 'Pressable', …), so a rendered
// tree keeps the props (roles, labels, states, handlers) that Android receives.
//
// Tests change the stand-ins through the helpers below. After every test the stand-ins return to
// the file's defaults and their recorded calls are cleared, so tests pass in any order.

type Window = { width: number; height: number; scale: number; fontScale: number };

const phone: Window = { width: 412, height: 915, scale: 2, fontScale: 1 };
let fileWindow: Window = { ...phone };
const currentWindow: Window = { ...phone };
let currentAppState = 'active';
const appStateListeners: ((state: string) => void)[] = [];
const keyboardListeners = new Map<
  string,
  Set<(event: { endCoordinates: { height: number; screenY: number } }) => void>
>();
let keyboardHeight = 0;
let keyboardTop = 0;
const connectionListeners: ((state: { isConnected: boolean | null }) => void)[] = [];
const backListeners: (() => boolean)[] = [];
const reduceMotionListeners: ((enabled: boolean) => void)[] = [];
let reduceMotion = false;
let initialURL: string | null = null;
const urlListeners = new Set<(event: { url: string }) => void>();
/** Android delivers a widget deep link while the existing app is backgrounded. */
export function emitURL(url: string) {
  for (const listener of [...urlListeners]) listener({ url });
}

/**
 * Sets the window every test in this file starts from; call it at the top of the file.
 * Without it, tests lay out for 412×915 at 1× text.
 */
export function setFileWindow(size: Partial<Window>) {
  fileWindow = { ...phone, ...size };
  Object.assign(currentWindow, fileWindow);
}

/** Changes the window size and text scale for the rest of the current test. */
export function setWindow(size: Partial<Window>) {
  Object.assign(currentWindow, size);
}

/** Android reports a new app state, e.g. 'active' when the app returns to the foreground. */
export function emitAppState(state: string) {
  currentAppState = state;
  for (const listener of [...appStateListeners]) listener(state);
}

/** The system keyboard opens above an edge-to-edge window, without resizing it. */
export function emitKeyboard(height: number, screenY = currentWindow.height - height) {
  keyboardHeight = height;
  keyboardTop = screenY;
  for (const listener of keyboardListeners.get(height ? 'keyboardDidShow' : 'keyboardDidHide') ??
    [])
    listener({ endCoordinates: { height, screenY } });
}

/** How many times `Keyboard.dismiss`, which blurs the focused text box, has been called. */
export function keyboardDismissals() {
  return spies.dismissKeyboard.mock.calls.length;
}

/** Android's hardware or gesture Back; returns whether a listener handled it. */
export function pressBack() {
  return backListeners.some((listener) => listener());
}

/** The link that opened the app, which `Linking.getInitialURL` answers with; none unless set. */
export function setInitialURL(url: string | null) {
  initialURL = url;
}

/** How many Back listeners are registered, e.g. to check the App is listening at all. */
export function backListenerCount() {
  return backListeners.length;
}

/**
 * Android's "Remove animations" setting (reduce motion) changes; off unless a test turns it on.
 * `AccessibilityInfo.isReduceMotionEnabled` answers with it, and its listeners hear the change.
 */
export function setReduceMotion(enabled: boolean) {
  reduceMotion = enabled;
  for (const listener of [...reduceMotionListeners]) listener(enabled);
}

/** Where a finger is on the screen, in dp, as a touch event reports it. */
interface TouchPoint {
  pageX: number;
  pageY: number;
}

type PressableNode = { props: Record<string, unknown> };
const deliver = (node: PressableNode, handler: string, nativeEvent: Record<string, unknown>) => {
  const handle = node.props[handler];
  if (typeof handle === 'function') handle({ nativeEvent });
};

/**
 * A finger on a Pressable stand-in, landing at the first point of `path`, moving through the
 * rest and lifting at the last, delivered to the handlers in the order React Native calls them on
 * Android, where the responder's events come before the touch events: `onPressIn` then
 * `onTouchStart` where it lands, `onPressMove` then `onTouchMove` at each later point, then
 * `onPressOut`, `onPress` and `onTouchEnd` where it lifts. With `lift: false` it stays down at the
 * last point. With `moves: false` no move reaches the row: it lifts at the last point straight
 * after landing, as a fast swipe can arrive once its moves are coalesced.
 *
 * This is what Android delivers for a drag on a list too short to scroll: nothing takes the
 * touch, and Pressability still presses on release unless the touch left the row's measured
 * area, which on a device it didn't always (#665). A row tells a drag from a tap itself.
 * Wrap it in `act`.
 */
export function touchAlong(
  node: PressableNode,
  path: [TouchPoint, ...TouchPoint[]],
  { lift = true, moves = true }: { lift?: boolean; moves?: boolean } = {},
) {
  const [landed, ...later] = path;
  const touch = (point: TouchPoint) => ({ ...point, touches: [point], changedTouches: [point] });
  deliver(node, 'onPressIn', touch(landed));
  deliver(node, 'onTouchStart', touch(landed));
  for (const point of moves ? later : []) {
    deliver(node, 'onPressMove', touch(point));
    deliver(node, 'onTouchMove', touch(point));
  }
  if (!lift) return;
  // The finger that lifts is no longer among the touches.
  const at = path.at(-1) ?? landed;
  const lifted = { ...at, touches: [], changedTouches: [at] };
  deliver(node, 'onPressOut', lifted);
  deliver(node, 'onPress', lifted);
  deliver(node, 'onTouchEnd', lifted);
}

/**
 * A screen reader's activate, TalkBack's double tap: Android clicks the view, and Pressability
 * calls `onPress` with the click, an event no finger made, so it has no position. Wrap it in
 * `act`.
 */
export function activateWithScreenReader(node: PressableNode) {
  deliver(node, 'onPress', {});
}

/** `Animated.spring`, recorded so a test can check how a sheet settles. */
export const spring = vi.fn(() => ({ start: vi.fn() }));

/**
 * An animation the stand-ins hand back: it never runs, so no value moves and a rendered test
 * never depends on timing. A test checks what was started and stopped, and with what config.
 */
interface StandInAnimation {
  kind: 'timing' | 'loop' | 'sequence';
  animations?: StandInAnimation[];
  value?: unknown;
  config?: Record<string, unknown>;
  animation?: StandInAnimation;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}
const animation = (fields: Omit<StandInAnimation, 'start' | 'stop'>): StandInAnimation => ({
  ...fields,
  start: vi.fn(),
  stop: vi.fn(),
});
/** `Animated.timing`, recorded with its value and config. */
export const timing = vi.fn((value: unknown, config: Record<string, unknown>) =>
  animation({ kind: 'timing', value, config }),
);
export const sequence = vi.fn((animations: StandInAnimation[]) =>
  animation({ kind: 'sequence', animations }),
);
/** `Animated.loop`, recorded with the animation it repeats. */
export const loop = vi.fn((inner: StandInAnimation) =>
  animation({ kind: 'loop', animation: inner }),
);

/**
 * Frames: what waits for the next one (`requestAnimationFrame`) runs when a test calls
 * `nextFrame`, so a test sees what happens before a frame and after it.
 */
const waitingForFrame = new Map<number, (time: number) => void>();
let lastFrame = 0;
export function requestAnimationFrame(callback: (time: number) => void) {
  lastFrame += 1;
  waitingForFrame.set(lastFrame, callback);
  return lastFrame;
}
export function cancelAnimationFrame(frame: number) {
  waitingForFrame.delete(frame);
}
export function nextFrame() {
  const due = [...waitingForFrame.values()];
  waitingForFrame.clear();
  for (const callback of due) callback(Date.now());
}

/** `Animated.Value`: holds a number, and describes what is derived from it. */
class AnimatedValue {
  value: number;
  constructor(value: number) {
    this.value = value;
  }
  setValue(value: number) {
    this.value = value;
  }
  /** Reports where the value stands, as the native driver does when asked. */
  stopAnimation(callback?: (value: number) => void) {
    callback?.(this.value);
  }
  interpolate(config: { inputRange: number[]; outputRange: (number | string)[] }) {
    return { interpolation: config, of: this };
  }
}

const spies = {
  sendAccessibilityEvent: vi.fn(),
  alert: vi.fn(),
  setColorScheme: vi.fn(),
  openURL: vi.fn(),
  share: vi.fn(),
  dismissKeyboard: vi.fn(),
};

function listen<Listener>(listeners: Listener[], listener: Listener) {
  listeners.push(listener);
  return {
    remove: () => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    },
  };
}

/** Puts every stand-in back to the file's defaults; `./setup.ts` runs it after each test. */
export function resetNative() {
  currentAppState = 'active';
  Object.assign(currentWindow, fileWindow);
  appStateListeners.length = 0;
  keyboardListeners.clear();
  keyboardHeight = 0;
  keyboardTop = 0;
  connectionListeners.length = 0;
  backListeners.length = 0;
  initialURL = null;
  urlListeners.clear();
  // The kit listens for reduce motion for the life of the app, here a file: it hears the
  // setting go back off, as it would on a device, instead of losing its listener.
  if (reduceMotion) setReduceMotion(false);
  spring.mockClear();
  timing.mockClear();
  loop.mockClear();
  sequence.mockClear();
  waitingForFrame.clear();
  for (const spy of Object.values(spies)) spy.mockClear();
}

export const reactNative = {
  AccessibilityInfo: {
    sendAccessibilityEvent: spies.sendAccessibilityEvent,
    getRecommendedTimeoutMillis: async (timeout: number) => timeout,
    isReduceMotionEnabled: async () => reduceMotion,
    addEventListener: (_type: 'reduceMotionChanged', listener: (enabled: boolean) => void) =>
      listen(reduceMotionListeners, listener),
  },
  ActivityIndicator: 'ActivityIndicator',
  Alert: { alert: spies.alert },
  Animated: {
    View: 'AnimatedView',
    Image: 'AnimatedImage',
    // Not 'Text': only what a reader sees is text to a test.
    Text: 'AnimatedText',
    Value: AnimatedValue,
    multiply: (a: unknown, b: unknown) => ({ multiply: [a, b] }),
    spring,
    timing,
    loop,
    sequence,
  },
  // Easing curves are named, not run: no animation runs in a test.
  Easing: {
    bezier: (...points: number[]) => ({ bezier: points }),
    in: (easing: unknown) => ({ in: easing }),
    out: (easing: unknown) => ({ out: easing }),
    inOut: (easing: unknown) => ({ inOut: easing }),
    linear: 'linear',
    ease: 'ease',
    quad: 'quad',
    cubic: 'cubic',
    sin: 'sin',
  },
  AppState: {
    get currentState() {
      return currentAppState;
    },
    addEventListener: (_type: string, listener: (state: string) => void) =>
      listen(appStateListeners, listener),
  },
  Appearance: { setColorScheme: spies.setColorScheme },
  BackHandler: {
    addEventListener: (_type: string, listener: () => boolean) => listen(backListeners, listener),
  },
  Keyboard: {
    dismiss: spies.dismissKeyboard,
    isVisible: () => keyboardHeight > 0,
    metrics: () => (keyboardHeight ? { height: keyboardHeight, screenY: keyboardTop } : undefined),
    addListener: (
      event: string,
      listener: (event: { endCoordinates: { height: number; screenY: number } }) => void,
    ) => {
      const listeners = keyboardListeners.get(event) ?? new Set();
      keyboardListeners.set(event, listeners);
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  },
  KeyboardAvoidingView: 'KeyboardAvoidingView',
  Linking: {
    addEventListener: (_type: string, listener: (event: { url: string }) => void) => {
      urlListeners.add(listener);
      return { remove: () => urlListeners.delete(listener) };
    },
    getInitialURL: async () => initialURL,
    openURL: spies.openURL,
  },
  Image: 'Image',
  Modal: 'Modal',
  // Hands its config straight through as the handlers, so a test can drive a drag.
  PanResponder: { create: (config: object) => ({ panHandlers: config }) },
  // Android 15: text scales by Android 14's non-linear curves.
  Platform: { OS: 'android', Version: 35 },
  Pressable: 'Pressable',
  Switch: 'Switch',
  RefreshControl: 'RefreshControl',
  ScrollView: 'ScrollView',
  Share: { share: spies.share },
  StyleSheet: {
    create: <T>(styles: T) => styles,
    flatten: function flatten(style: unknown): Record<string, unknown> {
      if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
      return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
    },
    absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  },
  Text: 'Text',
  TextInput: 'TextInput',
  View: 'View',
  useColorScheme: () => 'light',
  useWindowDimensions: () => ({ ...currentWindow }),
};

/** `@react-native-community/netinfo`: the runtime can subscribe and dispose its listener. */
export const netInfo = {
  default: {
    configure: () => undefined,
    addEventListener: (listener: (state: { isConnected: boolean | null }) => void) =>
      listen(connectionListeners, listener).remove,
  },
};

export const safeAreaContext = {
  SafeAreaProvider: 'SafeAreaProvider',
  SafeAreaView: 'SafeAreaView',
};

// An icon is a host 'Ionicons' node carrying its name and color. It has no `font` map, which the
// App spreads into `useFonts`; the App tests replace `expo-font`.
export const ionicons = { default: 'Ionicons' };
