import { pocketMoney, type City, type GameState, type Text } from "./engine.ts";
import { closeEmploymentYear, employmentIncome, findJob, insuranceView, startEmployment, workView, type EmploymentState } from "./employment.ts";
import { limit, type PathAction, type PathEvent } from "./pathActions.ts";
import { onMaternityLeave } from "./maternity.ts";
import { custodyTitle, inCustody, justiceRestriction } from "./justiceState.ts";
import { pathCities, pathMoney, pathText as t } from "./pathCatalog.ts";
import { politicalEmploymentBlock } from "./politicalOffice.ts";
import { activePoliticalOffice } from "./premiumPolitics.ts";
import { creatorReach } from "./premiumCreator.ts";
import { closeSchoolYear, moveSchool, schoolView, startSchool, type SchoolState } from "./school.ts";
import { closeUniversityYear, startUniversity, universityCosts, universityView, type UniversityState } from "./university.ts";
import { resolveWorkplaceAction } from "./workplace.ts";
import { workplaceTitle } from "./workplaceGrowth.ts";
import { resolveSpecialAction, settleSpecialYear, specialOccupation } from "./specialCareers.ts";
import type { SpecialProgress } from "./specialCareerTypes.ts";
import { householdPriceIndex } from "./householdPrices.ts";
import { householdCosts, paidHousing, pricedHousing } from "./householdBudget.ts";

export type LifePath = {
  school: SchoolState;
  university: UniversityState;
  work: EmploymentState;
  used: string[];
  special?: SpecialProgress;
};
export const isSchoolAge = (age: number) => age < 18;

export function startPath(s: GameState): LifePath {
  return { school: startSchool(s), university: startUniversity(s), work: startEmployment(s), used: [] };
}

export function studying(s: GameState) {
  const path = s.path;
  return path ? (path.school.grade !== null && !path.school.left) || Boolean(path.university.student && !path.university.student.paused)
    : s.career === "student";
}

export function hasSteadyIncome(s: GameState) {
  if (politicalEmploymentBlock(s) && activePoliticalOffice(s)) return true;
  if (!s.path) return s.career !== "student";
  const job = s.path.work.job;
  return Boolean(s.path.work.pension || (job && (job.monthsLeft ?? 12) >= 12));
}

export function premiumOccupation(s: GameState): Text | null {
  const path = s.path;
  if (!path || s.age < 7 || s.finished || inCustody(s) || onMaternityLeave(s)) return null;
  const mandate = activePoliticalOffice(s);
  if (mandate && (politicalEmploymentBlock(s) || !path.work.job)) return mandate;
  if (path.work.job || path.work.pension || studying(s)) return null;
  const male = s.avatar?.presentation === "male";
  if (s.premium?.actor?.contract) return t(male ? "Актьор" : "Актриса", "Actor");
  const creator = s.premium?.creator;
  if (s.age >= 18 && creator && (creator.ads || creatorReach(creator) >= 1500))
    return t("Създател на съдържание", "Content creator");
  if (s.age >= 18 && s.premium?.writer?.works.some(work => work.stage === "published"))
    return t(male ? "Писател" : "Писателка", "Writer");
  return null;
}

export function pathOccupation(s: GameState): Text | null {
  if (inCustody(s)) return custodyTitle(s);
  if (onMaternityLeave(s)) return t("В майчинство", "On maternity leave");
  const path = s.path;
  if (!path || s.age < 7) return null;
  const masculine = s.avatar?.presentation === "male";
  const premium = premiumOccupation(s);
  if (premium) return premium;
  if (path.work.job) {
    const contract = path.work.job;
    const job = findJob(contract.city, contract.job);
    return specialOccupation(s, contract) ?? (job ? workplaceTitle(job, contract) : t("На работа", "Employed"));
  }
  if (path.work.pension) return t(masculine ? "Пенсионер" : "Пенсионерка", "Pensioner");
  if (path.university.student && !path.university.student.paused) return t(masculine ? "Студент" : "Студентка", "University student");
  if (path.school.grade !== null && !path.school.left) return t(masculine ? "Ученик" : "Ученичка", "School student");
  const channel = path.special?.channel;
  if (s.age >= 18 && channel && !channel.paused && (channel.monetized || channel.followers >= 1500))
    return t("Създател на съдържание", "Content creator");
  return s.age < 18 ? t("Извън училище", "Out of school") : t("Без работа", "Between jobs");
}

export function pathActionBlock(s: GameState, action: Pick<PathAction<unknown>, "id" | "blocked" | "repeatable">) {
  if (s.finished) return t("Историята е приключила.", "This life has ended.");
  if (s.lifeSystems.reproduction.naming) return t("Първо запиши името на бебето.", "Name the new baby first.");
  const restriction = justiceRestriction(s);
  if (restriction) return restriction;
  if (!action.repeatable && s.path?.used.includes(action.id)) return t("Вече е направено тази година.", "Already done this year.");
  if (action.id.startsWith("special.") && onMaternityLeave(s))
    return t("Тази дейност е паузирана по време на майчинство.", "This activity is paused during maternity leave.");
  if (/^special\.(actor|athlete)\.(sign\.|work\.(?!leave$)|event\.)/.test(action.id)) {
    const block = politicalEmploymentBlock(s);
    if (block) return block;
  }
  return action.blocked;
}

export function resolvePathAction(s: GameState, id: string, replay = false) {
  const path = s.path;
  if (!path) return;
  function resolve<K extends keyof Pick<LifePath, "school" | "university" | "work">>(key: K, actions: PathAction<LifePath[K]>[]) {
    const action = actions.find(option => option.id === id);
    if (!action || pathActionBlock(s, action)) return;
    const { state, ...result } = action.run();
    return { ...result, state: { ...path!, [key]: state }, label: action.label };
  }
  if (id.startsWith("special.")) {
    const action = resolveSpecialAction(s, id);
    return action && !pathActionBlock(s, action) ? { ...action.run(), label: action.label } : undefined;
  }
  if (id.startsWith("school.")) return resolve("school", schoolView(s, path.school, replay).actions);
  if (id.startsWith("university.")) return resolve("university", universityView(s, path.university, path.school.diploma).actions);
  if (id.startsWith("workplace.")) {
    const action = resolveWorkplaceAction(s, id);
    return action ? resolve("work", [action]) : undefined;
  }
  if (id.startsWith("work.")) return resolve("work", workView(s, path.work, replay).actions);
  if (id.startsWith("insurance.")) return resolve("work", insuranceView(s, path.work).actions);

}

export function pathBudget(s: GameState, path: LifePath, localPrices = true) {
  const employment = employmentIncome(s, path.work);
  const study = universityCosts(path.university);
  const confined = inCustody(s);
  const pocket = confined ? 0 : pocketMoney(s);
  const special = confined ? undefined : settleSpecialYear(s, path);
  const specialPay = special ? special.independent.net + special.prize : 0;
  const dependent = s.age < 18 || (s.age < 20 && path.school.grade !== null && !path.school.left && s.housing === "home");
  const student = path.university.student && !path.university.student.paused;
  const retired = path.work.pension !== null && !path.work.job;
  const prices = localPrices && s.age >= 18;
  const basicCosts = confined || dependent ? 0 : Math.round(pathCities[s.city].essentials * 12 * (student ? .48 : retired ? .78 : 1)
    * (prices ? householdPriceIndex(s) : 1));
  const ownsLocalHome = s.lifeSystems.bank.ownsHome && (s.lifeSystems.bank.homeCity ?? "tryavna") === s.city;
  const regularHousing = dependent || (s.housing === "home" && (ownsLocalHome || confined)) ? 0
    : Math.round({ home: student ? 0 : pathMoney(1500), rumi: pathMoney(1800), shared: pathMoney(3600) }[s.housing] * (retired ? .80 : 1));
  const { housing: legacyHousing, essentials: essentialsDue, casualPay } = householdCosts(s, regularHousing, basicCosts);
  const localHousing = prices ? pricedHousing(s, dependent, confined) : undefined;
  const housingDue = localHousing ? localHousing.rent + localHousing.family + localHousing.utilities + localHousing.upkeep : legacyHousing;
  const pay = pocket + employment.wage + employment.maternity + employment.benefit + employment.pension + study.scholarship + specialPay + casualPay;
  const available = Math.max(0, s.cash + pay);
  const tuitionPaid = study.due <= available;
  const tuitionShortfall = Math.max(0, study.due - available);
  const tuition = tuitionPaid ? study.due : 0;
  const healthDue = employment.health + path.work.healthDebt;
  const health = Math.min(healthDue, available - tuition);
  const housing = Math.min(housingDue, available - tuition - health);
  const housingBreakdown = localHousing && paidHousing(localHousing, housing);
  const unpaidRent = s.lifeSystems.homeLease
    ? localHousing ? localHousing.rent - (housingBreakdown?.rent ?? 0) : housingDue - housing
    : 0;
  const essentials = Math.min(essentialsDue, available - tuition - health - housing);
  const net = pay - essentials - housing - tuition - health;
  return {
    ...employment, health, healthDue, special,
    pocket, scholarship: study.scholarship, casualPay, pay, tuition, tuitionPaid, tuitionShortfall, housing, essentials, housingDue, essentialsDue, housingBreakdown, unpaidRent, net,
    shortfall: limit(essentialsDue + housingDue - essentials - housing, 0, essentialsDue + housingDue),
  };
}

export function closePathYear(s: GameState, path: LifePath, budget: ReturnType<typeof pathBudget>, finished: boolean) {
  const school = inCustody(s) ? { school: path.school, events: [] }
    : s.age === 6 && !finished ? { school: startSchool({ ...s, age: 7 }), events: [] } : closeSchoolYear(s, path.school);
  const university = closeUniversityYear(s, path.university, path.school.diploma, budget.tuitionPaid);
  const employment = closeEmploymentYear(s, path.work);
  const special = budget.special;
  const events: PathEvent[] = [...school.events, ...university.events, ...employment.events, ...(special?.events ?? [])];
  if (budget.shortfall && (s.progressionFrom === undefined || !s.lifeSystems.householdBudget?.shortYears)) events.push({
    id: "living-costs-" + s.age, title: t("Тесен бюджет", "A tight budget"),
    note: t("Намали разходите, за да се вместиш в бюджета.", "You cut back to stay within your budget."),
  });
  if (budget.healthDue > budget.health) events.push({
    id: "health-contributions-" + s.age, title: t("Здравни вноски", "Health contributions"),
    note: t("Бюджетът не стигна за всички лични здравни вноски.", "You could not cover all personal health contributions."),
  });
  return {
    path: { ...path, school: school.school, university: university.university,
      work: { ...employment.work, healthDebt: budget.healthDue - budget.health }, used: [],
      ...(special && { special: special.progress }) },
    events,
  };
}

export function relocatePath(path: LifePath, city: City): LifePath {
  return { ...path, school: moveSchool(path.school, city), work: { ...path.work, applications: {} } };
}
