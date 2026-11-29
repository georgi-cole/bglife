import type { StatDelta } from "./lifeActivities.ts";
import type { Text } from "./engine.ts";
import type { DeathCause } from "./mortality.ts";
import type { PeopleId } from "./peopleIdentity.ts";

export const gameplayPacks = ["vip", "rentals", "creator", "vampire", "actor", "politics", "writer", "aesthetics"] as const;
export type GameplayPack = typeof gameplayPacks[number];
export const wardrobePacks = ["after-eight-female", "after-eight-male"] as const;
export type WardrobePack = typeof wardrobePacks[number];
export type PremiumProduct = GameplayPack | WardrobePack;

export function isPremiumProduct(value: unknown): value is PremiumProduct {
  return [...gameplayPacks, ...wardrobePacks].some(pack => pack === value);
}

export type PremiumAction = {
  id: string;
  label: Text;
  detail?: Text;
  disabled?: Text;
  input?: Text;
};

export type PremiumView = {
  facts: readonly Text[];
  actions: readonly PremiumAction[];
};

export type PremiumUpdate<State> = {
  state: State;
  cashDelta?: number;
  text: Text;
  deathOf?: { id: PeopleId; cause: DeathCause };
};

export type PremiumYear<State> = {
  state: State;
  cashDelta?: number;
  statsDelta?: StatDelta;
  events?: readonly { id: string; text: Text }[];
};
