import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { describeSchool } from "../../src/careerCopy.ts";
import type { GameState } from "../../src/engine.ts";
import { techCareerRoute } from "../../src/employment.ts";
import { pathActionBlock } from "../../src/lifePath.ts";
import { mark } from "../../src/pathActions.ts";
import { pathCities, subjects, type Subject } from "../../src/pathCatalog.ts";
import { gradeName, highSchoolAdmissionDetail, schoolAdmissionTitle, schoolView, SCHOOL_EFFORT, type SchoolState } from "../../src/school.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { GameSheet, SceneArt, SheetOption, SheetText, sheetTones } from "./GameSheet";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { editorialSerif, town, translation } from "./ui";

type CampusProps = { life: GameState; language: Language; onAct: (id: string) => void; saving: boolean };
type SchoolView = ReturnType<typeof schoolView>;
type SchoolAction = SchoolView["actions"][number];
const paint = sheetTones.jade;
const ink = "#F5EFE1";
const sub = "#CAD8D1";
const gold = "#F3CE91";
const blue = "#C0D6F1";
const coral = "#FFBEA4";
const subjectIcons: Partial<Record<Subject, LifeIconName>> = {
  math: "math", history: "agenda", geography: "globe", world: "science",
  biology: "science", chemistry: "science", computing: "activity", art: "appearance", pe: "activity", craft: "pencil",
};
const tintFor: Partial<Record<LifeIconName, string>> = {
  book: gold, agenda: gold, math: blue, globe: blue, activity: coral, appearance: coral,
};
type Pane = "subjects" | "exams" | "report";

function CampusRow({ title, detail, icon, tint = paint.accent, badge, onPress, testID, disabled }: {
  title: string; detail?: string; icon: LifeIconName; tint?: string; badge?: string;
  onPress?: () => void; testID?: string; disabled?: boolean;
}) {
  const content = <>
    <View style={[styles.rowIcon, { backgroundColor: tint + "1D" }]}><LifeIcon name={icon} tint={tint} size={19} /></View>
    <View style={styles.rowCopy}>
      <Text style={styles.rowTitle}>{title}</Text>
      {detail && <Text style={styles.rowDetail}>{detail}</Text>}
    </View>
    {badge && <Text style={[styles.badge, { color: tint, backgroundColor: tint + "14" }]}>{badge}</Text>}
    {onPress && !disabled && <LifeIcon name="chevron" size={15} tint={tint} />}
  </>;
  return onPress ? <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled }}
    onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>{content}</Pressable>
    : <View testID={testID} style={styles.row}>{content}</View>;
}

function CampusHero({ title, meta, detail, icon = "career" }: {
  title: string; meta: string; detail?: string; icon?: LifeIconName;
}) {
  return <View style={styles.hero} testID="school-campus-hero">
    <SceneArt scene="classroom" backdrop={paint.paper} />
    <View style={styles.heroMark}><LifeIcon name={icon} tint={gold} size={22} /></View>
    <Text style={styles.heroMeta}>{meta}</Text>
    <Text accessibilityRole="header" style={styles.heroTitle}>{title}</Text>
    {detail && <Text style={styles.heroDetail}>{detail}</Text>}
  </View>;
}

function CampusSection({ title, children, testID }: { title: string; children: ReactNode; testID?: string }) {
  return <View style={styles.section} testID={testID}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    <View style={styles.rows}>{children}</View>
  </View>;
}

function Admission({ life, language, onAct, saving, school, view, grade }: CampusProps & {
  school: SchoolState; view: SchoolView; grade: number;
}) {
  const [outside, setOutside] = useState(false);
  const [districtsOpen, setDistrictsOpen] = useState(false);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const city = pathCities[life.city];
  const zones = view.actions.filter(action => action.id.startsWith("school.zone."));
  const showDistrictFilter = grade === 1 && view.admissions.some(candidate => candidate.zone !== school.zone);
  const resultFor = (id: string) => school.enrollment[id];
  const priority = (id: string) => resultFor(id) === "offer" ? 0 : resultFor(id) === "refused" ? 2 : 1;
  const candidates = view.admissions.filter(candidate => !showDistrictFilter || outside || candidate.zone === school.zone || resultFor(candidate.id))
    .sort((a, b) => priority(a.id) - priority(b.id));
  const selected = view.admissions.find(candidate => candidate.id === candidateId);
  const result = selected && resultFor(selected.id);
  const selectedAction = selected && view.actions.find(action =>
    action.id === (result === "offer" ? "school.enroll." : "school.apply.") + selected.id);
  const hasOffer = view.admissions.some(candidate => resultFor(candidate.id) === "offer");
  const currentStep = hasOffer ? 1 : 0;
  const education = gradeName(grade)[language];
  const steps = [t("Заявление", "Apply"), t("Място", "Offer"), t("Записване", "Enroll")];

  return <>
    <View style={styles.admission} testID="school-admission">
      <View style={styles.steps} accessible accessibilityLabel={hasOffer ? t("Има предложено място за записване", "A place is ready to accept")
        : t("Подай заявление за прием", "Apply for a place")}>
        {steps.map((step, index) => <View style={styles.step} key={step}>
          <View style={[styles.stepRule, index <= currentStep && styles.stepActive]} />
          <Text style={[styles.stepText, index <= currentStep && styles.stepTextActive]}>{step}</Text>
        </View>)}
      </View>
      {grade === 1 && <CampusRow title={t("Район за прием", "Catchment area")} detail={city.zones[school.zone]?.[language]}
        icon="place" tint={gold} onPress={zones.length ? () => setDistrictsOpen(true) : undefined} />}
      {grade === 8 && school.nvo?.grade === 7 && <CampusRow title={t("Резултати от НВО след VII клас", "Grade 7 national assessment")}
        detail={t("БЕЛ", "Bulgarian") + " " + school.nvo.bulgarian + " / 100 · " + t("Математика", "Math") + " " + school.nvo.math + " / 100"}
        icon="agenda" tint={blue} />}
    </View>
    <CampusSection title={grade === 1 ? t("Училища", "Schools") : t("Гимназии", "High schools")}>
      {showDistrictFilter && <Pressable accessibilityRole="button" accessibilityState={{ expanded: outside }}
        onPress={() => setOutside(value => !value)} style={styles.filter}>
        <LifeIcon name="place" tint={gold} size={15} />
        <Text style={styles.filterLabel}>{outside ? t("Покажи моя район", "Show my area") : t("Виж и другите райони", "Browse all areas")}</Text>
      </Pressable>}
      {candidates.map(candidate => {
        const status = resultFor(candidate.id);
        const area = city.zones[candidate.zone]?.[language];
        const description = status === "offer" ? t("Има място за записване", "A place is available")
          : status === "refused" ? grade === 8 ? t("Балът е под минимума", "Score below the minimum")
            : t("Няма свободно място", "No place offered")
          : [area, candidate.profile?.[language]].filter(Boolean).join(" · ");
        return <CampusRow key={candidate.id} title={candidate.name[language]} detail={description}
          icon={status === "offer" ? "check" : "career"} tint={status === "offer" ? paint.accent : gold}
          testID={"school-candidate-" + candidate.id} onPress={() => setCandidateId(candidate.id)} />;
      })}
    </CampusSection>
    <Text style={styles.footnote}>{t(
      "Ако приключиш годината без избор, ще те запишат служебно в " + view.active.name.bg + ".",
      "If you finish the year without choosing, you’ll be enrolled at " + view.active.name.en + ".",
    )}</Text>
    {districtsOpen && <GameSheet title={t("Адрес за прием", "Admission catchment")} icon="place" tone="jade"
      closeLabel={t("Затвори", "Close")} saving={saving} onClose={() => setDistrictsOpen(false)}>
      {zones.map(action => <SheetOption key={action.id} testID={action.id} tone="jade" label={action.label[language]}
        disabled={saving || Boolean(pathActionBlock(life, action))} onPress={() => { setDistrictsOpen(false); onAct(action.id); }} />)}
    </GameSheet>}
    {selected && <GameSheet title={selected.name[language]} meta={[education, city.zones[selected.zone]?.[language]].filter(Boolean).join(" · ")}
      icon="career" scene="classroom" tone="jade" testID="school-application-sheet" closeLabel={t("Затвори", "Close")}
      saving={saving} onClose={() => setCandidateId(null)}>
      {selected.profile && <SheetText>{selected.profile[language]}</SheetText>}
      {selected.id === "tues" && <SheetText>{techCareerRoute[language]}</SheetText>}
      <SheetText>{result === "offer" ? t("Има свободно място. Потвърди записването, за да започнеш занятия.", "A place is available. Enroll to start classes.")
        : result === "refused" ? grade === 8
          ? t("Балът ти е под минимума за тази гимназия. Можеш да кандидатстваш в друго училище.",
            "Your score is below this school's minimum. You can apply to another school.")
          : t("Няма свободно място. Можеш да подадеш заявление в друго училище.", "No place was offered. You can apply to another school.")
        : grade === 1 && selected.zone === school.zone ? t("Адресът ти е в района на това училище.", "Your address is in this school’s catchment.")
        : grade === 1 ? t("Приемат извън района при свободни места.", "Pupils from other areas can apply if places are available.")
        : t("За приема се зачитат резултатите от НВО и оценките ти.", "Your national assessment results and grades count towards admission.")}</SheetText>
      {grade === 8 && <SheetText>{highSchoolAdmissionDetail(life, school, selected)[language]}</SheetText>}
      {selectedAction && <SheetOption label={selectedAction.label[language]} testID={selectedAction.id} tone="jade"
        icon={result === "offer" ? "check" : "pencil"} primary disabled={saving || Boolean(pathActionBlock(life, selectedAction))}
        note={pathActionBlock(life, selectedAction)?.[language]} onPress={() => onAct(selectedAction.id)} />}
    </GameSheet>}
  </>;
}

function SubjectSheet({ life, language, onAct, saving, school, subject, actions, close }: CampusProps & {
  school: SchoolState; subject: Subject; actions: SchoolAction[]; close: () => void;
}) {
  const t = (bg: string, en: string) => translation(language, bg, en);
  const prepare = actions.filter(action => action.id.startsWith("school.study.") || action.id.startsWith("school.homework."));
  const assess = actions.filter(action => !prepare.includes(action));
  const last = life.history.at(-1);
  const feedback = last?.age === life.age && last.kind === "path" && actions.some(action => action.id === last.id) ? last.text[language] : undefined;
  const icon = subjectIcons[subject] ?? "book";
  const render = (action: SchoolAction) => {
    const blocked = pathActionBlock(life, action);
    const assessment = school.assessments[subject];
    const score = action.id.startsWith("school.test.") ? assessment?.test
      : action.id.startsWith("school.classwork.") ? assessment?.classwork : undefined;
    return <SheetOption key={action.id} testID={action.id} tone="jade" label={action.label[language]}
      icon={score === undefined ? "pencil" : "check"} detail={score === undefined ? undefined : mark(score, language)}
      note={score === undefined ? blocked?.[language] : undefined} onPress={() => onAct(action.id)} disabled={saving || Boolean(blocked)} />;
  };
  return <GameSheet title={subjects[subject][language]} meta={school.grade ? gradeName(school.grade)[language] : undefined}
    tone="jade" scene="classroom" icon={icon} closeLabel={t("Към предметите", "Back to subjects")} onClose={close}
    closeID="school-subject-close" testID="school-subject-sheet" saving={saving}>
    {feedback && <Text accessibilityLiveRegion="polite" style={styles.result}>{feedback}</Text>}
    <Text style={styles.sheetSection}>{t("Подготовка", "Practice")}</Text>
    {prepare.map(render)}
    {assess.length > 0 && <>
      <Text style={styles.sheetSection}>{t("Оценяване", "Assessments")}</Text>
      {assess.map(render)}
    </>}
  </GameSheet>;
}

function InClass({ life, language, onAct, saving, school, view, grade }: CampusProps & {
  school: SchoolState; view: SchoolView; grade: number;
}) {
  const [pane, setPane] = useState<Pane>("subjects");
  const [subject, setSubject] = useState<Subject | null>(null);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const report = school.report;
  const exams = view.actions.filter(action => action.id === "school.nvo" || action.id.startsWith("school.final."));
  const finalChoices = view.actions.filter(action => action.id.startsWith("school.final-subject."));
  const nvoHere = school.nvo?.grade === grade ? school.nvo : null;
  const hasExams = exams.length > 0 || school.finals.length > 0 || Boolean(nvoHere);
  const selectedPane = !hasExams && pane === "exams" ? "subjects" : pane;
  const tabs: { id: Pane; label: string; icon: LifeIconName }[] = [
    { id: "subjects", label: t("Предмети", "Subjects"), icon: "book" },
    { id: "report", label: t("Бележник", "Report book"), icon: "journal" },
    ...(hasExams ? [{ id: "exams", label: t("Изпити", "Exams"), icon: "pencil" } as const] : []),
  ];
  const leave = view.actions.find(action => action.id === "school.leave");
  const remaining = Math.max(0, SCHOOL_EFFORT - school.effort);
  const effortTitle = t("Учебно време", "Study time");
  const reportItems = report ? Object.entries(report.marks) as [Subject, number][] : [];
  function examRow(action: SchoolAction) {
    const blocked = pathActionBlock(life, action);
    return <CampusRow key={action.id} title={action.label[language]} icon="pencil" tint={gold}
      testID={action.id} disabled={saving || Boolean(blocked)} detail={blocked?.[language]} onPress={() => onAct(action.id)} />;
  }

  return <>
    <View style={styles.effort}>
      <View style={styles.effortLabels}>
        <Text style={styles.effortTitle}>{effortTitle}</Text>
        <Text style={styles.effortCount}>{t("Остават " + remaining + " от " + SCHOOL_EFFORT, remaining + " of " + SCHOOL_EFFORT + " left")}</Text>
      </View>
      <View style={styles.effortBars} accessibilityRole="progressbar" accessibilityLabel={effortTitle}
        accessibilityValue={{ min: 0, max: SCHOOL_EFFORT, now: school.effort }}>
        {Array.from({ length: SCHOOL_EFFORT }, (_, index) =>
          <View key={index} style={[styles.effortBar, index < school.effort && styles.effortSpent]} />)}
      </View>
    </View>
    <View style={styles.tabs} accessibilityRole="tablist">
      {tabs.map(({ id, label, icon }) => {
        const selected = selectedPane === id;
        return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} testID={"school-panel-" + id}
          style={({ pressed }) => [styles.tab, selected && styles.tabActive, pressed && styles.pressed]} onPress={() => setPane(id)}>
          <LifeIcon name={icon} size={17} tint={selected ? gold : sub} />
          <Text style={[styles.tabLabel, selected && { color: gold }]}>{label}</Text>
        </Pressable>;
      })}
    </View>
    {selectedPane === "subjects" && <CampusSection title={t("Тази учебна година", "This school year")} testID="school-subjects">
      {view.subjects.map(id => {
        const icon = subjectIcons[id] ?? "book";
        const score = school.assessments[id]?.classwork ?? school.assessments[id]?.test;
        return <CampusRow key={id} title={subjects[id][language]} icon={icon} tint={tintFor[icon] ?? paint.accent}
          badge={score === undefined ? undefined : mark(score, language)} testID={"school-subject-" + id} onPress={() => setSubject(id)} />;
      })}
    </CampusSection>}
    {selectedPane === "report" && <CampusSection title={report ? t("Годишен успех", "School report") + " · " + gradeName(report.grade)[language]
      : t("Годишен успех", "School report")}>
      {report ? <>
        <CampusRow title={t("Среден успех", "Average grade")} icon="journal" tint={gold} badge={mark(report.average, language)} />
        {reportItems.map(([id, score]) => <CampusRow key={id} title={subjects[id][language]} icon={subjectIcons[id] ?? "book"}
          badge={mark(score, language)} />)}
      </> : <Text style={styles.reportEmpty}>{t("Годишните оценки ще се появят тук в края на учебната година.",
        "Your final grades appear here at the end of the school year.")}</Text>}
      {school.nvo && school.nvo.grade !== grade && <CampusRow title={t("НВО", "National assessment") + " · " + gradeName(school.nvo.grade)[language]}
        detail={t("БЕЛ", "Bulgarian") + " " + school.nvo.bulgarian + "/100 · " + t("Математика", "Math") + " " + school.nvo.math + "/100"}
        tint={blue} icon="agenda" />}
    </CampusSection>}
    {selectedPane === "exams" && <CampusSection title={grade === 12 ? t("Държавни изпити", "State exams") : t("Национално външно оценяване", "National assessment")}>
      {nvoHere && <CampusRow title={t("Резултати от НВО", "National assessment results")}
        detail={t("БЕЛ", "Bulgarian") + " " + nvoHere.bulgarian + "/100 · " + t("Математика", "Math") + " " + nvoHere.math + "/100"}
        icon="check" />}
      {school.finals.map(exam => <CampusRow key={exam.kind} title={subjects[exam.subject][language]} icon="journal" tint={blue} badge={mark(exam.mark, language)} />)}
      {exams.map(examRow)}
      {finalChoices.length > 0 && <>
        <Text style={styles.panelLabel}>{t("Предмет за втора матура", "Subject for the second exam")}</Text>
        {finalChoices.map(examRow)}
      </>}
    </CampusSection>}
    {selectedPane === "report" && leave && <CampusSection title={t("Записване", "Enrollment")}>
      <CampusRow title={leave.label[language]} icon="close" tint={coral}
        testID={leave.id} disabled={saving || Boolean(pathActionBlock(life, leave))} onPress={() => onAct(leave.id)} />
    </CampusSection>}
    {subject && view.subjects.includes(subject) && <SubjectSheet {...{ life, language, onAct, saving, school, subject }}
      actions={view.actions.filter(action => action.id.endsWith("." + subject) && /^school\.(study|homework|test|classwork)\./.test(action.id))}
      close={() => setSubject(null)} />}
  </>;
}

export function SchoolCampus({ toolbar, ...props }: CampusProps & { toolbar?: ReactNode }) {
  const { life, language, onAct, saving } = props;
  const school = life.path!.school;
  const grade = school.grade;
  const original = schoolView(life, school);
  const view = { ...original, active: describeSchool(original.active), admissions: original.admissions.map(describeSchool) };
  const t = (bg: string, en: string) => translation(language, bg, en);
  const last = life.history.at(-1);
  const feedback = last?.kind === "path" && last.age === life.age && last.id.startsWith("school.") ? last.text[language] : null;
  const title = grade === null ? (life.age < 4 ? t("Преди училище", "Before school") : t("Предучилищна подготовка", "Preschool"))
    : school.left ? t("Прекъснато обучение", "School interrupted")
    : !school.enrolled ? schoolAdmissionTitle(grade)[language] : view.active.name[language];
  const detail = grade === null ? t("На 7 години можеш да подадеш заявление за първи клас.", "You can apply for first grade at age seven.")
    : school.left ? view.active.name[language]
    : school.enrolled ? (grade >= 8 ? view.active.profile?.[language] : undefined)
    : t("Избери училище, подай заявление и потвърди мястото си.", "Pick a school, apply and accept a place.");
  const resume = view.actions.find(action => action.id === "school.return");

  return <View style={styles.campus} testID="school-campus">
    <CampusHero title={title} detail={detail} meta={[town(life.city, language), grade === null ? null : gradeName(grade)[language]].filter(Boolean).join(" · ")} />
    {toolbar}
    {feedback && <Text accessibilityLiveRegion="polite" style={styles.result}>{feedback}</Text>}
    {resume && <CampusRow title={resume.label[language]} icon="book" testID={resume.id}
      disabled={saving || Boolean(pathActionBlock(life, resume))} onPress={() => onAct(resume.id)} />}
    {grade !== null && !school.left && (school.enrolled
      ? <InClass key={grade} {...props} {...{ grade, view, school }} />
      : <Admission key={grade + "-" + life.city} {...props} {...{ grade, view, school }} />)}
  </View>;
}

const styles = StyleSheet.create({
  campus: { gap: 12 },
  hero: { minHeight: 179, overflow: "hidden", borderRadius: 19, backgroundColor: paint.paper, borderColor: paint.edge,
    borderWidth: 1, padding: 16, justifyContent: "flex-end", gap: 5 },
  heroMark: { width: 40, height: 40, borderRadius: 13, borderColor: "#B6925880", borderWidth: 1, backgroundColor: "#20312DBB",
    justifyContent: "center", alignItems: "center", marginBottom: 8 },
  heroTitle: { color: ink, fontFamily: editorialSerif, fontSize: 24, lineHeight: 30, fontWeight: "700" },
  heroMeta: { color: gold, fontSize: 12, fontWeight: "800" },
  heroDetail: { color: sub, fontSize: 14, lineHeight: 20 },
  section: { backgroundColor: paint.paper, borderWidth: 1, borderColor: paint.edge, borderRadius: 15, overflow: "hidden" },
  sectionTitle: { color: gold, backgroundColor: "#1E3430", paddingHorizontal: 13, paddingVertical: 10,
    fontSize: 16, fontWeight: "700", fontFamily: editorialSerif },
  rows: { paddingHorizontal: 9, paddingBottom: 4 },
  row: { minHeight: 53, flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 8, paddingHorizontal: 5,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: paint.edge, backgroundColor: paint.paper },
  rowIcon: { width: 33, height: 33, alignItems: "center", justifyContent: "center", borderRadius: 9 },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { color: ink, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  rowDetail: { color: sub, fontSize: 12, lineHeight: 16 },
  badge: { fontSize: 12, fontWeight: "700", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, overflow: "hidden" },
  pressed: { opacity: .7 },
  admission: { borderWidth: 1, borderColor: paint.edge, backgroundColor: paint.paper, borderRadius: 15, overflow: "hidden", padding: 9 },
  steps: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingVertical: 5, paddingBottom: 9 },
  step: { flex: 1, gap: 5, alignItems: "stretch" },
  stepRule: { height: 3, borderRadius: 4, backgroundColor: paint.edge },
  stepActive: { backgroundColor: gold },
  stepText: { color: sub, textAlign: "center", fontSize: 11 },
  stepTextActive: { color: gold, fontWeight: "700" },
  filter: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 43, paddingHorizontal: 6 },
  filterLabel: { color: gold, flexShrink: 1, fontSize: 13, fontWeight: "700" },
  footnote: { paddingHorizontal: 4, color: "#BBCEC3", fontSize: 12, lineHeight: 17 },
  effort: { gap: 7, backgroundColor: paint.surface, borderRadius: 13, padding: 11, borderWidth: StyleSheet.hairlineWidth, borderColor: paint.edge },
  effortLabels: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 4 },
  effortTitle: { color: ink, fontSize: 13, fontWeight: "700" },
  effortCount: { color: sub, fontSize: 12 },
  effortBars: { flexDirection: "row", gap: 5 },
  effortBar: { flex: 1, height: 4, backgroundColor: "#615740", borderRadius: 3 },
  effortSpent: { backgroundColor: gold },
  tabs: { flexDirection: "row", gap: 5, borderColor: paint.edge, backgroundColor: paint.paper,
    borderWidth: StyleSheet.hairlineWidth, padding: 4, borderRadius: 13 },
  tab: { flex: 1, minHeight: 43, gap: 4, padding: 4, alignItems: "center", justifyContent: "center", borderRadius: 9 },
  tabActive: { backgroundColor: "#34433A" },
  tabLabel: { textAlign: "center", color: sub, fontSize: 12, fontWeight: "700" },
  reportEmpty: { padding: 10, color: sub, fontSize: 13, lineHeight: 19 },
  panelLabel: { padding: 8, color: sub, fontSize: 12, fontWeight: "700" },
  sheetSection: { color: gold, fontSize: 13, fontWeight: "700", paddingTop: 5 },
  result: { color: paint.accent, backgroundColor: "#263F36", borderRadius: 10, padding: 10, overflow: "hidden", fontSize: 13, lineHeight: 19 },
});
