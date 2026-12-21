import { useCallback, useMemo, useRef, useState } from "react";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Canvas, Fill, LinearGradient, vec } from "@shopify/react-native-skia";
import { Image, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { gameName } from "../../src/brand.ts";
import { hasStartedLife } from "../../src/engine.ts";
import { getLifeAvatarLook } from "../../src/premiumLooks.ts";
import { guideCopy } from "../../src/howToPlayCopy.ts";
import { Avatar } from "./Avatar";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { type Screens, useGame } from "./game";
import { ageLabel, color, Flag, labels, lifeName, town, translation } from "./ui";

const scenes = [
  { image: require("../../public/art/home-stara-planina.webp"), bg: "Стара планина", en: "Balkan Mountains" },
  { image: require("../../public/art/home-dunav.webp"), bg: "Дунав", en: "The Danube" },
  { image: require("../../public/art/home-trakiya.webp"), bg: "Тракия", en: "Thrace" },
  { image: require("../../public/art/home-pirin.webp"), bg: "Пирин", en: "Pirin" },
  { image: require("../../public/art/home-asparuh.webp"), bg: "Хан Аспарух", en: "Khan Asparuh" },
];

export function HomeScreen({ navigation }: NativeStackScreenProps<Screens, "Home">) {
  const { accountUser, session, language, notice, dismissNotice, premiumOwned } = useGame();
  const life = session.life;
  const hasLife = hasStartedLife(life);
  const look = useMemo(() => getLifeAvatarLook(life), [life]);
  const focused = useIsFocused();
  const hasVisited = useRef(false);
  const [sceneIndex, setSceneIndex] = useState(() => Math.floor(Math.random() * scenes.length));
  const [height, setHeight] = useState(0);
  const text = labels(language);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const scene = scenes[sceneIndex];
  const compact = Platform.OS === "ios";

  useFocusEffect(useCallback(() => {
    if (hasVisited.current) setSceneIndex(index => (index + 1) % scenes.length);
    hasVisited.current = true;
  }, []));

  return (
    <View testID="home-screen" style={styles.home} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
      {focused && <StatusBar barStyle="light-content" />}
      <Image source={scene.image} style={[StyleSheet.absoluteFill, styles.cover]} resizeMode="cover" accessible={false} />
      {height > 0 && (
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Fill>
            <LinearGradient start={vec(0, 0)} end={vec(0, height)}
              colors={["#111C15D9", "#111C1522", "#13231CB3", "#13231C", "#13231C"]} positions={[0, 0.21, 0.54, 0.81, 1]} />
          </Fill>
        </Canvas>
      )}
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.title}>
            <View style={styles.wordmark}>
              <Flag />
              <Text accessibilityRole="header" style={styles.logo}>{gameName[language]}</Text>
            </View>
            <Text style={styles.caption}>{scene[language]}</Text>
          </View>
          {notice && (
            <Pressable accessibilityRole="button" accessibilityHint={t("Скрий съобщението", "Dismiss message")}
              onPress={dismissNotice} style={styles.notice}>
              <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
                {notice === "recovered"
                  ? t("Предишният запис е възстановен.", "Your previous save was recovered.")
                  : t("Записът е повреден. Можеш да заредиш резервно копие от настройките.", "The save is damaged. You can restore a backup in Settings.")}
              </Text>
            </Pressable>
          )}
          {hasLife && (
            <View style={styles.resume}>
              <View style={styles.profile}>
                <View style={styles.portrait} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Avatar look={look} size={48} />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.profileName}>{lifeName(life, language)}</Text>
                  <Text testID="saved-life-summary" style={styles.profileDetail}>{ageLabel(life.age, language)} · {town(life.city, language)}</Text>
                </View>
              </View>
              <Pressable testID="continue-life" accessibilityRole="button"
                onPress={() => navigation.navigate("Journal")} style={({ pressed }) => [styles.primary, styles.resumeButton, pressed && styles.pressed]}>
                <Text style={styles.primaryLabel}>{life.finished ? t("Виж живота", "View life") : t("Продължи", "Continue")}</Text>
                <Text accessible={false} style={styles.arrow}>›</Text>
              </Pressable>
            </View>
          )}
          <Pressable testID="new-life" accessibilityRole="button" onPress={() => navigation.navigate("NewLife")}
            style={({ pressed }) => [hasLife ? styles.secondary : styles.primary, pressed && styles.pressed]}>
            <Text style={hasLife ? styles.secondaryLabel : styles.primaryLabel}>{text.newLife}</Text>
            <Text accessible={false} style={[styles.arrow, hasLife && styles.secondaryArrow]}>›</Text>
          </Pressable>
          <View testID="home-shortcuts" style={[styles.shortcuts, compact && styles.compactShortcuts]}>
            <HomeShortcut testID="open-store" icon={compact ? "store" : undefined}
              label={t("Магазин", "Store")} onPress={() => navigation.navigate("Store")} />
            <HomeShortcut testID="open-settings" icon={compact ? "settings" : undefined}
              label={text.settings} onPress={() => navigation.navigate("Settings")} />
            {compact && <>
              <HomeShortcut testID="open-guide" icon="help" label={guideCopy.title[language]} onPress={() => navigation.navigate("Guide")} />
              <HomeShortcut testID="open-account" icon="account" label={accountUser ? t("Акаунт", "Account") : t("Вход", "Sign in")}
                onPress={() => navigation.navigate("Account")} />
            </>}
            {premiumOwned.includes("vip") && <HomeShortcut icon={compact ? "journal" : undefined}
              label={t("Животи", "Lives")} onPress={() => navigation.navigate("Premium", { id: "vip" })} />}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function HomeShortcut({ label, onPress, testID, icon }: { label: string; onPress: () => void; testID?: string; icon?: LifeIconName }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [icon ? styles.compactShortcut : styles.shortcut, pressed && styles.pressed]}>
      {icon && <View style={styles.shortcutIcon}><LifeIcon name={icon} tint="#F3DBAA" size={19} /></View>}
      <Text style={[styles.shortcutLabel, icon && styles.compactShortcutLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  home: { flex: 1, backgroundColor: "#13231C" },
  cover: { width: "100%", height: "100%" },
  safe: { flex: 1 },
  content: {
    flexGrow: 1, minHeight: 535, justifyContent: "flex-end", width: "100%", maxWidth: 520, alignSelf: "center",
    paddingTop: 140, paddingHorizontal: 20, paddingBottom: 16, gap: 12,
  },
  title: { gap: 5, marginBottom: 10 },
  wordmark: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { flexShrink: 1, fontSize: 41, fontWeight: "900", letterSpacing: -1.6, color: "#FFF2D6", includeFontPadding: false },
  caption: { color: "#E7D7B3", fontSize: 16, fontWeight: "600" },
  primary: {
    minHeight: 60, borderRadius: 19, backgroundColor: "#F3DBAA", paddingHorizontal: 17, paddingVertical: 12,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12,
  },
  primaryLabel: { color: color.deep, fontSize: 19, fontWeight: "900", flexShrink: 1 },
  resume: { backgroundColor: "#21372CD9", borderRadius: 19, borderColor: "#EDDBA967", borderWidth: 1, overflow: "hidden" },
  profile: { flexDirection: "row", alignItems: "center", gap: 11, padding: 11 },
  profileName: { color: "#FFF2D6", fontSize: 17, fontWeight: "800" },
  profileDetail: { color: "#E7D7B3", fontSize: 14, fontWeight: "600" },
  resumeButton: { borderRadius: 0, minHeight: 52, paddingVertical: 8 },
  actionCopy: { flex: 1, minWidth: 0, gap: 1 },
  portrait: { overflow: "hidden", borderRadius: 13, backgroundColor: color.green },
  arrow: { fontSize: 27, color: color.deep, lineHeight: 29 },
  secondary: {
    minHeight: 51, borderRadius: 16, borderWidth: 1, borderColor: "#EDDBA967", backgroundColor: "#21372CD9",
    paddingHorizontal: 16, paddingVertical: 9, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10,
  },
  secondaryLabel: { color: "#FFF2D6", fontSize: 16, fontWeight: "800", flexShrink: 1 },
  secondaryArrow: { color: "#E7D7B3" },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", gap: 8 },
  compactShortcuts: { gap: 4 },
  compactShortcut: {
    flex: 1, flexBasis: "17%", minWidth: 49, minHeight: 55, alignItems: "center", gap: 5, paddingVertical: 3, paddingHorizontal: 2,
  },
  shortcutIcon: {
    width: 35, height: 35, alignItems: "center", justifyContent: "center", borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: "#E9DAB16B", backgroundColor: "#273A2DAA",
  },
  shortcut: {
    minWidth: 72, minHeight: 48, flexGrow: 1, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: "#E9DAB13E", borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: "#182C22D9",
  },
  shortcutLabel: { color: "#F1E7CD", textAlign: "center", fontSize: 14, fontWeight: "700" },
  compactShortcutLabel: { fontSize: 11, fontWeight: "600" },
  notice: { backgroundColor: "#FFF2D6", padding: 12, borderRadius: 13 },
  noticeText: { color: color.ink, fontSize: 14, lineHeight: 19 },
  pressed: { opacity: 0.8 },
});
