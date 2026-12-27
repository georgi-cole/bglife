import { useState } from "react";
import type { GameState, LifeActivityOption } from "../../src/engine.ts";
import type { Language } from "../../src/session.ts";
import { planTripDetail, planTripLabel, travelStepView, type TravelStep } from "../../src/travelPlannerFlow.ts";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { LifeMenuRow } from "./LifeMenuRow";
import { money } from "./ui";

export function TravelPlanner({ life, language, saving, onBook }: {
  life: GameState; language: Language; saving: boolean; onBook: (option: LifeActivityOption) => void;
}) {
  const [step, setStep] = useState<TravelStep | null>(null);
  const view = step && travelStepView(life, step);
  return <>
    <LifeMenuRow title={planTripLabel[language]} detail={planTripDetail[language]} icon="place" tone="blue"
      testID="open-travel-planner" disabled={saving} onPress={() => setStep({ kind: "style" })} />
    {view && <GameSheet title={view.title[language]} tone="blue" icon="place" saving={saving} testID="travel-planner"
      closeLabel={language === "bg" ? "Затвори" : "Close"} onClose={() => setStep(null)}>
      {view.detail && <SheetText>{view.detail[language]}</SheetText>}
      {view.rows.map(row => <SheetOption key={row.id} testID={"travel-" + row.id} tone="blue"
        icon={step?.kind === "companion" ? "people" : "place"} label={row.label[language]} detail={row.detail?.[language]}
        note={row.blocked?.[language]} disabled={saving || Boolean(row.blocked)}
        amount={row.price ? { label: money(row.price, language), positive: false } : undefined}
        onPress={() => {
          if (row.next) setStep(row.next);
          else { setStep(null); onBook(row.option); }
        }} />)}
      {view.parent && <SheetOption tone="blue" label={language === "bg" ? "Назад" : "Back"}
        onPress={() => setStep(view.parent ?? null)} disabled={saving} />}
    </GameSheet>}
  </>;
}
