import { ScrollView, Text, View } from "react-native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { advanceToNextEvent } from "../../src/engine.ts";
import { calendarGuidance, guidanceAction, type GuidanceDestination } from "../../src/lifeGuidance.ts";
import { isAgendaUrgent } from "../../src/premiumAgenda.ts";
import { premiumAgenda } from "../../src/premiumGameplay.ts";
import { useGame, type Screens } from "./game";
import { LifeBanner } from "./LifeMenuRow";
import { ageLabel, base, Button, lifeName, translation } from "./ui";

export function openGuidance(navigation: Pick<NativeStackNavigationProp<Screens>, "navigate" | "popTo">, destination: GuidanceDestination) {
  switch (destination) {
    case "hospital": case "adoption": navigation.navigate("Activities", { category: destination }); break;
    case "journal": navigation.popTo("Journal"); break;
    case "justice": navigation.navigate("Justice"); break;
    case "workplace": navigation.navigate("Occupation", { section: "work" }); break;
    default: navigation.navigate("Occupation", { section: "career", panel: destination });
  }
}

export function AgendaScreen({ navigation }: NativeStackScreenProps<Screens, "Agenda">) {
  const { session, language, saving, updateSession } = useGame();
  const life = session.life;
  const entries = premiumAgenda(life);
  const guidance = calendarGuidance(life);
  const paused = guidance.some(entry => entry.blocksAdvance !== false) || entries.some(entry => !entry.heldBy && isAgendaUrgent(entry, life.age));
  const t = (bg: string, en: string) => translation(language, bg, en);
  return <SafeAreaView style={base.page} edges={["bottom"]}>
    <ScrollView contentContainerStyle={base.scroll}>
      <LifeBanner title={lifeName(life, language)} detail={ageLabel(life.age, language)} icon="agenda" tone="blue" />
      {!entries.length && !guidance.length && <Text style={base.muted}>{t("Нямаш предстоящи решения.", "No upcoming decisions.")}</Text>}
      {guidance.map(entry => <View key={entry.id} style={base.card}>
        <Text style={base.section}>{entry.title[language]}</Text>
        <Text style={base.body}>{entry.detail[language]}</Text>
        <Button secondary label={guidanceAction(entry.destination)[language]} onPress={() => openGuidance(navigation, entry.destination)} />
      </View>)}
      {entries.map(entry => <View key={entry.id} style={base.card}>
        <Text style={base.section}>{entry.title[language]}</Text>
        <Text style={base.body}>{entry.detail[language]}</Text>
        <Text style={base.muted}>{entry.cause[language]}</Text>
        <Text style={base.muted}>{t("Срок", "Due")} · {entry.dueAge} {t("г.", "yr")}</Text>
        {entry.heldTitle
          ? <Text style={base.muted}>{t("Изчаква", "Waiting for")} · {entry.heldTitle[language]}</Text>
          : <Button secondary label={t("Към решението", "Open decision")} onPress={() => {
            if (entry.pack) navigation.navigate("Premium", { id: entry.pack, action: entry.action });
            else navigation.popTo("Journal");
          }}/>}
      </View>)}
      {!life.finished && <Button disabled={saving || paused} label={t("До следващото важно събитие", "Until the next important event")}
        testID="agenda-advance" onPress={async () => {
          const next = advanceToNextEvent(life);
          if (next === life) return;
          const saved = await updateSession(current => current.life === life ? { ...current, life: next } : current);
          if (saved && next.finished) navigation.popTo("Journal");
        }}/>}
    </ScrollView>
  </SafeAreaView>;
}
