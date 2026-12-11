import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getDocumentAsync } from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { backupFilename, gameName } from "../../src/brand.ts";
import { hasStartedLife } from "../../src/engine.ts";
import { deserialize, restoreSession, serialize, type Session } from "../../src/sessionCodec.ts";
import { contentStatusText } from "../../src/content/status.ts";
import { type Screens, useGame } from "./game";
import { ageLabel, base, Button, Chip, color, Flag, labels, lifeName, town, translation } from "./ui";

const cover = require("../../public/art/tryavna.webp");
const maxBackupBytes = 24 * 1024 * 1024;

export function HomeScreen({ navigation }: NativeStackScreenProps<Screens, "Home">) {
  const { session, language, notice, dismissNotice, premiumOwned } = useGame();
  const life = session.life;
  const hasLife = hasStartedLife(life);
  const text = labels(language);
  const t = (bg: string, en: string) => translation(language, bg, en);

  return (
    <SafeAreaView style={base.page} testID="home-screen">
      <ScrollView contentContainerStyle={base.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Image source={cover} style={styles.heroImage} resizeMode="cover" accessible={false} />
          <View style={styles.wordmark}>
            <Text accessibilityRole="header" style={styles.logo}>{gameName[language]}</Text>
            <Flag />
          </View>
        </View>
        {notice && (
          <Pressable accessibilityRole="button" accessibilityHint={t("Скрий съобщението", "Dismiss message")} onPress={dismissNotice} style={base.card}>
            <Text accessibilityLiveRegion="polite" style={base.body}>
              {notice === "recovered"
                ? t("Предишният запис е възстановен.", "Your previous save was recovered.")
                : t("Записът е повреден. Можеш да заредиш резервно копие от настройките.", "The save is damaged. You can restore a backup in Settings.")}
            </Text>
          </Pressable>
        )}
        <View style={styles.actions}>
          {hasLife ? (
            <>
              <View style={base.card}>
                <Text style={base.section}>{lifeName(life, language)}</Text>
                <Text testID="saved-life-summary" style={base.muted}>
                  {ageLabel(life.age, language)} · {town(life.city, language)}
                </Text>
                <Button label={t("Продължи", "Continue")} onPress={() => navigation.navigate("Journal")} testID="continue-life" />
              </View>
              <Button label={text.newLife} secondary onPress={() => navigation.navigate("NewLife")} testID="new-life" />
            </>
          ) : <Button label={text.newLife} onPress={() => navigation.navigate("NewLife")} testID="new-life" />}
          {premiumOwned.includes("vip") && <Button label={t("Животи", "Lives")} secondary
            onPress={() => navigation.navigate("Premium", { id: "vip" })} />}
          <Button label={t("Магазин", "Store")} secondary onPress={() => navigation.navigate("Store")} testID="open-store" />
          <View style={styles.shortcuts}>
            <Button label={text.album} secondary style={styles.shortcut} onPress={() => navigation.navigate("Album")} testID="open-album" />
            <Button label={text.settings} secondary style={styles.shortcut} onPress={() => navigation.navigate("Settings")} testID="open-settings" />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function AlbumScreen({ navigation }: NativeStackScreenProps<Screens, "Album">) {
  const { session, language } = useGame();
  return (
    <SafeAreaView style={base.page} edges={["bottom"]}>
      <ScrollView contentContainerStyle={base.scroll}>
        {session.album.length ? [...session.album].reverse().map((life, index) => (
          <Pressable accessibilityRole="button" key={session.album.length - index}
            onPress={() => navigation.navigate("Journal", { archive: session.album.length - index - 1 })}
            style={({ pressed }) => [base.card, pressed && styles.pressed]}>
            <Text style={base.section}>{lifeName(life, language)}</Text>
            <Text style={base.muted}>{ageLabel(life.age, language)} · {town(life.city, language)}</Text>
          </Pressable>
        )) : <Text style={base.body}>{translation(language, "Тук ще се пазят предишните ти животи.", "Your previous lives will appear here.")}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

export function SettingsScreen({ navigation }: NativeStackScreenProps<Screens, "Settings">) {
  const { language, session, saving, updateLanguage, updateSession, analyticsConsent, updateAnalyticsConsent,
    audioPreferences, updateAudioPreference, contentStatus, refreshContent } = useGame();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const [working, setWorking] = useState(false);
  const [backup, setBackup] = useState<Session | null>(null);
  const [fileError, setFileError] = useState<"invalid" | "export" | null>(null);

  async function pickBackup() {
    setWorking(true);
    setFileError(null);
    setBackup(null);
    try {
      const result = await getDocumentAsync({ type: ["application/json", "text/plain", "application/octet-stream"], copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      const file = new File(asset.uri);
      if ((asset.size ?? file.size ?? 0) > maxBackupBytes) {
        setFileError("invalid");
        return;
      }
      const restored = deserialize(await file.text());
      if (!restored) setFileError("invalid");
      else setBackup(restored);
    } catch {
      setFileError("invalid");
    } finally {
      setWorking(false);
    }
  }

  async function shareBackup() {
    setWorking(true);
    setFileError(null);
    try {
      if (!await isAvailableAsync()) throw new Error("File sharing unavailable");
      const file = new File(Paths.cache, backupFilename);
      file.create({ overwrite: true });
      file.write(serialize(session));
      await shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: t("Резервно копие", "Bulgarity backup") });
    } catch {
      setFileError("export");
    } finally {
      setWorking(false);
    }
  }

  async function restoreBackup() {
    if (!backup) return;
    if (await updateSession(current => restoreSession(current, backup), false)) {
      navigation.reset({ index: 1, routes: [{ name: "Home" }, { name: "Journal" }] });
    }
  }

  return (
    <SafeAreaView style={base.page} edges={["bottom"]}>
      <ScrollView contentContainerStyle={base.scroll} keyboardShouldPersistTaps="handled">
        <View style={base.card}>
          <Text style={base.section} accessibilityRole="header">{t("Език", "Language")}</Text>
          <View style={base.row}>
            <Chip label="Български" selected={language === "bg"} testID="language-bg" onPress={() => { void updateLanguage("bg"); }} />
            <Chip label="English" selected={language === "en"} testID="language-en" onPress={() => { void updateLanguage("en"); }} />
          </View>
        </View>
        <View style={base.card}>
          <View style={styles.analyticsRow}>
            <Text style={[base.body, styles.analyticsCopy]}>{t("Музика", "Music")}</Text>
            <Switch testID="audio-music" accessibilityLabel={t("Музика", "Music")} disabled={saving}
              value={audioPreferences.music} onValueChange={value => { void updateAudioPreference("music", value); }}
              trackColor={{ false: color.line, true: color.green }} />
          </View>
          <View style={styles.analyticsRow}>
            <Text style={[base.body, styles.analyticsCopy]}>{t("Звукови ефекти", "Sound effects")}</Text>
            <Switch testID="audio-effects" accessibilityLabel={t("Звукови ефекти", "Sound effects")} disabled={saving}
              value={audioPreferences.effects} onValueChange={value => { void updateAudioPreference("effects", value); }}
              trackColor={{ false: color.line, true: color.green }} />
          </View>
        </View>
        <View style={base.card}>
          <View style={styles.analyticsRow}>
            <View style={styles.analyticsCopy}>
              <Text style={base.section} accessibilityRole="header">{t("Анонимни анализи на играта", "Anonymous game analytics")}</Text>
              <Text style={base.muted}>{t("По избор. Изпращат се само отваряне, нов живот, напредък по години и край на живот. Не се изпращат имена или съдържание от дневника.", "Optional. Sends only app opens, new lives, years advanced and life ends. No names or journal contents are sent.")}</Text>
            </View>
            <Switch testID="analytics-consent" accessibilityLabel={t("Анонимни анализи на играта", "Anonymous game analytics")}
              value={analyticsConsent} onValueChange={value => { void updateAnalyticsConsent(value); }}
              trackColor={{ false: color.line, true: color.green }} />
          </View>
        </View>
        <View style={base.card}>
          <Text style={base.section} accessibilityRole="header">{t("Истории и случки", "Stories and events")}</Text>
          <Text style={base.muted} accessibilityLiveRegion="polite" testID="content-status">{contentStatusText(contentStatus)[language]}</Text>
          <Button label={t("Обнови историите", "Refresh stories")} secondary onPress={() => { void refreshContent(); }}
            disabled={contentStatus.state === "loading" || contentStatus.state === "updating"} testID="refresh-content" />
        </View>
        <View style={base.card}>
          <Text style={base.section} accessibilityRole="header">{t("Запазени животи", "Saved lives")}</Text>
          <Button label={t("Избери резервно копие", "Choose a backup")} secondary onPress={() => { void pickBackup(); }}
            disabled={working || saving} testID="choose-backup" />
          {backup && (
            <View style={base.field}>
              <Text style={base.body}>{lifeName(backup.life, language)} · {ageLabel(backup.life.age, language)}</Text>
              <Text style={base.muted}>{t("Текущият живот ще се запази в албума.", "Your current life will be kept in the album.")}</Text>
              <Button label={t("Възстанови записа", "Restore save")} onPress={() => { void restoreBackup(); }}
                disabled={working || saving} testID="restore-backup" />
            </View>
          )}
          <Button label={t("Сподели резервно копие", "Share a backup")} secondary onPress={() => { void shareBackup(); }}
            disabled={working || saving || !hasStartedLife(session.life)} testID="share-backup" />
          {fileError && <Text accessibilityLiveRegion="polite" style={styles.error}>{fileError === "invalid"
            ? t("Файлът не е съвместим запис на Булгарити.", "This file isn’t a compatible Bulgarity save.")
            : t("Копието не може да се сподели.", "Couldn’t share this backup.")}</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  analyticsRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  analyticsCopy: { flex: 1, gap: 5 },
  hero: { borderRadius: 23, overflow: "hidden", backgroundColor: color.deep },
  heroImage: { width: "100%", aspectRatio: 1.2 },
  wordmark: { paddingHorizontal: 23, paddingTop: 10, paddingBottom: 16, flexDirection: "row", alignItems: "center", gap: 13 },
  logo: { flexShrink: 1, fontSize: 39, fontWeight: "900", letterSpacing: -1.4, color: color.gold, includeFontPadding: false },
  actions: { gap: 10 },
  shortcuts: { flexDirection: "row", gap: 10 },
  shortcut: { flex: 1 },
  pressed: { opacity: 0.72 },
  error: { color: color.red, lineHeight: 19 },
});
