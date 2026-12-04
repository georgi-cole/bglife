import { useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { doPremiumAction, hasPendingStoryDecision, type GameState } from "../../src/engine.ts";
import { premiumView } from "../../src/premiumGameplay.ts";
import { politicalActionSections } from "../../src/politicalConnections.ts";
import { archiveLifeSlot, forkBirthdayChoices, forkDecisionChoices, forkLifeAtBirthday, forkLifeAtCheckpoint, moveLifeSlot, vipSlots, type VipSlot } from "../../src/premiumLives.ts";
import { getLifeAvatarLook, looksComparison, looksNeedsAppearanceApproval } from "../../src/premiumLooks.ts";
import type { PremiumAction } from "../../src/premiumModel.ts";
import { findStoreProduct, type StoreProduct } from "../../src/premiumStore.ts";
import { wardrobeItemsFor, type HairLengthFilter, type WardrobeSlot } from "../../src/premiumWardrobe.ts";
import { WardrobeFilters } from "./WardrobeFilters";
import type { Language, Session } from "../../src/sessionCodec.ts";
import { Avatar } from "./Avatar";
import { useGame, type Screens } from "./game";
import { ageLabel, base, Button, Chip, color, lifeName, money, translation } from "./ui";

type Props = NativeStackScreenProps<Screens, "Premium">;

type ActionCardProps = {
  action: PremiumAction;
  language: Language;
  blocked?: string;
  saving: boolean;
  receipt?: string;
  selected?: boolean;
  preview?: () => void;
  shop?: () => void;
  act: (actionId: string, input?: string) => Promise<boolean>;
};

function ActionCard({ action, language, blocked, saving, receipt, selected, preview, shop, act }: ActionCardProps) {
  const [input, setInput] = useState("");
  const value = input.trim();
  const reason = action.disabled?.[language] ?? blocked;
  async function run() {
    if (await act(action.id, action.input ? value : undefined)) setInput("");
  }

  return <View style={styles.action}>
    {preview && <Text accessibilityRole="header" style={base.section}>{action.label[language]}</Text>}
    {action.detail && <Text style={base.muted}>{action.detail[language]}</Text>}
    {action.input && !reason && <TextInput
      accessibilityLabel={action.input[language]} placeholder={action.input[language]}
      placeholderTextColor={color.muted} style={base.input} value={input} onChangeText={setInput}
      autoCorrect={false} editable={!saving} maxLength={100} />}
    <View style={base.row}>
      {preview ? <>
        <Button label={selected ? translation(language, "Към прегледа", "View comparison") : translation(language, "Пробвай", "Preview")}
          secondary onPress={preview} testID={"premium-preview-" + action.id} style={styles.choiceButton} />
        {shop && <Button label={translation(language, "Отключи в магазина", "Unlock in store")} onPress={shop}
          testID={"premium-unlock-" + action.id} style={styles.choiceButton} />}
      </> : <Button label={action.label[language]} disabled={saving || Boolean(reason) || Boolean(action.input && !value)}
        testID={"premium-action-" + action.id} onPress={() => void run()} style={styles.choiceButton} />}
    </View>
    {reason && <Text style={base.muted}>{reason}</Text>}
    {receipt && <Text accessibilityLiveRegion="polite" style={[base.body, styles.receipt]}>{receipt}</Text>}
  </View>;
}

function PortraitPreview({ life, candidate, language, accent, alternatives, blocked, select, clear, apply, shop, negotiate }: {
  life: GameState;
  candidate?: PremiumAction;
  language: Language;
  accent: string;
  alternatives: readonly PremiumAction[];
  blocked?: string;
  select: (id: string) => void;
  clear: () => void;
  apply?: () => void;
  shop?: () => void;
  negotiate?: () => void;
}) {
  const comparison = candidate ? looksComparison(life, candidate.id) : null;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const current = t("Твоята визия", "Your look");
  return <View style={base.card}>
    <Text accessibilityRole="header" style={base.section}>{candidate?.label[language] ?? current}</Text>
    {candidate?.detail && <Text style={base.muted}>{candidate.detail[language]}</Text>}
    <View style={[styles.portraits, { borderColor: accent }]}>
      <View style={styles.portraitColumn}>
        <Avatar look={comparison?.before ?? getLifeAvatarLook(life)} size={126} full label={candidate ? t("Преди", "Before") : current} />
        {candidate && <Text style={styles.portraitLabel}>{t("Преди", "Before")}</Text>}
      </View>
      {comparison && <View style={styles.portraitColumn}>
        <Avatar look={comparison.after} size={126} full label={t("След", "After")} />
        <Text style={styles.portraitLabel}>{t("След", "After")}</Text>
      </View>}
    </View>
    {comparison && comparison.previewAge !== comparison.appearanceAge &&
      <Text style={base.muted}>{t("Преглед на ", "Preview at age ") + comparison.previewAge + t(" г.", ".")}</Text>}
    {candidate?.disabled && <Text style={base.muted}>{candidate.disabled[language]}</Text>}
    {blocked && blocked !== candidate?.disabled?.[language] && <Text style={base.muted}>{blocked}</Text>}
    {candidate && alternatives.length > 0 && <View style={base.field}>
      <Text style={base.section}>{t("Съвместими прически за екстеншъните", "Compatible hairstyles for extensions")}</Text>
      <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={t("Съвместими прически", "Compatible hairstyles")}>
        {alternatives.map(action => <Chip key={action.id} label={action.label[language]} selected={candidate.id === action.id}
          onPress={() => select(action.id)} testID={"premium-style-" + action.id} />)}
      </View>
    </View>}
    {candidate && <View style={base.row}>
      <Button label={t("Изчисти прегледа", "Clear preview")} secondary onPress={clear} style={styles.choiceButton} />
      {apply && <Button label={t("Потвърди процедурата", "Confirm treatment")} onPress={apply} style={styles.choiceButton} testID="premium-apply-preview" />}
      {shop && <Button label={t("Отключи в магазина", "Unlock in store")} onPress={shop} style={styles.choiceButton} testID="premium-unlock-preview" />}
      {negotiate && <Button label={t("Поискай промяна на визията", "Request approval for a look change")} onPress={negotiate}
        style={styles.choiceButton} testID="premium-negotiate-preview" />}
    </View>}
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
        {decisions.map(point => <Button key={point.index} label={decisionLabels[point.kind] + " · " + ageLabel(point.age, language)}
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
  const aesthetics = product.id === "aesthetics";
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [candidate, setCandidate] = useState(initialAction);
  const [slot, setSlot] = useState<WardrobeSlot>("hair");
  const [length, setLength] = useState<HairLengthFilter>("all");
  const [expandedSection, setExpandedSection] = useState<string>();
  const [receipt, setReceipt] = useState<{ id: string; text: string; age: number }>();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const blocked = gameplayBlock(life, owned, language);
  const view = premiumView(life, product.id);
  const pieceIds = product.category === "wardrobe"
    ? new Set(wardrobeItemsFor(product.presentation, slot, length).map(piece => piece.id as string)) : undefined;
  const actions = pieceIds ? view.actions.filter(action => pieceIds.has(action.id)) : view.actions;
  const currentReceipt = receipt?.age === life.age ? receipt : undefined;
  const previewAction = aesthetics && candidate ? actions.find(action => action.id === candidate) : undefined;
  const alternatives = previewAction?.id.startsWith("extensions") ? actions.filter(action => action.id.startsWith("extensions.")) : [];
  const previewEnabled = !saving && !blocked && previewAction && !previewAction.disabled;
  const highlighted = !aesthetics && initialAction ? actions.find(action => action.id === initialAction) : undefined;
  const orderedActions = highlighted ? [highlighted, ...actions.filter(action => action !== highlighted)] : actions;
  const directActions = orderedActions.filter(action => !action.section);

  function preview(id: string) {
    setCandidate(id);
    scroll.current?.scrollTo({ y: 0, animated: true });
  }

  function openStore(id?: string) {
    if (id) setCandidate(id);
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
      if (aesthetics) {
        setCandidate(undefined);
        scroll.current?.scrollTo({ y: 0, animated: true });
      }
      return true;
    }
    return false;
  }

  const renderAction = (action: PremiumAction) => <ActionCard key={action.id} action={action} act={act}
    language={language} saving={saving} blocked={blocked} selected={candidate === action.id}
    preview={aesthetics ? () => preview(action.id) : undefined} shop={aesthetics && !owned ? () => openStore(action.id) : undefined}
    receipt={!aesthetics && currentReceipt?.id === action.id ? currentReceipt.text : undefined}/>;

  return <SafeAreaView style={base.page} edges={["bottom"]} testID={"premium-" + product.id}>
    <ScrollView ref={scroll} contentContainerStyle={base.scroll} keyboardShouldPersistTaps="handled">
      <View style={[base.card, styles.hero, { borderTopColor: product.accent }]}>
        <Text accessibilityRole="header" style={base.heading}>{product.name[language]}</Text>
        <Text style={base.body}>{product.pitch[language]}</Text>
        {!owned && !aesthetics && <Button label={t("Към пакета в магазина", "View in store")} testID="premium-open-store"
          onPress={() => openStore()} />}
        {blocked && <Text accessibilityLiveRegion="polite" style={base.muted}>{blocked}</Text>}
      </View>
      {owned && product.id === "vip" && <VipLives navigation={navigation} />}
      {(aesthetics || (owned && product.category === "wardrobe")) &&
        <PortraitPreview life={life} candidate={previewAction} language={language} accent={product.accent}
          alternatives={alternatives} blocked={previewAction && blocked} select={preview} clear={() => setCandidate(undefined)}
          apply={previewEnabled ? () => void act(previewAction.id) : undefined}
          shop={!owned && previewAction ? () => openStore(previewAction.id) : undefined}
          negotiate={owned && previewAction && looksNeedsAppearanceApproval(life)
            ? () => navigation.push("Premium", { id: "actor", action: "negotiate-look" }) : undefined} />}
      {aesthetics && currentReceipt && <Text accessibilityLiveRegion="polite" style={[base.body, styles.receipt]}>{currentReceipt.text}</Text>}
      {owned && view.facts.length > 0 && <View style={base.card}>
        <Text accessibilityRole="header" style={base.section}>{t("Състояние", "Status")}</Text>
        {view.facts.map((fact, index) => <Text key={index} style={base.body}>{fact[language]}</Text>)}
      </View>}
      {owned && product.category === "wardrobe" && <View style={base.card}>
        <WardrobeFilters l={language} slot={slot} length={length} onSlot={setSlot} onLength={setLength} />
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
      {(owned || aesthetics) && directActions.length > 0 && <View style={base.card}>
        <Text accessibilityRole="header" style={base.section}>{aesthetics ? t("Процедури", "Treatments") : t("Действия", "Actions")}</Text>
        {directActions.map(renderAction)}
      </View>}
      {!aesthetics && currentReceipt && !actions.some(action => action.id === currentReceipt.id) &&
        <Text accessibilityLiveRegion="polite" style={[base.body, styles.receipt]}>{currentReceipt.text}</Text>}
    </ScrollView>
  </SafeAreaView>;
}

export function PremiumScreen({ route, navigation }: Props) {
  const product = findStoreProduct(route.params.id);
  const action = route.params.action;
  return product ? <PlayPack key={product.id + ":" + (action ?? "")} product={product} navigation={navigation} initialAction={action} /> : null;
}

const styles = StyleSheet.create({
  hero: { borderTopWidth: 4, paddingTop: 14 },
  portraits: { minHeight: 150, borderWidth: 1, borderRadius: 14, overflow: "hidden", backgroundColor: color.lightGreen,
    flexDirection: "row", flexWrap: "wrap", justifyContent: "center", paddingVertical: 4, columnGap: 6 },
  portraitColumn: { alignItems: "center", alignSelf: "center", gap: 3 },
  portraitLabel: { color: color.green, fontSize: 13, fontWeight: "800", paddingBottom: 6 },
  action: { borderTopWidth: 1, borderColor: color.line, paddingTop: 11, marginTop: 3, gap: 7 },
  choiceButton: { flexGrow: 1, flexShrink: 1 },
  receipt: { backgroundColor: color.lightGreen, borderLeftWidth: 3, borderColor: color.green, borderRadius: 9, padding: 10 },
});
