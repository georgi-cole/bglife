import test from "node:test";
import assert from "node:assert/strict";
import { createHistoryDeck, historyFactCopy, historyLocation, historyTopics, totalHistoryFacts } from "../src/bgHistory.ts";

test("the atlas deals 1,000 different sourced bilingual facts with a marker on the map", () => {
  assert.equal(totalHistoryFacts, 1000);
  const draw = createHistoryDeck(() => 0.41);
  const cards = Array.from({ length: totalHistoryFacts }, draw);
  assert.equal(new Set(cards.map(([id]) => id)).size, totalHistoryFacts);
  assert.equal(new Set(cards.map(fact => fact[4])).size, totalHistoryFacts);
  assert.deepEqual(new Set(cards.map(([, topic]) => topic)), new Set(Object.keys(historyTopics)));
  for (const card of cards) {
    for (const language of ["bg", "en"]) {
      const { topic, title, text, source } = historyFactCopy(card, language);
      assert.ok(topic && title && text);
      assert.equal(new URL(source).protocol, "https:");
    }
    const { x, y } = historyLocation(card);
    assert.ok(x > 0 && x < 1 && y > 0 && y < 1, card[0]);
  }
  assert.notEqual(draw()[0], cards.at(-1)[0]);
});
