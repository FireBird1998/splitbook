# Splitbook native client

Expo + React Native, TypeScript, Android first. The foundation implements [ticket #50](https://github.com/FireBird1998/splitbook/issues/50): guarded local persona sign-in, API-backed Group browsing, Theme-specific headers, member lists, session restoration, foreground revalidation, and sign-out. [Ticket #52](https://github.com/FireBird1998/splitbook/issues/52) adds Group creation, Android sharing, invitation preview, and explicit joining. [The approved spec](https://github.com/FireBird1998/splitbook/issues/49) tracks the remaining native app.

Local development uses Metro and fictional personas. The staging configuration supports native Google identity and the existing Better Auth session boundary. A verified staging deployment, registered Android signing identity, signed distributable APK, and real-device Google checks are still required before beta distribution; the implementation alone does not establish those release gates.

## Run locally

The app uses Expo SDK 58, React Native 0.88 and React 19.3. After upgrading from SDK 57,
regenerate the ignored native projects and rebuild the development client; a JavaScript
reload cannot upgrade its native modules. In a clean worktree, `pnpm mobile android` does
both. For an existing generated project, run `pnpm mobile exec expo prebuild --clean --platform android`
before rebuilding. Keep custom native configuration in `app.config.ts` and its plugins.

React Native's strict TypeScript API is enabled. Refs use native instance types such as
`ViewInstance`, `TextInputInstance` and `ScrollViewInstance`, rather than component types.

Use Node 22.13+ and the root-pinned pnpm version. Install Android Studio with an SDK/emulator and a compatible JDK. The first Gradle build downloads its required SDK components using your installed SDK license records.

From a clean checkout/worktree (do not copy a real web `.env.local`):

```sh
pnpm install --frozen-lockfile
cp apps/mobile/.env.example apps/mobile/.env.local
pnpm mobile backend:seed
pnpm mobile backend:start
```

The [backend helper](scripts/dev-backend/README.md) requires a local Mongo server (default port 27018). Set `SPLITBOOK_NATIVE_MONGO_PORT=27017` on both seed/start commands if your server uses 27017. By default it claims only an empty or already-owned `splitbook_mobile_50` database, seeds fictional personas/Groups, and listens on `127.0.0.1:4138`. It refuses root/web environment files; leave existing application environments untouched and use a clean worktree.

Each worktree can run its own backend: set `SPLITBOOK_NATIVE_ORIGIN_PORT` and `SPLITBOOK_NATIVE_DATABASE` (a name starting with `splitbook_mobile_`) for seed and start, then point the verifiers at it with `MOBILE_VERIFY_URL`. The recipe is in [one backend per worktree](scripts/dev-backend/README.md#one-backend-per-worktree). The steps below use the default port 4138.

Start an Android emulator from Android Studio's Device Manager, then in another terminal:

```sh
adb reverse tcp:4138 tcp:4138
adb reverse tcp:8081 tcp:8081
pnpm mobile android
```

The development build uses `com.splitbook.app.dev`. Subsequent sessions can use `NODE_OPTIONS=--dns-result-order=ipv4first pnpm mobile start --localhost --port 8081`; open Splitbook Dev and connect to `http://127.0.0.1:8081`. A debug APK is generated at `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`. Generated `android/` and `ios/` projects are ignored and regenerated from `app.config.ts`.

Reapply both `adb reverse` commands after restarting the emulator. The IPv4 option above keeps Metro on the same loopback address as the forwarded connection on macOS.

Choose Sam or Priya for the Trip and Household fixtures; Alex additionally has a private authorization-test Group. Only identity is fictional: the sign-in and Group data travel through the actual backend and database.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm mobile verify:api
pnpm mobile verify:groups
pnpm mobile verify:settings
TZ=Asia/Kolkata pnpm mobile verify:financial
TZ=Asia/Kolkata pnpm mobile verify:all
```

Every `verify:*` script takes its backend from `MOBILE_VERIFY_URL` (default `http://127.0.0.1:4138`) and refuses anything but a plain loopback HTTP origin. `verify:all` runs each of them against that one backend, continues past a failure, and lists the result of each.

Before every push, run `pnpm swarm gate` from the worktree's root. It is the local CI: lint, typecheck, the format check, every package's unit tests, and every verifier on a backend of its own ([tools/swarm](../../tools/swarm/README.md#pnpm-swarm-gate)).

CI checks each pull request, and each push to `main`, with one fast job, **PR checks** (`pr-checks` in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)), the one check branch protection requires. It runs the format check, lint, typecheck, the unit tests in UTC and every verifier; a pull request that changes only Markdown, `docs/` or `.claude/` files runs the format check alone. The full suite (the integration tests, the Playwright suites, the build, and the unit tests in three more time zones) runs nightly, on a manual run, and on a pull request labelled `full-ci`, never on a push to `main`. For a risky change, add that label, or run `gh workflow run ci.yml --ref <branch>`. [tools/swarm](../../tools/swarm/README.md#in-ci) lists what runs where and who hears about a failure.

For the verifiers, PR checks starts a backend of its own with `pnpm swarm up --server production` on the job's Mongo service, runs `TZ=Asia/Kolkata pnpm mobile verify:all` against it, and stops it with `pnpm swarm down`. A failed verifier fails the job and is named in an annotation, and the backend's log is uploaded as the `mobile-verifier-backend-log` artifact. The verifiers run one after another because several assume they are the only ones using Sam on their backend; their order doesn't matter. To repeat the job locally, run `pnpm swarm up --server production`, then `TZ=Asia/Kolkata pnpm mobile verify:all` with the `MOBILE_VERIFY_URL` it prints, then `pnpm swarm down` (see [tools/swarm](../../tools/swarm/README.md#the-verifiers-in-pr-checks)).

`verify:api` uses the actual mobile controller and HTTP server. It checks session creation/restoration, normalized Group/member dates, authorization denial, server logout, local purge, and disabled development authentication. The fictional database may also hold test Groups from earlier runs, so it checks that Sam's list includes the seed Trip and Household and contains only Groups Sam belongs to, not an exact count. It never accepts a remote server or prints session values.

For a native smoke, verify persona → Group list → Trip and Household details → Android Back → app restart → refreshed session/Groups → sign-out → restart. With Sam signed in, the fixture helper can revoke Household membership or expire Sam's sessions before returning to the app:

```sh
node apps/mobile/scripts/dev-backend/control.mjs revoke-member sam household
node apps/mobile/scripts/dev-backend/control.mjs restore-member sam household
node apps/mobile/scripts/dev-backend/control.mjs expire-sessions sam
```

These act on the default backend's `splitbook_mobile_50`. For a per-worktree backend, give them its `SPLITBOOK_NATIVE_DATABASE`, as in the [backend helper](scripts/dev-backend/README.md#fixtures-and-controls). Always restore fictional membership after testing. Confirm denied/expired access removes protected content, errors can be retried, and light/dark headers preserve the Trip-only ornament. These device checks are distinct from Node HTTP tests and do not verify Google OAuth.

### Shared React Native mock

The rendered tests (`src/**/*.test.tsx`) never load React Native itself. `src/test-utils/setup.ts`, registered as `setupFiles` in `vitest.config.ts`, mocks `react-native`, `react-native-safe-area-context` and `@expo/vector-icons/Ionicons` for every test file from `src/test-utils/native.ts`. Components render as host names (`View`, `Pressable`, `Ionicons`, …), so a test reads the props Android receives. Don't mock these three modules in a test file; add a missing stand-in to `native.ts` instead.

Tests change the stand-ins only through the helpers in `native.ts`:

- `setFileWindow(size)`, called at the top of a file, sets the window every test there starts from. The default is 412×915 at 1× text. `setWindow(size)` changes the width or font scale for one test.
- `emitAppState(state)`, `pressBack()` and `backListenerCount()` drive the AppState and BackHandler listeners the App registers.
- `spring` is the `Animated.spring` spy, and `Animated.Value` records its value.

After every test the stand-ins return to the file's defaults and their recorded calls are cleared, so tests pass in any order. This state is per file because Vitest's default `isolate: true` gives each test file its own modules. With isolation turned off, one file's window and listeners would carry into the next.

### Layout at large text

`src/test-utils/layout.ts` estimates how a rendered tree lays out from its styles: `layoutHeight` and `layoutWidth`, and `unreadText`, which lists each text that doesn't read in full (one that needs more lines than it may take, a word wider than its line, a row its children run past, a one-line field whose value runs past it). In a wrapping row a view that grows starts a line by its `minWidth`, as Yoga does on the device (#867). A large-text check renders a screen at each of `largeTextWindows` (360×640 and 412×915 dp, at 130% and 200%) and expects `unreadText` to be empty; at 130% it passes `cutOnce`, as a long name in a row may still end at its line there (#332, #639). The widths come from character counts, so a device check follows for anything close to a line's end.

## Android invitation links

Shared invitations remain canonical web URLs so they can open in a browser when the app is absent. Set `EXPO_PUBLIC_INVITE_ORIGIN` to the backend's `NEXT_PUBLIC_APP_URL` origin; it defaults to `EXPO_PUBLIC_AUTH_ORIGIN`. The app accepts only that origin's `/join/<eight-hex-character-code>` links. Changing a native intent filter requires rebuilding the binary. Local HTTP links are development-only; they do not establish verified Android App Links.

The future staging build uses `EXPO_PUBLIC_APP_ENV=staging`, an explicit HTTPS invitation origin, and the distinct `Splitbook Staging` / `com.splitbook.app.staging` / `splitbook-staging` identity. On that web host, set `ANDROID_APP_LINKS_ENV=staging` and `ANDROID_APP_LINKS_SHA256_CERT_FINGERPRINTS` to the actual APK signing certificate's SHA-256 fingerprint, or a comma-separated list during certificate rotation. Each fingerprint must contain 32 colon-separated hexadecimal bytes. The public `/.well-known/assetlinks.json` route publishes only the fixed staging package and validated fingerprints; missing or malformed settings return empty 404 JSON.

No real staging domain or certificate is configured here. Ticket [#60](https://github.com/FireBird1998/splitbook/issues/60) must verify that the actual host serves the JSON over HTTPS without redirects, the installed APK uses the matching signing certificate, and Android reports the domain verified. Recheck warm and cold invitation opening plus absent-app browser fallback on that deployment. The manifest and local HTTP smoke alone do not establish domain ownership. See [Expo Android App Links](https://docs.expo.dev/linking/android-app-links/) and [Android domain verification](https://developer.android.com/training/app-links/verify-applinks).

## App icon and splash (#188)

Every environment uses the brand kit's launcher icon, adaptive foreground, themed (monochrome) icon and splash from `assets/brand/`. Regenerate them with the exporter in `tools/brand`, never by hand; see [the brand README](../../docs/design/brand/README.md#mobile-integration). The splash follows the system light/dark setting, not the in-app appearance choice, because it shows before the app starts. Icon and splash changes take effect only after rebuilding the binary. Expo warns that development builds don't show the splash faithfully, so confirm it on a release build too (`pnpm mobile android --variant release`, or `build:staging`).

## Boundaries

- `src/data` owns authentication, JSON validation, dates, transport, and session-local Group state. Saved copies are the app's only cache; the transport asks for no HTTP caching. UI never calls fetch directly. It reuses the shared Group Theme/currency modules; it does not calculate balances from Group-list data.
- The controller lives as long as the JavaScript runtime, and the snapshot holds where the member is: the screen, Group, destination, Month, an open form and a Group's Tags. When Android recreates the activity (a font size change, and on some phones dark mode), React Native mounts the App again in the same runtime. `App.tsx` restores each controller's session once, so a new mount stays on that screen and only reads it again, as on a return to the foreground (#634). Each mount reads the activity's launch link and opens it only when it isn't the last link handled: a recreated activity keeps its old one, and an activity Android destroyed while the process lived can be started again by a new one.
- `src/runtime.ts` injects native `expo/fetch` and SecureStore. Only the signed session-token cookie is stored, keyed by backend, with the account `get-session` confirmed it for (#200); a cookie from a sign-in reply, or one saved by an earlier version, is unverified until then. Better Auth's raw token and cookie-cache payload are not used. Requests disable the native cookie jar and carry the explicit cookie and configured trusted origin.
- Android keeps no HTTP response store: it empties only `cache/http-cache` before the first request at every start and with every account-data purge, while requests continue to ask for `no-store` (#1060).
- Logout invalidates request generations, purges memory and SQLite drafts, serializes account storage cleanup, and revokes the session on the server alongside the purge (#202). In-flight responses cannot refill state. Future caches must join this purge boundary.
- Native demo entry requires both `__DEV__` and explicit `EXPO_PUBLIC_APP_ENV=development`; the server independently enforces its existing demo guard. A production bundle cannot use this adapter. Cleartext Android traffic is configured only for the development variant.
- Display tokens live in `@splitbook/shared/design-tokens`; the old web import re-exports that source. Both clients share the semantic light/dark colors and Group Theme registry. Only the required Outfit/IBM Plex Mono weights are bundled.
- Native Google identity uses Android Credential Manager through `react-native-nitro-google-signin`. The controller exchanges the identity token plus nonce through Better Auth and retains only its signed session cookie. Google SDK identity is cleared after each attempt and participates in account cleanup. Staging release and production configuration retain their separate verification gates.

## Home and Group financial views

[Ticket #51](https://github.com/FireBird1998/splitbook/issues/51) adds server-provided Home obligations with **You owe** and **You are owed** shown separately for each currency. It does not combine currencies or replace obligations with a net number. Loading and failed reads remain distinct from a confirmed empty ledger.

Opening a Group loads its expenses and all-time running balances. Expenses show their recorded date, payers, amount, currency, and Tag, with refresh and explicit pagination. Trip keeps its itinerary strip; Household uses the neutral header and a Month selector. A Trip in more than one currency lists them on its strip, and also reads its Trip summary (`GET /api/groups/[id]/trip-summary?tz=`) after its Expenses, in the phone's time zone: its All time card switches between currencies, opening on the one with the most Expenses, and reads each one chosen on its own, never converted (#730). Balances in more than one currency switch the same way (#725). Household defaults to the viewer's current Month and supports previous Months and All time.

A Month is only an expense window. The client sends full ISO bounds for local calendar-month start and end, asks for the backend's summary and member contributions, and keeps running balances separate. Monthly contributions are scoped to the Group's default currency; expense totals and running balances preserve every currency returned by the backend. Changing Month neither resets the ledger nor records a Settlement.

The expense read can materialize due recurring entries on the backend, so the controller reads expenses before refreshing Group balances. The native app validates the returned money with shared exact-money helpers but does not compute its own balances. These reads now support the account-scoped offline cache described below and join the existing session/navigation invalidation and sign-out cleanup boundaries.

`verify:financial` exercises the public mobile controller against the real local HTTP backend with uniquely named fictional Groups, known obligations in INR/EUR, local Month boundaries, an empty Month, and more than one expense page. Run it with `TZ=Asia/Kolkata` for a reproducible non-UTC fixture; the app itself follows the device timezone. The verifier archives its own Groups afterward. Native checks separately cover rendering, controls, refresh, light/dark appearance, and enlarged text.

## Create and join a Group

Choose **Create Group**, select a Theme and currency, and enter a name. Optional dates appear only for Trip. Form input survives navigation, recoverable failures, and same-account reauthentication while the process is running; unsent form input does not survive a restart. A submitted Group does: before **Create** sends anything, SQLite stores its key, body and details for the signed-in account, and nothing is sent if that write fails. After a restart the submission reopens as uncertain with its details and is never sent automatically; resubmitting the same details reuses its key, and changed details replace it with a new one. A confirmed create, **Discard** (after a confirmation), sign-out and an account change remove it; if removing it after a confirmed create fails, the Group still opens, and the stale copy reopens as uncertain after a restart, where resubmitting it returns the same Group. A stored submission this version can't read sends nothing until the form is discarded. A confirmed create opens the new Group the way Home opens one: it reads the Group, then its Expenses, then its Balances, and a new Household opens on the current Month. If you moved on before the confirmation, for example to an invitation, the app stays where you are. After an uncertain create, the app refreshes Groups and asks you to check them before explicitly returning to the form. It never automatically repeats the create.

**Invite**, on a Group's top bar and on Members, opens the **Invite sheet** (#1307). Its first choice, **Share invite link**, does what Invite did before: it gets the Group's invite link and opens Android sharing. Its line says when the current link expires, from the server's answer to a read when the sheet opens (`GET /api/groups/[id]/invite-link`); before that read lands, offline, or with no live link, it shows no date. **Invite by email** takes one address, checked with the server's own email rule, and says no email is sent: the person sees the invitation on their Home when they sign in with that address. **Send invitation** sends it once (`POST /api/groups/[id]/invite`); a Snackbar names the address, and "This person has already been invited" or an address the server refuses shows at the field. **Make a new link** asks first, since the old link stops working at once, then sends `POST /api/groups/[id]/invite-link` once; a Snackbar "New invite link ready" offers **Share**. Any member may do all three, as on the web. Each is online only and sent only on the member's tap: a dropped invitation is reported on the sheet as one that may have been sent, and the app never sends it again on its own. Each address is sent with an `Idempotency-Key` kept while the sheet is open, so a resend by Android's HTTP layer after a lost reply, or **Send again** for the same address, is answered with the invitation that was made and shows as sent (#1323), and a new link whose reply was lost is settled by reading the link again, never by posting again. Back and Cancel close the top-most sheet first. Invite stays off offline with "Inviting needs a connection.", and the sheet's choices turn off with that note if the connection drops while it is open.

**Invitations** to your account's email show on Home in a card above the Groups, only while there is one (#1308): the Group, "Sam Chen invited you · Trip", and **Decline** and **Join**. They are read from the server (`GET /api/invitations`) once Home's Groups have been listed, on a pull, and on returning to the foreground or reconnecting once 30 seconds old; they are never kept on the phone, so a cold start offline shows none, and offline the rows read earlier show with their buttons off and "Joining or declining needs a connection." A failed read leaves Home and the rows as they were. **Join** and **Decline** send one answer (`POST /api/invitations/[id]`), one invitation at a time: the row shows "Joining Goa trip…" with a progress line until the server answers. After a join the Groups list is read again, so the Group appears from the server, and a Snackbar "You joined Goa trip" offers **Open**; a decline leaves "Invitation declined", with no Undo. An invitation that expired, was already answered or is gone is removed, with the server's sentence ("Invitation has expired") said once where it was. A Join refused as no longer pending is first settled by reading the Groups again: if they now hold the Group, its reply was lost and Android's HTTP layer resent it, so it shows as joined; if the Groups can't be read, it says the member may have joined (#1323). A failure stays on the row, which can be answered again by tapping; a lost reply is settled by reading the invitations, and for a join the Groups, again, and is never sent again. No Notification is added.

From the Invite sheet, **Share invite link** opens Android sharing. The app reuses a valid link; if generation loses its response, it reads the current link before considering another user-requested generation. Only exact configured-environment web invitations are accepted. A pending invitation is stored separately from the session, survives cold restart and sign-in, and always requires explicit joining. A malformed or wrong-environment link shows its own invalid screen without replacing the saved invitation. Back returns to the saved invitation, and foregrounding or restarting keeps it. Success, cancellation of the valid invitation itself, and explicit sign-out clear the pending destination. After Continue, while the server still hasn't confirmed a sign-out, an invitation opened waits on the sign-in screen, which says it's saved. It opens after sign-in, or once the server confirms the revoke that the next return to the app or a restart retries (#286). One opened on "Couldn't sign out of the server", before Continue, is still read, with no session cookie; that screen stays, and Continue shows the saved notice. Opening the canonical link without the app retains the existing web join flow.

On **Members and Group details** an admin taps another member for **Member options**: **Make admin** or **Make member** is sent at once, with no confirm (`PATCH /api/groups/[id]/members/[userId]`). The row says "Making admin…" or "Making member…" while it is made; the Group is then read again, so the roles shown are always the server's, and a Snackbar names the person ("Priya Shah is now an admin"). A refusal or failure is explained above the Group's details, in the server's words where it has them, such as the last admin's; a change whose reply was lost counts as made once that read shows it. It is online only: offline the options show but can't be chosen, and nothing is queued or sent again. A 403 from a member route can mean only the admin role was lost, so the Group stays until its own read says whether the member still belongs to it (#1252). **Remove from Group**, also in Member options and never on your own row, asks first in a sheet naming the member and the Group (`DELETE /api/groups/[id]/members/[userId]`); the sheet can't be dismissed while it is sent. Once removed, the Group is read again and a Snackbar says "Priya Shah was removed from Maple House"; a reply lost after the removal counts once that read no longer lists them. The server's refusals stay on the sheet: not settled up in its words with **Go to Balances**, the Group changing meanwhile with Remove kept to try again, and the last admin as sent. A recurring Expense in its problem state that still includes the member can't be repaired on Android, so that refusal says it is done on the web, with **Open on the web** (the Group's settings there) (#1253). On your own row, while another admin exists, Member options offers only **Step down to member**: it asks first, naming who stays an admin, then sends your own role change; the page becomes the member's view from the Group read after it, with "You're now a member of Maple House". The only admin's own row offers nothing, and their **Leave Group** says "Make someone else an admin before you leave." with **Choose an admin**, which closes the sheet onto the list; the last-admin refusal after a race shows as the server sends it (#1254). Other members see who the admins are and "Only admins can change roles or remove members."

On the same page an admin gets **Edit** on the **Details** header, which opens **Edit Group**: Name, Description, Theme (a sheet of the five Themes) and, for a Trip, its start and end dates, which a Trip's Details also show. **Save changes** sits in a bottom bar, off until something changed and while it is sent; it sends only the changed fields (`PATCH /api/groups/[id]`, the Group settings write the Main currency change reuses), then the Group is read again, so Details, the top bar and the Groups list show the server's values, and a Snackbar says "Group details saved". The server's limits are said at their field: a name of 1 to 100 characters, a description up to 500, and an end date not before the start date. Back, the arrow or Android Back with unsaved edits asks "Discard your changes?" first. A failure keeps the edits and says so; a dropped request is reported and never sent again on its own; a save whose reply was lost counts once the read after it shows it. Losing the admin role, at a save or in a read meanwhile, says "You're no longer an admin of …" and leaves nothing to save. Offline, Edit is off with "Changing Group details needs a connection." Other members see Details with no Edit (#1305).

A Group's **Currencies** (from its options) give an admin a remove button (×, "Remove Japanese Yen" to TalkBack) on each Extra currency. It asks first in a sheet naming the currency and the Group ("Remove JPY?"), then sends the removal once (`DELETE /api/groups/[id]/currencies/[code]`); the list shown is the server's answer, and a Snackbar says "JPY removed". A currency still in use is refused in the server's sentence ("EUR can't be removed while Lisbon & Tokyo uses it.") with only OK, and stays listed; one the server no longer lists counts as removed already. While nothing is recorded, the Main currency's row says "Can change until the first Expense or payment" with **Change**, which opens the currency sheet: a search of the supported currencies that aren't the Main or an Extra currency, then a confirm naming the old and the new currency, and **Change to USD** sends `defaultCurrency` alone through the Group settings write (#1305). The Group and its currencies are then read again; money recorded meanwhile is refused in the server's words, and the screen then shows the lock. Once money is recorded the Main currency shows locked, as before. Every removal and change is online only and one at a time: offline, Remove and Change are off with "Changing currencies needs a connection."; a dropped request is reported and never sent again; a reply lost on the way back counts once the read shows it. Losing the admin role says "You're no longer an admin of …". Other members see no Remove and no Change, and adding a currency works for everyone as before (#1309).

At the foot of the same page, under **Leave Group**, an admin gets a quiet red **Archive Group**. It asks first in a sheet titled "Archive Maple House?" that says the Group disappears for all its members, its Expenses and payments are kept but nobody can add or change anything, and "It can't be brought back in the app."; the red **Archive Group** sits in the sheet's footer and Cancel at the top. As for Leave Group, this phone is checked first: a save or payment that may already be recorded blocks it with **Go to Expenses** or **Go to Balances**, and a kept draft is said to be discarded. It is sent once (`DELETE /api/groups/[id]`); the sheet can't be dismissed meanwhile. Once archived, Home shows with "Maple House was archived", and the Group goes from this phone by the path every phone takes when a read says a Group was archived (#578): its saved copies, kept draft and Home figures go, and its widgets show it archived. A failure or a dropped request is said on the sheet and never sent again on its own; a lost reply counts as made once the Group reads archived. Losing the admin role says "You're no longer an admin of Maple House. It wasn't archived." and keeps the Group. Offline it is off with "Archiving a Group needs a connection." Other members see no Archive Group; their phones drop the Group at their next read of it (#1311).

`verify:groups` uses the real controller, HTTP routes, and isolated backend for creation, the Invite sheet's email invitation (read back from the invitee's invitations, then refused when sent again) and new link (the old code no longer joins), Home's invitations (the invitee joins one through the controller and is listed and a member, declines another, and an invitation already answered elsewhere is refused with the server's sentence, each sent once, #1308) (a created Household opens with its Expenses and Balances read, without a separate open), sharing, second-persona joining, authentication interruption, committed-response loss, and a restart while a create is uncertain. It archives only its uniquely named test Groups through authorized requests and signs out its sessions. Android verification separately checks the form/keyboard, share sheet, cold/warm link delivery, and appearance. Local HTTP links are unverified on Android: targeting the installed package exercises routing but does not prove staging App Links verification. The staging domain/certificate/device check belongs to #60.

## Settings and account cleanup

[Ticket #58](https://github.com/FireBird1998/splitbook/issues/58) adds Settings from the toolbar. System, Light, and Dark apply through the shared semantic tokens. The appearance preference is saved on this device and survives sign-out; a failed save restores the last confirmed choice and offers recovery. Settings shows the authenticated member and the configured development connection. Web settings open only at the configured public origin (`EXPO_PUBLIC_INVITE_ORIGIN`, falling back to the auth origin), with no native session values in the link. The browser uses its own sign-in session.

Sign-out clears memory and protected session storage, cancels requests, and prevents their late responses from restoring account content. Persistent financial stores added by later tickets must register with the account-local cleanup boundary. Cleanup failures stay visible and are retried before session restoration; the device stores a cleanup marker so restarting cannot bypass an unfinished purge, and records the sign-out a second time outside SecureStore, in its own SQLite database (`splitbook-sign-outs.db`), in case SecureStore fails (#202).

Sign-out also revokes the session on the server, alongside the purge (#202). The saved cookie stays until the server confirms, and is then sent nowhere but `/api/auth/sign-out`. When the server doesn't confirm, the app shows "Couldn’t sign out of the server" with **Try again**, which re-sends the revoke, and **Continue**, which shows sign-in and leaves the revoke to the next start (a return to the app retries it quietly). Signing in sends a pending revoke once first. A session a sign-in has received is revoked before it is given up, too (#284): a sign-in that fails on this device's storage revokes it as a failed session check does, and a sign-in that replaces another revokes that one's saved session once first. A sign-in request is never cancelled by a session change, and a reply that lands after its sign-in was replaced, by another sign-in or by sign-out, is revoked once and never kept. That revoke belongs to no session: a later session change doesn't stop it, a replaced Google sign-in doesn't block the next one while it runs, and it is still sent when the reply lands after the controller is disposed. A failed purge still shows its own error, and both of its buttons retry the purge and the revoke. Unsent Group form input remains memory-only (a submitted Group is stored and registered with this boundary, as described under Create and join a Group), and this ticket does not add financial caches, Expense drafts, or pending financial submissions.

`verify:settings` exercises account details, sign-out, server session revocation, restart/account switching, and delayed response delivery through the real controller and isolated HTTP backend. Native checks separately verify actual SecureStore appearance persistence, system appearance changes, enlarged text, the browser destination, and sign-out/account switching.

Settings › Account's row (your name and email, with a chevron) opens **Your profile** (#1306): **Display name** (1 to 100 characters), your email shown but locked, and **Preferred currency**, picked from the currency sheet; a new Group you create starts in it. **Save** sits in a bottom bar, off until something changed; it sends both fields once (`PATCH /api/user/profile`), then Settings shows the server's answer, a Snackbar says "Profile saved", and each Group's member list shows the new name at its next read. Back with unsaved changes asks "Discard your changes?" first. Offline the row is off with "Changing your profile needs a connection."; a failed save keeps your changes, says so, and is never sent again on its own.

## Connected assistants (#622)

Settings › Account offers **Connected assistants** where the server has assistants switched on: opening Settings reads the web's connection list (`GET /api/auth/mcp/connections`), and a 404 means they're off, so the row stays hidden. The screen lists each assistant by name with its access ("Read only" or "Read only + To review"), how many of the member's Groups it reaches ("1 of 2 Groups", from `GET /api/user/assistant-groups` and the shared `assistantGroupCount`, as the web's Settings counts them) and when it was last used. A banner says that connecting an assistant and changing its Groups happen on the web.

Disconnect asks first in a sheet, then sends the web's revoke (`POST /api/auth/mcp/revoke`), removes the assistant, says "<name> disconnected" in a snackbar, and reads the list again. A failure keeps the assistant and the sheet, saying so. Disconnecting needs a connection.

The list is kept as a Saved copy beside Home's, scoped to the backend and account, written on the saved-copy queue and cleared at sign-out with the account's other saved copies. Offline, the screen shows it read only with when it was saved, or says this phone keeps no copy. Back returns to Settings, closing the sheet first.

## Spending by day (#1271)

Settings › Home has one switch, **Spending by day**, kept on this phone beside Appearance, Motion and Tilt (SecureStore `splitbook.spending-by-day`, outside the account's stores), so it survives sign-out and a change of account. It is off on a fresh install and after an update. While it is off, nothing is read for the feature.

While it is on and Home shows, the app reads this Month (on the phone's clock, in its zone) from `GET /api/user/spending/days?month=YYYY-MM&tz=…` and keeps the reply as a saved copy (ADR 0006): one persister row per Month in the wire JSON, written on the saved-copy queue, counted in the saved-copy budget, and restored with its own time, never as fresh. Offline with no copy, the Month says it isn't on this phone yet. Its key is in Home's scope, so whatever makes Home's figures out of date (an Expense saved, edited or deleted, a To review item saved, a Group joined or left, a Group's Expenses read) makes the Month read again too. Its rows go at sign-out and a change of account with the account's other saved copies, and stay after a 401 as those do. They also go wherever Home's saved figures go after a confirmed change, when a Group is lost (a Groups list leaves it out, or it refuses the member), since a Month may hold its Expenses, and when the switch is turned off. A reply for another Month than the one asked for is refused.

## Expense creation and drafts (#53–54)

Open a Group and choose **Add expense**. Equal splits use shared exact-money allocation; the form collects a payer, participants, date, stable Tag identity, and optional category/notes. A past Household Month starts on that Month’s last day. Currency is the Group currency; an outdated draft requires an explicit currency choice and amount review.

SQLite keeps one draft per backend, account, and Group. Every edit is serialized through the account-storage lease. One atomic row holds the exact serialized request together with its UUID before any POST. An uncertain attempt stays immutable across restart and retries with the same body/key. A rejection of a first send frees the draft for correction; a refused retry does not, because the first send may already be recorded. Any definite 4xx on a retry counts as refused, except 401 (the session), 403 and 404 (lost access), and 408 and 429 (passing). The refusal is stored with the attempt, so the form stays locked, even after reopening or a restart, and asks you to check the Group's Expenses. If the Expense is there, discard the save and don't save the draft again; if it isn't, discard the save, then correct and save the draft. Only **Discard unconfirmed save**, after a confirmation, frees the draft, and a later Save is a new submission. An online Group check precedes Save; editing a draft never queues a write. Confirmation removes the record and reloads Group expenses, balances, and Home. Sign-out removes drafts and recovery keys; the confirmation explains checking saved history before recreating an uncertain expense.

Run `TZ=Asia/Kolkata pnpm mobile verify:expenses` against the isolated local development backend. It verifies literal remainder allocation, corrected validation, offline prevention, real response loss after commit, disk-backed controller restart, identical retry, exactly one Expense and Activity, renamed/archived Tag replay, machine error codes, refreshed balances, and account isolation. It creates and archives only its own fictional Group. Native process-restart/SQLite and keyboard/appearance checks remain separate device checks; this verifier does not claim to run Android.

For native fixtures, use `verify:expenses --seed-fixtures /absolute/path/manifest.json`, then `verify:expenses --cleanup-fixtures /absolute/path/manifest.json`. Never use fixture helpers against real user data. Financial read caching is described below.

### Custom splits and multiple payers

**Edit split** supports Equal, Unequal, Percentage, Shares, and Exact using the shared exact-money calculator. **Edit payers** retains the single-payer default and reveals individual paid amounts for multiple payers. The review shows each person’s paid and owed amounts with both totals conserved in the Group currency. Invalid totals, percentages, shares, precision, and duplicate members use shared correction messages.

Done and Android Back retain sheet edits in the account-scoped draft. Changing split method clears incompatible split values; participant toggles retain their entries within the same method. Existing equal-split drafts remain readable. Every custom submission uses the same persisted immutable body/key and explicit retry rules as equal splits. The HTTP verifier now saves all five methods with multiple payers, reverses participant order to verify stable remainder placement, interrupts each committed response, restarts, retries explicitly, and compares the authorized saved allocations and Activity with the preview.

### An unlisted currency in To review (#733)

A To review item in a currency its Group doesn't list (the server's `CURRENCY_NOT_LISTED`, #732) needs details, and its row says **Currency not listed**. Opening it shows what's wrong and the web's two fixes, in the shared `unlistedCurrencyFix` words: **Add CHF to …** adds the currency to the Group, as the Expense form's Add a currency does (#722), and To review reads the item again; it needs a connection. **Change currency** picks one of the Group's currencies and keeps the amount as entered, unconverted (the draft collection's `changeCurrency`), and the item is reviewed again. A currency that can't keep the amount isn't offered: yen has no smaller unit, so for 86.50 its row reads **Whole amounts only · Can't keep 86.50**. Offline, the sheet says once at the top that both fixes need a connection, and both wait. An item that needs more than a listed currency, such as CHF 86.555 (an amount with at most 2 decimal places too), says so in its Needs line's words and offers **Review it with every detail**, the guided review, where every detail can be fixed; the row's More → **Open** always opens the guided review. When no listed currency can keep the amount, and adding the item's own wouldn't either, the sheet leads with that review as its primary action ("Review it to fix the amount and the currency."), and Change currency waits, saying "No listed currency can keep CHF 86.555."

## Expense detail, editing, and deletion (#55)

Open an Expense from the Group ledger to see its stored currency, payers, allocations, Tag, notes, and available edit history. **Edit expense** retains the record’s original values, including historical rounding and archived Tag association. Metadata-only changes send only changed metadata; they do not recalculate or resend allocations. **Delete expense** shows the saved record and requires explicit confirmation before soft deletion. Successful writes refresh the Group ledger, balances, and Home. The backend records Activity, verified through authorized HTTP reads; the native Activity screen remains a separate ticket.

Every edit/delete carries the displayed revision and requires an online membership check. SQLite persists the draft, original record, revision, and exact pending mutation before sending. If another member changed the record, or a response is lost, **Check current Expense** performs an authorized read only. Compare the current saved record with the retained draft, then explicitly choose **Keep my draft for review** before saving again, or **Keep current saved record** to discard the local draft. Deleted records and revoked access disable saving. Neither restart nor reconnect automatically repeats an edit/delete or adopts a new revision. A Group’s existing draft must be resolved before editing a different Expense.

Run `TZ=Asia/Kolkata pnpm mobile verify:expense-edit` against the isolated local backend. It checks metadata preservation, archived Tags, two editors, stale delete, committed-response loss, disk-backed restart, explicit reconciliation, and single deletion Activity. It archives only its own fictional Group and signs out its test sessions. Native checks separately exercise detail/edit controls, conflict choices, process restart, and deletion confirmation.

## Returning from an Expense (#104)

Opening an Expense from a Group records where it came from: the Group, its Month and the list's scroll position. Android Back and the back arrow keep the draft on this device and return there. Direct entry, with no known origin, returns to the Group at its default Month. A confirmed save or deletion returns the same way with a Snackbar. When the saved Expense belongs to another Month, the Snackbar offers **View in {Month}**; the Month shown changes only when chosen. An edit begun with Edit on an Expense's record returns to that record instead, with the saved values and "Expense updated." (#635). In a Group with Months the note offers **View in {Month}**, the Month the Expense now belongs to as the Expenses tab spells it ("View in August 2026"), which opens the Group's Expenses there with the edited row highlighted. Back from the record returns where it opened from, as from any record (Activity too), and the Group's views are read again. Closing that edit with × or Android Back keeps it and returns to the record too (#664): the record is read again and shows the saved Expense, with the kept edit offered as **Unfinished draft**, to **Resume draft** or **Discard draft**, and Edit and Delete wait for it. When the record can't be read, Try again opens it the same way, and a second tap on × while it opens is ignored. The × names where it goes ("Back to the Expense, keeping your draft"), and the edit, resumed there, still returns to the record. A change that may already be saved closes to the Group, to be checked there. A kept edit resumed later, from Home, the Group or the Expense's row, returns to the Group when saved or closed, as a new Expense does. A save that finishes after you leave never navigates.

Resuming an ordinary draft is marked as never sent. A save that may already be recorded is marked **Save not confirmed** and is only retried when you choose to, with the same submission. Edit history names people ("Former member" when an account is gone) and shows amounts, dates, Tags and splits in words. The Group bottom-navigation destination is restored once #115 adds it. Evidence and unverified device checks: `docs/qa/2026-10-01-android-return-navigation.md`.

## Record actual payments (#56)

Open **Payments** in a Group to view authorized Settlement history and eligible suggested debts involving you. Review the amount actually paid; partial payments are supported. Review refreshes the suggestion while retaining your entry. An amount above the current suggestion requires a separate acknowledgment, which resets if the suggestion changes before submission. This records an existing payment; Splitbook neither transfers funds nor confirms bank/provider status. A Debt is recorded on its own currency's tab of Balances, in that currency, even one the Group no longer lists, which the server allows for a currency the Group has used (#727, #728). In a Group with more than one currency, **Pay in** pays the Debt in its own currency or another of the Group's: the sheet then links the amount cleared, the rate and the amount paid (change any one and the others follow, by the shared `cross-currency-payment` rules), looks up the Group's suggested rate live (`GET /api/groups/[id]/rates`), and shows its source and age, the second source's linked attribution, the member's own rate beside the suggestion with **Use** to put it back, or no suggestion when the rate service has none. The payment sends the amount cleared with the paid side and rate, under the same retry identity, so a lost reply is retried with the same body. Offline the rate and recording wait for a connection; "No rate suggested" is only for the rate service. When the member owes someone, or is owed by them, in two currencies or more, Balances offers **Settle both** (or **Settle all**): one payment, in the Group's main currency (**Pay in** offers it first, then each Debt's own, #872), that records one Settlement for each Debt, each at its own suggested or custom rate (**Change** on its line, **Use** to go back), all in one request to `/api/groups/[id]/settlements/batch` or none, with the amounts from the shared `calculateSettlementBatch`. It is checked against the latest Balances before it is sent, stored first under one retry identity like any payment, and a Debt gone or changed meanwhile stops it (#734). A settle-up's retry that Splitbook refuses because its Debts changed wasn't recorded, since the batch route answers a retry of one that landed with its reply before it checks the Debts: it ends, keeping nothing to retry, and says "These Debts changed, so this payment wasn't recorded." (#802). A single payment's route checks its members first, so its refused retries keep the record, as before. Activity shows such a payment as one row, in the single payment's words and the shared `settlementBatchWords` the web says too ("You paid Sam Chen ₹3,322.00 to clear ₹1,480.00 and €20.00", then each Debt and its rate), grouping its Settlements by their `batchId` with the shared `groupSettlementBatches`; one a page boundary splits says where the rest is and joins once the older page loads. It opens with each Settlement's record. In Activity, such a payment reads "You paid Sam Chen ₹1,850.00 to clear €20.00", then its rate beside the suggestion in the shared formatter's words, and opens its record (the shared `paymentRecord`): both amounts, the rate used and the suggestion with its source and linked attribution, when and by whom, the Debt between the two before and after, and that the paid currency's balances didn't move.

Recording requires an online membership/party check. SQLite stores one unresolved Settlement per Group with the exact payload and submission key before any POST. Restart and foreground refresh do not resend it. **Retry same payment record** explicitly reuses the persisted body/key; a changed balance never rewrites that attempt. Confirmed success reloads Settlement history, suggestions, and Home; opening the Group reloads its ledger. Backend Activity is recorded by the shared service; native Activity remains #57.

Definite validation rejection of a new attempt retains editable input after safe local cleanup. A rejected replay stays locked because its original write may already exist. Access denial disables recording; refreshing can revalidate access. Sign-out purges attempts with the existing account cleanup marker and storage lease, preventing late responses from repopulating a retired account.

Run `MOBILE_VERIFY_URL=http://127.0.0.1:<port> pnpm mobile verify:settlements` against an isolated local backend. It checks partial/full payments, acknowledged overpayments, committed-response loss, disk-backed restart and explicit replay, exactly one Settlement/Activity, current membership and participant authorization, and sign-out cleanup. It archives only its own fictional Group. Native SQLite/process-restart checks are recorded separately in `docs/qa/2026-09-28-android-settlements.md`.

## Group Activity and historical event details (#57)

Open **Activity** from a Group for the authorized backend timeline. Events show their actor, action, timestamp, and recorded amount/currency when available. **Load older Activity** fetches another page and deduplicates by backend event identity; **Refresh Activity** replaces the timeline with the current first page so recovered history can appear without locally inventing financial events.

Event details are explicitly historical snapshots, with recorded changes and Expense/payment references where available. A separate authorized read checks whether a linked Expense currently exists, is deleted, or is unavailable. These details never open an editor or substitute the snapshot for the current Expense. Missing references and unknown current status stay explicit.

Returning to the foreground refreshes Activity authorization. Access denial removes its timeline and detail; session expiry/sign-out clears account state and late responses cannot restore it. A network failure uses the validated account-scoped cache described below; other failed refreshes retain previously loaded events with a stale/error notice and disabled detail actions. A missing event is never evidence that its Expense or payment failed.

Run `MOBILE_VERIFY_URL=http://127.0.0.1:<port> pnpm mobile verify:activity` against an isolated local backend for mixed-event pagination, deleted-target details, stale/error recovery, and foreground membership revocation. The existing `verify:settlements` journey also checks that a payment recovered after committed-response loss appears once in the native Activity controller. Both scripts use only owned fictional fixtures. For device checks, `verify:activity --seed-fixtures /absolute/path/manifest.json` preserves an owned fixture; `--cleanup-fixtures` archives that exact Group after verification.

## Offline financial views (#59)

Previously loaded Home balances, Groups, exact expense Month/page queries, running balances, a Trip's summary in each currency read (#730), Activity pages, Expense details and a Group's Tags persist in SQLite, scoped to the backend and account. A Trip's summaries are in the Group's ledger rows, so a change, a purge and sign-out remove them with its Expenses and Balances. Offline reads show a saved-data notice with the oldest refresh time among the saved views displayed. An unvisited Group, Month, page, or detail remains explicitly unavailable. Server errors and invalid responses are not disguised as successful offline reads. Wi-Fi can connect before it reaches the internet: when the internet returns, Home reads again, and so does a screen that shows a saved copy or a read that failed offline, once: a Group's Expenses, Balances or Activity, an Expense record, Members and Group details, and the Record payment sheet: its check of the payment runs again after it couldn't reach Splitbook, a suggested rate it couldn't look up is looked up again (#728), and its Group is read again after a pull on it fell back to the Group's saved copy. The offline banner and the writes it holds back clear when that read lands. On Activity, a pull, the foreground, a reconnect and the internet's return read the Group again first while it shows a saved copy, and a switch to Expenses reads it beside them, so the banner lifts there too. A full reconnect (Wi-Fi off, then on) reads each of these screens again too: a Group's view, its Activity and an Expense record through their own listeners; Members and Group details, and the Record payment sheet, as when only the internet returns (#690). An Expense that couldn't open offline, because nothing of it is saved on this phone, opens by itself on either, as Try again opens it; a record that shows nothing otherwise, gone, refused or failed, isn't read again until Try again, while a new form whose Group couldn't be checked reads its Group again (#694). A failure the server answered stays until Retry, Try again or a pull (#669, #678, #681, #682, #685).

A cold offline restart requires the existing protected session cookie recorded for the account owner, that owner, and an unexpired last verified identity of the same account in SecureStore. An unverified cookie (a crash during sign-in, or a cookie saved before #200) needs one online session check first; a cookie recorded for another account than the owner or identity purges this device's account data as sign-out does, and sends it only to revoke that session (#202). This permits inspection of previously authorized data; it cannot discover remote revocation while disconnected. Once connected, reads recheck the session and server authorization. A denied Group is purged, including its cached aggregates; an authoritative Group list also removes caches for lost memberships. Sign-out/account switching use the existing serialized cleanup and restart marker.

Every cold start with a cookie recorded for that account, online or not, shows that saved Home at once while the session is checked (#127): the top bar says "Checking…" over the progress bar (#335), and its balances say "Saved hh:mm" until the server answers, never "Updated" (#332). Its actions wait and nothing is sent until the session is confirmed. A failed check (signed out, expired or revoked) replaces it with sign-in or recovery. Without a saved Home, the check says "Checking your session…" under the same bar. A sign-in shows that bar too, from the tap to its session check: the option chosen stays at full strength with a busy mark, says "Signing in as …" with the busy state, and the other options are disabled (#335). A pending sign-out, its purge and its server revoke, finishes first, so that account's Home is never shown and its cookie is never checked or restored offline.

An admin's **Tag options** (Manage Tags, then a Tag) offer Rename, Archive and, in red, **Delete** (#1310). Delete asks first ("Delete Snacks?", "Snacks will be removed from Maple House. This can't be undone.") and sends the `delete` intent once (`POST /api/groups/[id]/tag-actions`); a Snackbar says "Snacks deleted". A Tag an Expense or recurring template uses is refused in the server's words with **Archive it instead**, and the Group's only active Tag can't be deleted or archived ("Keep one active Tag. Create or restore another Tag first."). Members who aren't admins see the Tags read only, as before.

A Group's Tags are kept with its other saved copies and retired with them (#638): offline, the Tags screen lists them read only with "Saved hh:mm", or says they aren't saved on this phone, and changing a Tag needs a connection. A Tag change removes the Group's saved copies before it is sent and again once it is answered, so the saved Tags follow a confirmed change only by being read again; while a change is neither confirmed nor refused, they are shown but not saved. Expense drafts remain editable using saved Group context, and offline a new Expense takes its Tag from the newer of the Group's two saved reads (the Group's and its Tags) while its payer and split wait for the live check; while a Tag change made here is unresolved, the Tag waits for the live check too. Offline, the form's one offline card says so: “Using the saved Group, checked hh:mm.”, adding that Paid by and Split stay as they are until the member is back online when they are held, and its Try again checks the Group again; online, a saved Group keeps its own Saved Group notice with Retry Group check (#966). Financial create/edit/delete, payment submission and Group creation still require live checks; while offline, Save, Delete expense and Create are unavailable and say "Saving needs a connection." (#200). Reconnect preserves the draft and any uncertain attempt, and never retries a mutation automatically. Cached Activity record status is labelled as the last saved check rather than a statement of current existence. Payments history and invitations remain online-only: an invitation is read only after a session the app counts as offline is checked again, and while offline **Join Group** is unavailable and says "Joining needs a connection."; a pull on the invitation checks the session again (#286).

Run `MOBILE_VERIFY_URL=http://127.0.0.1:<port> pnpm mobile verify:offline` against an isolated fictional backend. This public-controller/HTTP journey uses disk persistence to verify cold offline restoration, exact Month availability, a saved Tag on a new Expense offline, retained drafts, reconnect without writes, revocation, sign-out, and saved Tags that follow a confirmed rename. Android SQLite/SecureStore/process-restart and visual checks are recorded separately in the QA report.

## Google sign-in for the staging beta

Set `EXPO_PUBLIC_APP_ENV=staging`, identical HTTPS `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_AUTH_ORIGIN`, and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the staging backend's `AUTH_GOOGLE_ID`. `EXPO_PUBLIC_INVITE_ORIGIN` defaults to the auth origin. Public client IDs are not secrets; never bundle the Google client secret, database URI, or Better Auth secret.

The separate backend must use `AUTH_MODE=google`, `MOBILE_APP_ENV=staging`, its own database/secret and approved email allowlist. The native controller checks `/.well-known/splitbook-mobile.json` without credentials before login, restoration and server logout; a missing or mismatched staging marker/audience stops credential transmission. This guard identifies the configured environment; operators must separately verify that the deployment uses an isolated database. Do not enable the marker on production, or enable test ID-token/demo overrides on staging.

Register `com.splitbook.app.staging` and the actual APK signing SHA-1 in the same Google project as the staging web client. Credential Manager requests tokens for that **web** audience, so the existing Google verifier accepts the same single intended audience. This direct identity-token exchange does not use a browser callback or custom-scheme redirect: it preserves the existing explicit-cookie transport and backend HTTPS Origin. It does not need an additional Better Auth Expo session store, wildcard trusted origins, or an expanded audience list. The older Expo/browser proposal in issues #35/#36 needs reconciliation with this implementation; iOS remains outside this release.

The native library autolinks on Android. Its Expo config plugin only adds Firebase/iOS configuration; this Android-only, explicit-client-ID setup requires neither and intentionally does not supply fabricated iOS settings. Rebuild the development binary after installing the native dependency. Expo Go cannot run it.

Before distribution, verify real approved/denied Google accounts, cancel/retry, restart and expiry, offline recovery, pending invitations, account switching and sign-out purge, Android App Links, light/dark and enlarged text, and a complete Group/Expense/balance/Settlement journey. Mocked controller tests and an assembled debug APK do not replace these checks.

### Build the signed staging APK locally

Run `pnpm mobile build:staging` with the staging public settings above and these explicit signing inputs:

- `SPLITBOOK_ANDROID_KEYSTORE`: absolute path to the private PKCS12/JKS keystore, stored outside Git.
- `SPLITBOOK_ANDROID_PASSWORD_FILE`: absolute path to a private file containing the keystore password. The key uses the same password; restrict both files to their owner.
- `SPLITBOOK_ANDROID_KEY_ALIAS`: alias of the staging signing key.
- `JAVA_HOME` and `ANDROID_HOME`: the installed JDK and Android SDK paths.

The command disables implicit dotenv loading, verifies the deployed staging handshake, regenerates Android from tracked Expo configuration and builds the ARM64 release APK. It explicitly reruns the JavaScript bundle task (including Metro cache reset) on every invocation because Gradle does not track Expo public environment values; native compilation remains incremental. It requires a single HTTPS host for auth, API and invitations. Generated output is `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`; it runs without Metro. Signing values stay outside source and command arguments. Keep a secure backup of the key and password: future upgrades of this installed beta must use the same certificate.

Use Android SDK `apksigner verify --print-certs` on the APK. Register its package `com.splitbook.app.staging` and SHA-1 in Google Cloud, and publish its SHA-256 through the staging server's existing App Links settings. A build succeeding does not establish Google login or verified links; follow the release checks above before inviting testers.

Android recovery: if this phone cannot store the latest Expense entries, an incoming invitation waits on the form. After the entries are stored, Back opens the invitation; confirmed Save or Discard also opens it. A malformed link waits in the same way. Stored drafts and unconfirmed saves still allow opening invitations, and joining always requires an explicit tap.

A Group’s own 403/404, or a response without the signed-in member, removes its saved views. A draft or unconfirmed Expense/payment stays blocked while its form is open. Leaving removes its device records in order after pending draft writes; Discard warns first for a save or payment that may already be recorded. Cleanup intent is recorded separately on refusal; a failed device removal keeps the record and shows an error without signing out. Startup retries deletion before restoring records, and a still-pending cleanup keeps them hidden and locked. A verified Groups list that omits a stored financial record’s Group checks that Group once: an archived Group counts as lost, as its own refusal would (#578), and offline/server/session-check failures delete nothing. A save to an archived Group, refused with 409 `GROUP_ARCHIVED`, says the Group was archived and blocks the form the same way. If access returns after cleanup, check the Group’s Expenses and payments before saving again.

## Per-phone notification controls (#839)

Notifications default off. The Settings controls are included only when
`EXPO_PUBLIC_ANDROID_NOTIFICATIONS_ENABLED=true`; the backend separately requires
`ANDROID_NOTIFICATIONS_ENABLED=true` for opt-in. Both stay unset in production until
owner acceptance. The isolated fictional verification backend enables the server controls.

Only **Enable notifications** requests Android permission. After Android allows it, the
controller obtains a direct FCM token and waits for the authenticated backend to confirm
opt-in. Expense updates and Payments initially start on and can then change independently
on this phone across its Groups. The snapshot keeps the last confirmed values during a
pending or failed update. Retry first reconciles the current backend revision; it never
prompts for permission. Android settings remain available when permission is blocked or
the backend cannot be reached.

An installation identifier and private ownership proof persist in SecureStore per backend.
They are device identity, not consent. Tokens are obtained for a live operation and never
enter snapshots, saved copies or device storage. A new account/session starts off; native
displayed and scheduled alerts are cleared when an account is invalidated. The registration
API bypasses Better Auth's cookie cache and fences updates against persisted session
revocation. Activation generations and per-category server cutoffs prevent later slices
from sending historical changes when alerts are enabled again.

Run `pnpm mobile verify:notifications` against the isolated `MOBILE_VERIFY_URL` for the
two-phone Settings/controller/authenticated-HTTP journey. It substitutes only the native
permission/token boundary and writes no financial records. Controller, rendered Settings
and Expo boundary tests cover denial, OS blocking, offline/backend failures, confirmation,
late results and cleanup. The device-controls verifier does not exercise financial event delivery.
Real Android permission/dialog and FCM configuration checks remain platform acceptance;
Node tests and browser checks cannot establish those native behaviors.

## Expense-added alerts (#840)

Messages are data-only (#968): the server sends the version-2 envelope with no FCM
`notification` block, at high priority, so Android never shows an alert by itself. The app
shows "Splitbook" / "An Expense was added." as a local notification on the `ledger-updates`
channel, one per event, only after its checks pass. Existing public Firebase client
configuration can be supplied to prebuild with `ANDROID_GOOGLE_SERVICES_FILE`; the file stays
outside Git. Server credentials never belong in the app. Permission requests remain limited to
the explicit Settings enable action.

**Why a notification task.** Expo SDK 58 doesn't pass data-only messages to the foreground
handler (`setNotificationHandler`), and in the background shows them only when their data has
a `title` or `message`. Its supported route for them is a background notification task:
`expo-task-manager` (`~58.0.13`, the SDK 58 version) with expo-notifications
`registerTaskAsync`. On Android, its Firebase service hands every received message to that
task, in the foreground, in the background, and with no app running, when a headless JS runtime
loads the bundle and runs it without UI. No native service of our own is needed.

- `index.ts` defines the task (`src/notification-task-native.ts`) at startup, only in a build
  with `EXPO_PUBLIC_ANDROID_NOTIFICATIONS_ENABLED=true`. Other builds never load
  expo-task-manager, and attach no handler, task or listener.
- The mounted app registers the task and lends it the controller
  (`src/notification-callbacks.ts`). The controller checks the envelope with a fresh controls
  read. On screen on the affected Group, it refreshes quietly and shows no alert. Elsewhere, or
  in the background, the alert shows.
- With no app running (the app was swiped away, or Android stopped it), or a mounted app not
  signed in yet (still restoring in the background, for example), the task checks without the
  controller (`src/data/notification-receipt.ts`). Each message takes exactly one of the two
  paths. It needs a saved session confirmed for the envelope's account, no unconfirmed sign-out
  and a saved installation; it only reads the installation, and with none saved it drops the
  message. It then reads `GET /api/notifications/device` once with that session and the
  installation proof, and the answer must be on, with Expense alerts on and the envelope's
  binding and activation. Once the server answers, it reads the sign-out marker and the saved
  session again: a sign-out started meanwhile, or a session now gone or another account's, drops
  the message. It restores no session, revokes, purges or reads a ledger: those wait for the app.
- A check that hasn't answered within 10 seconds shows nothing. While the app is in use, the
  foreground handler shows only the task's own alert, quietly. It never shows a pushed message.

Data-only delivery depends on the device: Doze, the restricted App Standby bucket or a
manufacturer's battery optimisation can delay or drop a message, and a force-stopped app
receives nothing until it is opened again (`docs/api.md`).

The controller validates the version-2 environment/account/binding/activation/expiry envelope
before processing a receipt or tap. Occurrence timestamps allow at most 30 seconds of device
clock skew; expiry stays strict and the envelope lifetime must remain exactly 24 hours. Reading the affected Group refreshes quietly; other allowed
receipts show only Splitbook and the fixed generic Expense text. Receipts retire affected
financial saved copies through the existing controller ownership and never modify money.

Warm and cold taps wait for restoration and read current authorized Group Activity. They do
not look up a missing Expense for editing or record a payment. Forms and unresolved writes keep
their contents; a valid tap is held for explicit later opening. Read failures retain an explicit
retry. Access denial uses the existing unavailable state and removes inaccessible reads.
Signing out clears the held destination and native alerts.

## Expense updated and deleted alerts (#841)

The same data-only path carries `expense_updated` (edits and restoration) and `expense_deleted`
envelopes, and recurring generation's `expense_added`. Every kind goes through the same checks
(account, environment, binding, Expense activation, expiry), the same notification task and the
same per-event deduplication; the Expense updates switch covers all three. The alert text is
fixed per kind: "Splitbook" / "An Expense was added.", "An Expense was updated." or "An Expense
was deleted.", each with its own identifier (`expense-added:`, `expense-updated:`,
`expense-deleted:` and the event id). A visible app on the affected Group refreshes quietly
instead. A tap, warm or cold, opens the current authorized Group Activity after a fresh Group
read; a deleted Expense's alert never reads or opens the missing record, and no tap writes. Open
forms and other protected tasks keep the tap held until the member opens it. The server sends
these kinds only while `ANDROID_NOTIFICATION_EXPENSE_CHANGES_ENABLED=true` (docs/api.md), off by
default; app builds from before #841 drop them unshown.

## Keeping an opted-in phone registered (#844)

FCM can replace a phone's token at any time. The controller keeps the registration current
under the consent the phone already has; it never enables notifications or asks for permission:

- **A new token while the app runs.** The native boundary's `onToken`
  (expo-notifications `addPushTokenListener`) hands it to the controller.
- **The same session restored** (a cold start with the saved session). The controller sends the
  phone's current token, which may have changed while the app wasn't running.

Either way it first reads `GET /api/notifications/device`. Only when that answers on for this
session and Android currently allows notifications does it send `POST /api/notifications/device`
with `maintenance: true` and the token. The server keeps the binding, both activations and both
cutoffs (`docs/api.md`), so nothing older is sent again; the same token again changes no
control, and the server records that this installation maintains itself. Only then does an FCM
`UNREGISTERED` answer keep the controls on and wait for the next token; until this app's first
maintenance (its first cold start after an Enable, or a new token), it switches the registration
off, as for the 2a0b065b app, and Settings shows off.

Expo's token read also announces that token to `addPushTokenListener`, so a token this session
has already read or registered is not treated as a change: a cold start with an unchanged token
is one controls read and at most one `POST`.
A phone that is off, blocked, offline, or signed in with a new session sends nothing: a new
sign-in starts off and needs **Enable notifications**, as before.

A network or server failure is tried again at most twice, after 2 and 8 seconds; a refusal
(409) is not retried, and the controls are read again. Signing out, another account, disposal
or a member's own change in Settings ends a maintenance run, and a token, reply or retry that
arrives afterwards is dropped. A Settings change waits for a maintenance reply already in
flight, so the two never send conflicting revisions; a category change interrupted this way
runs maintenance again afterwards. Tokens stay in memory for the one request: never in a
snapshot, a saved copy, device storage or a log. `pnpm mobile verify:notifications` covers
rotation and same-session restoration against a real backend.

## Payment alerts (#842)

The same data-only path carries `settlement_recorded` envelopes, one per Settlement another
member records with this member as payer or recipient: single, batch (one alert per Settlement,
none for the batch itself) and Cross-currency. They pass the same checks (account, environment,
binding, expiry), but under the **Payments** switch and its own `paymentActivation`, so Payments
and Expense updates turn on and off independently on each phone. The alert text is fixed:
"Splitbook" / "A payment was recorded." (identifier `settlement-recorded:` and the event id), with
no names, amounts, rates or currencies. A visible app on the affected Group refreshes quietly
instead. A tap, warm or cold, opens the current authorized Group Activity after a fresh Group
read; it never opens the Record payment sheet, reads the Settlement or records a payment. An open
form, an unresolved payment and its stored retry key stay exactly as they were, and the tap is
held until the member opens it. The server sends these only while
`ANDROID_NOTIFICATION_PAYMENTS_ENABLED=true` (docs/api.md), off by default; app builds from
before #842 drop them unshown.

### Recovered alerts (#843)

While the server's recovery switch is on (`ANDROID_NOTIFICATION_RECOVERY_ENABLED`, docs/api.md,
off by default), an alert whose first send was interrupted can arrive hours after its change.
The app needs no change for it: the envelope keeps the change's own `occurredAt` and `expiresAt`,
so every kind passes the same checks and shows the same fixed text, a tap opens Group Activity the
same way, and one past its 24 hours, or for an activation since replaced, is dropped. A repeated
delivery of the same event is suppressed by the existing per-event deduplication.

## Android widget member names (#1011)

The Group widget copy keeps each member's first name and two initials, computed on the
phone with the same `initials()` used by app avatars. It never stores full surnames or full
member names. Hide amounts also hides member names and initials, including from TalkBack.
TalkBack adds the second initial only when two visible rows share a first name and their
initials differ ("You pay Priya S"), so speech agrees with the avatars.
Older copies without initials keep rendering the first letter until the next Group and
Balances reads rewrite them. An unreadable copy falls back to the no-copy state without
wiping setup or blocking future reads. An unreadable Widget session row draws signed out; an unreadable setup row draws “Set up this widget again” and opens setup as new, keeping the row until Save replaces it.

## Quick actions widget (#1183)

Quick actions keeps the `.widget.Quick` receiver and existing setups. An absent setup mode means
Add expense; Record payment stores `mode: 'payment'` and requires a Group. Setup reads the Widget
copy only. The pure `quickWidget(copy, setup, dimensions, session, fontScale)` view measures real
launcher dp through the shared widget fitter; its native drawing only paints that projection.
The `record-payment` widget destination opens an unselected Record payment entry. Choosing a
payment then uses the app's existing checked flow; opening a widget never records a payment.

Quick actions Tag shortcuts (#1184) store up to four ordered `tagIds` in Widget setup. The Widget
copy keeps active Tag ids and names for every Group the app reads, independently of balances or
widget placement. Both the existing Groups list and individual Group reads supply Tags, with
verification times so an older read cannot replace newer Tags. Copies survive a restart; sign-out/account change purge them before redraw,
refused Group reads remove that Group, and a 401 hides them without deletion. Existing reads
provide no Tag usage ranking, so new selections prefill the first four active Tags in Group order.
A Tag destination opens a fresh Expense with its Tag; an unfinished draft takes precedence.

## Person widget (#1188)

Person is the fourth home-screen widget type, behind
`EXPO_PUBLIC_ANDROID_WIDGETS_ENABLED` (off by default). It starts at 4×2 and resizes
both ways down to 2×2; the view takes actual launcher dp, not named size buckets.
Its setup reads only the Widget copy. Group-list and Group reads populate
`groupPeople`, keyed by Group, with a verification time and each member’s id,
first name and initials. Membership is independent of the saved Balances part,
so setup can offer anyone in a shared active Group without another request. Old
copies without this optional field need an app read; there is no migration. A trusted Groups-list omission prompts a live Group confirmation in the running app, sequentially and at most once per Group per list read. Until an authoritative refusal, widget parts and catalogue rows stay. An archive refusal keeps the Group's verified final state. Offline, timeout and other failures change nothing and wait for the next trusted list. Optional `peopleRefusedAt` timestamps fence refused parts across restarts; a newer trusted Group read clears the fence. Widgets and setup still never fetch. A separate account-scoped eviction record in the same private widget database protects refusals and archived final parts from a previously admitted copy write that finishes after a process end. Only an admitted live Group read restores membership; a live Home answer releases its pending Home invalidation. Account purge waits for eviction writes and deletes these records with the copy.

A Person setup keeps the chosen id for its account. It may keep the first name and
initials while signed in; sign-out and account change strip those labels before the
signed-out redraw, retaining ids and switches. A 401 hides without stripping them.
A trusted membership write for the same account restores them. Another account must choose again.
Setup stays through sign-out; the Widget copy is purged before signed-out redraw,
removed for a refused Group and hidden without deletion on a 401.

Person filters `widgetPayments`; it neither stores payments a second way nor
adds across Groups or currencies. Payment rows reuse the existing Settle up
target with payer, recipient and currency; the controller checks the live Group
before filling Record payment. A tap never records it and is held through
protected tasks. Tall widgets also show informational all-square Group rows.
Names that collide gain their second initial in setup, the header and TalkBack.

The Person picker preview is generated with
`pnpm web exec tsx ../mobile/scripts/generate-widget-assets.ts --person-only`.

Person states (#1189) distinguish a verified absence of Suggested payments from
a missing Balances read. “All square” requires saved Balances for every shared
active Group. A complete saved Groups index with no shared membership instead
offers “Choose another”, even if an older Balances part still names that person.
The verification age includes the membership and every shared Balances read;
after a day the widget is muted and offers “Open to update”.

Hide amounts is a per-widget setup choice. It replaces the name and initials with
“One person” and shows the number of distinct Groups in each payment direction,
without adding currencies. Neither the visible view nor its TalkBack summary
contains the hidden identity or amounts. Account changes still require setup.
Compact widths and 200% text use plain rows with dividers; optional saved-time
and Group-caption lines disappear before the payment text becomes smaller.
