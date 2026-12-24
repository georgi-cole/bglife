import { useState } from "react";
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { getDocumentAsync } from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { backupFilename, privacyPolicyUrl } from "../../src/brand.ts";
import { hasStartedLife } from "../../src/engine.ts";
import { deserialize, restoreSession, serialize, type Session } from "../../src/sessionCodec.ts";
import { type Screens, useGame } from "./game";
import { LifeMenuRow } from "./LifeMenuRow";
import { LifeIcon } from "./LifeIcon";
import { ageLabel, base, Button, Chip, darkGame, gameColor as color, lifeName, town, translation } from "./ui";

export { HomeScreen } from "./HomeScreen";

const maxBackupBytes = 24 * 1024 * 1024;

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
  const { accountUser, ads, language, session, saving, updateLanguage, updateSession, analyticsConsent, updateAnalyticsConsent,
    audioPreferences, updateAudioPreference } = useGame();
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
    <SafeAreaView style={base.page} edges={["bottom"]} testID="settings-screen">
      <ScrollView contentContainerStyle={base.scroll} keyboardShouldPersistTaps="handled">
        {Platform.OS === "ios" && <LifeMenuRow testID="settings-account" title={t("Акаунт", "Account")}
          detail={accountUser?.email ?? t("Вход", "Sign in")} icon="account" tone="gold"
          onPress={() => navigation.navigate("Account")} />}
        <View style={base.card}>
          <Text style={base.section} accessibilityRole="header">{t("Език", "Language")}</Text>
          <View style={base.row}>
            <Chip label="Български" selected={language === "bg"} testID="language-bg" onPress={() => { void updateLanguage("bg"); }} />
            <Chip label="English" selected={language === "en"} testID="language-en" onPress={() => { void updateLanguage("en"); }} />
          </View>
        </View>
        <View style={base.card}>
          {darkGame && <Text style={base.section} accessibilityRole="header">{t("Звук", "Audio")}</Text>}
          <View style={styles.analyticsRow}>
            {darkGame && <LifeIcon name="music" size={19} tint={color.gold} />}
            <Text style={[base.body, styles.analyticsCopy]}>{t("Музика", "Music")}</Text>
            <Switch testID="audio-music" accessibilityLabel={t("Музика", "Music")} disabled={saving}
              value={audioPreferences.music} onValueChange={value => { void updateAudioPreference("music", value); }}
              trackColor={{ false: color.line, true: color.green }} />
          </View>
          <View style={styles.analyticsRow}>
            {darkGame && <LifeIcon name="activity" size={19} tint={color.gold} />}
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
        <LifeMenuRow title={t("Политика за поверителност", "Privacy policy")} icon="journal" tone="gold"
          testID="settings-privacy" onPress={() => {
            void Linking.openURL(privacyPolicyUrl).catch(() => Alert.alert(t("Политика за поверителност", "Privacy policy"), privacyPolicyUrl));
          }} />
        {ads.privacyOptionsRequired && <LifeMenuRow title={t("Поверителност на рекламите", "Ad privacy choices")}
          icon="settings" tone="gold" testID="settings-ad-privacy" disabled={ads.fullscreen}
          onPress={() => { void ads.showPrivacyOptions().then(opened => {
            if (!opened) Alert.alert(t("Настройките са недостъпни", "Ad settings unavailable"), t("Опитай отново по-късно.", "Try again later."));
          }); }} />}
        <View style={base.card}>
          <Text style={base.section} accessibilityRole="header">{t("Запазени животи", "Saved lives")}</Text>
          <Button label={t("Албум", "Album")} secondary onPress={() => navigation.navigate("Album")} testID="open-album" />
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
  pressed: { opacity: 0.72 },
  error: { color: color.red, lineHeight: 19 },
});
