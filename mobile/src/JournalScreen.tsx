import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactElement } from "react";
import { FlatList, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { wardrobeProductFor } from "../../src/premiumStore.ts";
import { premiumWork } from "../../src/premiumCareers.ts";
import { PremiumCareerJournal, usePremiumCareerAction } from "./PremiumCareer";
import { rewindBirthday, rewindLabel, rewindLife, rewindNotice } from "../../src/premiumLives.ts";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { selectionAsync } from "expo-haptics";
import { lifeNavigationCopy } from "../../src/activityNavigation.ts";
import { getLifeAvatarLook } from "../../src/premiumLooks.ts";
import { activityMoment } from "../../src/activityMoments.ts";
import { cleanFirstName } from "../../src/babyNames.ts";
import { cityEventDate } from "../../src/cityLife.ts";
import {
  choose, doAction, doLifeActivity, doMaternityReturn, doPathAction, doPregnancyAction, hasPendingStoryDecision,
  nameNewborns, playYear, skipDecision, type GameState, type LifeActivityOption, type Memory,
} from "../../src/engine.ts";
import { maternityPay, maternityStatus, maternityYear } from "../../src/maternity.ts";
import { canEndPregnancy, pregnancyNoticeCopy, pregnancyProgress, pregnancyTurnLabel } from "../../src/pregnancyTimeline.ts";
import { newbornName, newbornSurname, pregnancyStatus, type BirthNaming } from "../../src/reproduction.ts";
import { hasCourtDecision, inCustody } from "../../src/justiceState.ts";
import { careerJournalDecision, childhoodDecision, cityDecision, familyDecision, journalPrompt, weddingDecision, type JournalDecision } from "../../src/journalDecisions.ts";
import { farewellOptions, recentContactLosses } from "../../src/lifeLoss.ts";
import { getAvatarLook } from "../../src/avatar.ts";
import { familyActivityLine, isJournalMilestone, journalLine } from "../../src/journalCopy.ts";
import { journalSceneHeading, presentJournalYear } from "../../src/journalPresentation.ts";
import { guestSceneLabel } from "../../src/guestEvents.ts";
import { contactNewsCopy } from "../../src/contactNewsCopy.ts";
import { nationalBulletins } from "../../src/nationalNews.ts";
import { quietYear } from "../../src/everydayEvents.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { DecisionModal } from "./DecisionModal";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { JournalDock, JournalProfile, JournalStats } from "./JournalFrame";
import { LifeIcon } from "./LifeIcon";
import { Avatar } from "./Avatar";
import { darkJournal, journalColor } from "./journalTheme";
import { type Screens, useGame } from "./game";
import { editorialSerif, ageLabel, base, Button, Chip, color, labels, money, translation } from "./ui";
import { guidanceAction, journalGuidance } from "../../src/lifeGuidance.ts";
import { healthCareStatus } from "../../src/lifeHealth.ts";
import { sexualHealthFollowUp } from "../../src/lifeCare.ts";
import { vampireFamilyLetter } from "../../src/premiumVampire.ts";
import { nightStatus } from "../../src/nightLife.ts";
import { NightRow, useNightActivity } from "./NightLifeScreen";
import { personAvatarTraits, type PeopleId } from "../../src/peopleIdentity.ts";
import { continueAsHeir, heirsForSuccession } from "../../src/succession.ts";
import { openGuidance } from "./guidanceNavigation";
import { adoptionOfferFor } from "./adoptionOffer";
import { LifeEpilogue, SuccessionPicker, successionLabel } from "./LifeEpilogue";
import { RewardedRestRow } from "./RewardedRestRow";
import { memorialColor } from "./DeathMemorial";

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
  return [...entriesByAge].sort(([first], [second]) => first - second).map(([age, entries]) => {
    balance += entries.reduce((sum, entry) => sum + entry.cashDelta, 0);
    return { age, entries, balance };
  }).reverse();
}

function YearCard({ life, year, language, current, opportunities, onDecision, onAdoption, visibleNotices }: {
  life: GameState;
  year: Year;
  language: Language;
  current: boolean;
  opportunities: ReadonlyMap<string, { key: string; label: string; testID: string }>;
  onDecision: (key: string) => void;
  onAdoption?: () => void;
  visibleNotices: ReadonlySet<string>;
}) {
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const { featured, entries, routine } = presentJournalYear(year.entries.filter(entry => !visibleNotices.has(entry.id)),
    current ? new Set(opportunities.keys()) : undefined);
  const budget = year.entries.find(entry => entry.kind === "year");
  const bulletins = nationalBulletins(life.seed, year.age, current);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const yearHeading = darkJournal
    ? t(year.age + (year.age === 1 ? " година" : " години"), "Age " + year.age)
    : ageLabel(year.age, language);

  function renderEntry(entry: Memory, index: number) {
    const key = entry.id + "-" + index;
    const highlighted = current && entry === featured && year.age > 0;
    if (entry.decision) return <WorkJournalEntry key={key} entry={entry} language={language} />;

    const result = entry.kind === "choice" || (entry.kind === "action" && entry.id.startsWith("city-life."));
    const opportunity = current ? opportunities.get(entry.id) : undefined;
    const action = entry.id === "adoption-offer" && current && onAdoption
      ? <JournalButton label={t("Виж предложението за осиновяване", "Review the adoption match")}
          secondary testID="journal-adoption-offer" onPress={onAdoption} />
      : opportunity && <JournalButton label={opportunity.label} secondary testID={opportunity.testID}
          onPress={() => onDecision(opportunity.key)} />;
    if (darkJournal) return <TimelineEntry key={key} entry={entry} language={language} life={life} highlighted={highlighted} action={action} />;

    const date = entry.cityEvent && cityEventDate(entry.cityEvent)?.[language];
    return <View key={key} style={[styles.entry, result && styles.outcome]}>
      {!result && <Text style={styles.entryTitle}>{entry.title[language]}</Text>}
      {date && <Text style={styles.timelineCaption}>{date}</Text>}
      <Text style={[journal.body, result && styles.outcomeText]}>{contactNewsCopy(life, entry)?.[language]
        ?? familyActivityLine(entry, language, life)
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
      {darkJournal ? <>
        <View style={[styles.timelineRule, current && styles.timelineCurrentRule]} />
        {current && <JournalStitch />}
      </> : current && <Text style={styles.current}>{t("Тази година", "This year")}</Text>}
    </View>
    {entries.map(renderEntry)}
    {darkJournal && entries.length === 0 && <Text style={[styles.timelineText, styles.timelineDetail]}>{quietYear(life.seed, year.age)[language]}</Text>}
    {bulletins.length > 0 && <View style={styles.bulletin} testID={"national-news-" + year.age}>
      <View style={styles.bulletinTop}>
        <Text accessibilityRole="header" style={styles.bulletinLabel}>{t("Национални новини", "National news")}</Text>
        <View style={styles.bulletinRule} />
      </View>
      {bulletins.map(bulletin => <View key={bulletin.id}>
        <Text style={styles.bulletinHeadline}>{bulletin.headline[language]}</Text>
        <Text style={styles.bulletinCategory}>{bulletin.category[language]}</Text>
      </View>)}
    </View>}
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

function JournalStitch() {
  return <View style={styles.stitch} pointerEvents="none" accessible={false}>
    <View style={[styles.stitchThread, { top: 0, left: 0 }]} />
    <View style={[styles.stitchThread, { top: 0, right: 0 }]} />
    <View style={[styles.stitchThread, { bottom: 0, left: 0 }]} />
    <View style={[styles.stitchThread, { bottom: 0, right: 0 }]} />
    <View style={styles.stitchCenter} />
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
  const qualified = contactNewsCopy(life, entry)?.[language];
  const original = qualified ?? entry.text[language];
  const line = qualified ?? familyActivityLine(entry, language, life)
    ?? activityMoment(entry, life.seed)?.[language]
    ?? journalLine(entry, language, life.birthFamily);
  const heading = journalSceneHeading(entry, highlighted)?.[language];
  const date = entry.cityEvent && cityEventDate(entry.cityEvent)?.[language];
  const guest = entry.cityEvent?.id.startsWith("guest-");
  const milestone = isJournalMilestone(entry);
  const showTitle = !heading && (entry.kind === "choice" || line !== original);
  const expandable = showTitle || line !== original || entry.cashDelta !== 0;
  const content = <Text style={[styles.timelineText, highlighted && styles.timelineFeaturedText, milestone && styles.timelineMilestone]}>{line}</Text>;

  return <View style={styles.timelineEntry}>
    {heading && <View style={styles.timelineScene}>
      <Text accessibilityRole="header" style={styles.timelineSceneTitle}>{heading}</Text>
      {date && <Text style={styles.timelineCaption}>{date}</Text>}
      {guest && <Text style={styles.timelineCaption}>{guestSceneLabel[language]}</Text>}
    </View>}
    {expandable ? <Pressable style={({ pressed }) => [styles.timelineEntryButton, pressed && styles.pressed]}
      onPress={() => setOpen(value => !value)}
      testID={"journal-entry-" + entry.age + "-" + entry.id} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      {content}
      <DisclosureMark open={open} />
    </Pressable> : content}
    {expandable && open && <View style={styles.timelineEntryDetails}>
      <View style={styles.timelineNoteRule} />
      {showTitle && <Text style={styles.timelineDetailTitle}>{entry.title[language]}</Text>}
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
  const { ads, session, language, premiumOwned, saving, updateSession } = useGame();
  const nightActivity = useNightActivity();
  const focused = useIsFocused();
  const premiumAction = usePremiumCareerAction();
  const archive = route.params?.archive;
  const archived = archive !== undefined;
  const life = archived ? session.album[archive] : session.life;
  const years = useMemo(() => life ? journalYears(life) : [], [life]);
  const look = useMemo(() => life ? getLifeAvatarLook(life) : null, [life]);
  const heirs = useMemo(() => life && !archived ? heirsForSuccession(life) : [], [life, archived]);
  const list = useRef<FlatList<Year>>(null);
  const [explicitPrompt, setExplicitPrompt] = useState<string | null>(null);
  const [farewellPlan, setFarewellPlan] = useState<string | null>(null);
  const [readingFinishedLife, setReadingFinishedLife] = useState<GameState | null>(null);
  const [successionTarget, setSuccessionTarget] = useState<GameState | null>(null);
  const [rewindTarget, setRewindTarget] = useState<GameState | null>(null);
  const [confirmPregnancyEnd, setConfirmPregnancyEnd] = useState(false);
  const [decisionReceipt, setDecisionReceipt] = useState<{ decision: JournalDecision; entry: Memory } | null>(null);
  const [submittedDecision, setSubmittedDecision] = useState<JournalDecision | null>(null);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const text = labels(language);

  if (!life || !look) return <View style={journal.page} />;

  const age = life.age;
  const showEpilogue = darkJournal && life.finished && readingFinishedLife !== life;
  const showMemorial = showEpilogue && Boolean(life.death);
  const rewindAge = archived ? undefined : rewindBirthday(life, premiumOwned);
  const showRewind = focused && rewindTarget === life && rewindAge !== undefined;
  const health = !archived && !life.finished ? healthCareStatus(life) : null;
  const sexualHealth = archived ? undefined : sexualHealthFollowUp(life);
  const letter = archived ? undefined : vampireFamilyLetter(life);
  const night = !archived && nightActivity.owned ? nightStatus(life) : null;
  const { naming: birth, notice } = life.lifeSystems.reproduction;
  const turn = pregnancyTurnLabel(life);
  const urgent = health?.urgent === true;
  const pregnancy = pregnancyStatus(life);
  const progress = pregnancyProgress(life);
  const losses = archived ? [] : recentContactLosses(life);
  const visibleNotices = new Set(losses.map(loss => loss.id));
  const pregnancyPrompt = !archived && focused && notice && !decisionReceipt && !submittedDecision ? pregnancyNoticeCopy(notice) : null;
  const maternity = maternityStatus(life);
  const court = hasCourtDecision(life);
  const confined = inCustody(life);
  const showDecision = !archived && focused && !life.finished && !birth && !notice && !court && !confined && !urgent && !decisionReceipt && !submittedDecision && !showRewind && !premiumAction.active;
  const { workDecision, decision, explicit } = showDecision
    ? journalPrompt(life, explicitPrompt)
    : { workDecision: null, decision: null, explicit: false };
  const openDecision = focused && !life.finished
    ? decisionReceipt?.decision ?? submittedDecision ?? (workDecision ? careerJournalDecision(workDecision) : decision) : null;
  const dismissWork = workDecision?.dismiss;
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
  const blocked = Boolean(birth || notice || (!turn && !urgent && hasPendingStoryDecision(life)));
  const hospitalTurn = urgent && !turn && !court && !birth && !notice;
  const adoptionOffer = !archived && !life.finished && adoptionOfferFor(life);
  const openAdoption = () => openGuidance(navigation, "adoption");
  const epilogue = life.finished ? <LifeEpilogue life={life} language={language} saving={saving}
    onJournal={darkJournal ? () => setReadingFinishedLife(life) : undefined}
    onTree={() => navigation.navigate("FamilyTree", { archive })}
    hasEligibleHeir={heirs.length > 0}
    onRewind={rewindAge !== undefined ? () => setRewindTarget(life) : undefined}
    onAlbum={archived ? undefined : () => navigation.navigate("Album")} /> : null;

  async function confirmRewind() {
    let rewound = false;
    const saved = await updateSession(current => {
      if (archived || current.life !== rewindTarget) return current;
      const next = rewindLife(current, premiumOwned);
      rewound = next !== current;
      return next;
    }, false);
    if (!saved || !rewound) return;
    setRewindTarget(null);
    setReadingFinishedLife(null);
    setExplicitPrompt(null);
    setDecisionReceipt(null);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }

  async function startAsHeir(id: PeopleId) {
    let started = false;
    const saved = await updateSession(current => {
      if (archived || current.life !== life) return current;
      const next = continueAsHeir(current, id);
      started = next !== current;
      return next;
    }, false);
    if (saved && started) {
      setSuccessionTarget(null);
      navigation.replace("Journal");
    }
  }

  function changeLife(change: (state: GameState) => GameState) {
    return updateSession(current => {
      if (archived || current.life !== life) return current;
      const next = change(current.life);
      return next === current.life ? current : { ...current, life: next };
    });
  }

  async function resolveDecision(prompt: JournalDecision, id: string, showOutcome: boolean) {
    if (showOutcome) setSubmittedDecision(prompt);
    let response: Memory | undefined;
    const saved = await changeLife(current => {
      const next = prompt.kind === "work" ? doPathAction(current, id, age)
        : prompt.kind === "story" ? choose(current, id, age) : doAction(current, id, age);
      if (showOutcome && next.history.length > current.history.length) response = next.history.at(-1);
      return next;
    });
    if (saved && response) setDecisionReceipt({ decision: prompt, entry: response });
    setSubmittedDecision(null);
  }

  async function advance() {
    if (court && !turn) {
      navigation.navigate("Justice");
      return;
    }
    if (hospitalTurn) {
      openGuidance(navigation, "hospital");
      return;
    }
    const next = playYear(life, age);
    if (next === life) return;
    let committed = false;
    const saved = await changeLife(() => {
      committed = true;
      return next;
    });
    if (!saved || !committed || next.finished) return;
    void selectionAsync().catch(() => {});
    list.current?.scrollToOffset({ offset: 0, animated: false });
    const { naming, notice, pregnancy } = next.lifeSystems.reproduction;
    if (hasCourtDecision(next) && !naming && !notice && !pregnancy?.gestation) navigation.navigate("Justice");
    else if (navigation.isFocused()) ads.afterBirthday(life, next);
  }

  function proceedWithPregnancyNotice() {
    void changeLife(current => doPregnancyAction(current, notice?.kind === "test" ? "pregnancy-test" : "pregnancy-read", age));
  }

  return (
    <SafeAreaView style={[journal.page, darkJournal && life.premium?.vip?.theme && styles.vipJournal,
      showMemorial && styles.memorialBackground]} edges={darkJournal ? [] : ["bottom"]} testID="journal-screen">
      {focused && (darkJournal || !archived) && <StatusBar barStyle="light-content" />}
      <SafeAreaView edges={archived ? [] : ["top"]}
        style={showMemorial ? styles.memorialBackground : life.premium?.vip?.theme ? styles.vipBanner : styles.banner}>
        {!showEpilogue && <JournalProfile life={life} language={language} look={look} archived={archived}
          onAppearance={archived || life.finished ? undefined
            : () => navigation.navigate("Premium", { id: wardrobeProductFor(life.avatar?.presentation) })}
          onStore={!archived && !life.finished ? () => navigation.navigate("Store") : undefined}
          onRewind={!life.finished && rewindAge !== undefined ? () => setRewindTarget(life) : undefined} saving={saving} />}
      </SafeAreaView>
      {showEpilogue ? <ScrollView contentContainerStyle={base.scroll}>{epilogue}</ScrollView> : <>
      {darkJournal && (!archived || life.finished) && <View style={styles.timelineHeader}>
        <View style={styles.timelineHeading}>
          <LifeIcon name="journal" size={15} tint={journalColor.accent} />
          <Text style={styles.timelineHeadingText} accessibilityRole="header">{text.journal}</Text>
        </View>
        {life.finished && <Pressable style={({ pressed }) => [styles.epilogueLink, pressed && styles.pressed]}
          testID="journal-epilogue" accessibilityRole="button" onPress={() => setReadingFinishedLife(null)}>
          <LifeIcon name="journal" size={14} tint={journalColor.accent} />
          <Text style={styles.timelineHeadingText}>{t("Епилог", "Epilogue")}</Text>
        </Pressable>}
      </View>}
      <FlatList ref={list} data={years} inverted={darkJournal} keyExtractor={year => String(year.age)}
        contentContainerStyle={[base.scroll, styles.feed, darkJournal && styles.chronological]}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        renderItem={({ item }) => <YearCard life={life} year={item} language={language} current={item.age === age && !life.finished && !archived}
          opportunities={opportunities} onDecision={setExplicitPrompt} onAdoption={adoptionOffer ? openAdoption : undefined}
          visibleNotices={visibleNotices} />}
        ListHeaderComponent={(
          <View style={styles.journalHeader}>
            {!darkJournal && !archived && <View style={styles.yearTitle}>
              <Text style={styles.journalTitle} accessibilityRole="header">{text.journal}</Text>
            </View>}
            {losses.map(loss => {
              const { memorial, person, name, relationship } = loss.deathNotice;
              const { plans, attendance } = farewellOptions(life, loss);
              const open = farewellPlan === loss.id;
              const choices = (options: LifeActivityOption[]) => <View style={styles.farewellActions}>
                {options.map(option => {
                  const disabled = saving || Boolean(option.blocked);
                  return <Pressable key={option.id} testID={option.id} accessibilityRole="button"
                    disabled={disabled} accessibilityState={{ disabled }} accessibilityHint={option.blocked?.[language]}
                    style={({ pressed }) => [styles.farewellChoice, (pressed || disabled) && styles.pressed]}
                    onPress={() => { void changeLife(state => doLifeActivity(state, option.id, age)); }}>
                    <Text style={styles.farewellChoiceText}>
                      {option.label[language]}{option.cashDelta < 0 && " · " + money(-option.cashDelta, language)}
                    </Text>
                  </Pressable>;
                })}
              </View>;
              return <View key={loss.id} style={memorial ? styles.bereavement : styles.deathNote}
                testID={memorial ? "journal-bereavement" : "journal-death-note"}>
                {memorial ? <>
                  <View style={styles.bereavementRule} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <View style={styles.bereavementLine}/><View style={styles.bereavementMark}/><View style={styles.bereavementLine}/>
                  </View>
                  <Pressable style={({pressed}) => [styles.bereavementProfile, pressed && styles.pressed]}
                    accessibilityRole="button" accessibilityLabel={t("Виж профила", "View profile") + " · " + name[language]}
                    onPress={() => navigation.navigate("Person", { id: person })}>
                    <View style={styles.bereavementPortrait}>
                      <Avatar size={49} look={getAvatarLook(personAvatarTraits(life, person), life.deceased[person]?.age ?? 0)} />
                    </View>
                    <View style={styles.bereavementCopy}>
                      <Text style={styles.bereavementHeading}>{t("В памет на", "In memory of")}</Text>
                      <Text style={styles.bereavementName}>{name[language]}</Text>
                      <Text style={journal.body}>{relationship[language]} · {loss.text[language]}</Text>
                    </View>
                    <LifeIcon name="chevron" size={15} tint={journalColor.muted}/>
                  </Pressable>
                  {!!(loss.statsDelta?.joy || loss.statsDelta?.health) && <Text style={styles.bereavementImpact}>
                    {[loss.statsDelta?.joy ? t("Радост", "Happiness") + " " + loss.statsDelta.joy : "",
                      loss.statsDelta?.health ? t("Здраве", "Health") + " " + loss.statsDelta.health : ""].filter(Boolean).join(" · ")}
                  </Text>}
                </> : <View>
                  <Text style={journal.section}>{loss.title[language]}</Text>
                  <Text style={journal.body}>{relationship[language]} · {loss.text[language]}</Text>
                </View>}
                {plans.length > 0 && <View style={styles.farewellPlan}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                    onPress={() => setFarewellPlan(open ? null : loss.id)}
                    style={({ pressed }) => [styles.farewellPlanHead, pressed && styles.pressed]}>
                    <Text style={journal.section}>{t("Уреди прощаването", "Plan the farewell")}</Text>
                    <DisclosureMark open={open}/>
                  </Pressable>
                  {open && choices(plans)}
                </View>}
                {attendance.length > 0 && choices(attendance)}
              </View>;
            })}
            {!archived && journalGuidance(life, premiumOwned).map(entry => <View key={entry.id} style={journal.card} testID={"guidance-" + entry.id}>
              <Text style={journal.section}>{entry.title[language]}</Text>
              <Text style={journal.body}>{entry.detail[language]}</Text>
              <JournalButton secondary label={guidanceAction(entry.destination)[language]} onPress={() => openGuidance(navigation, entry.destination)}
                testID={entry.destination === "workplace" ? "journal-open-work" : undefined} />
            </View>)}
            {health?.attention && <View style={journal.card} testID="health-care-alert">
              <Text style={journal.section}>{health.title[language]}</Text>
              <Text style={journal.body}>{health.detail[language]}</Text>
              <JournalButton secondary label={t("Болница", "Hospital")} onPress={() => openGuidance(navigation, "hospital")} />
            </View>}
            {showDecision && !openDecision && <RewardedRestRow />}
            {sexualHealth && <View style={journal.card} testID="sexual-health-follow-up">
              <Text style={journal.section}>{sexualHealth.title[language]}</Text>
              <Text style={journal.body}>{sexualHealth.detail[language]}</Text>
              <JournalButton secondary label={t("Към болницата", "Open Hospital")} onPress={() => openGuidance(navigation, "hospital")} />
            </View>}
            {letter && <View style={journal.card} testID="family-letter">
              <Text style={journal.section}>{letter.title[language]}</Text>
              <Text style={journal.body}>{letter.detail[language]}</Text>
              <JournalButton secondary label={letter.button[language]}
                onPress={() => navigation.navigate("Premium", { id: letter.pack, action: letter.action })} />
            </View>}
            {night && <>
              <NightRow label={night.awakening ? t("Първа нощ като кръволак", "First night as a Kravolak") : t("След полунощ", "After Midnight")}
                detail={night.hunger[language] + " · " + night.rations[language]} testID="journal-open-night"
                onPress={() => navigation.navigate("Premium", { id: "vampire" })} />
              {night.urgent.map(entry => <NightRow key={entry.id} label={entry.title[language]} detail={entry.detail[language]}
                onPress={() => entry.action ? nightActivity.open(entry.action) : navigation.navigate("Premium", { id: "vampire" })} />)}
            </>}
            {!archived && <PremiumCareerJournal life={life} language={language} owned={premiumOwned} onOpen={(pack, id) => {
              if (id) premiumAction.open({ pack, id });
              else if (premiumWork(life, premiumOwned).includes(pack))
                navigation.navigate("Occupation", { section: "work", panel: "special", track: pack });
              else navigation.navigate("Occupation", { section: "career", panel: "special", track: pack });
            }}/>}
            {!darkJournal && epilogue}
            {!archived && pregnancy && <View style={journal.card}>
              <Text style={journal.section}>{progress?.moment.title[language] ?? pregnancy[language]}</Text>
              {progress && <Text style={journal.body}>{progress.moment.text[language]}</Text>}
              {progress?.scan && <Text style={journal.body}>{progress.scan.title[language]} · {progress.scan.text[language]}</Text>}
              {progress?.plan && <Text style={journal.body}>{progress.plan.text[language]}</Text>}
              {progress?.options.map((plan, index) => <JournalButton key={plan.label.en} label={plan.label[language]}
                secondary disabled={saving} onPress={() => {
                  void changeLife(current => doPregnancyAction(current, index === 0 ? "pregnancy-plan-first" : "pregnancy-plan-second", age));
                }} />)}
              {canEndPregnancy(life) && <JournalButton label={t("Прекъсване по желание", "End the pregnancy")} secondary
                disabled={saving} onPress={() => setConfirmPregnancyEnd(true)} />}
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
      </>}
      {decisionSoundKey && <DecisionSound decisionKey={decisionSoundKey} life={life} explicit={explicit} />}
      {focused && !archived && nightActivity.sheet}
      {focused && !archived && premiumAction.sheet}
      <SafeAreaView style={showMemorial ? styles.memorialBackground : darkJournal && styles.footerBackground} edges={darkJournal ? ["bottom"] : []}>
        {!archived && (life.finished
          ? <View style={styles.finishedDock}>
            {heirs.length > 0 && <JournalButton label={successionLabel[language]} testID="epilogue-continue-heir"
              disabled={saving} onPress={() => setSuccessionTarget(life)} />}
            <JournalButton label={text.newLife} testID="epilogue-new-life" secondary={heirs.length > 0}
              disabled={saving} onPress={() => navigation.replace("NewLife")} />
          </View>
          : <JournalDock items={[
            { label: (age < 18 ? lifeNavigationCopy.school : lifeNavigationCopy.career)[language], icon: "career", testID: "open-career",
              disabled: !life.path || age < 7 || confined || court, onPress: () => navigation.navigate("Occupation", { section: "career" }) },
            { label: lifeNavigationCopy.people[language], icon: "people", testID: "open-people", onPress: () => navigation.navigate("People") },
            { label: turn?.[language] ?? (court ? t("Виж делото", "Open case") : hospitalTurn ? t("Болница", "Hospital") : text.ageUp),
              icon: hospitalTurn ? "activity" : "play", featured: true,
              testID: "advance-year", disabled: saving || blocked || ads.fullscreen, onPress: () => { void advance(); } },
            { label: lifeNavigationCopy.money[language], icon: "assets", testID: "assets", onPress: () => navigation.navigate("Assets") },
            { label: lifeNavigationCopy.activities[language], icon: "more", testID: "open-more", onPress: () => navigation.navigate("More") },
          ]} />)}
        {darkJournal && !showEpilogue && <JournalStats stats={life.stats} language={language} />}
      </SafeAreaView>
      {focused && heirs.length > 0 && successionTarget === life && <SuccessionPicker life={life} language={language}
        heirs={heirs} saving={saving} onClose={() => setSuccessionTarget(null)} onContinue={id => { void startAsHeir(id); }} />}
      {showRewind && <GameSheet title={rewindLabel[language]} icon="rewind" tone="blue" saving={saving}
        closeLabel={text.cancel} onClose={() => setRewindTarget(null)} testID="rewind-sheet">
        <SheetText>{rewindNotice(rewindAge)[language]}</SheetText>
        <SheetOption tone="blue" primary label={t("Потвърди", "Confirm")} disabled={saving} testID="confirm-rewind"
          onPress={() => { void confirmRewind(); }} />
      </GameSheet>}
      {pregnancyPrompt && <GameSheet title={pregnancyPrompt.title[language]} icon="heart" tone="plum"
        saving={saving} closeLabel={t("Затвори", "Close")} onClose={notice?.kind === "test" ? undefined : proceedWithPregnancyNotice}>
        <SheetText>{pregnancyPrompt.text[language]}</SheetText>
        <SheetOption tone="plum" primary label={pregnancyPrompt.action[language]} disabled={saving} onPress={proceedWithPregnancyNotice} />
      </GameSheet>}
      {confirmPregnancyEnd && focused && !archived && canEndPregnancy(life) && <GameSheet
        title={t("Прекъсване на бременността", "End the pregnancy")} tone="coral" icon="heart"
        saving={saving} closeLabel={text.cancel} onClose={() => setConfirmPregnancyEnd(false)}>
        <SheetText>{t("След потвърждение „+1 година“ отново ще придвижва Дневника с цяла година.",
          "Once you confirm, +1 year will advance the journal by a full year again.")}</SheetText>
        <SheetOption tone="coral" primary label={t("Потвърди", "Confirm")} disabled={saving} onPress={() => {
          setConfirmPregnancyEnd(false);
          void changeLife(current => doPregnancyAction(current, "pregnancy-end", age));
        }} />
      </GameSheet>}
      {openDecision && <DecisionModal key={openDecision.key} decision={openDecision} age={age} language={language} saving={saving || Boolean(submittedDecision)}
        outcome={decisionReceipt?.entry}
        onClose={decisionReceipt ? () => setDecisionReceipt(null) : workDecision
          ? (dismissWork ? () => { void resolveDecision(openDecision, dismissWork, false); } : undefined)
          : openDecision.kind === "wedding" ? () => setExplicitPrompt(null)
          : () => { void changeLife(current => skipDecision(current, openDecision.id, age)); }}
        onChoose={id => { void resolveDecision(openDecision, id, true); }}/>}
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
  memorialBackground: { backgroundColor: memorialColor.paper },
  footerBackground: { backgroundColor: "#1B1619" },
  primaryButton: { backgroundColor: journalColor.play },
  primaryLabel: { color: "#352024" },
  secondaryButton: { backgroundColor: journalColor.raised, borderColor: journalColor.rule },
  secondaryLabel: { color: journalColor.ink },
  vipBanner: { backgroundColor: "#352E49" },
  vipJournal: { backgroundColor: "#302640" },
  feed: { paddingHorizontal: 13, paddingTop: 13, paddingBottom: darkJournal ? 10 : 28, gap: 12 },
  chronological: { flexGrow: 1, justifyContent: "flex-end" },
  journalHeader: { gap: 12 },
  bereavement: { paddingHorizontal: 13, paddingBottom: 10, paddingTop: 7, gap: 8,
    backgroundColor: darkJournal ? "#312B29" : "#F2E9DA", borderBottomWidth: 1, borderColor: journalColor.raised },
  bereavementProfile: { flexDirection: "row", alignItems: "center", gap: 11 },
  bereavementPortrait: { width: 49, height: 49, borderRadius: 25, overflow: "hidden" },
  bereavementCopy: { flex: 1, gap: 1 },
  bereavementRule: { flexDirection: "row", alignItems: "center", gap: 7 },
  bereavementLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: journalColor.muted },
  bereavementMark: { width: 5, height: 5, backgroundColor: journalColor.accent, transform: [{ rotate: "45deg" }] },
  bereavementHeading: { color: journalColor.muted, fontSize: 12, fontWeight: "600" },
  bereavementName: { color: journalColor.ink, fontFamily: editorialSerif, fontSize: 22, fontWeight: "700" },
  bereavementImpact: { color: journalColor.muted, fontSize: 13 },
  deathNote: { paddingVertical: 8, gap: 7, borderTopWidth: StyleSheet.hairlineWidth, borderColor: journalColor.raised },
  farewellActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12 },
  farewellPlan: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: journalColor.rule },
  farewellPlanHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, minHeight: 44 },
  farewellChoice: { minHeight: 44, justifyContent: "center", flexShrink: 1 },
  farewellChoiceText: { color: darkJournal ? "#EAD2B1" : "#755434", fontSize: 13, textDecorationLine: "underline" },
  journalTitle: { ...base.heading, color: journalColor.ink, fontSize: 24 },
  timelineHeader: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 8,
    width: "100%", maxWidth: 580, alignSelf: "center", paddingHorizontal: 13, paddingVertical: 5 },
  timelineHeading: { flexDirection: "row", alignItems: "center", gap: 7 },
  timelineHeadingText: { color: journalColor.muted, fontSize: 13, fontWeight: "700" },
  epilogueLink: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 34, paddingHorizontal: 3 },
  pressed: { opacity: 0.72 },
  yearCard: { padding: 12, gap: 12 },
  currentYear: { borderColor: darkJournal ? "#745649" : "#C9B384" },
  yearTitle: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 5 },
  yearLabel: { ...base.section, color: journalColor.ink, fontSize: 18 },
  current: { color: darkJournal ? journalColor.accent : "#725023", fontSize: 12, fontWeight: "800" },
  timelineYear: { gap: 5 },
  timelineYearTitle: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 3 },
  timelineYearLabel: { color: "#ECC8A5", fontFamily: editorialSerif, fontSize: 16, fontWeight: "700", flexShrink: 1 },
  timelineCurrent: { color: journalColor.play },
  timelineRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: journalColor.rule },
  timelineCurrentRule: { backgroundColor: "#A26F59" },
  timelineEntry: { gap: 5 },
  bulletin: { marginTop: 4, marginBottom: 3, gap: 3 },
  bulletinTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  bulletinLabel: { color: darkJournal ? "#E4BA83" : "#75482E", textTransform: "uppercase", letterSpacing: 0.6,
    fontSize: 12, fontWeight: "700", flexShrink: 1 },
  bulletinRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: darkJournal ? "#715644" : "#C9B384" },
  bulletinHeadline: { color: journalColor.ink, fontSize: 14, lineHeight: 19 },
  bulletinCategory: { color: journalColor.muted, fontSize: 11 },
  timelineEntryButton: { flexDirection: "row", alignItems: "flex-start", gap: 8, minHeight: 24, paddingVertical: 2 },
  timelineText: { flexShrink: 1, flexGrow: 1, color: "#DDD0C8", fontSize: 14, lineHeight: 19 },
  timelineMilestone: { color: journalColor.ink, fontWeight: "700" },
  timelineFeaturedText: { color: journalColor.ink },
  timelineScene: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8, rowGap: 2 },
  timelineSceneTitle: { color: "#ECC5A1", fontFamily: editorialSerif, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  timelineCaption: { color: journalColor.muted, fontSize: 12, lineHeight: 17, fontStyle: "italic" },
  stitch: { width: 10, height: 10, marginEnd: 3 },
  stitchThread: { position: "absolute", width: 3, height: 3, backgroundColor: "#BF7A6E", transform: [{ rotate: "45deg" }] },
  stitchCenter: { position: "absolute", start: 3, top: 3, width: 4, height: 4, backgroundColor: "#ECC5A1", transform: [{ rotate: "45deg" }] },
  timelineEntryDetails: { gap: 3 },
  timelineNoteRule: { width: 20, height: StyleSheet.hairlineWidth, backgroundColor: "#8D685E" },
  timelineDetailTitle: { color: journalColor.ink, fontSize: 13, lineHeight: 18, fontWeight: "600" },
  timelineDetail: { color: journalColor.muted, fontSize: 12, lineHeight: 17 },
  timelineDisclosure: { minHeight: 30, paddingVertical: 4 },
  downChevron: { transform: [{ rotate: "90deg" }], marginTop: 2 },
  upChevron: { transform: [{ rotate: "-90deg" }], marginTop: 2 },
  entry: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: journalColor.rule, paddingTop: 6, gap: 3 },
  entryTitle: { fontSize: 15, fontWeight: "800", color: journalColor.ink },
  workJournalLine: { minHeight: 44, justifyContent: "center" },
  workJournalDetail: { padding: 9, backgroundColor: journalColor.raised, borderRadius: 8, gap: 4 },
  outcome: { borderColor: journalColor.muted },
  outcomeText: { fontWeight: "700" },
  delta: { color: journalColor.gain, fontSize: 13, fontWeight: "700" },
  negative: { color: journalColor.loss },
  disclosure: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: journalColor.rule },
  disclosureLabel: { ...base.muted, color: journalColor.muted, fontWeight: "700", flex: 1 },
  disclosureMark: { color: journalColor.accent, fontSize: 20, fontWeight: "600", paddingHorizontal: 4 },
  routine: { gap: 8 },
  finishedDock: { width: "100%", maxWidth: 580, alignSelf: "center", paddingHorizontal: 14, paddingVertical: 8, gap: 6 },
});
