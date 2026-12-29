import { openCityEvent } from "./cityLife.ts";
import { openChildhoodMoment } from "./childhoodEvents.ts";
import type { GameState, Text } from "./engine.ts";
import { hasCourtDecision, inCustody } from "./justiceState.ts";
import { conditionLabel, healthCareStatus, scheduledHealthReviews } from "./lifeHealth.ts";
import { pathBudget, pathOccupation } from "./lifePath.ts";
import { onMaternityLeave } from "./maternity.ts";
import { pathAmount } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import { activeLodging, budgetRecovery } from "./householdBudget.ts";
import { cities, inCityBg } from "./cities.ts";
import { premiumWork } from "./premiumCareers.ts";
import type { PremiumProduct } from "./premiumModel.ts";

export type GuidanceDestination = "education" | "vacancies" | "workplace" | "hospital" | "journal" | "justice" | "adoption" | "bank" | "housing";
type Guidance = { id: string; title: Text; detail: Text; destination: GuidanceDestination };

export function guidanceAction(destination: GuidanceDestination): Text {
  switch (destination) {
    case "education": return t("Към образование", "Open education");
    case "vacancies": return t("Към обявите", "Browse vacancies");
    case "workplace": return t("Към работата", "Open work");
    case "hospital": return t("Към болницата", "Open hospital");
    case "justice": return t("Виж делото", "Open case");
    case "adoption": return t("Към осиновяването", "Open adoption");
    case "journal": return t("Към дневника", "Open journal");
    case "bank": return t("Към бюджета", "Open budget options");
    case "housing": return t("Намери жилище", "Find a home");
  }
}

export function yearGuidance(life: GameState): Guidance[] {
  if (life.finished || inCustody(life)) return [];
  const entries: Guidance[] = [];
  const recovery = budgetRecovery(life);
  if (recovery) entries.push({ id: recovery.id, title: recovery.title, detail: recovery.body, destination: "bank" });
  const lodging = activeLodging(life);
  if (lodging) entries.push({ id: "temporary-lodging", destination: "bank",
    title: lodging.kind === "family" ? t("Живееш временно при близък", "Staying with family") : t("Живееш във временна стая", "Staying in temporary lodging"),
    detail: t(`По-ниски разходи до ${lodging.until} г.`, `Lower expenses until age ${lodging.until}.`) });
  const path = life.path;
  const school = path?.school;
  if (school && !school.left && !school.enrolled && (school.grade === 1 || school.grade === 8)) {
    entries.push({ id: "school-enrollment", destination: "education",
      title: school.grade === 1 ? t("Записване в първи клас", "First-grade enrollment") : t("Прием след седми клас", "Secondary school admissions"),
      detail: t("Виж училищата и условията за прием, преди да приключиш годината. Иначе ще продължиш в предложеното училище.",
        "Review schools and entry requirements before closing the year. Otherwise you’ll continue at the suggested school.") });
  }
  if (school && !school.left && school.grade === 12 && school.finals.filter(exam => exam.mark >= 3).length < 2) {
    entries.push({ id: "school-finals", destination: "education", title: t("Предстоят държавни изпити", "State exams ahead"),
      detail: t("Провери предметите и се подготви. За диплома са нужни успешно завършен 12. клас и два издържани изпита.",
        "Review your subjects and prepare. A diploma requires passing Grade 12 and both exams.") });
  }
  if (path?.university.student && !path.university.student.paused) {
    const { tuitionShortfall } = pathBudget(life, path);
    const unpaid = life.history.find(row => row.id === "tuition-" + (life.age - 1));
    const shortfall = t(`Според текущия бюджет не достигат ${pathAmount(tuitionShortfall, "bg")} за тази година.`,
      `Your current budget is ${pathAmount(tuitionShortfall, "en")} short for this year.`);
    if (unpaid) entries.push({ id: "unpaid-tuition", destination: "education", title: unpaid.title,
      detail: tuitionShortfall ? t(unpaid.text.bg + " " + shortfall.bg, unpaid.text.en + " " + shortfall.en) : unpaid.text });
    else if (tuitionShortfall) entries.push({ id: "tuition-shortfall", destination: "education", title: t("Не достигат средства за таксата", "Expected tuition shortfall"),
      detail: t(shortfall.bg + " Курсът ще се повтори без платена такса.",
        shortfall.en + " You'll repeat the year if tuition goes unpaid.") });
  }
  const work = path?.work;
  if (!onMaternityLeave(life) && work?.job && work.job.monthsLeft !== null && work.job.monthsLeft <= 12) {
    entries.push({ id: "contract-deadline", destination: "workplace", title: t("Договорът изтича тази година", "Your contract expires this year"),
      detail: work.job.special
        ? t("Виж какво можеш да завършиш по договора, преди да продължиш.", "See what you can finish under this contract before moving on.")
        : t("Прегледай работата си и запази пример за следващото кандидатстване.", "Review your work and save a sample for your next application.") });
  } else if (work?.separation?.age === life.age && work.separation.reason === "expiry") {
    entries.push({ id: "contract-ended", destination: "vacancies", title: t("Договорът ти изтече", "Your contract has ended"),
      detail: t("Виж свободните места или провери правото си на обезщетение в „Осигуряване“.",
        "Browse vacancies or check Social insurance for benefit eligibility.") });
  }
  return entries;
}

function calendarDecision(life: GameState): Guidance | undefined {
  if (life.finished) return;
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  if (naming || notice || pregnancy?.gestation) return;
  if (hasCourtDecision(life)) return { id: "court-decision", destination: "justice",
    title: t("Решение по делото", "Court decision"), detail: t("Виж вариантите по текущото дело.", "Review your options in the current case.") };
  const health = healthCareStatus(life);
  if (health?.attention) return {
    id: health.urgent ? "medical-emergency" : "medical-care", destination: "hospital", title: health.title, detail: health.detail,
  };
  if (inCustody(life)) return;
  if (life.lifeSystems.reproduction.adoption?.stage === "offer") return { id: "adoption-offer", destination: "adoption",
    title: t("Предложение за осиновяване", "Adoption match"), detail: t("Виж предложението, преди да продължиш.", "Review your match before moving on.") };
  const childhood = openChildhoodMoment(life);
  const opportunity = openCityEvent(life);
  const event = opportunity?.event;
  const consequential = event && (event.guest || event.milestone || event.id === "story" || event.id === "continuation");
  const decision = childhood?.entry ?? (consequential ? opportunity?.entry : undefined);
  if (decision) return {
    id: decision.id, destination: "journal", title: decision.title,
    detail: t("Изборът е в дневника за тази година.", "This choice is in the current year’s journal."),
  };
}

export function calendarGuidance(life: GameState) {
  const guidance = yearGuidance(life);
  const decision = calendarDecision(life);
  if (decision) guidance.unshift(decision);
  if (!life.finished) for (const review of scheduledHealthReviews(life)) guidance.push({
    id: "medical-review-scheduled-" + review.id, destination: "hospital", title: conditionLabel(review),
    detail: t(`Контролен преглед на ${review.care.due} г.`, `Follow-up at age ${review.care.due}.`),
  });
  return guidance;
}

export function journalGuidance(life: GameState, owned: readonly PremiumProduct[]): Guidance[] {
  if (life.finished || inCustody(life) || hasCourtDecision(life) || healthCareStatus(life)?.urgent) return [];
  const entries = yearGuidance(life);
  const moved = life.history.some(entry => entry.age === life.age && entry.movedTo === life.city);
  const { bank, homeLease } = life.lifeSystems;
  const ownsHere = bank.ownsHome && (bank.homeCity ?? "tryavna") === life.city;
  if (moved && !homeLease && !ownsHere && !activeLodging(life)) entries.unshift({
    id: "housing-after-move", destination: "housing", title: t("Жилище след преместването", "A home after the move"),
    detail: t(`Сравни депозит, наем и покупка ${inCityBg(life.city)}.`,
      `Compare deposits, rent and buying in ${cities[life.city].name.en}.`),
  });
  const work = life.path?.work;
  if (!onMaternityLeave(life) && (work?.job || premiumWork(life, owned).length)) {
    const deadline = entries.findIndex(entry => entry.destination === "workplace");
    const currentWork: Guidance = deadline === -1 ? {
      id: "current-work", destination: "workplace", title: t("Текуща работа", "Current work"),
      detail: pathOccupation(life) ?? t("Виж активните си ангажименти.", "See your active work."),
    } : entries.splice(deadline, 1)[0];
    entries.unshift(currentWork);
  } else if (work && !work.job && !work.pension && !onMaternityLeave(life)
    && (!life.path?.university.student || life.path.university.student.paused)) {
    const diploma = life.history.some(entry => entry.id.startsWith("school-diploma-") && entry.age >= life.age - 1);
    if ((moved || diploma) && !entries.some(entry => entry.destination === "vacancies")) entries.push({
      id: moved ? "work-after-move" : "work-after-school", destination: "vacancies",
      title: moved ? t("Работа в новия град", "Work in your new city") : t("Какво следва след дипломата?", "What comes after the diploma?"),
      detail: moved ? t("Виж обявите за новия град и изискванията за всяка позиция.", "See local vacancies and what each role requires.")
        : t("Разгледай обявите според подготовката си. От „Образование“ можеш да кандидатстваш и за университет.",
          "Browse jobs that fit your education. You can also apply to university from Education."),
    });
  }
  return entries;
}
