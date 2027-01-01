import type { City, GameState } from "./engine.ts";
import { pathCities } from "./pathCatalog.ts";

// 2026 asking rents for one-bedroom homes, rounded for the simulation.
// Smaller cities use an estimate from the regional wage benchmark.
const benchmarkRent: Partial<Record<City, number>> = {
  sofia: 630, plovdiv: 495, varna: 550, burgas: 450, shumen: 350, "stara-zagora": 350, tryavna: 260,
};

export function cityRent(city: City): number {
  return 100 * (benchmarkRent[city] ?? Math.round(Math.min(420, Math.max(230, pathCities[city].benchmark / 350)) / 5) * 5);
}

// Cap the price drift while long-term wages and pensions still use fixed reference values.
export function householdPriceIndex(life: GameState): number {
  const first = life.commands.find(command => command.kind === "year" && command.householdPrices === 1);
  return 1.025 ** Math.min(20, Math.max(0, life.age - (first?.age ?? life.age)));
}

export function rentAtMarket(life: GameState, city: City, share: number): number {
  return Math.round(cityRent(city) * householdPriceIndex(life) * share / 500) * 500;
}
