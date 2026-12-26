import { shownDecisionCash, type JournalDecision } from "../../src/journalDecisions.ts";
import type { Memory } from "../../src/engine.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { OutcomeDetails } from "./ActionOutcomeSheet";
import { ageLabel, money, translation } from "./ui";

const decisionStyle = {
  story: { icon: "journal", tone: "coral", scene: "town" },
  city: { icon: "place", tone: "jade", scene: "city" },
  wedding: { icon: "heart", tone: "gold", scene: "valley" },
  family: { icon: "people", tone: "plum", scene: "town" },
  childhood: { icon: "appearance", tone: "gold", scene: "valley" },
  work: { icon: "career", tone: "blue", scene: "city" },
  content: { icon: "journal", tone: "jade", scene: "town" },
} as const;

export function DecisionModal({ decision, age, language, saving, outcome, onClose, onChoose }: {
  decision: JournalDecision; age: number; language: Language; saving: boolean; outcome?: Memory;
  onClose?: () => void; onChoose: (id: string) => void;
}) {
  const t = (bg: string, en: string) => translation(language, bg, en);
  const work = decision.kind === "work";
  const paint = decisionStyle[decision.kind];
  const meta = [ageLabel(age, language), decision.context?.[language], decision.date?.[language]].filter(Boolean).join(" · ");

  return <GameSheet {...paint} title={(outcome?.title ?? decision.title)[language]}
    meta={outcome ? t("Резултат", "Outcome") : meta} saving={saving} onClose={onClose}
    closeLabel={outcome || decision.kind === "wedding" ? t("Затвори", "Close")
      : work ? t("Пропусни", "Skip") : t("Пропусни събитието", "Skip event")}
    closeID={outcome ? undefined : "dismiss-decision"} testID={outcome ? "decision-outcome" : work ? "work-decision" : "decision-dialog"}>
    {outcome && onClose ? <OutcomeDetails entry={outcome} note={outcome.text[language]} tone={paint.tone} {...{ language, onClose }} /> : <>
      <SheetText>{decision.body[language]}</SheetText>
      {decision.options.map(({ option, blocked, blockedReason }) => {
        const cash = shownDecisionCash(option, language);
        return <SheetOption key={option.id} tone={paint.tone} label={option.label[language]}
          testID={work ? option.id : "decision-" + option.id} disabled={blocked || saving} note={blockedReason?.[language]}
          amount={cash ? { label: (cash > 0 ? "+" : "") + money(cash, language), positive: cash > 0 } : undefined}
          onPress={() => onChoose(option.id)} />;
      })}
      {decision.options.length === 0 && <SheetText>{t("В момента няма достъпен вариант.", "No option is available right now.")}</SheetText>}
    </>}
  </GameSheet>;
}
