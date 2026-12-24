import { ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { editorialSerif, base, darkGame, gameColor as color } from "./ui";

const tones = {
  gold: { ink: "#F4CE93", icon: "#4A3828", surface: "#392D25", line: "#644C37" },
  jade: { ink: "#ABDBC1", icon: "#304B42", surface: "#273A34", line: "#3E6255" },
  blue: { ink: "#BCD0FB", icon: "#384661", surface: "#2B3547", line: "#445575" },
  plum: { ink: "#E8BDEB", icon: "#503851", surface: "#3B2A3F", line: "#634466" },
  coral: { ink: "#FFB9AD", icon: "#573A3C", surface: "#402D32", line: "#6C494B" },
} as const;
export type LifeTone = keyof typeof tones;

const scenery = {
  hills: require("../../public/art/home-stara-planina.webp"),
  city: require("../../public/art/sofia.webp"),
};

export function LifeBanner({ title, detail, icon, tone, scene }: {
  title: string; detail?: string; icon: LifeIconName; tone: LifeTone; scene?: keyof typeof scenery;
}) {
  if (!darkGame) return null;
  const paint = tones[tone];
  return <View style={[styles.banner, { backgroundColor: paint.surface, borderColor: paint.line }]}>
    {scene && <ImageBackground accessible={false} source={scenery[scene]} resizeMode="cover"
      style={StyleSheet.absoluteFill} imageStyle={styles.scene}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: paint.surface + "BA" }]} />
    </ImageBackground>}
    <View style={[styles.icon, { backgroundColor: paint.icon }]}>
      <LifeIcon name={icon} tint={paint.ink} size={21} />
    </View>
    <View style={styles.label}>
      <Text style={styles.bannerTitle} accessibilityRole="header">{title}</Text>
      {detail && <Text style={styles.bannerDetail}>{detail}</Text>}
    </View>
  </View>;
}

export function LifeMenuRow({ title, detail, icon, onPress, testID, tone = "jade", disabled, expanded, flat }: {
  title: string;
  detail?: string;
  icon: LifeIconName;
  onPress: () => void;
  testID?: string;
  tone?: LifeTone;
  disabled?: boolean;
  expanded?: boolean;
  flat?: boolean;
}) {
  const paint = tones[tone];
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled, expanded }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [
      styles.row, darkGame && { backgroundColor: paint.surface, borderColor: paint.line }, flat && styles.flatRow,
      pressed && styles.pressed, disabled && styles.disabled,
    ]}>
    <View style={[styles.icon, darkGame && { backgroundColor: paint.icon }]}><LifeIcon name={icon} tint={darkGame ? paint.ink : color.green} /></View>
    <View style={styles.label}>
      <Text style={styles.title}>{title}</Text>
      {detail && <Text style={base.muted}>{detail}</Text>}
    </View>
    <View style={expanded !== undefined && { transform: [{rotate: expanded ? "-90deg" : "90deg"}] }}>
      <LifeIcon name="chevron" size={16} tint={darkGame ? paint.ink : color.muted} />
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: 62, flexDirection: "row", alignItems: "center", gap: 12, padding: 11,
    backgroundColor: color.surface, borderRadius: 13, borderWidth: 1, borderColor: color.line,
  },
  flatRow: { minHeight: 52, borderRadius: 0, borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.line, backgroundColor: "transparent" },
  pressed: darkGame ? { opacity: 0.75 } : { backgroundColor: color.lightGreen },
  disabled: { opacity: 0.55 },
  banner: { flexDirection: "row", alignItems: "center", gap: 11, minHeight: 83, padding: 14, borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  bannerTitle: { color: color.ink, fontFamily: editorialSerif, fontSize: 22, fontWeight: "700" },
  bannerDetail: { color: color.muted, fontSize: 13, lineHeight: 18 },
  scene: { opacity: .8 },
  icon: { width: 40, height: 40, borderRadius: 10, backgroundColor: color.lightGreen, alignItems: "center", justifyContent: "center" },
  label: { flex: 1, gap: 1 },
  title: { color: color.ink, fontSize: 16, fontWeight: "800" },
});
