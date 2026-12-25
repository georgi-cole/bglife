import { useLayoutEffect, useRef } from "react";
import { shownDecisionCash, type JournalDecision } from "./journalDecisions.ts";
import type { Language } from "./session.ts";
import { Icon, ageLabel, copy, money } from "./ui.tsx";
import "./decision-dialog.css";

export function DecisionDialog({ decision, age, l, onClose, onChoose }: {
  decision: JournalDecision; age?: number; l: Language; onClose?: () => void; onChoose: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const local = decision.kind === "city" || decision.kind === "childhood";
  const work = decision.kind === "work";
  const testId = work ? "work-decision" : "decision-dialog";
  const skipLabel = decision.kind === "wedding" ? copy(l, "Затвори", "Close")
    : work ? copy(l, "Пропусни", "Skip") : copy(l, "Пропусни събитието", "Skip event");

  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    panel.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => { if (panel.open) panel.close(); };
  }, []);

  return <dialog ref={dialog} className="decision-dialog" data-kind={decision.kind} data-testid={testId}
    aria-labelledby="scene-heading" aria-describedby="decision-situation"
    onCancel={event => { event.preventDefault(); onClose?.(); }}>
    <header className="decision-head">
      <span className="decision-emblem"><Icon name={work ? "bag" : local ? "pin" : "sparkle"} size={19}/></span>
      <span className="decision-context">
        <span className="decision-age">{[age === undefined ? undefined : ageLabel(age, l), decision.context?.[l]].filter(Boolean).join(" · ")}</span>
        {decision.date && <span className="decision-date">{decision.date[l]}</span>}
      </span>
      {onClose && <button className="decision-close" type="button" aria-label={skipLabel} title={skipLabel} onClick={onClose}>
        <Icon name="close" size={19}/>
      </button>}
    </header>
    <h2 id="scene-heading" tabIndex={-1} ref={heading}>{decision.title[l]}</h2>
    <p id="decision-situation">{decision.body[l]}</p>
    <div className="decision-options">
      {decision.options.map(({option, blocked, blockedReason}) => {
        const cash = shownDecisionCash(option, l);
        return <button type="button" className="decision-option" data-choice={work ? undefined : option.id} data-work-choice={work ? option.id : undefined} key={option.id}
          disabled={blocked} onClick={() => onChoose(option.id)}>
          <span className="decision-option-label">
            <strong>{option.label[l]}</strong>
            {blockedReason && <small>{blockedReason[l]}</small>}
          </span>
          {cash !== 0 && <span className={cash > 0 ? "cash-in" : "cash-out"}>{cash > 0 ? "+" : ""}{money(cash, l)}</span>}
          <span className="decision-arrow"><Icon name="next" size={16}/></span>
        </button>;
      })}
      {!decision.options.length && <p>{copy(l, "В момента няма достъпен вариант.", "No option is available right now.")}</p>}
    </div>
  </dialog>;
}
