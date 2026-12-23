import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { doPremiumAction, hasPendingStoryDecision, type GameState } from "../../src/engine.ts";
import { premiumDisplayView } from "../../src/premiumGameplay.ts";
import { politicalActionSections } from "../../src/politicalConnections.ts";
import { archiveLifeSlot, forkBirthdayChoices, forkDecisionChoices, forkLifeAtBirthday, forkLifeAtCheckpoint, moveLifeSlot, vipSlots, type VipSlot } from "../../src/premiumLives.ts";
import type { PremiumAction } from "../../src/premiumModel.ts";
import { findStoreProduct, wardrobeProductFor, type StoreProduct } from "../../src/premiumStore.ts";
import type { Language, Session } from "../../src/sessionCodec.ts";
import { AppearanceStudio } from "./AppearanceStudio";
import { NightLifeScreen } from "./NightLifeScreen";
import { useGame, type Screens } from "./game";
import { ageLabel, base, Button, Chip, gameColor as color, lifeName, money, translation } from "./ui";

type Props = NativeStackScreenProps<Screens, "Premium">;

type ActionCardProps = {
  action: PremiumAction;
  language: Language;
  blocked?: string;
  saving: boolean;
  receipt?: string;
  act: (actionId: string, input?: string) => Promise<boolean>;
};

function ActionCard({ action, language, blocked, saving, receipt, act }: ActionCardProps) {
  const [input, setInput] = useState("");
  const value = input.trim();
  const reason = action.disabled?.[language] ?? blocked;
  async function run() {
    if (await act(action.id, action.input ? value : undefined)) setInput("");
  }

  return <View style={styles.action}>
    {action.detail && <Text style={base.muted}>{action.detail[language]}</Text>}
    {action.input && !reason && <TextInput
      accessibilityLabel={action.input[language]} placeholder={action.input[language]}
      placeholderTextColor={color.muted} style={base.input} value={input} onChangeText={setInput}
      autoCorrect={false} editable={!saving} maxLength={100} />}
    <View style={base.row}>
      <Button label={action.label[language]} disabled={saving || Boolean(reason) || Boolean(action.input && !value)}
        testID={"premium-action-" + action.id} onPress={() => void run()} style={styles.choiceButton} />
    </View>
    {reason && <Text style={base.muted}>{reason}</Text>}
    {receipt && <Text accessibilityLiveRegion="polite" style={[base.body, styles.receipt]}>{receipt}</Text>}
  </View>;
}

function gameplayBlock(life: GameState, owned: boolean, language: Language) {
  const t = (bg: string, en: string) => translation(language, bg, en);
  if (life.finished) return t("Животът е приключил. Дневникът остава достъпен.", "This life has ended. Its journal is still available.");
  if (!owned) return t("Заключено. Отключи пакета в магазина.", "Locked. Unlock this pack in the store.");
  if (life.lifespanStart === null) return t("Достъпно в нов живот.", "Available in a new life.");
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  if (naming || notice || pregnancy?.gestation || hasPendingStoryDecision(life)) {
    return t("Завърши текущото събитие в дневника.", "Finish the current event in the journal.");
  }
  return undefined;
}

function VipLives({ navigation }: { navigation: Props["navigation"] }) {
  const { session, updateSession, language, saving } = useGame();
  const [target, setTarget] = useState<VipSlot>();
  const [archiveTarget, setArchiveTarget] = useState<{ id: VipSlot; life: GameState }>();
  const [notice, setNotice] = useState<string>();
  const slots = vipSlots(session);
  const empty = slots.filter(slot => !slot.active && !slot.life);
  const destination = empty.find(slot => slot.id === target)?.id ?? empty[0]?.id;
  const birthdays = forkBirthdayChoices(session);
  const decisions = forkDecisionChoices(session);
  const t = (bg: string, en: string) => translation(language, bg, en);

  function slotName(id: VipSlot) {
    return t("Слот ", "Slot ") + (id + 1);
  }

  async function switchTo(id: VipSlot) {
    let moved = false;
    const saved = await updateSession(current => {
      if (current !== session) return current;
      const next = moveLifeSlot(current, id);
      moved = next !== current;
      return next;
    });
    if (saved && moved) navigation.navigate("Journal");
  }

  async function archive(id: VipSlot) {
    if (archiveTarget?.id !== id) return;
    let moved = false;
    const saved = await updateSession(current => {
      if (current !== session) return current;
      const selected = vipSlots(current).find(slot => slot.id === id);
      if (selected?.life !== archiveTarget.life) return current;
      const next = archiveLifeSlot(current, id);
      moved = next !== current;
      return next;
    });
    if (saved && moved) {
      setArchiveTarget(undefined);
      setNotice(slotName(id) + " · " + t("Дневникът е преместен в албума.", "Journal moved to the album."));
    }
  }

  async function fork(id: VipSlot, branch: (current: Session) => Session) {
    let moved = false;
    const saved = await updateSession(current => {
      if (current !== session) return current;
      const next = branch(current);
      moved = next !== current;
      return next;
    });
    if (saved && moved) {
      setNotice(t("Разклонението е създадено в ", "Branch created in ") + slotName(id) + ".");
      navigation.navigate("Journal");
    }
  }

  const decisionLabels = {
    ritual: t("Нощен обет", "Midnight oath"),
    runoff: t("Балотаж", "Election runoff"),
    contract: t("Снимачна оферта", "Casting offer"),
    "spare-key": t("Резервният ключ", "The spare key"),
  };

  return <>
    <View style={base.card}>
      <Text accessibilityRole="header" style={base.section}>{t("Твоите животи", "Your lives")}</Text>
      {slots.map(slot => {
        const character = slot.life;
        const mayArchive = character && (!slot.active || character.finished);
        const confirming = archiveTarget?.id === slot.id && archiveTarget.life === character;
        return <View key={slot.id} style={styles.action}>
          <Text style={base.section}>{slotName(slot.id)}{slot.active && slot.life ? " · " + t("Текущ", "Current") : ""}</Text>
          <Text style={base.body}>{slot.life ? lifeName(slot.life, language) + " · " + ageLabel(slot.life.age, language) +
            (slot.life.finished ? " · " + t("Приключил", "Ended") : "") : t("Свободен слот", "Empty slot")}</Text>
          <View style={base.row}>
            {!slot.life && <Button label={t("Започни живот", "Start a life")} testID={"vip-new-" + slot.id}
              disabled={saving} onPress={() => navigation.navigate("NewLife", { vipSlot: slot.id })} />}
            {slot.active && slot.life && <Button label={t("Към дневника", "Open journal")} secondary
              onPress={() => navigation.navigate("Journal")} />}
            {!slot.active && slot.life && <Button label={t("Играй този живот", "Play this life")} testID={"vip-switch-" + slot.id}
              disabled={saving} onPress={() => void switchTo(slot.id)} />}
            {mayArchive && !confirming && <Button label={t("В албума", "Move to album")} secondary testID={"vip-archive-" + slot.id}
              disabled={saving} onPress={() => setArchiveTarget({ id: slot.id, life: character })} />}
          </View>
          {mayArchive && confirming && <View style={base.field}>
            <Text style={base.body}>{t("Дневникът ще остане в албума. Слотът ще се освободи.", "The journal will stay in your album. The slot will become available.")}</Text>
            <View style={base.row}>
              <Button label={t("Отказ", "Cancel")} secondary disabled={saving} onPress={() => setArchiveTarget(undefined)}
                testID={"vip-cancel-archive-" + slot.id} />
              <Button label={t("Потвърди преместването", "Confirm move to album")} disabled={saving}
                testID={"vip-confirm-archive-" + slot.id} onPress={() => void archive(slot.id)} />
            </View>
          </View>}
        </View>;
      })}
      {notice && <Text accessibilityLiveRegion="polite" style={[base.body, styles.receipt]}>{notice}</Text>}
    </View>
    <View style={base.card}>
      <Text accessibilityRole="header" style={base.section}>{t("Ами ако?", "What if?")}</Text>
      <Text style={base.body}>{t("Избери минал рожден ден и продължи историята в свободен слот.", "Choose a past birthday and continue the story in an empty slot.")}</Text>
      {destination === undefined && <Text style={base.muted}>{t("Освободи слот, като преместиш дневник в албума.", "Move a journal to the album to free a slot.")}</Text>}
      {!birthdays.length && !decisions.length &&
        <Text style={base.muted}>{t("Още няма момент за разклонение.", "There is no moment available to branch yet.")}</Text>}
      {destination !== undefined && (birthdays.length > 0 || decisions.length > 0) && <>
        <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={t("Свободен слот за разклонение", "Empty slot for the branch")}>
          {empty.map(slot => <Chip key={slot.id} label={slotName(slot.id)} selected={destination === slot.id} onPress={() => setTarget(slot.id)} />)}
        </View>
        {birthdays.map(age => <Button key={age} label={ageLabel(age, language)} secondary disabled={saving} testID={"vip-fork-" + age}
          onPress={() => void fork(destination, current => forkLifeAtBirthday(current, age, destination))} />)}
        {decisions.map(point => <Button key={point.index + "-" + point.kind} label={decisionLabels[point.kind] + " · " + ageLabel(point.age, language)}
          secondary disabled={saving} testID={"vip-fork-point-" + point.index}
          onPress={() => void fork(destination, current => forkLifeAtCheckpoint(current, point.index, destination))} />)}
      </>}
    </View>
  </>;
}

function PlayPack({ product, navigation, initialAction }: {
  product: StoreProduct;
  navigation: Props["navigation"];
  initialAction?: string;
}) {
  const { session, updateSession, language, saving, premiumOwned } = useGame();
  const life = session.life;
  const owned = premiumOwned.includes(product.id);
  const [expandedSection, setExpandedSection] = useState<string>();
  const [receipt, setReceipt] = useState<{ id: string; text: string; age: number }>();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const blocked = gameplayBlock(life, owned, language);
  const currentReceipt = receipt?.age === life.age ? receipt : undefined;

  function openStore(id?: string) {
    navigation.navigate("StoreProduct", { id: product.id, action: id });
  }

  async function act(actionId: string, input?: string) {
    let result: string | undefined;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doPremiumAction(life, product.id, actionId, premiumOwned, input, life.age);
      if (next === life) return current;
      const entry = next.history[life.history.length];
      if (entry) {
        result = entry.text[language] + (entry.cashDelta ? " · " + (entry.cashDelta > 0 ? "+" : "") + money(entry.cashDelta, language) : "");
      }
      return { ...current, life: next };
    });
    if (saved && result) {
      setReceipt({ id: actionId, text: result, age: life.age });
      return true;
    }
    return false;
  }

  if (product.id === "aesthetics" || product.category === "wardrobe") {
    return <AppearanceStudio product={product} life={life} language={language} initialAction={initialAction} blocked={blocked}
      owned={owned} saving={saving} receipt={currentReceipt?.text} openStore={openStore} act={act}
      openWardrobe={() => {
        if (product.category !== "wardrobe") navigation.replace("Premium", { id: wardrobeProductFor(life.avatar?.presentation) });
      }}
      openSalon={() => {
        if (product.id !== "aesthetics") navigation.replace("Premium", { id: "aesthetics" });
      }}
      requestApproval={() => navigation.push("Premium", { id: "actor", action: "negotiate-look" })} />;
  }

  const view = premiumDisplayView(life, product.id);
  const actions = view.actions;
  const highlighted = initialAction ? actions.find(action => action.id === initialAction) : undefined;
  const orderedActions = highlighted ? [highlighted, ...actions.filter(action => action !== highlighted)] : actions;
  const directActions = orderedActions.filter(action => !action.section);
  const renderAction = (action: PremiumAction) => <ActionCard key={action.id} action={action} act={act}
    language={language} saving={saving} blocked={blocked}
    receipt={currentReceipt?.id === action.id ? currentReceipt.text : undefined}/>;

  return <SafeAreaView style={base.page} edges={["bottom"]} testID={"premium-" + product.id}>
    <ScrollView contentContainerStyle={base.scroll} keyboardShouldPersistTaps="handled">
      <View style={[base.card, styles.hero, { borderTopColor: product.accent }]}>
        <Text accessibilityRole="header" style={base.heading}>{product.name[language]}</Text>
        <Text style={base.body}>{product.pitch[language]}</Text>
        {!owned && <Button label={t("Към пакета в магазина", "View in store")} testID="premium-open-store"
          onPress={() => openStore()} />}
        {blocked && <Text accessibilityLiveRegion="polite" style={base.muted}>{blocked}</Text>}
      </View>
      {owned && product.id === "vip" && <VipLives navigation={navigation} />}
      {owned && view.facts.length > 0 && <View style={base.card}>
        <Text accessibilityRole="header" style={base.section}>{t("Състояние", "Status")}</Text>
        {view.facts.map((fact, index) => <Text key={index} style={base.body}>{fact[language]}</Text>)}
      </View>}
      {owned && Object.entries(politicalActionSections).map(([id, title]) => {
        const items = orderedActions.filter(action => action.section === id);
        const expanded = (expandedSection ?? highlighted?.section) === id;
        return items.length > 0 && <View style={base.card} key={id}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
            onPress={() => setExpandedSection(expanded ? "" : id)}>
            <Text style={base.section}>{title[language]}</Text>
          </Pressable>
          {expanded && items.map(renderAction)}
        </View>;
      })}
      {owned && directActions.length > 0 && <View style={base.card}>
        <Text accessibilityRole="header" style={base.section}>{t("Действия", "Actions")}</Text>
        {directActions.map(renderAction)}
      </View>}
      {currentReceipt && !actions.some(action => action.id === currentReceipt.id) &&
        <Text accessibilityLiveRegion="polite" style={[base.body, styles.receipt]}>{currentReceipt.text}</Text>}
    </ScrollView>
  </SafeAreaView>;
}

export function PremiumScreen({ route, navigation }: Props) {
  const product = findStoreProduct(route.params.id);
  const action = route.params.action;
  if (route.params.id === "vampire") return <NightLifeScreen key={action ?? "night"} navigation={navigation} initialAction={action} />;
  return product ? <PlayPack key={product.id + ":" + (action ?? "")} product={product} navigation={navigation} initialAction={action} /> : null;
}

const styles = StyleSheet.create({
  hero: { borderTopWidth: 4, paddingTop: 14 },
  action: { borderTopWidth: 1, borderColor: color.line, paddingTop: 11, marginTop: 3, gap: 7 },
  choiceButton: { flexGrow: 1, flexShrink: 1 },
  receipt: { backgroundColor: color.lightGreen, borderLeftWidth: 3, borderColor: color.green, borderRadius: 9, padding: 10 },
});
