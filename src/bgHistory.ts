import { historyBounds, historyTopics, type HistoryCatalogue, type HistoryFact } from "./content/historySchema.ts";
import type { Language } from "./sessionCodec.ts";

export const historyTitle = { bg: "BG История", en: "BG History" } as const;

let currentCatalogue: HistoryCatalogue | null = null;
const listeners = new Set<() => void>();

export function installHistoryCatalogue(catalogue: HistoryCatalogue | null) {
  if (currentCatalogue === catalogue) return;
  currentCatalogue = catalogue;
  listeners.forEach(listener => listener());
}

export const historyCatalogueSnapshot = () => currentCatalogue;

export function subscribeHistoryCatalogue(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function shuffle<T>(values: readonly T[], random: () => number) {
  const shuffled = values.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function createHistoryDeck(random = Math.random) {
  let active: HistoryCatalogue | null = null;
  let deck: HistoryFact[] = [];
  let previous: string | undefined;
  const seen = new Set<string>();

  return (catalogue: HistoryCatalogue | null) => {
    if (catalogue !== active) {
      active = catalogue;
      deck = [];
      const availableIds = new Set(catalogue?.facts.map(fact => fact.id));
      for (const id of seen) if (!availableIds.has(id)) seen.delete(id);
    }
    if (!catalogue?.facts.length) return;
    if (!deck.length) {
      let available = catalogue.facts.filter(fact => !seen.has(fact.id));
      if (!available.length) {
        seen.clear();
        available = [...catalogue.facts];
      }
      const stories = shuffle(available.filter(fact => fact.featured), random);
      const places = shuffle(available.filter(fact => !fact.featured), random);
      // Start a cycle with a mix of authored stories and mapped discoveries.
      const opening = stories.splice(0, Math.min(24, places.length)).flatMap(story => [story, places.pop()!]);
      const next = [...opening, ...shuffle([...stories, ...places], random)];
      if (next.length > 1 && next[0].id === previous) [next[0], next[1]] = [next[1], next[0]];
      deck = next.reverse();
    }
    const next = deck.pop()!;
    seen.add(next.id);
    previous = next.id;
    return next;
  };
}

export const drawHistoryFact = createHistoryDeck();

export function historyFactCopy(fact: HistoryFact, language: Language) {
  return { topic: historyTopics[fact.topic][language], title: fact.title[language], text: fact.text[language], source: fact.source };
}

export function historyLocation(fact: HistoryFact) {
  const { south, north, west, east } = historyBounds;
  return { x: (fact.longitude - west) / (east - west), y: (north - fact.latitude) / (north - south) };
}

export const historyUnavailableCopy = {
  empty: { bg: "В момента няма публикувани факти.", en: "There are no published facts at the moment." },
  loading: { bg: "Зареждаме фактите…", en: "Loading facts…" },
  offline: { bg: "Свържи се с интернет за първото зареждане на фактите.", en: "Connect to the internet to download the facts for the first time." },
} as const;
