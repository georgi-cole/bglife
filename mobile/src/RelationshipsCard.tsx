import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { getLifeActivities, getPersonActivities, type GameState, type LifeActivityOption } from "../../src/engine.ts";
import { marriageSummary } from "../../src/maritalFinances.ts";
import { personName } from "../../src/peopleIdentity.ts";
import { reconciliationStatus } from "../../src/reconciliation.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { base, Button, money, translation } from "./ui";

export function RelationshipsCard({ life, language, saving, onAction }: {
  life: GameState;
  language: Language;
  saving: boolean;
  onAction: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (life.age < 18 || life.finished || !life.lifeSystems.familyDrama) return null;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const family = life.lifeSystems.family;
  const actions = open ? getLifeActivities(life).filter(action => action.id.startsWith("family.")
    && !/^family\.(parenting-|rebuild-trust|rekindle)/.test(action.id) && (!action.blocked || action.id.startsWith("family.marriage-"))) : [];
  const former = open ? family.formerPartners.flatMap(({ id }) => {
    const choices = getPersonActivities(life, id).filter(option =>
      /\.(?:rebuild-trust|rekindle|parenting-(?:player|other|shared))$/.test(option.id));
    return choices.length ? [{ id, choices }] : [];
  }) : [];
  const finances = open ? marriageSummary(life) : null;
  const intimacy = open && family.partner ? getPersonActivities(life, family.partner)
    .filter(option => option.id.includes(".intimacy.") && !option.blocked) : [];

  function select(action: LifeActivityOption) {
    const cost = action.cashDelta ? " · " + money(action.cashDelta, language) : "";
    if (!action.confirm && !cost) {
      onAction(action.id);
      return;
    }
    Alert.alert(action.label[language] + cost, action.description[language], [
      { text: t("Назад", "Back"), style: "cancel" },
      { text: t("Потвърди", "Confirm"), onPress: () => onAction(action.id) },
    ]);
  }
  const row = (action: LifeActivityOption) => <View key={action.id} style={base.field}>
    <Button label={action.label[language]} testID={action.id} secondary disabled={saving || Boolean(action.blocked)}
      onPress={() => select(action)} />
    {action.blocked && <Text style={base.muted}>{action.blocked[language]}</Text>}
  </View>;

  return <View style={base.card} testID="family-relationships">
    <Button label={open ? t("Скрий „Любов и семейство“", "Hide Love and Family") : t("Любов и семейство", "Love and Family")}
      secondary onPress={() => setOpen(!open)} />
    {open && <>
      {family.partner && <Text style={base.section}>{personName(life, family.partner)[language]} · {family.bond}/100</Text>}
      {finances && <Text style={base.muted}>{finances[language]}</Text>}
      {actions.map(row)}
      {intimacy.map(row)}
      {former.map(({ id, choices }) => <View key={id} style={base.field}>
        <Text style={base.section}>{personName(life, id)[language]}</Text>
        {reconciliationStatus(life, id) && <Text style={base.muted}>{reconciliationStatus(life, id)?.[language]}</Text>}
        {choices.map(row)}
      </View>)}
    </>}
  </View>;
}
