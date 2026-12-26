import { isCity, type City } from "../cities.ts";
import { CONTENT_ENGINE_VERSION, MAX_PACK_BYTES, MAX_PACK_EVENTS, contentId } from "./schema.ts";
import { MAX_HISTORY_BYTES } from "./historySchema.ts";
import { parseJsonDescriptor, parseModuleDescriptor, type ModuleDescriptor } from "./moduleSchema.ts";

export const MAX_MANIFEST_BYTES = 4 * 1024 * 1024;
export const MAX_ACTIVE_BYTES = 4 * 1024 * 1024;
export const MAX_CACHE_BYTES = 16 * 1024 * 1024;
export const MAX_CACHE_PACKS = 2000;
export const MAX_ACTIVE_PACKS = 8;
export const DEFAULT_CONTENT_URL = "https://raw.githubusercontent.com/georgi-cole/bglife/content-live/manifest.json";

export type PackDescriptor = {
  id: string; path: string; sha256: string; bytes: number; eventCount: number;
  minAge: number; maxAge: number; categories: string[]; cities?: City[];
};
export type ContentManifest = {
  schemaVersion: 1; catalogVersion: string; minEngineVersion: number; enabled: boolean;
  disabledEventIds: string[]; disabledFamilies: string[]; packs: PackDescriptor[];
  modules?: ModuleDescriptor;
  history?: ModuleDescriptor;
  counts?: Record<string, unknown>;
};
export type ContentContext = { age: number; city: City; seed: number; pinnedPackIds?: string[] };
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const integer = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const ids = (v: unknown, max: number): v is string[] => Array.isArray(v) && v.length <= max && v.every(id => contentId(id));

export const parseHistoryDescriptor = (value: unknown) => parseJsonDescriptor(value, "history", MAX_HISTORY_BYTES);

export function parseContentManifest(value: unknown): ContentManifest | null {
  if (!object(value) || value.schemaVersion !== 1 || !integer(value.minEngineVersion, 1, CONTENT_ENGINE_VERSION)
    || typeof value.catalogVersion !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value.catalogVersion)
    || typeof value.enabled !== "boolean" || !ids(value.disabledEventIds, 10_000) || !ids(value.disabledFamilies, 10_000)
    || (value.modules !== undefined && !parseModuleDescriptor(value.modules))
    || (value.history !== undefined && !parseHistoryDescriptor(value.history))
    || !Array.isArray(value.packs) || value.packs.length > 10_000) return null;
  const seen = new Set<string>();
  for (const pack of value.packs) {
    if (!object(pack) || !contentId(pack.id) || seen.has(pack.id) || typeof pack.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(pack.sha256)
      || pack.path !== `packs/${pack.id}.${pack.sha256}.json`
      || !integer(pack.bytes, 1, MAX_PACK_BYTES) || !integer(pack.eventCount, 1, MAX_PACK_EVENTS)
      || !integer(pack.minAge, 0, 131) || !integer(pack.maxAge, pack.minAge, 131)
      || !ids(pack.categories, 32) || pack.categories.length === 0
      || (pack.cities !== undefined && (!Array.isArray(pack.cities) || pack.cities.length === 0 || pack.cities.length > 29 || !pack.cities.every(isCity)))) return null;
    seen.add(pack.id);
  }
  return value as ContentManifest;
}

function rank(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
}

/** Local context is never uploaded. Rotate shards between lives and five-year age bands. */
export function chooseContentPacks(manifest: ContentManifest, context: ContentContext): PackDescriptor[] {
  if (!manifest.enabled) return [];
  const key = `${context.seed}:${context.city}:${Math.floor(context.age / 5)}`;
  const eligible = manifest.packs.filter(pack => pack.minAge <= context.age + 2 && pack.maxAge >= context.age
    && (!pack.cities || pack.cities.includes(context.city)))
    .sort((a, b) => rank(key + a.id) - rank(key + b.id) || a.id.localeCompare(b.id));
  const chosen: PackDescriptor[] = [];
  const categories = new Set<string>();
  let size = 0;
  // Active story arcs keep their shard across rotation, subject to the same hard
  // age/location and download budgets as every other pack.
  for (const id of [...new Set(context.pinnedPackIds ?? [])].filter(id => contentId(id)).slice(0, MAX_ACTIVE_PACKS)) {
    const pack = eligible.find(candidate => candidate.id === id);
    if (!pack || chosen.length >= MAX_ACTIVE_PACKS || size + pack.bytes > MAX_ACTIVE_BYTES) continue;
    chosen.push(pack); size += pack.bytes;
    pack.categories.forEach(topic => categories.add(topic));
  }
  // Current-age packs come before prefetching the next stage. Within each stage,
  // give different topics room before taking another shard from a represented topic.
  for (const future of [false, true]) {
    for (const broaden of [true, false]) {
      for (const pack of eligible) {
        if ((pack.minAge > context.age) !== future || chosen.includes(pack) || chosen.length >= MAX_ACTIVE_PACKS || size + pack.bytes > MAX_ACTIVE_BYTES
          || (broaden && pack.categories.every(topic => categories.has(topic)))) continue;
        chosen.push(pack); size += pack.bytes;
        pack.categories.forEach(topic => categories.add(topic));
      }
    }
  }
  return chosen;
}
