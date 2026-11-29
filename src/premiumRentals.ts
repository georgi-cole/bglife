import { cities } from "./cities.ts";
import { netMonthly } from "./pathPolicy.ts";
import type { GameState, Text } from "./engine.ts";
import { hasSteadyIncome } from "./lifePath.ts";
import { lifeDraw } from "./mortality.ts";
import type { PremiumAction, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const money = (euros: number) => euros * 100;
const displayMoney = (cents: number, language: "bg" | "en") =>
  new Intl.NumberFormat(language === "bg" ? "bg-BG" : "en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 2 }).format(cents / 100);

const markets = {
  sofia: { price: 118_000, rent: 660, fees: 620, demand: .96, variation: .016, growth: .032, repair: 1_650,
    profile: t("Силен пазар и по-скъпа поддръжка.", "Strong demand and higher running costs.") },
  plovdiv: { price: 68_000, rent: 415, fees: 405, demand: .9, variation: .022, growth: .024, repair: 980,
    profile: t("Добър баланс между цена, наем и търсене.", "A balance of purchase cost, rent and demand.") },
  varna: { price: 81_000, rent: 510, fees: 490, demand: .84, variation: .11, growth: .03, repair: 1_270,
    profile: t("Сезонното търсене прави дохода по-неравномерен.", "Seasonal demand makes income less even.") },
  tryavna: { price: 32_000, rent: 205, fees: 230, demand: .76, variation: .047, growth: .011, repair: 620,
    profile: t("По-нисък вход и по-дълго чакане между договорите.", "Lower purchase costs and longer waits between leases.") },
} as const;

type MarketId = keyof typeof markets;
const marketIds = Object.keys(markets) as MarketId[];

const tenants = {
  stable: { duration: 3, rate: .92, risk: .08, title: t("Дългосрочен наемател", "Long-term tenant") },
  flexible: { duration: 1, rate: 1.17, risk: .24, title: t("Наемател за една година", "One-year tenant") },
} as const;

type TenantId = keyof typeof tenants;
type Lease = {
  tenant: TenantId;
  annualRent: number;
  deposit: number;
  endsAt: number;
  arrears: number;
  noticeAt?: number;
  planAt?: number;
};
type Property = {
  id: number;
  market: MarketId;
  boughtAt: number;
  value: number;
  condition: number;
  mortgage: number;
  installment: number;
  operatingDebt: number;
  listedAt?: number;
  servicedAt?: number;
  lease?: Lease;
};

export type RentalState = {
  properties: readonly Property[];
  nextId: number;
  netToDate: number;
  lastYear?: { age: number; rentalIncome: number; operatingPaid: number; mortgagePaid: number; net: number };
  estateDebt?: number;
};

const initial = (): RentalState => ({ properties: [], nextId: 1, netToDate: 0 });
const mortgageRate = .045;
const loanYears = 20;
const maxProperties = 3;
const noCash = t("Няма достатъчно пари в сметката на героя.", "Your character has insufficient funds.");

function offer(market: MarketId, financed: boolean) {
  const price = money(markets[market].price);
  const down = financed ? Math.ceil(price * .30) : price;
  const mortgage = price - down;
  const installment = Math.ceil(mortgage * mortgageRate / (1 - (1 + mortgageRate) ** -loanYears));
  return { price, cashNeeded: down + Math.ceil(price * .025), mortgage, installment };
}

function saleProceeds(property: Property) {
  const quality = .7 + property.condition * .003;
  return Math.floor(property.value * quality * (property.lease ? .96 : 1) * .96);
}

function purchasesBlocked(life: GameState, state: RentalState, market: MarketId, financed: boolean): Text | undefined {
  const { cashNeeded, installment } = offer(market, financed);
  if (state.properties.length >= maxProperties) return t("Портфолиото има място за три жилища.", "The portfolio holds up to three homes.");
  if (life.cash < cashNeeded) return noCash;
  if (!financed) return;
  if (life.age < 21 || !life.lifeSystems.bank.accountOpen || !hasSteadyIncome(life)) {
    return t("За ипотека в играта ти трябват 21 г., банкова сметка и стабилен доход.", "A mortgage requires age 21, a bank account, and steady income.");
  }
  const work = life.path?.work;
  const annualIncome = (work?.job ? netMonthly(work.job.gross) * 12 : (work?.pension?.monthly ?? 0) * 12);
  const rentCapacity = state.properties.reduce((sum, home) => sum + Math.floor((home.lease?.annualRent ?? 0) * .5), 0);
  const totalInstallments = state.properties.reduce((sum, home) => sum + home.installment, installment);
  if (totalInstallments > Math.max(0, Math.floor(annualIncome * .42) + rentCapacity)
      || life.cash - cashNeeded < installment) {
    return t("Банката иска покритие на вноските и резерв за една година.", "The bank requires coverage for the payments and a full year's reserve.");
  }
}

const labelProperty = (property: Property, language: "bg" | "en") =>
  cities[property.market].name[language] + " #" + property.id;

function resultingState(state: RentalState, properties: readonly Property[], cashDelta = 0): RentalState {
  return { ...state, properties, netToDate: state.netToDate + cashDelta };
}

type RentalAction = { action: PremiumAction; run: () => PremiumUpdate<RentalState> };

function rentalActions(life: GameState, state: RentalState, commerceBlocked?: Text): RentalAction[] {
  if (life.finished || life.age < 18) return [];
  const actions: RentalAction[] = [];
  function add(id: string, label: Text, detail: Text, disabled: Text | undefined, run: RentalAction["run"]) {
    actions.push({ action: { id, label, detail, ...(disabled ? { disabled } : {}) }, run });
  }
  for (const market of marketIds) {
    for (const financed of [false, true]) {
      const { price, cashNeeded, mortgage, installment } = offer(market, financed);
      const end = financed ? "mortgage" : "cash";
      add("rentals.buy." + market + "." + end,
        t(cities[market].name.bg + (financed ? " · Купи с ипотека" : " · Купи в брой"),
          cities[market].name.en + (financed ? " · Buy with a mortgage" : " · Buy outright")),
        t("Първоначално " + displayMoney(cashNeeded, "bg") + (financed ? " · Вноска " + displayMoney(installment, "bg") + "/г." : "") + " · " + markets[market].profile.bg,
          "Up front " + displayMoney(cashNeeded, "en") + (financed ? " · Payment " + displayMoney(installment, "en") + "/year" : "") + " · " + markets[market].profile.en),
        commerceBlocked ?? purchasesBlocked(life, state, market, financed), () => {
          const property = { id: state.nextId, market, boughtAt: life.age, value: price, condition: 82, mortgage, installment, operatingDebt: 0 };
          return { state: { ...resultingState(state, [...state.properties, property], -cashNeeded), nextId: state.nextId + 1 }, cashDelta: -cashNeeded,
            text: t("Купи инвестиционно жилище в " + labelProperty(property, "bg") + ".", "You bought an investment home in " + labelProperty(property, "en") + ".") };
        });
    }
  }

  for (const property of state.properties) {
    const { id, condition, lease } = property;
    const market = markets[property.market];
    const bg = labelProperty(property, "bg"), en = labelProperty(property, "en");
    const update = (changes: Partial<Property>, text: Text, cashDelta = 0): PremiumUpdate<RentalState> => ({
      state: resultingState(state, state.properties.map(item => item.id === id ? { ...property, ...changes } : item), cashDelta),
      ...(cashDelta ? { cashDelta } : {}), text,
    });
    if (!lease && property.listedAt === undefined) {
      add("rentals.list." + id, t(bg + " · Пусни обява", en + " · List the home"),
        t("Посочи жилището на кандидатите. След обявата избираш договор.", "Invite applications and then select a lease."),
        commerceBlocked ?? (condition < 40 ? t("Първо жилището има нужда от ремонт.", "Repair the property before listing it.") : undefined),
        () => update({ listedAt: life.age }, t("Пусна обява за " + bg + ".", "You listed " + en + ".")));
    }

    if (!lease && property.listedAt !== undefined) {
      for (const tenant of ["stable", "flexible"] as const) {
        const candidate = tenants[tenant];
        const month = Math.round(money(market.rent) * candidate.rate * (.72 + condition * .0028));
        const annualRent = month * 12;
        add("rentals.lease." + id + "." + tenant, t(bg + " · " + candidate.title.bg, en + " · " + candidate.title.en),
          t(displayMoney(month, "bg") + "/мес. · Срок " + candidate.duration + " г. · Депозит един месечен наем.",
            displayMoney(month, "en") + "/month · " + candidate.duration + "-year lease · One month's deposit."), commerceBlocked,
          () => update({ lease: { tenant, annualRent, deposit: month, endsAt: life.age + candidate.duration, arrears: 0 }, listedAt: undefined },
            t("Подписа договор за " + bg + ". Депозитът остава отделен от дохода.", "You signed the lease for " + en + ". The deposit is held separately.")));
      }
    }

    if (lease) {
      if (lease.arrears > 0 && lease.noticeAt === undefined) {
        add("rentals.plan." + id, t(bg + " · Предложи план за изплащане", en + " · Offer a repayment plan"),
          t("Запазваш наемателя и даваш шанс за частично погасяване следващата година.", "Keep the tenant and give them a chance to repay part of the balance next year."),
          lease.planAt === life.age ? t("Вече предложи план тази година.", "You already offered a plan this year.") : undefined,
          () => update({ lease: { ...lease, planAt: life.age } }, t("Предложи разсрочване на просрочения наем за " + bg + ".", "You offered to spread the overdue rent on " + en + ".")));
        add("rentals.warn." + id, t(bg + " · Връчи предизвестие", en + " · Give notice"),
          t("Даваш време за реакция. При продължаващо просрочие договорът приключва след годишната равносметка.",
            "Give the tenant time to respond. The lease ends at the yearly review if arrears persist."), undefined,
          () => update({ lease: { ...lease, noticeAt: life.age } }, t("Даде предизвестие по договора за " + bg + ".", "You gave notice on the lease for " + en + ".")));
      }
      if (lease.endsAt === life.age + 1 && !lease.arrears && lease.noticeAt === undefined) {
        add("rentals.renew." + id, t(bg + " · Поднови договора", en + " · Renew the lease"),
          t("Запазваш същия наемател, наем и депозит за още един срок.", "Keep the tenant, rent and deposit for another term."), commerceBlocked,
          () => update({ lease: { ...lease, endsAt: lease.endsAt + tenants[lease.tenant].duration } },
            t("Поднови договора за " + bg + ".", "You renewed the lease for " + en + ".")));
      }
    }

    if (condition < 97) {
      const repairCost = money(Math.round(market.repair * (1 + (100 - condition) / 100)));
      add("rentals.repair." + id, t(bg + " · Направи ремонт", en + " · Repair the home"),
        t(displayMoney(repairCost, "bg") + " · Повишава състоянието и намалява риска от проблеми.",
          displayMoney(repairCost, "en") + " · Improve condition and reduce the risk of problems."),
        property.servicedAt === life.age ? t("Вече имаш ремонт тази година.", "You've already repaired this year.")
          : life.cash < repairCost ? noCash : undefined,
        () => update({ condition: Math.min(100, condition + 25), servicedAt: life.age },
          t("Подобри състоянието на " + bg + ".", "You improved the condition of " + en + "."), -repairCost));
    }

    if (property.mortgage) {
      add("rentals.payoff." + id, t(bg + " · Погаси ипотеката", en + " · Pay off the mortgage"),
        t(displayMoney(property.mortgage, "bg") + " · Изчиства само заема за този имот.",
          displayMoney(property.mortgage, "en") + " · Clears the loan for this property only."),
        life.cash < property.mortgage ? noCash : undefined,
        () => update({ mortgage: 0, installment: 0 },
          t("Погаси ипотеката за " + bg + ".", "You paid off the mortgage for " + en + "."), -property.mortgage));
    }
    const equity = saleProceeds(property) - property.mortgage - property.operatingDebt;
    add("rentals.sell." + id, t(bg + " · Продай жилището", en + " · Sell the home"),
      t("Нетно " + displayMoney(equity, "bg") + (lease ? " · Договорът и депозитът се прехвърлят с имота." : ""),
        "Net " + displayMoney(equity, "en") + (lease ? " · The lease and deposit transfer with the home." : "")),
      life.age === property.boughtAt ? t("Можеш да продадеш най-рано след една година.", "You can sell after one year.")
        : life.cash + equity < 0 ? noCash : undefined,
      () => ({ state: resultingState(state, state.properties.filter(home => home.id !== id), equity), cashDelta: equity,
        text: t("Продаде " + bg + " и уреди задълженията по имота.", "You sold " + en + " and settled its liabilities.") }));
  }
  return actions;
}

function propertyFact(property: Property): Text {
  const wording = (language: "bg" | "en") => {
    const bg = language === "bg", format = (n: number) => displayMoney(n, language);
    const { lease } = property;
    const status = lease ? (bg ? "нает до " : "leased until age ") + lease.endsAt
      : property.listedAt !== undefined ? (bg ? "обявен" : "listed") : (bg ? "свободен" : "vacant");
    return labelProperty(property, language) + " · " + status + " · " + (bg ? "състояние " : "condition ") + property.condition
      + "% · " + (bg ? "ипотека " : "mortgage ") + format(property.mortgage)
      + (lease ? " · " + (bg ? "просрочие " : "arrears ") + format(lease.arrears)
        + " · " + (bg ? "отделен депозит " : "deposit held ") + format(lease.deposit) : "")
      + (property.operatingDebt ? " · " + (bg ? "неплатени разходи " : "outstanding costs ") + format(property.operatingDebt) : "");
  };
  return t(wording("bg"), wording("en"));
}

export function rentalsView(life: GameState, state = initial(), commerceBlocked?: Text): PremiumView {
  const { lastYear } = state;
  const facts = [
    t("Инвестиционни жилища " + state.properties.length + "/" + maxProperties,
      "Investment homes " + state.properties.length + "/" + maxProperties),
    ...state.properties.map(propertyFact),
    t("Паричен поток от покупките, наемите и разходите " + displayMoney(state.netToDate, "bg"),
      "Cash flow from purchases, rents and costs " + displayMoney(state.netToDate, "en")),
  ];
  if (lastYear) {
    const numbers = (language: "bg" | "en") => {
      const format = (n: number) => displayMoney(n, language);
      return [lastYear.rentalIncome, lastYear.operatingPaid, lastYear.mortgagePaid, lastYear.net].map(format).join(" · ");
    };
    facts.push(t("Последна година · Наеми / поддръжка / ипотека / нетно · " + numbers("bg"),
      "Last year · Rent / running costs / mortgages / net · " + numbers("en")));
  }
  return { facts, actions: rentalActions(life, state, commerceBlocked).map(({ action }) => action) };
}

export function applyRentals(life: GameState, state: RentalState | undefined, id: string, _input?: string, commerceBlocked?: Text): PremiumUpdate<RentalState> | null {
  const offer = rentalActions(life, state ?? initial(), commerceBlocked).find(item => item.action.id === id);
  return offer && !offer.action.disabled ? offer.run() : null;
}

function propertyDraw(life: GameState, id: number, stream: number) {
  return lifeDraw(life.seed, life.age, Math.imul(id, 0x6f9beb39) ^ stream);
}

function settleLease(life: GameState, property: Property, events: { id: string; text: Text }[]) {
  const { lease } = property;
  if (!lease) return { income: 0, lease };
  const { demand, variation } = markets[property.market];
  const collect = propertyDraw(life, property.id, 0xa80e57a1);
  const arrearsRisk = tenants[lease.tenant].risk + (100 - property.condition) * .003 + (1 - demand) * .3;
  const overdue = collect < arrearsRisk ? Math.floor(lease.annualRent * (collect < arrearsRisk / 3 ? .33 : .16)) : 0;
  const plan = lease.planAt === life.age;
  const repaidShare = collect >= (plan ? .72 : .94) ? 1 : collect >= arrearsRisk ? (plan ? .65 : .22) : 0;
  const paidArrears = Math.floor(lease.arrears * repaidShare);
  const arrears = lease.arrears + overdue - paidArrears;
  const occupancy = lease.tenant === "stable" ? 1 : Math.max(.55, 1 - variation * propertyDraw(life, property.id, 0x7be5c441) - (1 - demand) * .65);
  let income = Math.max(0, Math.floor(lease.annualRent * occupancy) - overdue) + paidArrears;
  const bg = labelProperty(property, "bg"), en = labelProperty(property, "en");
  if (overdue) {
    events.push({ id: "rentals.arrears." + property.id, text: t("Част от наема за " + bg + " остана неплатена.", "Some of the rent for " + en + " went unpaid.") });
  }
  if (life.age + 1 >= lease.endsAt || (lease.noticeAt !== undefined && arrears > 0)) {
    const held = Math.min(lease.deposit, arrears);
    income += held;
    events.push({ id: "rentals.turnover." + property.id,
      text: t("Договорът за " + bg + " приключи. Върнат депозит " + displayMoney(lease.deposit - held, "bg")
        + " · непокрито просрочие " + displayMoney(arrears - held, "bg") + ".",
      "The lease for " + en + " ended. Deposit refunded " + displayMoney(lease.deposit - held, "en")
        + " · outstanding arrears " + displayMoney(arrears - held, "en") + ".") });
    return { income, lease: undefined };
  }
  return { income, lease: { ...lease, arrears, ...(arrears === 0 && { noticeAt: undefined, planAt: undefined }) } };
}

export function rentalsEstateValues(state: RentalState | undefined): { value: number; debt: number } {
  let value = 0;
  let debt = state?.estateDebt ?? 0;
  for (const home of state?.properties ?? []) {
    const appliedDeposit = home.lease ? Math.min(home.lease.deposit, home.lease.arrears) : 0;
    value += saleProceeds({ ...home, lease: undefined }) + appliedDeposit;
    debt += home.mortgage + home.operatingDebt;
  }
  return { value, debt };
}

export function closeRentals(life: GameState, state: RentalState, ended: boolean): PremiumYear<RentalState> {
  if (!state.properties.length || (!ended && state.lastYear?.age === life.age)) return { state };
  if (ended) {
    const { value, debt } = rentalsEstateValues(state);
    const equity = value - debt;
    const cashDelta = Math.max(-Math.max(0, life.cash), equity);
    const estateDebt = Math.max(0, cashDelta - equity);
    return { state: { ...resultingState(state, [], cashDelta), ...(estateDebt ? { estateDebt } : {}) }, cashDelta,
      events: [{ id: "rentals.estate", text: t("Уредиха наемите и депозитите. В наследствената сметка влязоха " + displayMoney(cashDelta, "bg")
        + (estateDebt ? ". Непокрит дълг " + displayMoney(estateDebt, "bg") : "") + ".",
      "Leases and deposits were settled. The estate received " + displayMoney(cashDelta, "en")
        + (estateDebt ? ". Outstanding debt " + displayMoney(estateDebt, "en") : "") + ".") }] };
  }
  const events: { id: string; text: Text }[] = [];
  const settled = state.properties.map(home => ({ home, ...settleLease(life, home, events) }));
  const rentalIncome = settled.reduce((sum, item) => sum + item.income, 0);
  let available = Math.max(0, life.cash) + rentalIncome;
  let operatingPaid = 0, mortgagePaid = 0;
  const properties = settled.map(({ home, lease }) => {
    const { market, id } = home;
    const data = markets[market];
    const trouble = propertyDraw(life, id, 0x5ef88b13) < .11 + (100 - home.condition) / 310;
    const condition = Math.max(25, home.condition - (trouble ? 12 : 2) - Number(lease !== undefined));
    if (trouble) events.push({ id: "rentals.wear." + id,
      text: t(labelProperty(home, "bg") + " има нужда от ремонт.", labelProperty(home, "en") + " needs repairs.") });
    const due = home.operatingDebt + money(data.fees + (trouble ? Math.floor(data.repair * .2) : 0));
    const operating = Math.min(available, due);
    available -= operating;
    operatingPaid += operating;
    const mortgageWithInterest = home.mortgage + Math.ceil(home.mortgage * mortgageRate);
    const mortgagePayment = Math.min(available, home.installment, mortgageWithInterest);
    available -= mortgagePayment;
    mortgagePaid += mortgagePayment;
    const value = Math.max(money(12_000), Math.round(home.value * (1 + data.growth + (propertyDraw(life, id, 0x131b1c68) - .5) * data.variation)));
    const mortgage = mortgageWithInterest - mortgagePayment;
    return { ...home, value, condition, lease, mortgage, installment: mortgage ? home.installment : 0, operatingDebt: due - operating };
  });
  const net = rentalIncome - operatingPaid - mortgagePaid;
  events.push({ id: "rentals.annual", text: t("Наеми " + displayMoney(rentalIncome, "bg") + " · Разходи и ипотеки "
    + displayMoney(operatingPaid + mortgagePaid, "bg") + " · Нетно " + displayMoney(net, "bg") + ".",
  "Rent " + displayMoney(rentalIncome, "en") + " · Costs and mortgages " + displayMoney(operatingPaid + mortgagePaid, "en")
    + " · Net " + displayMoney(net, "en") + ".") });
  return { state: { ...resultingState(state, properties, net), lastYear: { age: life.age, rentalIncome, operatingPaid, mortgagePaid, net } }, cashDelta: net, events };
}
