import { useState, type ReactNode } from "react";
import { ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import type { GameState, LifeActivityOption } from "../../src/engine.ts";
import { healthCaseActions } from "../../src/lifeCare.ts";
import { conditionLabel, healthCareStatus, scheduledHealthReviews } from "../../src/lifeHealth.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { editorialSerif, ageLabel, base, darkGame, gameColor as color, lifeName, money, town, translation } from "./ui";

type Props = {
  life: GameState;
  language: Language;
  options: LifeActivityOption[];
  onOpen: (options: LifeActivityOption[]) => void;
  onCosmetic: () => void;
};

const clinicArt = require("../../public/art/health-clinic.webp");
const primaryCare = new Set(["hospital.gp", "hospital.clinic", "hospital.physical-check"]);
const wellness = new Set(["hospital.family-support", "hospital.relax", "hospital.massage"]);
const icons: Partial<Record<string, LifeIconName>> = {
  "hospital.gp": "phone",
  "hospital.clinic": "stethoscope",
  "hospital.physical-check": "stethoscope",
  "hospital.sti-test": "science",
  "hospital.sti-treatment": "journal",
  "hospital.emergency": "heart",
  "hospital.therapy": "people",
  "hospital.psychology": "people",
  "hospital.psychiatrist": "account",
  "hospital.eyes": "eye",
  "hospital.vision-check": "eye",
  "hospital.dental": "tooth",
  "hospital.cardiology": "heart",
  "hospital.endocrinology": "science",
  "hospital.orthopaedics": "activity",
  "hospital.treatment": "journal",
  "hospital.follow-up": "agenda",
  "hospital.family-support": "phone",
  "hospital.relax": "night",
  "hospital.massage": "appearance",
  "hospital.cosmetic": "appearance",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.section}>
    <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
    <View style={styles.panel}>{children}</View>
  </View>;
}

function VisitRow({ title, detail, note, icon, onPress, testID, urgent = false }: {
  title: string; detail?: string; note?: string; icon: LifeIconName; onPress: () => void; testID?: string; urgent?: boolean;
}) {
  const accent = urgent ? color.red : color.green;
  return <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
    style={({ pressed }) => [styles.room, pressed && styles.pressed]}>
    <View style={[styles.roomIcon, urgent && styles.urgentIcon]}><LifeIcon name={icon} tint={accent} size={20} /></View>
    <View style={styles.roomCopy}>
      <Text style={[styles.roomTitle, urgent && { color: accent }]}>{title}</Text>
      {detail && <Text style={styles.roomDetail}>{detail}</Text>}
      {note && <Text style={styles.roomNote}>{note}</Text>}
    </View>
    <LifeIcon name="chevron" tint={accent} size={15} />
  </Pressable>;
}

export function HospitalCare({ life, language, options, onOpen, onCosmetic }: Props) {
  const [tab, setTab] = useState<"visits" | "record">("visits");
  const t = (bg: string, en: string) => translation(language, bg, en);
  const status = healthCareStatus(life);
  const caseIds = new Set(healthCaseActions(life).map(option => option.id));
  const active = options.filter(option => caseIds.has(option.id));
  const available = options.filter(option => !caseIds.has(option.id));
  const sexualHealth = available.filter(option => option.id.startsWith("hospital.sti-"));
  const reception = available.filter(option => primaryCare.has(option.id));
  const clinics = available.filter(option => !primaryCare.has(option.id) && !wellness.has(option.id)
    && option.id !== "hospital.cosmetic" && !option.id.startsWith("hospital.sti-"));
  const recovery = available.filter(option => wellness.has(option.id));
  const cosmetic = available.find(option => option.id === "hospital.cosmetic");
  const reviews = scheduledHealthReviews(life);
  const visits = tab === "record"
    ? life.history.filter(entry => entry.kind === "action" && entry.id.startsWith("hospital.")
      && entry.id !== "hospital.family-support" && entry.id !== "hospital.grandma").slice(-8).reverse()
    : [];
  const row = (option: LifeActivityOption) => (
    <VisitRow key={option.id} title={option.label[language]} icon={icons[option.id] ?? "activity"}
      urgent={option.id === "hospital.emergency"}
      detail={option.id === "hospital.family-support" ? option.description[language] : undefined}
      note={option.blocked?.[language] ?? (option.cashDelta < 0 ? money(-option.cashDelta, language) : undefined)}
      testID={"open-" + option.id} onPress={() => onOpen([option])} />
  );

  return <View style={styles.clinic}>
    <ImageBackground source={clinicArt} style={styles.hero} imageStyle={styles.heroImage}>
      <View style={[StyleSheet.absoluteFill, styles.shade]} pointerEvents="none" />
      <View style={styles.heroIcon}><LifeIcon name="activity" tint="#C7EDCF" size={23} /></View>
      <Text accessibilityRole="header" style={styles.heroTitle}>{lifeName(life, language)}</Text>
      <Text style={styles.heroMeta}>{town(life.city, language)} · {ageLabel(life.age, language)}</Text>
    </ImageBackground>

    {status && <View style={[styles.case, status.urgent && styles.urgentCase]} testID="hospital-current-case">
      <Text style={[styles.caseState, status.urgent && { color: color.red }]}>
        {status.attention ? t("Текущ случай", "Current case") : t("Проследяване", "Monitoring")}
      </Text>
      <Text accessibilityRole="header" style={base.section}>{status.title[language]}</Text>
      <Text style={base.muted}>{status.detail[language]}</Text>
      {active.length > 0 && <View style={styles.casePanel}>{active.map(row)}</View>}
    </View>}

    <View style={styles.tabs}>
      {([
        ["visits", t("Посещения", "Visits"), "activity"],
        ["record", t("Здравен картон", "Health record"), "journal"],
      ] as const).map(([id, title, icon]) => (
        <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
          testID={"hospital-tab-" + id} onPress={() => setTab(id)} style={[styles.tab, tab === id && styles.activeTab]}>
          <LifeIcon name={icon} tint={tab === id ? color.green : color.muted} size={17} />
          <Text style={[styles.tabText, tab === id && { color: color.ink }]}>{title}</Text>
        </Pressable>
      ))}
    </View>

    {tab === "visits" ? <>
      {sexualHealth.length > 0 && <Section title={t("Сексуално здраве", "Sexual health")}>{sexualHealth.map(row)}</Section>}
      {reception.length > 0 && <Section title={t("Личен лекар и профилактика", "Primary care and screening")}>{reception.map(row)}</Section>}
      {clinics.length > 0 && <Section title={t("Специалисти", "Specialists")}>{clinics.map(row)}</Section>}
      {recovery.length > 0 && <Section title={t("Подкрепа и почивка", "Support and wellbeing")}>{recovery.map(row)}</Section>}
      {cosmetic && <Section title={t("Естетична клиника", "Aesthetics Clinic")}>
        {row(cosmetic)}
        <VisitRow title={t("Виж процедурите", "Browse procedures")} icon="appearance" onPress={onCosmetic} testID="hospital-open-aesthetics" />
      </Section>}
      {options.length === 0 && <Text style={base.muted}>{t("В момента няма достъпни посещения.", "No visits are available right now.")}</Text>}
    </> : <>
      {reviews.length > 0 && <Section title={t("Контролни прегледи", "Follow-up appointments")}>
        {reviews.map(review => (
          <View key={review.id + "-" + review.since} style={styles.recordRow}>
            <Text style={styles.roomTitle}>{conditionLabel(review)[language]}</Text>
            <Text style={base.muted}>{t("Контролен преглед на " + review.care.due + " г.", "Follow-up at age " + review.care.due)}</Text>
          </View>
        ))}
      </Section>}
      <Section title={t("Последни посещения", "Recent visits")}>
        {visits.map((visit, index) => (
          <View key={visit.id + "-" + visit.age + "-" + index} style={styles.recordRow}>
            <View style={styles.recordLine}>
              <Text style={styles.roomTitle}>{visit.title[language]}</Text>
              <Text style={styles.recordAge}>{ageLabel(visit.age, language)}</Text>
            </View>
            <Text style={base.muted}>{visit.text[language]}</Text>
          </View>
        ))}
        {visits.length === 0 && <Text style={styles.empty}>{t("Първият преглед ще се запише тук.", "Your first visit will appear here.")}</Text>}
      </Section>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  clinic: { gap: 14 },
  hero: { minHeight: 159, borderWidth: StyleSheet.hairlineWidth, borderColor: "#547260", borderRadius: 16,
    overflow: "hidden", justifyContent: "flex-end", padding: 14, gap: 4, backgroundColor: "#233D34" },
  heroImage: { borderRadius: 16 },
  shade: { backgroundColor: "#122A21AB" },
  heroIcon: { width: 41, height: 41, alignItems: "center", justifyContent: "center",
    borderRadius: 13, backgroundColor: "#193A2FDD", borderWidth: StyleSheet.hairlineWidth, borderColor: "#C7EDCF80", marginBottom: 5 },
  heroTitle: { color: "#FFF7EA", fontFamily: editorialSerif, fontSize: 24, fontWeight: "700" },
  heroMeta: { color: "#DCEEE1", fontSize: 13, fontWeight: "600" },
  case: { borderColor: darkGame ? "#527366" : "#B9D2C0", borderWidth: 1, borderRadius: 13,
    backgroundColor: color.lightGreen, padding: 12, gap: 5 },
  urgentCase: { backgroundColor: darkGame ? "#432D31" : "#F7E6E0", borderColor: darkGame ? "#84545B" : "#D6A9A1" },
  caseState: { color: color.green, fontWeight: "800", fontSize: 12 },
  casePanel: { marginTop: 4, borderRadius: 10, overflow: "hidden", backgroundColor: color.surface },
  tabs: { flexDirection: "row", gap: 5, padding: 4, borderRadius: 13, backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  tab: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center",
    minHeight: 42, borderRadius: 9, paddingHorizontal: 5, gap: 6 },
  activeTab: { backgroundColor: color.lightGreen },
  tabText: { color: color.muted, fontSize: 13, fontWeight: "800" },
  section: { gap: 6 },
  sectionTitle: { color: color.ink, fontFamily: editorialSerif, fontSize: 17, fontWeight: "700", paddingLeft: 2 },
  panel: { backgroundColor: color.surface, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, overflow: "hidden" },
  room: { flexDirection: "row", alignItems: "center", minHeight: 57, paddingVertical: 8, paddingHorizontal: 11,
    gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  roomIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: color.lightGreen, alignItems: "center", justifyContent: "center" },
  urgentIcon: { backgroundColor: darkGame ? "#523941" : "#F7E6E0" },
  roomCopy: { flex: 1, gap: 2 },
  roomTitle: { flexShrink: 1, color: color.ink, fontSize: 15, lineHeight: 20, fontWeight: "700" },
  roomDetail: { color: color.muted, fontSize: 13, lineHeight: 18 },
  roomNote: { color: color.muted, fontSize: 12, lineHeight: 17 },
  pressed: { opacity: .7 },
  recordRow: { padding: 11, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  recordLine: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  recordAge: { color: color.green, fontSize: 12, fontWeight: "700" },
  empty: { ...base.muted, padding: 11 },
});
