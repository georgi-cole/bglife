import { useState } from "react";
import { activityMoment } from "../../src/activityMoments.ts";
import { doLifeActivity, type LifeActivityOption } from "../../src/engine.ts";
import { familyActivityLine } from "../../src/journalCopy.ts";
import { GameSheet, SheetOption, SheetText, type SheetTone } from "./GameSheet";
import { useGame } from "./game";
import type { LifeIconName } from "./LifeIcon";
import { money, translation } from "./ui";

const activityStyle: Record<LifeActivityOption["category"], { icon: LifeIconName; tone: SheetTone }> = {
  hospital: { icon: "activity", tone: "jade" }, gym: { icon: "activity", tone: "jade" },
  fertility: { icon: "heart", tone: "plum" }, adoption: { icon: "home", tone: "plum" },
  pets: { icon: "home", tone: "gold" }, family: { icon: "people", tone: "plum" },
  holidays: { icon: "place", tone: "blue" }, bank: { icon: "bank", tone: "jade" },
  aesthetics: { icon: "appearance", tone: "plum" }, fun: { icon: "music", tone: "coral" },
  social: { icon: "people", tone: "blue" }, legacy: { icon: "journal", tone: "gold" },
  assets: { icon: "assets", tone: "gold" },
};

export function useLifeActivity() {
  const { session, language, saving, updateSession } = useGame();
  const [picked, setPicked] = useState<LifeActivityOption[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const life = session.life;

  async function apply(id: string) {
    let outcome: string | null = null;
    const updated = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doLifeActivity(life, id, life.age);
      if (next === life) return current;
      const entry = next.history.at(-1);
      if (entry) outcome = familyActivityLine(entry, language, next)
        ?? activityMoment(entry, life.seed)?.[language] ?? entry.text[language];
      return { ...current, life: next };
    });
    if (updated && outcome !== null) {
      setPicked([]);
      setResult(outcome);
    }
  }

  return {
    result,
    open: setPicked,
    sheet: picked.length > 0 ? <LifeActivitySheet options={picked} saving={saving}
      onClose={() => setPicked([])} onChoose={id => { void apply(id); }} /> : null,
  };
}

function LifeActivitySheet({ options, saving, onClose, onChoose }: {
  options: LifeActivityOption[];
  saving: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
}) {
  const { language } = useGame();
  const t = (bg: string, en: string) => translation(language, bg, en);
  const single = options.length === 1;
  const first = options[0];
  const title = single ? first.label : first.branch?.label ?? first.label;
  const detail = single ? first.description : first.branch?.description;
  const paint = activityStyle[first.category];
  return <GameSheet {...paint} title={title[language]} saving={saving} closeLabel={t("Назад", "Back")}
    testID="life-activity-sheet" onClose={onClose}>
    {detail && <SheetText>{detail[language]}</SheetText>}
    {options.map(option => <SheetOption key={option.id} tone={paint.tone} testID={option.id} primary={single}
      label={single ? (option.confirm || option.cashDelta < 0 ? t("Потвърди", "Confirm") : t("Избери", "Choose")) : option.label[language]}
      detail={!single ? option.description[language] : undefined}
      note={option.blocked?.[language]} disabled={saving || Boolean(option.blocked)}
      amount={option.cashDelta === 0 ? undefined : {
        label: (option.cashDelta > 0 ? "+" : "−") + money(Math.abs(option.cashDelta), language), positive: option.cashDelta > 0,
      }} onPress={() => onChoose(option.id)} />)}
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
