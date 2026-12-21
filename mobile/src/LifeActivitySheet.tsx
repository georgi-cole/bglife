import { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { activityMoment } from "../../src/activityMoments.ts";
import { doLifeActivity, type LifeActivityOption } from "../../src/engine.ts";
import { familyActivityLine } from "../../src/journalCopy.ts";
import { useGame } from "./game";
import { base, Button, gameColor as color, money, translation } from "./ui";

export function useLifeActivity() {
  const { session, language, saving, updateSession } = useGame();
  const [picked, setPicked] = useState<LifeActivityOption[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const life = session.life;

  async function apply(id: string) {
    let outcome: string | null = null;
    const updated = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doLifeActivity(life, id, life.age);
      if (next === life) return current;
      const entry = next.history.at(-1);
      if (entry) outcome = familyActivityLine(entry, language, next)
        ?? activityMoment(entry, life.seed)?.[language] ?? entry.text[language];
      return { ...current, life: next };
    });
    if (updated && outcome !== null) {
      setPicked([]);
      setResult(outcome);
    }
  }

  return {
    result,
    open: setPicked,
    sheet: picked.length > 0 ? <LifeActivitySheet options={picked} saving={saving}
      onClose={() => setPicked([])} onChoose={id => { void apply(id); }} /> : null,
  };
}

function LifeActivitySheet({ options, saving, onClose, onChoose }: {
  options: LifeActivityOption[];
  saving: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
}) {
  const { language } = useGame();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const single = options.length === 1;
  const title = single ? options[0].label : options[0].branch?.label ?? options[0].label;
  const detail = single ? undefined : options[0].branch?.description;
  return <Modal visible transparent animationType="fade" onRequestClose={() => { if (!saving) onClose(); }}>
    <SafeAreaView style={styles.overlay}>
      <View accessibilityViewIsModal style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={base.heading} accessibilityRole="header">{title[language]}</Text>
          {detail && <Text style={base.muted}>{detail[language]}</Text>}
          {options.map(option => <View key={option.id} style={styles.option}>
            {!single && <Text style={base.section}>{option.label[language]}</Text>}
            <Text style={base.body}>{option.description[language]}</Text>
            {option.cashDelta !== 0 && <Text style={base.muted}>{option.cashDelta < 0
              ? t("Цена", "Cost") : t("Постъпление", "Income")} · {money(Math.abs(option.cashDelta), language)}</Text>}
            {option.blocked && <Text style={styles.blocked}>{option.blocked[language]}</Text>}
            <Button label={!single ? option.label[language] : option.confirm || option.cashDelta < 0 ? t("Потвърди", "Confirm") : t("Избери", "Choose")}
              testID={option.id} disabled={saving || Boolean(option.blocked)} onPress={() => onChoose(option.id)} />
          </View>)}
        </ScrollView>
        <View style={styles.footer}><Button secondary label={t("Назад", "Back")} disabled={saving} onPress={onClose} /></View>
      </View>
    </SafeAreaView>
  </Modal>;
}

export function groupActivityOptions(options: readonly LifeActivityOption[]) {
  const rows = new Map<string, LifeActivityOption[]>();
  for (const option of options) {
    const id = option.branch?.id ?? option.id;
    const row = rows.get(id);
    if (row) row.push(option);
    else rows.set(id, [option]);
  }
  return [...rows.values()];
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#14221BBF" },
  sheet: { alignSelf: "center", width: "100%", maxWidth: 550, maxHeight: "89%", borderTopLeftRadius: 24,
    borderTopRightRadius: 24, backgroundColor: color.paper, overflow: "hidden" },
  content: { padding: 20, gap: 12 },
  option: { ...base.card, gap: 7 },
  blocked: { ...base.muted, color: color.red },
  footer: { paddingHorizontal: 20, paddingBottom: 8 },
});
