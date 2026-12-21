import { StyleSheet, Text, View } from "react-native";
import { getEstate, lifeHeirLabel, type GameState } from "../../src/engine.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { base, darkGame, gameColor as color, money, translation } from "./ui";

export function EstateSummary({ life, language }: { life: GameState; language: Language }) {
  const estate = getEstate(life);
  const legacy = life.lifeSystems.legacy;
  const t = (bg: string, en: string) => translation(language, bg, en);
  return <View style={[base.card, styles.estate]} testID="estate-summary">
    <Text style={base.section} accessibilityRole="header">{t("Наследство", "Estate")}</Text>
    <View style={styles.amountRow}>
      <Text style={base.muted}>{t("Нетно наследство", "Net estate")}</Text>
      <Text style={styles.amount}>{money(estate.net, language)}</Text>
    </View>
    {estate.shares.length > 0 ? estate.shares.map(({ heir, amount }) => <View key={heir} style={styles.amountRow}>
      <Text style={[base.body, styles.name]}>{lifeHeirLabel(life, heir)[language]}</Text>
      <Text style={styles.amount}>{money(amount, language)}</Text>
    </View>) : <Text style={base.muted}>
      {legacy.heirs.length && !life.finished
        ? t("Избрани наследници", "Selected heirs") + " · " + legacy.heirs.map(heir => lifeHeirLabel(life, heir)[language]).join(", ")
        : t("Няма разпределени дялове.", "No shares were assigned.")}
    </Text>}
    {estate.literaryRights && <>
      <Text style={base.section} accessibilityRole="header">{t("Наследени авторски права", "Inherited literary rights")}</Text>
      {estate.literaryRights.map(work => <View key={work.workId} style={styles.work}>
        <Text style={base.body}>{work.title}</Text>
        <Text style={base.muted}>{work.shares.map(({ heir, fraction }) => (
          heir === "estate" ? t("Наследство", "Estate") : lifeHeirLabel(life, heir)[language]) + " " + Math.round(fraction * 100) + "%").join(" · ")}</Text>
      </View>)}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  estate: { borderColor: darkGame ? "#70593C" : "#BA9F76", backgroundColor: darkGame ? "#342C25" : color.surface },
  amountRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  name: { flexShrink: 1 },
  amount: { color: darkGame ? color.gold : color.green, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] },
  work: { gap: 3 },
});
