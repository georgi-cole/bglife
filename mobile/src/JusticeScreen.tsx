import { useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { doJusticeAction, playYear, type GameState } from "../../src/engine.ts";
import { justiceView } from "../../src/justice.ts";
import { hasCourtDecision, inCustody } from "../../src/justiceState.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { useGame, type Screens } from "./game";
import { Button, Chip, ageLabel, base, color as originalColor, gameColor as color, money, translation } from "./ui";

type Option = ReturnType<typeof justiceView>["sections"][number]["actions"][number];

function JusticeChoice({ option, language, saving, onChoose }: {
  option: Option; language: Language; saving: boolean; onChoose: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [target, setTarget] = useState("");
  const expandable = Boolean(option.confirm || option.targets);
  const disabled = saving || Boolean(option.blocked);
  const choose = () => {
    setExpanded(false);
    setTarget("");
    onChoose(option.id + (target ? ":" + target : ""));
  };
  return <View style={styles.choice}>
    <Pressable style={({ pressed }) => [styles.choiceButton, pressed && !disabled && styles.pressed]}
      accessibilityRole="button" accessibilityState={{ disabled, expanded: expandable ? expanded : undefined }}
      disabled={disabled} onPress={() => expandable ? setExpanded(!expanded) : choose()} testID={option.id}>
      <View style={styles.choiceCopy}>
        <Text style={styles.choiceTitle}>{option.label[language]}</Text>
        {option.detail && <Text style={base.muted}>{option.detail[language]}</Text>}
        {option.blocked && <Text style={styles.blocked}>{option.blocked[language]}</Text>}
      </View>
      {option.cost ? <Text style={styles.amount}>{money(option.cost, language)}</Text>
        : <Text style={base.muted}>{expanded ? "⌄" : "›"}</Text>}
    </Pressable>
    {expanded && !option.blocked && <View style={styles.choiceDetails}>
      {option.targets && <>
        <Text style={base.section}>{translation(language, "Избери човек", "Choose a person")}</Text>
        <View style={base.row}>{option.targets.map(person => <Chip key={person.id} selected={target === person.id}
          label={person.label[language]} onPress={() => setTarget(person.id)}/>)}</View>
      </>}
      <Button label={translation(language, "Потвърди", "Confirm")} disabled={saving || Boolean(option.targets && !target)} onPress={choose}/>
      <Button label={translation(language, "Отказ", "Cancel")} secondary onPress={() => setExpanded(false)}/>
    </View>}
  </View>;
}

export function JusticeScreen({ navigation }: NativeStackScreenProps<Screens, "Justice">) {
  const { session, language, saving, updateSession } = useGame();
  const life = session.life;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const view = justiceView(life);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const custody = inCustody(life) && !hasCourtDecision(life) ? life.justice?.custody : undefined;
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  const mustReturn = Boolean(naming || notice || pregnancy?.gestation);
  const payments = [
    { label: t("Глоба по делото", "Court fine"), amount: view.courtFine },
    { label: t("Възстановяване на суми", "Restitution"), amount: view.restitution },
    { label: t("Неплатени съдебни задължения", "Outstanding court payments"), amount: view.owed },
  ].filter(payment => payment.amount > 0);

  async function changeLife(change: (state: GameState) => GameState) {
    const next = change(life);
    if (next === life) return;
    if (!await updateSession(current => current.life === life ? { ...current, life: next } : current)) return;
    if (next.finished || next.lifeSystems.reproduction.naming || next.lifeSystems.reproduction.notice) navigation.goBack();
    else scroll.current?.scrollTo({ y: 0, animated: true });
  }

  return <SafeAreaView style={base.page} edges={["bottom"]}>
    <ScrollView ref={scroll} contentContainerStyle={base.scroll} testID="justice-screen">
      <View style={styles.hero}>
        <Text style={styles.heroTitle} accessibilityRole="header">{view.title[language]}</Text>
        <Text style={styles.heroCash}>{money(life.cash, language)}</Text>
        {view.subtitle && <Text style={styles.heroSub}>{view.subtitle[language]}</Text>}
        {view.status && <Text style={styles.heroSub}>{view.status[language]}</Text>}
        {view.evidence && <Text style={styles.heroSub}>{view.evidence[language]}</Text>}
        {custody && <>
          <View style={styles.progress} accessibilityRole="progressbar"
            accessibilityLabel={t("Изтърпяна част от присъдата", "Sentence served")}
            accessibilityValue={{ min: 0, now: custody.served, max: custody.total }}>
            <View style={[styles.progressFill, { width: custody.served / custody.total * 100 + "%" as `${number}%` }]}/>
          </View>
          <Button testID="serve-year" label={mustReturn ? t("Към дневника", "Go to journal")
            : t("Изтърпи още една година", "Serve one more year")} disabled={saving}
            onPress={() => { if (mustReturn) navigation.goBack(); else void changeLife(current => playYear(current, life.age)); }}/>
        </>}
      </View>
      {(payments.length > 0 || view.terms.length > 0) && <View style={base.card}>
        {payments.map(payment => <View key={payment.label} style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>{payment.label}</Text><Text style={styles.amount}>{money(payment.amount, language)}</Text>
        </View>)}
        {view.terms.map((term, index) => <View key={index} style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>{term.label[language]}</Text><Text style={styles.amount}>{term.remaining[language]}</Text>
        </View>)}
      </View>}
      {view.receipt && <View style={[base.card, styles.receipt]} accessibilityLiveRegion="polite">
        <Text style={base.section}>{view.receipt.title[language]}</Text>
        <Text style={base.body}>{view.receipt.text[language]}</Text>
        {view.receipt.cashDelta !== 0 && <Text style={styles.amount}>
          {view.receipt.cashDelta > 0 ? "+" : ""}{money(view.receipt.cashDelta, language)}
        </Text>}
      </View>}
      {view.sections.map((section, index) => <View key={section.title?.en ?? index} style={base.field}>
        {section.title && <Text style={base.section} accessibilityRole="header">{section.title[language]}</Text>}
        {section.actions.map(option => <JusticeChoice key={option.id + "-" + life.commands.length} option={option}
          language={language} saving={saving} onChoose={id => { void changeLife(current => doJusticeAction(current, id, life.age)); }}/>)}
      </View>)}
      {view.convictions.length > 0 && <View style={base.card}>
        <Text style={base.section} accessibilityRole="header">{t("Съдебно минало", "Criminal record")}</Text>
        {view.convictions.map(record => <View key={record.id} style={styles.record}>
          <Text style={styles.choiceTitle}>{record.label[language]}</Text>
          <Text style={base.muted}>{ageLabel(record.age, language)} · {record.ruling[language]}</Text>
        </View>)}
      </View>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  hero: { borderRadius: 16, padding: 16, backgroundColor: "#3D2B2C", gap: 7 },
  heroTitle: { fontSize: 24, fontWeight: "800", color: originalColor.paper },
  heroCash: { fontWeight: "700", color: "#F1CE9D" },
  heroSub: { fontSize: 15, color: "#F6E3D8" },
  progress: { backgroundColor: "#61484A", height: 7, borderRadius: 7, overflow: "hidden", marginVertical: 6 },
  progressFill: { backgroundColor: "#E19A86", height: "100%" },
  ledgerRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  ledgerLabel: { ...base.body, flex: 1 },
  amount: { color: color.green, fontWeight: "700", fontVariant: ["tabular-nums"] },
  receipt: { borderLeftWidth: 3, borderLeftColor: "#C58B77" },
  choice: { backgroundColor: color.surface, borderRadius: 12, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  choiceButton: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13, minHeight: 50 },
  choiceCopy: { flex: 1, gap: 4 },
  choiceTitle: { color: color.ink, fontWeight: "700", fontSize: 16 },
  choiceDetails: { borderTopWidth: 1, borderColor: color.line, padding: 12, gap: 10 },
  pressed: { backgroundColor: color.lightGreen },
  blocked: { color: color.red, fontSize: 13, fontWeight: "600" },
  record: { borderLeftWidth: 2, borderLeftColor: color.line, paddingLeft: 10, gap: 3 },
});
