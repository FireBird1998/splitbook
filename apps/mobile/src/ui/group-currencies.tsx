import { useHeldUpdateModalNotice } from './held-update-surface';
import { useMemo, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getCurrency } from '@splitbook/shared/currency';
import { MAX_EXTRA_CURRENCIES } from '@splitbook/shared/group-currencies';
import { extraCurrencyRow } from '@splitbook/shared/group-currency-settings';
import type { CurrencyAddState, GroupCurrenciesState } from '../data/types';
import {
  currenciesNeedConnection,
  currencyAdminWords,
  mainCurrencyChoices,
  type CurrencyAdminState,
} from '../data/currency-admin';
import { AddCurrencySheet, CurrencyChoices } from './add-currency-sheet';
import {
  Banner,
  BottomSheet,
  Card,
  CompactButton,
  CompactText,
  Divider,
  LinearProgress,
  SectionHeader,
  Snackbar,
  TopBar,
  progressHeight,
  radius,
  touch,
  useLargestText,
} from './compact';
import { useDismissAfter } from './group-snackbar';
import { ReadTime } from './financial-views';
import { NotAvailableOffline } from './offline-notice';
import { Icon } from './primitives';
import { fonts, useTheme } from './theme';
import { phoneTimeZone } from '../data/phone-clock';
import { SEPARATOR } from '@splitbook/shared/separator';

/** A currency's code in its tile, as the Currency sheet draws it. */
function CodeTile({ code }: { code: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        minWidth: 48,
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: radius.tile,
        backgroundColor: theme.surfaceMuted,
        alignItems: 'center',
      }}
    >
      <CompactText style={{ fontFamily: fonts.mono, fontSize: 14 }}>{code}</CompactText>
    </View>
  );
}

const nameOf = (code: string) => getCurrency(code)?.name ?? code;

/**
 * One currency of the Group: its code, its name, what is said of it, and at its end the lock, an
 * admin's Remove, or Change (#1309).
 */
function CurrencyRow({
  code,
  line,
  locked,
  trailing,
  action,
}: {
  code: string;
  line: string;
  locked?: boolean;
  trailing?: ReactNode;
  /** A worded button, such as Change: under the words from 150% text, where it would crowd them. */
  action?: ReactNode;
}) {
  const theme = useTheme();
  const stacked = useLargestText();
  return (
    <View
      style={{
        minHeight: 60,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 14,
        paddingVertical: 8,
      }}
    >
      <CodeTile code={code} />
      <View style={{ flex: 1, gap: 2 }}>
        <CompactText weight="semibold">{nameOf(code)}</CompactText>
        <CompactText variant="small" tone="secondary">
          {line}
        </CompactText>
        {action && stacked ? <View style={{ marginTop: 6 }}>{action}</View> : null}
      </View>
      {locked ? (
        <View accessible accessibilityLabel="Locked">
          <Icon name="lock-closed-outline" size={20} color={theme.textSecondary} />
        </View>
      ) : null}
      {action && !stacked ? action : null}
      {trailing}
    </View>
  );
}

/** An admin's Remove on an Extra currency (#1309): × at the row's end, named for TalkBack. */
function RemoveButton({
  code,
  disabled,
  hint,
  onPress,
}: {
  code: string;
  disabled: boolean;
  hint?: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove ${nameOf(code)}`}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: touch.min,
        height: touch.min,
        marginRight: -8,
        borderRadius: touch.min / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? theme.surfaceMuted : 'transparent',
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name="close" size={22} color={theme.textSecondary} />
    </Pressable>
  );
}

/** What an admin can do on the Currencies (#1309), as the controller holds it. */
export interface CurrencyAdminActions {
  state: CurrencyAdminState;
  onReviewRemove: (code: string) => void;
  onRemove: () => void;
  onOpenMainChange: () => void;
  onChooseMain: (code: string) => void;
  onBackToMain: () => void;
  onChangeMain: () => void;
  onClose: () => void;
  onDismissDone: () => void;
}

/** The Snackbar after a change, which goes after a while. */
function DoneNote({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const notice = useMemo(() => ({ message }), [message]);
  useDismissAfter(notice, 4000, onDismiss);
  return <Snackbar message={message} bottom={24} />;
}

/**
 * A Group's currencies (#722), over its view: the Main currency and its lock, then each Extra
 * currency with what uses it and who added it. Any member adds one here, online. An admin removes
 * an Extra currency nothing uses, asked first, and changes the Main currency until money is
 * recorded (#1309, board RelACurrencies); other members see neither. Offline it shows this
 * phone's copy, read only, with its time.
 */
export function GroupCurrencies({
  groupName,
  viewerId,
  state,
  offline,
  adding,
  admin,
  now = new Date(),
  onAdd,
  onRetry,
  onClose,
}: {
  groupName: string;
  viewerId: string;
  state: GroupCurrenciesState;
  offline: boolean;
  adding: CurrencyAddState;
  /** An admin's actions (#1309); absent for a member who isn't one. */
  admin?: CurrencyAdminActions;
  /** Today, for the day each currency was added. */
  now?: Date;
  /** Resolves true once the Group has the currency. */
  onAdd: (currency: string) => Promise<boolean> | void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const heldNotice = useHeldUpdateModalNotice();
  const theme = useTheme();
  const [sheet, setSheet] = useState(false);
  const { data } = state;
  const extras = data?.extraCurrencies ?? [];
  const full = extras.length >= MAX_EXTRA_CURRENCIES;
  const listed = data ? [data.mainCurrency.code, ...extras.map(({ code }) => code)] : [];
  const change = admin?.state;
  // One change at a time: nothing else is offered while one is sent or a currency is added.
  const busy = change?.status === 'sending' || adding.status === 'adding';
  const adminOff = offline || busy;
  const adminHint = offline ? currenciesNeedConnection : undefined;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <TopBar
          title="Currencies"
          subtitle={groupName}
          leading={{ kind: 'close', label: 'Close Currencies', onPress: onClose }}
        />
        <View style={{ height: progressHeight }}>
          {state.status === 'loading' ? <LinearProgress label="Loading currencies" /> : null}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 96 }}>
          <View style={{ gap: 12 }}>
            <CompactText variant="small" tone="secondary" style={{ paddingHorizontal: 2 }}>
              Expenses and payments in {groupName} can use any of these. Nothing is converted.
            </CompactText>
            {data && state.refreshedAt !== null ? (
              <View style={{ paddingHorizontal: 2 }}>
                <ReadTime
                  refreshedAt={state.refreshedAt}
                  restored={state.restored === true}
                  offline={offline}
                />
              </View>
            ) : null}
            {state.status === 'error' && state.message && data ? (
              <Banner tone="error" message={state.message} />
            ) : null}
            {state.status === 'error' && !data ? (
              <NotAvailableOffline
                compact
                message={state.message ?? 'Couldn’t load the currencies. Please try again.'}
                onRetry={onRetry}
              />
            ) : null}
            {data ? (
              <>
                <View style={{ gap: 6 }}>
                  <SectionHeader title="Main currency" />
                  <Card>
                    <CurrencyRow
                      code={data.mainCurrency.code}
                      line={
                        data.mainCurrency.locked
                          ? `Locked: money is already recorded in ${data.mainCurrency.code}`
                          : admin
                            ? 'Can change until the first Expense or payment'
                            : 'An admin can change it until the first Expense or payment'
                      }
                      locked={data.mainCurrency.locked}
                      action={
                        admin && !data.mainCurrency.locked ? (
                          <CompactButton
                            label="Change"
                            variant="tonal"
                            dense
                            accessibilityLabel={`Change the Main currency, ${nameOf(data.mainCurrency.code)}`}
                            disabled={adminOff}
                            hint={adminHint}
                            onPress={admin.onOpenMainChange}
                          />
                        ) : undefined
                      }
                    />
                  </Card>
                </View>
                <View style={{ gap: 6 }}>
                  <SectionHeader
                    title="Extra currencies"
                    trailing={
                      <CompactText variant="caption" tone="secondary">
                        {extras.length} of {MAX_EXTRA_CURRENCIES}
                      </CompactText>
                    }
                  />
                  {extras.length ? (
                    <Card>
                      {extras.map((setting, index) => (
                        <View key={setting.code}>
                          {index > 0 ? <Divider /> : null}
                          <CurrencyRow
                            code={setting.code}
                            line={
                              // The day it was added, in the phone's zone (#1302).
                              extraCurrencyRow(setting, {
                                viewerId,
                                now,
                                timeZone: phoneTimeZone(),
                              }).line
                            }
                            trailing={
                              admin ? (
                                <RemoveButton
                                  code={setting.code}
                                  disabled={adminOff}
                                  hint={adminHint}
                                  onPress={() => admin.onReviewRemove(setting.code)}
                                />
                              ) : undefined
                            }
                          />
                        </View>
                      ))}
                    </Card>
                  ) : (
                    <CompactText tone="secondary" style={{ paddingHorizontal: 2 }}>
                      None yet. Add one for a trip abroad.
                    </CompactText>
                  )}
                  <CompactButton
                    label="Add a currency"
                    icon="add"
                    variant="tonal"
                    block
                    disabled={offline || full || busy}
                    hint={
                      offline
                        ? 'Adding a currency needs a connection.'
                        : full
                          ? `A Group can have at most ${MAX_EXTRA_CURRENCIES} extra currencies.`
                          : undefined
                    }
                    onPress={() => setSheet(true)}
                  />
                  <CompactText variant="caption" tone="secondary" style={{ paddingHorizontal: 2 }}>
                    {admin
                      ? 'Anyone in the Group can add one. As an admin you can remove one that nothing uses.'
                      : 'Anyone in the Group can add one. An admin can remove one that nothing uses.'}
                  </CompactText>
                  {admin && offline ? (
                    <CompactText
                      variant="caption"
                      tone="secondary"
                      style={{ paddingHorizontal: 2 }}
                    >
                      {currenciesNeedConnection}
                    </CompactText>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        </ScrollView>
        {admin && change?.done ? (
          <DoneNote message={change.done} onDismiss={admin.onDismissDone} />
        ) : null}
        {heldNotice}
        {sheet && data ? (
          <AddCurrencySheet
            visible
            groupName={groupName}
            listed={listed}
            extraCount={extras.length}
            adding={adding.status === 'adding'}
            message={adding.status === 'error' ? adding.message : null}
            onAdd={(currency) =>
              void Promise.resolve(onAdd(currency)).then((added) => added && setSheet(false))
            }
            onCancel={() => setSheet(false)}
          />
        ) : null}
        {admin && change?.kind === 'remove' && change.code ? (
          <RemoveCurrencySheet
            groupName={groupName}
            code={change.code}
            state={change}
            offline={offline}
            actions={admin}
          />
        ) : null}
        {admin && change?.kind === 'main' && data ? (
          <MainCurrencySheet
            groupName={groupName}
            settings={data}
            state={change}
            offline={offline}
            actions={admin}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

/**
 * Remove's confirm (#1309, board RelACurrencies 2 and 3): it names the currency and the Group.
 * A refusal, such as a currency still in use, says the server's sentence with only OK; a
 * failure keeps Remove to try again. It can't be dismissed while the removal is sent.
 */
function RemoveCurrencySheet({
  groupName,
  code,
  state,
  offline,
  actions,
}: {
  groupName: string;
  code: string;
  state: CurrencyAdminState;
  offline: boolean;
  actions: CurrencyAdminActions;
}) {
  const sending = state.status === 'sending',
    refused = state.status === 'refused';
  return (
    <BottomSheet
      visible
      title={`Remove ${code}?`}
      titleLines={3}
      doneLabel={refused ? 'Close' : 'Cancel'}
      dismissLabel={`${refused ? 'Close' : 'Cancel'}, keeping ${code}`}
      dismissible={!sending}
      onDone={actions.onClose}
      footer={
        refused ? (
          <CompactButton label="OK" variant="tonal" block onPress={actions.onClose} />
        ) : (
          <View style={{ gap: 6 }}>
            <CompactButton
              label={`Remove ${code}`}
              destructive
              block
              disabled={sending || offline}
              busy={sending ? `Removing ${code}…` : undefined}
              hint={offline ? currenciesNeedConnection : undefined}
              onPress={actions.onRemove}
            />
            {offline ? (
              <CompactText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
                {currenciesNeedConnection}
              </CompactText>
            ) : null}
          </View>
        )
      }
    >
      {state.message ? <Banner tone="error" message={state.message} /> : null}
      {refused ? null : (
        <CompactText>{currencyAdminWords.removeMessage(code, groupName)}</CompactText>
      )}
    </BottomSheet>
  );
}

/**
 * Change on the Main currency (#1309): the currency sheet, a search of the currencies it can
 * change to (not the Main currency or an Extra currency, as on the web), then a confirm that names
 * the old and the new before anything is sent. The server's refusal of the choice is said at it.
 */
function MainCurrencySheet({
  groupName,
  settings,
  state,
  offline,
  actions,
}: {
  groupName: string;
  settings: NonNullable<GroupCurrenciesState['data']>;
  state: CurrencyAdminState;
  offline: boolean;
  actions: CurrencyAdminActions;
}) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string | null>(state.code);
  const from = state.from ?? settings.mainCurrency.code;
  if (state.status === 'refused')
    return (
      <BottomSheet
        visible
        title="Change the Main currency"
        titleLines={3}
        doneLabel="Close"
        dismissLabel={`Close, keeping ${from}`}
        onDone={actions.onClose}
        footer={<CompactButton label="OK" variant="tonal" block onPress={actions.onClose} />}
      >
        {state.message ? <Banner tone="warning" message={state.message} /> : null}
      </BottomSheet>
    );
  if (state.status === 'choosing' || !state.code) {
    const found = mainCurrencyChoices(settings, query);
    const picked = chosen && found.some(({ code }) => code === chosen) ? chosen : null;
    return (
      <BottomSheet
        visible
        title="Change the Main currency"
        titleLines={3}
        subtitle={`${groupName}${SEPARATOR}now ${from}`}
        doneLabel="Cancel"
        dismissLabel={`Cancel, keeping ${from}`}
        onDone={actions.onClose}
        footer={
          <CompactButton
            label={picked ? `Use ${picked}` : 'Use'}
            block
            disabled={!picked}
            onPress={() => {
              if (!picked) return;
              // The confirm takes the list's place in this same sheet, so the search box leaves
              // its window while it may hold the focus: blur it first, while it is still there,
              // or Android's Back no longer reaches the sheet (#1322).
              Keyboard.dismiss();
              actions.onChooseMain(picked);
            }}
          />
        }
      >
        <CurrencyChoices
          query={query}
          onQuery={setQuery}
          placeholder="Search currencies"
          found={found}
          picked={picked}
          disabled={false}
          label="Currencies the Main currency can change to"
          empty={`No currency it can change to matches “${query.trim()}”.`}
          onPick={setChosen}
        />
        <CompactText variant="caption" tone="secondary">
          Extra currencies aren’t shown: the Main currency can’t also be an Extra currency.
        </CompactText>
      </BottomSheet>
    );
  }
  const to = state.code,
    sending = state.status === 'sending';
  return (
    <BottomSheet
      visible
      title={`Change to ${to}?`}
      titleLines={3}
      subtitle={groupName}
      doneLabel="Back"
      dismissLabel={`Back to the currencies, keeping ${from}`}
      dismissible={!sending}
      onDone={actions.onBackToMain}
      footer={
        <View style={{ gap: 6 }}>
          <CompactButton
            label={`Change to ${to}`}
            block
            disabled={sending || offline}
            busy={sending ? `Changing to ${to}…` : undefined}
            hint={offline ? currenciesNeedConnection : undefined}
            onPress={actions.onChangeMain}
          />
          {offline ? (
            <CompactText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
              {currenciesNeedConnection}
            </CompactText>
          ) : null}
        </View>
      }
    >
      <Card>
        <CurrencyRow code={from} line="Main currency now" />
        <Divider />
        <CurrencyRow code={to} line="Main currency after the change" />
      </Card>
      {state.message ? <Banner tone="error" message={state.message} /> : null}
      <CompactText>{currencyAdminWords.mainMessage(from, to, groupName)}</CompactText>
    </BottomSheet>
  );
}
