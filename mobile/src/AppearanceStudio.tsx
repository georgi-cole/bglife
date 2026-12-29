import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AvatarLook } from "../../src/avatar.ts";
import type { PortraitRegion } from "../../src/avatarArt.ts";
import type { GameState } from "../../src/engine.ts";
import { wardrobeSwatch } from "../../src/premiumAvatarArt.ts";
import { premiumDisplayView } from "../../src/premiumGameplay.ts";
import { getContentModule } from "../../src/content/modules.ts";
import { getLifeAvatarLook, isLooksUpkeep, looksComparison, looksNeedsAppearanceApproval, looksPrice, wardrobeComparison } from "../../src/premiumLooks.ts";
import type { PremiumAction } from "../../src/premiumModel.ts";
import type { StoreProduct } from "../../src/premiumStore.ts";
import { wardrobeActionId, wardrobeItemsFor, wardrobePieceForAction, type HairLengthFilter, type WardrobeSlot } from "../../src/premiumWardrobe.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { AppearanceFrame } from "./AppearanceFrame";
import { Avatar } from "./Avatar";
import { WardrobeFilters } from "./WardrobeFilters";
import { base, Button, Chip, gameColor as color, money, translation } from "./ui";

type Comparison = ReturnType<typeof looksComparison> & { equipped?: boolean };
type Choice = {
  action: PremiumAction;
  comparison: Comparison;
  region: PortraitRegion;
  swatch?: string;
};

const treatmentRegion = (id: string): PortraitRegion => {
  if (id.startsWith("extensions")) return "portrait";
  if (id.startsWith("lip-filler")) return "lips";
  if (id === "lashes") return "eyes";
  if (id === "brows") return "brows";
  return "face";
};

const wardrobeRegion: Record<WardrobeSlot, PortraitRegion> = {
  hair: "portrait", hairColor: "portrait", hairAccessory: "portrait", eyes: "eyes", eyeColor: "eyes",
  lips: "lips", lipstick: "lips", makeup: "face", lashes: "eyes", liner: "eyes",
  jewelry: "face", eyewear: "face", outfit: "portrait",
};

function LookChoice({ choice, selected, disabled, language, onSelect }: {
  choice: Choice;
  selected: boolean;
  disabled: boolean;
  language: Language;
  onSelect: () => void;
}) {
  const { action, comparison, region, swatch } = choice;
  const title = action.label[language];
  const price = looksPrice(action.id);
  const wearing = comparison.equipped ? translation(language, "Носиш го", "Wearing") : undefined;
  const meta = wearing ?? (price === undefined ? undefined : money(price, language));
  return <Pressable accessibilityRole="radio" accessibilityLabel={wearing ? title + ", " + wearing : title}
    accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onSelect}
    testID={"premium-preview-" + action.id}
    style={({ pressed }) => [styles.tile, selected && styles.selected, pressed && styles.pressed]}>
    <View style={styles.tileImage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Avatar look={comparison.equipped ? comparison.before : comparison.after} size={60} region={region} />
      {swatch && <View style={[styles.swatch, { backgroundColor: swatch }]} />}
    </View>
    <Text style={styles.tileTitle}>{title}</Text>
    {meta && <Text style={styles.tileMeta}>{meta}</Text>}
  </Pressable>;
}

function PortraitStrip({ language, current, comparison }: { language: Language; current: AvatarLook; comparison?: Comparison }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(comparison ? 132 : 148, Math.floor((width - 72) / 2), Math.floor(height * .18));
  const t = (bg: string, en: string) => translation(language, bg, en);
  const before = comparison ? t("Преди", "Before") : t("Текуща визия", "Current look");
  const after = t("След", "After");
  return <View style={[styles.stage, comparison && styles.compare]} testID="appearance-portrait-preview">
    <View style={styles.portrait}>
      <Avatar look={comparison?.before ?? current} size={size} full label={before} />
      <Text style={styles.portraitLabel}>{before}</Text>
    </View>
    {comparison && <View style={styles.portrait}>
      <Avatar look={comparison.after} size={size} full label={after} />
      <Text style={styles.portraitLabel}>{after}</Text>
    </View>}
  </View>;
}

export function AppearanceStudio({ product, life, language, initialAction, blocked, owned, saving, receipt, openStore,
  openWardrobe, openSalon, requestApproval, act }: {
  product: StoreProduct;
  life: GameState;
  language: Language;
  initialAction?: string;
  blocked?: string;
  owned: boolean;
  saving: boolean;
  receipt?: string;
  openStore: (action?: string) => void;
  openWardrobe: () => void;
  openSalon: () => void;
  requestApproval: () => void;
  act: (actionId: string) => Promise<boolean>;
}) {
  const initialPiece = initialAction && product.category === "wardrobe"
    ? wardrobePieceForAction(product.presentation, initialAction) : undefined;
  const [candidate, setCandidate] = useState(initialPiece ? wardrobeActionId(initialPiece) : initialAction);
  const [slot, setSlot] = useState<WardrobeSlot>(initialPiece?.slot ?? "hair");
  const [length, setLength] = useState<HairLengthFilter>("all");
  const t = (bg: string, en: string) => translation(language, bg, en);
  const isWardrobe = product.category === "wardrobe";
  const copy = getContentModule("premium-" + product.id, "copy");
  const view = useMemo(() => premiumDisplayView(life, product.id), [life, product.id, copy]);
  const current = useMemo(() => getLifeAvatarLook(life), [life]);
  const choices = useMemo<Choice[]>(() => {
    if (product.category !== "wardrobe") {
      return view.actions.filter(action => !isLooksUpkeep(action.id)).map(action => ({ action, comparison: looksComparison(life, action.id), region: treatmentRegion(action.id) }));
    }
    const actions = new Map(view.actions.map(action => [action.id, action]));
    return wardrobeItemsFor(product.presentation, slot, length).flatMap(piece => {
      const action = actions.get(wardrobeActionId(piece));
      if (!action) return [];
      const comparison = wardrobeComparison(life, product.presentation, action.id);
      return comparison ? [{ action, comparison, region: wardrobeRegion[piece.slot], swatch: wardrobeSwatch(piece) }] : [];
    });
  }, [life, product, slot, length, view]);
  const upkeep = owned ? view.actions.filter(action => isLooksUpkeep(action.id)) : [];
  const selected = choices.find(choice => choice.action.id === candidate);
  const reason = selected?.action.disabled?.[language] ?? blocked;
  const price = selected && !isWardrobe ? looksPrice(selected.action.id) : undefined;
  const priceNote = price !== undefined ? " · " + money(price, language) : "";
  const applyLabel = selected?.comparison.equipped ? t("Свали", "Remove") : t("Приложи", "Apply") + priceNote;

  async function apply() {
    if (selected && !reason && await act(selected.action.id)) setCandidate(undefined);
  }

  function changeCategory(value: WardrobeSlot) {
    setCandidate(undefined);
    setSlot(value);
    setLength("all");
  }

  const footer = (receipt || selected || !owned) ? <View style={styles.footer}>
    {receipt && !selected && <Text style={styles.receipt} accessibilityLiveRegion="polite">{receipt}</Text>}
    {selected && reason && <Text style={styles.reason} accessibilityLiveRegion="polite">{reason}</Text>}
    {selected ? <View style={base.row}>
      <Button label={t("Отказ", "Cancel")} secondary disabled={saving} onPress={() => setCandidate(undefined)}
        style={styles.footerButton} testID="premium-cancel-preview" />
      {owned ? <Button label={applyLabel} disabled={saving || Boolean(reason)} onPress={() => void apply()}
        style={styles.footerButton} testID="premium-apply-preview" />
        : <Button label={t("Към магазина", "View in store")} onPress={() => openStore(candidate)}
          style={styles.footerButton} testID="premium-unlock-preview" />}
    </View> : !owned && <Button label={t("Към магазина", "View in store")} onPress={() => openStore()}
      testID="premium-open-store" />}
    {!isWardrobe && owned && selected && looksNeedsAppearanceApproval(life) &&
      <Button label={t("Поискай разрешение", "Request approval")} secondary onPress={requestApproval}
        disabled={saving} testID="premium-negotiate-preview" />}
  </View> : null;

  return <SafeAreaView style={base.page} edges={["bottom"]}>
    <AppearanceFrame testID={"premium-" + product.id} preview={
      <PortraitStrip language={language} current={current} comparison={selected?.comparison} />
    } footer={footer}>
      <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={t("Външен вид", "Appearance")}>
        <Chip label={t("Гардероб", "Wardrobe")} selected={isWardrobe} onPress={openWardrobe} testID="appearance-wardrobe" />
        <Chip label={t("Салон", "Salon")} selected={!isWardrobe} onPress={openSalon} testID="appearance-salon" />
      </View>
      {isWardrobe && <WardrobeFilters l={language} slot={slot} length={length} onSlot={changeCategory} onLength={setLength} />}
      {selected && <View style={styles.detail}>
        <Text accessibilityRole="header" style={base.section}>{selected.action.label[language]}</Text>
        {!isWardrobe && selected.action.detail && <Text style={base.muted}>{selected.action.detail[language]}</Text>}
        {selected.comparison.previewAge !== selected.comparison.appearanceAge && <Text style={base.muted}>
          {t("Преглед на ", "Preview at age ") + selected.comparison.previewAge + t(" г.", ".")}
        </Text>}
      </View>}
      {!selected && owned && view.facts.map(fact => <Text style={base.muted} key={fact[language]}>{fact[language]}</Text>)}
      {upkeep.length > 0 && <View style={styles.upkeep} testID="salon-upkeep">
        <Text accessibilityRole="header" style={base.section}>{t("Годишна поддръжка", "Annual upkeep")}</Text>
        {upkeep.map(action => <View key={action.id} style={styles.plan}>
          <Button label={action.label[language]} secondary disabled={saving || Boolean(blocked || action.disabled)}
            testID={"premium-" + action.id} onPress={() => { setCandidate(undefined); void act(action.id); }} />
          {action.detail && <Text style={base.muted}>{action.detail[language]}</Text>}
          {action.disabled && <Text style={base.muted}>{action.disabled[language]}</Text>}
        </View>)}
      </View>}
      <View style={styles.grid} accessibilityRole="radiogroup"
        accessibilityLabel={isWardrobe ? t("Артикули", "Items") : t("Процедури", "Treatments")}>
        {choices.map(choice => <LookChoice key={choice.action.id} choice={choice} disabled={saving} language={language}
          selected={candidate === choice.action.id} onSelect={() => setCandidate(choice.action.id)} />)}
      </View>
      {!choices.length && <Text style={base.muted}>{t("Няма артикули в тази категория.", "No items in this category.")}</Text>}
    </AppearanceFrame>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  stage: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 12,
    paddingVertical: 8, paddingHorizontal: 10, borderRadius: 16, backgroundColor: color.deep },
  compare: { gap: 8 },
  portrait: { alignItems: "center", gap: 3, borderRadius: 12, overflow: "hidden" },
  portraitLabel: { color: color.gold, fontSize: 13, fontWeight: "800", paddingBottom: 3 },
  detail: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.line, gap: 5, paddingTop: 8 },
  upkeep: { borderWidth: 1, borderColor: color.line, borderRadius: 13, padding: 10, gap: 8, backgroundColor: color.surface },
  plan: { gap: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { flexBasis: "29%", flexGrow: 1, maxWidth: "48%", minWidth: 85, paddingHorizontal: 5, paddingVertical: 7,
    justifyContent: "flex-start", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 13,
    borderColor: color.line, backgroundColor: color.surface },
  selected: { borderColor: color.green, backgroundColor: color.lightGreen },
  pressed: { opacity: .8 },
  tileImage: { width: 60, height: 68, alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: 9 },
  tileTitle: { color: color.ink, textAlign: "center", fontSize: 13, fontWeight: "700" },
  tileMeta: { color: color.muted, textAlign: "center", fontSize: 12 },
  swatch: { position: "absolute", right: 3, bottom: 3, width: 15, height: 15, borderRadius: 8,
    borderColor: color.surface, borderWidth: 2 },
  footer: { gap: 6 },
  footerButton: { flexGrow: 1, flexShrink: 1, flexBasis: 105 },
  receipt: { color: color.green, fontSize: 14, lineHeight: 20 },
  reason: { color: color.muted, fontSize: 13, lineHeight: 18 },
});
