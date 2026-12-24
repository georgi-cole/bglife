import type { ReactNode } from "react";
import { ImageBackground, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Canvas, Fill, LinearGradient, vec } from "@shopify/react-native-skia";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { editorialSerif } from "./ui";

const art = {
  classroom: require("../../public/art/school-classroom.webp"),
  city: require("../../public/art/sofia.webp"),
  town: require("../../public/art/tryavna.webp"),
  valley: require("../../public/art/home-trakiya.webp"),
};

export const sheetTones = {
  jade: { paper: "#182B29", surface: "#233936", edge: "#405D55", accent: "#ABD9BF" },
  gold: { paper: "#30271F", surface: "#41352A", edge: "#6E5540", accent: "#F4CE93" },
  plum: { paper: "#2B212C", surface: "#3A2C3B", edge: "#624664", accent: "#E8BDEB" },
  blue: { paper: "#232A3A", surface: "#2D384B", edge: "#475872", accent: "#C1D2F5" },
  coral: { paper: "#322426", surface: "#443134", edge: "#734F51", accent: "#FFC0A5" },
} as const;

export type SheetTone = keyof typeof sheetTones;
type Scene = keyof typeof art;
const ink = "#FBF2E6";
const muted = "#DECCC1";

export function SceneArt({ scene, backdrop }: { scene: Scene; backdrop: string }) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <ImageBackground style={StyleSheet.absoluteFill} source={art[scene]} resizeMode="cover" />
    <Canvas style={StyleSheet.absoluteFill}>
      <Fill>
        <LinearGradient start={vec(285, -60)} end={vec(95, 190)}
          colors={[backdrop + "25", backdrop + "A5", backdrop]} positions={[0, .48, 1]} />
      </Fill>
    </Canvas>
  </View>;
}

export function GameSheet({ title, meta, icon, tone, scene, children, onClose, closeLabel, closeID, saving, testID }: {
  title: string;
  meta?: string;
  icon: LifeIconName;
  tone: SheetTone;
  scene?: Scene;
  children: ReactNode;
  onClose?: () => void;
  closeLabel: string;
  closeID?: string;
  saving?: boolean;
  testID?: string;
}) {
  const paint = sheetTones[tone];
  return <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={() => {
    if (!saving) onClose?.();
  }}>
    <SafeAreaView style={styles.overlay}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboard}>
        <View style={[styles.sheet, { backgroundColor: paint.paper, borderColor: paint.edge }]}
          accessibilityViewIsModal testID={testID}>
          <ScrollView style={styles.scroll} bounces={false} keyboardShouldPersistTaps="handled">
            <View style={[styles.hero, { backgroundColor: paint.surface, borderBottomColor: paint.edge }]}>
              {scene && <SceneArt scene={scene} backdrop={paint.paper} />}
              <View style={styles.heroRow}>
                <View style={[styles.seal, { borderColor: paint.accent + "75", backgroundColor: paint.paper + "C0" }]}>
                  <LifeIcon name={icon} tint={paint.accent} size={22} />
                </View>
                {meta && <Text style={[styles.meta, { color: paint.accent }]}>{meta}</Text>}
              </View>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            </View>
            <View style={styles.body}>{children}</View>
          </ScrollView>
          {onClose && <Pressable onPress={onClose} disabled={saving} testID={closeID}
            accessibilityLabel={closeLabel} accessibilityRole="button" accessibilityState={{ disabled: saving }}
            style={({ pressed }) => [styles.close, { backgroundColor: paint.paper, borderColor: paint.edge }, pressed && styles.pressed]}>
            <LifeIcon name="close" tint={ink} size={19} />
          </Pressable>}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

export function SheetText({ children }: { children: ReactNode }) {
  return <Text style={styles.copy}>{children}</Text>;
}

export function SheetOption({ label, detail, note, amount, icon, tone, onPress, disabled, primary, testID }: {
  label: string;
  detail?: string;
  note?: string;
  amount?: { label: string; positive: boolean };
  icon?: LifeIconName;
  tone: SheetTone;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  testID?: string;
}) {
  const paint = sheetTones[tone];
  const bright = primary && !disabled;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled }}
    onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.option, { backgroundColor: bright ? paint.accent : paint.surface,
      borderColor: bright ? paint.accent : paint.edge }, pressed && styles.pressed]}>
    {icon && <View style={[styles.optionIcon, { backgroundColor: bright ? paint.paper + "12" : paint.paper }]}>
      <LifeIcon name={icon} size={17} tint={bright ? paint.paper : paint.accent} />
    </View>}
    <View style={styles.optionCopy}>
      <Text style={[styles.optionLabel, bright && { color: paint.paper }, disabled && { color: muted }]}>{label}</Text>
      {detail && <Text style={[styles.optionDetail, bright && { color: paint.paper }]}>{detail}</Text>}
      {note && <Text style={styles.optionNote}>{note}</Text>}
      {amount && <Text style={[styles.amount, { color: bright ? paint.paper : amount.positive ? "#B7E2C2" : "#FFC1AB" }]}>
        {amount.label}
      </Text>}
    </View>
    {!disabled && <LifeIcon name="chevron" size={17} tint={bright ? paint.paper : paint.accent} />}
  </Pressable>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#100B13BD", paddingHorizontal: 10, paddingVertical: 8 },
  keyboard: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 520, maxHeight: "95%", borderWidth: 1, borderRadius: 24, overflow: "hidden", elevation: 16 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  hero: { paddingHorizontal: 19, paddingTop: 16, paddingBottom: 15, borderBottomWidth: StyleSheet.hairlineWidth, gap: 7 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingRight: 47 },
  seal: { alignItems: "center", justifyContent: "center", width: 39, height: 39, borderRadius: 13, borderWidth: 1 },
  meta: { flex: 1, fontSize: 12, fontWeight: "700", lineHeight: 16 },
  title: { color: ink, fontFamily: editorialSerif, fontSize: 26, lineHeight: 31, fontWeight: "700" },
  body: { padding: 17, paddingTop: 14, gap: 9 },
  copy: { color: ink, fontSize: 15, lineHeight: 23, marginBottom: 4 },
  close: { position: "absolute", right: 12, top: 12, width: 44, height: 44, borderRadius: 15,
    alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  option: { minHeight: 50, flexDirection: "row", gap: 9, alignItems: "center", paddingVertical: 10, paddingHorizontal: 12,
    borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  optionIcon: { width: 31, height: 31, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  optionCopy: { flex: 1, gap: 3 },
  optionLabel: { color: ink, fontSize: 15, lineHeight: 20, fontWeight: "700" },
  optionDetail: { color: muted, fontSize: 13, lineHeight: 18 },
  optionNote: { color: "#FFC1AB", fontSize: 12, lineHeight: 16 },
  amount: { fontSize: 13, lineHeight: 17, fontWeight: "700" },
  pressed: { opacity: .73 },
});
