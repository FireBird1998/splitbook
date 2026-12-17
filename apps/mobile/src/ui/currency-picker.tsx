import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, CompactButton, CompactText, Divider, TopBar, useTap } from './compact';
import { Field } from './group-workflows';
import { useHeldUpdateModalNotice } from './held-update-surface';
import { Icon } from './primitives';
import { fonts, useTheme } from './theme';

/** A currency as the list shows it: its code and name. */
export interface CurrencyChoice {
  code: string;
  name: string;
}

/**
 * The app's full-screen currency list with a search: New Group's main and extra currencies, and
 * Your profile's preferred currency (#1306). `selected` marks the chosen one as a radio; without
 * it each row is a button that adds its currency. Choosing one closes the list.
 */
export function CurrencyPicker({
  visible,
  title,
  currencies,
  search,
  onSearch,
  selected = null,
  onChoose,
  onClose,
}: {
  visible: boolean;
  title: string;
  /** The currencies that match `search`, in the order shown. */
  currencies: readonly CurrencyChoice[];
  search: string;
  onSearch: (search: string) => void;
  selected?: string | null;
  onChoose: (code: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const heldNotice = useHeldUpdateModalNotice(visible);
  // A drag that starts on a currency never picks it (#684).
  const tap = useTap();
  const adding = selected === null;
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <TopBar
          title={title}
          actions={<CompactButton label="Done" variant="text" dense onPress={onClose} />}
        />
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Field
            label="Search currencies"
            value={search}
            onChangeText={onSearch}
            placeholder="Currency name or code"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="done"
          />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        >
          {currencies.length ? (
            <Card>
              {currencies.map((item, index) => (
                <View key={item.code}>
                  {index > 0 ? <Divider /> : null}
                  <Pressable
                    accessibilityRole={adding ? 'button' : 'radio'}
                    accessibilityLabel={`${item.code}, ${item.name}`}
                    accessibilityState={adding ? undefined : { checked: item.code === selected }}
                    {...tap.on(() => {
                      onChoose(item.code);
                      onClose();
                    })}
                    style={({ pressed }) => ({
                      minHeight: 56,
                      paddingVertical: 8,
                      paddingHorizontal: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      backgroundColor: pressed && !tap.dragged ? theme.surfaceMuted : undefined,
                    })}
                  >
                    <CompactText style={{ fontFamily: fonts.mono }}>{item.code}</CompactText>
                    <CompactText style={{ flex: 1 }}>{item.name}</CompactText>
                    {!adding && item.code === selected && (
                      <Icon name="checkmark" color={theme.brand.main} />
                    )}
                  </Pressable>
                </View>
              ))}
            </Card>
          ) : (
            <CompactText tone="secondary">No currencies match your search.</CompactText>
          )}
        </ScrollView>
        {heldNotice}
      </SafeAreaView>
    </Modal>
  );
}

/** The currencies whose code or name holds `search`, as the list's search finds them. */
export const matchCurrencies = <C extends CurrencyChoice>(
  currencies: readonly C[],
  search: string,
) =>
  currencies.filter((item) =>
    `${item.code} ${item.name}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
