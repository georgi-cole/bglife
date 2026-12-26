import { useEffect, useState, type ComponentProps } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AvatarTraits } from "../../src/avatar.ts";
import { featuredStoreProduct, findStoreProduct, storeCardPitch, storeCopy, storeFilters, storePortrait, storeSections, wardrobeStages, type StoreFilter, type StoreProduct } from "../../src/premiumStore.ts";
import { toggleWardrobePiece, wardrobeItemsFor, wardrobeOpeningLook, type HairLengthFilter, type WardrobeSelection, type WardrobeSlot } from "../../src/premiumWardrobe.ts";
import { wardrobeHairColors, wardrobeLiners } from "../../src/premiumAvatarArt.ts";
import { isPremiumCareer } from "../../src/premiumCareers.ts";
import { WardrobeFilters } from "./WardrobeFilters";
import type { Language } from "../../src/sessionCodec.ts";
import { Avatar } from "./Avatar";
import { useGame, type Screens } from "./game";
import { base, Button, Chip, translation, type ChipPaint } from "./ui";

type Pack = Extract<StoreProduct, { category: "packs" }>;
type Collection = Extract<StoreProduct, { category: "wardrobe" }>;

export const storePalette = {
  paper: "#101B17", surface: "#202F29", raised: "#2A3E34", ink: "#F5E9D5",
  muted: "#C1CCBF", brass: "#EDCC91", line: "#51685B", darkInk: "#272013",
};
const chipPaint: ChipPaint = {
  surface: storePalette.raised, selected: "#485745", edge: storePalette.line, accent: storePalette.brass, ink: storePalette.ink,
};

function StoreButton({ secondary, ...props }: ComponentProps<typeof Button>) {
  return <Button {...props} secondary={secondary} style={secondary ? styles.secondaryButton : styles.primaryButton}
    labelStyle={secondary ? styles.secondaryLabel : styles.primaryLabel}/>;
}

const images: Record<Pack["id"], ImageSourcePropType> = {
  vip: require("../../public/art/store/vip.webp"),
  rentals: require("../../public/art/store/rentals.webp"),
  creator: require("../../public/art/store/creator.webp"),
  vampire: require("../../public/art/store/vampire.webp"),
  actor: require("../../public/art/store/actor.webp"),
  politics: require("../../public/art/store/politics.webp"),
  writer: require("../../public/art/store/writer.webp"),
  aesthetics: require("../../public/art/store/aesthetics.webp"),
};

function ProductArt({ product, featured, detail }: { product: StoreProduct; featured?: boolean; detail?: boolean }) {
  return (
    <View style={[styles.art, featured && styles.featuredArt, detail && styles.detailArt, { backgroundColor: product.accent }]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {product.category === "packs"
        ? <Image accessible={false} source={images[product.id]} style={styles.cover} resizeMode="cover" />
        : <Avatar size={detail ? 195 : 124} full label="" look={storePortrait(product.presentation, null, 25, wardrobeOpeningLook[product.presentation])} />}
    </View>
  );
}

function StoreCard({ product, l, onPress, featured }: { product: StoreProduct; l: Language; onPress: () => void; featured?: boolean }) {
  const { billing, premiumOwned } = useGame();
  const owned = premiumOwned.includes(product.id);
  const price = billing.price(product.id);
  const action = owned ? translation(l, "Купен", "Owned")
    : billing.pending.includes(product.id) ? translation(l, "Очаква потвърждение", "Awaiting approval")
    : price ?? translation(l, "Разгледай", "Explore");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={product.name[l]} accessibilityHint={action} onPress={onPress}
      testID={"store-product-" + product.id} style={({ pressed }) => [styles.card, featured && styles.featured, pressed && styles.pressed]}>
      <ProductArt product={product} featured={featured} />
      <View style={[styles.cardCopy, featured && styles.featuredCopy]}>
        <Text style={[styles.cardName, featured && styles.featuredName]}>{product.name[l]}</Text>
        <Text style={[styles.cardPitch, featured && styles.featuredPitch]}>{storeCardPitch(product.id)[l]}</Text>
        <View style={styles.cardFooter}>
          <Text style={[styles.cardAction, featured && styles.featuredAction]}>{action}</Text>
          <Text accessible={false} style={[styles.cardAction, featured && styles.featuredAction]}>›</Text>
        </View>
      </View>
    </Pressable>
  );
}

function RestorePurchases() {
  const { language, billing } = useGame();
  const [message, setMessage] = useState("");
  const t = (bg: string, en: string) => translation(language, bg, en);
  if (billing.mode === "preview" || billing.mode === "playtest") return <Text style={styles.previewNote}>{storeCopy.previewNote[language]}</Text>;
  return <View style={styles.panel}>
    <StoreButton secondary disabled={billing.busy || !billing.ready} testID="restore-purchases"
      label={t("Възстанови покупки", "Restore purchases")} onPress={async () => {
        const result = await billing.restore();
        setMessage(result === "restored" ? t("Покупките са сверени.", "Purchases checked.") : t("Възстановяването не успя. Опитай пак.", "Restore failed. Try again."));
      }} />
    {message && <Text accessibilityLiveRegion="polite" style={styles.previewNote}>{message}</Text>}
  </View>;
}

export function StoreScreen({ navigation }: NativeStackScreenProps<Screens, "Store">) {
  const { language: l } = useGame();
  const [filter, setFilter] = useState<StoreFilter>("all");
  const featured = findStoreProduct(featuredStoreProduct)!;
  const open = (id: StoreProduct["id"]) => navigation.navigate("StoreProduct", { id });

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]} testID="premium-store">
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.filters}>
          {storeFilters.map(tab => <Pressable key={tab.id} accessibilityRole="button" accessibilityState={{ selected: tab.id === filter }}
            onPress={() => setFilter(tab.id)} style={[styles.filter, tab.id === filter && styles.activeFilter]}>
            <Text style={[styles.filterLabel, tab.id === filter && styles.activeLabel]}>{tab.label[l]}</Text>
          </Pressable>)}
        </View>
        {(filter === "all" || filter === "packs") && <StoreCard product={featured} l={l} featured onPress={() => open(featured.id)} />}
        {storeSections.filter(section => filter === "all" || filter === section.id).map(section =>
          <View style={styles.shelf} key={section.id}>
            <Text accessibilityRole="header" style={styles.shelfTitle}>{section.label[l]}</Text>
            <View style={styles.grid}>
              {section.products.map(id => <View style={styles.cell} key={id}>
                <StoreCard product={findStoreProduct(id)!} l={l} onPress={() => open(id)} />
              </View>)}
            </View>
          </View>)}
        <RestorePurchases />
      </ScrollView>
    </SafeAreaView>
  );
}

function PackScene({ product, l }: { product: Pack; l: Language }) {
  const [choice, setChoice] = useState<0 | 1>();
  return (
    <View style={[styles.panel, styles.scene]}>
      <Text accessibilityRole="header" style={styles.section}>{storeCopy.scene[l]}</Text>
      <Text style={styles.body}>{product.scene.prompt[l]}</Text>
      {choice === undefined ? product.scene.choices.map(({ label }, index) =>
        <StoreButton key={label.en} label={label[l]} secondary onPress={() => setChoice(index === 0 ? 0 : 1)} />) : <>
        <Text accessibilityLiveRegion="polite" testID="store-scene-outcome" style={[styles.body, styles.outcome]}>
          {product.scene.choices[choice].outcome[l]}
        </Text>
        <StoreButton label={storeCopy.tryAgain[l]} secondary onPress={() => setChoice(undefined)} />
      </>}
    </View>
  );
}

function TryOn({ product, l, avatar, age }: { product: Collection; l: Language; avatar: AvatarTraits | null; age: number }) {
  const [previewAge, setPreviewAge] = useState(age >= 13 ? age : 25);
  const [slot, setSlot] = useState<WardrobeSlot>("hair");
  const [length, setLength] = useState<HairLengthFilter>("all");
  const [look, setLook] = useState<WardrobeSelection>(wardrobeOpeningLook[product.presentation]);
  const portrait = storePortrait(product.presentation, avatar, previewAge, look);

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.section}>{storeCopy.tryOn[l]}</Text>
      <View style={[styles.portrait, { backgroundColor: product.accent }]}>
        <Avatar look={portrait} size={192} label={storeCopy.portrait[l]} full />
      </View>
      <Text style={styles.hint}>{storeCopy.age[l]}</Text>
      <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={storeCopy.age[l]}>
        {wardrobeStages.map(stage => <Chip key={stage.id} paint={chipPaint} testID={"wardrobe-age-" + stage.id}
          label={stage.id === "elder" ? (l === "bg" ? "Възрастен" : "Elder") : stage.label[l]}
          selected={portrait.stage.id === stage.id} onPress={() => setPreviewAge(stage.previewAge)} />)}
      </View>
      <WardrobeFilters l={l} slot={slot} length={length} onSlot={setSlot} onLength={setLength} paint={chipPaint} />
      <View style={base.row}>
        {wardrobeItemsFor(product.presentation, slot, length).map(piece =>
          <Chip key={piece.id} paint={chipPaint} label={piece.name[l]} selected={look[piece.slot] === piece.id}
            swatch={piece.slot === "hairColor" ? wardrobeHairColors[piece.id].light : piece.slot === "liner" ? wardrobeLiners[piece.id].color : undefined}
            testID={"wardrobe-piece-" + piece.id} onPress={() => setLook(current => toggleWardrobePiece(current, piece))} />)}
      </View>
      <StoreButton label={storeCopy.resetLook[l]} secondary onPress={() => setLook({})} />
    </View>
  );
}

export function StoreProductScreen({ route, navigation }: NativeStackScreenProps<Screens, "StoreProduct">) {
  const { language: l, session, premiumOwned, billing } = useGame();
  const [message, setMessage] = useState("");
  const [waitingForRestore, setWaitingForRestore] = useState(false);
  const t = (bg: string, en: string) => translation(l, bg, en);
  useEffect(() => {
    if (waitingForRestore && premiumOwned.includes(route.params.id) && navigation.canGoBack()) navigation.goBack();
  }, [waitingForRestore, premiumOwned, navigation, route.params.id]);
  const product = findStoreProduct(route.params.id);
  if (!product) return null;
  const price = billing.price(product.id);
  const awaiting = billing.pending.includes(product.id);
  const owned = premiumOwned.includes(product.id);
  const fromPremium = route.params.fromPremium === true || route.params.action !== undefined;
  const enter = () => {
    if (fromPremium && navigation.canGoBack()) navigation.goBack();
    else if (isPremiumCareer(product.id)) {
      const routes = navigation.getState().routes;
      const home = routes.find(entry => entry.name === "Home");
      const journal = routes.find(entry => entry.name === "Journal" && !entry.params);
      const params: Screens["Occupation"] = { section: "career", panel: "special", track: product.id };
      navigation.reset({
        index: 2,
        routes: [{ name: "Home", key: home?.key }, { name: "Journal", key: journal?.key }, { name: "Occupation", params }],
      });
    } else navigation.replace("Premium", { id: product.id, action: route.params.action });
  };
  async function buy() {
    const result = await billing.purchase(product!.id);
    if (result === "success") return enter();
    if (result === "cancelled" && fromPremium && navigation.canGoBack()) return navigation.goBack();
    const status = result === "pending" ? t("Потвърждението се очаква от магазина.", "Waiting for store approval.")
      : result === "cancelled" ? t("Покупката е отменена.", "Purchase cancelled.")
      : t("Покупката не мина. Опитай отново.", "The purchase did not complete. Try again.");
    setMessage(status);
  }

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]} testID="store-product-details">
      <ScrollView key={product.id} contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <ProductArt product={product} detail />
          <View style={styles.heroCopy}>
            <Text style={[styles.offer, { color: product.accent }]}>{storeCopy.oneTime[l]}</Text>
            <Text style={styles.heroPitch}>{product.pitch[l]}</Text>
            {owned ? <StoreButton label={t("Отвори в играта", "Open in game")} onPress={enter} />
              : price ? <>
                <Text style={styles.availability}>{price}</Text>
                <StoreButton label={awaiting ? t("Очаква потвърждение", "Awaiting approval") : t("Купи", "Buy")}
                  disabled={billing.busy || awaiting} testID="buy-premium-product" onPress={() => { void buy(); }} />
              </> : <Text style={styles.availability}>{billing.problem ? t("Магазинът е временно недостъпен.", "The store is temporarily unavailable.")
                : billing.mode === "preview" ? storeCopy.comingSoon[l] : t("Офертата е недостъпна.", "This offer is unavailable.")}</Text>}
            {billing.revoked.includes(product.id) && <Text style={styles.availability}>{t("Достъпът е отнет от магазина.", "Store access was revoked.")}</Text>}
            {message && <Text accessibilityLiveRegion="polite" style={styles.availability}>{message}</Text>}
            {fromPremium && !owned && billing.mode === "store" &&
              <StoreButton secondary label={t("Възстанови този пакет", "Restore this pack")} disabled={billing.busy || !billing.ready}
                onPress={async () => {
                  const outcome = await billing.restore();
                  setWaitingForRestore(outcome === "restored");
                  setMessage(outcome === "restored" ? t("Покупките са сверени.", "Purchases checked.") : t("Опитай отново.", "Try again."));
                }} />}
          </View>
        </View>
        {product.category === "packs" ? <PackScene product={product} l={l} />
          : <TryOn product={product} l={l} avatar={session.life.avatar} age={session.life.age} />}
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.section}>{storeCopy.included[l]}</Text>
          {product.features.map(feature => <View key={feature.en} style={styles.feature}>
            <Text accessible={false} style={styles.tick}>✓</Text><Text style={styles.featureText}>{feature[l]}</Text>
          </View>)}
          <Text accessibilityRole="header" style={styles.section}>{storeCopy.entry[l]}</Text>
          <Text style={styles.body}>{product.entrance[l]}</Text>
        </View>
        <RestorePurchases />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: storePalette.paper },
  scroll: { width: "100%", maxWidth: 630, alignSelf: "center", padding: 16, paddingBottom: 25, gap: 12 },
  filters: { padding: 3, gap: 4, flexDirection: "row", backgroundColor: "#182820", borderRadius: 13, borderWidth: 1, borderColor: storePalette.line },
  filter: { flex: 1, minHeight: 45, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  filterLabel: { color: storePalette.muted, fontSize: 12, fontWeight: "800", textAlign: "center" },
  activeFilter: { backgroundColor: storePalette.brass },
  activeLabel: { color: storePalette.darkInk },
  shelf: { gap: 9 },
  shelfTitle: { color: storePalette.ink, fontFamily: "serif", fontSize: 24, fontWeight: "700", marginTop: 5 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  cell: { width: "48.8%" },
  card: { flex: 1, borderWidth: 1, borderColor: storePalette.line, backgroundColor: storePalette.surface, borderRadius: 16, overflow: "hidden" },
  featured: { backgroundColor: "#304538", borderColor: "#947E55" },
  art: { aspectRatio: 1.52, alignItems: "center", justifyContent: "flex-start", overflow: "hidden" },
  featuredArt: { aspectRatio: 2.18 },
  detailArt: { aspectRatio: 2.2 },
  cover: { width: "100%", height: "100%" },
  cardCopy: { flex: 1, gap: 5, padding: 11 },
  featuredCopy: { paddingHorizontal: 16, paddingVertical: 13 },
  cardName: { color: storePalette.ink, fontSize: 16, fontWeight: "800", lineHeight: 20 },
  cardPitch: { color: storePalette.muted, fontSize: 13, lineHeight: 17 },
  featuredName: { color: "#FFF2E0", fontFamily: "serif", fontSize: 30, lineHeight: 35, fontWeight: "700" },
  featuredPitch: { color: "#F2E3DA", fontSize: 14, lineHeight: 19 },
  cardFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 5, marginTop: "auto", paddingTop: 5 },
  cardAction: { color: storePalette.brass, fontSize: 13, fontWeight: "800" },
  featuredAction: { color: "#F2CE9D" },
  pressed: { opacity: .82 },
  hero: { backgroundColor: "#283D31", borderColor: "#947E55", borderWidth: 1, borderRadius: 17, overflow: "hidden" },
  heroCopy: { gap: 8, padding: 15 },
  offer: { fontSize: 13, fontWeight: "800" },
  heroPitch: { color: "#FFF4E8", fontSize: 20, lineHeight: 27, fontWeight: "700" },
  availability: { alignSelf: "flex-start", color: "#FFF2DA", borderColor: "#DFC7A5", borderWidth: 1, borderRadius: 5, backgroundColor: "#211E20A0",
    paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "700" },
  panel: { gap: 12, padding: 14, borderWidth: 1, borderColor: storePalette.line, backgroundColor: storePalette.surface, borderRadius: 16 },
  section: { color: storePalette.ink, fontWeight: "800", fontSize: 17 },
  body: { color: storePalette.ink, fontSize: 15, lineHeight: 22 },
  hint: { color: storePalette.muted, fontSize: 13 },
  scene: { backgroundColor: "#223B31", borderColor: "#5E7D6A" },
  outcome: { backgroundColor: "#172A22", padding: 10, borderLeftWidth: 3, borderColor: "#B6D6AD", borderRadius: 8 },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: 7 },
  featureText: { flex: 1, color: storePalette.ink, fontSize: 15, lineHeight: 21 },
  tick: { color: storePalette.brass, fontWeight: "800" },
  portrait: { alignItems: "center", borderRadius: 12, overflow: "hidden" },
  previewNote: { color: storePalette.muted, fontSize: 13, lineHeight: 19, padding: 4 },
  primaryButton: { backgroundColor: storePalette.brass },
  primaryLabel: { color: storePalette.darkInk },
  secondaryButton: { backgroundColor: storePalette.raised, borderColor: storePalette.line },
  secondaryLabel: { color: storePalette.ink },
});
