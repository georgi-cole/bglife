import { HOME_VALUE, houseListings, type HouseListing } from "./assetCatalog.ts";
import { isCity, type City } from "./cities.ts";
import type { GameState, Memory } from "./engine.ts";
import { startEmployment } from "./employment.ts";
import { netMonthly } from "./pathPolicy.ts";
import type { LifeAssets } from "./lifeAssets.ts";
import { MAX_AGE } from "./mortality.ts";

type Home = NonNullable<LifeAssets["home"]> & { city: City };
export type SuccessionAward = { cash: number; home?: Home };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function parseSuccessionAward(value: unknown, age: number): SuccessionAward | null {
  if (!record(value) || !integer(value.cash, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!("home" in value)) return { cash: value.cash };
  const home = value.home;
  if (!record(home) || !isCity(home.city) || !integer(home.paid, 1, Number.MAX_SAFE_INTEGER)
    || !integer(home.purchasedAt, -MAX_AGE, age)
    || ("servicedAt" in home && !integer(home.servicedAt, home.purchasedAt, age))
    || ("listing" in home && (typeof home.listing !== "string" || !Object.hasOwn(houseListings, home.listing)))
    || ("upgraded" in home && home.upgraded !== true)) return null;
  return { cash: value.cash, home: { city: home.city, paid: home.paid, purchasedAt: home.purchasedAt,
    ...(typeof home.servicedAt === "number" && { servicedAt: home.servicedAt }),
    ...(typeof home.listing === "string" && { listing: home.listing as HouseListing }),
    ...(home.upgraded === true && { upgraded: true as const }) } };
}

export function startingHeirSavings(life: GameState): number {
  const origin = life.succession;
  if (!origin || (!origin.career?.job && !origin.career?.retired)) return 0;
  const work = startEmployment({ ...life, age: origin.age, city: origin.city });
  if (!work.insuredMonths) return 0;
  const monthly = Math.round(work.incomeTotal / work.insuredMonths);
  // Contacts track employment but not spending. Estimate a modest reserve from recorded service.
  return Math.round(netMonthly(monthly) * Math.min(120, work.insuredMonths) * .08);
}

export function heirSavingsMemory(age: number, city: City, savings: number): Memory {
  return {
    age, city, id: "handoff-savings", kind: "event", witnesses: [], cashDelta: savings,
    title: { bg: "Лични спестявания", en: "Personal savings" },
    text: { bg: "Запазих спестяванията си от годините преди смяната на поколението.",
      en: "I kept the money I saved before taking over this life." },
  };
}

export function restoreHeirSavings(life: GameState): GameState {
  if (life.finished || !life.succession || life.succession.savings !== undefined
    || life.commands.some(command => command.kind === "handoff-savings")) return life;
  const savings = startingHeirSavings(life);
  if (!savings || !Number.isSafeInteger(life.cash + savings)) return life;
  return { ...life, cash: life.cash + savings,
    history: [...life.history, heirSavingsMemory(life.age, life.city, savings)],
    commands: [...life.commands, { age: life.age, kind: "handoff-savings" }],
  };
}

export function previousParentId(life: GameState) {
  const parent = life.succession?.from;
  if (!parent?.living || !parent.child) return;
  return life.succession?.relatives.find(relative =>
    (relative.id === "kin-mother" || relative.id === "kin-father") && relative.name.bg === parent.name.bg)?.id;
}

export function applySuccessionAward(life: GameState, award: SuccessionAward): GameState {
  const from = life.succession?.from;
  const parent = previousParentId(life);
  if (!from || !parent || !life.deceased[parent] || life.finished
    || life.commands.some(command => command.kind === "succession-estate")) return life;
  const { lifeSystems: { bank, assets } } = life;
  if ((!award.cash && !award.home) || !Number.isSafeInteger(life.cash + award.cash)
    || (award.home && bank.ownsHome)) return life;
  const { home, cash } = award;
  const holding = home && { paid: home.paid, purchasedAt: home.purchasedAt,
    ...(home.listing && { listing: home.listing }), ...(home.upgraded && { upgraded: true as const }),
    ...(home.servicedAt !== undefined && { servicedAt: home.servicedAt }) };
  return {
    ...life, cash: life.cash + cash,
    lifeSystems: holding && home ? { ...life.lifeSystems,
      bank: { ...bank, ownsHome: true, homeCity: home.city }, assets: { ...assets, home: holding },
    } : life.lifeSystems,
    history: [...life.history, { age: life.age, city: life.city, kind: "event", id: "parent-estate",
      witnesses: [], cashDelta: cash, title: { bg: "Наследство от родител", en: "Inheritance from a parent" },
      text: home
        ? { bg: "Получих жилището и полагащия ми се остатък от наследството.", en: "I received the home and the rest of my share of the estate." }
        : { bg: "Получих моя дял от наследството.", en: "I received my share of the estate." },
    }],
    commands: [...life.commands, { age: life.age, kind: "succession-estate", award }],
  };
}

export function homeFromEstate(parent: GameState, heir: GameState, share: number, value: number): Home | undefined {
  const { bank, assets } = parent.lifeSystems;
  if (!bank.ownsHome || heir.lifeSystems.bank.ownsHome || bank.mortgage || assets.home?.pledge
    || value <= 0 || value > share) return;
  const holding = assets.home ?? { paid: HOME_VALUE, purchasedAt: parent.age };
  const offset = heir.age - parent.age;
  return { paid: holding.paid, purchasedAt: holding.purchasedAt + offset, city: bank.homeCity ?? parent.city,
    ...(holding.listing && { listing: holding.listing }), ...(holding.upgraded && { upgraded: true as const }),
    ...(holding.servicedAt !== undefined && { servicedAt: holding.servicedAt + offset }) };
}
