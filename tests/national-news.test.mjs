import assert from "node:assert/strict";
import test from "node:test";

import { nationalNews } from "../src/nationalNews.ts";
import { nationalNewsArchive } from "../src/nationalNewsArchive.ts";
import { nationalNewsCatalogue } from "../src/nationalNewsCatalogue.ts";

test("national satire is bilingual and the rotation covers a full life without repetition", () => {
  const archive = Object.values(nationalNewsArchive).flat();
  const regular = Object.values(nationalNewsCatalogue).flat();
  const headlines = [...archive, ...regular];
  assert.ok(archive.length >= 100);
  assert.equal(new Set(headlines.map(([id]) => id)).size, headlines.length);
  assert.ok(headlines.every(([, bg, en]) => bg.trim() && en.trim()));
  assert.equal(nationalNews(91, 0), null);
  const run = seed => Array.from({ length: 131 }, (_, index) => nationalNews(seed, index + 1));
  assert.deepEqual(run(93), run(93));
  assert.notDeepEqual(run(93), run(91));
  const seen = new Set();
  const archiveIds = new Set(archive.map(([id]) => id));
  for (const id of ["archive-mizhav-remix", "archive-seveneighths-last", "archive-lili-film-cut", "archive-lili-crowdfund", "archive-vuleva-paywall", "archive-vuleva-yellow"]) {
    assert.ok(archiveIds.has(id));
  }
  for (const seed of [...Array.from({ length: 256 }, (_, i) => i), 0xffffffff]) {
    const editions = run(seed);
    assert.equal(new Set(editions.map(edition => edition.id)).size, editions.length);
    assert.equal(new Set(editions.slice(0, 6).map(edition => edition.category.bg)).size, 6);
    assert.ok(editions.slice(0, 6).every(edition => archiveIds.has(edition.id)));
    editions.forEach(edition => seen.add(edition.id));
  }
  assert.deepEqual(seen, new Set(headlines.map(([id]) => id)));
});
