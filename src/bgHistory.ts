import { editorialFacts } from "./bgHistoryEditorial.ts";
import { catalogueFacts } from "./bgHistoryCatalogue.ts";
import type { Language } from "./sessionCodec.ts";

export const historyTitle = { bg: "BG История", en: "BG History" } as const;

export const historyTopics = {
  history: { bg: "История", en: "History" },
  geography: { bg: "География", en: "Geography" },
  relief: { bg: "Релеф и карст", en: "Terrain and karst" },
  archaeology: { bg: "Археология", en: "Archaeology" },
  culture: { bg: "Култура", en: "Culture" },
  unesco: { bg: "ЮНЕСКО", en: "UNESCO" },
  nature: { bg: "Природа", en: "Nature" },
} as const;

type Topic = keyof typeof historyTopics;
export type HistoryFact = readonly [
  id: string, topic: Topic, titleBg: string, titleEn: string, textBg: string, textEn: string,
  source: string, latitude: number, longitude: number,
];

export const totalHistoryFacts = editorialFacts.length + catalogueFacts.length;

function shuffle<T>(values: readonly T[], random: () => number) {
  const shuffled = values.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function createHistoryDeck(random = Math.random) {
  let deck: HistoryFact[] = [];
  let previous: HistoryFact | undefined;

  return () => {
    if (!deck.length) {
      const stories = shuffle(editorialFacts, random);
      if (stories[0] === previous) [stories[0], stories[1]] = [stories[1], stories[0]];
      const places = shuffle(catalogueFacts, random);
      // Alternate authored stories and mapped discoveries at the start of each cycle.
      const opening = stories.splice(0, 24).flatMap(story => [story, places.pop()!]);
      deck = [...shuffle([...stories, ...places], random), ...opening.reverse()];
    }
    const next = deck.pop()!;
    previous = next;
    return next;
  };
}

export const drawHistoryFact = createHistoryDeck();

export function historyFactCopy(fact: HistoryFact, language: Language) {
  const [, topic, bgTitle, enTitle, bgText, enText, source] = fact;
  return { topic: historyTopics[topic][language], title: language === "bg" ? bgTitle : enTitle,
    text: language === "bg" ? bgText : enText, source };
}

export function historyLocation(fact: HistoryFact) {
  const [, , , , , , , latitude, longitude] = fact;
  return { x: (longitude - 21.45) / 7.7, y: (44.45 - latitude) / 3.5 };
}
