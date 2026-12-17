import { CURRENCIES, getCurrency } from '@splitbook/shared/currency';
import type { GroupCurrencySettings } from '@splitbook/shared/group-currency-settings';
import { PRODUCT_NAME } from '../product';

/**
 * An admin's changes on a Group's Currencies (#1309, board RelACurrencies): removing an Extra
 * currency, and changing the Main currency while nothing is recorded. Each is online only,
 * started by the admin and sent once; nothing is queued or sent again on its own (ADR 0006).
 *
 * - `remove`: 'confirm' asks first, naming the currency and the Group; 'sending' while the server
 *   is asked; 'refused' shows the server's sentence (in use, the Main currency, no longer an
 *   admin) with only OK; 'error' keeps Remove to try again.
 * - `main`: 'choosing' is the currency sheet; 'confirm' names the old and the new currency before
 *   anything is sent; 'sending'; 'refused' (locked meanwhile, no longer an admin) only closes;
 *   'error' keeps the choice, with the server's refusal at the field where it has one.
 *
 * `done` is the Currencies screen's Snackbar after a change, kept once the sheet closes.
 */
export interface CurrencyAdminState {
  groupId: string | null;
  kind: 'remove' | 'main' | null;
  status: 'closed' | 'confirm' | 'choosing' | 'sending' | 'refused' | 'error';
  /** The Extra currency to remove, or the Main currency chosen. */
  code: string | null;
  /** The Main currency as the sheet opened on it: what the confirm names as the old one. */
  from: string | null;
  message: string | null;
  done: string | null;
}

export const closedCurrencyAdmin = (
  done: string | null = null,
  groupId: string | null = null,
): CurrencyAdminState => ({
  groupId: done ? groupId : null,
  kind: null,
  status: 'closed',
  code: null,
  from: null,
  message: null,
  done,
});

/** The note under each control that needs the server, worded as Edit Group details' (#1305). */
export const currenciesNeedConnection = 'Changing currencies needs a connection.';

const nameOf = (code: string) => getCurrency(code)?.name ?? code;

export const currencyAdminWords = {
  removed: (code: string) => `${code} removed`,
  /** The server no longer lists it: removed already, by this tap or another admin. */
  alreadyRemoved: (code: string) => `${code} is no longer one of this Group’s currencies`,
  mainChanged: (code: string) => `The Main currency is now ${code}`,
  removeDropped: (code: string, confirmed: boolean) =>
    confirmed
      ? `The connection dropped, so ${code} wasn’t removed. Nothing was sent again.`
      : `The connection dropped before ${PRODUCT_NAME} answered, so ${code} may not be removed. Nothing was sent again.`,
  mainDropped: (code: string, confirmed: boolean) =>
    confirmed
      ? `The connection dropped, so the Main currency wasn’t changed to ${code}. Nothing was sent again.`
      : `The connection dropped before ${PRODUCT_NAME} answered, so the Main currency may not be ${code} yet. Nothing was sent again.`,
  /** A read meanwhile found money recorded: the Main currency is locked now. */
  mainLocked: (code: string) =>
    `Money is now recorded in ${code}, so the Main currency can’t change.`,
  removeFailed: (code: string) => `Couldn’t remove ${code}.`,
  mainFailed: (code: string) => `Couldn’t change the Main currency to ${code}.`,
  /** The confirm before a removal, as the board words it. */
  removeMessage: (code: string, groupName: string) =>
    `${groupName} will no longer offer ${nameOf(code)} for new Expenses and payments. You can add it again later.`,
  /** The confirm before a Main currency change: the old and the new, and what the old one becomes. */
  mainMessage: (from: string, to: string, groupName: string) =>
    `${groupName}’s Main currency changes from ${nameOf(from)} (${from}) to ${nameOf(to)} (${to}). ${from} won’t be one of ${groupName}’s currencies any more; you can add it back as an Extra currency.`,
} as const;

/**
 * The currencies the Main currency can change to, as the web offers them: every supported one
 * but the Main currency and the Extra currencies, which the server would refuse.
 */
export function mainCurrencyChoices(settings: GroupCurrencySettings, search = '') {
  const listed = [
    settings.mainCurrency.code,
    ...settings.extraCurrencies.map(({ code }) => code),
  ];
  const query = search.trim().toLowerCase();
  return CURRENCIES.filter(({ code }) => !listed.includes(code))
    .filter(
      ({ code, name }) =>
        !query || code.toLowerCase().includes(query) || name.toLowerCase().includes(query),
    )
    .map(({ code, name }) => ({ code, name }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** Whether an admin may start a Main currency change: only while nothing locks it. */
export const mainCurrencyChangeable = (settings: GroupCurrencySettings | null) =>
  !!settings && !settings.mainCurrency.locked;
