import { useRef, useState, type ComponentRef } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { doJusticeAction, playYear, type GameState, type Memory } from "../../src/engine.ts";
import { justiceView } from "../../src/justice.ts";
import { hasCourtDecision, inCustody } from "../../src/justiceState.ts";
import { statsChange } from "../../src/lifeStats.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { useGame, type Screens } from "./game";
import { OutcomeDetails } from "./ActionOutcomeSheet";
import { GameSheet, SceneArt, SheetOption, SheetText, type SheetTone } from "./GameSheet";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { LifeMenuRow } from "./LifeMenuRow";
import { editorialSerif, Button, ageLabel, base, gameColor as color, money, town, translation } from "./ui";

type Option = ReturnType<typeof justiceView>["sections"][number]["actions"][number];
type Target = NonNullable<Option["targets"]>[number];
type Receipt = { entry: Memory; note: string };

const actionLook: Record<string, { icon: LifeIconName; tone: SheetTone }> = {
  "lie": { icon: "people", tone: "plum" },
  "offence.shoplift": { icon: "store", tone: "gold" },
  "offence.theft": { icon: "assets", tone: "gold" },
  "offence.fraud": { icon: "bank", tone: "blue" },
  "offence.murder": { icon: "justice", tone: "coral" },
  "defense": { icon: "people", tone: "blue" },
  "trial": { icon: "justice", tone: "blue" },
  "agreement": { icon: "pencil", tone: "gold" },
  "accept": { icon: "check", tone: "jade" },
  "appeal": { icon: "pencil", tone: "blue" },
  "prison.visit": { icon: "people", tone: "plum" },
  "prison.study": { icon: "book", tone: "blue" },
  "prison.work": { icon: "career", tone: "gold" },
  "prison.parole": { icon: "home", tone: "jade" },
};

function lookFor(option: Option) {
  return actionLook[option.id] ?? (option.id.startsWith("counsel.")
    ? { icon: "people", tone: "blue" } as const
    : { icon: "justice", tone: "gold" } as const);
}

function CaseProgress({ stage, language }: {
  stage: NonNullable<NonNullable<GameState["justice"]>["case"]>["stage"]; language: Language;
}) {
  const t = (bg: string, en: string) => translation(language, bg, en);
  const steps = [
    { label: t("Разследване", "Inquiry"), active: stage === "investigation" },
    { label: t("Защита", "Defense"), active: stage === "arrest" || stage === "defense" },
    { label: t("Заседание", "Hearing"), active: stage === "hearing" },
    { label: t("Решение", "Ruling"), active: stage === "verdict" },
  ];
  const current = steps.findIndex(step => step.active);
  return <View style={styles.steps} accessibilityRole="progressbar"
    accessibilityLabel={t("Етап на делото", "Case stage")} accessibilityValue={{ text: steps[current].label }}>
    {steps.map(({ label, active }, index) => <View key={label} style={styles.step}>
      <View style={[styles.stepRule, index <= current && styles.stepComplete]} />
      <Text style={[styles.stepLabel, active && styles.stepActive]}>{label}</Text>
    </View>)}
  </View>;
}

export function JusticeScreen({ navigation }: NativeStackScreenProps<Screens, "Justice">) {
  const { session: { life }, language, saving, updateSession } = useGame();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [picked, setPicked] = useState<Option | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const view = justiceView(life);
  const trial = life.justice?.case;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const custody = inCustody(life) && !hasCourtDecision(life) ? life.justice?.custody : undefined;
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  const mustReturn = Boolean(naming || notice || pregnancy?.gestation);
  const payments = [
    { label: t("Глоба по делото", "Court fine"), amount: view.courtFine },
    { label: t("Възстановяване на суми", "Restitution"), amount: view.restitution },
    { label: t("Неплатени съдебни задължения", "Outstanding court payments"), amount: view.owed },
  ].filter(payment => payment.amount > 0);
  const clearSheet = () => { setPicked(null); setTarget(null); setReceipt(null); };
  const art = picked ? lookFor(picked) : { icon: "justice", tone: "gold" } as const;
  const sections = trial?.stage === "investigation" && !custody
    ? view.sections.filter(section => !section.actions.some(option => option.id.startsWith("offence."))) : view.sections;

  async function changeLife(change: (state: GameState) => GameState) {
    const next = change(life);
    if (next === life) return;
    let committed = false;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      committed = true;
      return { ...current, life: next };
    });
    if (!saved || !committed) return;
    clearSheet();
    if (next.finished) {
      navigation.popTo("Journal");
      return;
    }
    if (next.lifeSystems.reproduction.naming || next.lifeSystems.reproduction.notice) {
      navigation.goBack();
      return;
    }
    const outcomes = next.history.slice(life.history.length).filter(entry => entry.id.startsWith("justice-"));
    const first = outcomes[0];
    if (first) setReceipt({
      entry: { ...first, cashDelta: next.cash - life.cash, statsDelta: statsChange(life.stats, next.stats) },
      note: outcomes.map(entry => entry.text[language]).join("\n\n"),
    });
    scroll.current?.scrollTo({ y: 0, animated: true });
  }

  function run(option: Option, person?: string) {
    const id = option.id + (person ? ":" + person : "");
    void changeLife(current => doJusticeAction(current, id, life.age));
  }

  return <SafeAreaView style={base.page} edges={["bottom"]}>
    <ScrollView ref={scroll} contentContainerStyle={base.scroll} testID="justice-screen">
      <View style={styles.hero}>
        <SceneArt scene="city" backdrop="#302727" />
        <View style={styles.emblem}><LifeIcon name="justice" tint="#F4CE93" size={23} /></View>
        <Text style={styles.heroMeta}>{town(life.city, language)}</Text>
        <Text style={styles.heroTitle} accessibilityRole="header">{view.title[language]}</Text>
        {view.subtitle && <Text style={styles.heroDetail}>{view.subtitle[language]}</Text>}
        {trial ? <CaseProgress stage={trial.stage} language={language} />
          : !custody && <Text style={styles.heroDetail}>{t("Няма отворено дело.", "No open case.")}</Text>}
        {view.status && <Text style={styles.heroDetail}>{view.status[language]}</Text>}
        {view.evidence && <Text style={styles.heroDetail}>{view.evidence[language]}</Text>}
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
        <Text style={base.section} accessibilityRole="header">{t("Задължения и срокове", "Payments and terms")}</Text>
        {payments.map(payment => <View key={payment.label} style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>{payment.label}</Text><Text style={styles.amount}>{money(payment.amount, language)}</Text>
        </View>)}
        {view.terms.map((term, index) => <View key={term.label.en + index} style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>{term.label[language]}</Text><Text style={styles.amount}>{term.remaining[language]}</Text>
        </View>)}
      </View>}
      {sections.map((section, index) => <View key={section.title?.en ?? index} style={styles.section}>
        {section.title && <Text style={styles.sectionTitle} accessibilityRole="header">{section.title[language]}</Text>}
        {section.actions.map(option => <LifeMenuRow key={option.id} title={option.label[language]} {...lookFor(option)}
          detail={option.blocked?.[language] ?? (option.cost ? money(option.cost, language) : option.detail?.[language])}
          disabled={saving || Boolean(option.blocked)} testID={option.id} onPress={() => {
            if (option.confirm || option.targets || option.cost) { setPicked(option); setTarget(null); }
            else run(option);
          }} />)}
      </View>)}
      {view.convictions.length > 0 && <View style={base.card} testID="justice-record">
        <Text style={base.section} accessibilityRole="header">{t("Съдебно минало", "Criminal record")}</Text>
        {view.convictions.map(record => <View key={record.id} style={styles.record}>
          <Text style={base.section}>{record.label[language]}</Text>
          <Text style={base.muted}>{ageLabel(record.age, language)} · {record.ruling[language]}</Text>
        </View>)}
      </View>}
      {view.receipt && <View style={base.card} testID="justice-latest-entry">
        <Text style={base.section} accessibilityRole="header">{view.receipt.title[language]}</Text>
        <Text style={base.body}>{view.receipt.text[language]}</Text>
      </View>}
    </ScrollView>
    {(receipt || picked) && <GameSheet title={receipt ? receipt.entry.title[language] : picked!.label[language]}
      meta={receipt ? t("Последици", "Outcome") : view.title[language]}
      {...art} scene="city" saving={saving} onClose={clearSheet} closeLabel={t("Затвори", "Close")}
      testID={receipt ? "justice-outcome" : "justice-decision"}>
      {receipt ? <OutcomeDetails {...receipt} language={language} onClose={clearSheet} tone={art.tone} /> : picked && <>
        {picked.detail && <SheetText>{picked.detail[language]}</SheetText>}
        {picked.targets && !target ? picked.targets.map(person => <SheetOption key={person.id}
          icon="account" tone={art.tone} label={person.label[language]} onPress={() => setTarget(person)}
          disabled={saving} testID={"justice-person-" + person.id} />) : <>
          {target && <SheetText>{target.label[language]}</SheetText>}
          {picked.id === "offence.murder" && <SheetText>{t(
            "Това решение може да промени живота на персонажа необратимо. Възможни са разследване, дело и присъда.",
            "This choice can change the character’s life permanently. An investigation, a hearing and a sentence can follow.",
          )}</SheetText>}
          <SheetOption label={t("Потвърди решението", "Confirm the choice")} icon="check" primary tone={art.tone}
            detail={picked.cost ? money(picked.cost, language) : undefined}
            testID="confirm-justice-action" disabled={saving} onPress={() => run(picked, target?.id)} />
          {target && <SheetOption label={t("Избери друг персонаж", "Choose another character")} icon="people" tone={art.tone}
            disabled={saving} onPress={() => setTarget(null)} />}
        </>}
      </>}
    </GameSheet>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  hero: { borderRadius: 19, padding: 16, minHeight: 150, backgroundColor: "#302727", borderWidth: 1,
    borderColor: "#664F47", overflow: "hidden", gap: 7 },
  emblem: { width: 39, height: 39, borderRadius: 11, backgroundColor: "#443024",
    alignItems: "center", justifyContent: "center", marginBottom: 4 },
  heroTitle: { fontFamily: editorialSerif, fontSize: 26, fontWeight: "700", color: "#F9EEDF" },
  heroMeta: { color: "#F4CE93", fontWeight: "700", fontSize: 12 },
  heroDetail: { fontSize: 14, lineHeight: 20, color: "#F3DDD1" },
  steps: { flexDirection: "row", gap: 7, marginVertical: 5 },
  step: { flex: 1, gap: 6 },
  stepRule: { height: 3, borderRadius: 3, backgroundColor: "#775954" },
  stepComplete: { backgroundColor: "#F0C791" },
  stepLabel: { fontSize: 11, color: "#DDC7BC" },
  stepActive: { color: "#FFE1AE", fontWeight: "700" },
  progress: { backgroundColor: "#61484A", height: 7, borderRadius: 7, overflow: "hidden", marginVertical: 6 },
  progressFill: { backgroundColor: "#E19A86", height: "100%" },
  ledgerRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  ledgerLabel: { ...base.body, flex: 1 },
  amount: { color: color.green, fontWeight: "700", fontVariant: ["tabular-nums"] },
  section: { gap: 7 },
  sectionTitle: { ...base.section, fontFamily: editorialSerif, marginTop: 4 },
  record: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.line, paddingTop: 7, gap: 3 },
});
