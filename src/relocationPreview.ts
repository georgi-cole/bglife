import { cities, inCityBg, type City } from "./cities.ts";
import { moveBlocker, movingCost, type GameState, type Text } from "./engine.ts";
import { homeLeaseQuote } from "./homeLease.ts";
import { pathAmount } from "./pathActions.ts";
import { personCity, personName } from "./peopleIdentity.ts";

export function relocationPreview(life: GameState, destination: City) {
  const cost = movingCost(life);
  const blocked = moveBlocker(life, destination);
  const notes: Text[] = [];
  const lease = life.lifeSystems.homeLease;
  if (lease) notes.push({
    bg: `Сегашният договор приключва и освобождава ${pathAmount(lease.deposit, "bg")} депозит.`,
    en: `Your current lease ends and releases its ${pathAmount(lease.deposit, "en")} deposit.`,
  });
  const room = homeLeaseQuote(life, "room", destination);
  notes.push({
    bg: `Стая ${inCityBg(destination)} е ${pathAmount(room.monthly, "bg")} на месец с депозит ${pathAmount(room.deposit, "bg")}.`,
    en: `A room in ${cities[destination].name.en} is ${pathAmount(room.monthly, "en")} per month with a ${pathAmount(room.deposit, "en")} deposit.`,
  });
  const { partner } = life.lifeSystems.family;
  if (partner && !life.deceased[partner] && life.progressionFrom !== undefined && personCity(life, partner) !== destination) {
    const name = personName(life, partner);
    notes.push({ bg: `С ${name.bg} ще имате отделно решение дали да заживеете в един град.`,
      en: `You and ${name.en} will make a separate decision about living in the same city.` });
  }
  return { cost, blocked, notes };
}
