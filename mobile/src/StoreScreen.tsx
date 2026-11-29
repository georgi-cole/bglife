import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AvatarTraits } from "../../src/avatar.ts";
import { findStoreProduct, storeCategories, storeCopy, storePortrait, storeProducts, wardrobeStages, type StoreCategory, type StoreProduct } from "../../src/premiumStore.ts";
import { toggleWardrobePiece, wardrobeCollections, wardrobeOpeningLook, wardrobeSlots, type WardrobeSelection, type WardrobeSlot } from "../../src/premiumWardrobe.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { Avatar } from "./Avatar";
import { useGame, type Screens } from "./game";
import { base, Button, Chip, color } from "./ui";

type Pack = Extract<StoreProduct, { category: "packs" }>;
type Collection = Extract<StoreProduct, { category: "wardrobe" }>;

const images: Record<Pack["id"], ImageSourcePropType> = {
  vip: require("../../public/art/home-stara-planina.webp"),
  rentals: require("../../public/art/sofia.webp"),
  creator: require("../../public/art/home-trakiya.webp"),
  vampire: require("../../public/art/tryavna.webp"),
  actor: require("../../public/art/home-pirin.webp"),
  politics: require("../../public/art/home-dunav.webp"),
  writer: require("../../public/art/home-pirin.webp"),
  aesthetics: require("../../public/art/home-trakiya.webp"),
};

function StoreCard({ product, l, onPress, featured }: { product: StoreProduct; l: Language; onPress: () => void; featured?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={product.name[l]} onPress={onPress}
      testID={"store-product-" + product.id} style={({ pressed }) => [styles.card, featured && styles.featured, pressed && styles.pressed]}>
      {featured && product.category === "packs" && <>
        <Image accessible={false} source={images[product.id]} style={styles.cover} resizeMode="cover" />
        <View style={[StyleSheet.absoluteFill, styles.featuredShade]} />
      </>}
      {!featured && <View style={styles.thumb} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {product.category === "packs" ? <Image accessible={false} source={images[product.id]} style={styles.thumbImage} resizeMode="cover" />
          : <Avatar size={91} full label={storeCopy.portrait[l]} look={storePortrait(product.presentation, null, 25, wardrobeOpeningLook[product.presentation])} />}
      </View>}
      <View style={styles.cardCopy}>
        <Text style={[styles.cardName, featured && styles.featuredName]}>{product.name[l]}</Text>
        <Text style={[styles.cardPitch, featured && styles.featuredPitch]}>{product.pitch[l]}</Text>
      </View>
      <Text accessible={false} style={[styles.arrow, featured && styles.featuredArrow, featured && { color: product.accent }]}>›</Text>
    </Pressable>
  );
}

function StoreNotice({ l }: { l: Language }) {
  return <Text style={styles.previewNote}>{storeCopy.previewNote[l]}</Text>;
}

export function StoreScreen({ navigation }: NativeStackScreenProps<Screens, "Store">) {
  const { language: l } = useGame();
  const [category, setCategory] = useState<StoreCategory>("packs");
  const featured = storeProducts.find(product => product.id === "vampire")!;

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]} testID="premium-store">
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={styles.title}>{storeCopy.heading[l]}</Text>
          <Text style={base.muted}>{storeCopy.introduction[l]}</Text>
        </View>
        <View style={styles.filters}>
          {storeCategories.map(tab => <Pressable key={tab.id} accessibilityRole="button" accessibilityState={{ selected: tab.id === category }}
            onPress={() => setCategory(tab.id)} style={[styles.filter, tab.id === category && styles.activeFilter]}>
            <Text style={[styles.filterLabel, tab.id === category && styles.activeLabel]}>{tab.label[l]}</Text>
          </Pressable>)}
        </View>
        {category === "packs" && <StoreCard product={featured} l={l} featured onPress={() => navigation.navigate("StoreProduct", { id: featured.id })} />}
        {storeProducts.filter(item => item.category === category && item.id !== featured.id).map(product =>
          <StoreCard key={product.id} product={product} l={l} onPress={() => navigation.navigate("StoreProduct", { id: product.id })} />)}
        <StoreNotice l={l} />
      </ScrollView>
    </SafeAreaView>
  );
}

function PackScene({ product, l }: { product: Pack; l: Language }) {
  const [choice, setChoice] = useState<0 | 1>();
  return (
    <View style={[styles.panel, styles.scene]}>
      <Text accessibilityRole="header" style={base.section}>{storeCopy.scene[l]}</Text>
      <Text style={base.body}>{product.scene.prompt[l]}</Text>
      {choice === undefined ? product.scene.choices.map(({ label }, index) =>
        <Button key={label.en} label={label[l]} secondary onPress={() => setChoice(index === 0 ? 0 : 1)} />) : <>
        <Text accessibilityLiveRegion="polite" testID="store-scene-outcome" style={[base.body, styles.outcome]}>
          {product.scene.choices[choice].outcome[l]}
        </Text>
        <Button label={storeCopy.tryAgain[l]} secondary onPress={() => setChoice(undefined)} />
      </>}
    </View>
  );
}

function TryOn({ product, l, avatar, age }: { product: Collection; l: Language; avatar: AvatarTraits | null; age: number }) {
  const [previewAge, setPreviewAge] = useState(age >= 13 ? age : 25);
  const [slot, setSlot] = useState<WardrobeSlot>("hair");
  const [look, setLook] = useState<WardrobeSelection>(wardrobeOpeningLook[product.presentation]);
  const portrait = storePortrait(product.presentation, avatar, previewAge, look);

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={base.section}>{storeCopy.tryOn[l]}</Text>
      <View style={[styles.portrait, { backgroundColor: product.accent }]}>
        <Avatar look={portrait} size={192} label={storeCopy.portrait[l]} full />
      </View>
      <Text style={base.muted}>{storeCopy.age[l]}</Text>
      <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={storeCopy.age[l]}>
        {wardrobeStages.map(stage => <Chip key={stage.id} testID={"wardrobe-age-" + stage.id}
          label={stage.id === "elder" ? (l === "bg" ? "Възрастен" : "Elder") : stage.label[l]}
          selected={portrait.stage.id === stage.id} onPress={() => setPreviewAge(stage.previewAge)} />)}
      </View>
      <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={l === "bg" ? "Елементи" : "Pieces"}>
        {(Object.keys(wardrobeSlots) as WardrobeSlot[]).map(key => <Chip key={key} label={wardrobeSlots[key][l]}
          selected={key === slot} onPress={() => setSlot(key)} />)}
      </View>
      <View style={base.row}>
        {wardrobeCollections[product.presentation].filter(piece => piece.slot === slot).map(piece =>
          <Chip key={piece.id} label={piece.name[l]} selected={look[piece.slot] === piece.id}
            onPress={() => setLook(current => toggleWardrobePiece(current, piece))} />)}
      </View>
      <Button label={storeCopy.resetLook[l]} secondary onPress={() => setLook({})} />
    </View>
  );
}

export function StoreProductScreen({ route, navigation }: NativeStackScreenProps<Screens, "StoreProduct">) {
  const { language: l, session, premiumOwned } = useGame();
  const product = findStoreProduct(route.params.id);
  if (!product) return null;

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]} testID="store-product-details">
      <ScrollView key={product.id} contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          {product.category === "packs" && <Image accessible={false} source={images[product.id]} style={styles.cover} resizeMode="cover" />}
          <View style={[StyleSheet.absoluteFill, styles.featuredShade]} />
          <Text style={[styles.offer, { color: product.accent }]}>{storeCopy.oneTime[l]}</Text>
          <Text style={styles.heroPitch}>{product.pitch[l]}</Text>
          {premiumOwned.includes(product.id)
            ? <Button label={l === "bg" ? "Отвори в играта" : "Open in game"} onPress={() => navigation.replace("Premium", { id: product.id })} />
            : <Text style={styles.availability}>{storeCopy.comingSoon[l]}</Text>}
        </View>
        {product.category === "packs" ? <PackScene product={product} l={l} />
          : <TryOn product={product} l={l} avatar={session.life.avatar} age={session.life.age} />}
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={base.section}>{storeCopy.included[l]}</Text>
          {product.features.map(feature => <View key={feature.en} style={styles.feature}>
            <Text accessible={false} style={styles.tick}>✓</Text><Text style={styles.featureText}>{feature[l]}</Text>
          </View>)}
          <Text accessibilityRole="header" style={base.section}>{storeCopy.entry[l]}</Text>
          <Text style={base.body}>{product.entrance[l]}</Text>
        </View>
        <StoreNotice l={l} />
      </ScrollView>
    </SafeAreaView>
  );
}

const paper = "#F6F0E5";
const surface = "#FFFAF1";
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  scroll: { width: "100%", maxWidth: 630, alignSelf: "center", padding: 16, paddingBottom: 25, gap: 12 },
  intro: { gap: 6, marginBottom: 4, marginTop: 3 },
  title: { color: color.ink, fontFamily: "serif", fontSize: 33, fontWeight: "700", letterSpacing: -1.2 },
  filters: { padding: 3, gap: 4, flexDirection: "row", backgroundColor: "#EAE3D5", borderRadius: 13 },
  filter: { flex: 1, minHeight: 45, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  filterLabel: { color: color.muted, fontWeight: "800", textAlign: "center" },
  activeFilter: { backgroundColor: "#1F493D" },
  activeLabel: { color: "#FFF8E6" },
  card: { flexDirection: "row", minHeight: 103, borderWidth: 1, borderColor: color.line, backgroundColor: surface, borderRadius: 16, overflow: "hidden" },
  featured: { minHeight: 184, alignItems: "flex-end", backgroundColor: "#242331", borderColor: "#61424B" },
  cover: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  featuredShade: { backgroundColor: "#181F29B5" },
  thumb: { minHeight: 103, width: "25%", minWidth: 74, alignItems: "center", overflow: "hidden", backgroundColor: "#2C4240" },
  thumbImage: { width: "100%", height: "100%", opacity: .82 },
  cardCopy: { flex: 1, gap: 4, paddingHorizontal: 12, paddingVertical: 12, justifyContent: "center" },
  cardName: { color: color.ink, fontSize: 16, fontWeight: "800" },
  cardPitch: { color: color.muted, fontSize: 13, lineHeight: 18 },
  featuredName: { color: "#FFF2E0", fontFamily: "serif", fontSize: 29, fontWeight: "700" },
  featuredPitch: { color: "#F2E3DA", fontSize: 14, lineHeight: 20 },
  arrow: { alignSelf: "center", color: color.green, paddingRight: 11, fontSize: 26, lineHeight: 29 },
  featuredArrow: { alignSelf: "flex-end", paddingRight: 16, paddingBottom: 13, fontSize: 34 },
  pressed: { opacity: .82 },
  hero: { minHeight: 141, gap: 8, justifyContent: "flex-end", backgroundColor: "#38313D", borderRadius: 17, padding: 15, overflow: "hidden" },
  offer: { fontSize: 13, fontWeight: "800" },
  heroPitch: { color: "#FFF4E8", fontSize: 20, lineHeight: 27, fontWeight: "700" },
  availability: { alignSelf: "flex-start", color: "#FFF2DA", borderColor: "#DFC7A5", borderWidth: 1, borderRadius: 5, backgroundColor: "#211E20A0",
    paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "700" },
  panel: { gap: 12, padding: 14, borderWidth: 1, borderColor: color.line, backgroundColor: surface, borderRadius: 16 },
  scene: { backgroundColor: "#E9EEE4", borderColor: "#D4DECF" },
  outcome: { backgroundColor: "#FFFCF3", padding: 10, borderLeftWidth: 3, borderColor: "#477A60", borderRadius: 8 },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: 7 },
  featureText: { flex: 1, color: color.ink, fontSize: 15, lineHeight: 21 },
  tick: { color: color.green, fontWeight: "800" },
  portrait: { alignItems: "center", borderRadius: 12, overflow: "hidden" },
  previewNote: { color: color.muted, fontSize: 13, lineHeight: 19, padding: 4 },
});
