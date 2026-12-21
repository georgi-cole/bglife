import { useState } from "react";
import { ImageBackground, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { hasStartedLife } from "../../src/engine.ts";
import { guideCopy, guideSample, guideTopics } from "../../src/howToPlayCopy.ts";
import { type Screens, useGame } from "./game";
import { LifeIcon } from "./LifeIcon";
import { journalColor } from "./journalTheme";
import { ageLabel, base, Button, labels, translation } from "./ui";

const mountains = require("../../public/art/home-stara-planina.webp");

export function HowToPlayScreen({ navigation }: NativeStackScreenProps<Screens, "Guide">) {
  const { session, language } = useGame();
  const focused = useIsFocused();
  const [sampleAge, setSampleAge] = useState(0);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const hasLife = hasStartedLife(session.life);

  return <SafeAreaView style={styles.page} edges={["bottom"]} testID="how-to-play-screen">
    {focused && <StatusBar barStyle="light-content" />}
    <ScrollView contentContainerStyle={base.scroll}>
      <ImageBackground source={mountains} style={styles.cover} imageStyle={styles.coverImage}>
        <View style={styles.coverCaption}>
          <Text style={styles.body}>{guideCopy.intro[language]}</Text>
        </View>
      </ImageBackground>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{guideCopy.yearTitle[language]}</Text>
        <Text style={styles.body}>{guideCopy.year[language]}</Text>
        <View style={styles.sample}>
          <Text style={styles.muted}>{guideCopy.sample[language]}</Text>
          <Text style={styles.body} accessibilityLiveRegion="polite" testID="guide-sample-entry">
            {ageLabel(sampleAge, language)} · {guideSample[sampleAge][language]}
          </Text>
        </View>
        <Button testID="guide-advance" label={sampleAge === guideSample.length - 1 ? guideCopy.reset[language] : labels(language).ageUp}
          onPress={() => setSampleAge(age => (age + 1) % guideSample.length)} style={styles.action} labelStyle={styles.actionLabel} />
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{guideCopy.topicsTitle[language]}</Text>
        {guideTopics.map(({ id, title, description }) => <View key={id} style={styles.topic}>
          <LifeIcon name={id} tint={journalColor.accent} />
          <View style={styles.topicText}>
            <Text style={styles.heading}>{title[language]}</Text>
            <Text style={styles.body}>{description[language]}</Text>
          </View>
        </View>)}
      </View>
      <Text style={styles.muted}>{t("Играта се записва автоматично на този телефон. Миналите животи са в Настройки → Албум.",
        "The game autosaves on this phone. Find past lives under Settings → Album.")}</Text>
      <Button label={hasLife ? t("Продължи", "Continue") : labels(language).newLife}
        onPress={() => navigation.replace(hasLife ? "Journal" : "NewLife")} style={styles.action} labelStyle={styles.actionLabel} />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { ...base.page, backgroundColor: journalColor.paper },
  cover: { minHeight: 180, justifyContent: "flex-end" },
  coverImage: { borderRadius: 16 },
  coverCaption: { padding: 14, backgroundColor: "#211B1FF2", borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  card: { ...base.card, backgroundColor: journalColor.card, borderColor: journalColor.rule },
  heading: { ...base.section, color: journalColor.ink },
  body: { ...base.body, color: journalColor.ink },
  muted: { ...base.muted, color: journalColor.muted },
  sample: { backgroundColor: journalColor.raised, padding: 10, borderRadius: 8, gap: 4 },
  topic: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  topicText: { flex: 1, gap: 3 },
  action: { backgroundColor: journalColor.play },
  actionLabel: { color: "#352024" },
});
