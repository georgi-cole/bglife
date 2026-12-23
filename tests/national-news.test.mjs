import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { installContentModules } from "../src/content/modules.ts";
import { nationalBulletins, nationalNews } from "../src/nationalNews.ts";
import { nationalNewsArchive } from "../src/nationalNewsArchive.ts";
import { nationalNewsCatalogue } from "../src/nationalNewsCatalogue.ts";

test("national news is bilingual and the rotation covers a full life without repetition", () => {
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

test("the shipped reading-room story and Mariya sketches are in the yearly rotation", () => {
  const file = JSON.parse(readFileSync(new URL("../content/modules/national-news.json", import.meta.url), "utf8"));
  assert.ok(!file.latest.some(headline => headline.id === "new-library-room"));
  const expected = new Map([
    ["new-library-room", /Георги Господинов.*Времеубежище/u],
    ["mara-half-kilo", /Мара Отварачката.*500 грама ягоди.*половин кило/u],
    ["archive-mara-bottle-encore", /Мара Отварачката.*бирената реклама|бирената реклама.*Мара Отварачката/u],
  ]);
  for (const [id, cue] of expected) {
    const bundled = [...Object.values(file.archive).flat(), ...Object.values(file.regular).flat()].find(row => row.id === id);
    const fallback = [...Object.values(nationalNewsArchive).flat(), ...Object.values(nationalNewsCatalogue).flat()].find(row => row[0] === id);
    assert.match(bundled.bg, cue);
    assert.deepEqual([bundled.id, bundled.bg, bundled.en], fallback);
  }

  installContentModules({ schemaVersion: 1, files: [{ ...file, latest: [] }] });
  try {
    const current = age => nationalBulletins(11, age, true)[0]?.id;
    assert.notEqual(current(4), current(5));
    assert.deepEqual(nationalBulletins(11, 4, true), nationalBulletins(11, 4, false));
  } finally {
    installContentModules(null);
  }
});

test("an older news release cannot bring back the withdrawn Milen Tsvetkov headline", () => {
  const file = JSON.parse(readFileSync(new URL("../content/modules/national-news.json", import.meta.url), "utf8"));
  const removed = { id: "milkov", bg: "Стар текст за Милен Цветков", en: "Old Milen Tsvetkov story" };
  assert.ok(!JSON.stringify(file).includes(removed.id));
  const old = {
    ...file, latest: [{ ...removed, category: "screen" }],
    regular: { ...file.regular, screen: [removed, ...file.regular.screen.slice(1)] },
  };
  installContentModules({ schemaVersion: 1, files: [old] });
  try {
    assert.equal(nationalBulletins(91, 20, true).length, 1);
    for (let age = 1; age < 132; age++) {
      for (const edition of nationalBulletins(91, age, true)) assert.notEqual(edition.id, removed.id);
    }
  } finally {
    installContentModules(null);
  }
});
