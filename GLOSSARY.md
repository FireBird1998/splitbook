# Splitbook

Shared-expense ledger for personal groups and trips. This file is the project's ubiquitous language — the glossary every doc, variable, and UI string should agree with.

## Language

**Ledger record**:
An Expense or a Settlement, the two records that change what members owe.
_Avoid_: ledger entry (an entry is what a member typed)

**Theme**:
A group's shape and identity, chosen once at creation and derived from the stored `Group.category` field. Drives chrome, copy nouns, default tags, and date semantics.
_Avoid_: group category, group type, vibe

**Header scene**:
The animated scene a Group can show in place of its Classic header. The choice is saved for everyone in the Group; Motion and tilt are each member's device choices.

**Classic header**:
The boarding-pass strip on a Trip and the neutral header on every other Theme.

**Category**:
The fixed, global classification of an expense (`Expense.category`: food, transport, stay, …). Belongs to expenses, never to groups.
_Avoid_: expense type, kind

**Tag**:
A Group-scoped, user-managed label with a stable identity independent of its name. Exactly one is required on each Expense; renaming or retiring a Tag preserves its historical associations.
_Avoid_: label, expense group

**Archived Tag**:
A Tag unavailable for new Expense assignments whose identity and historical associations are retained; restoring it makes the same Tag available again.
_Avoid_: deleted Tag, removed Tag

**Archived Group**:
A Group an admin has archived. It leaves every member's Groups list and Home, keeps its Ledger records, and takes no more changes; nothing brings it back in the apps. On Android it goes as a Group the member lost access to.
_Avoid_: deleted Group, closed Group

**Month**:
One calendar month, in a Group of any Theme. It is a read-only way of looking at that month's Expenses, never a line drawn in the ledger: it answers "what did August cost us", never "what is owed". It holds the Expenses dated in it, the same for every member wherever they are, because an Expense's date is a calendar day (#437); which Month is the current one follows the member's own today. When a Month is compared with the months before it, it is never part of its own average.
_Avoid_: cycle, period, billing month

**Trip day**:
One calendar day of a Trip, numbered from the Trip's first day ("Day 2 · Fri 18 Sep"). The Trip's dates and its Expenses' dates are calendar days, the same for every member wherever they are (#437), so an Expense on the first day is always on Day 1. An Expense dated before the first day or after the last still counts toward the whole trip, but is never on a Trip day.
_Avoid_: trip date, itinerary day

**Main currency**:
A Group's primary currency (`Group.defaultCurrency`), offered first in its currency list. A new Expense starts in it when the member has no latest non-deleted, non-recurring Expense, or that Expense’s currency is no longer listed. The main currency is locked once financial records exist; it does not convert the Group's other currencies or make their figures part of its own.
_Avoid_: default currency, base currency, group currency

**Extra currency**:
One of up to 4 supported currencies a Group lists besides its Main currency (stored as `Group.alternateCurrencies`), with no repeats and never the Main currency itself. Any member can add one; only admins can remove one, and only while no live Expense, Settlement or active To review item uses it. Expenses, Settlements and Drafts may be in the Main currency or any Extra currency (recurring Expenses stay in the Main currency for now). Amounts are never converted, and balances, Debts and Suggested payments are worked out per currency.
_Avoid_: alternate currency, secondary currency, foreign currency

**Saved copy**:
Server data stored on a member's device so a Group can be shown offline. It always shows when it was last verified and is never treated as current.
_Avoid_: cache (in product copy), offline data, local data

**Widget copy**:
The Saved copy a home-screen widget draws from. It holds what the widgets show, including balances, Group names, own Suggested payments, each read Group’s people (id, first name and initials), To review counts, Trip dates and current-Month totals per currency with the member's available share. Each part keeps its read's verification time. Recent Expense descriptions, payer and payee first names, amounts and day are held only for Groups where a placed widget has Show recent Expenses on, and are deleted when the last such widget is turned off or removed. The Saved copy purge rules cover every part, including descriptions.
_Avoid_: widget cache, widget data

**Widget setup**:
A member's choices for one placed widget, including its Group (or Ask each time, for Add expense), or its person id, Hide amounts and Show recent Expenses for a Group widget, which is off by default. Hide amounts also hides descriptions. It belongs to the device: it is kept through sign-out and removed when the widget is removed. The Person choice may keep its first name and initials while signed in; sign-out and account change strip them while keeping the id, switches and setup account. A 401 keeps the labels hidden. Another account must set the widget up again.
_Avoid_: widget settings, widget configuration

**Expense entry**:
What a member has typed for an Expense, before it is read.

**Draft**:
Unfinished information for an Expense, Settlement or Group that has not been applied. An Expense Draft may be prepared by a member or their Connected assistant and retained for later review; a Draft never changes the ledger.
_Avoid_: pending Expense, unsaved Expense, local Expense

**Draft collection**:
A member's single private set of separate Expense Drafts for a Group, retained for later review. Drafts may be incomplete; each must be complete and valid before becoming an Expense, independently of the others.
_Avoid_: stacked drafts, pending Expenses

**To review**:
Where a member sees every Draft waiting for them, across all their Groups, together with any Expense left unfinished on that device. The name members see; Draft stays the term for each item.
_Avoid_: inbox, drafts, private drafts (in product copy)

**Finish later**:
The member's explicit choice to keep an unfinished Expense as a Draft in To review instead of saving it.
_Avoid_: keep as draft, save draft

**Unconfirmed save**:
A save whose reply never arrived, so it may or may not be recorded. Only the member retries it, and a retry can never record it twice.
_Avoid_: pending write, queued save, offline save

**Connected assistant**:
An external AI assistant a member has authorized to act as them in Splitbook, limited to the access that member granted and revocable at any time. Acts only as that one member.
_Avoid_: bot, agent, integration

**Excluded Group**:
A Group a member keeps out of one Connected assistant's reach. The assistant otherwise reaches every Group the member belongs to, including Groups joined later.
_Avoid_: hidden group, blocked group, private group

**Assistant rule**:
A Group admin's choice of whether members' Connected assistants may reach that Group at all. It limits every member's assistant, whatever each member granted.
_Avoid_: assistant policy, AI setting

**Admin**:
A Group member with the admin role, which lets them change the Group's settings, Tags and members: making another member an admin or a member, and removing a member. Every other member has the member role and can still add Expenses and record payments. A Group always keeps an admin, so the last one makes someone else an admin before stepping down or leaving.
_Avoid_: owner, moderator; promote and demote (the buttons say Make admin and Make member)

**Invitation**:
A member's request, by email address, that someone join their Group. It waits, pending, until the person signed in with that address answers it with Join or Decline, or it expires after seven days; no email is sent. An invite link is not an Invitation: anyone with the link can join.
_Avoid_: invite (for the record), request

**Debt**:
What one member owes another, from just the Expenses and Settlements between the two of them, before Suggested payments simplify it.
_Avoid_: pairwise balance, IOU

**Suggested payment**:
One of the fewest payments that settle every member's balance in a currency. Recording one is a Settlement.
_Avoid_: simplified debt, settle-up suggestion

**Cross-currency Settlement**:
A recorded payment whose paying currency differs from the Debt's currency. It keeps both the amount cleared and the amount paid, plus the applied rate and any Suggested rate with its source and dates. Only the amount cleared changes the ledger; the paid side is an immutable record.
_Avoid_: currency conversion, converted Settlement

**Amount cleared**:
The part of a Debt the Settlement clears, in that Debt's currency. This is the Settlement's existing amount and currency, and the only side used for Balances, Debts and Suggested payments.
_Avoid_: converted amount, original amount

**Amount paid**:
What the payer actually paid, recorded in the paying currency's minor units. On a Cross-currency Settlement it does not create or change a balance in the paying currency.
_Avoid_: equivalent amount, converted total

**Suggested rate**:
The exchange rate offered by Splitbook's rate service when a member records a Cross-currency Settlement, with its provider, as-of date and fetch time. It is a suggestion, not a ledger conversion; the recorded suggestion never changes with newer rates.
_Avoid_: live rate, guaranteed rate

**Custom rate**:
The rate the member chooses in place of a Suggested rate. The Settlement retains both. When no suggestion was available, the rate is entered instead; the record says that no rate was suggested.
_Avoid_: corrected rate, official rate

**Notification**:
An optional alert on one Android phone about a recorded Expense or Settlement change. It is separate from Activity and never records a financial change. Consent and preferences belong to that phone and account.
_Avoid_: payment confirmation, financial action, notification inbox
