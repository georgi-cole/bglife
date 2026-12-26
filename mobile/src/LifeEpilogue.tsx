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
import { childSuccessionLabel, livingSuccessionLabel, livingSuccessionNotice, switchToHeir, type heirsForSuccession } from "../../src/succession.ts";
import { companionsAtHome, restoreCompanions } from "../../src/companions.ts";
import { EstateSummary } from "./EstateSummary";
import { DeathMemorial } from "./DeathMemorial";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { LifeBanner, LifeMenuRow } from "./LifeMenuRow";
import { useGame } from "./game";
import { editorialSerif, ageLabel, base, darkGame, gameColor as color, money, town, translation } from "./ui";

export const successionLabel = { bg: "Продължи като наследник", en: "Continue as an heir" };

export function LifeEpilogue({ life, language, saving, onJournal, onTree, onAlbum, hasEligibleHeir, onRewind }: {
  life: GameState;
  language: Language;
  saving: boolean;
  onJournal?: () => void;
  onTree: () => void;
  onAlbum?: () => void;
  hasEligibleHeir: boolean;
  onRewind?: () => void;
}) {
  const recap = lifeRecap(life);
  const ending = life.endReason === "chapter" ? endingCopy(life) : null;
  const ambition = onAlbum ? nextLifeAmbition(life) : null;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const label = t("Епилог", "Epilogue") + " · " + recap.summary[language];
  const pets = life.death ? companionsAtHome(restoreCompanions(life)).map(pet => pet.name[language]).join(", ") : "";
  return <View style={styles.epilogue} testID="life-ended">
    {life.death ? <DeathMemorial name={recap.name} death={life.death} place={cities[life.city].name}
      cause={recap.end?.text ?? deathCauses[life.death.cause]} language={language} /> : darkGame
      ? <LifeBanner title={recap.name[language]} detail={label} tone="plum" icon="journal" scene="hills" />
      : <View style={base.card}><Text style={base.muted}>{label}</Text><Text style={base.section}>{recap.name[language]}</Text></View>}
    {!life.death && (ending || recap.end) && <Text style={styles.ending}>{(ending?.body ?? recap.end?.text)?.[language]}</Text>}
    {life.death && onRewind && <SheetOption label={rewindLabel[language]} icon="rewind" tone="blue" primary={!hasEligibleHeir} disabled={saving}
      testID="epilogue-rewind" onPress={onRewind} />}
    <EstateSummary life={life} language={language} />
    {!hasEligibleHeir && !!onAlbum && !!pets && <Text style={styles.ending}>
      {t("Ветеринарният екип намери сигурен дом за", "The veterinary team found a safe home for")} {pets}.
    </Text>}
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

type Heirs = ReturnType<typeof heirsForSuccession>;

export function LivingSuccessionPicker({ heirs, target, onClose, onSwitched }: {
  heirs: Heirs;
  target?: PeopleId;
  onClose: () => void;
  onSwitched: () => void;
}) {
  const { session: { life }, language, saving, updateSession } = useGame();

  async function switchHeir(id: PeopleId) {
    let switched = false;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      const next = switchToHeir(current, id);
      switched = next !== current;
      return next;
    }, false);
    if (saved && switched) onSwitched();
  }

  return <SuccessionPicker life={life} language={language} heirs={heirs} target={target} saving={saving}
    living onClose={onClose} onContinue={id => { void switchHeir(id); }} />;
}

export function SuccessionPicker({ life, language, heirs, target, saving, living, onClose, onContinue }: {
  life: GameState;
  language: Language;
  heirs: Heirs;
  target?: PeopleId;
  saving: boolean;
  living?: boolean;
  onClose: () => void;
  onContinue: (heir: PeopleId) => void;
}) {
  const [selected, setSelected] = useState<PeopleId | null>(null);
  const heir = heirs.find(person => person.id === (target ?? selected));
  const t = (bg: string, en: string) => translation(language, bg, en);
  const pets = living ? "" : companionsAtHome(restoreCompanions(life)).map(pet => pet.name[language]).join(", ");
  const detail = (person: (typeof heirs)[number]) =>
    [person.relation[language], ageLabel(person.age, language), ...(!living ? [money(person.amount, language)] : [])].join(" · ");
  const label = target ? childSuccessionLabel : living ? livingSuccessionLabel : successionLabel;
  return <GameSheet title={label[language]} icon="people" tone="gold" saving={saving}
    onClose={onClose} closeLabel={t("Затвори", "Close")} testID="succession-picker">
    {heir ? <>
      <SheetText>{heir.name[language]} · {detail(heir)}</SheetText>
      {living && <SheetText>{livingSuccessionNotice[language]}</SheetText>}
      {!!pets && <SheetText>{t("Ще се грижиш за", "You'll take care of")} {pets}.</SheetText>}
      <SheetOption tone="gold" primary label={living ? label[language] : t("Продължи", "Continue")} disabled={saving} testID="succession-confirm"
        onPress={() => onContinue(heir.id)} />
      {!target && <SheetOption tone="gold" label={t("Избери друг наследник", "Choose another heir")} disabled={saving}
        onPress={() => setSelected(null)} />}
    </> : heirs.map(person => <SheetOption key={person.id} tone="gold" icon="account"
      label={person.name[language]} detail={detail(person)} disabled={saving} testID={"succession-heir-" + person.id}
      onPress={() => setSelected(person.id)} />)}
  </GameSheet>;
}

const styles = StyleSheet.create({
  epilogue: { gap: 12 },
  ending: { ...base.body, color: color.ink, fontFamily: darkGame ? editorialSerif : undefined, paddingHorizontal: 3 },
  actions: { gap: 6 },
  moment: { gap: 3, borderLeftWidth: 2, borderColor: darkGame ? "#8F6946" : color.line, paddingLeft: 9 },
});
