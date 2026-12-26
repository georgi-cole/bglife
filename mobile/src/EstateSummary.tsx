import { StyleSheet, Text, View } from "react-native";
import { getEstate, lifeHeirLabel, type GameState } from "../../src/engine.ts";
import type { EstateHeir } from "../../src/lifeActivities.ts";
import { personName, type PeopleId } from "../../src/peopleIdentity.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { heirsForSuccession } from "../../src/succession.ts";
import { memorialColor } from "./DeathMemorial";
import { base, darkGame, gameColor as color, money, translation } from "./ui";

export function EstateSummary({ life, language }: { life: GameState; language: Language }) {
  const estate = getEstate(life);
  const legacy = life.lifeSystems.legacy;
  const portfolio = life.premium?.rentals?.inherited;
  const family = life.lifeSystems.family;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const livingChildren = family.childProfiles.map((_, index) => `child-${index}` as const).filter(id => !life.deceased[id]);
  function people(heir: EstateHeir): PeopleId[] {
    if (heir === "children") return livingChildren;
    const id = heir === "partner" ? family.partner : heir;
    return id && !life.deceased[id] ? [id] : [];
  }
  const names = (heir: EstateHeir) => people(heir).map(id => personName(life, id)[language]);
  const pending = [...new Set(legacy.heirs.flatMap(people))];
  const closeFamily = [...people("partner"), ...livingChildren];
  const amounts = estate.shares.length > 0;
  const automatic = amounts ? [] : heirsForSuccession(life);
  return <View style={[base.card, styles.estate, life.death && styles.memorial]} testID="estate-summary">
    <Text style={base.section} accessibilityRole="header">{t("Наследство", "Estate")}</Text>
    <View style={styles.amountRow}>
      <Text style={base.muted}>{t("Нетно наследство", "Net estate")}</Text>
      <Text style={styles.amount}>{money(estate.net, language)}</Text>
    </View>
    {amounts ? <View style={styles.heirs} testID="estate-heirs">
      <Text style={base.section} accessibilityRole="header">{t("Наследници", "Heirs")}</Text>
      {estate.shares.map(({ heir, amount }) => <View key={heir} style={styles.amountRow}>
        <View style={styles.name}>
          {heir === "children" && <Text style={base.muted}>{t("Общ дял на децата", "Children’s combined share")}</Text>}
          {people(heir).map(id => <Text style={base.body} key={id}>{personName(life, id)[language]}</Text>)}
        </View>
        <Text style={styles.amount}>{money(amount, language)}</Text>
      </View>)}
    </View> : automatic.length > 0 ? <View style={styles.heirs} testID="estate-heirs">
      <Text style={base.section} accessibilityRole="header">{t("Наследници", "Heirs")}</Text>
      {automatic.map(({ id, name, amount }) => <View key={id} style={styles.amountRow}>
        <Text style={[base.body, styles.name]}>{name[language]}</Text>
        <Text style={styles.amount}>{money(amount, language)}</Text>
      </View>)}
    </View> : <>
      {pending.length > 0 && <View style={styles.heirs} testID="estate-heirs">
        <Text style={base.section} accessibilityRole="header">{t("Посочени наследници", "Named heirs")}</Text>
        {pending.map(id => <Text style={base.body} key={id}>{personName(life, id)[language]}</Text>)}
      </View>}
      <Text style={base.muted}>{pending.length
        ? t("Планът за разпределение не е потвърден.", "The distribution plan was not confirmed.")
        : t("Няма разпределени дялове.", "No shares were assigned.")}</Text>
      {life.death && pending.length === 0 && closeFamily.length > 0 && <View style={styles.heirs}>
        <Text style={base.section} accessibilityRole="header">{t("Семейство", "Family")}</Text>
        {closeFamily.map(id => <Text style={base.body} key={id}>{personName(life, id)[language]}</Text>)}
      </View>}
    </>}
    {portfolio && <View style={styles.heirs}>
      <Text style={base.section} accessibilityRole="header">{t("Наследени имоти", "Inherited properties")}</Text>
      <Text style={base.body}>{personName(life, portfolio.owner)[language]}</Text>
    </View>}
    {estate.literaryRights && <>
      <Text style={base.section} accessibilityRole="header">{t("Наследени авторски права", "Inherited literary rights")}</Text>
      {estate.literaryRights.map(work => <View key={work.workId} style={styles.work}>
        <Text style={base.body}>{work.title}</Text>
        <Text style={base.muted}>{work.shares.map(({ heir, fraction }) => (
          heir === "estate" ? t("Наследство", "Estate") : (names(heir).join(", ") || lifeHeirLabel(life, heir)[language]))
          + " " + Math.round(fraction * 100) + "%").join(" · ")}</Text>
      </View>)}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  estate: { borderColor: darkGame ? "#70593C" : "#BA9F76", backgroundColor: darkGame ? "#342C25" : color.surface },
  memorial: darkGame ? { backgroundColor: memorialColor.panel, borderColor: memorialColor.rule } : {},
  heirs: { gap: 5 },
  amountRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  name: { flexShrink: 1 },
  amount: { color: darkGame ? color.gold : color.green, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] },
  work: { gap: 3 },
});
