import { isCity, type City } from "../cities.ts";
import type { Text } from "../engine.ts";
import type { StatDelta } from "../lifeStats.ts";
import { gameplayPacks } from "../premiumModel.ts";
import { workTrackIds, type TrackId } from "../workplaceContent.ts";
import { validContentText } from "./text.ts";

export { validContentText } from "./text.ts";

/** Data only. New operations require a reviewed app release, never downloaded code. */
export const CONTENT_ENGINE_VERSION = 3;
export const MAX_PACK_EVENTS = 250;
export const MAX_PACK_BYTES = 512 * 1024;
export type ContentEffect = { cash?: number; stats?: StatDelta; bond?: number; flags?: string[] };
export type ContentChoice = { id: string; label: Text; result: Text; effect?: ContentEffect };
export const storyModules = ["family", "pregnancy", "fertility", "adoption", "health", "bank", "assets", "pets", "social", "legacy",
  "justice", "acting", "athlete", "creator", "politics", ...gameplayPacks.map(pack => `premium-${pack}` as const)] as const;
export type StoryModule = typeof storyModules[number];
export type ContentConditions = {
  cities?: City[];
  module?: StoryModule;
  employment?: "employed" | "unemployed" | "retired";
  workTracks?: TrackId[];
  schooling?: "school" | "university" | "none";
  relationship?: "single" | "partnered" | "married";
  children?: boolean;
  minCash?: number;
  maxCash?: number;
  flags?: string[];
  without?: string[];
};
export type ContentActor = { role: "friend" | "partner" | "parent" | "sibling" | "child" | "any"; sameCity?: boolean; minBond?: number; minAge?: number; maxAge?: number };
export type RemoteEvent = {
  id: string;
  version: number;
  family: string;
  topic: string;
  minAge: number;
  maxAge: number;
  title: Text;
  variants: { id: string; text: Text }[];
  choices?: ContentChoice[];
  slots?: Record<string, { id: string; text: Text }[]>;
  conditions?: ContentConditions;
  actor?: ContentActor;
  after?: { eventId: string; choiceId?: string; minYears: number; maxYears: number; sameActor?: boolean };
  cooldownYears?: number;
  maxPerLife?: number;
  weight?: number;
  tone?: "warm" | "humour" | "dramatic" | "neutral";
};
export type ContentPack = { schema: 1; id: string; version: string; events: RemoteEvent[] };
export type ContentControl = { enabled?: boolean; disabledEventIds?: string[]; disabledFamilies?: string[] };

export const contentId = (value: unknown, length = 48): value is string =>
  typeof value === "string" && value.length <= length && /^[a-z][a-z0-9-]*$/.test(value);
const obj = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const keys = (value: Record<string, unknown>, allowed: string[]) => Object.keys(value).every(key => allowed.includes(key));
const integer = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const optional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value);
const list = (value: unknown, check: (value: unknown) => boolean, max = 16): value is unknown[] => Array.isArray(value) && value.length <= max && value.every(check);
const oneOf = (value: unknown, values: readonly unknown[]) => values.includes(value);
const flags = (value: unknown) => list(value, flag => typeof flag === "string" && /^content\.[a-z][a-z0-9.-]{0,62}$/.test(flag));
export const validContentEffect = (value: unknown): value is ContentEffect => obj(value)
  && keys(value, ["cash", "stats", "bond", "flags"])
  && optional(value.cash, v => integer(v, -500_000, 500_000))
  && optional(value.bond, v => integer(v, -10, 10))
  && optional(value.flags, flags)
  && optional(value.stats, v => obj(v) && keys(v, ["health", "looks", "joy", "brains", "influence"])
    && Object.values(v).every(n => integer(n, -10, 10)));
export const validContentChoice = (value: unknown): value is ContentChoice => obj(value)
  && keys(value, ["id", "label", "result", "effect"]) && contentId(value.id, 24)
  && validContentText(value.label, 240) && validContentText(value.result)
  && optional(value.effect, validContentEffect);
export const validContentConditions = (value: unknown): value is ContentConditions => obj(value)
  && keys(value, ["cities", "module", "employment", "workTracks", "schooling", "relationship", "children", "minCash", "maxCash", "flags", "without"])
  && optional(value.cities, v => list(v, isCity, 29) && v.length > 0)
  && optional(value.module, v => oneOf(v, storyModules))
  && optional(value.employment, v => oneOf(v, ["employed", "unemployed", "retired"]))
  && optional(value.workTracks, v => list(v, id => oneOf(id, workTrackIds), workTrackIds.length)
    && v.length > 0 && new Set(v).size === v.length)
  && (value.workTracks === undefined || value.employment === undefined || value.employment === "employed")
  && optional(value.schooling, v => oneOf(v, ["school", "university", "none"]))
  && optional(value.relationship, v => oneOf(v, ["single", "partnered", "married"]))
  && optional(value.children, v => typeof v === "boolean")
  && optional(value.minCash, v => integer(v, -1_000_000_000, 1_000_000_000))
  && optional(value.maxCash, v => integer(v, -1_000_000_000, 1_000_000_000))
  && (value.minCash === undefined || value.maxCash === undefined || Number(value.minCash) <= Number(value.maxCash))
  && optional(value.flags, flags) && optional(value.without, flags);
export const validContentActor = (value: unknown): value is ContentActor => obj(value)
  && keys(value, ["role", "sameCity", "minBond", "minAge", "maxAge"])
  && oneOf(value.role, ["friend", "partner", "parent", "sibling", "child", "any"])
  && optional(value.sameCity, v => typeof v === "boolean") && optional(value.minBond, v => integer(v, 0, 100))
  && optional(value.minAge, v => integer(v, 0, 131)) && optional(value.maxAge, v => integer(v, 0, 131))
  && (value.minAge === undefined || value.maxAge === undefined || Number(value.minAge) <= Number(value.maxAge));
const unique = (values: { id: string }[]) => new Set(values.map(value => value.id)).size === values.length;

export function validRemoteEvent(value: unknown): value is RemoteEvent {
  if (!obj(value) || !keys(value, ["id", "version", "family", "topic", "minAge", "maxAge", "title", "variants", "choices", "slots", "conditions", "actor", "after", "cooldownYears", "maxPerLife", "weight", "tone"])
    || !contentId(value.id) || !integer(value.version, 1, 100_000) || !contentId(value.family) || !contentId(value.topic)
    || !integer(value.minAge, 0, 131) || !integer(value.maxAge, value.minAge, 131) || !validContentText(value.title, 180)
    || !list(value.variants, v => obj(v) && keys(v, ["id", "text"]) && contentId(v.id, 24) && validContentText(v.text), 32)
    || !value.variants.length || !unique(value.variants as { id: string }[])
    || !optional(value.choices, v => list(v, validContentChoice, 5) && (v.length === 0 || v.length >= 2) && unique(v as ContentChoice[]))
    || !optional(value.conditions, validContentConditions) || !optional(value.actor, validContentActor)
    || !optional(value.cooldownYears, v => integer(v, 1, 131)) || !optional(value.maxPerLife, v => integer(v, 1, 8))
    || !optional(value.weight, v => typeof v === "number" && Number.isFinite(v) && v >= .01 && v <= 100)
    || !optional(value.tone, v => oneOf(v, ["warm", "humour", "dramatic", "neutral"]))) return false;
  if (value.after !== undefined) {
    const after = value.after;
    if (!obj(after) || !keys(after, ["eventId", "choiceId", "minYears", "maxYears", "sameActor"])
      || !contentId(after.eventId) || after.eventId === value.id || !optional(after.choiceId, v => contentId(v, 24))
      || !integer(after.minYears, 1, 80) || !integer(after.maxYears, after.minYears, 100)
      || !optional(after.sameActor, v => typeof v === "boolean") || (after.sameActor && !value.actor)) return false;
  }
  if (value.slots !== undefined && (!obj(value.slots) || Object.keys(value.slots).length > 6
    || !Object.entries(value.slots).every(([name, options]) => /^[a-z][a-zA-Z0-9]{0,23}$/.test(name) && !["actor", "city", "__proto__", "constructor", "prototype"].includes(name)
      && list(options, v => obj(v) && keys(v, ["id", "text"]) && contentId(v.id, 24) && validContentText(v.text, 500), 32)
      && options.length > 0 && unique(options as { id: string }[])))) return false;
  const event = value as RemoteEvent;
  const texts = [event.title, ...event.variants.map(row => row.text), ...(event.choices ?? []).flatMap(choice => [choice.label, choice.result])];
  const known = new Set(["city", ...(event.actor ? ["actor"] : []), ...Object.keys(event.slots ?? {})]);
  for (const text of texts) {
    for (const language of ["bg", "en"] as const) {
      const tokens = [...text[language].matchAll(/\{\{([^{}]+)\}\}/g)].map(match => match[1]);
      if (tokens.some(token => !known.has(token)) || /[{}]/.test(text[language].replace(/\{\{[^{}]+\}\}/g, ""))) return false;
    }
    const bg = [...text.bg.matchAll(/\{\{([^{}]+)\}\}/g)].map(match => match[1]).sort().join("|");
    const en = [...text.en.matchAll(/\{\{([^{}]+)\}\}/g)].map(match => match[1]).sort().join("|");
    if (bg !== en) return false;
  }
  for (const options of Object.values(event.slots ?? {})) {
    if (options.some(option => /[{}]/.test(option.text.bg + option.text.en))) return false;
  }
  return true;
}

export function parseContentPack(value: unknown): ContentPack | null {
  if (!obj(value) || !keys(value, ["schema", "id", "version", "events"]) || value.schema !== 1 || !contentId(value.id)
    || typeof value.version !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value.version)
    || !list(value.events, validRemoteEvent, MAX_PACK_EVENTS) || !value.events.length || !unique(value.events as RemoteEvent[])) return null;
  return value as ContentPack;
}
