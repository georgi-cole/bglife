import { plannedInheritance } from "./inheritance.ts";
import { cities } from "./cities.ts";
import { netMonthly } from "./pathPolicy.ts";
import type { GameState, Text } from "./engine.ts";
import { hasSteadyIncome } from "./lifePath.ts";
import { lifeDraw } from "./mortality.ts";
import { isKnownPerson, personName, type PeopleId } from "./peopleIdentity.ts";
import type { PremiumAction, PremiumAgendaEvent, PremiumRules, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const money = (euros: number) => euros * 100;
const euro = { style: "currency", currency: "EUR", maximumFractionDigits: 2 } as const;
const formats = { bg: new Intl.NumberFormat("bg-BG", euro), en: new Intl.NumberFormat("en-IE", euro) };
const displayMoney = (cents: number, language: keyof Text) => formats[language].format(cents / 100);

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

const marketOperations = {
  sofia: { flexibleTurnover: 110, localVisit: 36 },
  plovdiv: { flexibleTurnover: 180, localVisit: 28 },
  varna: { flexibleTurnover: 490, localVisit: 50 },
  tryavna: { flexibleTurnover: 310, localVisit: 30 },
} as const;

const tenantNames: readonly Text[] = [
  t("Рая Добринова", "Raya Dobrinova"),
  t("Борис Винаров", "Boris Vinarov"),
  t("Калина Орлова", "Kalina Orlova"),
  t("Мартин Велчев", "Martin Velchev"),
  t("Ирина Тихолова", "Irina Tiholova"),
  t("Стефан Младенски", "Stefan Mladenski"),
];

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
  contractId?: string;
  name?: Text;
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
  visitAt?: number;
  managed?: true;
  lease?: Lease;
};

export type RentalState = {
  properties: readonly Property[];
  nextId: number;
  netToDate: number;
  lastYear?: { age: number; rentalIncome: number; operatingPaid: number; mortgagePaid: number; net: number;
    taxPaid?: number; managementPaid?: number; vacancyCosts?: number };
  estateDebt?: number;
  officeFrozen?: true;
  rentalHeir?: PeopleId;
  inherited?: { owner: PeopleId; name: Text; properties: readonly Property[] };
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

function designatedRecipients(life: GameState): PeopleId[] {
  const { legacy, family } = life.lifeSystems;
  if (!legacy.prepared) return [];
  if (legacy.plan) return plannedInheritance(life).map(person => person.id);
  const choices = legacy.heirs.flatMap((heir): PeopleId[] => {
    if (heir === "partner") return family.partner ? [family.partner] : [];
    if (heir === "children") return family.childProfiles.map((_, index) => `child-${index}` as const);
    return [heir];
  });
  return [...new Set(choices)].filter(id => isKnownPerson(life, id) && !life.deceased[id]);
}

function rentalTenant(life: GameState, property: Property, tenant: TenantId) {
  const roll = propertyDraw(life, property.id, tenant === "stable" ? 0x725bdaf2 : 0xf0d6a465);
  return { contractId: property.id + "-" + life.age + "-" + tenant,
    name: tenantNames[Math.min(tenantNames.length - 1, Math.floor(roll * tenantNames.length))] };
}

export function settleRentalsOffice(state: RentalState, resolution: "delegate" | "freeze"): RentalState {
  return resolution === "freeze" ? { ...state, officeFrozen: true }
    : { ...state, officeFrozen: undefined, properties: state.properties.map(property => ({ ...property, managed: true })) };
}

export function onRentalContactDeath(_life: GameState, state: RentalState, id: PeopleId): RentalState {
  return state.rentalHeir === id ? { ...state, rentalHeir: undefined } : state;
}

function rentalActions(life: GameState, state: RentalState, commerceBlocked: Text | undefined, rules: PremiumRules): RentalAction[] {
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

  if (rules === 2 && state.properties.length) {
    for (const owner of designatedRecipients(life)) {
      const name = personName(life, owner);
      add("rentals.heir." + owner, t("Наследник на портфейла: " + name.bg, "Property heir: " + name.en),
        t("Имотите, договорите, депозитите и дълговете се прехвърлят заедно според твоя наследствен план.",
          "The properties, leases, escrow and debts transfer together under your estate plan."),
        state.rentalHeir === owner ? t("Вече е посочен за този портфейл.", "Already designated for this portfolio.") : undefined,
        () => ({ state: { ...state, rentalHeir: owner },
          text: t(name.bg + " е посочен в плана за имотите.", name.en + " was named in the property succession plan.") }));
    }
    if (state.rentalHeir) add("rentals.heir.clear", t("Върни имотите към общото наследство", "Return the properties to the general estate"),
      t("Ако наследството се открие, имотите ще се осребрят в общата маса.", "When the estate opens, the properties will be sold into the estate."),
      undefined, () => ({ state: { ...state, rentalHeir: undefined },
        text: t("Прехвърлянето в натура е отменено.", "You removed the in-kind designation.") }));
  }
  for (const property of state.properties) {
    const { id, condition, lease } = property;
    const market = markets[property.market];
    const bg = labelProperty(property, "bg"), en = labelProperty(property, "en");
    const update = (changes: Partial<Property>, text: Text, cashDelta = 0): PremiumUpdate<RentalState> => ({
      state: resultingState(state, state.properties.map(item => item.id === id ? { ...property, ...changes } : item), cashDelta),
      ...(cashDelta ? { cashDelta } : {}), text,
    });
    const remote = rules === 2 && property.market !== life.city;
    const visitRequired = remote && !property.managed && property.visitAt !== life.age
      ? t("Посети имота тази година или възложи управлението на местна агенция.",
        "Visit the property this year or hire a local agency.") : undefined;
    if (rules === 2) {
      const visitCost = money(marketOperations[property.market].localVisit);
      if (remote && !property.managed) add("rentals.visit." + id, t(bg + " · Посети имота", en + " · Visit the property"),
        t(displayMoney(visitCost, "bg") + " за път. Огледът отключва действията на място до края на годината.",
          displayMoney(visitCost, "en") + " for travel. The visit enables on-site actions for the rest of the year."),
        property.visitAt === life.age ? t("Вече си бил там тази година.", "You have already visited this year.")
          : life.cash < visitCost ? noCash : undefined,
        () => update({ visitAt: life.age }, t("Провери имота в " + bg + ".", "You visited and checked " + en + "."), -visitCost));
      if (property.managed) {
        add("rentals.self-manage." + id, t(bg + " · Управлявай лично", en + " · Manage it yourself"),
          t("Договорът и депозитът на наемателя остават.", "The agency leaves the lease and escrow intact."), commerceBlocked,
          () => update({ managed: undefined }, t("Върна личното управление на " + bg + ".", "You took back management of " + en + ".")));
      } else {
        add("rentals.delegate." + id, t(bg + " · Възложи на местна агенция", en + " · Hire a local agency"),
          t("6% от събрания наем плюс 85 € годишно. Агенцията следи имота и просрочията.",
            "6% of collected rent plus €85 per year. The agency handles inspections and follows up arrears."),
          undefined, () => update({ managed: true }, t("Местна агенция пое " + bg + " без промяна на договора.",
            "A local agency took over " + en + " with the lease intact.")));
      }
    }
    if (!lease && property.listedAt === undefined) {
      add("rentals.list." + id, t(bg + " · Пусни обява", en + " · List the home"),
        t("Посочи жилището на кандидатите. След обявата избираш договор.", "Invite applications and then select a lease."),
        commerceBlocked ?? visitRequired ?? (condition < 40 ? t("Първо жилището има нужда от ремонт.", "Repair the property before listing it.") : undefined),
        () => update({ listedAt: life.age }, t("Пусна обява за " + bg + ".", "You listed " + en + ".")));
    }

    if (!lease && property.listedAt !== undefined) {
      for (const tenant of ["stable", "flexible"] as const) {
        const candidate = tenants[tenant];
        const month = Math.round(money(market.rent) * candidate.rate * (.72 + condition * .0028));
        const annualRent = month * 12;
        add("rentals.lease." + id + "." + tenant, t(bg + " · " + candidate.title.bg, en + " · " + candidate.title.en),
          t(displayMoney(month, "bg") + "/мес. · Срок " + candidate.duration + " г. · Депозит един месечен наем."
              + (rules === 2 && tenant === "flexible" ? " При смяна предвиди разходи и празни месеци." : ""),
            displayMoney(month, "en") + "/month · " + candidate.duration + "-year lease · One month's deposit."
              + (rules === 2 && tenant === "flexible" ? " Allow for vacancies and reletting costs." : "")), commerceBlocked ?? visitRequired,
          () => update({ lease: { tenant, annualRent, deposit: month, endsAt: life.age + candidate.duration, arrears: 0,
            ...(rules === 2 && rentalTenant(life, property, tenant)) }, listedAt: undefined },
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
          : visitRequired ?? (life.cash < repairCost ? noCash : undefined),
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

function propertyFact(property: Property, life?: GameState): Text {
  const wording = (language: "bg" | "en") => {
    const bg = language === "bg", format = (n: number) => displayMoney(n, language);
    const { lease } = property;
    const status = lease ? (bg ? "нает до " : "leased until age ") + lease.endsAt
      : property.listedAt !== undefined ? (bg ? "обявен" : "listed") : (bg ? "свободен" : "vacant");
    return labelProperty(property, language) + " · " + status + " · " + (bg ? "състояние " : "condition ") + property.condition
      + "% · " + (bg ? "ипотека " : "mortgage ") + format(property.mortgage)
      + (lease ? " · " + (bg ? "просрочие " : "arrears ") + format(lease.arrears)
        + " · " + (bg ? "отделен депозит " : "deposit held ") + format(lease.deposit)
        + (life && lease.name ? " · " + lease.name[language] : "") : "")
      + (property.operatingDebt ? " · " + (bg ? "неплатени разходи " : "outstanding costs ") + format(property.operatingDebt) : "")
      + (life ? property.managed ? (bg ? " · местна агенция" : " · local agency")
        : property.market !== life.city ? (bg ? " · извън твоя град" : " · outside your city") : "" : "");
  };
  return t(wording("bg"), wording("en"));
}

export function investmentHomes(state: RentalState | undefined) {
  return (state?.properties ?? []).map(home => ({
    id: home.id, title: t(labelProperty(home, "bg"), labelProperty(home, "en")),
    city: home.market, condition: home.condition, value: home.value,
    mortgage: home.mortgage, installment: Math.min(home.installment, home.mortgage + Math.ceil(home.mortgage * mortgageRate)),
    debt: home.operatingDebt, annualRent: home.lease?.annualRent, listed: home.listedAt !== undefined,
  }));
}

export function rentalsView(life: GameState, state = initial(), commerceBlocked?: Text, rules: PremiumRules = 2): PremiumView {
  const { lastYear } = state;
  const facts = [
    t("Инвестиционни жилища " + state.properties.length + "/" + maxProperties,
      "Investment homes " + state.properties.length + "/" + maxProperties),
    ...state.properties.map(property => propertyFact(property, rules === 2 ? life : undefined)),
    t("Паричен поток от покупките, наемите и разходите " + displayMoney(state.netToDate, "bg"),
      "Cash flow from purchases, rents and costs " + displayMoney(state.netToDate, "en")),
  ];
  if (rules === 2 && state.inherited) {
    const { name, properties } = state.inherited;
    facts.push(t("Прехвърлено на " + name.bg + " с действащите договори и депозити.",
      "Transferred to " + name.en + " with the active leases and escrow."),
    ...properties.map(property => propertyFact(property, life)));
  }
  if (rules === 2 && state.rentalHeir && !state.inherited) {
    const name = personName(life, state.rentalHeir);
    const valid = designatedRecipients(life).includes(state.rentalHeir);
    facts.push(valid ? t("Посочен наследник на имотите: " + name.bg, "Property heir: " + name.en)
      : t("Потвърди отново наследствения план за имотите.", "Confirm the property succession plan again."));
  }
  if (rules === 2 && state.officeFrozen && commerceBlocked) {
    facts.push(t("Новите договори са спрени. Можеш да възложиш поддръжката на действащите наеми.",
      "New contracts are paused. You can delegate maintenance for your existing leases."));
  }
  if (lastYear) {
    const numbers = (language: "bg" | "en") => {
      const format = (n: number) => displayMoney(n, language);
      return [lastYear.rentalIncome, lastYear.operatingPaid, lastYear.mortgagePaid, lastYear.net].map(format).join(" · ");
    };
    facts.push(t("Последна година · Наеми / поддръжка / ипотека / нетно · " + numbers("bg"),
      "Last year · Rent / running costs / mortgages / net · " + numbers("en")));
  }
  if (rules === 2 && lastYear?.taxPaid !== undefined) {
    facts.push(t("Данък върху събрания наем " + displayMoney(lastYear.taxPaid, "bg") + " · Агенция "
      + displayMoney(lastYear.managementPaid ?? 0, "bg") + " · Смяна на наематели " + displayMoney(lastYear.vacancyCosts ?? 0, "bg"),
    "Tax on collected rent " + displayMoney(lastYear.taxPaid, "en") + " · Agency "
      + displayMoney(lastYear.managementPaid ?? 0, "en") + " · Reletting " + displayMoney(lastYear.vacancyCosts ?? 0, "en")));
  }
  return { facts, actions: rentalActions(life, state, commerceBlocked, rules).map(({ action }) => action) };
}

export function rentalsAgenda(life: GameState, state: RentalState): readonly PremiumAgendaEvent[] {
  if (life.finished) return [];
  return state.properties.flatMap((home): PremiumAgendaEvent[] => {
    const { lease } = home;
    if (!lease || lease.endsAt - 1 < life.age) return [];
    const bg = labelProperty(home, "bg"), en = labelProperty(home, "en");
    const notice = lease.noticeAt !== undefined;
    const arrears = lease.arrears > 0;
    const dueAge = notice ? life.age : lease.endsAt - 1;
    return [{
      id: "rental-agenda-" + (lease.contractId ?? home.id + "-" + lease.endsAt),
      pack: "rentals",
      ...(arrears ? { action: notice ? undefined : "rentals.plan." + home.id } : { action: "rentals.renew." + home.id }),
      title: t(bg + " · " + (notice ? "Преглед на предизвестието" : "Изтича договорът"),
        en + " · " + (notice ? "Notice review" : "Lease expires")),
      detail: notice ? t("Договорът се прекратява, ако просрочието остане при годишния преглед.",
        "The lease ends if arrears remain at the yearly review.")
        : t("Потвърди нов срок, ако условията позволяват, или подготви уреждането на депозита.",
          "Renew if eligible, or prepare to settle the escrow."),
      cause: t("Действащ договор за наем", "Active rental lease"),
      dueAge, priority: "deadline", resources: ["commerce"],
    }];
  });
}

export function applyRentals(life: GameState, state: RentalState | undefined, id: string, _input?: string,
  commerceBlocked?: Text, rules: PremiumRules = 2): PremiumUpdate<RentalState> | null {
  const offer = rentalActions(life, state ?? initial(), commerceBlocked, rules).find(item => item.action.id === id);
  return offer && !offer.action.disabled ? offer.run() : null;
}

function propertyDraw(life: GameState, id: number, stream: number) {
  return lifeDraw(life.seed, life.age, Math.imul(id, 0x6f9beb39) ^ stream);
}

function settleLease(life: GameState, property: Property, events: { id: string; text: Text }[], rules: PremiumRules) {
  const { lease } = property;
  if (!lease) return { income: 0, lease };
  const { demand, variation } = markets[property.market];
  const collect = propertyDraw(life, property.id, 0xa80e57a1);
  const agency = rules === 2 && property.managed ? .07 : 0;
  const remote = rules === 2 && property.market !== life.city && property.visitAt !== life.age && !property.managed ? .06 : 0;
  const arrearsRisk = Math.max(0, tenants[lease.tenant].risk + (100 - property.condition) * .003 + (1 - demand) * .3 + remote - agency);
  const overdue = collect < arrearsRisk ? Math.floor(lease.annualRent * (collect < arrearsRisk / 3 ? .33 : .16)) : 0;
  const plan = lease.planAt === life.age || Boolean(agency && lease.noticeAt === undefined);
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

export function closeRentals(life: GameState, state: RentalState, ended: boolean, rules: PremiumRules = 2): PremiumYear<RentalState> {
  if (!state.properties.length || (!ended && state.lastYear?.age === life.age)) return { state };
  if (ended) {
    const heir = state.rentalHeir;
    if (rules === 2 && life.death && heir && designatedRecipients(life).includes(heir)) {
      const name = personName(life, heir);
      return { state: { ...state, properties: [], inherited: { owner: heir, name, properties: state.properties } },
        events: [{ id: "rentals.inherited", text: t(name.bg + " наследи имотите в натура с договорите, депозитите и задълженията.",
          name.en + " inherited the properties in kind with their leases, escrow and liabilities.") }] };
    }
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
  const settled = state.properties.map(home => ({ home, ...settleLease(life, home, events, rules) }));
  const rentalIncome = settled.reduce((sum, item) => sum + item.income, 0);
  const taxPaid = rules === 2 ? Math.round(rentalIncome * .09) : 0;
  let available = Math.max(0, life.cash) + rentalIncome - taxPaid;
  let operatingPaid = 0, mortgagePaid = 0, managementPaid = 0, vacancyCosts = 0;
  const properties = settled.map(({ home, lease, income }) => {
    const { market, id } = home;
    const data = markets[market];
    const agency = rules === 2 && home.managed ? .04 : 0;
    const remote = rules === 2 && home.market !== life.city && home.visitAt !== life.age && !home.managed ? .06 : 0;
    const trouble = propertyDraw(life, id, 0x5ef88b13) < .11 + (100 - home.condition) / 310 + remote - agency;
    const condition = Math.max(25, home.condition - (trouble ? 12 : 2) - Number(lease !== undefined) + Number(agency > 0));
    if (trouble) events.push({ id: "rentals.wear." + id,
      text: t(labelProperty(home, "bg") + " има нужда от ремонт.", labelProperty(home, "en") + " needs repairs.") });
    const management = agency ? money(85) + Math.round(income * .06) : 0;
    const vacancy = rules === 2 && home.lease?.tenant === "flexible" && !lease
      ? money(marketOperations[market].flexibleTurnover) : 0;
    const due = home.operatingDebt + management + vacancy + money(data.fees + (trouble ? Math.floor(data.repair * .2) : 0));
    const operating = Math.min(available, due);
    available -= operating;
    operatingPaid += operating;
    const collectedManagement = Math.min(operating, management);
    managementPaid += collectedManagement;
    vacancyCosts += Math.min(operating - collectedManagement, vacancy);
    const mortgageWithInterest = home.mortgage + Math.ceil(home.mortgage * mortgageRate);
    const mortgagePayment = Math.min(available, home.installment, mortgageWithInterest);
    available -= mortgagePayment;
    mortgagePaid += mortgagePayment;
    const value = Math.max(money(12_000), Math.round(home.value * (1 + data.growth + (propertyDraw(life, id, 0x131b1c68) - .5) * data.variation)));
    const mortgage = mortgageWithInterest - mortgagePayment;
    return { ...home, value, condition, lease, mortgage, installment: mortgage ? home.installment : 0, operatingDebt: due - operating };
  });
  const net = rentalIncome - operatingPaid - mortgagePaid - taxPaid;
  events.push({ id: "rentals.annual", text: t("Наеми " + displayMoney(rentalIncome, "bg") + " · Разходи и ипотеки "
    + displayMoney(operatingPaid + mortgagePaid, "bg") + " · Нетно " + displayMoney(net, "bg") + ".",
  "Rent " + displayMoney(rentalIncome, "en") + " · Costs and mortgages " + displayMoney(operatingPaid + mortgagePaid, "en")
    + " · Net " + displayMoney(net, "en") + ".") });
  if (rules === 2 && taxPaid) events.push({ id: "rentals.tax", text: t("Начислен данък върху получения наем: " + displayMoney(taxPaid, "bg") + ".",
    "Tax on the collected rent was " + displayMoney(taxPaid, "en") + ".") });
  const breakdown = rules === 2 ? { taxPaid, managementPaid, vacancyCosts } : {};
  return { state: { ...resultingState(state, properties, net),
    lastYear: { age: life.age, rentalIncome, operatingPaid, mortgagePaid, net, ...breakdown } }, cashDelta: net, events };
}
