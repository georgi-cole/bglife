import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { heirPicker } from "../../src/inheritanceActivities.ts";
import { activityMoment } from "../../src/activityMoments.ts";
import { doLifeActivity, type LifeActivityOption, type Memory } from "../../src/engine.ts";
import { introducedPartner } from "../../src/activityNavigation.ts";
import type { PeopleId } from "../../src/peopleIdentity.ts";
import { familyActivityLine } from "../../src/journalCopy.ts";
import { datingFilterGroups, filterDatingOptions, type DatingFilters } from "../../src/matchmaking.ts";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { OutcomeDetails } from "./ActionOutcomeSheet";
import { activityAppearance } from "./activityAppearance";
import { CustomGiftForm } from "./CustomGiftForm";
import { useGame } from "./game";
import { base, Button, Chip, gameColor, money, translation } from "./ui";

type Outcome = { entry: Memory; note: string; appearance: ReturnType<typeof activityAppearance> };

export function useLifeActivity(onPerson?: (id: PeopleId) => void) {
  const { session, language, saving, updateSession } = useGame();
  const [picked, setPicked] = useState<LifeActivityOption[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [failure, setFailure] = useState(false);
  const life = session.life;

  async function apply(id: string, option = picked.find(row => row.id === id) ?? picked[0]) {
    let response: Memory | undefined;
    let note: string | undefined;
    const updated = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doLifeActivity(life, id, life.age);
      if (next === life) return current;
      if (next.history.length > life.history.length) {
        response = next.history.at(-1);
        if (response) note = familyActivityLine(response, language, next)
          ?? activityMoment(response, life.seed)?.[language] ?? response.text[language];
      }
      return { ...current, life: next };
    });
    if (updated && response && note !== undefined) {
      setPicked([]);
      setResult(note);
      setOutcome({ entry: response, note, appearance: option ? activityAppearance(option) : { icon: "journal", tone: "jade" } });
    } else if (option) {
      setPicked([option]);
      setFailure(true);
    }
  }

  const close = () => { setPicked([]); setOutcome(null); setFailure(false); };
  const open = (options: LifeActivityOption[]) => { close(); setPicked(options); };
  return {
    result,
    open,
    perform: (option: LifeActivityOption) => {
      if (saving) return;
      if (option.blocked) open([option]);
      else { close(); void apply(option.id, option); }
    },
    sheet: picked.length > 0 || outcome ? <LifeActivitySheet key={outcome ? "outcome" : picked[0]?.id}
      options={picked} outcome={outcome} saving={saving} failure={failure}
      onPerson={onPerson ? id => { close(); onPerson(id); } : undefined}
      onClose={close} onChoose={id => { void apply(id); }} /> : null,
  };
}

function LifeActivitySheet({ options, outcome, saving, failure, onClose, onChoose, onPerson }: {
  options: LifeActivityOption[];
  outcome: Outcome | null;
  saving: boolean;
  failure: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
  onPerson?: (id: PeopleId) => void;
}) {
  const { language, session: { life } } = useGame();
  const contact = outcome && introducedPartner(life, outcome.entry);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const [filters, setFilters] = useState<DatingFilters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selection, setSelection] = useState<LifeActivityOption>();
  const dating = !selection && options[0]?.branch?.id === "dating-app";
  const visible = selection ? [selection] : dating ? filterDatingOptions(options, filters) : options;
  const single = Boolean(selection) || options.length === 1;
  const first = selection ?? options[0];
  const picker = first?.branch?.id === heirPicker.id;
  const list = !single || picker;
  const title = outcome ? outcome.entry.title : list ? first.branch?.label ?? first.label : first.label;
  const detail = outcome ? undefined : list ? first.branch?.description : first.description;
  const paint = outcome?.appearance ?? activityAppearance(first);
  const blocked = failure ? t("Действието вече не е достъпно.", "This activity is no longer available.")
    : !outcome && !dating && options.every(option => option.blocked) && first.branch?.id !== "give-money"
      && !first.branch?.id.startsWith("fertility-clinic.")
      ? first.blocked?.[language] : undefined;
  return <GameSheet {...paint} title={title[language]} saving={saving}
    meta={outcome ? t("Резултат", "Outcome") : undefined}
    closeLabel={outcome ? t("Затвори", "Close") : t("Назад", "Back")}
    testID={outcome ? "activity-outcome" : "life-activity-sheet"} onClose={selection ? () => setSelection(undefined) : onClose}>
    {outcome ? <OutcomeDetails entry={outcome.entry} note={outcome.note} tone={paint.tone} {...{ language, onClose }}
      next={contact && onPerson ? { label: t("Виж профила", "View profile"), open: () => onPerson(contact) } : undefined} /> : blocked ? <SheetText>{blocked}</SheetText> : <>
      {detail && <SheetText>{detail[language]}</SheetText>}
      {dating && <>
        <Button label={filtersOpen ? t("Скрий филтрите", "Hide filters") : t("Филтри", "Filters")} secondary
          testID="dating-filters" onPress={() => setFiltersOpen(!filtersOpen)} />
        {filtersOpen && <View style={styles.filters}>
          {datingFilterGroups.map(filter => <View key={filter.key} style={styles.filter}>
            <Text style={base.section}>{filter.label[language]}</Text>
            <View style={styles.chips}>
              <Chip label={t("Без значение", "Any")} selected={!filters[filter.key]}
                onPress={() => setFilters(current => ({ ...current, [filter.key]: undefined }))} />
              {filter.options.map(option => <Chip key={option.value} label={option.label[language]}
                testID={`dating-${filter.key}-${option.value}`} selected={filters[filter.key] === option.value}
                onPress={() => setFilters(current => ({ ...current, [filter.key]: option.value }))} />)}
            </View>
          </View>)}
          {Object.values(filters).some(Boolean) && <Button secondary label={t("Изчисти филтрите", "Clear filters")} onPress={() => setFilters({})} />}
        </View>}
        {!visible.length && <SheetText>{t("Няма профили с тези предпочитания.", "No profiles match those preferences.")}</SheetText>}
      </>}
      {visible.map(option => <SheetOption key={option.id} {...activityAppearance(option)} testID={option.id} primary={!list}
        label={!list ? (option.confirm || option.cashDelta < 0 ? t("Потвърди", "Confirm") : t("Избери", "Choose")) : option.label[language]}
        detail={list ? option.description[language] : undefined}
        note={option.blocked?.[language]} disabled={saving || Boolean(option.blocked)}
        amount={option.cashDelta === 0 ? undefined : {
          label: (option.cashDelta > 0 ? "+" : "−") + money(Math.abs(option.cashDelta), language), positive: option.cashDelta > 0,
        }} onPress={() => list && option.confirm ? setSelection(option) : onChoose(option.id)} />)}
      {first.branch?.id === "give-money" && <CustomGiftForm key={first.id} source={first.id} saving={saving} onChoose={onChoose} />}
    </>}
  </GameSheet>;
}

const styles = StyleSheet.create({
  filters: { gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: gameColor.line },
  filter: { gap: 5 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
