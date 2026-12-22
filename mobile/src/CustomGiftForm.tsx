import { useState } from "react";
import { Keyboard, StyleSheet, Text, TextInput, View } from "react-native";
import { getLifeActivityDefinition, lifeActivityOption } from "../../src/lifeActivities.ts";
import { customGiftId, giftAmount, giftRecipient } from "../../src/peopleMoney.ts";
import { useGame } from "./game";
import { SheetOption, sheetTones } from "./GameSheet";
import { money, translation } from "./ui";

export function CustomGiftForm({ source, saving, onChoose }: {
  source: string;
  saving: boolean;
  onChoose: (id: string) => void;
}) {
  const { session: { life }, language } = useGame();
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState("");
  const contact = giftRecipient(source);
  if (!contact) return null;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const cents = giftAmount(input);
  const selected = cents === null ? undefined : getLifeActivityDefinition(customGiftId(contact, cents));
  const option = selected && lifeActivityOption(life, selected);
  const note = option?.blocked?.[language] ?? (input.length > 0 && cents === null
    ? t("Въведи положителна сума до втория знак след запетаята.", "Enter a positive amount with up to two decimal places.") : undefined);
  const title = t("Друга сума", "Custom amount");

  if (!expanded) return <SheetOption tone="jade" icon="pencil" testID="enter-custom-gift"
    label={title} disabled={saving} onPress={() => setExpanded(true)} />;

  function submit() {
    if (!option || option.blocked || saving) return;
    Keyboard.dismiss();
    onChoose(option.id);
  }

  return <View style={styles.form}>
    <Text style={styles.label}>{t("Сума в евро", "Amount in euros")}</Text>
    <TextInput value={input} onChangeText={setInput} inputMode="decimal" keyboardType="decimal-pad" autoFocus
      accessibilityLabel={t("Сума в евро", "Amount in euros")} editable={!saving} maxLength={17}
      placeholder={t("Например 12,50", "For example, 12.50")} placeholderTextColor="#A6BCB2"
      testID="custom-gift-amount" style={styles.input} />
    <Text style={styles.available}>{t("В портфейла", "In the wallet")} · {money(life.cash, language)}</Text>
    <SheetOption tone="jade" icon="assets" testID="confirm-custom-gift" primary
      label={cents === null ? t("Дай сумата", "Give amount") : t("Дай " + money(cents, language), "Give " + money(cents, language))}
      note={note} disabled={!option || Boolean(option.blocked) || saving} onPress={submit} />
  </View>;
}

const palette = sheetTones.jade;
const styles = StyleSheet.create({
  form: { gap: 7, padding: 9, backgroundColor: palette.paper, borderColor: palette.edge, borderWidth: 1, borderRadius: 12 },
  label: { color: palette.accent, fontSize: 13, fontWeight: "700" },
  input: { paddingHorizontal: 10, paddingVertical: 8, minHeight: 44, backgroundColor: palette.surface,
    borderRadius: 9, color: "#FBF2E6", fontSize: 17 },
  available: { color: "#CBDED5", fontSize: 13, paddingBottom: 2 },
});
