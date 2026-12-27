import { isKin, relativesOf } from "./birthFamily.ts";
import { cities } from "./cities.ts";
import type { City, GameState, PersonId, Text } from "./engine.ts";
import { familyRoll } from "./fertilityModel.ts";
import { changeKinBond } from "./kinActivities.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { childIndex, isChild, isContactId, isKnownPerson, personAge, personName, personRelationship } from "./peopleIdentity.ts";
import type { PeopleId } from "./peopleIdentity.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export type Trip = {
  id: string;
  style: "day" | "weekend" | "abroad";
  destination: Text;
  detail: Text;
  price: number;
  city?: City;
};
export type TripPayment = "split" | "cover";

export const tripStyles: Record<Trip["style"], Text> = {
  day: t("Еднодневна разходка", "Day trip"),
  weekend: t("Уикенд с нощувка", "Weekend away"),
  abroad: t("Почивка в чужбина", "Holiday abroad"),
};

const dayCities = ["sofia", "plovdiv", "varna", "veliko-tarnovo", "tryavna", "gabrovo", "burgas", "ruse"] as const;
const destinations: Trip[] = [
  ...dayCities.map((city): Trip => ({
    id: city, style: "day", city, destination: cities[city].name, price: 6500,
    detail: t("Разходка из града и време за музей.", "A walk through town with time for a museum."),
  })),
  { id: "bansko", style: "weekend", destination: t("Банско", "Bansko"), price: 14000,
    detail: t("Къща за гости и разходка в планината.", "A guesthouse and a walk in the mountains.") },
  { id: "kazanlak", style: "weekend", destination: t("Долината на розите", "Rose Valley"), price: 15500,
    detail: t("Нощувка край Казанлък и отбивка до розовите градини.", "A stay near Kazanlak and a stop at the rose gardens.") },
  { id: "sozopol", style: "weekend", destination: t("Созопол", "Sozopol"), price: 23000,
    detail: t("Две нощувки, море и разходка из Стария град.", "Two nights, the sea, and a walk through the old town.") },
  { id: "thessaloniki", style: "abroad", destination: t("Солун", "Thessaloniki"), price: 29000,
    detail: t("Пътуване с автобус и нощувки близо до крайбрежието.", "A coach trip and a stay near the waterfront.") },
  { id: "rome", style: "abroad", destination: t("Рим", "Rome"), price: 83000,
    detail: t("Полет и нощувки, с време за малките площади.", "Flights and accommodation, with time to see the small piazzas.") },
  { id: "lisbon", style: "abroad", destination: t("Лисабон", "Lisbon"), price: 116000,
    detail: t("Полет и нощувки, и разходка с трамвай край реката.", "Flights, accommodation, and a tram ride above the river.") },
  { id: "tokyo", style: "abroad", destination: t("Токио", "Tokyo"), price: 180000,
    detail: t("Далечен полет, нощувки и вечер в малките квартали.", "A long flight, accommodation, and an evening in the quieter districts.") },
];

const tripById = new Map(destinations.map(trip => [trip.id, trip]));
const minimumAge = (trip: Trip) => trip.style === "day" ? 7 : 18;

export function availableTrips(s: GameState) {
  return destinations.filter(trip => minimumAge(trip) <= s.age && (trip.style !== "day" || trip.city !== s.city));
}

export function travelCompanions(s: GameState) {
  const { partner, childProfiles } = s.lifeSystems.family;
  const ids = new Set<PeopleId>([
    ...(partner ? [partner] : []),
    "friend",
    ...childProfiles.map((_, index) => `child-${index}` as const),
    ...relativesOf(s).map(relative => relative.id),
    "rumi", "niki", "mentor",
  ]);
  return [...ids].filter(person => isKnownPerson(s, person) && !s.deceased[person] && (personAge(s, person) ?? -1) >= 0);
}

export function canSplitTrip(s: GameState, guest: PeopleId) {
  return s.age >= 18 && (personAge(s, guest) ?? -1) >= 18;
}

export function travelActionId(trip: Trip, guest: PeopleId | null, payment: TripPayment = "split") {
  return "holidays.plan." + trip.id + (guest ? "." + guest + "." + payment : "");
}

export function tripQuote(trip: Trip, guest: PeopleId | null, payment: TripPayment) {
  return trip.price * (guest && payment === "cover" ? 2 : 1);
}

function acceptsTrip(s: GameState, trip: Trip, guest: PeopleId, payment: TripPayment) {
  if (isChild(guest) && (personAge(s, guest) ?? 0) < 12) return true;
  const bond = personRelationship(s, guest) ?? 45;
  const budgetPressure = payment === "split" ? Math.min(.25, trip.price / 650_000) : 0;
  const sharedHome = s.lifeSystems.family.partner === guest || isChild(guest);
  const chance = Math.max(.08, Math.min(.98, .16 + bond * .008 + Number(sharedHome) * .09
    + Number(payment === "cover") * .18 - budgetPressure));
  return familyRoll(s.seed, s.age, "trip." + trip.id + "." + guest) < chance;
}

export function travelPlanDefinition(id: string): LifeActivityDefinition | undefined {
  const parts = id.split(".");
  const trip = tripById.get(parts[2]);
  if (!trip || (parts.length !== 3 && parts.length !== 5)) return;
  const guest = parts[3];
  const payment = parts[4] ?? "split";
  if (guest && ((!isContactId(guest) && !isKin(guest)) || (payment !== "split" && payment !== "cover"))) return;
  if (parts.length === 5 && !guest) return;
  const person = (guest || null) as PeopleId | null;
  const price = tripQuote(trip, person, payment as TripPayment);
  const accepted = (s: GameState) => !person || acceptsTrip(s, trip, person, payment as TripPayment);
  return {
    id, category: "holidays", label: trip.destination, description: trip.detail, result: trip.detail,
    minAge: minimumAge(trip), repeatable: true, confirm: true,
    walletDelta: s => accepted(s) ? -price : 0,
    requires: s => {
      if (s.lifeSystems.medicalIssue === "urgent") return t("Първо потърси помощ за спешния проблем.", "Get help for the urgent health issue first.");
      if (trip.style === "day" && trip.city === s.city) return t("Избери друг град.", "Choose another town.");
      if (!person) return null;
      if (!travelCompanions(s).includes(person)) return t("Този човек вече не е достъпен за покана.", "This person is no longer available to invite.");
      if (payment === "split" && !canSplitTrip(s, person)) return t("Поеми разходите за непълнолетния пътник.", "Cover the cost for the underage traveller.");
      if (s.usedActions.includes(id) && !accepted(s)) return t("Вече получи отказ за тази покана.", "This invitation was already declined.");
      return null;
    },
    resolve: s => {
      const guestName = person && personName(s, person);
      if (guestName && !accepted(s)) return {
        result: t(guestName.bg + " отказа поканата за " + trip.destination.bg + ". Няма резервация или разход.",
          guestName.en + " declined the invitation to " + trip.destination.en + ". Nothing was booked or charged."),
        stats: { joy: -1 },
      };
      const firstTrip = !s.history.some(entry => entry.age === s.age && entry.id.startsWith("holidays.plan.") && entry.cashDelta < 0);
      const tripResult = guestName
        ? t("Пътувах до " + trip.destination.bg + " с " + guestName.bg + ". "
          + (payment === "cover" ? "Поех разходите и за двама ни." : "Всеки плати своята част."),
        "I went to " + trip.destination.en + " with " + guestName.en + ". "
          + (payment === "cover" ? "I paid for both of us." : "We each paid our own share."))
        : t("Пътувах до " + trip.destination.bg + ". " + trip.detail.bg, "I went to " + trip.destination.en + ". " + trip.detail.en);
      const bond = firstTrip && person ? Math.min(100, (personRelationship(s, person) ?? 0) + 6) : null;
      const stats = firstTrip ? { joy: trip.style === "abroad" ? 11 : trip.style === "weekend" ? 8 : 5, brains: 3 } : {};
      if (!person || bond === null) return { result: tripResult, stats };
      if (s.lifeSystems.family.partner === person) return { result: tripResult, stats,
        lifeSystems: { ...s.lifeSystems, family: { ...s.lifeSystems.family, bond } } };
      if (isKin(person)) return { result: tripResult, stats, lifeSystems: changeKinBond(s, person, 6) };
      if (isChild(person)) return { result: tripResult, stats,
        lifeSystems: { ...s.lifeSystems, family: { ...s.lifeSystems.family,
          childProfiles: s.lifeSystems.family.childProfiles.map((child, index) => index === childIndex(person) ? { ...child, bond } : child) } } };
      return { result: tripResult, stats,
        ...(!person.startsWith("match-") && person !== "appMatch" && person !== "serviceMatch" && { trust: { [person as PersonId]: 6 } }) };
    },
  };
}

export const soloTravelLabel = t("Пътувам самостоятелно", "Travel on my own");
export const tripPaymentLabels: Record<TripPayment, Text> = {
  split: t("Всеки плаща своята част", "Each pays their own share"),
  cover: t("Плащам и за двама ни", "I pay for both of us"),
};
