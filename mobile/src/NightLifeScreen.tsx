import { useState } from "react";
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { doPremiumAction } from "../../src/engine.ts";
import { nightActionBlock, nightActions, nightFollowUps, nightReceiptChanges, nightSectionForAction, nightSections, nightStatus, type NightReceipt, type NightSection } from "../../src/nightLife.ts";
import { premiumDisplayView } from "../../src/premiumGameplay.ts";
import { isAwakenedVampire } from "../../src/premiumVampire.ts";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { LifeIcon } from "./LifeIcon";
import { type Screens, useGame } from "./game";
import { editorialSerif, ageLabel, lifeName, money, translation } from "./ui";

const nightArt = require("../../public/art/store/vampire.webp");
const nightColor = { paper: "#19121D", ink: "#FFEFE6", muted: "#DCC8D3", gold: "#F1CDA2", edge: "#835972", panel: "#342436" };

export function useNightActivity(initial?: string, onAwaken?: () => void) {
  const { session: { life }, language, premiumOwned, saving, updateSession } = useGame();
  const [id, setId] = useState(initial);
  const [receipt, setReceipt] = useState<NightReceipt>();
  const owned = premiumOwned.includes("vampire");
  const t = (bg: string, en: string) => translation(language, bg, en);
  const action = id && owned ? premiumDisplayView(life, "vampire").actions.find(option => option.id === id) : undefined;
  const blocked = action?.disabled ?? nightActionBlock(life);
  const title = receipt?.entry.title ?? action?.label;
  const open = (next: string) => { setReceipt(undefined); setId(next); };
  const close = () => { setReceipt(undefined); setId(undefined); };

  async function act() {
    if (!action || saving || blocked) return;
    let result: NightReceipt | undefined;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      const after = doPremiumAction(life, "vampire", action.id, premiumOwned);
      if (after === life) return current;
      const entry = after.history.slice(life.history.length).find(row => row.id === "premium-vampire-" + action.id);
      if (entry) result = { entry, before: life, after };
      return { ...current, life: after };
    });
    if (!saved || !result) return;
    if (onAwaken && !isAwakenedVampire(life.premium?.vampire) && isAwakenedVampire(result.after.premium?.vampire)) {
      close();
      onAwaken();
    } else {
      setReceipt(result);
    }
  }

  return { owned, open, sheet: title && <GameSheet title={title[language]} icon="night" tone="plum"
    closeLabel={t("Затвори", "Close")} saving={saving} onClose={close} testID="night-action-sheet">
    {receipt ? <>
      <SheetText>{receipt.entry.text[language]}</SheetText>
      {!!receipt.entry.cashDelta && <SheetText>{money(receipt.entry.cashDelta, language)}</SheetText>}
      {nightReceiptChanges(receipt).map(({ label, delta }) => <SheetText key={label.en}>
        {label[language]} {delta > 0 ? "+" : "−"}{Math.abs(delta)}
      </SheetText>)}
      {nightFollowUps(receipt).map(option => <SheetOption key={option.id} label={option.label[language]} icon="night" tone="plum" onPress={() => open(option.id)} />)}
      <SheetOption label={t("Продължи", "Continue")} tone="plum" primary onPress={close} />
    </> : <>
      {action?.detail && <SheetText>{action.detail[language]}</SheetText>}
      <SheetOption tone="plum" primary icon="night" testID="night-confirm" disabled={saving || Boolean(blocked)}
        note={blocked?.[language]} label={action?.id === "vampire.awaken.legacy" ? t("Приеми обета", "Accept the oath") : t("Потвърди", "Confirm")}
        onPress={() => { void act(); }} />
    </>}
  </GameSheet> };
}

export function NightRow({ label, detail, onPress, testID }: {
  label: string; detail?: string; onPress: () => void; testID?: string;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} testID={testID}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.rowIcon}><LifeIcon name="night" size={18} tint={nightColor.gold} /></View>
    <View style={styles.rowCopy}>
      <Text style={styles.rowTitle}>{label}</Text>
      {detail && <Text style={styles.detail}>{detail}</Text>}
    </View>
    <LifeIcon name="chevron" size={15} tint={nightColor.gold} />
  </Pressable>;
}

export function NightLifeScreen({ navigation, initialAction }: {
  navigation: NativeStackScreenProps<Screens, "Premium">["navigation"]; initialAction?: string;
}) {
  const { session: { life }, language } = useGame();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const [section, setSection] = useState<NightSection | undefined>(() => initialAction && isAwakenedVampire(life.premium?.vampire)
    ? nightSectionForAction(initialAction) : undefined);
  const act = useNightActivity(initialAction, () => navigation.popTo("Journal"));
  const night = nightStatus(life);
  const view = !night ? premiumDisplayView(life, "vampire") : null;
  const letter = view?.actions.some(action => action.id === "vampire.origin.decline");
  const hints = night ? {
    supplies: night.rations[language],
    places: night.refuge?.[language] ?? t("Още нямаш убежище", "No refuge yet"),
    path: night.rank[language], decisions: night.trail[language],
  } : null;
  const options = section && night ? nightActions(life, section) : view?.actions ?? [];
  const pageTitle = section ? nightSections[section][language] : night ? t("След полунощ", "After Midnight")
    : letter ? t("Семейното писмо", "The family letter") : t("Кръволак", "Kravolak");
  return <SafeAreaView style={styles.page} edges={["bottom"]} testID="premium-vampire">
    <ScrollView contentContainerStyle={styles.scroll}>
      <ImageBackground source={nightArt} style={styles.hero} imageStyle={styles.heroImage}>
        <View style={[StyleSheet.absoluteFill, styles.shade]} />
        <View style={styles.heroCopy}>
          <LifeIcon name={letter ? "journal" : "night"} size={24} tint={nightColor.gold} />
          <Text style={styles.title} accessibilityRole="header">{pageTitle}</Text>
          {night ? !section && <>
            <Text style={styles.detail}>{lifeName(life, language)} · {ageLabel(life.age, language)} · {night.site[language]}</Text>
            <Text style={styles.detail}>{t("Видима възраст", "Visible age")} · {ageLabel(night.appearanceAge, language)}</Text>
          </> : <Text style={styles.detail}>{view?.facts[0]?.[language]}</Text>}
        </View>
      </ImageBackground>
      {!act.owned ? <NightRow label={t("Към магазина", "View in Store")} onPress={() => navigation.navigate("StoreProduct", { id: "vampire", fromPremium: true })} /> : night && !section ? <>
        <View style={styles.summary}>
          <Text style={styles.rowTitle}>{night.hunger[language]} · {night.rations[language]}</Text>
          <Text style={styles.detail}>{night.trail[language]}</Text>
        </View>
        {night.urgent.map(entry => <NightRow key={entry.id} label={entry.title[language]} detail={entry.detail[language]}
          onPress={() => entry.action ? act.open(entry.action) : setSection("supplies")} />)}
        {(Object.keys(nightSections) as NightSection[]).filter(key => key !== "decisions" || nightActions(life, key).length > 0)
          .map(key => <NightRow key={key} label={nightSections[key][language]} detail={hints?.[key]} onPress={() => setSection(key)} />)}
        <NightRow label={t("Хора", "People")} detail={t("Доверие, дарители и Обет", "Trust, donors and the oath")}
          onPress={() => navigation.navigate("People")} />
      </> : <>
        {section && <NightRow label={t("Към нощния живот", "Back to night life")} onPress={() => setSection(undefined)} />}
        {options.map(action => <NightRow label={action.label[language]} detail={action.disabled?.[language]}
          onPress={() => act.open(action.id)} key={action.id} testID={"premium-action-" + action.id} />)}
        {section === "supplies" && <NightRow label={t("Потърси доброволен дарител", "Find a willing donor")}
          onPress={() => navigation.navigate("People")} />}
      </>}
    </ScrollView>
    {act.sheet}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { backgroundColor: nightColor.paper, flex: 1 },
  scroll: { padding: 14, gap: 8 },
  hero: { minHeight: 205, borderWidth: 1, borderColor: nightColor.edge, borderRadius: 16, overflow: "hidden", justifyContent: "flex-end", marginBottom: 5 },
  heroImage: { borderRadius: 16 },
  shade: { backgroundColor: "#19101AC7" },
  heroCopy: { gap: 5, padding: 15 },
  title: { color: nightColor.ink, fontFamily: editorialSerif, fontSize: 31, fontWeight: "700" },
  detail: { color: nightColor.muted, fontSize: 14, lineHeight: 19 },
  summary: { backgroundColor: nightColor.panel, borderRadius: 12, borderWidth: 1, borderColor: nightColor.edge, padding: 12, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: nightColor.panel,
    borderRadius: 11, borderWidth: 1, borderColor: nightColor.edge, minHeight: 52, padding: 9 },
  pressed: { backgroundColor: "#523348" },
  rowIcon: { width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: "#513549" },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { color: nightColor.ink, fontSize: 15, lineHeight: 20, fontWeight: "700" },
});
