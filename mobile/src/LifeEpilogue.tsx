import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { cities } from "../../src/cities.ts";
import type { GameState } from "../../src/engine.ts";
import { lifeRecap, nextLifeAmbition } from "../../src/lifeRecap.ts";
import { deathCauses } from "../../src/mortality.ts";
import type { PeopleId } from "../../src/peopleIdentity.ts";
import { rewindLabel } from "../../src/premiumLives.ts";
import { endingCopy } from "../../src/story.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { heirsForSuccession } from "../../src/succession.ts";
import { companionsAtHome, restoreCompanions } from "../../src/companions.ts";
import { EstateSummary } from "./EstateSummary";
import { DeathMemorial } from "./DeathMemorial";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { LifeBanner, LifeMenuRow } from "./LifeMenuRow";
import { editorialSerif, ageLabel, base, darkGame, gameColor as color, money, town, translation } from "./ui";

export function LifeEpilogue({ life, language, saving, onJournal, onTree, onAlbum, onContinue, onRewind }: {
  life: GameState;
  language: Language;
  saving: boolean;
  onJournal?: () => void;
  onTree: () => void;
  onAlbum?: () => void;
  onContinue?: (heir: PeopleId) => void;
  onRewind?: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const [selected, setSelected] = useState<PeopleId | null>(null);
  const recap = lifeRecap(life);
  const ending = life.endReason === "chapter" ? endingCopy(life) : null;
  const ambition = onAlbum ? nextLifeAmbition(life) : null;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const label = t("Епилог", "Epilogue") + " · " + recap.summary[language];
  const heirs = onContinue ? heirsForSuccession(life) : [];
  const heir = heirs.find(person => person.id === selected);
  const pets = life.death ? companionsAtHome(restoreCompanions(life)).map(pet => pet.name[language]).join(", ") : "";
  const detail = (person: (typeof heirs)[number]) =>
    [person.relation[language], ageLabel(person.age, language), money(person.amount, language)].join(" · ");
  const continueLabel = t("Продължи като наследник", "Continue as an heir");
  return <View style={styles.epilogue} testID="life-ended">
    {life.death ? <DeathMemorial name={recap.name} death={life.death} place={cities[life.city].name}
      cause={recap.end?.text ?? deathCauses[life.death.cause]} language={language} /> : darkGame
      ? <LifeBanner title={recap.name[language]} detail={label} tone="plum" icon="journal" scene="hills" />
      : <View style={base.card}><Text style={base.muted}>{label}</Text><Text style={base.section}>{recap.name[language]}</Text></View>}
    {!life.death && (ending || recap.end) && <Text style={styles.ending}>{(ending?.body ?? recap.end?.text)?.[language]}</Text>}
    {life.death && onRewind && <SheetOption label={rewindLabel[language]} icon="rewind" tone="blue" primary disabled={saving}
      testID="epilogue-rewind" onPress={onRewind} />}
    <EstateSummary life={life} language={language} />
    {heirs.length === 0 && !!onContinue && !!pets && <Text style={styles.ending}>
      {t("Ветеринарният екип намери сигурен дом за", "The veterinary team found a safe home for")} {pets}.
    </Text>}
    <View style={styles.actions}>
      {heirs.length > 0 && <LifeMenuRow title={continueLabel} icon="people" tone="gold"
        testID="epilogue-continue-heir" disabled={saving} onPress={() => setChoosing(true)} />}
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
    {choosing && <GameSheet title={continueLabel} icon="people" tone="gold" saving={saving}
      onClose={() => { setSelected(null); setChoosing(false); }} closeLabel={t("Затвори", "Close")} testID="succession-picker">
      {heir ? <>
        <SheetText>{heir.name[language]} · {detail(heir)}</SheetText>
        {!!pets && <SheetText>{t("Ще се грижиш за", "You’ll take care of")} {pets}.</SheetText>}
        <SheetOption tone="gold" primary label={t("Продължи", "Continue")} disabled={saving} testID="succession-confirm"
          onPress={() => onContinue?.(heir.id)} />
        <SheetOption tone="gold" label={t("Избери друг наследник", "Choose another heir")} disabled={saving}
          onPress={() => setSelected(null)} />
      </> : heirs.map(person => <SheetOption key={person.id} tone="gold" icon="account"
        label={person.name[language]} detail={detail(person)} disabled={saving} testID={"succession-heir-" + person.id}
        onPress={() => setSelected(person.id)} />)}
    </GameSheet>}
  </View>;
}

const styles = StyleSheet.create({
  epilogue: { gap: 12 },
  ending: { ...base.body, color: color.ink, fontFamily: darkGame ? editorialSerif : undefined, paddingHorizontal: 3 },
  actions: { gap: 6 },
  moment: { gap: 3, borderLeftWidth: 2, borderColor: darkGame ? "#8F6946" : color.line, paddingLeft: 9 },
});
