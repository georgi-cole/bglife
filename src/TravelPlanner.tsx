import React, { useState } from "react";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import type { GameState, LifeActivityOption } from "./engine.ts";
import type { Language } from "./session.ts";
import { planTripDetail, planTripLabel, travelStepView, type TravelStep } from "./travelPlannerFlow.ts";
import { Icon, money } from "./ui.tsx";

export function TravelPlanner({ life, language, onBook }: {
  life: GameState; language: Language; onBook: (option: LifeActivityOption) => void;
}) {
  const [step, setStep] = useState<TravelStep | null>(null);
  const view = step && travelStepView(life, step);
  return <>
    <button type="button" className="activity-category activity-holidays" data-testid="open-travel-planner"
      onClick={() => setStep({ kind: "style" })}>
      <span className="activity-category-icon"><Icon name="bag" /></span>
      <span className="activity-category-copy"><strong>{planTripLabel[language]}</strong><small>{planTripDetail[language]}</small></span>
      <Icon name="next" size={16} />
    </button>
    {view && <ChoiceSheet title={view.title[language]} className="activity-sheet" closeLabel={language === "bg" ? "Затвори" : "Close"}
      onClose={() => setStep(null)}>
      {view.detail && <p className="activity-description">{view.detail[language]}</p>}
      <ul className="activity-list heir-picker" role="list">
        {view.rows.map(row => <li className="activity-entry" key={row.id}>
          <button type="button" className="activity-card" data-testid={"travel-" + row.id} disabled={Boolean(row.blocked)}
            onClick={() => {
              if (row.next) setStep(row.next);
              else { setStep(null); onBook(row.option); }
            }}>
            <span className="activity-row-icon" data-tone="sage"><Icon name={step?.kind === "companion" ? "people" : "bag"} size={16} /></span>
            <span className="heir-picker-name">
              <strong>{row.label[language]}</strong>
              {(row.detail || row.blocked || row.price) && <small>{[
                row.price ? money(row.price, language) : "",
                row.detail?.[language], row.blocked?.[language],
              ].filter(Boolean).join(" · ")}</small>}
            </span>
            <Icon name="next" size={14} />
          </button>
        </li>)}
      </ul>
      {view.parent && <button className="secondary-button" type="button" onClick={() => setStep(view.parent ?? null)}>
        {language === "bg" ? "Назад" : "Back"}
      </button>}
    </ChoiceSheet>}
  </>;
}
