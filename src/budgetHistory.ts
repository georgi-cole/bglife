import type { GameState, Memory } from "./engine.ts";

export function budgetHistory(life: GameState) {
  const years = new Map<number, { budget?: Memory; received: number; spent: number }>();
  let opening = life.cash;
  for (const entry of life.history) {
    opening -= entry.cashDelta;
    const year = years.get(entry.age) ?? { received: 0, spent: 0 };
    if (entry.kind === "year") year.budget = entry;
    else if (entry.cashDelta >= 0) year.received += entry.cashDelta;
    else year.spent -= entry.cashDelta;
    years.set(entry.age, year);
  }
  return [...years.entries()].sort(([a], [b]) => a - b).flatMap(([age, year]) => {
    const start = opening;
    opening += year.received - year.spent + (year.budget?.cashDelta ?? 0);
    return year.budget ? [{ ...year, age, city: year.budget.city, opening: start, closing: opening }] : [];
  }).reverse();
}
