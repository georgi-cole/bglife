import { cityRent, householdPriceIndex, rentAtMarket } from "./householdPrices.ts";
import { relativesOf } from "./birthFamily.ts";
import type { City, GameState, Memory } from "./engine.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { personCity, personRelationship } from "./peopleIdentity.ts";
import { inCustody } from "./justiceState.ts";
import { onMaternityLeave } from "./maternity.ts";
import { pathAmount } from "./pathActions.ts";
import { pathCities, pathText as t } from "./pathCatalog.ts";
import { netMonthly } from "./pathPolicy.ts";
import type { LifePrompt } from "./companions.ts";

export type HouseholdBudget = {
  shortYears: number;
  lodging?: { kind: "family" | "community"; city: City; until: number };
};

const recoveryId = "budget-recovery";
const lodgingActions = ["budget.family", "budget.community"];
const shiftsId = "budget.shifts";
const shortYears = (life: GameState) => life.lifeSystems.householdBudget?.shortYears ?? 0;
const shiftPay = (life: GameState) => 3 * netMonthly(pathCities[life.city].benchmark);

function eligible(life: GameState): boolean {
  return life.progressionFrom !== undefined && Boolean(life.path) && life.age >= 19 && !inCustody(life) && !life.finished;
}

function canTakeShifts(life: GameState): boolean {
  return eligible(life) && !life.path?.work.job && !life.path?.work.benefit && !life.path?.work.pension
    && !onMaternityLeave(life) && life.lifeSystems.medicalIssue !== "urgent";
}

function localFamily(life: GameState) {
  return relativesOf(life).find(person => ["mother", "father", "sibling", "grandfather", "grandmother", "aunt", "uncle", "maternal-uncle"].includes(person.role)
    && !life.deceased[person.id] && life.age + person.ageAtBirth >= 18 && personCity(life, person.id) === life.city
    && (personRelationship(life, person.id) ?? 0) >= 55);
}

export function activeLodging(life: GameState) {
  const lodging = life.lifeSystems.householdBudget?.lodging;
  return lodging && lodging.city === life.city && life.age < lodging.until ? lodging : undefined;
}

function ownsLocalHome(life: GameState) {
  const { bank } = life.lifeSystems;
  return bank.ownsHome && (bank.homeCity ?? "tryavna") === life.city;
}

export function householdCosts(life: GameState, housing: number, essentials: number) {
  const lodging = activeLodging(life);
  return {
    housing: life.lifeSystems.homeLease ? life.lifeSystems.homeLease.monthly * 12
      : lodging?.kind === "family" ? Math.round(housing * .35) : lodging?.kind === "community" ? 0 : housing,
    essentials: lodging ? Math.round(essentials * (lodging.kind === "family" ? .75 : .68)) : essentials,
    casualPay: canTakeShifts(life) && life.usedActions.includes(shiftsId) ? shiftPay(life) : 0,
  };
}

export type HousingCost = {
  kind: "family" | "lease" | "room" | "owned" | "shelter";
  rent: number;
  family: number;
  utilities: number;
  upkeep: number;
};

export function pricedHousing(life: GameState, dependent: boolean, confined: boolean): HousingCost {
  const cost: HousingCost = { kind: "family", rent: 0, family: 0, utilities: 0, upkeep: 0 };
  if (confined) return { ...cost, kind: "shelter" };
  const lease = life.lifeSystems.homeLease;
  if (dependent && !lease) return cost;
  const lodging = activeLodging(life);
  const localCaregiver = relativesOf(life).some(relative =>
    (relative.household || relative.role === "mother" || relative.role === "father")
    && !life.deceased[relative.id] && personCity(life, relative.id) === life.city);
  const index = householdPriceIndex(life);
  const reference = cityRent(life.city);
  const bills = Math.round((7_500 + reference * .085) * 12 * index);
  if (lease) return {
    ...cost, kind: "lease", rent: lease.monthly * 12,
    utilities: Math.round(bills * (lease.offer === "room" ? .48 : lease.offer === "studio" ? .8 : 1)),
  };
  if (ownsLocalHome(life)) return { ...cost, kind: "owned", utilities: bills, upkeep: Math.round((2_000 + reference * .12) * 12 * index) };
  if (lodging?.kind === "community") return { ...cost, kind: "shelter" };
  if (lodging?.kind === "family" || life.housing === "rumi" || (life.housing === "home" && localCaregiver)) {
    return { ...cost, family: Math.round(reference * .17 * 12 * index), utilities: Math.round(bills * .42) };
  }
  return { ...cost, kind: "room", rent: rentAtMarket(life, life.city, .48) * 12, utilities: Math.round(bills * .48) };
}

export function paidHousing(cost: HousingCost, amount: number): HousingCost {
  const rent = Math.min(amount, cost.rent);
  const family = Math.min(amount - rent, cost.family);
  const utilities = Math.min(amount - rent - family, cost.utilities);
  return { ...cost, rent, family, utilities, upkeep: amount - rent - family - utilities };
}

export function budgetRecovery(life: GameState): LifePrompt | null {
  if (!eligible(life) || shortYears(life) < 2) return null;
  const lodging = activeLodging(life);
  const choices = [
    ...(canTakeShifts(life) && !life.usedActions.includes(shiftsId) ? [shiftsId] : []),
    ...(!lodging && !ownsLocalHome(life) && !life.lifeSystems.homeLease
      ? [...(localFamily(life) ? [lodgingActions[0]] : []), lodgingActions[1]] : []),
  ];
  return choices.length ? {
    id: recoveryId, choices, title: t("Как ще покрия разходите?", "How will I cover the bills?"),
    body: t("За втора поредна година парите не стигнаха за основните разходи. Уговорка за квартира или временен доход може да ти даде време да стъпиш на крака.",
      "Money fell short of the basics in consecutive years. A temporary place to stay or some shifts could give you time to get back on your feet."),
  } : null;
}

export function budgetActivities(life: GameState): LifeActivityDefinition[] {
  const recovery = budgetRecovery(life);
  if (!recovery) return [];
  const family = localFamily(life)?.name;
  const definitions: LifeActivityDefinition[] = [
    { id: shiftsId, category: "bank", minAge: 19, label: t("Уговори временни смени", "Arrange temporary shifts"),
      description: t(`Ще получиш ${pathAmount(shiftPay(life), "bg")} при годишната равносметка, ако останеш без друг договор.`,
        `You’ll earn ${pathAmount(shiftPay(life), "en")} at the end of the year if you’re still between contracts.`),
      result: t("Намерих временни смени. Плащането влиза в бюджета за тази година.", "I found temporary shifts. The pay goes into this year’s budget.") },
    ...lodgingActions.map((id): LifeActivityDefinition => {
      const kind = id === lodgingActions[0] ? "family" : "community";
      const withFamily = kind === "family";
      return {
        id, category: "bank", minAge: 19,
        label: withFamily ? t(`Поискай помощ от ${family?.bg}`, `Ask ${family?.en} for help`)
          : t("Приеми временна стая", "Accept temporary lodging"),
        description: t("Разходите ти за храна и подслон намаляват за две години.", "Food and housing expenses fall for two years."),
        result: withFamily ? t("Уговорихме се да живея при близък за две години и да участвам в сметките според възможностите си.",
          "We agreed I could stay with family for two years and chip in what I can.")
          : t("Получих стая за две години. Общата кухня и споделените сметки облекчиха бюджета.",
            "I got a room for two years. A shared kitchen and bills took pressure off my budget."),
        update: state => ({ ...state.lifeSystems, householdBudget: { shortYears: shortYears(state),
          lodging: { kind, city: state.city, until: state.age + 2 } } }),
      };
    }),
  ];
  return definitions.filter(definition => recovery.choices.includes(definition.id));
}

export function closeHouseholdYear(life: GameState, prior: GameState, shortfall: number): GameState {
  if (!eligible(life)) return life;
  const years = shortfall ? shortYears(prior) + 1 : 0;
  const lodging = activeLodging(life);
  if (!years && !lodging && !prior.lifeSystems.householdBudget) return life;
  let next: GameState = { ...life, lifeSystems: { ...life.lifeSystems, householdBudget: { shortYears: years, ...(lodging && { lodging }) } } };
  const atRisk = years >= 3 && !lodging && !ownsLocalHome(life) && !life.lifeSystems.homeLease
    && !prior.usedActions.includes(shiftsId);
  const opening = years === 2 ? budgetRecovery(next) : null;
  function record(id: string, title: Memory["title"], text: Memory["text"]) {
    next = { ...next, history: [...next.history, { id, title, text, age: life.age, city: life.city, kind: "event", cashDelta: 0, witnesses: [] }] };
  }
  if (atRisk) {
    next.lifeSystems.householdBudget = { shortYears: 0, lodging: { kind: "community", city: life.city, until: life.age + 2 } };
    record("budget-emergency-lodging", t("Временно настаняване", "Temporary lodging"),
      t("След поредната година без пари за сметките се преместих в стая с обща кухня за две години.",
        "After another year of falling behind on bills, I moved into a room with a shared kitchen for two years."));
  } else if (opening) record(opening.id, opening.title, opening.body);
  if (activeLodging(prior) && !activeLodging(next)) record("budget-lodging-ended", t("Уговорката за стаята приключи", "Temporary lodging ended"),
    t("Двугодишната уговорка приключи. От тази година отново покривам обичайните си разходи.",
      "The two-year arrangement ended. My regular expenses resume this year."));
  return next;
}
