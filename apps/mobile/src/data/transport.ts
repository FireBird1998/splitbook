import { readSessionCookie } from './cookies';
import { GROUP_ARCHIVED_MESSAGE } from '@splitbook/shared/group-archive';
import {
  DATABASE_UNAVAILABLE,
  DATABASE_UNAVAILABLE_MESSAGE,
} from '@splitbook/shared/database-unavailable';
import type { FetchResponse, MobileFetch, MobileTimer } from './types';
import { PRODUCT_NAME } from '../product';

export const expiredMessage = 'Your session has expired. Sign in again to continue.';
export const storageMessage = 'Could not safely save your session. Please try signing in again.';

/** How long a request may take, from sending it until its whole body is read. */
const REQUEST_TIMEOUT_MS = 20_000;
/**
 * How long losing a Group waits for its refusal's body, whose code and message it keeps: the
 * Group's content goes at once, never after a reply that stalls (#214).
 */
const DENIAL_BODY_MS = 1_000;

/** The platform's own timer: the default for `MobileDependencies.timer`. */
const platformTimer: MobileTimer = (run, ms) => {
  const handle = setTimeout(run, ms);
  return () => clearTimeout(handle);
};

/**
 * The work belongs to a session that has ended or changed, or something newer replaced it: what
 * it would return is never shown or kept. Callers get it after a 401, a session change, or a
 * cookie this device can't keep.
 */
export class Superseded extends Error {}

/**
 * What a failed request means, for callers to branch on instead of messages or codes (ADR 0006):
 * - `network`: Splitbook couldn't be reached: no reply arrived, its body stopped arriving, or a
 *   gateway in front of Splitbook answered 502, 503 or 504 without a Splitbook error code;
 * - `timeout`: the 20-second limit passed, before or after the headers;
 * - `cancelled`: the caller's own signal ended it. It is never a reason to show a saved copy. A
 *   denial whose headers arrived stays `access-denied`, even when its body read is cancelled;
 * - `signed-out`: a 401 that doesn't end the session here (sign-out, the staging check, Google
 *   sign-in);
 * - `access-denied`: a 403, or a 404: the member can't see it, or it's gone;
 * - `stale-revision`: a 409 `STALE_REVISION`: someone saved a newer revision first;
 * - `rejected`: any other definite 4xx, so any 4xx but 401, 403, 404, 408 and 429: the server
 *   refused this request as sent;
 * - `malformed`: a 2xx whose body arrived whole but isn't JSON;
 * - `server-error`: any other 5xx, a 408 or 429, or an answer the app can't use. Splitbook's own
 *   503 DATABASE_UNAVAILABLE is one: Splitbook answered, so the device isn't offline, but its
 *   database couldn't be reached even after the server's one retry. It says so in the server's
 *   words (#826).
 */
export type FailureKind =
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'signed-out'
  | 'access-denied'
  | 'stale-revision'
  | 'rejected'
  | 'malformed'
  | 'server-error';

/** The kind a reply's status and code stand for, or a failure before any reply. */
function failureKind(status: number, code: string | null, networkFailure: boolean): FailureKind {
  if (networkFailure) return 'network';
  if (status === 401) return 'signed-out';
  if (status === 403 || status === 404) return 'access-denied';
  if (status === 409 && code === 'STALE_REVISION') return 'stale-revision';
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return 'rejected';
  return 'server-error';
}

export class RequestError extends Error {
  readonly kind: FailureKind;
  constructor(
    message: string,
    readonly status = 0,
    readonly code: string | null = null,
    readonly networkFailure = false,
    /** The server's own `error` text, shown only where it is known to be member-facing copy. */
    readonly serverMessage: string | null = null,
    /** Given only where the status, code and `networkFailure` don't already say it. */
    kind?: FailureKind,
    /** Parsed response data for endpoint-specific corrections (for example a Tag snapshot). */
    readonly details?: unknown,
  ) {
    super(message);
    this.kind = kind ?? failureKind(status, code, networkFailure);
  }
}

/** What the member is told when a Group was archived, which takes nothing more (#578). */
export const groupArchived = GROUP_ARCHIVED_MESSAGE;

/** An archived Group refuses as a lost one does (403), with its own code and words. */
const archivedRefusal = (details?: unknown) =>
  new RequestError(groupArchived, 403, 'GROUP_ARCHIVED', false, null, undefined, details);

/** What the member is told when a Group refuses them (403) or is gone (404). */
export const groupRefused = (status: number) =>
  status === 403
    ? 'You no longer have access to this group.'
    : 'This group is no longer available.';

/** `run` once at a time for each key (a session): calls made while it runs share its result. */
export function singleFlight<K, T>(run: (key: K) => Promise<T>) {
  const running = new Map<K, Promise<T>>();
  return (key: K) => {
    const shared = running.get(key) ?? run(key).finally(() => running.delete(key));
    running.set(key, shared);
    return shared;
  };
}

/** The caller's own signal ended the request. */
const cancelled = () =>
  new RequestError('This request was cancelled.', 0, null, false, null, 'cancelled');

/**
 * Splitbook couldn't be reached, so callers treat it as being offline: the saved copy, with the
 * time it was last verified. It carries no status, so nothing takes it for Splitbook's answer.
 */
const unreachable = (kind: 'network' | 'timeout') =>
  new RequestError(
    `Could not reach ${PRODUCT_NAME}. Check your connection and try again.`,
    0,
    null,
    true,
    null,
    kind,
  );

/** The statuses a gateway in front of Splitbook answers with when it can't reach Splitbook. */
const gatewayStatuses = [502, 503, 504];

export interface RequestOptions {
  /** Private installation ownership proof, never part of a URL or saved copy. */
  installationKey?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as `X-Splitbook-Revision`: the revision an edit or delete was made against. */
  revision?: number;
  body?: unknown;
  /** Sent instead of the session's cookie; null sends none. */
  sessionCookie?: string | null;
  /** A sign-out: its reply never installs a cookie, and its 401 doesn't end the session. */
  logout?: boolean;
  /** False: its reply's cookie isn't adopted, and its 401 doesn't end the session. */
  adoptSession?: boolean;
  /** The body exactly as it was stored before sending. */
  serializedBody?: string;
  idempotencyKey?: string;
  /**
   * The caller's own cancel. Aborting it ends the request with the `cancelled` kind, never as a
   * network failure. Only reads take one: writes stay explicit and are never cancelled.
   */
  signal?: AbortSignal;
  /**
   * Sign-in only. The server may start a session as soon as the request arrives, so a session
   * change doesn't abort it. A session its reply sets after a session change is handed here to
   * be revoked, never adopted or saved, and the caller then gets `Superseded`.
   */
  onAbandoned?: (cookie: string) => Promise<void>;
  /**
   * Sent for no session (`revokeDetached` only): no session change ends it or makes its answer
   * `Superseded`, and it changes no session state.
   */
  detached?: boolean;
}

export interface TransportDependencies {
  /** The backend origin, without /api. */
  apiBase: string;
  /** Sent as `Origin`. */
  authOrigin: string;
  /** The backend is HTTPS, so only secure session cookies are accepted. */
  secureTransport: boolean;
  /** Google builds check the staging backend, for this client, before any ordinary request. */
  googleEnabled: boolean;
  googleWebClientId?: string;
  googleEnvironment?: 'staging' | 'production';
  fetch: MobileFetch;
  now: () => number;
  /** Runs the 20-second timeout. Defaults to the platform's own. */
  timer?: MobileTimer;
  /**
   * The session, which the controller owns. The transport only reads it, and keeps the cookie
   * each reply sets.
   */
  session: {
    /** `owner` is still the session's generation: anything for an older one is dropped. */
    current(owner: number): boolean;
    /** The cookie ordinary requests send. */
    cookie(): string | null;
    /** Ownership of a Group read; joining or creating retires earlier access answers. */
    ownsGroup?(groupId: string): () => boolean;
    /**
     * Saves a cookie a reply set for `owner`'s session, and sends it from then on. Rejects with
     * `Superseded` once `owner` is no longer current.
     */
    saveCookie(owner: number, cookie: string): Promise<void>;
  };
  /**
   * The session ended (a 401 or an expired cookie), or its cookie can't be kept. Called with the
   * message and status to show, and a cookie to revoke when it can't be kept. The caller then
   * gets `Superseded`.
   */
  onExpired(
    owner: number,
    message: string,
    status?: 'signed-out' | 'error',
    unsaved?: string | null,
  ): Promise<void>;
  /**
   * The member lost access to a Group: a 403 under `/api/groups/:id`, or a 404 on exactly
   * `/api/groups/:id`. An archived Group counts as lost too (#578), with the code GROUP_ARCHIVED:
   * its own read says so, or it refuses a write. It finishes before the caller gets the error.
   */
  onGroupDenied(
    groupId: string,
    status: number,
    owner: number,
    path: string,
    code?: string,
  ): Promise<void>;
  /**
   * A read of a Group or of its Expense list ended: answered, failed or cancelled once sent. The
   * server may have created due recurring Expenses for it, so that Group's Balances and Home are
   * out of date (ADR 0006, M1-5, AMEND-1). Every such GET comes here, the checks a save or a
   * payment makes before it is sent included.
   */
  onLedgerRead?(groupId: string, owner: number, expenses: boolean): void;
}

/** What aborted a request first: a session change, the timeout, or the caller. */
type AbortSource = 'session' | 'timeout' | 'caller';

/**
 * The Android network layer: it sends each request with its headers, keeps the session cookie
 * each reply sets, checks the staging backend on Google builds, runs the 20-second timeout, and
 * turns every failure into a `RequestError` with a kind. It holds no session state and never
 * retries or queues: the controller keeps the session and its reads, and hears of an ended
 * session or a lost Group through `onExpired` and `onGroupDenied`, and of a replaced sign-in's
 * session through that sign-in's `onAbandoned`.
 */
export function createTransport({
  apiBase,
  authOrigin,
  secureTransport,
  googleEnabled,
  googleWebClientId,
  googleEnvironment = 'staging',
  fetch,
  now,
  timer = platformTimer,
  session,
  onExpired,
  onGroupDenied,
  onLedgerRead,
}: TransportDependencies) {
  /** Requests in flight, each by what aborts it. */
  const requests = new Set<(source: AbortSource) => void>();
  let verifiedGoogleBackend = -1;

  const assertCurrent = (owner: number) => {
    if (!session.current(owner)) throw new Superseded();
  };

  const adoptCookie = async (response: FetchResponse, owner: number) => {
    assertCurrent(owner);
    let next: string | null | undefined;
    try {
      next = readSessionCookie(response.headers, secureTransport, now());
    } catch {
      // The session in use is still valid on the server: revoked before it's given up.
      await onExpired(owner, storageMessage, 'error', session.cookie());
      throw new Superseded();
    }
    if (next === undefined) return;
    if (next === null) {
      await onExpired(owner, expiredMessage);
      throw new Superseded();
    }
    if (next === session.cookie()) return;
    try {
      await session.saveCookie(owner, next);
    } catch (error) {
      if (!(error instanceof Superseded)) await onExpired(owner, storageMessage, 'error', next);
      throw new Superseded();
    }
  };

  /** A replaced sign-in's reply: the session it sets, if any, goes to be revoked. */
  const abandon = async (
    response: FetchResponse,
    onAbandoned: (cookie: string) => Promise<void>,
  ) => {
    let abandoned: string | null | undefined;
    try {
      abandoned = readSessionCookie(response.headers, secureTransport, now());
    } catch {
      // A cookie this device can't read can't be sent to revoke either.
      return;
    }
    if (abandoned) await onAbandoned(abandoned);
  };

  const request = async (
    path: string,
    owner: number,
    options: RequestOptions = {},
  ): Promise<unknown> => {
    const live = () => options.detached === true || session.current(owner);
    const assertLive = () => {
      if (!live()) throw new Superseded();
    };
    assertLive();
    const ownGroup =
      (options.method ?? 'GET') === 'GET' && /^\/api\/groups\/([a-f\d]{24})$/i.exec(path)?.[1];
    const ownsGroup = ownGroup && session.ownsGroup?.(ownGroup);
    // Invitations can open even after restoration fails. Every ordinary request
    // must verify staging before it can send or adopt a session cookie.
    if (path !== '/.well-known/splitbook-mobile.json')
      await verifyGoogleBackend(owner, options.detached);
    assertLive();
    // A request its caller has already cancelled is never sent.
    if (options.signal?.aborted) throw cancelled();
    const abort = new AbortController();
    // expo/fetch throws the same error for an abort before the headers as for a lost connection,
    // and React Native's AbortSignal carries no reason, so the first source is recorded here.
    let aborted: AbortSource | null = null;
    const stop = (source: AbortSource) => {
      aborted ??= source;
      abort.abort();
    };
    // A sign-in outlives a session change: its reply is the only way to learn its session.
    if (!options.onAbandoned && !options.detached) requests.add(stop);
    const endTimeout = timer(() => stop('timeout'), REQUEST_TIMEOUT_MS);
    // Linked with a listener of its own, not AbortSignal.any, so a cancel is told apart.
    const cancel = () => stop('caller');
    options.signal?.addEventListener('abort', cancel);
    let received = false;
    /** The headers arrived and the body is being read. */
    let reading = false;
    const ledger =
      (options.method ?? 'GET') === 'GET'
        ? /^\/api\/groups\/([a-f\d]{24})(\/expenses)?(?:\?|$)/i.exec(path)
        : null;
    // Once, as soon as the server has answered, so before a refusal's purge; or when it ends.
    let noted = !ledger;
    const ledgerRead = () => {
      if (!noted) onLedgerRead?.(ledger![1], owner, !!ledger![2]);
      noted = true;
    };
    try {
      const outgoingCookie =
        options.sessionCookie === undefined ? session.cookie() : options.sessionCookie;
      const response = await fetch(`${apiBase}${path}`, {
        method: options.method ?? 'GET',
        headers: {
          Accept: 'application/json',
          // Saved copies are the only cache: native HTTP caching can reuse future-dated answers.
          'Cache-Control': 'no-store',
          ...(options.installationKey ? { 'X-Installation-Key': options.installationKey } : {}),
          Origin: authOrigin,
          ...(options.body === undefined && options.serializedBody === undefined
            ? {}
            : { 'Content-Type': 'application/json' }),
          ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
          // Not If-Match: a host may evaluate that as an HTTP precondition and answer 412
          // after the route has saved.
          ...(options.revision === undefined
            ? {}
            : { 'X-Splitbook-Revision': String(options.revision) }),
          ...(outgoingCookie ? { Cookie: outgoingCookie } : {}),
        },
        credentials: 'omit',
        redirect: 'error',
        signal: abort.signal,
        ...(options.serializedBody === undefined
          ? options.body === undefined
            ? {}
            : { body: JSON.stringify(options.body) }
          : { body: options.serializedBody }),
      });
      received = true;
      ledgerRead();
      if (options.onAbandoned && !live()) await abandon(response, options.onAbandoned);
      assertLive();
      // Logout responses must never reinstall a cookie, even a surprising one.
      if (!options.logout && options.adoptSession !== false) await adoptCookie(response, owner);
      assertLive();
      if (
        response.status === 401 &&
        !options.logout &&
        options.adoptSession !== false &&
        path !== '/api/auth/sign-in/social'
      ) {
        await onExpired(owner, expiredMessage);
        throw new Superseded();
      }
      if (!response.ok) {
        // The path decides the denial purge, never the failure's kind: a 404 under a Group's
        // Expenses is access-denied too, but purges nothing.
        const deniedGroup = /^\/api\/groups\/([a-f\d]{24})(?:\/|\?|$)/i.exec(path)?.[1];
        const tagAction = /^\/api\/groups\/[a-f\d]{24}\/tag-actions(?:\/|$)/i.test(path);
        // A member route refuses an admin who lost only the admin role with the same 403 it
        // gives someone outside the Group, so the Group's own read decides (#1252).
        // So do the Group settings write (#1305) and Archive Group (#1311), which only an admin
        // may make, and removing an Extra currency (#1309), likewise an admin's.
        const memberAction =
          /^\/api\/groups\/[a-f\d]{24}\/members\//i.test(path) ||
          ((options.method === 'PATCH' || options.method === 'DELETE') &&
            /^\/api\/groups\/[a-f\d]{24}$/i.test(path)) ||
          (options.method === 'DELETE' &&
            /^\/api\/groups\/[a-f\d]{24}\/currencies\/[^/?]+$/i.test(path));
        const denied =
          (response.status === 403 ||
            (response.status === 404 && path === `/api/groups/${deniedGroup}`)) &&
          deniedGroup;
        const reading = response.json().catch(() => null);
        let endWait = () => {};
        // Read before losing the Group, which aborts its reads: a reply can't be read after that.
        // A denial waits for it only briefly, then goes on without its code and message.
        const details: unknown = denied
          ? await Promise.race([
              reading,
              new Promise<null>((resolve) => {
                endWait = timer(() => resolve(null), DENIAL_BODY_MS);
              }),
            ]).finally(() => endWait())
          : await reading;
        if (ownsGroup && !ownsGroup()) throw new Superseded();

        const message =
          response.status === 403 || response.status === 404
            ? groupRefused(response.status)
            : response.status === 429
              ? 'Too many attempts. Wait a moment and try again.'
              : 'The server could not complete this request. Please try again.';
        const code =
          details &&
          typeof details === 'object' &&
          'code' in details &&
          typeof details.code === 'string'
            ? details.code
            : null;
        // Tag management can reject only the admin role while membership remains valid.
        // An unreadable denial body cannot distinguish that from membership loss; keep the
        // Group until its own read confirms access. Other endpoints retain prompt eviction.
        const membershipDenied =
          denied &&
          !memberAction &&
          (!tagAction || (code !== null && code !== 'TAG_ADMIN_REQUIRED'));
        if (membershipDenied && denied) await onGroupDenied(denied, response.status, owner, path);
        if (response.status === 409 && code === 'GROUP_ARCHIVED' && deniedGroup) {
          await onGroupDenied(deniedGroup, 403, owner, path, code);
          throw archivedRefusal(details);
        }
        const serverMessage =
          details &&
          typeof details === 'object' &&
          'error' in details &&
          typeof details.error === 'string'
            ? details.error
            : null;
        // The caller cancelled while the body was read: the error it gets is its own. A denial is
        // the exception. Its headers already said denied and the Group is purged above, and that
        // purge cancels the Group's reads, this one included. The denial is still this read's
        // answer, so it never ends as cancelled, or a caller that still shows the read would
        // read the Group again, and be refused again, for ever.
        if (aborted === 'caller' && !denied) throw cancelled();
        // Splitbook's own errors carry a code, so a gateway answered: Splitbook wasn't reached.
        if (gatewayStatuses.includes(response.status) && code === null)
          throw unreachable(aborted === 'timeout' ? 'timeout' : 'network');
        throw new RequestError(
          code === 'TAG_ADMIN_REQUIRED'
            ? 'Only Group admins can manage Tags. Your Group is still available.'
            : code === DATABASE_UNAVAILABLE
              ? DATABASE_UNAVAILABLE_MESSAGE
              : message,
          response.status,
          code,
          false,
          serverMessage,
          undefined,
          details,
        );
      }
      reading = true;
      const body = await response.json();
      assertLive();
      // The Group's own read says it was archived: the app treats it as lost (#578).
      const read =
        (options.method ?? 'GET') === 'GET' && /^\/api\/groups\/([a-f\d]{24})(?:\?|$)/i.exec(path);
      if (read && (body as { data?: { isArchived?: unknown } } | null)?.data?.isArchived === true) {
        await onGroupDenied(read[1], 403, owner, path, 'GROUP_ARCHIVED');
        throw archivedRefusal();
      }
      if (ownsGroup && !ownsGroup()) throw new Superseded();
      return body;
    } catch (error) {
      if (!live() || aborted === 'session') throw new Superseded();
      if (error instanceof RequestError || error instanceof Superseded) throw error;
      if (aborted === 'caller') throw cancelled();
      // Only a body that arrived whole, but isn't JSON, is malformed; so is a failure after the
      // headers that isn't the body's. A body that stopped arriving, or timed out, never arrived.
      if (received && aborted !== 'timeout' && (!reading || error instanceof SyntaxError))
        throw new RequestError(
          `Could not reach ${PRODUCT_NAME}. Check your connection and try again.`,
          0,
          null,
          false,
          null,
          'malformed',
        );
      throw unreachable(aborted === 'timeout' ? 'timeout' : 'network');
    } finally {
      endTimeout();
      requests.delete(stop);
      options.signal?.removeEventListener('abort', cancel);
      ledgerRead();
    }
  };

  /** `detached`: checked for a detached request, every time, and kept for no session. */
  const verifyGoogleBackend = async (owner: number, detached = false) => {
    if (!googleEnabled || (!detached && verifiedGoogleBackend === owner)) return;
    let value: unknown;
    try {
      value = await request('/.well-known/splitbook-mobile.json', owner, {
        sessionCookie: null,
        adoptSession: false,
        detached,
      });
    } catch (error) {
      if (error instanceof RequestError && error.status) {
        throw new RequestError(
          'This server is not configured for the Android beta. Please contact the beta organizer.',
        );
      }
      throw error;
    }
    if (
      !value ||
      typeof value !== 'object' ||
      !('environment' in value) ||
      value.environment !== googleEnvironment ||
      !('googleWebClientId' in value) ||
      value.googleWebClientId !== googleWebClientId
    ) {
      throw new RequestError(
        'This build does not match the server login configuration. Please contact the beta organizer.',
      );
    }
    if (detached) return;
    assertCurrent(owner);
    verifiedGoogleBackend = owner;
  };

  /**
   * Revokes a session nothing here holds any more, such as one a replaced sign-in's reply set.
   * It is sent once, with its own cookie and only to `/api/auth/sign-out`, after the backend
   * passes the Google check. It belongs to no session, so no session change ends it, and it
   * changes nothing here. Resolves whether the server confirmed it.
   */
  const revokeDetached = async (cookie: string) => {
    try {
      // No session sends it, so no generation is current or stale for it.
      await request('/api/auth/sign-out', Number.NaN, {
        method: 'POST',
        body: {},
        sessionCookie: cookie,
        logout: true,
        detached: true,
      });
      return true;
    } catch {
      return false;
    }
  };

  /**
   * A session change: every request in flight but a sign-in or a detached one ends, and its
   * caller gets `Superseded`. A sign-in's caller gets it once the reply lands (see
   * `onAbandoned`); a detached request belongs to no session.
   */
  const abortAll = () => {
    requests.forEach((stop) => stop('session'));
    requests.clear();
  };

  return { request, verifyGoogleBackend, revokeDetached, abortAll };
}
