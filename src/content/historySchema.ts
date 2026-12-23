import type { Text } from "../engine.ts";
import { isRecord, validContentText } from "./text.ts";

export const MAX_HISTORY_BYTES = 2 * 1024 * 1024;
export const historyBounds = { south: 40.95, north: 44.45, west: 21.45, east: 29.15 } as const;

export const historyTopics = {
  history: { bg: "История", en: "History" },
  geography: { bg: "География", en: "Geography" },
  relief: { bg: "Релеф и карст", en: "Terrain and karst" },
  archaeology: { bg: "Археология", en: "Archaeology" },
  culture: { bg: "Култура", en: "Culture" },
  unesco: { bg: "ЮНЕСКО", en: "UNESCO" },
  nature: { bg: "Природа", en: "Nature" },
} as const;

export type HistoryFact = {
  id: string;
  topic: keyof typeof historyTopics;
  title: Text;
  text: Text;
  source: string;
  latitude: number;
  longitude: number;
  featured?: boolean;
};

export type HistoryCatalogue = { schemaVersion: 1; facts: readonly HistoryFact[] };

const factKeys = new Set(["id", "topic", "title", "text", "source", "latitude", "longitude", "featured"]);
const within = (value: unknown, min: number, max: number) => typeof value === "number" && value > min && value < max;

function isHttpsSource(value: unknown): boolean {
  if (typeof value !== "string" || value.length > 2000 || !/^https:\/\//.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

export function parseHistoryCatalogue(value: unknown): HistoryCatalogue | null {
  if (!isRecord(value) || value.schemaVersion !== 1 || Object.keys(value).length !== 2
    || !Array.isArray(value.facts) || value.facts.length > 5000) return null;
  const ids = new Set<string>();
  for (const fact of value.facts) {
    if (!isRecord(fact) || !Object.keys(fact).every(key => factKeys.has(key))
      || typeof fact.id !== "string" || !/^[a-z][a-z0-9-]{0,62}$/.test(fact.id) || ids.has(fact.id)
      || typeof fact.topic !== "string" || !Object.hasOwn(historyTopics, fact.topic)
      || !validContentText(fact.title, 180) || !validContentText(fact.text, 1200)
      || !isHttpsSource(fact.source)
      || !within(fact.latitude, historyBounds.south, historyBounds.north)
      || !within(fact.longitude, historyBounds.west, historyBounds.east)
      || (Object.hasOwn(fact, "featured") && typeof fact.featured !== "boolean")) return null;
    ids.add(fact.id);
  }
  return value as HistoryCatalogue;
}
