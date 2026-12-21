import { findJob, jobGross } from "./employment.ts";
import type { GameState, Text } from "./engine.ts";
import { pathAmount } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import { schoolView } from "./school.ts";
import { specialOccupation } from "./specialCareers.ts";

export function pathReview(life: GameState, id: string): { title: Text; detail: Text; confirm: Text } | undefined {
  if (life.path && /^school\.final\.(bulgarian|second)$/.test(id)) {
    const exam = schoolView(life, life.path.school).actions.find(action => action.id === id);
    if (exam) return { title: exam.label, confirm: t("Яви се", "Sit the exam"),
      detail: t("Подготовката и текущият успех влияят на оценката. Резултатът от този изпит се записва за годината.",
        "Preparation and current grades affect your mark. This attempt records your result for the year.") };
  }
  const contract = life.path?.work.job;
  if (!contract) return;
  const current = specialOccupation(life, contract) ?? findJob(contract.city, contract.job)?.title;
  if (!current) return;
  if (id.startsWith("work.switch.")) {
    const next = findJob(life.city, id.slice("work.switch.".length));
    if (!next) return;
    const gross = jobGross(life, next);
    return { title: t("Смяна на работа", "Switch jobs"), confirm: t("Подпиши новия договор", "Sign the new contract"),
      detail: t(`„${current.bg}“ (${pathAmount(contract.gross, "bg")} брутно на месец) → „${next.title.bg}“ (${pathAmount(gross, "bg")} брутно на месец). В края на годината ще се отчете само новият договор.`,
        `${current.en} (${pathAmount(contract.gross, "en")} gross per month) → ${next.title.en} (${pathAmount(gross, "en")} gross per month). Only the new contract counts at year-end.`) };
  }
  if (id === "work.leave" || /^special\.(actor|athlete|politics)\.work\.leave$/.test(id)) return {
    title: t("Напускане", "Resign"), confirm: t("Потвърди напускането", "Confirm resignation"),
    detail: t(`Приключваш договора за „${current.bg}“ веднага. Натрупаният стаж се запазва. За този договор няма да се начислят заплата и стаж в края на годината.`,
      `You’ll end your contract as ${current.en} immediately. You keep the service you already earned. This contract will add no pay or service at year-end.`),
  };
}
