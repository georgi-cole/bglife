import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { getAvatarStage, type AvatarLook } from "../../src/avatar.ts";
import type { GameState } from "../../src/engine.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { rewindLabel } from "../../src/premiumLives.ts";
import { isAwakenedVampire } from "../../src/premiumVampire.ts";
import { premiumOccupation } from "../../src/lifePath.ts";
import { Avatar } from "./Avatar";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { ageLabel, color, lifeName, money, town, translation } from "./ui";
import { darkJournal, journalColor } from "./journalTheme";

const meters = [
  ["health", "Здраве", "Health", "#94D1A8", "#83D9AD"],
  ["looks", "Визия", "Looks", "#EDA7A9", "#F6A8BF"],
  ["joy", "Радост", "Joy", "#EDC175", "#F1C976"],
  ["brains", "Ум", "Brains", "#A9BDDF", "#A8BAEF"],
  ["influence", "Влияние", "Influence", "#C6AEED", "#CBAAFB"],
] as const;

export function JournalProfile({ life, language, look, archived, onAppearance, onRewind, onStore, saving }: {
  life: GameState;
  language: Language;
  look: AvatarLook;
  archived: boolean;
  onAppearance?: () => void;
  onRewind?: () => void;
  onStore?: () => void;
  saving?: boolean;
}) {
  const name = lifeName(life, language);
  const city = town(life.city, language);
  const stage = getAvatarStage(life.age).label[language];
  const { width } = useWindowDimensions();
  const compact = Boolean(onStore && width < (onRewind ? 390 : 345));
  const wallet = <Text style={[styles.wallet, compact && styles.compactWallet]}
    accessibilityLabel={translation(language, "Наличност", "Balance") + " " + money(life.cash, language)}>
    {money(life.cash, language)}
  </Text>;
  const portrait = <View style={[styles.portrait, life.premium?.vip?.frame && styles.vipFrame]}>
    <Avatar look={look} size={darkJournal ? 37 : 48} />
  </View>;
  const night = isAwakenedVampire(life.premium?.vampire);
  const profession = premiumOccupation(life);
  return <View style={[styles.banner, life.premium?.vip?.theme && styles.vipTheme, night && styles.nightBanner]}>
    <View style={styles.bannerInner}>
      <View style={styles.identity}>
        {onAppearance ? <Pressable onPress={onAppearance} accessibilityRole="button"
          accessibilityLabel={translation(language, "Промени външния вид", "Change appearance")}
          testID="open-wardrobe" style={({ pressed }) => [styles.portraitButton, pressed && styles.pressed]}>
          {portrait}
        </Pressable> : portrait}
        <View style={styles.nameplate}>
          <Text testID="current-name" style={styles.name}>{name}</Text>
          <View style={styles.profileLine}>
            <Text testID="current-age" accessibilityLiveRegion="polite" style={styles.profileDetail}>{ageLabel(life.age, language)}</Text>
            <Text style={styles.profileDetail}>· {city}</Text>
          </View>
          {compact && wallet}
          {night && <Text style={styles.nightIdentity}>{translation(language, "Кръволак", "Kravolak")}</Text>}
          {profession && <Text style={styles.profileDetail}>{profession[language]}</Text>}
          {archived && <Text style={styles.profileDetail}>{translation(language, "От албума", "From the album")} · {stage}</Text>}
        </View>
        {!compact && wallet}
        {(onRewind || onStore) && <View style={styles.profileActions}>
          {onRewind && <Pressable testID="rewind-year" accessibilityRole="button" accessibilityLabel={rewindLabel[language]}
            accessibilityState={{ disabled: saving }} disabled={saving} onPress={onRewind}
            style={({ pressed }) => [styles.profileButton, styles.rewind, pressed && styles.pressed, saving && styles.disabled]}>
            <LifeIcon name="rewind" size={21} tint="#BCD0FB" />
          </Pressable>}
          {onStore && <Pressable testID="journal-store" accessibilityRole="button" accessibilityLabel={translation(language, "Магазин", "Store")}
            onPress={onStore} style={({ pressed }) => [styles.profileButton, styles.store, pressed && styles.pressed]}>
            <LifeIcon name="store" size={21} tint="#F3CF92" />
          </Pressable>}
        </View>}
      </View>
      {!darkJournal && <JournalStats stats={life.stats} language={language} />}
    </View>
  </View>;
}

export function JournalStats({ stats, language }: { stats: GameState["stats"]; language: Language }) {
  return <View style={darkJournal ? styles.footerMeters : styles.meters} testID="journal-stats">
    {meters.map(([stat, bg, en, tint, footerTint]) => {
      const label = translation(language, bg, en);
      const value = stats[stat];
      if (darkJournal) return <View key={stat} testID={"journal-stat-" + stat} accessible accessibilityRole="progressbar"
        accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: value }} style={styles.footerMeter}>
        <Text style={styles.footerMeterLabel}>{label}</Text>
        <View style={styles.footerTrack}>
          <View style={[styles.fill, { backgroundColor: footerTint, width: value + "%" }]} />
        </View>
        <Text style={[styles.meterValue, styles.footerMeterValue]}>{value}%</Text>
      </View>;
      return <View key={stat} accessible accessibilityRole="progressbar" accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: value }} style={styles.meter}>
        <Text style={styles.meterText}>{label} <Text style={styles.meterValue}>{value}</Text></Text>
        <View style={styles.track}>
          <View style={[styles.fill, { backgroundColor: tint, width: value + "%" }]} />
        </View>
      </View>;
    })}
  </View>;
}

type DockItem = { label: string; icon: LifeIconName; onPress: () => void; testID?: string; disabled?: boolean; featured?: boolean };

export function JournalDock({ items }: { items: DockItem[] }) {
  return <View style={styles.dockSurface}>
    <View style={styles.dock}>
      {items.map(item => <Pressable key={item.icon} testID={item.testID} accessibilityRole="button"
        accessibilityLabel={item.label} accessibilityState={{ disabled: item.disabled }} onPress={item.onPress} disabled={item.disabled}
        style={({ pressed }) => [styles.dockItem, item.featured && styles.featuredItem, pressed && styles.pressed, item.disabled && styles.disabled]}>
        <View style={item.featured ? styles.playBadge : styles.dockBadge}>
          <LifeIcon name={item.icon} tint={item.featured ? color.deep : journalColor.accent} size={item.featured ? 24 : 21} />
        </View>
        <Text style={[styles.dockLabel, item.featured && styles.featuredLabel]}>{item.label}</Text>
      </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  nightBanner: { backgroundColor: "#372539" },
  nightIdentity: { color: "#F1BDD7", fontSize: 12, fontWeight: "700" },
  banner: { backgroundColor: journalColor.banner, borderBottomWidth: 1, borderColor: darkJournal ? journalColor.rule : "#4D695B" },
  bannerInner: { width: "100%", maxWidth: 580, alignSelf: "center", paddingHorizontal: darkJournal ? 13 : 15,
    paddingVertical: darkJournal ? 4 : 11, gap: 10 },
  vipTheme: { backgroundColor: "#352E49" },
  identity: { flexDirection: "row", alignItems: "center", gap: darkJournal ? 8 : 10 },
  portraitButton: { minWidth: darkJournal ? 44 : 48, minHeight: darkJournal ? 44 : 48, justifyContent: "center" },
  portrait: { borderRadius: 11, overflow: "hidden", backgroundColor: "#29483F" },
  vipFrame: { borderColor: color.gold, borderWidth: 2 },
  nameplate: { flex: 1, gap: 2 },
  name: { color: color.surface, fontSize: darkJournal ? 16 : 18, fontWeight: darkJournal ? "700" : "800", letterSpacing: -0.25 },
  profileLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  profileDetail: { color: darkJournal ? journalColor.muted : "#D7E4D9", fontSize: darkJournal ? 12 : 13, lineHeight: 16 },
  wallet: { color: darkJournal ? journalColor.gain : color.gold, maxWidth: "32%", fontSize: 15, fontWeight: "800",
    textAlign: "right", fontVariant: ["tabular-nums"] },
  compactWallet: { maxWidth: "100%", textAlign: "left", fontSize: 13 },
  profileActions: { flexDirection: "row", gap: 4 },
  profileButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  rewind: { borderColor: "#586986", backgroundColor: "#31394D" },
  store: { borderColor: "#856749", backgroundColor: "#403127" },
  meters: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  footerMeters: { width: "100%", maxWidth: 580, alignSelf: "center", paddingHorizontal: 11, paddingVertical: 8, gap: 2,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: journalColor.rule },
  footerMeter: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 15 },
  footerMeterLabel: { width: "23%", color: "#D9C9BE", fontSize: 12, fontWeight: "700" },
  footerMeterValue: { width: "12%", fontSize: 12, textAlign: "right" },
  footerTrack: { flex: 1, height: 4, backgroundColor: "#3E3237", borderRadius: 4, overflow: "hidden" },
  meter: { flexGrow: 1, flexBasis: "17%", minWidth: 47, gap: 3, flexDirection: "column-reverse" },
  meterText: { color: "#DBE7DF", fontSize: 11, lineHeight: 15 },
  meterValue: { color: color.surface, fontWeight: "800", fontVariant: ["tabular-nums"] },
  track: { height: 4, backgroundColor: "#49675C", borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  dockSurface: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: journalColor.rule, backgroundColor: journalColor.dock },
  dock: { width: "100%", maxWidth: 580, alignSelf: "center", flexDirection: "row", alignItems: "stretch", paddingHorizontal: 4, paddingVertical: 5 },
  dockItem: { flex: 1, minWidth: 48, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 2 },
  dockBadge: { height: 28, alignItems: "center", justifyContent: "center" },
  featuredItem: { flex: 1.15 },
  playBadge: { minWidth: 48, minHeight: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: journalColor.play },
  dockLabel: { textAlign: "center", color: darkJournal ? journalColor.muted : color.green, fontWeight: "700", fontSize: 11, lineHeight: 14 },
  featuredLabel: { fontWeight: "900", color: darkJournal ? journalColor.play : color.deep },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.46 },
});
