import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { avatarPalettes, avatarPartColors, avatarParts, avatarPresets, avatarStages, getAvatarLook,
  type AvatarPart, type AvatarTraits } from "../../src/avatar.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { AppearanceFrame } from "./AppearanceFrame";
import { Avatar } from "./Avatar";
import { base, Button, Chip, color as originalColor, gameColor as color, labels, translation } from "./ui";

const newbornParts = avatarParts.filter(part => part.tier === 0);
const previewAges = avatarStages.filter(stage => stage.id === "baby" || stage.id === "child" || stage.id === "teen" || stage.id === "adult");

export function NewbornAppearance({ name, initial, automatic, vip, language, onApply, onClose }: {
  name: string;
  initial: AvatarTraits;
  automatic: AvatarTraits;
  vip: boolean;
  language: Language;
  onApply: (look: AvatarTraits, custom: boolean) => void;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const [custom, setCustom] = useState(vip);
  const [traits, setTraits] = useState(initial);
  const [part, setPart] = useState<AvatarPart>("hair");
  const [previewAge, setPreviewAge] = useState(0);
  const currentTraits = custom ? traits : automatic;
  const look = useMemo(() => getAvatarLook(currentTraits, previewAge), [currentTraits, previewAge]);
  const newborn = useMemo(() => getAvatarLook(currentTraits, 0), [currentTraits]);
  const palette = avatarPartColors[part];
  const presets = avatarPresets[part].filter(preset => preset.tier <= newborn.stage.tier);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const portraitSize = Math.round(Math.min(150, width * .39, height * .21));

  function changeTraits(patch: Partial<AvatarTraits>) {
    setTraits(previous => ({ ...previous, ...patch }));
  }

  return (
    <Modal visible animationType="none" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={base.page}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[base.heading, styles.title]}>{t("Външен вид", "Appearance")}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
            <Text style={styles.closeLabel}>{labels(language).cancel}</Text>
          </Pressable>
        </View>
        <AppearanceFrame testID="newborn-appearance" preview={
          <View style={styles.preview}>
            <View style={styles.portrait}>
              <Avatar look={look} size={portraitSize} full label={t("Портрет на героя", "Character portrait")} />
            </View>
            <View style={styles.previewCopy}>
              <Text style={styles.stage}>{look.stage.label[language]}</Text>
              <Text style={styles.name}>{name}</Text>
              {previewAge > 0 && <Text style={styles.age}>{t("Преглед на " + previewAge + " г.", "Preview at age " + previewAge)}</Text>}
            </View>
          </View>
        } footer={
          <Button testID="apply-newborn-appearance" label={t("Запази външния вид", "Apply appearance")}
            onPress={() => onApply(traits, custom)} />
        }>
          <View style={styles.agePicker}>
            <Text style={base.muted}>{t("Преглед по възраст", "Preview by age")}</Text>
            <ScrollView horizontal contentContainerStyle={styles.chips}>
              {previewAges.map(stage => <Chip key={stage.id} label={stage.label[language]} selected={stage.previewAge === previewAge}
                testID={"avatar-preview-" + stage.id} onPress={() => setPreviewAge(stage.previewAge)} />)}
            </ScrollView>
          </View>
          {custom ? <>
            <ScrollView horizontal contentContainerStyle={styles.chips}>
              {newbornParts.map(item => <Chip key={item.id} label={item.label[language]} selected={item.id === part}
                testID={"avatar-part-" + item.id} onPress={() => setPart(item.id)} />)}
            </ScrollView>
            {palette && (
              <View style={styles.palette}>
                <Text style={base.section}>{palette.label[language]}</Text>
                <View style={styles.swatches}>
                  {avatarPalettes[palette.key].map(shade => {
                    const chosen = traits[palette.key] === shade.id;
                    return <Pressable key={shade.id} accessibilityRole="radio" accessibilityLabel={shade.label[language]}
                      accessibilityState={{ checked: chosen }} onPress={() => changeTraits({ [palette.key]: shade.id })}
                      style={[styles.swatch, chosen && styles.selected]}>
                      <View style={[styles.swatchPaint, { backgroundColor: shade.color }]} />
                    </Pressable>;
                  })}
                </View>
              </View>
            )}
            {presets.length > 1 && <View style={styles.tiles}>
              {presets.map(preset => {
                const chosen = newborn.traits[part] === preset.id;
                return <Pressable testID={"avatar-" + part + "-" + preset.id} key={preset.id}
                  accessibilityRole="radio" accessibilityLabel={preset.label[language]} accessibilityState={{ checked: chosen }}
                  onPress={() => changeTraits({ [part]: preset.id })}
                  style={({ pressed }) => [styles.tile, chosen && styles.selected, pressed && styles.pressed]}>
                  <View style={styles.tilePortrait}>
                    <Avatar look={getAvatarLook({ ...traits, [part]: preset.id }, 0)} size={76} region={part} />
                  </View>
                  <Text style={styles.tileLabel}>{preset.label[language]}</Text>
                </Pressable>;
              })}
            </View>}
            <Button secondary label={t("Върни автоматичния вид", "Use automatic appearance")} onPress={() => setCustom(false)} />
          </> : (
            <Button secondary testID="vip-preview" label={t("Пробвай VIP визия", "Try VIP appearance options")}
              onPress={() => setCustom(true)} />
          )}
        </AppearanceFrame>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    width: "100%", maxWidth: 560, alignSelf: "center", flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", gap: 8, paddingHorizontal: 16,
  },
  title: { flex: 1 },
  close: { minHeight: 48, minWidth: 48, justifyContent: "center", paddingHorizontal: 8 },
  closeLabel: { color: color.green, fontWeight: "800", fontSize: 15 },
  preview: {
    flexDirection: "row", alignItems: "center", backgroundColor: color.deep,
    borderRadius: 19, padding: 10, gap: 12, overflow: "hidden",
  },
  portrait: { overflow: "hidden", borderRadius: 12, flexShrink: 0 },
  previewCopy: { flex: 1, gap: 3 },
  stage: { color: color.gold, fontSize: 14, fontWeight: "800" },
  name: { color: originalColor.surface, fontSize: 21, fontWeight: "900" },
  age: { color: "#D5E1D9", fontSize: 13, fontWeight: "600" },
  agePicker: { gap: 5 },
  chips: { flexDirection: "row", gap: 6 },
  palette: { gap: 8 },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  swatch: {
    width: 48, height: 48, alignItems: "center", justifyContent: "center", borderWidth: 2,
    borderColor: "transparent", borderRadius: 24,
  },
  swatchPaint: { width: 33, height: 33, borderRadius: 17, borderWidth: 1, borderColor: "#14291D2E" },
  tiles: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", gap: 8 },
  tile: {
    flexGrow: 1, flexBasis: 115, minHeight: 88, justifyContent: "flex-end", alignItems: "center", gap: 5,
    borderRadius: 14, borderColor: color.line, borderWidth: 2, padding: 7, backgroundColor: color.surface,
  },
  tilePortrait: { overflow: "hidden", borderRadius: 8, flexGrow: 1, justifyContent: "center" },
  tileLabel: { color: color.ink, fontSize: 14, fontWeight: "800", textAlign: "center" },
  selected: { borderColor: color.green, backgroundColor: color.lightGreen },
  pressed: { opacity: 0.75 },
});
