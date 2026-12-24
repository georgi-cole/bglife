import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { doPremiumAction, type GameState, type Memory } from "../../src/engine.ts";
import { premiumCareerBlock, premiumCareerJournal, premiumCareers, premiumCareerUnavailable, premiumCareerView,
  type PremiumCareerAction, type PremiumCareerId } from "../../src/premiumCareers.ts";
import { premiumDisplayView } from "../../src/premiumGameplay.ts";
import type { PremiumProduct } from "../../src/premiumModel.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { OutcomeDetails } from "./ActionOutcomeSheet";
import { GameSheet, SheetOption, SheetText, sheetTones, type SheetTone } from "./GameSheet";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { useGame } from "./game";
import { editorialSerif, translation } from "./ui";

export const careerIcons: Record<PremiumCareerId, LifeIconName> = {
  creator: "chat", actor: "appearance", politics: "bank", writer: "book",
};
const tones: Record<PremiumCareerId, SheetTone> = { actor: "coral", creator: "jade", politics: "blue", writer: "gold" };

export function PremiumCareerPanel({ life, language, pack, owned, atWork, onSelect, onStore, onWork }: {
  life: GameState; language: Language; pack: PremiumCareerId; owned: boolean;
  atWork?: boolean; onSelect: (action: PremiumCareerAction) => void; onStore?: () => void; onWork?: () => void;
}) {
  const [selected, setSelected] = useState<string | null>();
  const [factsOpen, setFactsOpen] = useState(false);
  const definition = premiumCareers[pack];
  const tone = sheetTones[tones[pack]];
  const view = owned ? premiumCareerView(life, pack, atWork) : undefined;
  const openGroup = selected === undefined ? view?.groups[0]?.key : selected;
  const t = (bg: string, en: string) => translation(language, bg, en);
  return <View style={[styles.panel, { backgroundColor: tone.paper, borderColor: tone.edge }]} testID={"career-pack-" + pack}>
    <View style={[styles.header, { backgroundColor: tone.surface }]}>
      <LifeIcon name={careerIcons[pack]} tint={tone.accent} size={23}/>
      <View style={styles.flex}>
        <Text accessibilityRole="header" style={[styles.heading, { color: tone.accent }]}>{definition.workspace[language]}</Text>
        <Text style={styles.detail}>{(view?.summary ?? definition.intro)[language]}</Text>
      </View>
    </View>
    {onWork && <View style={styles.store}>
      <SheetOption tone={tones[pack]} icon="career" label={t("Към работа", "Open Work")} onPress={onWork}/>
    </View>}
    {!view ? onStore && <View style={styles.store}>
      <SheetOption tone={tones[pack]} icon="store" label={t("Виж пакета в магазина", "View the pack in Store")} onPress={onStore}/>
    </View> : <>
      {view.facts.length > 0 && <View style={styles.facts}>
        <Text style={styles.detail}>{view.facts[0][language]}</Text>
        {view.facts.length > 1 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: factsOpen }}
          style={styles.group} onPress={() => setFactsOpen(!factsOpen)}>
          <Text style={[styles.groupTitle, { color: tone.accent }]}>{t("Развитие и ангажименти", "Progress and commitments")}</Text>
          <LifeIcon name="chevron" size={15} tint={tone.accent}/>
        </Pressable>}
        {factsOpen && view.facts.slice(1).map((fact, index) => <Text style={styles.detail} key={index}>{fact[language]}</Text>)}
      </View>}
      {view.groups.map(group => <View key={group.key} style={[styles.section, { borderColor: tone.edge }]}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: openGroup === group.key }} style={styles.group}
          onPress={() => setSelected(openGroup === group.key ? null : group.key)}>
          <Text style={[styles.groupTitle, { color: tone.accent }]}>{group.title[language]}</Text>
          <LifeIcon name="chevron" size={15} tint={tone.accent}/>
        </Pressable>
        {openGroup === group.key && group.actions.map(action => <Pressable accessibilityRole="button" key={action.id}
          testID={"premium-action-" + action.id} style={[styles.row, { borderColor: tone.edge }]}
          onPress={() => onSelect({ pack, id: action.id })}>
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>{action.label[language]}</Text>
            {action.disabled && <Text style={styles.detail}>{action.disabled[language]}</Text>}
          </View>
          <LifeIcon name="chevron" size={15} tint={tone.accent}/>
        </Pressable>)}
      </View>)}
    </>}
  </View>;
}

function PremiumCareerSheet({ selection, onClose }: { selection: PremiumCareerAction; onClose: () => void }) {
  const { session, language, premiumOwned, saving, updateSession } = useGame();
  const [input, setInput] = useState("");
  const [outcome, setOutcome] = useState<Memory>();
  const [failed, setFailed] = useState(false);
  const life = session.life;
  const tone = tones[selection.pack];
  const action = premiumDisplayView(life, selection.pack).actions.find(item => item.id === selection.id);
  const title = outcome?.title ?? action?.label ?? premiumCareers[selection.pack].workspace;
  const blocked = action?.disabled ?? premiumCareerBlock(life);
  const t = (bg: string, en: string) => translation(language, bg, en);
  async function apply() {
    let entry: Memory | undefined;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doPremiumAction(life, selection.pack, selection.id, premiumOwned, action?.input ? input.trim() : undefined, life.age);
      if (next === life) return current;
      entry = next.history[life.history.length];
      return { ...current, life: next };
    });
    if (saved && entry) setOutcome(entry);
    else setFailed(true);
  }
  return <GameSheet title={title[language]} icon={careerIcons[selection.pack]} tone={tone} onClose={onClose}
    closeLabel={t("Затвори", "Close")} saving={saving} testID="premium-career-sheet">
    {outcome ? <OutcomeDetails tone={tone} entry={outcome} language={language} note={outcome.text[language]} onClose={onClose}/> : <>
      {action?.detail && <SheetText>{action.detail[language]}</SheetText>}
      {action?.input && !blocked && <>
        <Text style={styles.rowTitle}>{action.input[language]}</Text>
        <TextInput style={styles.input} placeholderTextColor="#C6B9AF" accessibilityLabel={action.input[language]}
          value={input} onChangeText={setInput} maxLength={100} editable={!saving}/>
      </>}
      {blocked && <SheetText>{blocked[language]}</SheetText>}
      {(!action || failed) && <SheetText>{premiumCareerUnavailable[language]}</SheetText>}
      <SheetOption tone={tone} primary label={t("Потвърди", "Confirm")} testID="confirm-premium-career"
        disabled={saving || !action || Boolean(blocked) || Boolean(action.input && !input.trim())} onPress={() => void apply()} />
    </>}
  </GameSheet>;
}

export function usePremiumCareerAction() {
  const { premiumOwned } = useGame();
  const [selection, open] = useState<PremiumCareerAction>();
  const active = Boolean(selection && premiumOwned.includes(selection.pack));
  return { open, active, sheet: active && selection ? <PremiumCareerSheet key={selection.pack + ":" + selection.id}
    selection={selection} onClose={() => open(undefined)} /> : null };
}

export function PremiumCareerJournal({ life, language, owned, onOpen }: {
  life: GameState; language: Language; owned: readonly PremiumProduct[]; onOpen: (pack: PremiumCareerId, action?: string) => void;
}) {
  return <>{premiumCareerJournal(life, owned).map(({ pack, title, action, detail, urgent }) => {
    const accent = premiumCareers[pack].accent;
    const tone = sheetTones[tones[pack]];
    return <Pressable key={pack} accessibilityRole="button" testID={"journal-career-" + pack}
      style={[styles.journal, { backgroundColor: tone.paper, borderColor: urgent ? accent : tone.edge }]}
      onPress={() => onOpen(pack, action)}>
      <LifeIcon name={careerIcons[pack]} tint={accent} size={18}/>
      <View style={styles.flex}>
        <Text style={[styles.groupTitle, { color: accent }]}>{premiumCareers[pack].title[language]}{detail && " · " + detail[language]}</Text>
        <Text style={styles.rowTitle}>{title[language]}</Text>
      </View>
      <LifeIcon name="chevron" size={16} tint={accent}/>
    </Pressable>;
  })}</>;
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 13, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", gap: 9, padding: 11 },
  heading: { fontFamily: editorialSerif, fontSize: 19, fontWeight: "700" },
  flex: { flex: 1, minWidth: 0 },
  detail: { color: "#DCCEC4", fontSize: 13, lineHeight: 18 },
  store: { padding: 8 },
  facts: { paddingHorizontal: 10, paddingVertical: 6, gap: 4 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10 },
  group: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, justifyContent: "space-between" },
  groupTitle: { flexShrink: 1, fontSize: 13, fontWeight: "700" },
  row: { minHeight: 45, paddingVertical: 7, alignItems: "center", flexDirection: "row", gap: 5, borderTopWidth: StyleSheet.hairlineWidth },
  rowTitle: { color: "#F6EDE2", fontSize: 14, fontWeight: "700" },
  input: { minHeight: 44, padding: 10, color: "#F6EDE2", backgroundColor: "#2A2428", borderWidth: 1, borderColor: "#826E64", borderRadius: 8 },
  journal: { flexDirection: "row", alignItems: "center", minHeight: 50, padding: 8, gap: 7, borderWidth: 1, borderRadius: 6 },
});
