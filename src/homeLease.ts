import { inCityBg } from "./cities.ts";
import type { City, GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { pathAmount } from "./pathActions.ts";
import { rentAtMarket } from "./householdPrices.ts";
import { pathCities } from "./pathCatalog.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export const homeLeaseOffers = {
  room: { title: t("Стая в споделен апартамент", "Room in a shared flat"), rate: .35,
    description: t("Обща кухня и сметки, отделна стая.", "A private room with a shared kitchen and bills.") },
  studio: { title: t("Самостоятелна гарсониера", "Studio flat"), rate: .62,
    description: t("Обзаведено жилище с малка кухня.", "A furnished flat with a small kitchen.") },
  flat: { title: t("Двустаен апартамент", "One-bedroom flat"), rate: .85,
    description: t("Отделна спалня и дневна, подходящи и за семейство.", "A separate bedroom and living room, with space for a family.") },
};

export type HomeLeaseOffer = keyof typeof homeLeaseOffers;
export const homeLeaseIds = Object.keys(homeLeaseOffers) as HomeLeaseOffer[];
export type HomeLease = { offer: HomeLeaseOffer; city: City; monthly: number; deposit: number };

function legacyLeaseQuote(city: City, offer: HomeLeaseOffer): HomeLease {
  const monthly = Math.round(pathCities[city].essentials * homeLeaseOffers[offer].rate / 500) * 500;
  return { offer, city, monthly, deposit: monthly };
}

export function homeLeaseQuote(life: GameState, offer: HomeLeaseOffer, city = life.city): HomeLease {
  const monthly = rentAtMarket(life, city, { room: .48, studio: .72, flat: 1 }[offer]);
  return { offer, city, monthly, deposit: monthly };
}

export const isHomeLeaseStart = (id: string) => id.startsWith("asset.lease.start.");
export const homeLeaseEnd = "asset.lease.end";

function leaseStart(offer: HomeLeaseOffer, quote: (life: GameState, offer: HomeLeaseOffer) => HomeLease): LifeActivityDefinition {
  return {
    id: "asset.lease.start." + offer, category: "assets", minAge: 18, confirm: true,
    exclusive: "home-lease",
    label: t("Подпиши договор за наем", "Sign the lease"), historyTitle: homeLeaseOffers[offer].title,
    description: s => {
      const { monthly, deposit } = quote(s, offer);
      return t(`Депозит ${pathAmount(deposit, "bg")}. Наемът е ${pathAmount(monthly, "bg")} на месец и влиза в годишния бюджет.`,
        `Deposit ${pathAmount(deposit, "en")}. The monthly rent is ${pathAmount(monthly, "en")} and enters your yearly budget.`);
    },
    result: t("Подписах договор за наем и получих ключовете.", "I signed a lease and picked up the keys."),
    requires: s => !s.path ? t("Достъпно в пълния режим на живот.", "Available in full life mode.")
      : s.lifeSystems.homeLease ? t("Първо прекрати настоящия си наем.", "End your current tenancy first.") : null,
    walletDelta: s => s.deposit - quote(s, offer).deposit,
    update: s => ({
      ...s.lifeSystems, homeLease: quote(s, offer),
      ...(s.lifeSystems.householdBudget && { householdBudget: { ...s.lifeSystems.householdBudget, lodging: undefined } }),
    }),
  };
}

const oldLeaseStarts = homeLeaseIds.map(offer => leaseStart(offer, (life, key) => legacyLeaseQuote(life.city, key)));
export const legacyLeaseStart = (id: string) => oldLeaseStarts.find(activity => activity.id === id);

export const homeLeaseActivities: LifeActivityDefinition[] = [
  ...homeLeaseIds.map(offer => leaseStart(offer, homeLeaseQuote)),
  {
    id: homeLeaseEnd, category: "assets", minAge: 18, confirm: true, exclusive: "home-lease-end",
    label: t("Прекрати договора за наем", "End the lease"),
    description: t("Връщаш ключовете и получаваш депозита си обратно.", "Return the keys and get your deposit back."),
    result: t("Върнах ключовете и получих депозита си обратно.", "I returned the keys and got my deposit back."),
    requires: s => s.lifeSystems.homeLease ? null : t("Нямаш договор за наем.", "You don’t have a lease."),
    walletDelta: s => s.lifeSystems.homeLease?.deposit ?? 0,
    update: s => ({ ...s.lifeSystems, homeLease: undefined }),
  },
];

export function settleHomeLease(s: GameState, unpaid: number, ending = s.finished): GameState {
  const lease = s.lifeSystems.homeLease;
  if (!lease || (unpaid <= 0 && !ending)) return s;
  const held = Math.min(lease.deposit, Math.max(0, unpaid));
  const refund = lease.deposit - held;
  return {
    ...s, cash: s.cash + refund, lifeSystems: { ...s.lifeSystems, homeLease: undefined },
    history: [...s.history, {
      id: "home-lease-ended", age: s.age, city: lease.city, kind: "event", witnesses: [], cashDelta: refund,
      title: t("Договорът за наем приключи", "The lease ended"),
      text: held ? t(`Наемът ${inCityBg(lease.city)} остана неплатен. Хазяинът удържа ${pathAmount(held, "bg")} от депозита.`,
        `Some rent went unpaid. The landlord kept ${pathAmount(held, "en")} from the deposit.`)
        : t("Депозитът за квартирата беше върнат.", "The landlord returned the rental deposit."),
    }],
  };
}
