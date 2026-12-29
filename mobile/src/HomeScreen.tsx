import { useCallback, useMemo, useRef, useState } from "react";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Canvas, Fill, LinearGradient, vec } from "@shopify/react-native-skia";
import { Alert, Image, Linking, Platform, Pressable, ScrollView, Share, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { bugReportUrl, gameName, gamePublicUrl, supportEmail } from "../../src/brand.ts";
import { hasStartedLife } from "../../src/engine.ts";
import { randomLifeDraft, randomLifeLabel } from "../../src/lifeProfile.ts";
import { createLifeInSlot } from "../../src/premiumLives.ts";
import { getLifeAvatarLook } from "../../src/premiumLooks.ts";
import { guideCopy } from "../../src/howToPlayCopy.ts";
import { Avatar } from "./Avatar";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { type Screens, useGame } from "./game";
import { ageLabel, color, Flag, labels, lifeName, town, translation } from "./ui";

const atlasArt = require("../../public/art/bg-history-map.webp");
const serif = Platform.OS === "ios" ? "Georgia" : "serif";

const scenes = [
  { image: require("../../public/art/home-stara-planina.webp"), bg: "Стара планина", en: "Balkan Mountains" },
  { image: require("../../public/art/home-dunav.webp"), bg: "Дунав", en: "The Danube" },
  { image: require("../../public/art/home-trakiya.webp"), bg: "Тракия", en: "Thrace" },
  { image: require("../../public/art/home-pirin.webp"), bg: "Пирин", en: "Pirin" },
  { image: require("../../public/art/home-asparuh.webp"), bg: "Хан Аспарух", en: "Khan Asparuh" },
];

export function HomeScreen({ navigation }: NativeStackScreenProps<Screens, "Home">) {
  const { accountUser, session, language, notice, dismissNotice, premiumOwned, audioPreferences, updateAudioPreference, saving, updateSession } = useGame();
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

  function startRandomLife() {
    async function start() {
      let created = false;
      const saved = await updateSession(current => {
        if (current.life !== life) return current;
        const next = createLifeInSlot(current, randomLifeDraft());
        created = next !== current;
        return next;
      }, "birth");
      if (saved && created) navigation.navigate("Journal");
    }
    if (!hasLife) { void start(); return; }
    Alert.alert(randomLifeLabel[language], t("Текущият живот ще се запази в албума.", "Your current life will be saved in the album."), [
      { text: t("Назад", "Back"), style: "cancel" },
      { text: t("Започни", "Start"), onPress: () => { void start(); } },
    ]);
  }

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
          {compact && <Pressable testID="open-account" accessibilityRole="button"
            accessibilityLabel={accountUser ? t("Акаунт", "Account") : t("Вход", "Sign in")}
            style={styles.account} onPress={() => navigation.navigate("Account")}>
            <LifeIcon name="account" tint="#F3DBAA" size={21} />
          </Pressable>}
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
            style={({ pressed }) => [styles.newLife, hasLife && styles.newLifeCompact, pressed && styles.pressed]}>
            <View style={[styles.startSeal, hasLife && styles.startSealCompact]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <LifeIcon name={hasLife ? "plus" : "play"} tint="#F9E4B7" size={18}/>
            </View>
            <View style={styles.actionCopy}>
              <Text style={styles.newLifeLabel}>{text.newLife}</Text>
              {!hasLife && <Text style={styles.newLifeDetail}>{t("Избери име, град и талант", "Choose a name, city and talent")}</Text>}
            </View>
            <LifeIcon name="chevron" tint="#604526" size={17} />
          </Pressable>
          <Pressable testID="home-random-life" accessibilityRole="button" accessibilityState={{ disabled: saving }} disabled={saving}
            onPress={startRandomLife} style={({ pressed }) => [styles.destination, styles.randomLife, pressed && styles.pressed]}>
            <LifeIcon name="play" tint="#F0C992" size={20}/>
            <Text style={[styles.destinationLabel, styles.actionCopy]}>{randomLifeLabel[language]}</Text>
            <LifeIcon name="chevron" tint="#F0C992" size={17}/>
          </Pressable>
          <View style={styles.destinations}>
            <Pressable testID="home-lives" accessibilityRole="button"
              style={({ pressed }) => [styles.destination, styles.lives, pressed && styles.pressed]}
              onPress={() => premiumOwned.includes("vip") ? navigation.navigate("Premium", { id: "vip" }) : navigation.navigate("Album")}>
              <LifeIcon name="journal" tint="#F0C992" size={20}/>
              <Text style={styles.destinationLabel}>{t("Животи", "Lives")}</Text>
            </Pressable>
            <Pressable testID="open-history" accessibilityRole="button"
              style={({ pressed }) => [styles.destination, styles.history, pressed && styles.pressed]}
              onPress={() => navigation.navigate("History")}>
              <Image source={atlasArt} accessible={false} style={styles.historyArt} resizeMode="cover"/>
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.historyTint]}/>
              <LifeIcon name="place" tint="#F0C992" size={20}/>
              <Text style={styles.destinationLabel}>{t("BG История", "BG History")}</Text>
            </Pressable>
          </View>
          <View testID="home-shortcuts" style={styles.shortcuts}>
            <HomeShortcut testID="open-store" icon="store" label={t("Магазин", "Store")} onPress={() => navigation.navigate("Store")} />
            <HomeShortcut testID="open-guide" icon="help" label={guideCopy.title[language]} onPress={() => navigation.navigate("Guide")} />
            <HomeShortcut testID="open-settings" icon="settings" label={text.settings} onPress={() => navigation.navigate("Settings")} />
            <HomeShortcut testID="home-music" icon={audioPreferences.music ? "music" : "musicOff"}
              label={t("Музика", "Music")} selected={audioPreferences.music} disabled={saving}
              onPress={() => { void updateAudioPreference("music", !audioPreferences.music); }} />
            <HomeShortcut testID="home-report" icon="bug" label={t("Докладвай бъг", "Report a bug")} onPress={() => {
              void Linking.openURL(bugReportUrl).catch(() => Alert.alert(t("Докладвай бъг", "Report a bug"), supportEmail));
            }} />
            <HomeShortcut testID="home-share" icon="share" label={t("Сподели", "Share")} onPress={() => {
              void Share.share({ message: gameName[language] + " · " + gamePublicUrl }).catch(() => Alert.alert(gameName[language], gamePublicUrl));
            }} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function HomeShortcut({ label, onPress, testID, icon, selected, disabled }: {
  label: string; onPress: () => void; testID: string; icon: LifeIconName; selected?: boolean; disabled?: boolean;
}) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
    <LifeIcon name={icon} tint={selected === false ? "#B2B4A1" : "#E8C78B"} size={22} />
  </Pressable>;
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
  newLife: {
    minHeight: 65, borderTopLeftRadius: 9, borderBottomLeftRadius: 9, borderTopRightRadius: 18, borderBottomRightRadius: 18,
    borderWidth: 1, borderColor: "#F5DFAD", backgroundColor: "#EED19A", paddingHorizontal: 10, paddingVertical: 8,
    flexDirection: "row", alignItems: "center", gap: 10,
  },
  newLifeCompact: { minHeight: 49 },
  newLifeLabel: { color: "#283324", fontFamily: serif, fontWeight: "700", fontSize: 22 },
  newLifeDetail: { color: "#494B36", fontSize: 12, fontWeight: "600" },
  startSeal: {
    alignItems: "center", justifyContent: "center", width: 42, height: 42,
    borderRadius: 21, borderWidth: 1, borderColor: "#947B4B", backgroundColor: "#334537",
  },
  startSealCompact: { width: 32, height: 32, borderRadius: 16 },
  account: {
    position: "absolute", right: 20, top: 8, minWidth: 44, minHeight: 44, alignItems: "center",
    justifyContent: "center", borderRadius: 12, backgroundColor: "#21372CD9",
  },
  destinations: { flexDirection: "row", gap: 8 },
  destination: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 49,
    borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderTopRightRadius: 14, borderBottomRightRadius: 14,
    borderWidth: 1, paddingHorizontal: 10, overflow: "hidden",
  },
  destinationLabel: { color: "#FFF2D6", fontFamily: serif, fontSize: 16, fontWeight: "700", flexShrink: 1 },
  randomLife: { flex: 0, backgroundColor: "#283C30", borderColor: "#8D9A74" },
  lives: { backgroundColor: "#412D33", borderColor: "#936C57" },
  history: { backgroundColor: "#294036", borderColor: "#8D9A74" },
  historyArt: { position: "absolute", right: 0, top: 0, width: "80%", height: "100%", opacity: 0.75 },
  historyTint: { backgroundColor: "#1E382EC2" },
  shortcuts: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#D5BD8461", paddingTop: 4 },
  shortcut: { flex: 1, minHeight: 45, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  notice: { backgroundColor: "#FFF2D6", padding: 12, borderRadius: 13 },
  noticeText: { color: color.ink, fontSize: 14, lineHeight: 19 },
  pressed: { opacity: 0.8 },
});
