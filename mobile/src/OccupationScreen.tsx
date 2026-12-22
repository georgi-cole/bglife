import { findStoreProduct } from "../../src/premiumStore.ts";

import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { doPathAction, type GameState } from "../../src/engine.ts";
import { applicationLabel, insuranceView, jobGross, requirementName, techCareerRoute, workView } from "../../src/employment.ts";
import { pathActionBlock, pathBudget } from "../../src/lifePath.ts";
import { pathReview } from "../../src/pathReview.ts";
import { maternityPay, maternityStatus } from "../../src/maternity.ts";
import { mark, type PathAction } from "../../src/pathActions.ts";
import { pathCities, pathMoney } from "../../src/pathCatalog.ts";
import { netMonthly } from "../../src/pathPolicy.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { findProgram, fundingName, universityCosts, universityView } from "../../src/university.ts";
import { workplaceView } from "../../src/workplace.ts";
import { hasWorkSample } from "../../src/workplaceGrowth.ts";
import { specialCareerIds, specialCareers } from "../../src/specialCareerCatalog.ts";
import { specialCareerView } from "../../src/specialCareers.ts";
import { politicalEmploymentBlock, politicalMediaSummary } from "../../src/politicalOffice.ts";
import { activePoliticalOffice } from "../../src/premiumPolitics.ts";
import type { SpecialCard, SpecialCareerId } from "../../src/specialCareerTypes.ts";
import { type Screens, useGame } from "./game";
import { CityPicker } from "./NewLifeScreen";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { SchoolCampus } from "./SchoolCampus";
import { LifeBanner, LifeMenuRow } from "./LifeMenuRow";
import { ageLabel, base, Button, Chip, darkGame, gameColor as color, lifeName, money, town, translation } from "./ui";

type ActionsProps = { actions: Pick<PathAction<unknown>, "id" | "label" | "blocked">[]; onAct: (id: string) => void };
type Track = { life: GameState; language: Language; onAct: ActionsProps["onAct"] };

function ActionList({ actions, onAct }: ActionsProps) {
  const { session, language, saving } = useGame();
  const life = session.life;
  return actions.filter(action => !life.path?.used.includes(action.id)).map(action => {
    const blocked = pathActionBlock(life, action);
    return <View key={action.id} style={styles.action}>
      <Button label={action.label[language]} secondary disabled={saving || Boolean(blocked)} testID={action.id} onPress={() => onAct(action.id)}/>
      {blocked && <Text style={base.muted}>{blocked[language]}</Text>}
    </View>;
  });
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

function SpecialCareers({ life, language, onAct, onEducation }: Track & { onEducation: () => void }) {
  const [selected, setSelected] = useState<SpecialCareerId | null>(null);
  const [showAway, setShowAway] = useState(false);
  const t = (bg: string, en: string) => translation(language, bg, en);
  if (!selected) return <View style={base.card} testID="special-careers">
    <Text accessibilityRole="header" style={base.section}>{t("Специални кариери", "Special careers")}</Text>
    {!!life.path?.special?.fame && <Meter title={t("Известност", "Fame")} value={life.path.special.fame}/>}
    {!!life.path?.special?.careerReceipts && <Text style={base.muted}>{t("Хонорари и премии общо", "Fees and prizes to date")} · {money(life.path.special.careerReceipts, language)}</Text>}
    {specialCareerIds.map(id => {
      const item = specialCareers[id], locked = life.age < item.minAge;
      const description = locked ? t("От " + item.minAge + " г.", "From age " + item.minAge) : item.summary[language];
      if (darkGame) return <LifeMenuRow key={id} title={item.title[language]} detail={description} icon="career" tone="blue"
        testID={"special-career-" + id} disabled={locked} onPress={() => { setSelected(id); setShowAway(false); }} />;
      return <View style={styles.group} key={id}>
        <Button label={item.title[language]} testID={"special-career-" + id} disabled={locked} secondary
          onPress={() => { setSelected(id); setShowAway(false); }}/>
        <Text style={base.muted}>{description}</Text>
      </View>;
    })}
  </View>;
  const { cards } = specialCareerView(life, selected);
  const here = cards.filter(card => !card.city || card.city === life.city || !card.fold);
  const away = cards.filter(card => card.city && card.city !== life.city && card.fold);
  return <>
    <View style={[base.card, styles.highlight]}>
      <Text accessibilityRole="header" style={base.heading}>{specialCareers[selected].title[language]}</Text>
      <Button label={t("Към кариерите", "Back to careers")} secondary onPress={() => setSelected(null)}/>
    </View>
    <CareerCards key={selected} cards={here} language={language} onAct={onAct} onEducation={life.age >= 18 ? onEducation : undefined}/>
    {away.length > 0 && <Button label={showAway ? t("Скрий други градове", "Hide other cities") : t("Други градове", "Other cities")}
      secondary onPress={() => setShowAway(!showAway)}/>}
    {showAway && <CareerCards cards={away} language={language} onAct={onAct}/>}
  </>;
}

function CurrentWork({ life, language, onAct, onCareer, onPolitics }: Track & { onCareer: () => void; onPolitics: () => void }) {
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
    <Button label={t("Политически действия", "Political actions")} onPress={onPolitics}/>
  </View>;
  if (special && !life.finished) return <CareerCards cards={specialCareerView(life, special.kind).work} language={language} onAct={onAct}/>;
  if (!work || life.finished) return <View style={base.card}>
    <Text style={base.section}>{t("Нямаш текуща работа", "No current job")}</Text>
    <Button label={t("Към обявите", "Browse vacancies")} secondary onPress={onCareer}/>
  </View>;
  return <>
    <View style={[base.card, styles.highlight]}>
      <Text accessibilityRole="header" style={base.heading}>{work.title[language]}</Text>
      <Text style={base.body}>{work.job.employer[language]}</Text>
      <Text style={base.muted}>{money(netMonthly(work.contract.gross), language)} {t("нетно/мес.", "net/mo")} · {work.contract.hours} {t("ч./ден", "h/day")}</Text>
      <Meter title={t("Представяне", "Performance")} value={work.contract.performance}/>
    </View>
    <View style={base.card}>
      <Text accessibilityRole="header" style={base.section}>{t("Екип", "Team")}</Text>
      {work.team.map(person => {
        const key = work.key + person.id;
        const open = contact === key;
        return <View style={styles.group} key={key} testID={"work-contact-" + person.id}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.contact}
            onPress={() => setContact(open ? null : key)}>
            <View style={styles.contactIcon}><LifeIcon name={person.id === "boss" ? "career" : "people"} tint={color.green} /></View>
            <View style={styles.contactName}>
              <Text style={base.section}>{person.name[language]}</Text>
              <Text style={base.muted}>{person.id === "boss" && t("Шеф · ", "Supervisor · ")}{person.role[language]}</Text>
            </View>
            <Text accessible={false} style={styles.contactArrow}>{open ? "−" : "+"}</Text>
          </Pressable>
          {open && <>
            <Meter title={t("Отношения", "Relationship")} value={person.bond}/>
            <ActionList actions={person.actions} onAct={onAct}/>
          </>}
        </View>;
      })}
    </View>
    <View style={base.card}>
      <Text accessibilityRole="header" style={base.section}>{t("Задачи", "Tasks")}</Text>
      <ActionList actions={work.tasks} onAct={onAct}/>
      {work.tasks.every(action => life.path?.used.includes(action.id)) && <Text style={base.muted}>{t("Задачите за тази година са изпълнени.", "This year’s tasks are complete.")}</Text>}
    </View>
    <View style={base.card} testID="work-growth">
      <Text accessibilityRole="header" style={base.section}>{t("Следваща стъпка", "Career development")}</Text>
      <Text style={base.body}>{work.growth.detail[language]}</Text>
      <ActionList actions={work.growth.actions} onAct={onAct}/>
    </View>
    <View style={base.card}>
      <Button label={t("Трудов договор", "Employment contract")} secondary onPress={() => setContract(!contract)}/>
      {contract && <>
        <Text style={base.body}>{work.contract.monthsLeft === null ? t("Безсрочен договор", "Permanent contract")
          : t("Оставащ срок", "Time remaining") + " · " + work.contract.monthsLeft + t(" месеца", " months")}</Text>
        <Text style={base.muted}>{money(work.contract.gross, language)} {t("брутно/мес.", "gross/mo")}</Text>
        <ActionList actions={work.contractActions} onAct={onAct}/>
      </>}
    </View>
  </>;
}

function Vacancies({ life, language, onAct, onEducation }: Track & { onEducation: () => void }) {
  const work = life.path!.work;
  const { actions, vacancies } = workView(life, work);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const block = politicalEmploymentBlock(life);
  if (block) return <View style={base.card}><Text style={base.body}>{block[language]}</Text></View>;
  return <>
    <View style={base.card}>
      <Text accessibilityRole="header" style={base.section}>{t("Свободни позиции", "Vacancies")} · {town(life.city, language)}</Text>
      {work.prepared ? <Text style={base.muted}>{t("CV и интервю · подготвени", "CV and interview · ready")}</Text>
        : <ActionList actions={actions.filter(action => action.id === "work.prepare")} onAct={onAct}/>}
      <ActionList actions={actions.filter(action => action.id.startsWith("work.register."))} onAct={onAct}/>
      {life.city === "sofia" && life.age >= 18 && <>
        <Text style={base.body}>{techCareerRoute[language]} {t("За стажа стига средно образование.", "The traineeship requires a secondary diploma.")}</Text>
        <Button label={t("Разгледай образованието", "Explore education")} secondary onPress={onEducation}/>
      </>}
    </View>
    {vacancies.map(job => {
      const status = work.applications[job.id];
      const pay = money(netMonthly(jobGross(life, job)), language) + " " + t("нетно/мес.", "net/mo");
      return <View key={job.id} style={base.card}>
        {darkGame ? <View style={styles.jobHeader}>
          <View style={styles.jobIcon}><LifeIcon name="career" tint="#BCD0FB" size={19} /></View>
          <View style={styles.contactName}>
            <Text style={base.section}>{job.title[language]}</Text>
            <Text style={base.muted}>{job.employer[language]} · {job.hours} {t("ч./ден", "h/day")}</Text>
            <Text style={styles.jobPay}>{pay}</Text>
          </View>
        </View> : <>
          <Text style={base.section}>{job.title[language]}</Text>
          <Text style={base.muted}>{job.employer[language]} · {job.hours} {t("ч./ден", "h/day")}</Text>
          <Text style={base.body}>{pay}</Text>
        </>}
        {job.requirement !== "none" && <Text style={base.muted}>{requirementName(job)[language]}</Text>}
        {hasWorkSample(work, job) && <Text style={base.muted}>{t("Имаш подходящ пример в CV-то си.", "Your CV includes a relevant work sample.")}</Text>}
        {status && <Text style={base.muted}>{applicationLabel[status][language]}</Text>}
        <ActionList actions={actions.filter(action => action.id.endsWith("." + job.id) || action.id.startsWith("work.interview." + job.id + "."))} onAct={onAct}/>
      </View>;
    })}
  </>;
}

function UniversityEducation({ life, language, onAct }: Track) {
  const { school, university } = life.path!;
  const study = universityView(life, university, school.diploma);
  const [city, setCity] = useState(life.city);
  const [cityPicker, setCityPicker] = useState(false);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const current = university.student;
  const tuitionShortfall = current && !current.paused ? pathBudget(life, life.path!).tuitionShortfall : 0;
  return <>
    {school.diploma && <View style={base.card}>
      <Text style={base.section}>{t("Диплома за средно образование", "Secondary school diploma")} · {mark(school.diploma.average, language)}</Text>
      {university.degrees.map(degree => {
        const program = findProgram(degree.city, degree.program);
        return program && <Text key={degree.program} style={base.body}>{program.title[language]} · {mark(degree.mark, language)}</Text>;
      })}
    </View>}
    {current && study.active ? <View style={base.card}>
      <Text style={base.section}>{study.active.title[language]}</Text>
      <Text style={base.muted}>{study.active.institution[language]} · {fundingName[current.funding][language]}</Text>
      <Text style={base.body}>{t("Курс", "Year of study")} {current.yearsPassed + 1} / {study.active.years} · {money(universityCosts(university).due, language)} {t("/ год.", "/ yr")}</Text>
      {tuitionShortfall > 0 && <Text style={base.muted}>{t("Не достигат ", "You’re short by ")}{money(tuitionShortfall, language)}{t(". Без платена такса курсът се повтаря.", ". You’ll repeat the year if tuition goes unpaid.")}</Text>}
      <ActionList actions={study.actions} onAct={onAct}/>
    </View> : school.diploma && life.age >= 18 && <>
      <View style={base.card}>
        <Text style={base.section}>{t("Университет", "University")}</Text>
        <Button label={town(city, language)} secondary onPress={() => setCityPicker(true)}/>
        {pathCities[city].programs.length === 0 && <Text style={base.muted}>{t("Избери град с университет.", "Choose a city with a university.")}</Text>}
      </View>
      {cityPicker && <CityPicker language={language} selected={city} title={t("Град на университета", "University city")}
        onSelect={next => { setCity(next); setCityPicker(false); }} onClose={() => setCityPicker(false)}/>}
      {pathCities[city].programs.filter(program => !university.degrees.some(degree => degree.program === program.id)).map(program => {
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
          <ActionList actions={study.actions.filter(action => action.id.endsWith("." + program.id))} onAct={onAct}/>
        </View>;
      })}
    </>}
  </>;
}

export function OccupationScreen({ route, navigation }: NativeStackScreenProps<Screens, "Occupation">) {
  const { session, language, saving, updateSession } = useGame();
  const life = session.life;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const [panel, setPanel] = useState<"education" | "vacancies" | "insurance" | "special">(route.params.panel ?? (life.age < 18 || life.path?.university.student ? "education" : "vacancies"));
  useEffect(() => { if (route.params.panel) setPanel(route.params.panel); }, [route.params.panel]);
  const maternity = maternityStatus(life);
  const currentWork = route.params.section === "work" && !maternity;
  const [reviewId, setReviewId] = useState<string | null>(null);
  const review = reviewId ? pathReview(life, reviewId) : undefined;
  const reviewingSchool = reviewId?.startsWith("school.");
  const schoolMode = !currentWork && panel === "education" && Boolean(life.path && !life.path.school.diploma) && !life.finished;
  function apply(id: string) {
    void updateSession(current => {
      if (current.life !== life) return current;
      const next = doPathAction(life, id, life.age);
      return next === life ? current : { ...current, life: next };
    });
  }
  function onAct(id: string) {
    if (pathReview(life, id)) setReviewId(id);
    else apply(id);
  }

  const props: Track = { life, language, onAct };
  const work = life.path?.work;
  const workAvailable = !maternity && Boolean(currentWork || work?.job || politicalEmploymentBlock(life));
  const links: { label: string; icon: LifeIconName; onPress: () => void; testID?: string }[] = [
    ...(life.age >= 7 ? [{ label: t("Специални", "Special"), icon: "appearance" as const, testID: "special-tab", onPress: () => setPanel("special") }] : []),
    ...(life.age >= 16 ? [{ label: life.age >= 18 ? t("Обяви", "Vacancies") : t("Летни обяви", "Summer jobs"),
      icon: "assets" as const, onPress: () => setPanel("vacancies") }] : []),
    ...(life.age >= 18 ? [{ label: t("Осигуряване", "Social insurance"), icon: "bank" as const, onPress: () => setPanel("insurance") }] : []),
    ...(workAvailable ? [{ label: t("Работа", "Work"), icon: "career" as const, testID: "open-workplace",
      onPress: () => navigation.setParams({ section: "work" }) }] : []),
  ];
  const last = life.history.at(-1);
  const workplaceAction = last?.id.startsWith("workplace.") || (last && /^special\.[^.]+\.work\./.test(last.id)) || last?.id === "work.raise" || last?.id === "work.leave";
  const feedback = last?.age === life.age && last.kind === "path" && (!last.decision || last.id.includes(".growth."))
    && Boolean(workplaceAction) === currentWork ? last.text[language] : null;
  return <ScrollView style={base.page} contentContainerStyle={base.scroll} testID={currentWork ? "workplace-screen" : "career-screen"}>
    {!schoolMode && <>
      <LifeBanner title={lifeName(life, language)} detail={ageLabel(life.age, language) + " · " + town(life.city, language)}
        icon="career" tone={currentWork ? "jade" : "blue"} scene={life.city === "sofia" ? "city" : undefined} />
      <View style={base.row}>
        <Chip label={life.age < 18 ? t("Даскало", "Education") : t("Кариера", "Career")} selected={!currentWork}
          onPress={() => navigation.setParams({ section: "career" })}/>
        {workAvailable && <Chip label={t("Работа", "Work")} testID="open-workplace" selected={currentWork}
          onPress={() => navigation.setParams({ section: "work" })}/>}
      </View>
      {feedback && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
    </>}
    {life.path && !life.finished && (currentWork ? <CurrentWork {...props} onCareer={() => { setPanel("vacancies"); navigation.setParams({ section: "career" }); }}
      onPolitics={() => navigation.navigate("Premium", { id: "politics" })}/> : <>
      {!schoolMode && life.age >= 7 && <View style={base.row}>
        <Chip label={life.age >= 18 ? t("Образование", "Education") : t("Училище", "School")} selected={panel === "education"} onPress={() => setPanel("education")}/>
        {life.age >= 16 && <Chip label={life.age >= 18 ? t("Обяви", "Vacancies") : t("Летни обяви", "Summer jobs")} selected={panel === "vacancies"} onPress={() => setPanel("vacancies")}/>}
        <Chip label={t("Специални", "Special")} testID="special-tab" selected={panel === "special"} onPress={() => setPanel("special")}/>
        {life.age >= 18 && <Chip label={t("Осигуряване", "Social insurance")} selected={panel === "insurance"} onPress={() => setPanel("insurance")}/>}
      </View>}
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
      ) : panel === "special" ? <>
        <View style={base.row}>
          {(["creator", "actor", "politics", "writer"] as const).map(id => <Button key={id} secondary
            label={findStoreProduct(id)?.name[language] ?? id} onPress={() => navigation.navigate("Premium", { id })} />)}
        </View>
        <SpecialCareers {...props} onEducation={() => setPanel("education")}/>
      </> : <>
        {work && <View style={base.card}>
          <Text accessibilityRole="header" style={base.section}>{t("Безработица и пенсия", "Unemployment and pension")}</Text>
          <Text style={base.body}>{t("Осигурителен стаж", "Insurance service")} · {insuranceView(life, work).pension.service} {t("мес.", "mo")}</Text>
          <ActionList actions={insuranceView(life, work).actions} onAct={onAct}/>
        </View>}
      </>}
    </>)}
    {review && reviewId && <GameSheet title={review.title[language]} icon={reviewingSchool ? "pencil" : "career"}
      tone={reviewingSchool ? "jade" : "blue"} scene={reviewingSchool ? "classroom" : "city"}
      saving={saving} closeLabel={t("Отказ", "Cancel")} onClose={() => setReviewId(null)}>
      <SheetText>{review.detail[language]}</SheetText>
      <SheetOption tone={reviewingSchool ? "jade" : "blue"} primary disabled={saving} label={review.confirm[language]}
        onPress={() => { setReviewId(null); apply(reviewId); }} />
    </GameSheet>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  highlight: { backgroundColor: darkGame ? "#2B3C38" : "#EEF1E5", borderColor: darkGame ? "#4C6C60" : "#BBC9AA" },
  action: { gap: 4 },
  schoolLinks: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  schoolLink: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 10,
    borderRadius: 9, backgroundColor: "#253A35", borderWidth: StyleSheet.hairlineWidth, borderColor: "#406052" },
  schoolLinkText: { color: "#DCF0E2", fontSize: 12, fontWeight: "700" },
  jobHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  jobIcon: { width: 35, height: 35, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#384661" },
  jobPay: { color: color.green, fontWeight: "700", fontSize: 13 },
  contact: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  contactName: { flex: 1, gap: 2 },
  contactIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: color.lightGreen, alignItems: "center", justifyContent: "center" },
  contactArrow: { color: color.green, fontWeight: "700", fontSize: 20, paddingRight: 4 },
  group: { padding: 9, backgroundColor: darkGame ? "#392E34" : "#EFF2EB", borderRadius: 9, gap: 7 },
  meter: { gap: 5 },
  fact: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  meterTrack: { height: 5, borderRadius: 5, backgroundColor: color.line, overflow: "hidden" },
  meterFill: { height: "100%" },
  feedback: { ...base.body, color: color.green, backgroundColor: color.lightGreen, padding: 12, borderRadius: 10 },
});
