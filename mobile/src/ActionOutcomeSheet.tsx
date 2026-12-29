import { StyleSheet, Text, View } from "react-native";
import type { Memory } from "../../src/engine.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { SheetOption, SheetText, sheetTones, type SheetTone } from "./GameSheet";
import { money, translation } from "./ui";

const statLabels = {
  health: { bg: "Здраве", en: "Health" },
  looks: { bg: "Визия", en: "Looks" },
  joy: { bg: "Радост", en: "Happiness" },
  brains: { bg: "Ум", en: "Smarts" },
  influence: { bg: "Влияние", en: "Influence" },
};

function signed(delta: number) {
  return delta > 0 ? "+" + delta : "−" + Math.abs(delta);
}

export function OutcomeDetails({ entry, language, note, onClose, tone = "jade", next }: {
  entry?: Memory; language: Language; note: string; onClose: () => void; tone?: SheetTone;
  next?: { label: string; open: () => void };
}) {
  const impact = entry?.workImpact;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const labels = Object.keys(statLabels) as (keyof typeof statLabels)[];
  const deltas = labels.flatMap(key => {
    const delta = entry?.statsDelta?.[key];
    return delta ? [{ label: statLabels[key][language], value: signed(delta), positive: delta > 0 }] : [];
  });
  if (entry?.cashDelta) deltas.unshift({
    label: t("Наличност", "Balance"), value: (entry.cashDelta > 0 ? "+" : "−") + money(Math.abs(entry.cashDelta), language),
    positive: entry.cashDelta > 0,
  });
  if (impact?.performance) deltas.push({
    label: t("Представяне", "Performance"), value: signed(impact.performance), positive: impact.performance > 0,
  });
  if (impact?.relationship?.delta) deltas.push({
    label: impact.relationship.name[language], value: signed(impact.relationship.delta), positive: impact.relationship.delta > 0,
  });
  for (const effect of impact?.career ?? []) if (effect.delta) {
    deltas.push({ label: effect.label[language], value: signed(effect.delta), positive: effect.delta > 0 });
  }
  return <>
    <SheetText>{note}</SheetText>
    {!!deltas.length && <View style={[styles.changes, { borderColor: sheetTones[tone].edge }]}>
      {deltas.map(({ label, value, positive }, index) => <View key={label + index} style={styles.change}>
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.value, { color: positive ? "#B7E2C2" : "#FFC1AB" }]}>{value}</Text>
      </View>)}
    </View>}
    {next && <SheetOption tone={tone} label={next.label} icon="people" testID="outcome-open-profile" onPress={next.open} />}
    <SheetOption tone={tone} label={t("Продължи", "Continue")} primary icon="check" testID="dismiss-outcome" onPress={onClose} />
  </>;
}

const styles = StyleSheet.create({
  changes: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 10, gap: 7 },
  change: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  label: { flex: 1, color: "#DECCC1", fontSize: 13 },
  value: { fontSize: 14, fontWeight: "700" },
});
