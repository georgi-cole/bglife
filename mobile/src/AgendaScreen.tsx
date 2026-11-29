import { ScrollView, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { advanceToNextEvent } from "../../src/engine.ts";
import { premiumAgenda } from "../../src/premiumGameplay.ts";
import { useGame, type Screens } from "./game";
import { base, Button, translation } from "./ui";

export function AgendaScreen({ navigation }: NativeStackScreenProps<Screens, "Agenda">) {
  const { session, language, saving, updateSession } = useGame();
  const life = session.life;
  const entries = premiumAgenda(life);
  const t = (bg: string, en: string) => translation(language, bg, en);
  return <SafeAreaView style={base.page} edges={["bottom"]}>
    <ScrollView contentContainerStyle={base.scroll}>
      {!entries.length && <Text style={base.muted}>{t("Нямаш предстоящи решения.", "No upcoming decisions.")}</Text>}
      {entries.map(entry => <View key={entry.id} style={base.card}>
        <Text style={base.section}>{entry.title[language]}</Text>
        <Text style={base.body}>{entry.detail[language]}</Text>
        <Text style={base.muted}>{entry.cause[language]}</Text>
        <Text style={base.muted}>{t("Срок", "Due")} · {entry.dueAge} {t("г.", "yr")}</Text>
        {entry.heldTitle
          ? <Text style={base.muted}>{t("Изчаква", "Waiting for")} · {entry.heldTitle[language]}</Text>
          : <Button secondary label={t("Към решението", "Open decision")} onPress={() => {
            if (entry.pack) navigation.navigate("Premium", { id: entry.pack, action: entry.action });
            else navigation.navigate("Journal");
          }}/>}
      </View>)}
      {!life.finished && <Button disabled={saving} label={t("До следващото важно събитие", "Until the next important event")}
        testID="agenda-advance" onPress={() => void updateSession(current => {
          if (current.life !== life) return current;
          const next = advanceToNextEvent(life);
          return next === life ? current : { ...current, life: next };
        })}/>}
    </ScrollView>
  </SafeAreaView>;
}
