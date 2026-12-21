import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getLifeActivities, type LifeActivityCategory } from "../../src/engine.ts";
import { justiceShortcut } from "../../src/justice.ts";
import { marriageSummary } from "../../src/maritalFinances.ts";
import { wardrobeProductFor } from "../../src/premiumStore.ts";
import { type Screens, useGame } from "./game";
import { healthCareStatus } from "../../src/lifeHealth.ts";
import { groupActivityOptions, useLifeActivity } from "./LifeActivitySheet";
import type { LifeIconName } from "./LifeIcon";
import { LifeMenuRow } from "./LifeMenuRow";
import { base, color, labels, translation } from "./ui";

const categories = {
  hospital: { bg: "Болница", en: "Hospital", icon: "activity" },
  fertility: { bg: "Репродуктивно здраве", en: "Reproductive care", icon: "heart" },
  gym: { bg: "Спорт", en: "Sports", icon: "activity" },
  pets: { bg: "Домашни любимци", en: "Pets", icon: "heart" },
  holidays: { bg: "Почивки", en: "Holidays", icon: "place" },
  family: { bg: "Любов и семейство", en: "Love and family", icon: "heart" },
  adoption: { bg: "Осиновяване", en: "Adoption", icon: "people" },
  fun: { bg: "Забавления", en: "Leisure", icon: "appearance" },
  social: { bg: "Социални мрежи", en: "Social media", icon: "people" },
  legacy: { bg: "Наследство", en: "Legacy", icon: "journal" },
} as const satisfies Partial<Record<LifeActivityCategory, { bg: string; en: string; icon: LifeIconName }>>;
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
      {!life.finished && <>
        <Text style={styles.section} accessibilityRole="header">{t("Външен вид", "Appearance")}</Text>
        <LifeMenuRow title={t("Гардероб", "Wardrobe")} detail={t("Прически, облекло и аксесоари", "Hair, outfits and accessories")}
          icon="wardrobe" onPress={() => navigation.navigate("Premium", { id: wardrobeProductFor(life.avatar?.presentation) })} />
        <LifeMenuRow title={t("Салон", "Salon")} detail={t("Пробвай промяна на визията", "Preview a change to your look")}
          icon="appearance" testID="open-aesthetics" onPress={() => navigation.navigate("Premium", { id: "aesthetics" })} />
      </>}
      {openCategories.length > 0 && <Text style={styles.section} accessibilityRole="header">{t("Дейности", "Activities")}</Text>}
      {openCategories.map(category => <LifeMenuRow key={category} title={categories[category][language]}
        icon={categories[category].icon} onPress={() => navigation.navigate("Activities", { category })} />)}
      {!life.finished && life.age >= 10 && <LifeMenuRow title={court?.[language] ?? t("Правосъдие", "Justice")}
        icon="justice" testID="open-justice" onPress={() => navigation.navigate("Justice")} />}
      {!life.finished && <LifeMenuRow title={t("Предстоящи", "Upcoming")}
        icon="agenda" testID="open-agenda" onPress={() => navigation.navigate("Agenda")} />}
      {!life.finished && <LifeMenuRow title={t("След полунощ", "After Midnight")} icon="night"
        onPress={() => navigation.navigate("Premium", { id: "vampire" })} />}
      <Text style={styles.section} accessibilityRole="header">{t("Игра", "Game")}</Text>
      <LifeMenuRow title={t("Магазин", "Store")} icon="store" onPress={() => navigation.navigate("Store")} />
      <LifeMenuRow title={labels(language).settings} icon="settings" onPress={() => navigation.navigate("Settings")} />
      <LifeMenuRow title={t("Начало", "Home")} icon="home" testID="life-go-home" onPress={() => navigation.popTo("Home")} />
    </ScrollView>
  </SafeAreaView>;
}

export function ActivitiesScreen({ route }: NativeStackScreenProps<Screens, "Activities">) {
  const { session: { life }, language } = useGame();
  const activity = useLifeActivity();
  const category = route.params.category;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const rows = groupActivityOptions(getLifeActivities(life).filter(option =>
    option.category === category && (option.minAge ?? 0) <= life.age));
  const summary = category === "family" ? marriageSummary(life) : null;
  const health = category === "hospital" ? healthCareStatus(life) : null;
  return <SafeAreaView style={base.page} edges={["bottom"]} testID={"activities-" + category}>
    <ScrollView contentContainerStyle={[base.scroll, styles.directory]}>
      {summary && <Text style={styles.receipt}>{summary[language]}</Text>}
      {health && <View style={base.card}>
        <Text style={base.section}>{health.title[language]}</Text>
        <Text style={base.body}>{health.detail[language]}</Text>
      </View>}
      {activity.result && <Text style={styles.receipt} accessibilityLiveRegion="polite">{activity.result}</Text>}
      {rows.map(row => {
        const first = row[0];
        const title = row.length > 1 ? first.branch?.label ?? first.label : first.label;
        return <LifeMenuRow key={first.branch?.id ?? first.id} title={title[language]}
          detail={row.length === 1 ? first.blocked?.[language] : undefined} icon={categories[category].icon} onPress={() => activity.open(row)} />;
      })}
      {!rows.length && <Text style={base.muted}>{t("Все още няма достъпни дейности.", "There are no available activities yet.")}</Text>}
    </ScrollView>
    {activity.sheet}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  directory: { gap: 8 },
  section: { ...base.section, marginTop: 8, marginBottom: 2 },
  receipt: { ...base.body, backgroundColor: color.lightGreen, borderRadius: 12, padding: 12 },
});
