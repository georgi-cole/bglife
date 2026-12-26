import { advance, doLifeActivity, playYear } from "../src/engine.ts";
import { healthCareCase } from "../src/lifeHealth.ts";

// Story and career fixtures can handle emergency visits while building a life.
function stabilized(life, expectedAge) {
  return life.age === expectedAge && healthCareCase(life)?.severity === "urgent"
    ? doLifeActivity(life, "hospital.emergency") : life;
}

export function playYearWithEmergencyCare(life, expectedAge = life.age) {
  return playYear(stabilized(life, expectedAge), expectedAge);
}

export function advanceWithEmergencyCare(life, expectedAge = life.age) {
  return advance(stabilized(life, expectedAge), expectedAge);
}
