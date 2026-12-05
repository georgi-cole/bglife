import { Pressable, StyleSheet, Text, View } from "react-native";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { base, color } from "./ui";

export function LifeMenuRow({ title, detail, icon, onPress, testID }: {
  title: string;
  detail?: string;
  icon: LifeIconName;
  onPress: () => void;
  testID?: string;
}) {
  return <Pressable testID={testID} accessibilityRole="button"
    onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.icon}><LifeIcon name={icon} tint={color.green} /></View>
    <View style={styles.label}>
      <Text style={styles.title}>{title}</Text>
      {detail && <Text style={base.muted}>{detail}</Text>}
    </View>
    <LifeIcon name="chevron" size={16} tint={color.muted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: 62, flexDirection: "row", alignItems: "center", gap: 12, padding: 11,
    backgroundColor: color.surface, borderRadius: 13, borderWidth: 1, borderColor: color.line,
  },
  pressed: { backgroundColor: color.lightGreen },
  icon: { width: 40, height: 40, borderRadius: 10, backgroundColor: color.lightGreen, alignItems: "center", justifyContent: "center" },
  label: { flex: 1, gap: 1 },
  title: { color: color.ink, fontSize: 16, fontWeight: "800" },
});
