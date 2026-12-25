import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type DimensionValue } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getAvatarLook } from "../../src/avatar.ts";
import type { GameState } from "../../src/engine.ts";
import { familyChronicle, familyTree, type FamilyChronicleEntry, type FamilyMember } from "../../src/familyTree.ts";
import { personAge, personAvatarTraits, personGender, personName } from "../../src/peopleIdentity.ts";
import { getLifeAvatarLook } from "../../src/premiumLooks.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { previousGeneration } from "../../src/succession.ts";
import { Avatar } from "./Avatar";
import { LifeIcon } from "./LifeIcon";
import { LifeMenuRow } from "./LifeMenuRow";
import { useGame, type Screens } from "./game";
import { ageLabel, base, darkGame, gameColor as color, lifeName, translation } from "./ui";

type Person = FamilyMember | "self";
type FamilyView = { life: GameState; language: Language };
type Sheet = Person | "chronicle";

const shades = darkGame
  ? { chart: "#2A2125", mat: "#DAB1DB", pat: "#ADC3E9", gold: "#F4CE93", branch: "#866853", detail: "#382B30" }
  : { chart: "#EEE9DC", mat: "#714267", pat: "#355479", gold: "#785521", branch: "#A48766", detail: "#F5EFE1" };

function identity(life: GameState, language: Language, person: Person) {
  const t = (bg: string, en: string) => translation(language, bg, en);
  if (person === "self") return {
    id: "self", name: lifeName(life, language), label: t("Ти", "You"), age: life.age,
    deceased: Boolean(life.death), look: getLifeAvatarLook(life),
    status: life.death ? t("Край на живота", "Life ended") : undefined,
  };
  const age = personAge(life, person.id);
  const male = personGender(life, person.id) === "male";
  const deceased = Boolean(life.deceased[person.id]);
  return {
    id: person.id, name: personName(life, person.id)[language], label: person.label[language], age, deceased,
    status: deceased ? t(male ? "Починал" : "Починала", "Deceased") : undefined,
    adoption: person.adopted ? t(male ? "Осиновен" : "Осиновена", "Adopted") : undefined,
    connection: person.connection?.[language],
    look: getAvatarLook(personAvatarTraits(life, person.id), age ?? life.age),
  };
}

function Portrait({ life, language, person, tint, large, onPress }: FamilyView & {
  person: Person; tint: string; large?: boolean; onPress: () => void;
}) {
  const { id, name, label, deceased, look, status } = identity(life, language, person);
  return <Pressable testID={"family-member-" + id} accessibilityRole="button"
    accessibilityLabel={[name, label, status].filter(Boolean).join(", ")} onPress={onPress}
    style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
    <View style={[styles.frame, large && styles.largeFrame, { borderColor: tint }]}>
      <View style={[styles.portrait, deceased && styles.remembered]}>
        <Avatar look={look} size={large ? 66 : 42} />
      </View>
      {deceased && <View style={styles.pin}><LifeIcon name="night" tint={shades.gold} size={14} /></View>}
    </View>
    <Text numberOfLines={1} style={[styles.personName, large && styles.mainName]}>
      {large ? name : name.split(" ")[0]}
    </Text>
    <Text numberOfLines={1} style={[styles.relation, { color: tint }]}>{label}</Text>
  </Pressable>;
}

const percent = (point: number): DimensionValue => `${point * 100}%`;

// Points are the centres of the portrait slots above and below the junction.
function Connector({ top, bottom, tint = shades.branch }: { top: number[]; bottom: number[]; tint?: string }) {
  const points = [...top, ...bottom];
  const start = Math.min(...points);
  const end = Math.max(...points);
  return <View style={styles.junction} pointerEvents="none" accessible={false}>
    <View style={[styles.crossbar, { left: percent(start), width: percent(end - start), backgroundColor: tint }]} />
    {top.map(point => <View key={point} style={[styles.stem, { top: 0, left: percent(point), backgroundColor: tint }]} />)}
    {bottom.map(point => <View key={point} style={[styles.stem, { bottom: 0, left: percent(point), backgroundColor: tint }]} />)}
  </View>;
}

function PersonList({ entries, language }: { entries: FamilyChronicleEntry[]; language: Language }) {
  const t = (bg: string, en: string) => translation(language, bg, en);
  return <View style={styles.chronicle}>{entries.map(entry =>
    <View key={entry.id} style={styles.era}>
      <View style={styles.eraMark} />
      <Text style={styles.date}>{entry.age === null ? t("Преди раждането", "Before birth")
        : entry.age === 0 ? t("При раждането", "At birth")
          : t("На " + entry.age + " г.", "At age " + entry.age)}</Text>
      <Text style={styles.eventTitle}>{entry.title[language]}</Text>
      <Text style={styles.eventCopy}>{entry.text[language]}</Text>
    </View>)}</View>;
}

function FamilySheet({ life, language, sheet, chronicle, close }: FamilyView & {
  sheet: Sheet; chronicle: FamilyChronicleEntry[]; close: () => void;
}) {
  const t = (bg: string, en: string) => translation(language, bg, en);
  const selected = sheet === "chronicle" ? null : identity(life, language, sheet);
  const entries = sheet === "chronicle" || sheet === "self" ? chronicle
    : chronicle.filter(event => event.people.includes(sheet.id));
  const about = selected && [selected.label, selected.status,
    selected.age !== null && ageLabel(selected.age, language), selected.adoption].filter(Boolean).join(" · ");
  return <Modal animationType="slide" transparent onRequestClose={close}>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
      <SafeAreaView edges={["bottom"]} style={styles.sheet} accessibilityViewIsModal testID="family-person-details">
        <View style={styles.sheetTop}>
          <View style={styles.sheetHeading}>
            {selected && <View style={styles.portrait}><Avatar look={selected.look} size={52} /></View>}
            <View style={styles.identity}>
              <Text accessibilityRole="header" style={styles.sheetName}>{selected?.name ?? t("Семейна хроника", "Family chronicle")}</Text>
              {about && <Text style={styles.sheetSubtitle}>{about}</Text>}
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Затвори", "Close")} testID="close-family-details"
            style={styles.close} onPress={close}><Text style={styles.closeMark}>×</Text></Pressable>
        </View>
        {(selected?.connection || entries.length > 0) && <ScrollView bounces={false} contentContainerStyle={styles.sheetBody}>
          {selected?.connection && <Text style={styles.connection}>{selected.connection}</Text>}
          {entries.length > 0 && <PersonList entries={entries} language={language} />}
        </ScrollView>}
      </SafeAreaView>
    </View>
  </Modal>;
}

function FamilyChart({ life, language, onPrevious }: FamilyView & { onPrevious?: () => void }) {
  const [extendedOpen, setExtendedOpen] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const { branches, partner, siblings, descendantGroups, unlinkedGrandchildren, extended } = familyTree(life);
  const moreRelatives = extended.filter(person => !siblings.some(sibling => sibling.id === person.id));
  const chronicle = familyChronicle(life);
  const anchor = partner ? .25 : .5;
  const branchPoints = branches.length === 2 ? [.25, .75] : [.5];
  const tintFor = (side: string) => side === "maternal" ? shades.mat : shades.pat;
  const card = (person: Person, tint = shades.gold, large = false) =>
    <Portrait key={person === "self" ? person : person.id} {...{ life, language, person, tint, large }} onPress={() => setSheet(person)} />;
  const grandparents = branches.some(branch => branch.elders.length > 0);

  return <>
    <ScrollView contentContainerStyle={styles.scroll}>
      {onPrevious && life.succession && <LifeMenuRow
        title={life.succession.from.child || life.succession.from.living
          ? t("Предишно поколение", "Previous generation") : t("Животът, от който наследи", "Life you inherited from")}
        detail={life.succession.from.name[language]} icon="journal" tone="gold"
        testID="family-previous-generation" onPress={onPrevious} />}
      <View style={styles.chart} testID="family-pedigree">
        {branches.length > 0 && <>
          <View style={styles.slots}>{branches.map(({ side }) => <Text key={side}
            style={[styles.branchTitle, { color: tintFor(side) }]}>
            {side === "maternal" ? t("Майчина линия", "Maternal line") : t("Бащина линия", "Paternal line")}
          </Text>)}</View>
          {grandparents && <>
            <View style={styles.slots}>{branches.map(({ side, elders }) => <View key={side} style={[styles.slots, styles.slot]}>
              {elders.map(ancestor => card(ancestor, tintFor(side)))}
            </View>)}</View>
            <View style={styles.slots}>{branches.map(({ side, elders }) => <View key={side} style={styles.slot}>
              {elders.length > 0 && <Connector tint={tintFor(side)} top={elders.length > 1 ? [.25, .75] : [.5]} bottom={[.5]} />}
            </View>)}</View>
          </>}
          <View style={styles.slots}>{branches.map(({ side, parent }) => parent ? card(parent, tintFor(side)) :
            <View key={side} style={styles.unknown}>
              <View style={[styles.unknownPortrait, { borderColor: tintFor(side) }]}>
                <LifeIcon name="account" tint={tintFor(side)} size={18} />
              </View>
              <Text style={styles.relation}>{side === "maternal" ? t("Майка", "Mother") : t("Баща", "Father")}</Text>
              <Text style={styles.unknownLabel}>{t("Няма запис", "No record")}</Text>
            </View>)}</View>
          <Connector top={branchPoints} bottom={[anchor]} />
        </>}
        <View style={styles.centralRow}>
          {partner && <View style={styles.partnerLink} pointerEvents="none">
            <LifeIcon name="heart" tint={shades.gold} size={17} />
          </View>}
          {card("self", shades.gold, true)}
          {partner && card(partner, shades.gold, true)}
        </View>
        {descendantGroups.length > 0 && <>
          <Connector top={[anchor]} bottom={[.05]} />
          <View style={styles.descendantHeading}>
            <View pointerEvents="none" style={styles.headingRail} />
            <Text accessibilityRole="header" style={styles.descendantTitle}>{t("Деца", "Children")}</Text>
          </View>
          <View style={styles.descendants}>{descendantGroups.map(({ child, grandchildren }, index) =>
            <View key={child.id} style={styles.descendant}>
              <View pointerEvents="none" style={[styles.descendantRail, index === descendantGroups.length - 1 && styles.railEnd]} />
              <View pointerEvents="none" style={styles.descendantArm} />
              <View style={styles.slots}>{card(child)}</View>
              {grandchildren.length > 0 && <>
                <Connector top={[.5]} bottom={grandchildren.map((_, index) => (index + .5) / grandchildren.length)} />
                <View style={styles.slots}>{grandchildren.map(person => card(person, shades.mat))}</View>
              </>}
            </View>)}</View>
        </>}
      </View>
      {unlinkedGrandchildren.length > 0 && <View style={styles.chart}>
        <Text accessibilityRole="header" style={styles.descendantTitle}>{t("Внуци", "Grandchildren")}</Text>
        <View style={styles.otherPeople}>{unlinkedGrandchildren.map(person =>
          <View key={person.id} style={styles.otherSlot}>{card(person, shades.mat)}</View>)}</View>
      </View>}
      {siblings.length > 0 && <View style={[styles.chart, styles.siblings]}>
        <Text accessibilityRole="header" style={styles.descendantTitle}>{t("Братя и сестри", "Siblings")}</Text>
        <View style={styles.otherPeople}>{siblings.map(person =>
          <View key={person.id} style={styles.otherSlot}>{card(person, shades.mat)}</View>)}</View>
      </View>}
      {chronicle.length > 0 && <Pressable accessibilityRole="button" testID="open-family-chronicle" style={styles.action}
        onPress={() => setSheet("chronicle")}>
        <LifeIcon name="journal" tint={shades.gold} size={22} />
        <Text style={styles.actionLabel}>{t("Семейна хроника", "Family chronicle")}</Text>
        <LifeIcon name="chevron" tint={shades.gold} size={16} />
      </Pressable>}
      {moreRelatives.length > 0 && <>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: extendedOpen }} style={styles.action}
          onPress={() => setExtendedOpen(open => !open)}>
          <LifeIcon name="people" tint={shades.pat} size={22} />
          <Text style={styles.actionLabel}>{t("Други роднини", "Other relatives")}</Text>
          <Text style={styles.otherCount}>{extendedOpen ? "−" : moreRelatives.length}</Text>
        </Pressable>
        {extendedOpen && <View style={[styles.chart, styles.otherPeople]}>{moreRelatives.map(person =>
          <View key={person.id} style={styles.otherSlot}>{card(person, shades.pat)}</View>)}</View>}
      </>}
    </ScrollView>
    {sheet && <FamilySheet {...{ life, language, sheet, chronicle }} close={() => setSheet(null)} />}
  </>;
}

export function FamilyTreeScreen({ route, navigation }: NativeStackScreenProps<Screens, "FamilyTree">) {
  const { session, language } = useGame();
  const archive = route.params?.archive;
  const life = archive === undefined ? session.life : session.album[archive];
  if (!life) return <View style={base.page} />;
  const previous = previousGeneration(life, session.album);
  return <SafeAreaView style={base.page} edges={["bottom"]} testID="family-tree-screen">
    <FamilyChart key={life.seed} {...{ life, language }}
      onPrevious={previous === undefined ? undefined : () => navigation.push("FamilyTree", { archive: previous })} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  scroll: { ...base.scroll, maxWidth: 620, gap: 10 },
  chart: { backgroundColor: shades.chart, borderColor: color.line, borderWidth: 1, borderRadius: 22, padding: 12, paddingVertical: 16 },
  slots: { flexDirection: "row" },
  slot: { flex: 1 },
  branchTitle: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "700", paddingBottom: 10 },
  person: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "flex-start", gap: 2, paddingHorizontal: 2, paddingVertical: 3 },
  pressed: { opacity: .7 },
  frame: { borderWidth: 1, borderRadius: 17, padding: 3, backgroundColor: shades.detail, marginBottom: 3 },
  largeFrame: { borderRadius: 21, padding: 4 },
  portrait: { borderRadius: 13, overflow: "hidden", backgroundColor: color.deep },
  remembered: { opacity: .65 },
  pin: { position: "absolute", bottom: -3, right: -5, padding: 2, borderRadius: 10, backgroundColor: shades.chart },
  personName: { color: color.ink, fontSize: 13, fontWeight: "800", maxWidth: "100%", textAlign: "center" },
  mainName: { fontSize: 16 },
  relation: { color: color.muted, fontSize: 11, fontWeight: "600", maxWidth: "100%", textAlign: "center" },
  unknown: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 3 },
  unknownPortrait: { width: 50, height: 50, alignItems: "center", justifyContent: "center", borderWidth: 1,
    borderStyle: "dashed", borderRadius: 17, marginBottom: 3 },
  unknownLabel: { color: color.muted, fontSize: 10 },
  centralRow: { flexDirection: "row", justifyContent: "center" },
  partnerLink: { position: "absolute", left: "25%", right: "25%", top: 31, height: 19, backgroundColor: shades.chart,
    borderBottomWidth: 1, borderColor: shades.branch, alignItems: "center" },
  junction: { height: 17, position: "relative" },
  crossbar: { position: "absolute", top: 8, height: 1 },
  stem: { position: "absolute", width: 1, height: 9 },
  descendantTitle: { color: shades.gold, textAlign: "center", fontWeight: "800", fontSize: 13, marginBottom: 8 },
  descendantHeading: { position: "relative" },
  headingRail: { position: "absolute", left: "5%", top: 0, bottom: 0, width: 1, backgroundColor: shades.branch },
  descendants: { gap: 5 },
  descendant: { padding: 5, marginHorizontal: "5%" },
  descendantRail: { position: "absolute", left: 0, top: 0, bottom: -5, width: 1, backgroundColor: shades.branch },
  railEnd: { bottom: undefined, height: 32 },
  descendantArm: { position: "absolute", left: 0, right: "50%", top: 31, height: 1, backgroundColor: shades.branch },
  siblings: { paddingVertical: 11 },
  otherPeople: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
  otherSlot: { width: "25%", flexDirection: "row" },
  action: { ...base.card, flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  actionLabel: { ...base.section, flex: 1, fontSize: 14 },
  otherCount: { color: color.muted, fontWeight: "700", fontSize: 14 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "#100B0FAD" },
  sheet: { maxHeight: "80%", backgroundColor: shades.chart, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 17, paddingTop: 10, borderColor: color.line, borderWidth: 1 },
  sheetTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 55, marginBottom: 10 },
  sheetHeading: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  identity: { flex: 1, gap: 3 },
  sheetName: { ...base.section, fontSize: 20 },
  sheetSubtitle: { color: color.muted, fontSize: 13 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: shades.detail, borderRadius: 22 },
  closeMark: { color: color.ink, fontSize: 24, lineHeight: 28 },
  sheetBody: { paddingBottom: 16, gap: 14 },
  connection: { ...base.body, color: shades.pat, fontSize: 14, lineHeight: 20 },
  chronicle: { paddingLeft: 6 },
  era: { borderLeftWidth: 1, borderColor: shades.branch, paddingLeft: 12, paddingBottom: 14, position: "relative", gap: 3 },
  eraMark: { position: "absolute", top: 5, left: -4, width: 7, height: 7, borderRadius: 4, backgroundColor: shades.gold },
  date: { color: shades.gold, fontSize: 12, fontWeight: "700" },
  eventTitle: { color: color.ink, fontSize: 15, fontWeight: "800" },
  eventCopy: { ...base.body, fontSize: 14, lineHeight: 20 },
});
