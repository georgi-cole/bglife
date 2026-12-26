import { findJob, jobGross } from "./employment.ts";
import type { GameState, Text } from "./engine.ts";
import { pathAmount } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import { schoolView } from "./school.ts";
import { specialOccupation } from "./specialCareers.ts";
import { netMonthly } from "./pathPolicy.ts";

export function pathReview(life: GameState, id: string): { title: Text; detail: Text; confirm: Text } | undefined {
  if (life.path && /^school\.final\.(bulgarian|second)$/.test(id)) {
    const exam = schoolView(life, life.path.school).actions.find(action => action.id === id);
    if (exam) return { title: exam.label, confirm: t("Яви се", "Sit the exam"),
      detail: t("Подготовката и текущият успех влияят на оценката. Резултатът от този изпит се записва за годината.",
        "Preparation and current grades affect your mark. This attempt records your result for the year.") };
  }
  const contract = life.path?.work.job;
  const offerId = /^work\.(accept|switch)\.(.+)$/.exec(id);
  if (offerId) {
    const offer = findJob(life.city, offerId[2]);
    if (offer) {
      const net = netMonthly(jobGross(life, offer));
      const term = offer.termMonths ? t(`Срочен договор: ${offer.termMonths} месеца.`, `Fixed term: ${offer.termMonths} months.`)
        : t("Безсрочен договор.", "Permanent contract.");
      const previous = offerId[1] === "switch" && contract ? findJob(contract.city, contract.job)?.title : undefined;
      const replacing = previous ? t(` ${previous.bg} → ${offer.title.bg}. Подписването прекратява настоящия ти договор. За годината се отчита новият договор.`,
        ` ${previous.en} → ${offer.title.en}. Signing ends your current contract. Only the new contract counts at year-end.`) : t("", "");
      return { title: offer.title, confirm: t("Подпиши договора", "Sign the contract"),
        detail: t(`${offer.employer.bg}. ${pathAmount(net, "bg")} нето на месец · ${offer.hours} ч. на ден. ${term.bg}${replacing.bg}`,
          `${offer.employer.en}. ${pathAmount(net, "en")} net per month · ${offer.hours} h/day. ${term.en}${replacing.en}`) };
    }
  }
  if (id === "work.raise" && contract) return {
    title: t("Поискай увеличение", "Ask for a raise"), confirm: t("Поискай увеличение", "Ask for a raise"),
    detail: t("При успешно договаряне заплатата се увеличава, а представянето намалява с 10 точки.",
      "If the raise is approved, your pay increases and your performance score drops by 10 points."),
  };
  if (!contract) return;
  const current = specialOccupation(life, contract) ?? findJob(contract.city, contract.job)?.title;
  if (!current) return;
  if (id === "work.leave" || /^special\.(actor|athlete|politics)\.work\.leave$/.test(id)) return {
    title: t("Напускане", "Resign"), confirm: t("Потвърди напускането", "Confirm resignation"),
    detail: t(`Приключваш договора за „${current.bg}“ веднага. Натрупаният стаж се запазва. За този договор няма да се начислят заплата и стаж в края на годината.`,
      `You’ll end your contract as ${current.en} immediately. You keep the service you already earned. This contract will add no pay or service at year-end.`),
  };
}
