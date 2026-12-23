import { isCity, type City } from "../cities.ts";
import type { Text } from "../engine.ts";
import { isRecord, validContentText } from "./text.ts";

export const MAX_MODULE_BYTES = 1024 * 1024;
const MAX_MODULE_FILES = 64;
export const newsCategories = ["politics", "society", "online", "music", "screen", "sport"] as const;
export type NewsCategory = typeof newsCategories[number];
export type Headline = Text & { id: string };
export type NewsPool = Record<NewsCategory, readonly Headline[]>;

type NationalNews = {
  schemaVersion: 1; id: "national-news"; kind: "national-news";
  archive: NewsPool; regular: NewsPool;
  latest: readonly (Headline & { category: NewsCategory })[];
};
type Journal = {
  schemaVersion: 1; id: "journal"; kind: "journal";
  activityMoments: Record<string, readonly Text[]>;
  quietYears: { early: readonly Text[]; later: readonly Text[] };
};
type CityPlaces = {
  schemaVersion: 1; id: "city-places"; kind: "city-places";
  places: Partial<Record<City, readonly Text[]>>;
};
type ModuleCopy = {
  schemaVersion: 1; id: string; kind: "copy";
  strings: Record<string, Text>;
};
export type ModuleFile = NationalNews | Journal | CityPlaces | ModuleCopy;
export type ModuleBundle = { schemaVersion: 1; files: ModuleFile[] };
export type ModuleDescriptor = { path: string; sha256: string; bytes: number };

const matchesKeys = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const id = (value: unknown): value is string => typeof value === "string" && /^[a-z][a-z0-9-]{0,62}$/.test(value);
const copyKey = (key: string) => /^[a-z0-9][a-z0-9._-]{0,119}$/.test(key);
const isCategory = (value: unknown) => newsCategories.some(category => category === value);

function headlines(value: unknown, seen: Set<string>, latest = false): boolean {
  return Array.isArray(value) && value.length <= (latest ? 5 : 250) && value.every(row => {
    if (!isRecord(row) || !matchesKeys(row, latest ? ["id", "bg", "en", "category"] : ["id", "bg", "en"])
      || !id(row.id) || seen.has(row.id) || !validContentText({ bg: row.bg, en: row.en }, 800)
      || (latest && !isCategory(row.category))) return false;
    seen.add(row.id);
    return true;
  });
}

function validNews(value: Record<string, unknown>): boolean {
  if (!matchesKeys(value, ["schemaVersion", "id", "kind", "archive", "regular", "latest"])) return false;
  const seen = new Set<string>();
  return [value.archive, value.regular].every(pool => isRecord(pool) && matchesKeys(pool, newsCategories)
    && newsCategories.every(category => headlines(pool[category], seen))) && headlines(value.latest, seen, true);
}

function textList(value: unknown, max: number, min = 0, textValid = validContentText): boolean {
  return Array.isArray(value) && value.length >= min && value.length <= max && value.every(text => textValid(text));
}

function validMoment(value: unknown): value is Text {
  if (!validContentText(value)) return false;
  const slots = (text: string) => text.match(/\{[a-z]+\}/g)?.sort().join() ?? "";
  const invalid = (text: string) => /[{}]/.test(text.replace(/\{(?:place|with|for)\}/g, ""));
  return !invalid(value.bg) && !invalid(value.en) && slots(value.bg) === slots(value.en);
}

export function parseModuleFile(value: unknown): ModuleFile | null {
  if (!isRecord(value) || value.schemaVersion !== 1 || !id(value.id)) return null;
  switch (value.kind) {
    case "national-news":
      return value.id === value.kind && validNews(value) ? value as NationalNews : null;
    case "journal": {
      const { activityMoments, quietYears } = value;
      if (value.id !== value.kind || !matchesKeys(value, ["schemaVersion", "id", "kind", "activityMoments", "quietYears"])
        || !isRecord(activityMoments) || Object.keys(activityMoments).length > 500
        || !Object.entries(activityMoments).every(([key, lines]) => copyKey(key) && textList(lines, 32, 0, validMoment))
        || !isRecord(quietYears) || !matchesKeys(quietYears, ["early", "later"])
        || !textList(quietYears.early, 32, 1) || !textList(quietYears.later, 32, 1)) return null;
      return value as Journal;
    }
    case "city-places":
      return value.id === value.kind && matchesKeys(value, ["schemaVersion", "id", "kind", "places"]) && isRecord(value.places)
        && Object.entries(value.places).every(([city, places]) => isCity(city) && textList(places, 40, 1)) ? value as CityPlaces : null;
    case "copy":
      return matchesKeys(value, ["schemaVersion", "id", "kind", "strings"]) && isRecord(value.strings)
        && Object.keys(value.strings).length <= 2500 && Object.entries(value.strings).every(([key, text]) => copyKey(key) && validContentText(text))
        ? value as ModuleCopy : null;
    default:
      return null;
  }
}

export function parseModuleBundle(value: unknown): ModuleBundle | null {
  if (!isRecord(value) || !matchesKeys(value, ["schemaVersion", "files"]) || value.schemaVersion !== 1
    || !Array.isArray(value.files) || value.files.length > MAX_MODULE_FILES) return null;
  const files = value.files.map(parseModuleFile);
  if (!files.every(file => file !== null) || new Set(files.map(file => file.id)).size !== files.length) return null;
  return { schemaVersion: 1, files };
}

export function parseJsonDescriptor(value: unknown, directory: string, limit: number): ModuleDescriptor | null {
  if (!isRecord(value) || !matchesKeys(value, ["path", "sha256", "bytes"]) || typeof value.sha256 !== "string"
    || !/^[a-f0-9]{64}$/.test(value.sha256) || value.path !== `${directory}/${value.sha256}.json`
    || typeof value.bytes !== "number" || !Number.isSafeInteger(value.bytes) || value.bytes < 1 || value.bytes > limit) return null;
  return value as ModuleDescriptor;
}

export const parseModuleDescriptor = (value: unknown) => parseJsonDescriptor(value, "modules", MAX_MODULE_BYTES);
