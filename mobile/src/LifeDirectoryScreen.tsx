import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getEstate, getLifeActivities, type LifeActivityCategory } from "../../src/engine.ts";
import { livingHeirs, livingSuccessionLabel } from "../../src/succession.ts";
import { adoptionOptions, canRunInline, groupActivityOptions, isAdoptionApplication, showActivityInDirectory, singleDirectoryAction } from "../../src/activityNavigation.ts";
import { companionDetail } from "../../src/companions.ts";
import { adoptionStatus } from "../../src/reproduction.ts";
import { canAccessAdoption } from "../../src/lifeReproduction.ts";
import { justiceShortcut } from "../../src/justice.ts";
import { marriageSummary } from "../../src/maritalFinances.ts";
import { relationshipDuration } from "../../src/relationships.ts";
import { wardrobeProductFor } from "../../src/premiumStore.ts";
import { type Screens, useGame } from "./game";
import { useLifeActivity } from "./LifeActivitySheet";
import { activityAppearance } from "./activityAppearance";
import { HospitalCare } from "./HospitalCare";
import { adoptionOfferFor } from "./adoptionOffer";
import { willStatus } from "../../src/inheritanceActivities.ts";
import type { LifeIconName } from "./LifeIcon";
import { LifeBanner, LifeMenuRow, type LifeTone } from "./LifeMenuRow";
import { LivingSuccessionPicker } from "./LifeEpilogue";
import { RewardedRestRow } from "./RewardedRestRow";
import { ageLabel, base, gameColor as color, labels, lifeName, money, town, translation } from "./ui";

const categories = {
  hospital: { bg: "Болница", en: "Hospital", icon: "activity", tone: "coral" },
  fertility: { bg: "Репродуктивно здраве", en: "Reproductive care", icon: "heart", tone: "coral" },
  gym: { bg: "Спорт", en: "Sports", icon: "activity", tone: "jade" },
  pets: { bg: "Домашни любимци", en: "Pets", icon: "heart", tone: "gold" },
  holidays: { bg: "Почивки", en: "Holidays", icon: "place", tone: "blue" },
  family: { bg: "Любов и семейство", en: "Love and family", icon: "heart", tone: "coral" },
  adoption: { bg: "Осиновяване", en: "Adoption", icon: "people", tone: "coral" },
  fun: { bg: "Забавления", en: "Leisure", icon: "music", tone: "plum" },
  social: { bg: "Социални мрежи", en: "Social media", icon: "people", tone: "blue" },
  legacy: { bg: "Наследство", en: "Legacy", icon: "journal", tone: "gold" },
} as const satisfies Partial<Record<LifeActivityCategory, { bg: string; en: string; icon: LifeIconName; tone: LifeTone }>>;
export type ActivityCategory = keyof typeof categories;

export function activityScreenTitle(category: ActivityCategory, language: "bg" | "en") {
  return categories[category === "adoption" ? "family" : category][language];
}

export function LifeDirectoryScreen({ navigation }: NativeStackScreenProps<Screens, "More">) {
  const { session: { life }, language } = useGame();
  const [expanded, setExpanded] = useState<ActivityCategory>();
  const activity = useLifeActivity();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const options = life.finished ? [] : getLifeActivities(life).filter(option =>
    (option.category === "legacy" || (option.minAge ?? 0) <= life.age) && showActivityInDirectory(life, option));
  const openCategories = (Object.keys(categories) as ActivityCategory[]).filter(category => category !== "adoption" &&
    (category === "family" && canAccessAdoption(life) || options.some(option => option.category === category)));
  const court = justiceShortcut(life);

  return <SafeAreaView style={base.page} edges={["bottom"]} testID="life-directory">
    <ScrollView contentContainerStyle={[base.scroll, styles.directory]}>
      <LifeBanner title={lifeName(life, language)} detail={ageLabel(life.age, language) + " · " + town(life.city, language)}
        icon="place" tone="jade" scene="hills" />
      {!life.finished && <>
        <Text style={styles.section} accessibilityRole="header">{t("Външен вид", "Appearance")}</Text>
        <View style={styles.list}>
          <LifeMenuRow title={t("Гардероб", "Wardrobe")} detail={t("Прически и облекло", "Hair and outfits")}
            tone="gold" icon="wardrobe" testID="more-wardrobe" onPress={() => navigation.navigate("Premium", { id: wardrobeProductFor(life.avatar?.presentation) })} />
          <LifeMenuRow title={t("Салон", "Salon")} detail={t("Пробвай нова визия", "Try a new look")}
            tone="plum" icon="appearance" testID="open-aesthetics" onPress={() => navigation.navigate("Premium", { id: "aesthetics" })} />
        </View>
      </>}
      {!life.finished && <View style={styles.list}>
        <Text style={styles.section} accessibilityRole="header">{t("Дейности", "Activities")}</Text>
        <RewardedRestRow />
        {openCategories.map(category => {
          const option = singleDirectoryAction(category, options);
          const open = expanded === category;
          return <View key={category}>
            <LifeMenuRow title={categories[category][language]} tone={categories[category].tone} icon={categories[category].icon}
              testID={"open-activities-" + category} flat expanded={option ? open : undefined}
              onPress={() => option ? setExpanded(open ? undefined : category) : navigation.navigate("Activities", { category })} />
            {option && open && <View style={styles.inline}>
              <LifeMenuRow title={option.label[language]} {...activityAppearance(option)} flat testID={"open-" + option.id}
                onPress={() => canRunInline(option) ? activity.perform(option) : activity.open([option])}/>
            </View>}
          </View>;
        })}
        {life.age >= 10 && <LifeMenuRow title={court?.[language] ?? t("Правосъдие", "Justice")} tone="gold"
          icon="justice" testID="open-justice" onPress={() => navigation.navigate("Justice")} />}
        <LifeMenuRow title={t("След полунощ", "After Midnight")} tone="plum" icon="night" testID="more-open-night"
          onPress={() => navigation.navigate("Premium", { id: "vampire" })} />
      </View>}
      <Text style={styles.section} accessibilityRole="header">{t("Игра", "Game")}</Text>
      <LifeMenuRow title={t("Магазин", "Store")} icon="store" tone="gold" onPress={() => navigation.navigate("Store")} />
      <LifeMenuRow title={labels(language).settings} icon="settings" onPress={() => navigation.navigate("Settings")} />
      <LifeMenuRow title={t("Начало", "Home")} icon="home" testID="life-go-home" onPress={() => navigation.popTo("Home")} />
    </ScrollView>
    {activity.sheet}
  </SafeAreaView>;
}

export function ActivitiesScreen({ route, navigation }: NativeStackScreenProps<Screens, "Activities">) {
  const { session: { life }, language, saving } = useGame();
  const activity = useLifeActivity();
  const category = route.params.category === "adoption" ? "family" : route.params.category;
  const [adoptionOpen, setAdoptionOpen] = useState(route.params.category === "adoption");
  const [choosingHeir, setChoosingHeir] = useState(false);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const allOptions = getLifeActivities(life);
  const showAdoption = category === "family" && canAccessAdoption(life) && !life.finished;
  const offer = showAdoption && adoptionOpen ? adoptionOfferFor(life) : null;
  const adoption = showAdoption && adoptionOpen ? adoptionOptions(allOptions) : [];
  const options = allOptions.filter(option => option.category === category && (option.category === "legacy" || (option.minAge ?? 0) <= life.age) && showActivityInDirectory(life, option));
  const rows = groupActivityOptions(options);
  const summary = category === "family" ? marriageSummary(life) : null;
  const duration = category === "family" ? relationshipDuration(life) : null;
  const heirs = category === "legacy" ? livingHeirs(life) : [];

  return <SafeAreaView style={base.page} edges={["bottom"]} testID={"activities-" + category}>
    <ScrollView contentContainerStyle={[base.scroll, styles.directory]}>
      {category === "hospital" ? <HospitalCare {...{ life, language, options }} onOpen={activity.open}
        onCosmetic={() => navigation.navigate("Premium", { id: "aesthetics" })} /> : <>
        <LifeBanner title={lifeName(life, language)} detail={duration?.[language] ?? town(life.city, language)}
          icon={categories[category].icon} tone={categories[category].tone} />
        {showAdoption && <View>
          <LifeMenuRow title={categories.adoption[language]} icon="people" tone="coral" flat expanded={adoptionOpen}
            testID="open-activities-adoption" detail={adoptionStatus(life)?.[language]} onPress={() => setAdoptionOpen(!adoptionOpen)}/>
          {adoptionOpen && <View style={styles.inline} testID={offer ? "adoption-offer" : "adoption-actions"}>
            {offer?.match && <Text style={[base.body, styles.note]}>{offer.match[language]}</Text>}
            {adoption.map(option => <LifeMenuRow key={option.id} title={option.label[language]} flat
              testID={"open-" + option.id} {...activityAppearance(option)}
              onPress={() => isAdoptionApplication(option.id) ? activity.perform(option) : activity.open([option])}/>)}
          </View>}
        </View>}
        {summary && <Text style={styles.receipt}>{summary[language]}</Text>}
        {category === "pets" && life.lifeSystems.pets.companions?.map(pet => <View key={pet.id} style={base.card}>
          <Text style={base.section}>{pet.name[language]}</Text>
          <Text style={base.body}>{companionDetail(pet)[language]}</Text>
        </View>)}
        {category === "legacy" && <View style={styles.estate} testID="estate-summary">
          <Text style={base.muted}>{t("Нетно наследство", "Net estate")} <Text style={styles.estateValue}>{money(getEstate(life).net, language)}</Text></Text>
          <Text style={base.muted}>{t("Завещание", "Will")} <Text style={styles.estateValue}>{willStatus(life)[language]}</Text></Text>
        </View>}
        {heirs.length > 0 && <LifeMenuRow title={livingSuccessionLabel[language]} tone="gold" icon="people"
          testID="open-living-succession" disabled={saving} onPress={() => setChoosingHeir(true)} />}
        {activity.result && <Text style={styles.receipt} accessibilityLiveRegion="polite">{activity.result}</Text>}
        {rows.map(row => {
          const first = row[0];
          const title = first.branch?.label ?? first.label;
          return <LifeMenuRow key={first.branch?.id ?? first.id} title={title[language]} flat {...activityAppearance(first)}
            testID={"open-" + (first.branch?.id ?? first.id)}
            detail={row.every(option => option.blocked) ? first.blocked?.[language] : undefined} onPress={() => activity.open(row)} />;
        })}
        {!rows.length && !showAdoption && <Text style={base.muted}>{t("Все още няма достъпни дейности.", "There are no available activities yet.")}</Text>}
      </>}
    </ScrollView>
    {activity.sheet}
    {choosingHeir && heirs.length > 0 && <LivingSuccessionPicker heirs={heirs}
      onClose={() => setChoosingHeir(false)} onSwitched={() => navigation.popTo("Journal")} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  directory: { gap: 8 },
  list: { gap: 8 },
  section: { ...base.section, marginTop: 8, marginBottom: 2 },
  receipt: { ...base.body, backgroundColor: color.lightGreen, borderRadius: 12, padding: 12 },
  inline: { paddingLeft: 8 },
  estate: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingVertical: 8 },
  estateValue: { color: color.gold, fontWeight: "700" },
  note: { paddingVertical: 6, paddingHorizontal: 10 },
});
