import { useEffect, useMemo, useState } from "react";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getAvatarLook, type AvatarPresentation, type AvatarTraits } from "../../src/avatar.ts";
import { cities, cityIds, type City } from "../../src/cities.ts";
import { doPremiumAction } from "../../src/engine.ts";
import { automaticAppearance, bilingualName, generatedName, randomBirthplaceLabel, talents, validName, type Talent } from "../../src/lifeProfile.ts";
import { lifeDraw } from "../../src/mortality.ts";
import { createLifeInSlot, type VipSlot } from "../../src/premiumLives.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { Avatar } from "./Avatar";
import { type Screens, useGame } from "./game";
import { NewbornAppearance } from "./NewbornAppearance";
import { base, Button, Chip, color as originalColor, gameColor as color, labels, town, translation } from "./ui";

const presentations = ["female", "male"] as const;
const talentIds = Object.keys(talents) as Talent[];
const talentIcons: Record<Talent, string> = {
  none: "○", music: "♪", sport: "◉", craft: "✦", technology: "⌘", languages: "Aa",
};

type Draft = {
  seed: number;
  city: City | null;
  name: string;
  presentation: AvatarPresentation;
  talent: Talent;
  vip: boolean;
  nightInheritance: boolean;
  edited: Partial<Record<AvatarPresentation, AvatarTraits>>;
};

const pausedDrafts = new Map<VipSlot | "active", Draft>();

function newDraft(random = false): Draft {
  const seed = Math.floor(Math.random() * 2 ** 32);
  return {
    seed, name: "", vip: false, nightInheritance: false, edited: {},
    presentation: random && lifeDraw(seed, 0, 0x531ba287) >= .5 ? "male" : "female",
    city: null,
    talent: random ? talentIds[Math.floor(lifeDraw(seed, 0, 0x641e8d01) * talentIds.length)] : "none",
  };
}

export function CityPicker({ language, selected, title, onSelect, onRandom, onClose }: {
  language: Language;
  selected: City | null;
  title?: string;
  onSelect: (city: City) => void;
  onRandom?: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const items = cityIds.filter(id => cities[id].name.bg.toLowerCase().includes(search) || cities[id].name.en.toLowerCase().includes(search));
  return (
    <Modal visible animationType="none" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={base.page}>
        <View style={[styles.sheet, styles.cityPickerHeader]}>
          <Text accessibilityRole="header" style={base.heading}>{title ?? translation(language, "Роден град", "Birth city")}</Text>
          <TextInput value={query} onChangeText={setQuery} style={base.input} testID="city-search"
            placeholder={translation(language, "Потърси град", "Search cities")}
            accessibilityLabel={translation(language, "Потърси град", "Search cities")} placeholderTextColor={color.muted} />
        </View>
        <FlatList data={items} keyExtractor={id => id} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.sheet, styles.cityList]}
          ListHeaderComponent={onRandom ? <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected === null }}
            onPress={onRandom} style={[styles.cityItem, selected === null && styles.currentCity]}>
            <Text style={styles.choiceValue}>{randomBirthplaceLabel[language]}</Text>
            {selected === null && <Text accessible={false} style={styles.cityArrow}>✓</Text>}
          </Pressable> : undefined}
          ListEmptyComponent={<Text style={base.muted}>{translation(language, "Няма намерени градове.", "No cities found.")}</Text>}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected === item }} testID={"city-" + item}
              onPress={() => onSelect(item)} style={[styles.cityItem, selected === item && styles.currentCity]}>
              <View style={styles.choiceCopy}>
                <Text style={styles.choiceValue}>{town(item, language)}</Text>
                <Text style={base.muted}>{cities[item].landmark[language]}</Text>
              </View>
              {selected === item && <Text accessible={false} style={styles.cityArrow}>✓</Text>}
            </Pressable>
          )} />
        <View style={styles.footer}>
          <Button label={labels(language).cancel} onPress={onClose} secondary />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function TalentPicker({ language, selected, onSelect, onClose }: {
  language: Language;
  selected: Talent;
  onSelect: (value: Talent) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible animationType="none" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={base.page}>
        <ScrollView contentContainerStyle={base.scroll}>
          <Text accessibilityRole="header" style={base.heading}>{translation(language, "Талант", "Talent")}</Text>
          <View style={styles.tileRow}>
            {talentIds.map(value => (
              <Pressable key={value} testID={"talent-" + value} accessibilityRole="radio"
                accessibilityState={{ checked: selected === value }} onPress={() => onSelect(value)}
                style={({ pressed }) => [styles.talentTile, selected === value && styles.currentCity, pressed && styles.pressed]}>
                <Text accessible={false} style={styles.talentIcon}>{talentIcons[value]}</Text>
                <Text style={styles.choiceValue}>{talents[value][language]}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Button label={labels(language).cancel} onPress={onClose} secondary />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function SetupTile({ label, value, testID, icon, full, onPress }: {
  label: string;
  value: string;
  testID: string;
  icon: string;
  full?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.setupTile, full && styles.fullTile, pressed && styles.pressed]}>
      <View style={styles.tileIcon}><Text accessible={false} style={styles.iconText}>{icon}</Text></View>
      <View style={styles.choiceCopy}>
        <Text style={styles.choiceLabel}>{label}</Text>
        <Text style={styles.choiceValue}>{value}</Text>
      </View>
      <Text accessible={false} style={styles.cityArrow}>›</Text>
    </Pressable>
  );
}

export function NewLifeScreen({ navigation, route }: NativeStackScreenProps<Screens, "NewLife">) {
  const { language, saving, updateSession, premiumOwned } = useGame();
  const slot = route.params?.vipSlot;
  const draftKey = slot ?? "active";
  const [draft, setDraft] = useState(() => pausedDrafts.get(draftKey) ?? newDraft());
  const [picker, setPicker] = useState<"city" | "talent" | "appearance" | null>(null);
  const { width } = useWindowDimensions();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const defaultName = generatedName(draft.seed, draft.presentation);
  const displayName = bilingualName(draft.name.trim() || defaultName)[language];
  const birthCityLabel = draft.city ? town(draft.city, language) : randomBirthplaceLabel[language];
  const normalizedName = validName(draft.name.trim() || defaultName);
  const automatic = useMemo(() => automaticAppearance(draft.presentation, draft.seed), [draft.presentation, draft.seed]);
  const edited = draft.edited[draft.presentation] ?? automatic;
  const look = useMemo(() => getAvatarLook(draft.vip ? edited : automatic, 0), [draft.vip, edited, automatic]);

  useEffect(() => { pausedDrafts.set(draftKey, draft); }, [draftKey, draft]);

  function changeDraft(patch: Partial<Draft>) {
    setDraft(current => ({ ...current, ...patch }));
  }

  function showPicker(next: typeof picker) {
    Keyboard.dismiss();
    setPicker(next);
  }

  async function startLife(candidate: Draft) {
    if (saving || (slot !== undefined && !premiumOwned.includes("vip"))) return;
    const name = validName(candidate.name.trim() || generatedName(candidate.seed, candidate.presentation));
    if (!name) return;
    Keyboard.dismiss();
    let created = false;
    const saved = await updateSession(current => {
      const next = createLifeInSlot(current, {
        seed: candidate.seed, presentation: candidate.presentation, city: candidate.city,
        avatar: candidate.edited[candidate.presentation] ?? automaticAppearance(candidate.presentation, candidate.seed),
        profile: { name, talent: candidate.talent, vip: candidate.vip, wealthy: false, disposition: null },
      }, slot);
      if (next === current) return current;
      created = true;
      if (!candidate.nightInheritance) return next;
      return { ...next, life: doPremiumAction(next.life, "vampire", "vampire.origin.legacy", premiumOwned) };
    }, "birth");
    if (saved && created) {
      pausedDrafts.delete(draftKey);
      navigation.replace("Journal");
    }
  }

  return (
    <SafeAreaView style={base.page} edges={["bottom"]} testID="new-life-screen">
      <KeyboardAvoidingView style={base.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[base.scroll, styles.setup]} keyboardShouldPersistTaps="handled">
          <View style={styles.portrait}>
            <View style={styles.portraitImage}>
              <Avatar look={look} size={Math.round(Math.min(132, width * .37))} label={t("Портрет на новороденото", "Newborn portrait")} full />
            </View>
            <View style={styles.portraitTitle}>
              <Text style={styles.birthLabel}>{t("Новородено", "Newborn")}</Text>
              <Text accessibilityRole="header" style={styles.name}>{displayName}</Text>
              <Text style={styles.location}>{birthCityLabel}</Text>
            </View>
          </View>
          <Button label={t("Започни случаен живот", "Start a random life")} secondary testID="random-life"
            onPress={() => { void startLife({ ...newDraft(true), city: draft.city }); }} disabled={saving} />
          <View style={styles.identity}>
            <View style={styles.field}>
              <Text style={styles.choiceLabel}>{t("Име", "Name")}</Text>
              <TextInput value={draft.name} onChangeText={name => changeDraft({ name })}
                autoCapitalize="words" autoComplete="off" maxLength={48}
                style={base.input} placeholder={bilingualName(defaultName)[language]} placeholderTextColor={color.muted}
                testID="player-name" accessibilityLabel={t("Име на героя", "Character name")} />
              {!normalizedName && <Text accessibilityLiveRegion="polite" style={styles.error}>
                {t("Използвай букви, интервали или тире.", "Use letters, spaces, or a hyphen.")}
              </Text>}
            </View>
            <View style={styles.field}>
              <Text style={styles.choiceLabel}>{t("Пол", "Sex")}</Text>
              <View style={base.row}>
                {presentations.map(value => (
                  <Chip key={value} label={value === "female" ? t("Момиче", "Girl") : t("Момче", "Boy")}
                    selected={draft.presentation === value} onPress={() => changeDraft({ presentation: value })} />
                ))}
              </View>
            </View>
          </View>
          <View style={styles.tileRow}>
            <SetupTile testID="choose-city" label={t("Роден град", "Birth city")} value={birthCityLabel}
              icon="⌖" onPress={() => showPicker("city")} />
            <SetupTile testID="choose-talent" label={t("Талант", "Talent")} value={talents[draft.talent][language]}
              icon={talentIcons[draft.talent]} onPress={() => showPicker("talent")} />
            <SetupTile testID="choose-appearance" label={t("Външен вид", "Appearance")} full icon="◇"
              value={draft.vip ? t("По твой избор", "Custom") : t("Автоматичен", "Automatic")}
              onPress={() => showPicker("appearance")} />
          </View>
          {premiumOwned.includes("vampire") && <Chip label={t("Нощно наследство", "Night inheritance")}
            selected={draft.nightInheritance} onPress={() => changeDraft({ nightInheritance: !draft.nightInheritance })} />}
        </ScrollView>
        <View style={styles.footer}>
          <Button label={t("Започни живота", "Start life")} onPress={() => { void startLife(draft); }}
            disabled={!normalizedName || saving} testID="start-life" />
        </View>
      </KeyboardAvoidingView>
      {picker === "city" && <CityPicker language={language} selected={draft.city}
        onSelect={city => { changeDraft({ city }); setPicker(null); }}
        onRandom={() => { changeDraft({ city: null }); setPicker(null); }} onClose={() => setPicker(null)} />}
      {picker === "talent" && <TalentPicker language={language} selected={draft.talent}
        onSelect={talent => { changeDraft({ talent }); setPicker(null); }} onClose={() => setPicker(null)} />}
      {picker === "appearance" && <NewbornAppearance language={language} initial={edited} automatic={automatic}
        name={displayName} vip={draft.vip} onClose={() => setPicker(null)}
        onApply={(avatar, vip) => {
          changeDraft({ vip, edited: { ...draft.edited, [draft.presentation]: avatar } });
          setPicker(null);
        }} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  setup: { gap: 12, paddingHorizontal: 16 },
  portrait: {
    flexDirection: "row", alignItems: "center", gap: 14, padding: 10,
    backgroundColor: color.deep, borderRadius: 20, overflow: "hidden",
  },
  portraitImage: { overflow: "hidden", borderRadius: 13 },
  portraitTitle: { flex: 1, gap: 3 },
  birthLabel: { fontSize: 14, fontWeight: "800", color: color.gold },
  name: { fontSize: 24, fontWeight: "900", lineHeight: 28, color: originalColor.surface },
  location: { fontSize: 14, fontWeight: "600", color: "#D4E1D8" },
  identity: { flexDirection: "row", alignItems: "flex-start", flexWrap: "wrap", gap: 12 },
  field: { flexGrow: 1, flexBasis: 135, gap: 5 },
  tileRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  setupTile: {
    ...base.card, flexDirection: "row", alignItems: "center", minHeight: 68, flexGrow: 1, flexBasis: 160,
    gap: 7, padding: 8,
  },
  fullTile: { flexBasis: "100%" },
  tileIcon: {
    width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: color.lightGreen,
  },
  iconText: { color: color.green, fontWeight: "800", fontSize: 16 },
  choiceCopy: { flex: 1, minWidth: 0, gap: 2 },
  choiceLabel: { color: color.muted, fontSize: 13, fontWeight: "700" },
  choiceValue: { color: color.ink, fontSize: 16, fontWeight: "800" },
  talentTile: { ...base.card, flexGrow: 1, flexBasis: 127, gap: 4, minHeight: 85 },
  talentIcon: { color: color.green, fontSize: 23, fontWeight: "800" },
  cityArrow: { color: color.green, fontSize: 23, fontWeight: "700" },
  error: { color: color.red },
  pressed: { opacity: 0.75 },
  sheet: { width: "100%", maxWidth: 580, alignSelf: "center" },
  cityPickerHeader: { padding: 16, gap: 9 },
  cityList: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  cityItem: { ...base.card, paddingVertical: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  currentCity: { backgroundColor: color.lightGreen, borderColor: color.green },
  footer: {
    width: "100%", maxWidth: 580, alignSelf: "center", backgroundColor: color.paper,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.line, paddingHorizontal: 16, paddingVertical: 10,
  },
});
