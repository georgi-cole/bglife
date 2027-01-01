import { cityPaths, jobTypes } from "./cityPaths.ts";
import { listingPrice } from "./assetCatalog.ts";
import type { GameState, Text } from "./engine.ts";
import { familyRoll } from "./fertilityModel.ts";
import type { LifeActivityDefinition, LifeSystems, PartnerId } from "./lifeActivities.ts";
import { pathCities } from "./pathCatalog.ts";
import { isMatchId, personAge, personCity, personName } from "./peopleIdentity.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

type Regime = "community" | "separation" | "contract";
export type PartnerFinances = { savings: number; property: number };
export type MarriageFinances = {
  partner: PartnerId;
  regime: Regime;
  partnerMaritalProperty: number;
  joint?: { player: number; partner: number };
};

export const regimeNames: Record<Regime, Text> = {
  community: t("Режим на общност", "Community property"),
  separation: t("Режим на разделност", "Separate property"),
  contract: t("Брачен договор · 60/40", "Marriage contract · 60/40"),
};
export const weddingPlanBranch = {
  id: "wedding-plan", label: t("Сватба и предбрачен договор", "Wedding and prenuptial agreement"),
  description: t("Уговорете имуществения режим и изберете как да отбележите сватбата. По подразбиране общите придобивки са в режим на общност.",
    "Agree on how to hold marital property and choose how to celebrate. Community property is the default."),
};

export function weddingRegime(life: GameState) {
  const plan = life.lifeSystems.familyDrama?.marriagePlan;
  return regimeNames[plan && plan.partner === life.lifeSystems.family.partner ? plan.regime : "community"];
}

export function partnerPay(s: GameState, id: PartnerId): number {
  const life = s.lifeSystems.contacts?.lives[id];
  const age = personAge(s, id) ?? s.age;
  if (life?.work === "retired" || age >= 67) return 600_000;
  if (life?.work) return "contract" in life.work ? life.work.contract.monthlyGross * 12 : jobTypes[life.work.job].pay;
  if (age < 19 || life?.education === "university") return 0;
  if (life && familyRoll(s.seed, 0, "partner-jobless." + id) < .24) return 0;
  const jobs = cityPaths[personCity(s, id)].jobs;
  const job = jobs[Math.floor(familyRoll(s.seed, 0, "partner-job." + id) * jobs.length)];
  return jobTypes[job].pay;
}

export function partnerFinances(s: GameState, id: PartnerId): PartnerFinances {
  const accounted = s.lifeSystems.familyDrama?.partnerAccounts?.[id];
  if (accounted) return accounted;
  const income = partnerPay(s, id);
  const years = Math.max(0, (personAge(s, id) ?? s.age) - 19);
  const previousIncome = income || (years >= 8 ? 850_000 : 0);
  const saved = Math.round(previousIncome * Math.min(years, 24) * (.04 + familyRoll(s.seed, 0, "partner-thrift." + id) * .10));
  const background = isMatchId(id) ? s.lifeSystems.family.individuals?.[id]?.background : undefined;
  if (background) {
    const home = background.home === "owned" ? .62 : background.home === "inherited" ? .25 : 0;
    return { savings: Math.round(saved * .7),
      property: Math.round(listingPrice(background.origin, "studio") * home) + (background.car ? 250_000 : 0) };
  }
  return { savings: Math.round(saved * .7), property: saved - Math.round(saved * .7) };
}

export function partnerAccountsYear(s: GameState, systems: LifeSystems): LifeSystems {
  const drama = systems.familyDrama;
  const partner = systems.family.partner;
  if (!drama || !partner || s.deceased[partner]) return systems;
  const income = partnerPay(s, partner);
  const funds = partnerFinances(s, partner);
  const expenses = pathCities[personCity(s, partner)].essentials * 12 + 150_000;
  const saved = Math.round(Math.max(0, income - expenses) * .25);
  const marriage = currentMarriage(s);
  const property = Math.floor(saved * .35);
  const jointContribution = marriage?.joint ? Math.floor((saved - property) / 2) : 0;
  const nextMarriage = marriage && addJointFunds({ ...marriage,
    partnerMaritalProperty: marriage.partnerMaritalProperty + property }, 0, jointContribution);
  return { ...systems, familyDrama: { ...drama, marriage: nextMarriage,
    partnerAccounts: { ...drama.partnerAccounts, [partner]: {
      savings: funds.savings + saved - property - jointContribution, property: funds.property + property,
    } } } };
}

export function markMarriage(s: GameState, systems: LifeSystems): LifeSystems {
  const drama = systems.familyDrama;
  const partner = systems.family.partner;
  if (!drama || !partner) return systems;
  const plan = drama.marriagePlan;
  return { ...systems, familyDrama: { ...drama, marriagePlan: undefined, marriage: {
    partner, regime: plan?.partner === partner ? plan.regime : "community", partnerMaritalProperty: 0,
  } } };
}

export function currentMarriage(s: GameState): MarriageFinances | undefined {
  const { family, familyDrama } = s.lifeSystems;
  if (!familyDrama || family.stage !== "married" || !family.partner || s.deceased[family.partner]) return;
  return familyDrama.marriage ?? { partner: family.partner, regime: "community", partnerMaritalProperty: 0 };
}

export const playerShare = (regime: Regime) => regime === "contract" ? .6 : .5;

export function playerJointShare(marriage: MarriageFinances | undefined) {
  return marriage?.joint?.player ?? 0;
}

function addJointFunds(marriage: MarriageFinances, fromPlayer: number, fromPartner: number): MarriageFinances {
  if (!marriage.joint) return marriage;
  const total = fromPlayer + fromPartner;
  const owned = marriage.regime === "separation" ? fromPlayer : Math.round(total * playerShare(marriage.regime));
  return { ...marriage, joint: { player: marriage.joint.player + owned, partner: marriage.joint.partner + total - owned } };
}

export function payPropertySettlement(systems: LifeSystems, payment: number): LifeSystems {
  const drama = systems.familyDrama;
  if (!drama || payment <= 0) return systems;
  const settlementTo = { ...drama.settlementTo };
  const accounts = { ...drama.partnerAccounts };
  for (const id of Object.keys(settlementTo) as PartnerId[]) {
    const due = settlementTo[id] ?? 0;
    const paid = Math.min(due, payment);
    const funds = accounts[id];
    if (funds && paid) accounts[id] = { ...funds, savings: funds.savings + paid };
    if (paid === due) delete settlementTo[id];
    else settlementTo[id] = due - paid;
    payment -= paid;
    if (payment === 0) break;
  }
  return { ...systems, familyDrama: { ...drama, settlementTo, partnerAccounts: accounts } };
}

const formatter = {
  bg: new Intl.NumberFormat("bg-BG", { style: "currency", currency: "EUR", maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 2 }),
};
export const familyMoney = (cents: number, language: keyof Text) => formatter[language].format(cents / 100);

export function marriageSummary(s: GameState): Text | null {
  const marriage = currentMarriage(s);
  if (!marriage) return null;
  const { partner, joint } = marriage;
  const funds = partnerFinances(s, partner);
  const name = personName(s, partner);
  const savings = funds.savings + funds.property;
  return t(regimeNames[marriage.regime].bg + " · Лично имущество на " + name.bg + ": " + familyMoney(savings, "bg")
    + (joint ? " · Обща сметка: " + familyMoney(joint.player + joint.partner, "bg") : ""),
    regimeNames[marriage.regime].en + " · " + name.en + "’s holdings: " + familyMoney(savings, "en")
    + (joint ? " · Joint account: " + familyMoney(joint.player + joint.partner, "en") : ""));
}

const initialDeposit = 20_000;
function setMarriage(s: GameState, marriage: MarriageFinances): LifeSystems {
  return { ...s.lifeSystems, familyDrama: { ...s.lifeSystems.familyDrama!, marriage } };
}

export const marriageActivities: LifeActivityDefinition[] = [
  ...(["community", "separation", "contract"] as const).map((regime): LifeActivityDefinition => ({
    id: "family.marriage-" + regime, category: "family", minAge: 18, confirm: true, repeatable: true, exclusive: "marriage-regime",
    branch: weddingPlanBranch,
    label: regime === "contract" ? t("Сключи предбрачен договор", "Sign a prenuptial agreement") : regimeNames[regime],
    historyTitle: regime === "contract" ? t("Сключи предбрачен договор", "Sign a prenuptial agreement") : regimeNames[regime],
    description: regime === "contract"
      ? t("Уговорете дял 60% за теб и 40% за партньора ти за общите придобивки. Запазвате предбрачното си имущество.",
        "Agree on a 60% share for you and 40% for your partner on joint acquisitions. You both keep premarital property.")
      : regime === "separation" ? t("Всеки запазва правата върху собствените си придобивки.", "You each retain your own acquisitions.")
        : t("Общите придобивки по време на брака се поделят поравно при развод.", "Share qualifying marital acquisitions equally on divorce."),
    result: regimeNames[regime],
    visible: s => Boolean(s.lifeSystems.familyDrama && s.lifeSystems.family.stage === "engaged"
      && s.lifeSystems.familyDrama.marriagePlan?.regime !== regime),
    requires: s => regime === "contract" && s.lifeSystems.family.bond < 72
      ? t("Партньорът ти има нужда от повече доверие, за да приеме тези условия.", "Your partner needs more trust to accept these terms.") : null,
    update: s => ({ ...s.lifeSystems, familyDrama: { ...s.lifeSystems.familyDrama!,
      marriagePlan: { partner: s.lifeSystems.family.partner!, regime } } }),
  })),
  {
    id: "family.joint-open", category: "family", minAge: 18, confirm: true, cost: initialDeposit,
    label: t("Открийте обща сметка", "Open a joint account"),
    description: t("Внеси €200. Партньорът ти внася до €200 от наличните си спестявания и може да добавя пари всяка година.",
      "Deposit €200. Your spouse matches up to €200 from available savings and can add to the account each year."),
    result: t("Открихте обща сметка за домакинството.", "You opened a joint account for the household."),
    visible: s => { const marriage = currentMarriage(s); return Boolean(marriage && !marriage.joint); },
    update: s => {
      const marriage = currentMarriage(s)!;
      const funds = partnerFinances(s, marriage.partner);
      const match = Math.min(initialDeposit, funds.savings);
      const systems = setMarriage(s, addJointFunds({ ...marriage, joint: { player: 0, partner: 0 } }, initialDeposit, match));
      const drama = systems.familyDrama!;
      return { ...systems, familyDrama: { ...drama, partnerAccounts: { ...drama.partnerAccounts,
        [marriage.partner]: { ...funds, savings: funds.savings - match } } } };
    },
  }, {
    id: "family.joint-deposit", category: "family", minAge: 18, cost: initialDeposit,
    label: t("Внеси €200 в общата сметка", "Deposit €200 into the joint account"),
    description: t("Прехвърли пари от портфейла си.", "Transfer money from your wallet."),
    result: t("Добави €200 в общата сметка.", "You added €200 to the joint account."),
    visible: s => Boolean(currentMarriage(s)?.joint),
    update: s => {
      const marriage = currentMarriage(s)!;
      return setMarriage(s, addJointFunds(marriage, initialDeposit, 0));
    },
  }, {
    id: "family.joint-withdraw", category: "family", minAge: 18, confirm: true,
    label: t("Изтегли от общата сметка", "Withdraw from the joint account"),
    description: t("Прехвърли до €200 от твоя дял в портфейла си.", "Move up to €200 of your share to your wallet."),
    result: t("Прехвърли пари от общата сметка в портфейла си.", "You transferred money from the joint account to your wallet."),
    visible: s => playerJointShare(currentMarriage(s)) > 0,
    walletDelta: s => Math.min(initialDeposit, playerJointShare(currentMarriage(s))),
    update: s => {
      const marriage = currentMarriage(s)!;
      const joint = marriage.joint!;
      const debit = Math.min(initialDeposit, joint.player);
      return setMarriage(s, { ...marriage, joint: { ...joint, player: joint.player - debit } });
    },
  },
];
