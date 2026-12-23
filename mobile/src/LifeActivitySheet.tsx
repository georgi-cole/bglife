import { useState } from "react";
import { activityMoment } from "../../src/activityMoments.ts";
import { doLifeActivity, type LifeActivityOption, type Memory } from "../../src/engine.ts";
import { familyActivityLine } from "../../src/journalCopy.ts";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { OutcomeDetails } from "./ActionOutcomeSheet";
import { activityAppearance } from "./activityAppearance";
import { CustomGiftForm } from "./CustomGiftForm";
import { useGame } from "./game";
import { money, translation } from "./ui";

type Outcome = { entry: Memory; note: string; appearance: ReturnType<typeof activityAppearance> };

export function useLifeActivity() {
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
    sheet: picked.length > 0 || outcome ? <LifeActivitySheet options={picked} outcome={outcome} saving={saving} failure={failure}
      onClose={close} onChoose={id => { void apply(id); }} /> : null,
  };
}

function LifeActivitySheet({ options, outcome, saving, failure, onClose, onChoose }: {
  options: LifeActivityOption[];
  outcome: Outcome | null;
  saving: boolean;
  failure: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
}) {
  const { language } = useGame();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const single = options.length === 1;
  const first = options[0];
  const title = outcome ? outcome.entry.title : single ? first.label : first.branch?.label ?? first.label;
  const detail = outcome ? undefined : single ? first.description : first.branch?.description;
  const paint = outcome?.appearance ?? activityAppearance(first);
  const blocked = failure ? t("Действието вече не е достъпно.", "This activity is no longer available.")
    : single && first.branch?.id !== "give-money" ? first.blocked?.[language] : undefined;
  return <GameSheet {...paint} title={title[language]} saving={saving}
    meta={outcome ? t("Резултат", "Outcome") : undefined}
    closeLabel={outcome ? t("Затвори", "Close") : t("Назад", "Back")}
    testID={outcome ? "activity-outcome" : "life-activity-sheet"} onClose={onClose}>
    {outcome ? <OutcomeDetails entry={outcome.entry} note={outcome.note} tone={paint.tone} {...{ language, onClose }} /> : blocked ? <SheetText>{blocked}</SheetText> : <>
      {detail && <SheetText>{detail[language]}</SheetText>}
      {options.map(option => <SheetOption key={option.id} {...activityAppearance(option)} testID={option.id} primary={single}
        label={single ? (option.confirm || option.cashDelta < 0 ? t("Потвърди", "Confirm") : t("Избери", "Choose")) : option.label[language]}
        detail={!single ? option.description[language] : undefined}
        note={option.blocked?.[language]} disabled={saving || Boolean(option.blocked)}
        amount={option.cashDelta === 0 ? undefined : {
          label: (option.cashDelta > 0 ? "+" : "−") + money(Math.abs(option.cashDelta), language), positive: option.cashDelta > 0,
        }} onPress={() => onChoose(option.id)} />)}
      {first.branch?.id === "give-money" && <CustomGiftForm key={first.id} source={first.id} saving={saving} onChoose={onChoose} />}
    </>}
  </GameSheet>;
}

export function groupActivityOptions(options: readonly LifeActivityOption[]) {
  const rows = new Map<string, LifeActivityOption[]>();
  for (const option of options) {
    const id = option.branch?.id ?? option.id;
    const row = rows.get(id);
    if (row) row.push(option);
    else rows.set(id, [option]);
  }
  return [...rows.values()];
}
