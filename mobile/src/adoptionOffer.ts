import { getLifeActivities, type GameState } from "../../src/engine.ts";
import { adoptionStatus } from "../../src/reproduction.ts";

export function adoptionOfferFor(life: GameState) {
  if (life.lifeSystems.reproduction.adoption?.stage !== "offer") return null;
  const options = getLifeActivities(life).filter(option => option.id === "adoption.start-placement" || option.id === "adoption.decline");
  return options.length > 0 ? { match: adoptionStatus(life), options } : null;
}
