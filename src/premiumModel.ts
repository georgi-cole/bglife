import type { StatDelta } from "./lifeActivities.ts";
import type { Text } from "./engine.ts";
import type { DeathCause } from "./mortality.ts";
import type { PeopleId } from "./peopleIdentity.ts";
import type { politicalActionSections, PoliticalCircle } from "./politicalConnections.ts";

export const gameplayPacks = ["vip", "rentals", "creator", "vampire", "actor", "politics", "writer", "aesthetics"] as const;
export type GameplayPack = typeof gameplayPacks[number];
export const wardrobePacks = ["after-eight-female", "after-eight-male"] as const;
export type WardrobePack = typeof wardrobePacks[number];
export type PremiumProduct = GameplayPack | WardrobePack;
export type PremiumRules = 1 | 2;

export type PremiumAgendaEvent = {
  id: string;
  pack?: GameplayPack;
  action?: string;
  title: Text;
  detail: Text;
  cause: Text;
  dueAge: number;
  priority: "family" | "immediate" | "deadline" | "optional";
  participants?: readonly PeopleId[];
  resources?: readonly string[];
};

export type OfficeSettlement = {
  work?: "end";
  creator?: "cancel" | "suspend";
  actor?: "withdraw" | "defer";
  rentals?: "delegate" | "freeze";
};

export function isPremiumProduct(value: unknown): value is PremiumProduct {
  return [...gameplayPacks, ...wardrobePacks].some(pack => pack === value);
}

export type PremiumAction = {
  id: string;
  label: Text;
  detail?: Text;
  disabled?: Text;
  input?: Text;
  section?: keyof typeof politicalActionSections;
};

export type PremiumView = {
  facts: readonly Text[];
  actions: readonly PremiumAction[];
};

export type PremiumUpdate<State> = {
  state: State;
  cashDelta?: number;
  text: Text;
  statsDelta?: StatDelta;
  officeSettlement?: OfficeSettlement;
  deathOf?: { id: PeopleId; cause: DeathCause };
  politicalCircle?: PoliticalCircle;
};

export type PremiumYear<State> = {
  state: State;
  cashDelta?: number;
  statsDelta?: StatDelta;
  events?: readonly { id: string; text: Text }[];
};
