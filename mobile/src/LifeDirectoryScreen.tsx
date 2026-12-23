import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getLifeActivities, type LifeActivityCategory } from "../../src/engine.ts";
import { justiceShortcut } from "../../src/justice.ts";
import { marriageSummary } from "../../src/maritalFinances.ts";
import { relationshipDuration } from "../../src/relationships.ts";
import { wardrobeProductFor } from "../../src/premiumStore.ts";
import { type Screens, useGame } from "./game";
import { groupActivityOptions, useLifeActivity } from "./LifeActivitySheet";
import { activityAppearance } from "./activityAppearance";
import { HospitalCare } from "./HospitalCare";
import { adoptionOfferFor } from "./adoptionOffer";
import { EstateSummary } from "./EstateSummary";
import type { LifeIconName } from "./LifeIcon";
import { LifeBanner, LifeMenuRow, type LifeTone } from "./LifeMenuRow";
import { ageLabel, base, darkGame, gameColor as color, labels, lifeName, town, translation } from "./ui";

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
  return categories[category][language];
}

export function LifeDirectoryScreen({ navigation }: NativeStackScreenProps<Screens, "More">) {
  const { session: { life }, language } = useGame();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const options = life.finished ? [] : getLifeActivities(life);
  const openCategories = (Object.keys(categories) as ActivityCategory[]).filter(category => options.some(option =>
    option.category === category && (option.minAge ?? 0) <= life.age));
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
        {openCategories.map(category => <LifeMenuRow key={category} title={categories[category][language]}
          tone={categories[category].tone} icon={categories[category].icon}
          testID={"open-activities-" + category}
          onPress={() => navigation.navigate("Activities", { category })} />)}
        {life.age >= 10 && <LifeMenuRow title={court?.[language] ?? t("Правосъдие", "Justice")} tone="gold"
          icon="justice" testID="open-justice" onPress={() => navigation.navigate("Justice")} />}
        <LifeMenuRow title={t("След полунощ", "After Midnight")} tone="plum" icon="night"
          onPress={() => navigation.navigate("Premium", { id: "vampire" })} />
      </View>}
      <Text style={styles.section} accessibilityRole="header">{t("Игра", "Game")}</Text>
      <LifeMenuRow title={t("Магазин", "Store")} icon="store" tone="gold" onPress={() => navigation.navigate("Store")} />
      <LifeMenuRow title={labels(language).settings} icon="settings" onPress={() => navigation.navigate("Settings")} />
      <LifeMenuRow title={t("Начало", "Home")} icon="home" testID="life-go-home" onPress={() => navigation.popTo("Home")} />
    </ScrollView>
  </SafeAreaView>;
}

export function ActivitiesScreen({ route, navigation }: NativeStackScreenProps<Screens, "Activities">) {
  const { session: { life }, language } = useGame();
  const activity = useLifeActivity();
  const category = route.params.category;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const offer = category === "adoption" ? adoptionOfferFor(life) : null;
  const offerActions = new Set(offer?.options.map(option => option.id));
  const options = getLifeActivities(life).filter(option =>
    option.category === category && (option.minAge ?? 0) <= life.age && !offerActions.has(option.id));
  const rows = groupActivityOptions(options);
  const summary = category === "family" ? marriageSummary(life) : null;
  const duration = category === "family" ? relationshipDuration(life) : null;
  return <SafeAreaView style={base.page} edges={["bottom"]} testID={"activities-" + category}>
    <ScrollView contentContainerStyle={[base.scroll, styles.directory]}>
      {category === "hospital" ? <HospitalCare {...{ life, language, options }} onOpen={activity.open}
        onCosmetic={() => navigation.navigate("Premium", { id: "aesthetics" })} /> : <>
        <LifeBanner title={lifeName(life, language)} detail={duration?.[language] ?? town(life.city, language)}
          icon={categories[category].icon} tone={categories[category].tone} />
        {offer && <View style={[base.card, styles.adoption]} testID="adoption-offer">
          <Text style={base.section} accessibilityRole="header">{t("Предложение за осиновяване", "Adoption match")}</Text>
          {offer.match && <Text style={base.body}>{offer.match[language]}</Text>}
          {offer.options.map(option => <LifeMenuRow key={option.id} title={option.label[language]} detail={option.blocked?.[language]}
            testID={"open-" + option.id} {...activityAppearance(option)} onPress={() => activity.open([option])} />)}
        </View>}
        {summary && <Text style={styles.receipt}>{summary[language]}</Text>}
        {category === "pets" && life.lifeSystems.pets.companions?.map(pet => <View key={pet.id} style={base.card}>
          <Text style={base.section}>{pet.name[language]}</Text>
          <Text style={base.body}>{companionDetail(pet)[language]}</Text>
        </View>)}
        {category === "legacy" && <EstateSummary life={life} language={language} />}
        {activity.result && <Text style={styles.receipt} accessibilityLiveRegion="polite">{activity.result}</Text>}
        {rows.map(row => {
          const first = row[0];
          const title = row.length > 1 ? first.branch?.label ?? first.label : first.label;
          return <LifeMenuRow key={first.branch?.id ?? first.id} title={title[language]} {...activityAppearance(first)}
            detail={row.length === 1 ? first.blocked?.[language] : undefined} onPress={() => activity.open(row)} />;
        })}
        {!rows.length && !offer && <Text style={base.muted}>{t("Все още няма достъпни дейности.", "There are no available activities yet.")}</Text>}
      </>}
    </ScrollView>
    {activity.sheet}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  directory: { gap: 8 },
  list: { gap: 8 },
  section: { ...base.section, marginTop: 8, marginBottom: 2 },
  receipt: { ...base.body, backgroundColor: color.lightGreen, borderRadius: 12, padding: 12 },
  adoption: { borderColor: darkGame ? "#8F6946" : color.line, backgroundColor: darkGame ? "#3C2E28" : color.surface },
});
import { companionDetail } from "../../src/companions.ts";
