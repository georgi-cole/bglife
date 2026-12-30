import { describeJob, describeProgram, describeSpecialCareer } from "../../src/careerCopy.ts";

import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { doPathAction, type GameState, type Memory } from "../../src/engine.ts";
import { applicationLabel, currentJobActions, findJob, insuranceView, jobGross, jobMatch, requirementName, techCareerRoute, workView } from "../../src/employment.ts";
import { pathActionBlock, pathBudget } from "../../src/lifePath.ts";
import { pathReview } from "../../src/pathReview.ts";
import { maternityPay, maternityStatus } from "../../src/maternity.ts";
import { mark, type PathAction } from "../../src/pathActions.ts";
import { pathCities, pathMoney, type Job } from "../../src/pathCatalog.ts";
import { netMonthly } from "../../src/pathPolicy.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { findProgram, fundingName, universityCosts, universityView } from "../../src/university.ts";
import { workplaceView } from "../../src/workplace.ts";
import { specialCareerIds } from "../../src/specialCareerCatalog.ts";
import { specialCareerView, specialOccupation } from "../../src/specialCareers.ts";
import { politicalEmploymentBlock, politicalMediaSummary } from "../../src/politicalOffice.ts";
import { activePoliticalOffice } from "../../src/premiumPolitics.ts";
import type { SpecialCard, SpecialCareerId } from "../../src/specialCareerTypes.ts";
import { isPremiumCareer, premiumCareers, premiumWork, type PremiumCareerAction, type PremiumCareerId } from "../../src/premiumCareers.ts";
import type { PremiumProduct } from "../../src/premiumModel.ts";
import { type Screens, useGame } from "./game";
import type { PeopleId } from "../../src/peopleIdentity.ts";
import { CityPicker } from "./NewLifeScreen";
import { OutcomeDetails } from "./ActionOutcomeSheet";
import { GameSheet, SceneArt, SheetOption, SheetText } from "./GameSheet";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { SchoolCampus } from "./SchoolCampus";
import { LifeMenuRow, type LifeTone } from "./LifeMenuRow";
import { PremiumCareerPanel, usePremiumCareerAction } from "./PremiumCareer";
import { editorialSerif, base, Button, darkGame, gameColor as color, money, town, translation } from "./ui";

type ActionsProps = { actions: Pick<PathAction<unknown>, "id" | "label" | "blocked" | "repeatable">[]; onAct: (id: string) => void };
type Track = { life: GameState; language: Language; onAct: ActionsProps["onAct"] };

function actionIcon(id: string): LifeIconName {
  if (/(\.raise$|^insurance\.)/u.test(id)) return "assets";
  if (/\.leave$/u.test(id)) return "separate";
  if (/\.person\.|^work\.refer\./u.test(id)) return "chat";
  if (/\.contract|\.sample$|^work\.prepare|\.accept\./u.test(id)) return "journal";
  if (/\.growth\./u.test(id)) return "appearance";
  return "pencil";
}

function ActionList({ actions, onAct }: ActionsProps) {
  const { session, language, saving } = useGame();
  const life = session.life;
  return actions.filter(action => action.repeatable || !life.path?.used.includes(action.id)).map(action => {
    const blocked = pathActionBlock(life, action);
    return <Pressable key={action.id} style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      accessibilityRole="button" accessibilityState={{ disabled: saving || Boolean(blocked) }}
      disabled={saving || Boolean(blocked)} testID={action.id} onPress={() => onAct(action.id)}>
      <LifeIcon name={actionIcon(action.id)} tint={blocked ? color.muted : color.green} size={19} />
      <View style={styles.contactName}>
        <Text style={[styles.actionTitle, blocked && { color: color.muted }]}>{action.label[language]}</Text>
        {blocked && <Text style={base.muted}>{blocked[language]}</Text>}
      </View>
      {!blocked && <LifeIcon name="chevron" tint={color.muted} size={15} />}
    </Pressable>;
  });
}

function CareerCover({ title, detail, workplace, children }: { title: string; detail: string; workplace?: boolean; children?: ReactNode }) {
  const backdrop = workplace ? "#162B27" : "#1B263C";
  const accent = workplace ? "#B7DEC7" : "#DECEFC";
  return <View style={[styles.cover, { backgroundColor: backdrop, borderColor: accent + "45" }]}>
    <SceneArt scene="city" backdrop={backdrop} />
    <View style={[styles.coverSeal, { borderColor: accent + "80", backgroundColor: backdrop }]}>
      <LifeIcon name={workplace ? "store" : "career"} tint={accent} size={23} />
    </View>
    <Text accessibilityRole="header" style={styles.coverTitle}>{title}</Text>
    <Text style={[styles.coverDetail, { color: accent }]}>{detail}</Text>
    {children}
  </View>;
}

function WorkSection({ title, icon, children, testID }: { title: string; icon: LifeIconName; children: ReactNode; testID?: string }) {
  return <View style={styles.section} testID={testID}>
    <View style={styles.sectionHeading}>
      <LifeIcon name={icon} tint={darkGame ? color.gold : color.green} size={20} />
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
    </View>
    {children}
  </View>;
}

function Meter({ title, value }: { title: string; value: number }) {
  const tint = value < 25 ? color.red : value < 40 ? "#bd713a" : value < 55 ? "#967117" : color.green;
  return <View style={styles.meter}>
    <Text style={base.muted}>{title}</Text>
    <View style={styles.meterTrack} accessibilityRole="progressbar" accessibilityLabel={title} accessibilityValue={{ min: 0, max: 100, now: value }}>
      <View style={[styles.meterFill, { width: `${value}%`, backgroundColor: tint }]}/>
    </View>
  </View>;
}


function CareerCards({ cards, language, onAct, onEducation }: Pick<Track, "language" | "onAct"> & {
  cards: SpecialCard[]; onEducation?: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return <>{cards.map(card => {
    const visible = !card.fold || open === card.id;
    return <View style={base.card} key={card.id}>
      {card.fold ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: visible }}
        onPress={() => setOpen(visible ? null : card.id)}>
        <Text style={base.section}>{card.title[language]}</Text>
        {card.detail && <Text style={base.muted}>{card.detail[language]}</Text>}
      </Pressable> : <>
        <Text accessibilityRole="header" style={base.section}>{card.title[language]}</Text>
        {card.detail && <Text style={base.muted}>{card.detail[language]}</Text>}
      </>}
      {visible && <>
        {card.facts?.map(({ label, value, money: isMoney }) => <View style={styles.fact} key={label.en}>
          <Text style={base.muted}>{label[language]}</Text>
          <Text style={base.body}>{typeof value !== "number" ? value[language] : isMoney ? money(value, language) : value.toLocaleString(language === "bg" ? "bg-BG" : "en-GB")}</Text>
        </View>)}
        {card.meters?.map(meter => <Meter key={meter.label.en} title={meter.label[language] + " · " + meter.value + "%"} value={meter.value}/>)}
        {card.actions && <ActionList actions={card.actions} onAct={onAct}/>}
        {card.id === "political-preparation" && onEducation && <Button secondary
          label={translation(language, "Виж специалностите", "Browse degree programmes")} onPress={onEducation}/>}
      </>}
    </View>;
  })}</>;
}

type CareerChoice = SpecialCareerId | PremiumCareerId;
const careerChoices: CareerChoice[] = [...specialCareerIds, "writer"];
const describeCareer = (id: CareerChoice) => id === "writer"
  ? {title:premiumCareers.writer.title, summary:premiumCareers.writer.intro, minAge:14} : describeSpecialCareer(id);

function SpecialCareers({ life, language, onAct, onEducation, initial, owned, onPremiumAction, onStore, onWork }: Track & {
  onEducation: () => void; initial?: PremiumCareerId; owned: readonly PremiumProduct[];
  onPremiumAction: (action: PremiumCareerAction) => void; onStore: (pack: PremiumCareerId) => void;
  onWork: (pack: PremiumCareerId) => void;
}) {
  const [selected, setSelected] = useState<CareerChoice | null>(initial ?? null);
  const [showAway, setShowAway] = useState(false);
  const [showLocal, setShowLocal] = useState(false);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const appearance: Record<CareerChoice, { icon: LifeIconName; tone: LifeTone }> = {
    creator: { icon: "chat", tone: "plum" }, actor: { icon: "appearance", tone: "gold" },
    athlete: { icon: "activity", tone: "jade" }, politics: { icon: "bank", tone: "blue" },
    writer: { icon: "book", tone: "gold" },
  };
  if (!selected) return <WorkSection title={t("Специални кариери", "Special careers")} icon="appearance" testID="special-careers">
    {!!life.path?.special?.fame && <Meter title={t("Известност", "Fame")} value={life.path.special.fame}/>}
    {!!life.path?.special?.careerReceipts && <Text style={base.muted}>{t("Хонорари и премии общо", "Fees and prizes to date")} · {money(life.path.special.careerReceipts, language)}</Text>}
    {careerChoices.map(id => {
      const item = describeCareer(id), locked = life.age < item.minAge;
      const description = locked ? t("От " + item.minAge + " г.", "From age " + item.minAge) : item.summary[language];
      return <LifeMenuRow key={id} title={item.title[language]} detail={description} {...appearance[id]}
        testID={"special-career-" + id} disabled={locked} onPress={() => { setSelected(id); setShowAway(false); setShowLocal(false); }} />;
    })}
  </WorkSection>;
  const { cards } = selected === "writer" ? { cards: [] } : specialCareerView(life, selected);
  const here = cards.filter(card => !card.city || card.city === life.city || !card.fold);
  const away = cards.filter(card => card.city && card.city !== life.city && card.fold);
  const hasPack = isPremiumCareer(selected) && owned.includes(selected);
  return <>
    <View style={[base.card, styles.highlight]}>
      <Text accessibilityRole="header" style={base.heading}>{describeCareer(selected).title[language]}</Text>
      <Button label={t("Към кариерите", "Back to careers")} secondary onPress={() => setSelected(null)}/>
    </View>
    {isPremiumCareer(selected) && hasPack && <PremiumCareerPanel life={life} language={language} pack={selected} owned onSelect={onPremiumAction}
      onWork={premiumWork(life, owned).includes(selected) ? () => onWork(selected) : undefined}/>}
    {hasPack && cards.length > 0 && <Button label={showLocal ? t("Скрий местните възможности", "Hide local opportunities")
      : t("Местни възможности", "Local opportunities")} secondary onPress={() => setShowLocal(!showLocal)}/>}
    {(!hasPack || showLocal) && <>
      <CareerCards key={selected} cards={here} language={language} onAct={onAct} onEducation={life.age >= 18 ? onEducation : undefined}/>
      {away.length > 0 && <Button label={showAway ? t("Скрий други градове", "Hide other cities") : t("Други градове", "Other cities")}
        secondary onPress={() => setShowAway(!showAway)}/>}
      {showAway && <CareerCards cards={away} language={language} onAct={onAct}/>}
    </>}
    {isPremiumCareer(selected) && !hasPack && <PremiumCareerPanel life={life} language={language} pack={selected} owned={false} onSelect={onPremiumAction}
      onStore={() => onStore(selected)}/>}
  </>;
}

function CurrentWork({ life, language, onAct, onCareer, onPerson, premium }: Track & {
  onCareer: () => void; onPerson: (id: PeopleId) => void; premium: boolean;
}) {
  const work = workplaceView(life);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const [contact, setContact] = useState<string | null>(null);
  const [contract, setContract] = useState(false);
  const special = life.path?.work.job?.special;
  const blocked = politicalEmploymentBlock(life);
  const media = politicalMediaSummary(life);
  const publicRole = activePoliticalOffice(life);
  if (blocked && special?.kind !== "politics") return <View style={base.card}>
    <Text accessibilityRole="header" style={base.heading}>{publicRole?.[language] ?? t("Предстоящ мандат", "Incoming term")}</Text>
    <Text style={base.body}>{blocked[language]}</Text>
    {media && <Text style={base.body}>{media[language]}</Text>}
  </View>;
  if (special && !life.finished) return <CareerCards cards={specialCareerView(life, special.kind).work} language={language} onAct={onAct}/>;
  if (!work || life.finished) return premium ? null : <View style={base.card}>
    <Text style={base.section}>{t("Нямаш текуща работа", "No current job")}</Text>
    <Button label={t("Към обявите", "Browse vacancies")} secondary onPress={onCareer}/>
  </View>;
  const practice = currentJobActions(life, work.work).find(action => action.id === "work.practice");
  const remaining = [...work.tasks, ...(practice ? [practice] : [])].filter(action => !pathActionBlock(life, action));
  return <>
    <CareerCover title={work.title[language]} detail={work.employer[language]} workplace>
      <View style={styles.workStats}>
        <View style={styles.contactName}>
          <Text style={styles.coverStat}>{money(netMonthly(work.contract.gross), language)}</Text>
          <Text style={styles.coverCaption}>{t("Нетно на месец", "Monthly take-home")}</Text>
        </View>
        <View style={styles.contactName}>
          <Text style={styles.coverStat}>{work.contract.hours} {t("ч.", "h")}</Text>
          <Text style={styles.coverCaption}>{t("Работен ден", "Work day")}</Text>
        </View>
        <View style={styles.contactName}>
          <Text style={styles.coverStat}>{work.contract.performance}/100</Text>
          <Text style={styles.coverCaption}>{t("Представяне", "Performance")}</Text>
        </View>
      </View>
    </CareerCover>
    <WorkSection title={t("Работна смяна", "Assignments")} icon="agenda">
      {remaining.length ? <ActionList actions={remaining} onAct={onAct} />
        : <Text style={base.muted}>{t("Основните задачи за годината са изпълнени.", "Your main assignments for the year are complete.")}</Text>}
    </WorkSection>
    <WorkSection title={t("Екип", "Team")} icon="people">
      {work.team.map(person => {
        const key = work.key + person.id;
        const open = contact === key;
        const { friendId } = person;
        return <View style={styles.group} key={key} testID={"work-contact-" + person.id}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.contact}
            onPress={() => setContact(open ? null : key)}>
            <View style={styles.contactIcon}><LifeIcon name={person.id === "boss" ? "career" : "people"} tint={color.green} /></View>
            <View style={styles.contactName}>
              <Text style={base.section}>{person.name[language]}</Text>
              <Text style={base.muted}>{person.id === "boss" && t("Шеф · ", "Supervisor · ")}{person.role[language]}</Text>
            </View>
            <LifeIcon name={open ? "close" : "chevron"} size={16} tint={color.green} />
          </Pressable>
          {open && <>
            <Meter title={t("Отношения", "Relationship")} value={person.bond}/>
            {friendId && <LifeMenuRow title={t("Виж профила в „Хора“", "Open profile in People")}
              icon="people" tone="blue" onPress={() => onPerson(friendId)}/>}
            <ActionList actions={person.actions} onAct={onAct}/>
          </>}
        </View>;
      })}
    </WorkSection>
    <WorkSection title={t("Следваща стъпка", "Career development")} icon="appearance" testID="work-growth">
      <Text style={base.body}>{work.growth.detail[language]}</Text>
      <ActionList actions={work.growth.actions} onAct={onAct}/>
    </WorkSection>
    <LifeMenuRow title={t("Трудов договор", "Employment contract")} icon="journal" tone="blue"
      detail={work.contract.monthsLeft === null ? t("Безсрочен договор", "Permanent contract")
        : work.contract.monthsLeft + t(" месеца до края", " months remaining")}
      onPress={() => setContract(!contract)}/>
    {contract && <View style={base.card}>
        <Text style={base.body}>{work.contract.monthsLeft === null ? t("Безсрочен договор", "Permanent contract")
          : t("Оставащ срок", "Time remaining") + " · " + work.contract.monthsLeft + t(" месеца", " months")}</Text>
        <Text style={base.muted}>{money(work.contract.gross, language)} {t("брутно/мес.", "gross/mo")}</Text>
        <ActionList actions={work.contractActions} onAct={onAct}/>
    </View>}
  </>;
}

function Vacancies({ life, language, onAct, onEducation }: Track & { onEducation: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const work = life.path!.work;
  const { actions, vacancies } = workView(life, work);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const block = politicalEmploymentBlock(life);
  if (block) return <View style={base.card}><Text style={base.body}>{block[language]}</Text></View>;
  const offers = vacancies.map(job => ({ job: describeJob(life.city, job), reasons: jobMatch(life, work, job) }));
  const matches = offers.filter(({ reasons }) => reasons.length);
  const remaining = offers.filter(({ reasons }) => !reasons.length);
  const vacancyIcon = (job: Job): LifeIconName => {
    if (job.requirement === "tech" || job.requirement === "science") return "science";
    if (job.requirement === "medicine" || job.requirement === "nursing") return "activity";
    if (job.requirement === "art") return "appearance";
    if (job.requirement === "education") return "book";
    if (job.requirement === "transport") return "vehicle";
    return job.requirement === "none" ? "store" : "career";
  };
  function listing({ job, reasons }: typeof offers[number]) {
    const status = work.applications[job.id];
    const open = selected === job.id;
    const monthly = money(netMonthly(jobGross(life, job)), language);
    const apply = actions.filter(action => action.id.endsWith("." + job.id) || action.id.startsWith("work.interview." + job.id + "."));
    return <View key={job.id} style={[styles.vacancy, open && styles.vacancyOpen]}>
      <Pressable onPress={() => setSelected(open ? null : job.id)} accessibilityRole="button"
        accessibilityState={{ expanded: open }} testID={"vacancy-" + job.id} style={({ pressed }) => [styles.jobHeader, pressed && styles.pressed]}>
        <View style={styles.jobIcon}><LifeIcon name={vacancyIcon(job)} tint="#BCD0FB" size={19} /></View>
        <View style={styles.contactName}>
          <Text style={base.section}>{job.title[language]}</Text>
          <Text style={base.muted}>{job.employer[language]}</Text>
          <Text style={styles.jobPay}>{monthly} {t("нетно/мес.", "net/mo")} · {job.hours} {t("ч./ден", "h/day")}</Text>
          {status && <Text style={styles.jobStatus}>{applicationLabel[status][language]}</Text>}
          {reasons.length > 0 && <Text style={styles.jobMatch}>{reasons.map(reason => reason[language]).join(" · ")}</Text>}
        </View>
        <LifeIcon name={open ? "close" : "chevron"} tint={color.muted} size={16} />
      </Pressable>
      {open && <View style={styles.vacancyDetail}>
        <Text style={base.muted}>{requirementName(job)[language]}</Text>
        <Text style={base.muted}>{job.termMonths ? t(`Срочен договор · ${job.termMonths} месеца`, `Fixed term · ${job.termMonths} months`)
          : t("Безсрочен договор", "Permanent contract")}</Text>
        <ActionList actions={apply} onAct={onAct}/>
      </View>}
    </View>;
  }
  return <>
    {matches.length > 0 && <WorkSection title={t("Подходящи за теб", "For your experience")} icon="appearance">{matches.map(listing)}</WorkSection>}
    <WorkSection title={matches.length ? t("Още позиции", "More vacancies") : t("Свободни позиции", "Vacancies")} icon="store">
      {remaining.map(listing)}
      {vacancies.length === 0 && <Text style={base.muted}>{t("Летните позиции са от 16 г.", "Summer jobs open from age 16.")}</Text>}
      {remaining.length === 0 && vacancies.length > 0 && <Text style={base.muted}>{t("Всички обяви отговарят на профила ти.", "All current vacancies match your profile.")}</Text>}
    </WorkSection>
    <WorkSection title={t("Кандидатстване", "Application preparation")} icon="journal">
      {work.prepared ? <Text style={base.muted}>{t("CV-то е подготвено", "Your CV is ready")}</Text>
        : <ActionList actions={actions.filter(action => action.id === "work.prepare")} onAct={onAct}/>}
      <ActionList actions={actions.filter(action => action.id.startsWith("work.register."))} onAct={onAct}/>
      {life.city === "sofia" && life.age >= 18 && <LifeMenuRow title={t("Образование за софтуерно тестване", "Study routes for software testing")}
        detail={techCareerRoute[language]} icon="book" tone="blue" onPress={onEducation} />}
    </WorkSection>
  </>;
}

function UniversityEducation({ life, language, onAct }: Track) {
  const { saving } = useGame();
  const { school, university } = life.path!;
  const study = universityView(life, university, school.diploma);
  const active = study.active && describeProgram(study.active);
  const [city, setCity] = useState(life.city);
  const [cityPicker, setCityPicker] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const pending = study.actions.find(action => action.id === pendingId);
  const confirmation = pending?.confirmation?.();
  function chooseAction(id: string) {
    if (study.actions.find(action => action.id === id)?.confirmation) setPendingId(id);
    else onAct(id);
  }
  const current = university.student;
  const tuitionShortfall = current && !current.paused ? pathBudget(life, life.path!).tuitionShortfall : 0;
  return <>
    {school.diploma && <View style={base.card}>
      <Text style={base.section}>{t("Диплома за средно образование", "Secondary school diploma")} · {mark(school.diploma.average, language)}</Text>
      {university.degrees.map(degree => {
        const program = findProgram(degree.city, degree.program);
        return program && <Text key={degree.program} style={base.body}>{describeProgram(program).title[language]} · {mark(degree.mark, language)}</Text>;
      })}
    </View>}
    {current && active ? <View style={base.card}>
      <Text style={base.section}>{active.title[language]}</Text>
      <Text style={base.muted}>{active.institution[language]} · {fundingName[current.funding][language]}</Text>
      <Text style={base.body}>{t("Курс", "Year of study")} {current.yearsPassed + 1} / {active.years} · {money(universityCosts(university).due, language)} {t("/ год.", "/ yr")}</Text>
      {tuitionShortfall > 0 && <Text style={base.muted}>{t("Не достигат ", "You’re short by ")}{money(tuitionShortfall, language)}{t(". Без платена такса курсът се повтаря.", ". You’ll repeat the year if tuition goes unpaid.")}</Text>}
      <ActionList actions={study.actions} onAct={chooseAction}/>
    </View> : school.diploma && life.age >= 18 && <>
      <View style={base.card}>
        <Text style={base.section}>{t("Университет", "University")}</Text>
        <Button label={town(city, language)} secondary onPress={() => setCityPicker(true)}/>
        {pathCities[city].programs.length === 0 && <Text style={base.muted}>{t("Избери град с университет.", "Choose a city with a university.")}</Text>}
      </View>
      {cityPicker && <CityPicker language={language} selected={city} title={t("Град на университета", "University city")}
        onSelect={next => { setCity(next); setCityPicker(false); }} onClose={() => setCityPicker(false)}/>}
      {pathCities[city].programs.filter(program => !university.degrees.some(degree => degree.program === program.id)).map(describeProgram).map(program => {
        const application = university.applications[program.id];
        const fees = [program.fee.state !== undefined && fundingName.state[language] + " " + money(pathMoney(program.fee.state), language),
          program.fee.paid !== undefined && fundingName.paid[language] + " " + money(pathMoney(program.fee.paid), language)].filter(Boolean);
        return <View style={base.card} key={program.id}>
          <Text style={base.section}>{program.title[language]}</Text>
          <Text style={base.muted}>{program.institution[language]}</Text>
          {program.admission.practical && <Text style={base.muted}>{t("Практически изпит · 3 кръга", "Practical entrance exam · 3 rounds")}
            {university.entrance[program.id]?.length ? " · " + university.entrance[program.id].map(score => mark(score, language)).join(" · ") : ""}</Text>}
          <Text style={base.muted}>{fees.join(" · ")} {t("/ год.", "/ yr")}</Text>
          {application && <Text style={base.body}>{application.outcome === "refused" ? t("Извън класирането", "No place offered") : fundingName[application.outcome][language]}
            {" · "}{t("Бал", "Score")} {mark(application.score, language)}</Text>}
          <ActionList actions={study.actions.filter(action => action.id.endsWith("." + program.id))} onAct={chooseAction}/>
        </View>;
      })}
    </>}
    {pending && confirmation && <GameSheet title={pending.label[language]} icon="career" tone="blue"
      testID="university-action-confirmation" closeLabel={t("Отказ", "Cancel")} saving={saving} onClose={() => setPendingId(null)}>
      <SheetText>{confirmation[language]}</SheetText>
      <SheetOption label={t("Потвърди", "Confirm")} testID="confirm-university-action" tone="blue" primary
        disabled={saving || Boolean(pathActionBlock(life, pending))}
        onPress={() => { setPendingId(null); onAct(pending.id); }}/>
    </GameSheet>}
  </>;
}

export function OccupationScreen({ route, navigation }: NativeStackScreenProps<Screens, "Occupation">) {
  const { session, language, saving, updateSession, premiumOwned } = useGame();
  const life = session.life;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const [panel, setPanel] = useState<"education" | "vacancies" | "insurance" | "special">(route.params.panel ?? (life.age < 18 || life.path?.university.student ? "education" : "vacancies"));
  useEffect(() => { if (route.params.panel) setPanel(route.params.panel); }, [route.params.panel]);
  const { track: initialTrack, action: initialAction } = route.params;
  const premiumAction = usePremiumCareerAction();
  const openPremiumAction = premiumAction.open;
  useEffect(() => {
    if (!initialTrack || !initialAction) return;
    if (premiumOwned.includes(initialTrack)) openPremiumAction({ pack: initialTrack, id: initialAction });
    navigation.setParams({ action: undefined });
  }, [initialTrack, initialAction, navigation, openPremiumAction, premiumOwned]);
  const maternity = maternityStatus(life);
  const currentWork = route.params.section === "work" && !maternity;
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Memory | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [panel, currentWork]);
  const review = reviewId ? pathReview(life, reviewId) : undefined;
  const reviewingSchool = (outcome?.id ?? reviewId)?.startsWith("school.");
  const schoolMode = !currentWork && panel === "education" && Boolean(life.path && !life.path.school.diploma) && !life.finished;
  async function apply(id: string) {
    let result: Memory | undefined;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doPathAction(life, id, life.age);
      if (next === life) return current;
      const last = next.history.at(-1);
      if (last?.id === id && last.kind === "path" && (reviewId || !id.startsWith("school."))) result = last;
      return { ...current, life: next };
    });
    if (saved && result) setOutcome(result);
    setReviewId(null);
  }
  function onAct(id: string) {
    if (pathReview(life, id)) setReviewId(id);
    else void apply(id);
  }
  function closeSheet() {
    setReviewId(null);
    setOutcome(null);
  }

  const props: Track = { life, language, onAct };
  const work = life.path?.work;
  const currentJob = work?.job;
  const jobTitle = currentJob && (specialOccupation(life, currentJob) ?? findJob(currentJob.city, currentJob.job)?.title);
  const premium = premiumWork(life, premiumOwned);
  const firstPack = initialTrack && premium.includes(initialTrack) ? initialTrack : undefined;
  const careerPanel = (pack: PremiumCareerId) => <PremiumCareerPanel key={pack} life={life} language={language}
    pack={pack} owned atWork onSelect={openPremiumAction}/>;
  const workAvailable = !maternity && Boolean(currentWork || work?.job || politicalEmploymentBlock(life) || premium.length);
  const links: { label: string; icon: LifeIconName; onPress: () => void; testID?: string }[] = [
    ...(life.age >= 7 ? [{ label: t("Специални", "Special"), icon: "appearance" as const, testID: "special-tab", onPress: () => setPanel("special") }] : []),
    ...(life.age >= 16 ? [{ label: life.age >= 18 ? t("Обяви", "Vacancies") : t("Летни обяви", "Summer jobs"),
      icon: "assets" as const, onPress: () => setPanel("vacancies") }] : []),
    ...(life.age >= 18 ? [{ label: t("Осигуряване", "Social insurance"), icon: "bank" as const, onPress: () => setPanel("insurance") }] : []),
    ...(workAvailable ? [{ label: t("Работа", "Work"), icon: "career" as const, testID: "open-workplace",
      onPress: () => navigation.setParams({ section: "work" }) }] : []),
  ];
  const panels: { id: typeof panel; label: string; icon: LifeIconName; testID?: string }[] = [
    ...(life.age >= 16 ? [{ id: "vacancies" as const, label: life.age >= 18 ? t("Обяви", "Vacancies") : t("Летни обяви", "Summer jobs"), icon: "store" as const }] : []),
    { id: "education", label: t("Образование", "Education"), icon: "book" },
    { id: "special", label: t("Специални", "Special"), icon: "appearance", testID: "special-tab" },
    ...(life.age >= 18 ? [{ id: "insurance" as const, label: t("Осигуряване", "Social insurance"), icon: "bank" as const }] : []),
  ];
  return <ScrollView ref={scroll} style={base.page} contentContainerStyle={base.scroll} testID={currentWork ? "workplace-screen" : "career-screen"}>
    {currentWork ? <Pressable accessibilityRole="button" onPress={() => navigation.setParams({ section: "career" })} style={styles.backToCareer}>
      <LifeIcon name="store" tint={color.green} size={17} />
      <Text style={styles.actionTitle}>{t("Към кариерата", "Back to career")}</Text>
      <LifeIcon name="chevron" tint={color.muted} size={14} />
    </Pressable> : !schoolMode && <>
      <CareerCover title={t("Кариера", "Career")} detail={town(life.city, language)} />
      {workAvailable && <LifeMenuRow title={t("Работа", "Work")} detail={jobTitle?.[language]} icon="store" tone="jade"
        testID="open-workplace" onPress={() => navigation.setParams({ section: "work" })} />}
      <View style={styles.careerTabs}>
        {panels.map(item => <Pressable key={item.id} testID={item.testID}
          accessibilityRole="tab" accessibilityState={{ selected: panel === item.id }} onPress={() => setPanel(item.id)}
          style={({ pressed }) => [styles.careerTab, panel === item.id && styles.careerTabActive, pressed && styles.pressed]}>
          <LifeIcon name={item.icon} tint={panel === item.id ? color.green : color.muted} size={19} />
          <Text style={[styles.careerTabTitle, panel === item.id && { color: color.green }]}>{item.label}</Text>
        </Pressable>)}
      </View>
    </>}
    {life.path && !life.finished && (currentWork ? <>
      {firstPack && careerPanel(firstPack)}
      <CurrentWork {...props} premium={premium.length > 0} onPerson={id => navigation.push("Person", { id })}
        onCareer={() => { setPanel("vacancies"); navigation.setParams({ section: "career" }); }}/>
      {premium.filter(pack => pack !== firstPack).map(careerPanel)}
    </> : <>
      {panel === "education" ? schoolMode
        ? <SchoolCampus {...props} saving={saving} toolbar={links.length > 0 && <View style={styles.schoolLinks}>
          {links.map(({ label, icon, testID, onPress }) => <Pressable key={label} testID={testID}
            accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.schoolLink, pressed && { opacity: .7 }]}>
            <LifeIcon name={icon} tint="#C5E6D0" size={16} /><Text style={styles.schoolLinkText}>{label}</Text>
          </Pressable>)}
        </View>}/>
        : <UniversityEducation {...props}/> : panel === "vacancies" ? (
        maternity ? <View style={base.card}>
          <Text accessibilityRole="header" style={base.section}>{maternity[language]}</Text>
          <Text style={base.body}>{t("Обезщетение за годината", "Benefit this year")} · {money(maternityPay(life), language)}</Text>
        </View> : <Vacancies {...props} onEducation={() => setPanel("education")}/>
      ) : panel === "special" ? <SpecialCareers key={initialTrack} {...props} initial={initialTrack} owned={premiumOwned}
        onEducation={() => setPanel("education")} onPremiumAction={openPremiumAction}
        onStore={id => navigation.navigate("StoreProduct", { id, fromPremium: true })}
        onWork={track => navigation.setParams({ section: "work", panel: "special", track })}/> : <>
        {work && <View style={base.card}>
          <Text accessibilityRole="header" style={base.section}>{t("Безработица и пенсия", "Unemployment and pension")}</Text>
          <Text style={base.body}>{t("Осигурителен стаж", "Insurance service")} · {insuranceView(life, work).pension.service} {t("мес.", "mo")}</Text>
          <ActionList actions={insuranceView(life, work).actions} onAct={onAct}/>
        </View>}
      </>}
    </>)}
    {(outcome || review) && <GameSheet title={(outcome?.title ?? review?.title)?.[language] ?? ""}
      icon={outcome ? "journal" : reviewingSchool ? "pencil" : "career"}
      tone={reviewingSchool ? "jade" : "blue"} scene={reviewingSchool ? "classroom" : "city"}
      meta={outcome ? t("Резултат", "Outcome") : undefined}
      testID={outcome ? "career-outcome" : "career-review"}
      saving={saving} closeLabel={outcome ? t("Затвори", "Close") : t("Отказ", "Cancel")} onClose={closeSheet}>
      {outcome ? <OutcomeDetails entry={outcome} language={language} note={outcome.text[language]} onClose={closeSheet}
        tone={reviewingSchool ? "jade" : "blue"} /> : review && reviewId && <>
        <SheetText>{review.detail[language]}</SheetText>
        <SheetOption tone={reviewingSchool ? "jade" : "blue"} primary disabled={saving} label={review.confirm[language]}
          onPress={() => { void apply(reviewId); }} />
      </>}
    </GameSheet>}
    {premiumAction.sheet}
  </ScrollView>;
}

const styles = StyleSheet.create({
  highlight: { backgroundColor: darkGame ? "#2B3C38" : "#EEF1E5", borderColor: darkGame ? "#4C6C60" : "#BBC9AA" },
  cover: { overflow: "hidden", minHeight: 159, borderWidth: 1, borderRadius: 19, padding: 16, gap: 6, justifyContent: "flex-end" },
  coverSeal: { width: 42, height: 42, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, alignItems: "center",
    justifyContent: "center", marginBottom: 2 },
  coverTitle: { color: "#FBF2E6", fontFamily: editorialSerif, fontSize: 27, lineHeight: 34, fontWeight: "700" },
  coverDetail: { fontSize: 14, lineHeight: 19 },
  workStats: { marginTop: 9, flexDirection: "row", alignItems: "flex-start", gap: 9,
    backgroundColor: "#142420D9", borderColor: "#496859", borderWidth: StyleSheet.hairlineWidth, padding: 10, borderRadius: 11 },
  coverStat: { fontSize: 17, fontWeight: "800", color: "#E2F0C1" },
  coverCaption: { fontSize: 11, lineHeight: 15, color: "#D3E5D6" },
  section: { backgroundColor: color.surface, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line, padding: 12, gap: 8 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 3 },
  sectionTitle: { color: color.ink, fontSize: 18, fontWeight: "700", fontFamily: editorialSerif },
  action: { gap: 9, minHeight: 45, paddingVertical: 7, flexDirection: "row", alignItems: "center",
    borderTopColor: color.line, borderTopWidth: StyleSheet.hairlineWidth },
  actionTitle: { color: color.ink, fontSize: 14, fontWeight: "700", lineHeight: 19, flexShrink: 1 },
  pressed: { opacity: .73 },
  backToCareer: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", minHeight: 44 },
  careerTabs: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 13, backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  careerTab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4, minHeight: 49, borderRadius: 10, paddingHorizontal: 2, paddingVertical: 4 },
  careerTabActive: { backgroundColor: color.lightGreen },
  careerTabTitle: { color: color.muted, fontSize: 11, fontWeight: "700", textAlign: "center" },
  schoolLinks: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  schoolLink: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 10,
    borderRadius: 9, backgroundColor: "#253A35", borderWidth: StyleSheet.hairlineWidth, borderColor: "#406052" },
  schoolLinkText: { color: "#DCF0E2", fontSize: 12, fontWeight: "700" },
  vacancy: { borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, borderRadius: 12, overflow: "hidden" },
  vacancyOpen: { borderColor: color.green },
  vacancyDetail: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line, padding: 9, gap: 6 },
  jobHeader: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 59, padding: 9 },
  jobIcon: { width: 35, height: 35, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#384661" },
  jobPay: { color: color.green, fontWeight: "700", fontSize: 13 },
  jobMatch: { color: darkGame ? color.gold : color.green, fontSize: 12, lineHeight: 16 },
  jobStatus: { color: color.ink, fontSize: 12, fontWeight: "700" },
  contact: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  contactName: { flex: 1, gap: 2 },
  contactIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: color.lightGreen, alignItems: "center", justifyContent: "center" },
  group: { padding: 9, backgroundColor: darkGame ? "#392E34" : "#EFF2EB", borderRadius: 9, gap: 7 },
  meter: { gap: 5 },
  fact: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  meterTrack: { height: 5, borderRadius: 5, backgroundColor: color.line, overflow: "hidden" },
  meterFill: { height: "100%" },
});
