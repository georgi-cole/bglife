import { doLifeActivity, playYear } from "../src/engine.ts";
import { healthCareCase } from "../src/lifeHealth.ts";

// Story and career fixtures can handle emergency visits while building a life.
export function playYearWithEmergencyCare(life, expectedAge = life.age) {
  const ready = life.age === expectedAge && healthCareCase(life)?.severity === "urgent"
    ? doLifeActivity(life, "hospital.emergency") : life;
  return playYear(ready, expectedAge);
}
