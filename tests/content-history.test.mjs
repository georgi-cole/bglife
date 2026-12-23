import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHistoryDeck, historyFactCopy, historyLocation } from "../src/bgHistory.ts";
import { parseHistoryCatalogue } from "../src/content/historySchema.ts";

const catalogue = parseHistoryCatalogue(JSON.parse(readFileSync(new URL("../content/bg-history.json", import.meta.url), "utf8")));

const sample = ["stone", "owl", "mountain"].map(id => ({
  id, topic: "archaeology", title: { bg: "Факт " + id, en: "Fact " + id },
  text: { bg: "Текст " + id, en: "Text " + id }, source: "https://example.com/" + id,
  latitude: 42, longitude: 25,
}));

test("the atlas deals every published bilingual fact once per cycle with a source and an on-map marker", () => {
  assert.ok(catalogue);
  const draw = createHistoryDeck(() => 0.41);
  const cards = Array.from({ length: catalogue.facts.length }, () => draw(catalogue));
  assert.equal(new Set(cards.map(fact => fact.id)).size, catalogue.facts.length);
  for (const card of cards) {
    for (const language of ["bg", "en"]) {
      const { topic, title, text, source } = historyFactCopy(card, language);
      assert.ok(topic && title && text);
      assert.equal(new URL(source).protocol, "https:");
    }
    const { x, y } = historyLocation(card);
    assert.ok(x > 0 && x < 1 && y > 0 && y < 1, card.id);
  }
  if (cards.length > 1) assert.notEqual(draw(catalogue).id, cards.at(-1).id);
});

test("an update deals only from the latest catalogue, preserving valid IDs already seen", () => {
  const [first, second, third] = sample;
  const draw = createHistoryDeck(() => 0.75);
  const initial = { schemaVersion: 1, facts: [first, second] };
  const shown = draw(initial);
  const update = { schemaVersion: 1, facts: [shown, third] };
  assert.equal(draw(update).id, third.id);
  assert.equal(draw(update).id, shown.id);
  assert.equal(draw({ schemaVersion: 1, facts: [] }), undefined);
  const revised = { ...shown, title: { bg: "Редактирано", en: "Revised" } };
  assert.equal(draw({ schemaVersion: 1, facts: [revised] }).title.en, "Revised");
});

test("history validation rejects invalid sources, duplicate IDs and off-map coordinates, and permits withdrawal", () => {
  const [fact] = sample;
  const parse = (...facts) => parseHistoryCatalogue({ schemaVersion: 1, facts });
  assert.equal(parse({ ...fact, source: "javascript:alert(1)" }), null);
  assert.equal(parse({ ...fact, source: "https://someone:password@example.com/" }), null);
  assert.equal(parse({ ...fact, latitude: 0 }), null);
  assert.equal(parse(fact, fact), null);
  assert.deepEqual(parse(), { schemaVersion: 1, facts: [] });
});
