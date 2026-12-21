import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getAvatarLook } from "../../src/avatar.ts";
import type { GameState } from "../../src/engine.ts";
import { familyTree, type FamilyMember } from "../../src/familyTree.ts";
import { personAge, personAvatarTraits, personGender, personName } from "../../src/peopleIdentity.ts";
import { getLifeAvatarLook } from "../../src/premiumLooks.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { Avatar } from "./Avatar";
import { useGame, type Screens } from "./game";
import { ageLabel, base, Button, darkGame, gameColor as color, lifeName, translation } from "./ui";

function Member({ life, language, member }: { life: GameState; language: Language; member: FamilyMember }) {
  const age = personAge(life, member.id);
  const male = personGender(life, member.id) === "male";
  const deceased = life.deceased[member.id];
  const details = [
    member.label[language], member.connection?.[language],
    member.adopted && translation(language, male ? "Осиновен" : "Осиновена", "Adopted"),
    deceased && translation(language, male ? "Починал" : "Починала", "Deceased"),
    age !== null && ageLabel(age, language),
  ].filter(Boolean).join(" · ");

  return <View style={styles.member} testID={"family-member-" + member.id}>
    <View style={styles.portrait}><Avatar look={getAvatarLook(personAvatarTraits(life, member.id), age ?? life.age)} size={33} /></View>
    <View style={styles.identity}>
      <Text style={styles.name}>{personName(life, member.id)[language]}</Text>
      <Text style={styles.detail}>{details}</Text>
    </View>
  </View>;
}

export function FamilyTreeScreen({ route }: NativeStackScreenProps<Screens, "FamilyTree">) {
  const { session, language } = useGame();
  const [extendedOpen, setExtendedOpen] = useState(false);
  const archive = route.params?.archive;
  const life = archive === undefined ? session.life : session.album[archive];
  if (!life) return <View style={base.page} />;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const { branches, partner, children, grandchildren, extended } = familyTree(life);
  const cards = (members: FamilyMember[]) => members.map(member =>
    <Member key={member.id} life={life} language={language} member={member} />);

  return <SafeAreaView style={base.page} edges={["bottom"]} testID="family-tree-screen">
    <ScrollView contentContainerStyle={base.scroll}>
      {branches.length > 0 && <View style={styles.branches}>
        {branches.map(({ side, parent, elders }) => <View key={side}
          style={[styles.branch, side === "maternal" ? styles.maternal : styles.paternal]}>
          <Text accessibilityRole="header" style={[styles.branchTitle, side === "maternal" && styles.maternalTitle]}>
            {side === "maternal" ? t("Майчина линия", "Maternal side") : t("Бащина линия", "Paternal side")}
          </Text>
          {cards(elders)}
          {parent && <Member life={life} language={language} member={parent} />}
        </View>)}
      </View>}
      <View style={[styles.lineage, styles.center]}>
        <View style={styles.member}>
          <View style={styles.portrait}><Avatar look={getLifeAvatarLook(life)} size={44} /></View>
          <View style={styles.identity}>
            <Text style={base.section} accessibilityRole="header">{lifeName(life, language)}</Text>
            <Text style={styles.detail}>{ageLabel(life.age, language)}{life.death ? " · " + t("Край на живота", "Life ended") : ""}</Text>
          </View>
        </View>
        {partner && <Member life={life} language={language} member={partner} />}
      </View>
      {children.length > 0 && <View style={styles.lineage}>
        <Text style={base.section} accessibilityRole="header">{t("Деца", "Children")}</Text>
        {cards(children)}
      </View>}
      {grandchildren.length > 0 && <View style={styles.lineage}>
        <Text style={base.section} accessibilityRole="header">{t("Внуци", "Grandchildren")}</Text>
        {cards(grandchildren)}
      </View>}
      {extended.length > 0 && <>
        <Button label={(extendedOpen ? t("Скрий другите роднини", "Hide other relatives") : t("Други роднини", "Other relatives"))
          + " · " + extended.length} secondary onPress={() => setExtendedOpen(open => !open)} />
        {extendedOpen && <View style={styles.lineage}>{cards(extended)}</View>}
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  branches: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 8 },
  branch: { flex: 1, minWidth: 132, borderLeftWidth: 2, paddingLeft: 8, gap: 6 },
  maternal: { borderColor: darkGame ? "#91617F" : "#B379A0" },
  paternal: { borderColor: darkGame ? "#617496" : "#809BC5" },
  branchTitle: { ...base.section, color: darkGame ? "#BCD0FB" : "#384A78", fontSize: 14 },
  maternalTitle: { color: darkGame ? "#E8BDEB" : "#74416C" },
  lineage: { gap: 6, borderLeftWidth: 2, borderColor: darkGame ? "#8F6946" : "#B79967", paddingLeft: 8 },
  center: { backgroundColor: darkGame ? "#3C302A" : color.surface, borderRadius: 12, padding: 8 },
  member: { flexDirection: "row", alignItems: "flex-start", gap: 7, borderRadius: 9, backgroundColor: color.surface,
    padding: 7, borderColor: color.line, borderWidth: StyleSheet.hairlineWidth },
  portrait: { borderRadius: 8, overflow: "hidden", backgroundColor: color.deep },
  identity: { flex: 1, gap: 2 },
  name: { color: color.ink, fontSize: 14, fontWeight: "700" },
  detail: { color: color.muted, fontSize: 12, lineHeight: 16 },
});
