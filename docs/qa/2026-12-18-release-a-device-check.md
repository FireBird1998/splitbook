# Release A: device check (18 December 2026)

Ticket #1312 of spec #1304. Checked at `e99b82d44`, a branch that held all seven build tickets stacked before the last three merged (main is now `c9bb61882`): Edit Group (#1305), Your profile (#1306), the Invite sheet (#1307), invitations on Home (#1308), Currencies admin actions (#1309), Tag delete (#1310) and Archive Group (#1311).

Result: **every flow works end to end.** Three should-fix defects and four polish items were found; none blocks the release on its own. Defects 2 and 3 come from Android's HTTP client resending a write whose reply was lost, which the app then reads as a refusal.

## How it was run

- **Build:** a release-like build of the dev app (`assembleRelease`, R8 on, arm64), from a private `git archive` of the commit above. The one change in that copy was `mobileConfig(mobileBuildSettings, true)` in `apps/mobile/src/runtime.ts`, so that the release build accepts the demo personas. The app's environment was development, with widgets on and the API at the backend below. No Metro and no dev client were used, so typing and layout reflect a release build.
- **Backend:** `pnpm swarm up --mongo-port 27471` from the worktree, on a MongoDB replica set of its own, seeded with the fictional personas and Groups. Nothing touched staging or production.
- **Device:** a throwaway emulator, `emulator-5556` (Android 16, 1080×2400, 420 dpi, docked Gboard), with Alex Rivera signed in on the phone.
- **The other member:** Priya Shah and Sam Chen, signed in over HTTP with `POST /api/auth/demo-persona/sign-in`, invited, joined, changed roles and checked what the server holds.
- **Reading the screen:** each step was read back from the accessibility tree, which is what TalkBack reads, and captured to `output/1312-android/`. Light at 100% text came first, then dark at 130% (`D*`) and light at 200% (`L*`), then offline and dropped replies (`O*`), with TalkBack switched on once (`T*`).
- **Lost replies:** a small proxy in front of the backend forwarded each write, let the server answer, then cut the phone's connection, either for one request or for every request.

## Flows

| Flow                           | Result                           |
| ------------------------------ | -------------------------------- |
| 1. Edit Group (#1305)          | Pass                             |
| 2. Your profile (#1306)        | Pass (offline note: defect 4)    |
| 3. Invite sheet (#1307)        | Pass (lost reply: defect 2)      |
| 4. Invitations on Home (#1308) | Pass (lost reply: defect 3)      |
| 5. Currencies (#1309)          | Pass (Back: defect 1)            |
| 6. Tag delete (#1310)          | Pass                             |
| 7. Archive Group (#1311)       | Pass. The widget was not checked |

### 1. Edit Group

| Check                                                                                                                                                                                                                            | Result |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| An admin sees Edit on the Details header; a member sees Details with no Edit and no Archive Group (`10-`, `21-`)                                                                                                                 | Pass   |
| The edit screen shows Name 16/100, Description 63/500, Theme and both Trip dates; Save changes is off until something changes (`11-`)                                                                                            | Pass   |
| While typing, Save changes stays in the bottom bar above the docked keyboard, at 100%, 130% and 200% (`12-`, `D5-`, `L16-`)                                                                                                      | Pass   |
| An empty name says "Enter a name." at the field and turns Save off (`15-`)                                                                                                                                                       | Pass   |
| An end date before the start date says "The end date can’t be before the start date." (`17-`)                                                                                                                                    | Pass   |
| The Theme sheet lists five Themes with the current one ticked, and Back closes it (`14-`, `L18-`)                                                                                                                                | Pass   |
| Back with unsaved changes opens "Discard your changes?" with Keep editing and Discard; Back on that sheet closes it (`13-`, `D6-`, `L17-`)                                                                                       | Pass   |
| Save sends only the changed fields (name and end date); the top bar, Details and Home show the server's values; the Snackbar says "Group details saved"; Activity records `group_updated` with those two changes (`18-saving-2`) | Pass   |
| Sam demotes Alex over HTTP while the edit is open; Save says "You’re no longer an admin of Goa Friends Trip 2026. Your changes weren’t saved.", every field turns off, and Members then shows the member's view (`20-`, `21-`)   | Pass   |

### 2. Your profile

| Check                                                                                                                                                                                                                         | Result |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| The Account row reads "Your profile, Alex Rivera, alex.demo@splitbook.local" with a chevron and "Tap your name to change it or your preferred currency."; the old line about changing roles on the web is gone (`30-`, `L4-`) | Pass   |
| Your profile shows Display name 11/100, the email locked, and Preferred currency; Save is off until something changes (`31-`)                                                                                                 | Pass   |
| Save stays above the keyboard at 100%, 130% and 200% (`32-`, `D23-`, `L3-`)                                                                                                                                                   | Pass   |
| The currency row opens the existing currency sheet; EUR chosen; Save says "Profile saved", Settings shows "Alex R.", and the server stores name and EUR (`33-` to `36-`)                                                      | Pass   |
| A new Group's form starts in EUR (`37-`)                                                                                                                                                                                      | Pass   |
| Member lists show "Alex R. · You", on this phone and in Priya's read (`38-`)                                                                                                                                                  | Pass   |
| Back with unsaved changes asks "Discard your changes?" (`L1-`)                                                                                                                                                                | Pass   |

### 3. Invite sheet

| Check                                                                                                                                                                                                                                | Result       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| Invite on Members and on the Group's top bar opens "Invite to <Group>" with the three choices (`40-`, `51-`)                                                                                                                         | Pass         |
| Share invite link opens Android sharing with "Join our Group on Splitbook: http://…/join/e366fd78" (`41-`)                                                                                                                           | Pass         |
| Once a link exists, its line says "Anyone with the link can join · expires 25 Dec" (`42-`)                                                                                                                                           | Pass         |
| Invite by email: "No email is sent…" note; a bad address says "Enter a valid email address." and turns Send off (`43-` to `45-`)                                                                                                     | Pass         |
| Sending to priya.demo@splitbook.local closes the sheet with "Invitation sent to priya.demo@splitbook.local"; sending it again says "This person has already been invited" at the field (`47-`, `48-`)                                | Pass         |
| Make a new link asks "Make a new invite link?"; after confirming, the Snackbar says "New invite link ready" with Share; the old code now answers 404 to `GET /api/join/e366fd78`, and Sam's `POST` with it is refused (`49-`, `50-`) | Pass         |
| Back closes the top-most sheet first: email sheet, then choices, then the page                                                                                                                                                       | Pass         |
| The inviter's own address and an existing member's address were not retried here: the server accepts both, which is already filed as #1318                                                                                           | Not repeated |

### 4. Invitations on Home

| Check                                                                                                                                                                                                             | Result |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Three invitations from Sam and Priya show above Groups as "Invitations · 3", each with the Theme tile, "Sam Chen invited you · Work", Decline and Join (`60-`)                                                    | Pass   |
| Join shows "Joining Goa trip…" with a progress line and no buttons; then the card shrinks, Goa trip is listed, and the Snackbar says "You joined Goa trip" with Open, which opens the Group (`61-`, `62-`, `L7-`) | Pass   |
| Decline removes the row with "Invitation declined" and no Undo (`63-`)                                                                                                                                            | Pass   |
| One declined over HTTP and then joined on the phone shows "Invitation is no longer pending" and leaves the list (`64-`)                                                                                           | Pass   |
| One expired in the database after Home read it shows "Invitation has expired" (`65-`)                                                                                                                             | Pass   |

### 5. Currencies

| Check                                                                                                                                                                                                                            | Result         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| An admin sees × on each Extra currency ("Remove Euro", "Remove Japanese Yen") and the locked Main currency; the "on the web for now" banner is gone (`70-`)                                                                      | Pass           |
| Removing JPY asks "Remove JPY?" naming the Group; after confirming, the count shows "1 of 4" and the Snackbar says "JPY removed" (`71-`, `72-`)                                                                                  | Pass           |
| EUR, used by an Expense, is refused with "EUR can’t be removed while Studio Lunch Club uses it." and OK, and stays listed (`74-`, `D17-`)                                                                                        | Pass           |
| With nothing recorded, the Main currency says "Can change until the first Expense or payment" with Change; Change opens a list, then "Change to USD?" naming old and new, then "The Main currency is now USD" (`75-` to `79-`)   | Pass           |
| Money recorded over HTTP while the confirm is open: Change is refused with "Currency cannot change after this Group has financial records.", and the screen then shows "Locked: money is already recorded in USD" (`80-`, `81-`) | Pass           |
| A member who is not an admin sees no × and no Change, and "An admin can remove one that nothing uses." (`82-`)                                                                                                                   | Pass           |
| Android Back on the confirm after searching the list                                                                                                                                                                             | Fail: defect 1 |

### 6. Tag delete

| Check                                                                                                                                                                                                       | Result |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| An admin's rows read "<Tag>, active. Opens Rename, Archive and Delete"; Tag options list Delete in red, "You’ll be asked to confirm" (`90-`, `91-`)                                                         | Pass   |
| Delete asks "Delete Utilities?" with "Utilities will be removed from Maple House. This can’t be undone."; after confirming, the active count drops and the Snackbar says "Utilities deleted" (`92-`, `93-`) | Pass   |
| A Tag in use is refused with "This Tag is used by Expenses or recurring templates and cannot be deleted." and Archive it instead, which archives it ("Food archived") (`94-`, `95-`)                        | Pass   |
| The only active Tag shows Archive and Delete as unavailable, with "Keep one active Tag. Create or restore another Tag first." (`96-`)                                                                       | Pass   |
| A member who is not an admin sees the Tags read only and no Tag options (as before)                                                                                                                         | Pass   |

### 7. Archive Group

| Check                                                                                                                                                                                                                                                                                            | Result                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Archive Group is a quiet red button under Leave Group, for admins only (`10-`, `21-`)                                                                                                                                                                                                            | Pass                                                      |
| The confirm reads "Archive Tag test?" / "Tag test will disappear for both members. Its Expenses and payments are kept, but nobody can add or change anything." / "It can’t be brought back in the app.", with Cancel at the top and a red Archive Group; Back closes it (`100-`, `D11-`, `L11-`) | Pass                                                      |
| After confirming, the phone lands on Home without the Group and with "Tag test was archived"; Priya's `GET /api/groups` no longer lists it (`102-`)                                                                                                                                              | Pass                                                      |
| A lost reply: the repeated DELETE is answered 200 and the result is the same                                                                                                                                                                                                                     | Pass                                                      |
| The archived Group's home-screen widget                                                                                                                                                                                                                                                          | Not checked: adding a widget needs launcher drag gestures |

## Across the new screens

| Check                                                                                                                                                                                                                                                                                                                                                                                                      | Result                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Dark at 130%: Home invitations, Members, Edit Group, Theme, discard, Invite sheets, new link, Archive confirm, Tag options, delete and refusal, Currencies, remove, refusal, Change Main currency, Your profile (`D1-` to `D23-`)                                                                                                                                                                          | Pass: nothing clipped                  |
| Light at 200%: the same screens and sheets; Trip dates stack, titles wrap, every button is reachable, and bottom bars stay above the keyboard (`L1-` to `L25-`)                                                                                                                                                                                                                                            | Pass                                   |
| TalkBack labels from the accessibility tree: every new button, row and field has a label, such as "Edit Group details", "Remove Japanese Yen", "Decline the invitation to Book Club", "Join Book Club", "Delete Utilities, you’ll be asked to confirm", "Change the Main currency, Indian Rupee", "Email, alex.demo@splitbook.local. Your sign-in email can’t be changed here." and "11 of 100 characters" | Pass                                   |
| TalkBack switched on: the Invite sheet opened and took accessibility focus (`T1-`). Speech was not heard; gestures driven through adb are unreliable                                                                                                                                                                                                                                                       | Partial                                |
| Offline, once a read has failed: Home "Joining or declining needs a connection." with Join and Decline off; Members has Edit, Invite, Leave and Archive off, each with its note; the Profile row is off with "Changing your profile needs a connection."; Tags are read only; Currencies opened offline says "Not available offline" (`O1-` to `O6-`)                                                      | Pass                                   |
| A write made while the connection is gone fails and is reported, and nothing is sent once the connection returns: Profile, Edit Group, Invite by email and Join were each checked on the server and in the backend log afterwards (`O7-` to `O12-`)                                                                                                                                                        | Pass (defect 4 on the follow-up state) |

## Defects

Filed: defect 1 as #1322, defects 2 and 3 as #1323, defects 4, 5 and 7 as #1324.

1. **Android Back does nothing on Change the Main currency after a search (should fix, Android).** Steps: as an admin of a Group with nothing recorded, open Currencies, tap Change, tap the search field and type "GBP", choose it, tap Use GBP, then press Android Back. Expected: Back returns to the list, and from the list closes the sheet. Actual: Back is ignored, both on "Change to GBP?" and on the list after its own Back button (four presses tried). Without typing in the search, Back works. The sheet's Back and Cancel buttons still work. Reproduced twice on the release-like build. `output/1312-android/D21-change-main-confirm-back-ignored.png`.
2. **A lost reply to Invite by email is shown as "This person has already been invited" (should fix, Android).** Steps: send an invitation while the reply is lost after the server has committed. Expected: the invitation counts as sent, or the app says it may have been sent. Actual: OkHttp silently sends the same `POST` again on the pooled connection (proxy log: `201 DROPPED`, then `409`), and the app shows the second answer, "This person has already been invited", at the field, for an invitation this tap created. When every reply was lost, the app said "Nothing was sent again." while four POSTs had reached the server (one 201, three 409). No data was duplicated, because the server refuses the repeats. `output/1312-android/O14-invite-drop-once.png`, `O13-invite-reply-dropped.png`.
3. **A lost reply to Join is shown as a refusal, and the joined Group is missing (should fix, Android).** Steps: tap Join while the reply is lost after the server has committed. Expected: the join counts once the Groups or invitations are read, as the README says. Actual: OkHttp resends; the second answer, a 400, is shown as the red "Invitation is no longer pending", and Home doesn't list the Group, although Alex is now a member. It appears after Refresh Home. `output/1312-android/O15-join-drop-once.png`, `O16-join-drop-once-list.png`.
4. **After a failed write, some screens don't switch to their offline state (polish, Android).** Steps: open Your profile, Invite by email or Home with an invitation; cut the connection; Save, Send invitation or Join. Expected: as Edit Group does, the screen shows its needs-a-connection note and turns its write button off. Actual: the failure is reported ("Couldn’t confirm your profile was saved…", "The connection dropped…"), but Save, Send invitation and Join stay on, with no note, until a later read fails. Your profile also says "Couldn’t confirm" for a request that never reached the server. Nothing was sent later. `output/1312-android/O7-profile-save-failed.png`, `O10-invite-choices-after-failure.png`, `O12-join-failed.png`; compare `O8-edit-save-failed.png`.
5. **Group options still describe Tags as "Create, rename, archive or restore" (polish, Android copy).** The admin's Manage Tags row doesn't mention Delete. `output/1312-android/97-group-options-manage-tags.png`.
6. **Tag options' Rename and Archive lines differ from the board (polish, board difference).** The board shows "Change this Tag’s name" and "Hide it from new Expenses"; the app keeps its existing "Saved Expenses show the new name" and "Stop offering it. Saved Expenses keep it.". The Designer should say which wording stays. `output/1312-android/91-tag-options.png`.
7. **Your profile's discard sheet differs from Edit Group's (polish, not drawn).** Your profile puts Keep editing at the top right and Discard alone in the footer; Edit Group has Close at the top and Keep editing and Discard in the footer. `output/1312-android/L1-profile-discard-light200.png`, `13-discard-sheet.png`.

## Board comparison

Each screen was compared with the text and structure of its board (RelAEditGroup, RelAProfile, RelAInvite, RelAInvitations, RelACurrencies, RelAArchiveAndTag), using the boards' HTML copies beside the device captures. Apart from the accepted differences listed in the ticket, only item 6 differs. The board copies were not rendered pixel for pixel, because their stylesheets aren't in the copies.

## Seen, not counted as defects

- In the currency search sheets, Android Back while the keyboard is open closes the keyboard and the whole sheet at once. The existing Add a currency sheet does the same, so this was not introduced by release A.
- A Trip renamed to "Goa Friends Trip 2026" shows "GOA → 202" on its route header. The header takes its codes from the name; that comes from the existing header, not from Edit Group.
- Delete's footer button says "Delete Tag" on screen but "Delete Utilities" to TalkBack; the label is more specific than the text, which is fine.

## Not covered

- The archived Group's home-screen widget.
- TalkBack speech, and a real phone.
- The production signing key; that is checked when a production APK is built.

## Docs

`apps/mobile/README.md` had nothing on Your profile (#1306) or Tag delete (#1310); a paragraph for each is added. `docs/api.md` now names Android as a caller of the Tag `delete` intent. Its other release A routes already named Android.

## Left as found

The emulator was a throwaway AVD, deleted afterwards. The backend was stopped and its database dropped, and its MongoDB container was removed with its volume. emulator-5554 and the shared backend on port 4138 were not used.
