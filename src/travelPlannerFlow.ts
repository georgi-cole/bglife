import { cities } from "./cities.ts";
import type { GameState, Text } from "./engine.ts";
import { lifeActivityOption, type LifeActivityOption } from "./lifeActivities.ts";
import { personCity, personName, type PeopleId } from "./peopleIdentity.ts";
import { availableTrips, canSplitTrip, soloTravelLabel, travelActionId, travelCompanions, travelPlanDefinition,
  tripPaymentLabels, tripQuote, tripStyles, type Trip, type TripPayment } from "./travelPlanning.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export const planTripLabel = t("Планирай пътуване", "Plan a trip");
export const planTripDetail = t("Избери място, компания и кой плаща.", "Choose where to go, whom to invite, and who pays.");

export type TravelStep =
  | { kind: "style" }
  | { kind: "destination"; style: Trip["style"] }
  | { kind: "companion"; trip: Trip }
  | { kind: "payment"; trip: Trip; guest: PeopleId };

type TravelRow = {
  id: string;
  label: Text;
  detail?: Text;
  price?: number;
} & ({ next: TravelStep; option?: never; blocked?: never } | { option: LifeActivityOption; next?: never; blocked: Text | null });

type StepView = { title: Text; detail?: Text; rows: TravelRow[]; parent?: TravelStep };

function book(life: GameState, trip: Trip, guest: PeopleId | null, payment: TripPayment): TravelRow {
  const id = travelActionId(trip, guest, payment);
  const option = lifeActivityOption(life, travelPlanDefinition(id)!);
  const price = tripQuote(trip, guest, payment);
  return {
    id, option, price,
    label: guest ? tripPaymentLabels[payment] : soloTravelLabel,
    detail: guest ? t("Заплащане само ако поканата бъде приета.", "You only pay if the invitation is accepted.") : undefined,
    blocked: life.cash < price ? t("Няма достатъчно пари за този вариант.", "There isn't enough money for this option.") : option.blocked,
  };
}

export function travelStepView(life: GameState, step: TravelStep): StepView {
  const trips = availableTrips(life);
  switch (step.kind) {
    case "style": {
      const styles = new Set(trips.map(trip => trip.style));
      return { title: planTripLabel, rows: [...styles].map(style => ({
        id: style, label: tripStyles[style], next: { kind: "destination", style },
      })) };
    }
    case "destination":
      return { title: tripStyles[step.style], detail: t("Цените са за един човек.", "Prices are per person."),
        parent: { kind: "style" }, rows: trips.filter(trip => trip.style === step.style).map(trip => ({
          id: trip.id, label: trip.destination, detail: trip.detail, price: trip.price, next: { kind: "companion", trip },
        })) };
    case "companion":
      return { title: step.trip.destination, detail: t("С кого искаш да пътуваш?", "Who would you like to travel with?"),
        parent: { kind: "destination", style: step.trip.style }, rows: [
          book(life, step.trip, null, "split"),
          ...travelCompanions(life).map((guest): TravelRow => ({
            id: guest, label: personName(life, guest), detail: cities[personCity(life, guest)].name,
            next: { kind: "payment", trip: step.trip, guest },
          })),
        ] };
    case "payment": {
      const guest = personName(life, step.guest);
      return { title: t("Покани " + guest.bg, "Invite " + guest.en), detail: step.trip.destination,
        parent: { kind: "companion", trip: step.trip }, rows: [
          ...(canSplitTrip(life, step.guest) ? [book(life, step.trip, step.guest, "split")] : []),
          book(life, step.trip, step.guest, "cover"),
        ] };
    }
  }
}
