import { getEstate, lifeHeirLabel } from "../../src/engine.ts";
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactElement } from "react";
import { Alert, FlatList, Modal, Pressable, StatusBar, StyleSheet, Text, TextInput, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { wardrobeProductFor } from "../../src/premiumStore.ts";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { selectionAsync } from "expo-haptics";
import { assetTitle } from "../../src/assetMenu.ts";
import { getLifeAvatarLook } from "../../src/premiumLooks.ts";
import { activityMoment } from "../../src/activityMoments.ts";
import { cleanFirstName } from "../../src/babyNames.ts";
import { cityWeatherDate } from "../../src/cityLife.ts";
import {
  choose, doAction, doLifeActivity, doMaternityReturn, doPathAction, doPregnancyAction, hasPendingStoryDecision,
  nameNewborns, playYear, skipDecision, type GameState, type Memory,
} from "../../src/engine.ts";
import { maternityPay, maternityStatus, maternityYear } from "../../src/maternity.ts";
import { canEndPregnancy, pregnancyNoticeCopy, pregnancyTurnLabel } from "../../src/pregnancyTimeline.ts";
import { newbornName, newbornSurname, pregnancyStatus, type BirthNaming } from "../../src/reproduction.ts";
import { hasCourtDecision, inCustody } from "../../src/justiceState.ts";
import { careerJournalDecision, childhoodDecision, cityDecision, familyDecision, journalPrompt, weddingDecision } from "../../src/journalDecisions.ts";
import { familyActivityLine, isJournalMilestone, journalLine } from "../../src/journalCopy.ts";
import { presentJournalYear } from "../../src/journalPresentation.ts";
import { quietYear } from "../../src/everydayEvents.ts";
import type { Language } from "../../src/sessionCodec.ts";
import type { CareerDecision } from "../../src/specialCareers.ts";
import { DecisionModal } from "./DecisionModal";
import { JournalDock, JournalProfile, JournalStats } from "./JournalFrame";
import { LifeIcon } from "./LifeIcon";
import { darkJournal, journalColor } from "./journalTheme";
import { type Screens, useGame } from "./game";
import { ageLabel, base, Button, Chip, color, labels, money, town, translation } from "./ui";
import { guidanceAction, yearGuidance } from "../../src/lifeGuidance.ts";
import { lifeRecap, nextLifeAmbition } from "../../src/lifeRecap.ts";
import { healthCareStatus } from "../../src/lifeHealth.ts";
import { openGuidance } from "./AgendaScreen";

type Year = { age: number; entries: Memory[]; balance: number };

function journalYears(life: GameState): Year[] {
  const entriesByAge = new Map<number, Memory[]>();
  let balance = life.cash - life.history.reduce((sum, entry) => sum + entry.cashDelta, 0);
  for (const entry of life.history) {
    const year = entriesByAge.get(entry.age);
    if (year) year.push(entry);
    else entriesByAge.set(entry.age, [entry]);
  }
  if (!entriesByAge.has(life.age)) entriesByAge.set(life.age, []);
  return [...entriesByAge].map(([age, entries]) => {
    balance += entries.reduce((sum, entry) => sum + entry.cashDelta, 0);
    return { age, entries, balance };
  }).reverse();
}

function YearCard({ life, year, language, current, opportunities, onDecision }: {
  life: GameState;
  year: Year;
  language: Language;
  current: boolean;
  opportunities: ReadonlyMap<string, { key: string; label: string; testID: string }>;
  onDecision: (key: string) => void;
}) {
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const { featured, entries, routine } = presentJournalYear(year.entries);
  const budget = year.entries.find(entry => entry.kind === "year");
  const t = (bg: string, en: string) => translation(language, bg, en);
  const yearHeading = darkJournal
    ? t(year.age + (year.age === 1 ? " година" : " години"), "Age " + year.age)
    : ageLabel(year.age, language);

  function renderEntry(entry: Memory, index: number) {
    const key = entry.id + "-" + index;
    const highlighted = current && entry === featured;
    if (entry.decision) return <View key={key} style={!darkJournal && highlighted && styles.featured}>
      <WorkJournalEntry entry={entry} language={language} />
    </View>;

    const result = entry.kind === "choice" || (entry.kind === "action" && entry.id.startsWith("city-life."));
    const opportunity = current ? opportunities.get(entry.id) : undefined;
    const action = opportunity && <JournalButton label={opportunity.label} secondary testID={opportunity.testID}
      onPress={() => onDecision(opportunity.key)} />;
    if (darkJournal) return <TimelineEntry key={key} entry={entry} language={language} life={life}
      highlighted={highlighted && (isJournalMilestone(entry) || result) && year.age > 0} action={action} />;

    return <View key={key} style={[styles.entry, result && styles.outcome, highlighted && styles.featured]}>
      {!result && <Text style={styles.entryTitle}>{entry.title[language]}</Text>}
      {entry.cityEvent && <Text style={journal.muted}>{cityWeatherDate(entry.cityEvent, language)}</Text>}
      <Text style={[journal.body, (result || highlighted) && styles.outcomeText]}>{familyActivityLine(entry, language, life)
        ?? activityMoment(entry, life.seed)?.[language]
        ?? (result ? journalLine(entry, language, life.birthFamily) : entry.text[language])}</Text>
      {action}
      {entry.cashDelta !== 0 && <Text style={[styles.delta, entry.cashDelta < 0 && styles.negative]}>
        {entry.cashDelta > 0 ? "+" : ""}{money(entry.cashDelta, language)}
      </Text>}
    </View>;
  }

  return <View style={darkJournal ? styles.timelineYear : [journal.card, styles.yearCard, current && styles.currentYear]}
    testID={"journal-year-" + year.age}>
    <View style={darkJournal ? styles.timelineYearTitle : styles.yearTitle}>
      <Text accessibilityRole="header" style={darkJournal ? [styles.timelineYearLabel, current && styles.timelineCurrent] : styles.yearLabel}>
        {yearHeading}
      </Text>
      {darkJournal ? <View style={[styles.timelineRule, current && styles.timelineCurrentRule]} />
        : current && <Text style={styles.current}>{t("Тази година", "This year")}</Text>}
    </View>
    {featured && renderEntry(featured, -1)}
    {entries.map((entry, index) => entry === featured ? null : renderEntry(entry, index))}
    {darkJournal && entries.length === 0 && <Text style={[styles.timelineText, styles.timelineDetail]}>{quietYear(life.seed, year.age)[language]}</Text>}
    {routine.length > 0 && <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: updatesOpen }}
        style={[styles.disclosure, darkJournal && styles.timelineDisclosure]} testID={"journal-updates-" + year.age}
        onPress={() => setUpdatesOpen(open => !open)}>
        <Text style={styles.disclosureLabel}>{t("Новини от познатите", "Updates from people you know")} · {routine.length}</Text>
        <DisclosureMark open={updatesOpen} />
      </Pressable>
      {updatesOpen && <View style={styles.routine}>{routine.map(renderEntry)}</View>}
    </>}
    {budget && <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: budgetOpen }}
        style={[styles.disclosure, darkJournal && styles.timelineDisclosure]} onPress={() => setBudgetOpen(open => !open)}>
        <Text style={styles.disclosureLabel}>{t("Годишна равносметка", "Year in review")}</Text>
        <DisclosureMark open={budgetOpen} />
      </Pressable>
      {budgetOpen && <View style={styles.routine}>
        <Text style={journal.muted}>{budget.text[language]}</Text>
        <Text style={journal.muted}>{t("Наличност", "Closing balance")} · {money(year.balance, language)}</Text>
      </View>}
    </>}
  </View>;
}

function DisclosureMark({ open }: { open: boolean }) {
  if (!darkJournal) return <Text style={styles.disclosureMark}>{open ? "−" : "+"}</Text>;
  return <View style={open ? styles.upChevron : styles.downChevron}>
    <LifeIcon name="chevron" size={14} tint={journalColor.muted} />
  </View>;
}

function TimelineEntry({ entry, language, life, highlighted, action }: {
  entry: Memory;
  language: Language;
  life: GameState;
  highlighted: boolean;
  action?: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const original = entry.text[language];
  const line = familyActivityLine(entry, language, life)
    ?? activityMoment(entry, life.seed)?.[language]
    ?? journalLine(entry, language, life.birthFamily);
  const date = entry.cityEvent && cityWeatherDate(entry.cityEvent, language);
  const milestone = isJournalMilestone(entry);
  const showTitle = entry.kind === "choice" || Boolean(date) || line !== original;
  const expandable = showTitle || entry.cashDelta !== 0;
  const content = <Text style={[styles.timelineText, milestone && styles.timelineMilestone]}>{line}</Text>;

  return <View style={[styles.timelineEntry, highlighted && styles.timelineFeatured]}>
    {expandable ? <Pressable style={({ pressed }) => [styles.timelineEntryButton, pressed && styles.pressed]}
      onPress={() => setOpen(value => !value)}
      testID={"journal-entry-" + entry.age + "-" + entry.id} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      {content}
      <DisclosureMark open={open} />
    </Pressable> : content}
    {expandable && open && <View style={styles.timelineEntryDetails}>
      {showTitle && <Text style={styles.timelineDetailTitle}>{entry.title[language]}</Text>}
      {date && <Text style={styles.timelineDetail}>{date}</Text>}
      {line !== original && <Text style={styles.timelineDetail}>{original}</Text>}
      {entry.cashDelta !== 0 && <Text style={[styles.delta, entry.cashDelta < 0 && styles.negative]}>
        {entry.cashDelta > 0 ? "+" : ""}{money(entry.cashDelta, language)}
      </Text>}
    </View>}
    {action}
  </View>;
}

function WorkJournalEntry({ entry, language }: { entry: Memory; language: Language }) {
  const [open, setOpen] = useState(false);
  const decision = entry.decision!;
  const impact = entry.workImpact;
  const signed = (amount: number) => (amount > 0 ? "+" : "") + amount;
  const statLabels = {
    health: translation(language, "Здраве", "Health"), looks: translation(language, "Визия", "Looks"),
    joy: translation(language, "Радост", "Joy"), brains: translation(language, "Ум", "Brains"),
    influence: translation(language, "Влияние", "Influence"),
  };
  return <View style={darkJournal ? styles.timelineEntry : styles.entry}>
    <Pressable style={darkJournal ? styles.timelineEntryButton : styles.workJournalLine}
      accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}>
      {darkJournal ? <>
        <Text style={styles.timelineText}>{entry.text[language]}</Text>
        <DisclosureMark open={open} />
      </> : <Text style={journal.body}>{entry.text[language]} {open ? "▴" : "▾"}</Text>}
    </Pressable>
    {open && <View style={darkJournal ? styles.timelineEntryDetails : styles.workJournalDetail}>
      <Text style={styles.entryTitle}>{entry.title[language]}</Text>
      <Text style={journal.muted}>{decision.situation[language]}</Text>
      <Text style={journal.muted}>{translation(language, "Избрах", "I chose")} · {decision.choice[language]}</Text>
      {impact?.performance ? <Text style={styles.delta}>{translation(language, "Представяне", "Performance")} {signed(impact.performance)}</Text> : null}
      {impact?.relationship && <Text style={[styles.delta, impact.relationship.delta < 0 && styles.negative]}>
        {impact.relationship.name[language]} {signed(impact.relationship.delta)}
      </Text>}
      {impact?.career?.map(effect => <Text style={styles.delta} key={effect.label.en}>{effect.label[language]} {signed(effect.delta)}</Text>)}
      {entry.cashDelta !== 0 && <Text style={[styles.delta, entry.cashDelta < 0 && styles.negative]}>
        {entry.cashDelta > 0 ? "+" : ""}{money(entry.cashDelta, language)}
      </Text>}
      {(Object.keys(statLabels) as (keyof typeof statLabels)[]).map(key => {
        const delta = entry.statsDelta?.[key];
        return delta ? <Text key={key} style={[styles.delta, delta < 0 && styles.negative]}>{statLabels[key]} {signed(delta)}</Text> : null;
      })}
    </View>}
  </View>;
}

function DecisionSound({ decisionKey, life, explicit }: { decisionKey: string; life: GameState; explicit: boolean }) {
  const { revealDecision } = useGame();
  useEffect(() => revealDecision(decisionKey, life, explicit), [decisionKey, explicit, life, revealDecision]);
  return null;
}

function WorkPrompt({ life, decision }: { life: GameState; decision: CareerDecision }) {
  const { language, saving, updateSession } = useGame();
  const chooseWork = (id: string) => {
    void updateSession(current => {
      if (current.life !== life) return current;
      const next = doPathAction(life, id, life.age);
      return next === life ? current : { ...current, life: next };
    });
  };
  const dismiss = decision.dismiss;
  const skip = dismiss ? () => chooseWork(dismiss) : undefined;
  return <DecisionModal decision={careerJournalDecision(decision)} age={life.age} language={language} saving={saving}
    onChoose={chooseWork} onClose={skip} />;
}

function BirthNames({ life, birth }: { life: GameState; birth: BirthNaming }) {
  const { language, saving, updateSession } = useGame();
  const [names, setNames] = useState(() => birth.newborns.map(baby => baby.firstName));
  const [surname, setSurname] = useState(birth.surnames[0]);
  const valid = names.every(name => cleanFirstName(name) !== null);

  return (
    <View style={journal.card}>
      <Text style={journal.section}>{translation(language, "Име на новороденото", "Name the newborn")}</Text>
      {birth.surnames.length > 1 && (
        <View style={base.row}>
          {birth.surnames.map(source => (
            <Chip key={source} selected={surname === source} onPress={() => setSurname(source)}
              label={newbornSurname(birth, source, life.lifeSystems.family.childProfiles[birth.newborns[0].index].gender)[language]} />
          ))}
        </View>
      )}
      {birth.newborns.map(({ index }, order) => {
        const gender = life.lifeSystems.family.childProfiles[index].gender;
        const cleaned = cleanFirstName(names[order]);
        return (
          <View key={index} style={base.field}>
            <TextInput value={names[order]} onChangeText={name => setNames(values => values.map((value, i) => i === order ? name : value))}
              accessibilityLabel={translation(language, "Име на бебе ", "Baby name ") + (order + 1)}
              maxLength={36} autoCapitalize="words" style={journal.input} />
            {cleaned && <Text style={journal.muted}>{newbornName(birth, cleaned, surname, gender)[language]}</Text>}
          </View>
        );
      })}
      <JournalButton label={translation(language, "Запази", "Save")} disabled={saving || !valid}
        onPress={() => { void updateSession(current => {
          const next = nameNewborns(current.life, names, surname, life.age);
          return next === current.life ? current : { ...current, life: next };
        }); }} />
    </View>
  );
}

export function JournalScreen({ navigation, route }: NativeStackScreenProps<Screens, "Journal">) {
  const { session, language, saving, updateSession } = useGame();
  const focused = useIsFocused();
  const archive = route.params?.archive;
  const archived = archive !== undefined;
  const life = archived ? session.album[archive] : session.life;
  const years = useMemo(() => life ? journalYears(life) : [], [life]);
  const look = useMemo(() => life ? getLifeAvatarLook(life) : null, [life]);
  const list = useRef<FlatList<Year>>(null);
  const [explicitPrompt, setExplicitPrompt] = useState<string | null>(null);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const text = labels(language);

  if (!life || !look) return <View style={journal.page} />;

  const age = life.age;
  const recap = life.finished ? lifeRecap(life) : null;
  const ambition = life.finished && !archived ? nextLifeAmbition(life) : null;
  const health = !archived ? healthCareStatus(life) : null;
  const { naming: birth, notice } = life.lifeSystems.reproduction;
  const turn = pregnancyTurnLabel(life);
  const pregnancy = pregnancyStatus(life);
  const pregnancyPrompt = !archived && focused && notice ? pregnancyNoticeCopy(notice) : null;
  const maternity = maternityStatus(life);
  const court = hasCourtDecision(life);
  const confined = inCustody(life);
  const showDecision = !archived && focused && !birth && !notice && !court && !confined;
  const { workDecision, decision, explicit } = showDecision
    ? journalPrompt(life, explicitPrompt)
    : { workDecision: null, decision: null, explicit: false };
  const decisionSoundKey = workDecision?.key ?? decision?.key
    ?? (pregnancyPrompt && notice ? [life.seed, age, notice.kind].join("-") : null);
  const opportunities = new Map<string, { key: string; label: string; testID: string }>();
  if (!archived && !life.finished) {
    const options = [
      { prompt: cityDecision(life), label: t("Виж вариантите", "See options"), testID: "city-opportunity" },
      { prompt: weddingDecision(life), label: t("Покана за сватба", "Wedding invitation"), testID: "wedding-invitation" },
      { prompt: childhoodDecision(life), label: t("Виж вариантите", "See options"), testID: "childhood-opportunity" },
      { prompt: familyDecision(life), label: t("Отговори", "Respond"), testID: "family-opportunity" },
    ];
    for (const { prompt, label, testID } of options) if (prompt) opportunities.set(prompt.id, { key: prompt.key, label, testID });
  }
  const blocked = Boolean(birth || notice || (!turn && hasPendingStoryDecision(life)));

  function changeLife(change: (state: GameState) => GameState) {
    return updateSession(current => {
      if (archived || current.life !== life) return current;
      const next = change(current.life);
      return next === current.life ? current : { ...current, life: next };
    });
  }

  async function advance() {
    if (court && !turn) {
      navigation.navigate("Justice");
      return;
    }
    const next = playYear(life, age);
    if (next === life) return;
    const changed = await changeLife(() => next);
    if (!changed) return;
    void selectionAsync().catch(() => {});
    list.current?.scrollToOffset({ offset: 0, animated: false });
    const { naming, notice, pregnancy } = next.lifeSystems.reproduction;
    if (hasCourtDecision(next) && !naming && !notice && !pregnancy?.gestation) navigation.navigate("Justice");
  }

  function proceedWithPregnancyNotice() {
    void changeLife(current => doPregnancyAction(current, notice?.kind === "test" ? "pregnancy-test" : "pregnancy-read", age));
  }

  function askToEndPregnancy() {
    Alert.alert(t("Прекъсване на бременността", "End the pregnancy"),
      t("Потвърди решението си. След това Play се връща към годишния цикъл.",
        "Confirm your decision. Play then returns to the yearly cycle."), [
        { text: text.cancel, style: "cancel" },
        { text: t("Потвърди", "Confirm"), style: "destructive",
          onPress: () => { void changeLife(current => doPregnancyAction(current, "pregnancy-end", age)); } },
      ]);
  }

  return (
    <SafeAreaView style={journal.page} edges={darkJournal ? [] : ["bottom"]} testID="journal-screen">
      {focused && (darkJournal || !archived) && <StatusBar barStyle="light-content" />}
      <SafeAreaView edges={archived ? [] : ["top"]} style={life.premium?.vip?.theme ? styles.vipBanner : styles.banner}>
        <JournalProfile life={life} language={language} look={look} archived={archived}
          onAppearance={archived || life.finished ? undefined
            : () => navigation.navigate("Premium", { id: wardrobeProductFor(life.avatar?.presentation) })} />
      </SafeAreaView>
      <FlatList ref={list} data={years} keyExtractor={year => String(year.age)} contentContainerStyle={[base.scroll, styles.feed]}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        renderItem={({ item }) => <YearCard life={life} year={item} language={language} current={item.age === age && !life.finished && !archived}
          opportunities={opportunities} onDecision={setExplicitPrompt} />}
        ListHeaderComponent={(
          <View style={styles.journalHeader}>
            {!archived && <View style={darkJournal ? styles.timelineHeader : styles.yearTitle}>
              {darkJournal ? <View style={styles.timelineHeading}>
                <LifeIcon name="journal" size={15} tint={journalColor.accent} />
                <Text style={styles.timelineHeadingText} accessibilityRole="header">{text.journal}</Text>
              </View> : <Text style={styles.journalTitle} accessibilityRole="header">{text.journal}</Text>}
              {!life.finished && (darkJournal
                ? <Pressable style={({ pressed }) => [styles.agendaLink, pressed && styles.pressed]}
                  testID="journal-agenda" accessibilityRole="button"
                  accessibilityLabel={t("Предстоящи", "Upcoming")} onPress={() => navigation.navigate("Agenda")}>
                  <LifeIcon name="agenda" size={14} tint={journalColor.accent} />
                  <Text style={styles.timelineHeadingText}>{t("Предстоящи", "Upcoming")}</Text>
                </Pressable>
                : <JournalButton secondary label={t("Предстоящи", "Upcoming")} testID="journal-agenda" onPress={() => navigation.navigate("Agenda")} />)}
            </View>}
            {!archived && yearGuidance(life).map(entry => <View key={entry.id} style={journal.card} testID={"guidance-" + entry.id}>
              <Text style={journal.section}>{entry.title[language]}</Text>
              <Text style={journal.body}>{entry.detail[language]}</Text>
              <JournalButton secondary label={guidanceAction(entry.destination)[language]} onPress={() => openGuidance(navigation, entry.destination)} />
            </View>)}
            {health?.attention && <View style={journal.card} testID="health-care-alert">
              <Text style={journal.section}>{health.title[language]}</Text>
              <Text style={journal.body}>{health.detail[language]}</Text>
              <JournalButton secondary label={t("Болница", "Hospital")} onPress={() => openGuidance(navigation, "hospital")} />
            </View>}
            {recap && <View style={journal.card} testID="life-ended">
              <Text style={journal.muted}>{t("Епилог", "Epilogue")} · {recap.summary[language]}</Text>
              <Text style={journal.section}>{recap.name[language]}</Text>
              {life.death && recap.end && <Text style={journal.body}>{recap.end.text[language]}</Text>}
              {recap.moments.map(moment => <View style={styles.entry} key={moment.age + "." + moment.id}>
                <Text style={journal.muted}>{ageLabel(moment.age, language)} · {town(moment.city, language)}</Text>
                <Text style={styles.entryTitle}>{moment.title[language]}</Text>
                <Text style={journal.body}>{moment.text[language]}</Text>
              </View>)}
            </View>}
            {ambition && <View style={journal.card}>
              <Text style={journal.section}>{ambition.title[language]}</Text>
              <Text style={journal.body}>{ambition.detail[language]}</Text>
            </View>}
            {life.finished && getEstate(life).literaryRights?.map(work => <View key={work.workId} style={journal.card}>
              <Text style={journal.section}>{t("Наследени авторски права", "Inherited literary rights")} · {work.title}</Text>
              <Text style={journal.body}>{work.shares.map(share => (share.heir === "estate" ? t("Наследство", "Estate")
                : lifeHeirLabel(life, share.heir)[language]) + " " + Math.round(share.fraction * 100) + "%").join(" · ")}</Text>
            </View>)}
            {!archived && pregnancy && <View style={journal.card}>
              <Text style={journal.section}>{pregnancy[language]}</Text>
              {canEndPregnancy(life) && <JournalButton label={t("Прекъсване по желание", "End the pregnancy")} secondary
                disabled={saving} onPress={askToEndPregnancy} />}
            </View>}
            {!archived && maternity && <View style={journal.card}>
              <Text style={journal.section}>{maternity[language]}</Text>
              <Text style={journal.body}>{t("Обезщетение за годината", "Benefit this year")} · {money(maternityPay(life), language)}</Text>
              {maternityYear(life) === 2 && <JournalButton label={life.path?.work.job ? t("Върни се на работа", "Return to work")
                : t("Приключи отпуска", "End maternity leave")} secondary disabled={saving || Boolean(birth || notice)}
                onPress={() => { void changeLife(current => doMaternityReturn(current, age)); }} />}
            </View>}
            {!archived && birth && <BirthNames key={life.seed + "-" + life.age} life={life} birth={birth} />}
          </View>
        )} />
      {decisionSoundKey && <DecisionSound decisionKey={decisionSoundKey} life={life} explicit={explicit} />}
      {workDecision && <WorkPrompt life={life} decision={workDecision}/>}
      <SafeAreaView style={darkJournal && styles.footerBackground} edges={darkJournal ? ["bottom"] : []}>
        {!archived && (life.finished
          ? <View style={styles.finishedDock}><JournalButton label={text.newLife} onPress={() => navigation.replace("NewLife")} /></View>
          : <JournalDock items={[
            { label: age < 18 ? t("Даскало", "Education") : t("Кариера", "Career"), icon: "career", testID: "open-career",
              disabled: !life.path || age < 7 || confined || court, onPress: () => navigation.navigate("Occupation", { section: "career" }) },
            { label: t("Хора", "People"), icon: "people", testID: "open-people", onPress: () => navigation.navigate("People") },
            { label: turn?.[language] ?? (court ? t("Виж делото", "Open case") : text.ageUp), icon: "play", featured: true,
              testID: "advance-year", disabled: saving || blocked, onPress: () => { void advance(); } },
            { label: assetTitle[language], icon: "assets", testID: "assets", onPress: () => navigation.navigate("Assets") },
            { label: t("Още", "More"), icon: "more", testID: "open-more", onPress: () => navigation.navigate("More") },
          ]} />)}
        {darkJournal && <JournalStats stats={life.stats} language={language} />}
      </SafeAreaView>
      {pregnancyPrompt && <Modal transparent animationType="fade" onRequestClose={() => {
        if (!saving && notice?.kind !== "test") proceedWithPregnancyNotice();
      }}>
        <View style={styles.modalShade}>
          <View style={[base.card, styles.modalCard]} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={base.section}>{pregnancyPrompt.title[language]}</Text>
            <Text style={base.body}>{pregnancyPrompt.text[language]}</Text>
            <Button label={pregnancyPrompt.action[language]} style={styles.pregnancyPlay}
              disabled={saving} onPress={proceedWithPregnancyNotice} />
          </View>
        </View>
      </Modal>}
      {decision && <DecisionModal key={decision.key} decision={decision} age={age} language={language} saving={saving}
        onClose={() => { void changeLife(current => skipDecision(current, decision.id, age)); }}
        onChoose={id => { void changeLife(current => decision.kind === "story" ? choose(current, id, age) : doAction(current, id, age)); }}/>}
    </SafeAreaView>
  );
}

function JournalButton({ style, secondary, ...props }: ComponentProps<typeof Button>) {
  return <Button {...props} secondary={secondary} style={[darkJournal && (secondary ? styles.secondaryButton : styles.primaryButton), style]}
    labelStyle={darkJournal ? (secondary ? styles.secondaryLabel : styles.primaryLabel) : undefined} />;
}

const journal = StyleSheet.create({
  page: { ...base.page, backgroundColor: darkJournal ? "#302426" : journalColor.paper },
  card: { ...base.card, backgroundColor: journalColor.card, borderColor: journalColor.rule },
  body: { ...base.body, color: journalColor.ink },
  muted: { ...base.muted, color: journalColor.muted },
  section: { ...base.section, color: journalColor.ink },
  input: { ...base.input, backgroundColor: darkJournal ? journalColor.raised : color.surface, color: journalColor.ink, borderColor: journalColor.rule },
});

const styles = StyleSheet.create({
  banner: { backgroundColor: journalColor.banner },
  footerBackground: { backgroundColor: "#1B1619" },
  primaryButton: { backgroundColor: journalColor.play },
  primaryLabel: { color: "#352024" },
  secondaryButton: { backgroundColor: journalColor.raised, borderColor: journalColor.rule },
  secondaryLabel: { color: journalColor.ink },
  vipBanner: { backgroundColor: "#352E49" },
  feed: { paddingHorizontal: 13, paddingTop: darkJournal ? 7 : 13, gap: 12 },
  journalHeader: { gap: 12 },
  journalTitle: { ...base.heading, color: journalColor.ink, fontSize: 24 },
  timelineHeader: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  timelineHeading: { flexDirection: "row", alignItems: "center", gap: 7 },
  timelineHeadingText: { color: journalColor.muted, fontSize: 13, fontWeight: "700" },
  agendaLink: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 34, paddingHorizontal: 3 },
  pressed: { opacity: 0.72 },
  pregnancyPlay: { backgroundColor: "#7B3656" },
  modalShade: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20, backgroundColor: "#231924B3" },
  modalCard: { width: "100%", maxWidth: 450 },
  yearCard: { padding: 12, gap: 12 },
  currentYear: { borderColor: darkJournal ? "#745649" : "#C9B384" },
  yearTitle: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 5 },
  yearLabel: { ...base.section, color: journalColor.ink, fontSize: 18 },
  current: { color: darkJournal ? journalColor.accent : "#725023", fontSize: 12, fontWeight: "800" },
  timelineYear: { gap: 5 },
  timelineYearTitle: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 3 },
  timelineYearLabel: { color: "#ECC8A5", fontFamily: "Georgia", fontSize: 16, fontWeight: "700", flexShrink: 1 },
  timelineCurrent: { color: journalColor.play },
  timelineRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: journalColor.rule },
  timelineCurrentRule: { backgroundColor: "#A26F59" },
  timelineEntry: { gap: 5 },
  timelineEntryButton: { flexDirection: "row", alignItems: "flex-start", gap: 8, minHeight: 24, paddingVertical: 2 },
  timelineText: { flexShrink: 1, flexGrow: 1, color: "#DDD0C8", fontSize: 14, lineHeight: 19 },
  timelineMilestone: { color: journalColor.ink, fontWeight: "700" },
  timelineFeatured: { backgroundColor: "#D3B88A14", borderLeftColor: "#A26F59", borderLeftWidth: 2,
    paddingHorizontal: 7, paddingVertical: 4, borderRadius: 4 },
  timelineEntryDetails: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: journalColor.rule, paddingLeft: 8, gap: 3 },
  timelineDetailTitle: { color: journalColor.ink, fontSize: 13, lineHeight: 18, fontWeight: "600" },
  timelineDetail: { color: journalColor.muted, fontSize: 12, lineHeight: 17 },
  timelineDisclosure: { minHeight: 30, paddingVertical: 4 },
  downChevron: { transform: [{ rotate: "90deg" }], marginTop: 2 },
  upChevron: { transform: [{ rotate: "-90deg" }], marginTop: 2 },
  entry: { borderLeftWidth: 2, borderLeftColor: journalColor.raised, paddingLeft: 9, gap: 3 },
  entryTitle: { fontSize: 15, fontWeight: "800", color: journalColor.ink },
  featured: { borderLeftWidth: 3, borderLeftColor: darkJournal ? journalColor.accent : "#C99C59",
    backgroundColor: darkJournal ? "#433035" : "#F4EAD6", borderRadius: 9, padding: 10 },
  workJournalLine: { minHeight: 44, justifyContent: "center" },
  workJournalDetail: { padding: 9, backgroundColor: journalColor.raised, borderRadius: 8, gap: 4 },
  outcome: { borderLeftColor: darkJournal ? journalColor.gain : "#5A947F" },
  outcomeText: { fontWeight: "700" },
  delta: { color: journalColor.gain, fontSize: 13, fontWeight: "700" },
  negative: { color: journalColor.loss },
  disclosure: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: journalColor.rule },
  disclosureLabel: { ...base.muted, color: journalColor.muted, fontWeight: "700", flex: 1 },
  disclosureMark: { color: journalColor.accent, fontSize: 20, fontWeight: "600", paddingHorizontal: 4 },
  routine: { gap: 8 },
  finishedDock: { width: "100%", maxWidth: 580, alignSelf: "center", paddingHorizontal: 14, paddingVertical: 8 },
});
