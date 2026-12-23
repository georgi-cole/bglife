import { useState } from "react";
import { Image, Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { drawHistoryFact, historyFactCopy, historyLocation, historyTitle } from "../../src/bgHistory.ts";
import { useGame, type Screens } from "./game";
import { LifeIcon } from "./LifeIcon";
import { translation } from "./ui";

const map = require("../../public/art/bg-history-map.webp");

export function BgHistoryScreen({ navigation }: NativeStackScreenProps<Screens, "History">) {
  const { language } = useGame();
  const focused = useIsFocused();
  const [fact, setFact] = useState(drawHistoryFact);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const item = historyFactCopy(fact, language);
  const { x, y } = historyLocation(fact);

  return <SafeAreaView style={styles.page} testID="bg-history-screen">
    {focused && <StatusBar barStyle="light-content" />}
    <View style={styles.header}>
      <Pressable style={styles.back} accessibilityRole="button" accessibilityLabel={t("Назад към менюто", "Back to main menu")}
        onPress={() => navigation.goBack()}>
        <LifeIcon name="chevron" tint={ink} size={19} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.heading}>{historyTitle[language]}</Text>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.map} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Image source={map} style={styles.image} resizeMode="stretch"/>
        <View style={[styles.marker, { left: `${x * 100}%`, top: `${y * 100}%` }]}/>
      </View>
      <View style={styles.reading} accessibilityLiveRegion="polite">
        <Text style={styles.topic}>{item.topic}</Text>
        <Text style={styles.title} accessibilityRole="header" testID="history-fact-title">{item.title}</Text>
        <Text style={styles.text}>{item.text}</Text>
        <View style={styles.footer}>
          <Pressable accessibilityRole="link" style={styles.action} onPress={() => { void Linking.openURL(item.source).catch(() => undefined); }}>
            <LifeIcon name="book" tint={gold} size={17}/>
            <Text style={styles.source}>{t("Източник", "Source")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={[styles.action, styles.next]} testID="history-next" onPress={() => setFact(drawHistoryFact())}>
            <Text style={styles.nextLabel}>{t("Още един факт", "Another fact")}</Text>
            <LifeIcon name="chevron" tint={background} size={16}/>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const background = "#192821", ink = "#FFF3DA", gold = "#E7C786";
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: background },
  header: { flexDirection: "row", alignItems: "center", height: 51, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: "#D6BD8175" },
  heading: { color: ink, textAlign: "center", flex: 1, paddingRight: 48, fontSize: 17, fontWeight: "800" },
  back: { width: 48, height: 45, alignItems: "center", justifyContent: "center", transform: [{ rotate: "180deg" }] },
  content: { width: "100%", maxWidth: 720, alignSelf: "center" },
  map: { width: "100%", aspectRatio: 2, backgroundColor: "#20332C" },
  image: { width: "100%", height: "100%" },
  marker: {
    position: "absolute", width: 13, height: 13, marginLeft: -6.5, marginTop: -6.5, borderRadius: 7,
    borderWidth: 2, borderColor: "#432D16", backgroundColor: "#FFDA92",
    shadowColor: "#FFDA92", shadowRadius: 8, shadowOpacity: 0.9, shadowOffset: { width: 0, height: 0 },
  },
  reading: { padding: 20, borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#C0A26691" },
  topic: { color: gold, fontSize: 12, fontWeight: "800", letterSpacing: 1.8, textTransform: "uppercase" },
  title: { color: ink, fontFamily: "Georgia", fontSize: 34, fontWeight: "700", marginTop: 6, marginBottom: 10 },
  text: { color: "#EEE8D7", fontSize: 17, lineHeight: 26 },
  footer: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 18, paddingTop: 13,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#C0A26671" },
  action: { flexDirection: "row", minHeight: 44, alignItems: "center", gap: 7 },
  source: { color: gold, fontSize: 14, fontWeight: "700", textDecorationLine: "underline" },
  next: { backgroundColor: gold, paddingHorizontal: 13, borderRadius: 7 },
  nextLabel: { color: background, fontSize: 14, fontWeight: "800" },
});
