import { StyleSheet, Text, View } from "react-native";
import { cities } from "../../src/cities.ts";
import type { GameState } from "../../src/engine.ts";
import { lifeRecap, nextLifeAmbition } from "../../src/lifeRecap.ts";
import { deathCauses } from "../../src/mortality.ts";
import { endingCopy } from "../../src/story.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { EstateSummary } from "./EstateSummary";
import { DeathMemorial } from "./DeathMemorial";
import { LifeBanner, LifeMenuRow } from "./LifeMenuRow";
import { ageLabel, base, darkGame, gameColor as color, town, translation } from "./ui";

export function LifeEpilogue({ life, language, onJournal, onTree, onAlbum }: {
  life: GameState;
  language: Language;
  onJournal?: () => void;
  onTree: () => void;
  onAlbum?: () => void;
}) {
  const recap = lifeRecap(life);
  const ending = life.endReason === "chapter" ? endingCopy(life) : null;
  const ambition = onAlbum ? nextLifeAmbition(life) : null;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const label = t("Епилог", "Epilogue") + " · " + recap.summary[language];
  return <View style={styles.epilogue} testID="life-ended">
    {life.death ? <DeathMemorial name={recap.name} death={life.death} place={cities[life.city].name}
      cause={recap.end?.text ?? deathCauses[life.death.cause]} language={language} /> : darkGame
      ? <LifeBanner title={recap.name[language]} detail={label} tone="plum" icon="journal" scene="hills" />
      : <View style={base.card}><Text style={base.muted}>{label}</Text><Text style={base.section}>{recap.name[language]}</Text></View>}
    {!life.death && (ending || recap.end) && <Text style={styles.ending}>{(ending?.body ?? recap.end?.text)?.[language]}</Text>}
    <EstateSummary life={life} language={language} />
    <View style={styles.actions}>
      {onJournal && <LifeMenuRow title={t("Прочети дневника", "Read the journal")} icon="journal" tone="blue"
        testID="epilogue-journal" onPress={onJournal} />}
      <LifeMenuRow title={t("Родословно дърво", "Family tree")} tone="plum" icon="people" testID="epilogue-family-tree" onPress={onTree} />
      {onAlbum && <LifeMenuRow title={t("Албум", "Album")} icon="appearance" tone="gold" testID="epilogue-album" onPress={onAlbum} />}
    </View>
    {recap.moments.length > 0 && <View style={base.card}>
      <Text style={base.section} accessibilityRole="header">{t("Спомени от живота", "Life memories")}</Text>
      {recap.moments.map(moment => <View style={styles.moment} key={moment.age + "." + moment.id}>
        <Text style={base.muted}>{ageLabel(moment.age, language)} · {town(moment.city, language)}</Text>
        <Text style={base.section}>{moment.title[language]}</Text>
        <Text style={base.body}>{moment.text[language]}</Text>
      </View>)}
    </View>}
    {ambition && <View style={base.card}>
      <Text style={base.section}>{ambition.title[language]}</Text>
      <Text style={base.body}>{ambition.detail[language]}</Text>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  epilogue: { gap: 12 },
  ending: { ...base.body, color: color.ink, fontFamily: darkGame ? "Georgia" : undefined, paddingHorizontal: 3 },
  actions: { gap: 6 },
  moment: { gap: 3, borderLeftWidth: 2, borderColor: darkGame ? "#8F6946" : color.line, paddingLeft: 9 },
});
