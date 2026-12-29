import { reconcileSuccession } from "../../src/succession.ts";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, AppState, Platform, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import { DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { gameName } from "../../src/brand.ts";
import { assetTitle } from "../../src/assetMenu.ts";
import { lifeNavigationCopy } from "../../src/activityNavigation.ts";
import { lifeCue, type AudioPreferences, type GameCue } from "../../src/gameAudio.ts";
import { useNativeGameAudio } from "./nativeGameAudio";
import { hasStartedLife, type GameState } from "../../src/engine.ts";
import { findStoreProduct, storeCopy } from "../../src/premiumStore.ts";
import type { Language, Session } from "../../src/sessionCodec.ts";
import { usePremiumBilling } from "./premiumBilling";
import { useNativeAds } from "./nativeAds";
import { beginMobileAnalyticsSession, trackMobileGameEvent } from "./gameAnalytics";
import { PremiumScreen } from "./PremiumScreen";
import { AssetsScreen } from "./AssetsScreen";
import { Game, type Screens } from "./game";
import { JournalScreen } from "./JournalScreen";
import { ActivitiesScreen, LifeDirectoryScreen, activityScreenTitle } from "./LifeDirectoryScreen";
import { PeopleScreen, PersonScreen } from "./PeopleScreen";
import { PlacesScreen } from "./PlacesScreen";
import { FamilyTreeScreen } from "./FamilyTreeScreen";
import { JusticeScreen } from "./JusticeScreen";
import { NewLifeScreen } from "./NewLifeScreen";
import { OccupationScreen } from "./OccupationScreen";
import { AlbumScreen, HomeScreen, SettingsScreen } from "./Screens";
import { storePalette, StoreProductScreen, StoreScreen } from "./StoreScreen";
import { openSaveStore, type SaveStore } from "./saveStore";
import { base, Button, darkGame, gameColor as color, labels, translation } from "./ui";
import { CONTENT_REFRESH_INTERVAL, createContentClient } from "../../src/content/remoteClient.ts";
import { contentModuleSnapshot, installContentModules, subscribeContentModules } from "../../src/content/modules.ts";
import { installContentPacks, setContentHistory } from "../../src/content/runtime.ts";
import { nativeContentStore } from "./contentStore";
import { contentContextForLife } from "../../src/content/context.ts";
import { guideCopy } from "../../src/howToPlayCopy.ts";
import { installHistoryCatalogue } from "../../src/bgHistory.ts";
import { BgHistoryScreen } from "./BgHistoryScreen";
import { HowToPlayScreen } from "./HowToPlayScreen";
import { AccountScreen } from "./AccountScreen";
import { useAccount } from "./account";
import { darkJournal, journalColor } from "./journalTheme";

const Stack = createNativeStackNavigator<Screens>();
const theme = {
  ...DefaultTheme,
  dark: darkGame,
  colors: {
    ...DefaultTheme.colors, background: color.paper, card: color.paper, text: color.ink,
    border: color.line, primary: color.green,
  },
};
const storeHeader = {
  headerStyle: { backgroundColor: storePalette.paper },
  headerTintColor: storePalette.brass,
  headerTitleStyle: { color: storePalette.ink, fontSize: 19, fontWeight: "800" as const },
  statusBarStyle: "light" as const,
  contentStyle: { backgroundColor: storePalette.paper },
};

function BackButton({ language, onPress, testID, tint = color.green }: {
  language: Language; onPress: () => void; testID: string; tint?: string;
}) {
  return <Pressable testID={testID} accessibilityRole="button"
    accessibilityLabel={translation(language, "Назад", "Back")} onPress={onPress}
    style={styles.backButton}>
    <Text accessible={false} style={[styles.backArrow, { color: tint }]}>‹</Text>
  </Pressable>;
}

function GameApp({ storage }: { storage: SaveStore }) {
  const billing = usePremiumBilling();
  const ads = useNativeAds(billing.owned.includes("vip"));
  const accountUser = useAccount();
  const [session, setSession] = useState(storage.session);
  const [contentLibrary] = useState(() => createContentClient({ store: nativeContentStore(), activate: installContentPacks,
    activateModules: installContentModules, activateHistory: installHistoryCatalogue,
    sourceUrl: process.env.EXPO_PUBLIC_CONTENT_URL || undefined }));
  useSyncExternalStore(subscribeContentModules, contentModuleSnapshot);
  const [language, setLanguage] = useState(storage.language);
  const [notice, setNotice] = useState(storage.notice);
  const [saving, setSaving] = useState(false);
  const [analyticsConsent, setAnalyticsConsent] = useState(storage.analyticsConsent);
  const [audioPreferences, setAudioPreferences] = useState(storage.audioPreferences);
  const [onHome, setOnHome] = useState(true);
  const playCue = useNativeGameAudio(onHome, audioPreferences);
  const actionableLife = useRef<GameState | null>(null);
  const lastDecisionSound = useRef<string | null>(null);
  const analyticsSessionStarted = useRef(false);
  const current = useRef(session);
  const writing = useRef(false);
  const wording = labels(language);

  const refreshContent = useCallback((force = false) => contentLibrary.refresh(contentContextForLife(current.current.life), force), [contentLibrary]);
  useEffect(() => { setContentHistory(session); }, [session]);
  useEffect(() => { void contentLibrary.refresh(contentContextForLife(session.life)); }, [contentLibrary, session.life.age, session.life.city, session.life.seed]);
  useEffect(() => {
    function refresh() { void contentLibrary.refresh(contentContextForLife(current.current.life)); }
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") refresh();
    }, CONTENT_REFRESH_INTERVAL);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [contentLibrary]);

  useEffect(() => {
    if (!analyticsConsent || analyticsSessionStarted.current) return;
    analyticsSessionStarted.current = true;
    void beginMobileAnalyticsSession(storage);
  }, [analyticsConsent, storage]);

  async function persist(operation: () => Promise<void>) {
    if (writing.current) return false;
    writing.current = true;
    setSaving(true);
    try {
      await operation();
      return true;
    } catch {
      Alert.alert(translation(language, "Записът е неуспешен", "Couldn’t save"),
        translation(language, "Промяната не е приложена. Опитай отново.", "Your change wasn’t applied. Try again."));
      return false;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  function updateSession(update: (session: Session) => Session, sound?: GameCue | false) {
    return persist(async () => {
      const previous = current.current;
      const next = reconcileSuccession(update(previous));
      if (next === previous) return;
      await storage.save(next);
      setContentHistory(next);
      current.current = next;
      setSession(next);
      setNotice(null);
      if (previous.life !== next.life) {
        actionableLife.current = sound === false ? null : next.life;
        const cue = sound ?? lifeCue(previous.life, next.life);
        if (cue) playCue(cue);
      }
      if (analyticsConsent) {
        if ((!hasStartedLife(previous.life) && hasStartedLife(next.life)) || (previous.life.seed !== next.life.seed && hasStartedLife(next.life))) {
          void trackMobileGameEvent(storage, "life_started");
        }
        if (next.life.age > previous.life.age) void trackMobileGameEvent(storage, "year_advanced");
        if (!previous.life.finished && next.life.finished) void trackMobileGameEvent(storage, "life_ended");
      }
    });
  }

  function revealDecision(key: string, life: GameState, explicit: boolean) {
    if (lastDecisionSound.current === key) return;
    lastDecisionSound.current = key;
    if (explicit || actionableLife.current === life) playCue("popup");
  }

  function updateAudioPreference(key: keyof AudioPreferences, enabled: boolean) {
    return persist(async () => {
      await storage.saveAudioPreference(key, enabled);
      setAudioPreferences(previous => ({ ...previous, [key]: enabled }));
    });
  }

  async function updateAnalyticsConsent(enabled: boolean): Promise<boolean> {
    try {
      await storage.setAnalyticsConsent(enabled);
      setAnalyticsConsent(enabled);
      return true;
    } catch { return false; }
  }

  function updateLanguage(value: Language) {
    return persist(async () => {
      await storage.saveLanguage(value);
      setLanguage(value);
    });
  }

  return (
    <Game.Provider value={{ accountUser, session, billing, ads, premiumOwned: billing.owned, language, saving, notice, dismissNotice: () => setNotice(null), updateSession, updateLanguage, analyticsConsent, updateAnalyticsConsent, audioPreferences, updateAudioPreference, revealDecision, refreshContent }}>
      <NavigationContainer theme={theme} onStateChange={state => setOnHome(state?.routes[state.index]?.name === "Home")}>
        <Stack.Navigator screenOptions={{
          headerShadowVisible: false, headerTintColor: color.green, headerBackButtonDisplayMode: "minimal",
          headerTitleStyle: { color: color.ink, fontSize: 19, fontWeight: "800" },
          ...(darkGame ? { ...darkHeader, contentStyle: { backgroundColor: color.paper } } : {}),
        }}>
          <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Guide" component={HowToPlayScreen} options={({ navigation }) => ({
            title: guideCopy.title[language], ...darkHeader,
            headerLeft: () => <BackButton language={language} testID="guide-go-back" tint={journalColor.ink} onPress={() => navigation.goBack()} />,
          })} />
          <Stack.Screen name="History" component={BgHistoryScreen} options={{ headerShown: false }} />
          {Platform.OS === "ios" &&
            <Stack.Screen name="Account" component={AccountScreen} options={({ navigation }) => ({
              title: translation(language, "Акаунт", "Account"),
              headerLeft: () => <BackButton language={language} testID="account-go-back" onPress={() => navigation.goBack()} />,
            })} />
          }
          <Stack.Screen name="NewLife" component={NewLifeScreen} options={{ title: wording.newLife }} />
          <Stack.Screen name="Journal" component={JournalScreen} options={({ route }) => ({
            headerShown: route.params?.archive !== undefined, title: wording.journal,
            ...(darkJournal ? darkHeader : {}),
          })} />
          <Stack.Screen name="People" component={PeopleScreen} options={{ title: translation(language, "Хора", "People") }} />
          <Stack.Screen name="Person" component={PersonScreen} options={{ title: translation(language, "Профил", "Profile") }} />
          <Stack.Screen name="FamilyTree" component={FamilyTreeScreen} options={{ title: translation(language, "Родословно дърво", "Family tree") }} />
          <Stack.Screen name="More" component={LifeDirectoryScreen} options={{ title: lifeNavigationCopy.activities[language] }} />
          <Stack.Screen name="Places" component={PlacesScreen} options={{ title: translation(language, "Град и преместване", "City & moving") }} />
          <Stack.Screen name="Activities" component={ActivitiesScreen} options={({ route }) => ({
            title: activityScreenTitle(route.params, language, session.life),
          })} />
          <Stack.Screen name="Justice" component={JusticeScreen} options={{ title: translation(language, "Правосъдие", "Justice") }} />
          <Stack.Screen name="Assets" component={AssetsScreen} options={{ title: assetTitle[language] }} />
          <Stack.Screen name="Occupation" component={OccupationScreen} options={({ route }) => ({
            title: route.params.section === "work" ? translation(language, "Работа", "Work")
              : (session.life.age < 18 ? lifeNavigationCopy.school : lifeNavigationCopy.career)[language],
          })} />
          <Stack.Screen name="Album" component={AlbumScreen} options={{ title: wording.album }} />
          <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: wording.settings }} />
          <Stack.Screen name="Store" component={StoreScreen} options={({ navigation }) => ({
            ...storeHeader,
            title: storeCopy.title[language],
            headerLeft: () => <BackButton language={language} tint={storePalette.brass} testID="store-go-back" onPress={() => navigation.goBack()} />,
          })} />
          <Stack.Screen name="Premium" component={PremiumScreen} options={({ route }) => route.params.id === "vip" ? {headerShown: false} : ({
            title: findStoreProduct(route.params.id)?.name[language] ?? storeCopy.title[language],
          })} />
          <Stack.Screen name="StoreProduct" component={StoreProductScreen} options={({ route, navigation }) => ({
            ...storeHeader,
            title: findStoreProduct(route.params.id)?.name[language] ?? storeCopy.title[language],
            headerLeft: () => <BackButton language={language} tint={storePalette.brass} testID="store-go-back" onPress={() => navigation.goBack()} />,
          })} />
        </Stack.Navigator>
      </NavigationContainer>
    </Game.Provider>
  );
}

export function App() {
  const [storage, setStorage] = useState<SaveStore | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    openSaveStore().then(
      store => { if (mounted) setStorage(store); },
      () => { if (mounted) setError(true); },
    );
    return () => { mounted = false; };
  }, [attempt]);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar barStyle={darkGame ? "light-content" : "dark-content"} />
      {storage ? <GameApp storage={storage} /> : (
        <SafeAreaView style={[base.page, styles.launch]}>
          <Text style={base.heading}>{gameName.en}</Text>
          {error ? (
            <View style={styles.error}>
              <Text style={base.body}>Записът не може да се отвори.</Text>
              <Text style={base.muted}>Couldn’t open the game save.</Text>
              <Button label="Опитай отново · Retry" onPress={() => { setError(false); setAttempt(value => value + 1); }} />
            </View>
          ) : <ActivityIndicator color={color.green} />}
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}

const darkHeader = {
  headerStyle: { backgroundColor: journalColor.banner },
  headerTintColor: journalColor.ink,
  headerTitleStyle: { color: journalColor.ink, fontSize: 19, fontWeight: "800" as const },
};

const styles = StyleSheet.create({
  backButton: { minWidth: 44, minHeight: 44, alignItems: "flex-start", justifyContent: "center", paddingLeft: 7 },
  backArrow: { fontSize: 34, lineHeight: 36 },

  launch: { alignItems: "center", justifyContent: "center", gap: 18 },
  error: { gap: 10, paddingHorizontal: 24, alignItems: "center" },
});
