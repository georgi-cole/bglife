import { assetShops, goods, goodIds, houseIds, houseListings, listingPrice, shopIds,
  type AssetShop, type Good, type HouseListing } from "./assetCatalog.ts";
import { cities } from "./cities.ts";
import { budgetHistory } from "./budgetHistory.ts";
import type { HousingCost } from "./householdBudget.ts";
import { annualBudget, type GameState, type Memory, type Text } from "./engine.ts";
import { getLifeActivityDefinition, lifeActivityOption, type LifeActivityOption } from "./lifeActivities.ts";
import { assetPurchase, assetValues, canUpgradeAsset, fundIds, funds, isHomePurchase, ownedAssetDetails, ownedAssets,
  transferRecipients, type Fund, type OwnedAsset } from "./lifeAssets.ts";
import { mortgageQuote, mortgageYear } from "./lifeEconomy.ts";
import { pathBudget } from "./lifePath.ts";
import { pathAmount } from "./pathActions.ts";
import { maternityPay } from "./maternity.ts";
import { personName } from "./peopleIdentity.ts";
import { moduleText } from "./content/modules.ts";
import { activeLodging, budgetActivities } from "./householdBudget.ts";
import { homeLeaseEnd, homeLeaseIds, homeLeaseOffers, homeLeaseQuote, isHomeLeaseStart, type HomeLeaseOffer } from "./homeLease.ts";
import { investmentHomes } from "./premiumRentals.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

type Menu = "overview" | "finances" | "funds" | "bank" | "investments" | "acquisitions"
  | "budget-history" | "property" | "real-estate" | "realtor" | "other" | "spend" | "fund-market" | "rent-home" | "personal-shops";
export type AssetPage = { kind: Menu } | { kind: "collection" | "shop"; shop: AssetShop }
  | { kind: "good"; good: Good; offer: boolean } | { kind: "fund"; fund: Fund; offer?: true }
  | { kind: "house-offer"; listing: HouseListing } | { kind: "recipients"; item: OwnedAsset }
  | { kind: "budget-year"; age: number } | { kind: "lease-offer"; offer: HomeLeaseOffer } | { kind: "investment-property"; id: number };

export type AssetIcon = "assets" | "wallet" | "bank" | "trend" | "journal" | "home" | "car" | "laptop"
  | "photo" | "bag" | "ring" | "music" | "sparkle" | "people";
type Field = { label: Text; value: number; change?: boolean };
export type AssetRow = { label: Text; icon: AssetIcon; page: AssetPage; hint?: Text; value?: number };
type AssetPageData = {
  title: Text;
  summary?: Field;
  condition?: number;
  groups?: { title?: Text; fields: Field[] }[];
  rows?: AssetRow[];
  banner?: AssetRow;
  actions?: LifeActivityOption[];
  history?: Memory[];
  note?: Text;
  status?: Text;
  portfolioLink?: Text;
};

const sections = {
  overview: t("Пари и имоти", "Money & property"),
  finances: t("Вложения и придобивки", "Investments & purchases"),
  funds: t("Бюджет и банка", "Budget & bank"),
  "budget-history": t("Финанси по години", "Yearly finances"),
  bank: t("Банка", "Bank"),
  investments: t("Инвестиции", "Investments"),
  acquisitions: t("Придобивки", "Acquisitions"),
  property: t("Жилище и имоти", "Home & property"),
  "real-estate": t("Недвижими имоти", "Real estate"),
  realtor: t("Агенция за имоти", "Real estate agency"),
  other: t("Лични вещи", "Personal items"),
  spend: t("Пазаруване", "Shopping"),
  "fund-market": t("Инвестиционни фондове", "Investment funds"),
  "rent-home": t("Жилище под наем", "Rent a home"),
  "personal-shops": t("Магазини за лични вещи", "Personal item shops"),
};
export const assetTitle = sections.overview;
const shopIcons: Record<AssetShop, AssetIcon> = {
  vehicles: "car", jewelry: "ring", music: "music", luxury: "sparkle", tech: "laptop", art: "photo",
};
const savings = t("Спестявания", "Savings");
const valuation = t("Оценка", "Appraised value");
const priceLabel = t("Цена", "Price");
const paidLabel = t("Платена цена", "Price paid");
const mortgage = t("Остатък по ипотеката", "Mortgage balance");
const annualMortgage = t("Годишна вноска по ипотеката", "Annual mortgage payment");
const depositLabel = t("Депозит за квартира", "Rental deposit");
const monthlyRent = t("Месечен наем", "Monthly rent");
const annualRent = t("Годишен наем", "Yearly rent");
const otherShops = shopIds.filter(shop => shop !== "vehicles");

function menuRow(kind: Menu, icon: AssetIcon, details?: { label?: Text; hint?: Text; value?: number }): AssetRow {
  return { page: { kind }, label: sections[kind], icon, ...details };
}

function goodsRow(shop: AssetShop, offer: boolean): AssetRow {
  return { page: { kind: offer ? "shop" : "collection", shop },
    label: offer ? assetShops[shop].title : assetShops[shop].collection, icon: shopIcons[shop] };
}

function actions(s: GameState, ids: readonly string[]): LifeActivityOption[] {
  return ids.map(id => lifeActivityOption(s, getLifeActivityDefinition(id)!));
}

const housingLabels = {
  family: t("При семейството", "Living with family"),
  lease: t("Под наем", "Renting"),
  room: t("Стая под наем · оценка", "Rented room · estimate"),
  owned: t("Собствено жилище", "Owned home"),
  shelter: t("Осигурен подслон", "Provided accommodation"),
};

function housingFields(cost: HousingCost | undefined, total: number): Field[] {
  return (cost ? [
    { label: t("Наем", "Rent"), value: -cost.rent },
    { label: t("Принос към домакинството", "Household contribution"), value: -cost.family },
    { label: t("Ток, вода, отопление и общи части", "Electricity, water, heating and building bills"), value: -cost.utilities },
    { label: t("Поддръжка, данък и такси", "Upkeep, property tax and fees"), value: -cost.upkeep },
  ] : [{ label: t("Жилище", "Housing"), value: -total }]).filter(field => field.value !== 0);
}

const yearAge = (age: number) => t(age + " г.", "Age " + age);

function walletGroups(s: GameState, path: ReturnType<typeof pathBudget> | null): AssetPageData["groups"] {
  const { bank } = s.lifeSystems;
  const budget = annualBudget(s);
  const balances: Field[] = [];
  if (bank.accountOpen) balances.push({ label: savings, value: bank.balance });
  const rentalDeposit = s.deposit + (s.lifeSystems.homeLease?.deposit ?? 0);
  if (rentalDeposit) balances.push({ label: depositLabel, value: rentalDeposit });
  if (bank.loan) balances.push({ label: t("Остатък по личния заем", "Personal loan balance"), value: bank.loan });
  if (bank.mortgage) balances.push({ label: mortgage, value: bank.mortgage });
  const { pledgedDebt } = assetValues(s);
  if (pledgedDebt) balances.push({ label: t("Дължимо по залози", "Due on pledges"), value: pledgedDebt });

  const incomeParts: Field[] = path ? [
    { label: t("Джобни", "Pocket money"), value: path.pocket },
    { label: t("Нетна заплата", "Take-home pay"), value: path.wage },
      { label: t("Временни смени", "Temporary shifts"), value: path.casualPay },
    { label: t("Стипендия", "Scholarship"), value: path.scholarship },
    { label: t("Обезщетение за безработица", "Unemployment benefit"), value: path.benefit },
    { label: t("Пенсия", "Pension"), value: path.pension },
    { label: t("Такса за обучение", "Tuition"), value: -path.tuition },
    { label: t("Лични здравни вноски", "Health contributions"), value: -path.health },
  ].filter(field => field.value !== 0) : [];
  const maternity = path?.maternity ?? maternityPay(s);
  if (maternity) incomeParts.push({ label: t("Обезщетение за майчинство", "Maternity benefit"), value: maternity });
  const expenses: Field[] = [
    { label: t("Всекидневни разходи", "Living costs"), value: -budget.essentials },
    ...housingFields(path?.housingBreakdown, budget.housing),
    { label: t("Годишни вноски и грижи", "Yearly payments and care"), value: -budget.obligations },
  ];
  return [
    ...(balances.length ? [{ fields: balances }] : []),
    { title: t("Прогноза за годината", "Current year forecast"), fields: [
      { label: t("Прогнозен доход за годината", "Projected yearly income"), value: budget.pay },
      ...incomeParts, ...expenses.filter(field => field.value !== 0),
        ...(s.progressionFrom !== undefined && path?.shortfall
          ? [{ label: t("Непокрити основни разходи", "Uncovered basic expenses"), value: -path.shortfall, change: true }] : []),
      { label: t("Остатък за годината", "Net for the year"), value: budget.net, change: true },
    ] },
  ];
}

function assetOwnedPage(id: OwnedAsset): AssetPage {
  return id === "home" ? { kind: "real-estate" } : { kind: "good", good: id, offer: false };
}

export function assetParent(page: AssetPage): AssetPage | undefined {
  switch (page.kind) {
    case "overview": return undefined;
    case "funds": return { kind: "overview" };
    case "investments": case "acquisitions": return { kind: "finances" };
    case "bank": case "budget-history": return { kind: "funds" };
    case "budget-year": return { kind: "budget-history" };
    case "fund": return { kind: page.offer ? "fund-market" : "investments" };
    case "real-estate": return { kind: "property" };
    case "investment-property": case "rent-home": return { kind: "property" };
    case "lease-offer": return { kind: "rent-home" };
    case "personal-shops": return { kind: "other" };
    case "realtor": case "shop": case "fund-market": return { kind: "spend" };
    case "house-offer": return { kind: "realtor" };
    case "collection": return { kind: page.shop === "vehicles" ? "overview" : "other" };
    case "good": return { kind: page.offer ? "shop" : "collection", shop: goods[page.good].shop };
    case "recipients": return assetOwnedPage(page.item);
    default: return { kind: "overview" };
  }
}

export function acquiredHome(entry: Memory): boolean {
  return isHomePurchase(entry.id);
}

export function housingFromReceipt(life: GameState, entry: Memory): AssetPage | undefined {
  if (life.lifeSystems.homeLease && isHomeLeaseStart(entry.id)) return { kind: "rent-home" };
  if (life.lifeSystems.bank.ownsHome && acquiredHome(entry)) return { kind: "real-estate" };
}

export function paidDeposit(entry: Memory): boolean {
  return entry.id === "bank.mortgage" || entry.id.startsWith("asset.realty.mortgage.");
}

function currentAcquisitions(s: GameState): Memory[] {
  const purchases = ownedAssets(s).map(id => assetPurchase(s, id));
  const current = new Set(purchases);
  return s.history.filter(entry => current.has(entry)).reverse();
}

function ownershipData(s: GameState, id: OwnedAsset, title: Text): AssetPageData {
  const owned = ownedAssetDetails(s, id);
  if (!owned) return { title, note: t("Няма притежание тук.", "You no longer own this asset.") };
  const isHome = id === "home";
  const debt = isHome ? s.lifeSystems.bank.mortgage : 0;
  const fields: Field[] = [{ label: paidLabel, value: owned.paid }];
  if (debt) fields.push({ label: mortgage, value: debt }, { label: annualMortgage, value: mortgageYear(s).due });

  const { pledge } = owned;
  const status = pledge ? t("Залог · Откупи преди " + pledge.expiresAt + " г.", "Pledged · Redeem before age " + pledge.expiresAt)
    : owned.upgraded ? t("Обновено", "Upgraded") : undefined;
  const ids = pledge ? ["asset.release." + id] : ["asset.repair." + id,
    ...(canUpgradeAsset(id) && !owned.upgraded ? ["asset.upgrade." + id] : []),
    ...(debt ? ["bank.pay-mortgage", "asset.home.payoff"] : ["asset.pawn." + id]),
    isHome ? "asset.home.sell" : "asset.sell." + id];
  return {
    title, summary: { label: valuation, value: owned.value }, condition: owned.condition, status,
    note: isHome ? cities[s.lifeSystems.bank.homeCity ?? "tryavna"].name
      : moduleText("property", `goods.${id}.description`, goods[id].description),
    groups: [{ fields }], actions: actions(s, ids),
    rows: !pledge && !debt && !s.finished && transferRecipients(s, id).length ? [{
      label: t("Прехвърли на човек", "Transfer to someone"), icon: "people", page: { kind: "recipients", item: id },
    }] : undefined,
  };
}

export function assetPageData(s: GameState, page: AssetPage): AssetPageData {
  const { bank, assets } = s.lifeSystems;
  const ownedGoodIds = goodIds.filter(id => assets.goods[id]);
  const investments = investmentHomes(s.premium?.rentals);
  const lease = s.lifeSystems.homeLease;
  switch (page.kind) {
    case "overview": {
      const vehicles = ownedGoodIds.filter(id => goods[id].shop === "vehicles").length;
      const property = Number(bank.ownsHome) + investments.length;
      const belongings = ownedGoodIds.length - vehicles;
      return { title: sections.overview, rows: [
        menuRow("funds", "bank", { hint: t("Доходи, разходи, сметки и заеми", "Income, expenses, accounts and loans") }),
        menuRow("property", "home", { hint: lease
          ? t(`${pathAmount(lease.monthly, "bg")} наем на месец · ${cities[lease.city].name.bg}`, `${pathAmount(lease.monthly, "en")} monthly rent · ${cities[lease.city].name.en}`)
          : property ? t(property === 1 ? "1 имот" : `${property} имота`, property === 1 ? "1 property" : `${property} properties`)
          : t("Покупка и наем на жилище", "Buy or rent a home") }),
        goodsRow("vehicles", !vehicles),
        menuRow("other", "bag", { hint: belongings ? t(belongings + (belongings === 1 ? " вещ" : " вещи"), belongings + (belongings === 1 ? " item" : " items"))
          : t("Вещи и магазини", "Belongings and shops") }),
        menuRow("finances", "trend"),
      ], banner: menuRow("spend", "bag") };
    }
    case "spend":
      return { title: sections.spend, rows: [menuRow("realtor", "home", { hint: cities[s.city].name }), menuRow("rent-home", "home"),
        ...shopIds.map(shop => goodsRow(shop, true)), menuRow("fund-market", "trend")] };
    case "finances":
      return { title: sections.finances, rows: [
        ...(fundIds.some(id => assets.funds[id]) ? [menuRow("investments", "trend", { value: assetValues(s).investments })] : []),
        menuRow("fund-market", "trend"),
        menuRow("acquisitions", "journal"),
      ] };
    case "funds": {
      const lodging = activeLodging(s);
      const path = s.path && pathBudget(s, s.path);
      return { title: sections.funds, groups: walletGroups(s, path), rows: [menuRow("bank", "bank"), menuRow("budget-history", "journal")],
        actions: budgetActivities(s).map(definition => lifeActivityOption(s, definition)),
        status: lodging ? (lodging.kind === "family"
          ? t(`Живееш при близък до ${lodging.until} г.`, `Staying with family until age ${lodging.until}.`)
          : t(`Временна стая до ${lodging.until} г.`, `Temporary lodging until age ${lodging.until}.`)) : (path?.housingBreakdown ? housingLabels[path.housingBreakdown.kind] : undefined) };
    }
    case "budget-history": {
      const years = budgetHistory(s);
      return { title: sections["budget-history"], rows: years.map(year => ({
        label: yearAge(year.age), hint: cities[year.city].name, icon: "journal",
        page: { kind: "budget-year", age: year.age }, value: year.closing,
      })), note: years.length ? t("Сумата до всяка година е наличността в края ѝ.", "Each year shows its closing cash balance.")
        : t("Тук ще видиш бюджета след първата завършена година.", "The budget appears after the first completed year.") };
    }
    case "budget-year": {
      const year = budgetHistory(s).find(item => item.age === page.age);
      const record = year?.budget?.finances;
      const title = yearAge(page.age);
      if (!year || !record) return { title, note: year?.budget?.text };
      const regularExpenses = record.pay - (year.budget?.cashDelta ?? 0);
      return { title, note: record.housingBreakdown ? housingLabels[record.housingBreakdown.kind] : cities[year.city].name,
        groups: [
          { fields: [
            { label: t("Начална наличност", "Opening cash balance"), value: year.opening },
            { label: t("Общо постъпления", "Total cash in"), value: record.pay + year.received + Math.max(0, -record.obligations) },
            { label: t("Общо плащания", "Total cash out"), value: -(regularExpenses + year.spent + Math.max(0, -record.obligations)) },
            { label: t("Крайна наличност", "Closing cash balance"), value: year.closing },
          ] },
          { title: t("Постъпления", "Cash in"), fields: [
            { label: t("Нетна заплата", "Take-home pay"), value: record.wages },
            { label: t("Други доходи", "Other income"), value: record.pay - record.wages },
            { label: t("Възстановени разходи и вноски", "Reimbursements and contributions"), value: Math.max(0, -record.obligations) },
            { label: t("Други парични операции", "Other cash transactions"), value: year.received },
          ].filter(field => field.value !== 0) },
          { title: t("Разходи и плащания", "Costs and payments"), fields: [
            ...housingFields(record.housingBreakdown, record.housing),
            { label: t("Всекидневни разходи", "Living costs"), value: -record.essentials },
            { label: t("Учебни такси", "Tuition"), value: -record.tuition },
            { label: t("Здравни вноски", "Health contributions"), value: -record.health },
            { label: t("Вноски по дългове и грижи", "Debt payments and care"), value: -Math.max(0, record.obligations) },
            { label: t("Покупки и други парични операции", "Purchases and other cash transactions"), value: -year.spent },
          ].filter(field => field.value !== 0) },
        ].filter(group => group.fields.length) };
    }
    case "bank":
      return { title: sections.bank, summary: bank.accountOpen ? { label: savings, value: bank.balance } : undefined,
        groups: bank.loan || bank.mortgage ? [{ fields: [
          ...(bank.loan ? [{ label: t("Остатък по личния заем", "Personal loan balance"), value: bank.loan }] : []),
          ...(bank.mortgage ? [{ label: mortgage, value: bank.mortgage }] : []),
        ] }] : undefined,
        actions: actions(s, [
          bank.accountOpen ? "bank.deposit" : "bank.open",
          ...(bank.accountOpen ? ["bank.withdraw", "bank.loan"] : []),
          ...(bank.loan ? ["bank.pay-loan"] : []),
          ...(bank.mortgage ? ["bank.pay-mortgage"] : []),
        ]) };
    case "investments":
    case "fund-market": {
      const offer = page.kind === "fund-market";
      return {
        title: sections[page.kind],
        rows: fundIds.filter(id => offer || assets.funds[id]).map(id => ({
          label: funds[id].title, icon: "trend", page: { kind: "fund", fund: id, ...(offer && { offer: true }) },
          value: offer ? funds[id].contribution : assets.funds[id]?.value,
          hint: funds[id].description,
        })),
      };
    }
    case "fund": {
      const holding = assets.funds[page.fund];
      return {
        title: funds[page.fund].title, note: funds[page.fund].description,
        summary: holding && { label: valuation, value: holding.value },
        groups: holding && [{ fields: [
          { label: t("Вложени средства", "Amount invested"), value: holding.contributed },
          { label: t("Печалба или загуба", "Gain or loss"), value: holding.value - holding.contributed, change: true },
        ] }],
        actions: actions(s, [
          ...(page.offer || holding ? ["asset.invest." + page.fund] : []),
          ...(!page.offer && holding ? ["asset.redeem." + page.fund] : []),
        ]),
      };
    }
    case "acquisitions": {
      const history = currentAcquisitions(s);
      return { title: sections.acquisitions, history, note: history.length ? undefined : t("Още нямаш придобивки.", "You have no acquisitions yet.") };
    }
    case "property": {
      const home = ownedAssetDetails(s, "home");
      const rows: AssetRow[] = [
        ...(home ? [menuRow("real-estate", "home", { hint: home.title, value: home.value })] : []),
        ...investments.map((home): AssetRow => ({
          label: home.title, icon: "home", page: { kind: "investment-property", id: home.id }, value: home.value,
          hint: home.mortgage ? t("Инвестиционно жилище · С ипотека", "Investment home · Mortgaged")
            : t("Инвестиционно жилище", "Investment home"),
        })),
        menuRow("rent-home", "home", { label: lease ? t("Твоята квартира", "Your rental home") : t("Наеми жилище", "Rent a home"),
          hint: lease ? homeLeaseOffers[lease.offer].title : cities[s.city].name }),
        menuRow("realtor", "home", { hint: cities[s.city].name }),
      ];
      return { title: sections.property, rows, portfolioLink: t("Имоти и наеми", "Property & Rentals") };
    }
    case "real-estate":
      return ownershipData(s, "home", ownedAssetDetails(s, "home")?.title ?? sections["real-estate"]);
    case "investment-property": {
      const home = investments.find(item => item.id === page.id);
      if (!home) return { title: sections.property, note: t("Този имот вече не е твой.", "You no longer own this property.") };
      const fields: Field[] = [
        ...(home.mortgage ? [{ label: mortgage, value: home.mortgage }, { label: annualMortgage, value: home.installment }] : []),
        ...(home.annualRent !== undefined ? [{ label: annualRent, value: home.annualRent }] : []),
        ...(home.debt ? [{ label: t("Неплатени разходи", "Outstanding costs"), value: home.debt }] : []),
      ];
      return { title: home.title, summary: { label: valuation, value: home.value }, condition: home.condition,
        status: home.annualRent !== undefined ? t("Отдаден под наем", "Leased")
          : home.listed ? t("Обявен за наем", "Listed for rent") : t("Свободен", "Vacant"),
        groups: fields.length ? [{ fields }] : undefined, portfolioLink: t("Управлявай инвестиционните имоти", "Manage investment properties") };
    }
    case "rent-home":
      return lease ? {
        title: t("Твоята квартира", "Your rental home"),
        note: t(homeLeaseOffers[lease.offer].title.bg + " · " + cities[lease.city].name.bg,
          homeLeaseOffers[lease.offer].title.en + " · " + cities[lease.city].name.en),
        summary: { label: monthlyRent, value: lease.monthly },
        groups: [{ fields: [{ label: depositLabel, value: lease.deposit }, { label: annualRent, value: lease.monthly * 12 }] }],
        actions: actions(s, [homeLeaseEnd]),
      } : {
        title: sections["rent-home"], note: cities[s.city].name,
        rows: homeLeaseIds.map(offer => ({
          label: homeLeaseOffers[offer].title, icon: "home", page: { kind: "lease-offer", offer }, hint: monthlyRent,
          value: homeLeaseQuote(s, offer).monthly,
        })),
      };
    case "lease-offer": {
      const quote = homeLeaseQuote(s, page.offer);
      const offer = homeLeaseOffers[page.offer];
      return { title: offer.title, note: offer.description, summary: { label: monthlyRent, value: quote.monthly },
        groups: [{ fields: [{ label: depositLabel, value: quote.deposit }, { label: annualRent, value: quote.monthly * 12 }] }],
        rows: lease ? [menuRow("rent-home", "home", { label: t("Виж квартирата", "View your rental home") })] : undefined,
        actions: lease ? undefined : actions(s, ["asset.lease.start." + page.offer]) };
    }
    case "realtor":
      return { title: sections.realtor, note: cities[s.city].name, rows: houseIds.map(listing => ({
        label: moduleText("property", `houses.${listing}.title`, houseListings[listing].title),
        icon: "home", value: listingPrice(s.city, listing), page: { kind: "house-offer", listing },
      })) };
    case "house-offer": {
      const price = listingPrice(s.city, page.listing);
      const offer = houseListings[page.listing];
      const bought = bank.ownsHome && bank.homeCity === s.city && assets.home?.listing === page.listing;
      const quote = mortgageQuote(price);
      return {
        title: moduleText("property", `houses.${page.listing}.title`, offer.title), condition: offer.condition,
        note: moduleText("property", `houses.${page.listing}.description`, offer.description),
        summary: { label: priceLabel, value: price },
        groups: bought ? undefined : [{ fields: [
          { label: t("Самоучастие", "Down payment"), value: quote.downPayment },
          { label: annualMortgage, value: quote.installment },
        ] }],
        rows: bought ? [menuRow("real-estate", "home", { label: t("Виж жилището", "View your home") })] : undefined,
        actions: bought ? undefined : actions(s, ["asset.realty.cash." + page.listing, "asset.realty.mortgage." + page.listing]),
      };
    }
    case "other": {
      const rows = otherShops.filter(shop => ownedGoodIds.some(id => goods[id].shop === shop))
        .map(shop => goodsRow(shop, false));
      return { title: sections.other, rows, banner: menuRow("personal-shops", "bag") };
    }
    case "personal-shops":
      return { title: sections["personal-shops"], rows: otherShops.map(shop => goodsRow(shop, true)) };
    case "collection":
    case "shop": {
      const shop = assetShops[page.shop];
      const offer = page.kind === "shop";
      const pool = offer ? goodIds.filter(id => !goods[id].legacy && !assets.goods[id]) : ownedGoodIds;
      const items = pool.filter(id => goods[id].shop === page.shop);
      return {
        title: offer ? shop.title : shop.collection,
        rows: items.map(id => ({
          label: moduleText("property", `goods.${id}.title`, goods[id].title), icon: shopIcons[page.shop],
          value: offer ? goods[id].price : ownedAssetDetails(s, id)?.value,
          hint: assets.goods[id]?.pledge ? t("Заложено", "Pledged") : undefined,
          page: { kind: "good", good: id, offer },
        })),
        banner: offer ? undefined : goodsRow(page.shop, true),
        note: items.length ? undefined : offer ? t("Няма други предложения в момента.", "There are no other offers right now.")
          : t("Още нямаш притежания тук.", "You don’t own anything here yet."),
      };
    }
    case "good": {
      const good = goods[page.good];
      const title = moduleText("property", `goods.${page.good}.title`, good.title);
      if (!page.offer) return ownershipData(s, page.good, title);
      const owned = assets.goods[page.good];
      return {
        title, note: moduleText("property", `goods.${page.good}.description`, good.description), condition: good.condition ?? 100,
        summary: { label: priceLabel, value: good.price },
        groups: !owned ? [{ fields: [{ label: t("Оценка при препродажба днес", "Estimated resale value today"),
          value: Math.round(good.price * Math.max(.2, good.resale)) }] }] : undefined,
        rows: owned ? [{
          label: t("Виж в притежанията", "View in your belongings"), icon: shopIcons[good.shop], page: assetOwnedPage(page.good),
        }] : undefined,
        actions: owned ? undefined : actions(s, ["asset.buy." + page.good]),
      };
    }
    case "recipients": {
      const item = ownedAssetDetails(s, page.item);
      const recipients = transferRecipients(s, page.item);
      return {
        title: t("На кого?", "Choose a recipient"),
        note: item && (recipients.length ? item.title : t("Няма подходящ получател.", "There is no eligible recipient.")),
        actions: recipients.map(person => ({
          ...actions(s, ["asset.transfer." + page.item + "." + person])[0], label: personName(s, person),
        })),
      };
    }
  }
}
