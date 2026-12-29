import { useMemo, useState } from "react";
import { Pressable, ScrollView, SectionList, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getAvatarLook } from "../../src/avatar.ts";
import { currentCaregiver } from "../../src/birthFamily.ts";
import { contactDetails } from "../../src/contactLives.ts";
import { getLifeActivities, getPersonActivities, type GameState } from "../../src/engine.ts";
import { marriageSummary } from "../../src/maritalFinances.ts";
import { deathCauses } from "../../src/mortality.ts";
import { getPeople, type Person } from "../../src/peopleDirectory.ts";
import { isContactId, personAvatarTraits, personCity, personName } from "../../src/peopleIdentity.ts";
import { reconciliationStatus } from "../../src/reconciliation.ts";
import { childSuccessionLabel, livingHeirs } from "../../src/succession.ts";
import { vampirePersonActions } from "../../src/premiumVampire.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { Avatar } from "./Avatar";
import { activityAppearance } from "./activityAppearance";
import { datingProfiles, groupActivityOptions, lifeNavigationCopy } from "../../src/activityNavigation.ts";
import { useLifeActivity } from "./LifeActivitySheet";
import { LifeIcon } from "./LifeIcon";
import { LifeMenuRow } from "./LifeMenuRow";
import { LivingSuccessionPicker } from "./LifeEpilogue";
import { NightRow, useNightActivity } from "./NightLifeScreen";
import { type Screens, useGame } from "./game";
import { ageLabel, base, color as originalColor, darkGame, gameColor as color, town, translation } from "./ui";

function Portrait({ life, person, size }: { life: GameState; person: Person; size: number }) {
  const look = useMemo(() => getAvatarLook(personAvatarTraits(life, person.id), person.portraitAge),
    [life, person.id, person.portraitAge]);
  return <View style={styles.portrait}><Avatar look={look} size={size} /></View>;
}

function Bond({ score }: { score: NonNullable<Person["score"]> }) {
  const tint = score.value < 25 ? color.red : score.value < 45 ? "#9D5D27" : score.value < 60 ? "#8B6B25" : color.green;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={score.label}
    accessibilityValue={{ min: 0, max: 100, now: score.value }} style={styles.bond}>
    <View style={{ width: score.value + "%", height: "100%", backgroundColor: tint }} />
  </View>;
}

function PersonRow({ life, person, language, onPress }: {
  life: GameState; person: Person; language: Language; onPress: () => void;
}) {
  return <Pressable testID={"person-" + person.id} accessibilityRole="button"
    onPress={onPress} style={({ pressed }) => [styles.personRow, pressed && styles.pressed]}>
    <Portrait life={life} person={person} size={52} />
    <View style={styles.personCopy}>
      <Text style={styles.name}>{person.name}</Text>
      <Text style={styles.detail}>{person.status}{!person.death && " · " + town(personCity(life, person.id), language)}</Text>
      {person.score && <Bond score={person.score} />}
    </View>
    <LifeIcon name="chevron" tint={color.muted} size={16} />
  </Pressable>;
}

export function PeopleScreen({ navigation }: NativeStackScreenProps<Screens, "People">) {
  const { session: { life }, language } = useGame();
  const activity = useLifeActivity(id => navigation.push("Person", { id }));
  const t = (bg: string, en: string) => translation(language, bg, en);
  const people = useMemo(() => getPeople(life, language), [life, language]);
  const groups = people.filter(group => group.people.length > 0).map(group => ({ title: group.title, data: group.people }));
  const adultLinks = !life.finished && people.some(group => group.dating);
  const dates = adultLinks ? datingProfiles(getLifeActivities(life)) : [];

  return <SafeAreaView style={base.page} edges={["bottom"]} testID="people-screen">
    <SectionList sections={groups} keyExtractor={person => person.id} stickySectionHeadersEnabled={false}
      contentContainerStyle={[base.scroll, styles.directory]}
      ListHeaderComponent={<View style={styles.group}>
        {dates.length > 0 && <LifeMenuRow title={lifeNavigationCopy.dating[language]} icon="heart" tone="coral"
          testID="open-dating" onPress={() => activity.open(dates)} />}
        {adultLinks && <>
          <LifeMenuRow title={lifeNavigationCopy.family[language]} icon="people" tone="coral" testID="family-relationships"
            onPress={() => navigation.navigate("Activities", { category: "family" })} />
          <LifeMenuRow title={lifeNavigationCopy.legacy[language]} icon="journal" tone="gold" testID="open-legacy"
            onPress={() => navigation.navigate("Activities", { category: "legacy" })} />
        </>}
        {darkGame && <LifeMenuRow title={t("Родословно дърво", "Family tree")} icon="people" tone="plum"
          testID="open-family-tree" onPress={() => navigation.navigate("FamilyTree")} />}
        {life.birthFamily && life.age < 18 && !currentCaregiver(life)
          && <Text style={styles.notice}>{t("За теб се грижи приемно семейство.", "A foster family is looking after you.")}</Text>}
      </View>}
      renderSectionHeader={({ section }) => <Text style={styles.section} accessibilityRole="header">{section.title}</Text>}
      renderItem={({ item }) => <PersonRow life={life} person={item} language={language}
        onPress={() => navigation.push("Person", { id: item.id })} />}
      ListEmptyComponent={<Text style={base.muted}>{t("Познатите ти ще се появят тук.", "The people you meet will appear here.")}</Text>}
    />
    {activity.sheet}
  </SafeAreaView>;
}

export function PersonScreen({ navigation, route }: NativeStackScreenProps<Screens, "Person">) {
  const { session: { life }, language, saving } = useGame();
  const [confirmHandoff, setConfirmHandoff] = useState(false);
  const activity = useLifeActivity();
  const nightActivity = useNightActivity();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const person = useMemo(() => getPeople(life, language).flatMap(group => group.people)
    .find(row => row.id === route.params.id), [life, language, route.params.id]);
  if (!person) return <View style={base.page} />;
  const city = personCity(life, person.id);
  const info = person.death ? null : contactDetails(life, person.id);
  const relationship = info?.relationship;
  const actions = life.finished || person.death ? [] : groupActivityOptions(getPersonActivities(life, person.id)
    .filter(option => (option.minAge ?? 0) <= life.age));
  const heir = livingHeirs(life).find(candidate => candidate.id === person.id);
  const nightActions = nightActivity.owned ? vampirePersonActions(life, life.premium?.vampire, person.id) : [];
  const finances = life.lifeSystems.family.partner === person.id ? marriageSummary(life) : null;
  const reconciliation = isContactId(person.id) ? reconciliationStatus(life, person.id) : null;
  const assets = life.lifeSystems.assets.transfers?.filter(transfer => transfer.recipient === person.id);

  return <SafeAreaView style={base.page} edges={["bottom"]} testID="person-screen">
    <ScrollView contentContainerStyle={base.scroll}>
      <View style={styles.profile}>
        <Portrait life={life} person={person} size={80} />
        <View style={styles.personCopy}>
          <Text style={[base.heading, styles.profileName]} accessibilityRole="header">{person.name}</Text>
          <Text style={styles.profileDetail}>{person.status}</Text>
          {person.death
            ? <Text style={styles.profileDetail}>{deathCauses[person.death.cause][language]}</Text>
            : <Text style={styles.profileDetail}>{ageLabel(person.portraitAge, language)} · {town(city, language)}</Text>}
          {person.score && <Bond score={person.score} />}
        </View>
      </View>
      {(info?.education || info?.work || relationship || finances || reconciliation || (info?.children.length ?? 0) > 0) &&
        <View style={base.card}>
          {info?.education && <Text style={base.body}>{info.education[language]}</Text>}
          {info?.work && <Text style={base.body}>{info.work[language]}</Text>}
          {info?.formerWork && <Text style={base.body}>{info.formerWork[language]}</Text>}
          {relationship && <Text style={base.body}>{life.deceased[relationship.partner]
            ? t("Партньорът е починал", "Partner has died")
            : (relationship.married ? t("В брак с ", "Married to ") : t("Във връзка с ", "In a relationship with "))
              + personName(life, relationship.partner)[language]}</Text>}
          {!!info?.children.length && <Text style={base.body}>{t("Деца", "Children")} · {info.children.map(child => child.name[language]).join(", ")}</Text>}
          {finances && <Text style={base.body}>{finances[language]}</Text>}
          {reconciliation && <Text style={base.body}>{reconciliation[language]}</Text>}
        </View>}
      {!!info?.biography.length && <View style={styles.biography}>
        <Text style={base.section} accessibilityRole="header">{t("Живот и семейство", "Life and family")}</Text>
        {info.biography.map(line => <Text style={base.body} key={line.en}>{line[language]}</Text>)}
      </View>}
      {activity.result && <Text style={styles.notice} accessibilityLiveRegion="polite" testID="person-result">{activity.result}</Text>}
      {nightActions.length > 0 && <View style={styles.group}>
        <Text style={styles.section} accessibilityRole="header">{t("След полунощ", "After Midnight")}</Text>
        {nightActions.map(action => <NightRow key={action.id} label={action.label[language]} detail={action.disabled?.[language]}
          testID={"premium-action-" + action.id} onPress={() => nightActivity.open(action.id)} />)}
      </View>}
      {(heir || actions.length > 0) && <View style={styles.group}>
        <Text style={styles.section} accessibilityRole="header">{t("Действия", "Activities")}</Text>
        {heir && <LifeMenuRow title={childSuccessionLabel[language]} tone="gold" icon="people"
          testID="person-switch-to-child" disabled={saving} onPress={() => setConfirmHandoff(true)} />}
        {actions.map(row => {
          const action = row[0];
          const title = row.length > 1 || action.branch?.id === "persuade" ? action.branch?.label ?? action.label : action.label;
          return <LifeMenuRow key={action.branch?.id ?? action.id} title={title[language]} {...activityAppearance(action)}
            detail={row.length === 1 ? action.blocked?.[language] : undefined}
            testID={"activity-" + (action.branch?.id ?? action.id)} onPress={() => activity.open(row)} />;
        })}
      </View>}
      {!!assets?.length && <View style={base.card}>
        <Text accessibilityRole="header" style={base.section}>{t("Получени притежания", "Received assets")}</Text>
        {assets.map(({ item, age }, i) => <Text key={i} style={base.body}>{item[language]} · {ageLabel(age, language)}</Text>)}
      </View>}
    </ScrollView>
    {activity.sheet}
    {nightActivity.sheet}
    {confirmHandoff && heir && <LivingSuccessionPicker heirs={[heir]} target={heir.id}
      onClose={() => setConfirmHandoff(false)} onSwitched={() => navigation.popTo("Journal")} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  directory: { gap: 7 },
  section: { ...base.section, marginTop: 10, marginBottom: 3 },
  group: { gap: 8 },
  personRow: {
    minHeight: 69, flexDirection: "row", alignItems: "center", gap: 11,
    backgroundColor: color.surface, borderRadius: 13, padding: 9, borderWidth: 1, borderColor: color.line,
  },
  pressed: { backgroundColor: color.lightGreen },
  personCopy: { flex: 1, gap: 3 },
  portrait: { borderRadius: 12, overflow: "hidden" },
  name: { color: color.ink, fontSize: 16, fontWeight: "800" },
  detail: { color: color.muted, fontSize: 13, lineHeight: 17 },
  bond: { height: 5, maxWidth: 128, overflow: "hidden", borderRadius: 4, backgroundColor: color.line, marginTop: 3 },
  notice: { ...base.body, backgroundColor: color.lightGreen, padding: 12, borderRadius: 12 },
  profile: { padding: 14, gap: 14, backgroundColor: darkGame ? "#45303F" : color.deep, borderRadius: 18, flexDirection: "row", alignItems: "center" },
  profileName: { color: originalColor.surface, fontSize: 23 },
  profileDetail: { color: "#DFE7D7", fontSize: 14, lineHeight: 19 },
  biography: { gap: 7, borderTopWidth: 1, borderColor: color.line, paddingTop: 10 },
});
