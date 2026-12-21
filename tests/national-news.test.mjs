import assert from "node:assert/strict";
import test from "node:test";

import { nationalNews } from "../src/nationalNews.ts";
import { nationalNewsCatalogue } from "../src/nationalNewsCatalogue.ts";

test("national satire is bilingual and the rotation covers a full life without repetition", () => {
  const headlines = Object.values(nationalNewsCatalogue).flat();
  assert.equal(headlines.length, 168);
  assert.equal(new Set(headlines.map(([id]) => id)).size, headlines.length);
  assert.ok(headlines.every(([, bg, en]) => bg.trim() && en.trim()));
  assert.equal(nationalNews(91, 0), null);
  const run = seed => Array.from({ length: 131 }, (_, index) => nationalNews(seed, index + 1));
  assert.deepEqual(run(93), run(93));
  assert.notDeepEqual(run(93), run(91));
  for (const seed of [0, 5, 91, 93, 0xffffffff]) {
    const editions = run(seed);
    assert.equal(new Set(editions.map(edition => edition.id)).size, editions.length);
    assert.equal(new Set(editions.slice(0, 6).map(edition => edition.category.bg)).size, 6);
  }
});
