import { DecisionDialog } from "./DecisionDialog.tsx";
import { careerJournalDecision } from "./journalDecisions.ts";
import type { Language } from "./session.ts";
import type { CareerDecision } from "./specialCareers.ts";

export function WorkDecisionDialog({ decision, l, onChoose }: {
  decision: CareerDecision;
  l: Language;
  onChoose: (id: string) => void;
}) {
  const dismiss = decision.dismiss;
  return <DecisionDialog decision={careerJournalDecision(decision)} l={l} onChoose={onChoose}
    onClose={dismiss ? () => onChoose(dismiss) : undefined}/>;
}
