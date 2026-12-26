import { createHash } from "node:crypto";
import { once } from "node:events";
import { expect, test as base } from "@playwright/test";
import { builtGameServer, sitePath } from "./serve-built-game.mjs";
import { decodeSave, newLife, startCareerLife } from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "../tests/play-year.mjs";
import { serialize } from "../src/sessionCodec.ts";
import { DEFAULT_CONTENT_URL } from "../src/content/manifest.ts";
import { newsCategories } from "../src/content/moduleSchema.ts";
import { CONTENT_REFRESH_INTERVAL } from "../src/content/remoteClient.ts";
import { clearContentPacks, installContentPacks } from "../src/content/runtime.ts";

const t = (bg, en) => ({ bg, en });
const samplePack = {
  schema: 1, id: "browser-stories", version: "browser-v1",
  events: ["book", "letter", "photo"].map((item, index) => ({
    id: "browser-" + item, version: 1, family: "browser-" + item, topic: "community", minAge: 4, maxAge: 131,
    title: t("История за " + item, "Downloaded " + item + " story"),
    variants: [{ id: "first", text: t("Намерихме спомен " + index + " пред блока.", "We found keepsake " + index + " outside the building.") }],
    choices: [
      { id: "keep", label: t("Запази спомена", "Keep the keepsake"), result: t("Запазих спомена " + index + ".", "I kept keepsake " + index + "."), effect: { stats: { joy: 2 } } },
      { id: "share", label: t("Сподели историята", "Share the story"), result: t("Разказах историята " + index + ".", "I shared story " + index + "."), effect: { stats: { influence: 1 } } },
    ],
  })),
};
const packText = JSON.stringify(samplePack);
const digest = createHash("sha256").update(packText).digest("hex");
const packPath = `packs/${samplePack.id}.${digest}.json`;
const packUrl = new URL(packPath, DEFAULT_CONTENT_URL).href;
const manifest = enabled => ({
  schemaVersion: 1, catalogVersion: enabled ? "browser-v1" : "browser-v2", minEngineVersion: 1, enabled,
  disabledEventIds: [], disabledFamilies: [],
  packs: [{ id: samplePack.id, path: packPath, sha256: digest, bytes: Buffer.byteLength(packText),
    eventCount: samplePack.events.length, minAge: 4, maxAge: 131, categories: ["community"] }],
});

// Derive a valid pre-event checkpoint using the same real engine, without editing its save state.
function checkpoint() {
  installContentPacks([samplePack]);
  let life = startCareerLife(newLife(112, null, "sofia"));
  for (let count = 0; count < 20; count++) {
    const next = playYear(life);
    if (next.content?.pending) {
      clearContentPacks();
      return { session: serialize({ life, album: [] }), selected: next.content.pending, age: life.age };
    }
    life = next;
  }
  clearContentPacks();
  throw new Error("Test fixture did not produce an eligible year");
}
const fixture = checkpoint();

const test = base.extend({
  baseURL: async ({}, use) => {
    const server = builtGameServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try { await use(`http://127.0.0.1:${server.address().port}${sitePath}`); }
    finally { await new Promise(resolve => server.close(resolve)); }
  },
});

async function installSavedLife(page) {
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  }, fixture.session);
}
async function savedLife(page) {
  return JSON.parse(await page.evaluate(() => JSON.parse(localStorage.getItem("bglife.journal.v1")).life));
}
async function storyServer(page, mode = { enabled: true, connected: true }) {
  const requests = { manifest: 0, pack: 0 };
  await page.route("https://raw.githubusercontent.com/georgi-cole/bglife/content-live/**", async route => {
    const url = route.request().url();
    const headers = { "access-control-allow-origin": "*", "cache-control": "no-store" };
    if (url === DEFAULT_CONTENT_URL) {
      requests.manifest++;
      if (!mode.connected) return route.abort("internetdisconnected");
      return route.fulfill({ contentType: "application/json", headers, body: JSON.stringify({
        ...manifest(mode.enabled), ...(mode.modules && { modules: mode.modules.descriptor }),
        ...(mode.history && { history: mode.history.descriptor }),
      }) });
    }
    if (url === packUrl) {
      requests.pack++;
      if (!mode.connected) return route.abort("internetdisconnected");
      return route.fulfill({ contentType: "application/json", headers, body: packText });
    }
    if (mode.modules && url === new URL(mode.modules.descriptor.path, DEFAULT_CONTENT_URL).href) {
      if (!mode.connected) return route.abort("internetdisconnected");
      return route.fulfill({ contentType: "application/json", headers, body: mode.modules.text });
    }
    if (mode.history && url === new URL(mode.history.descriptor.path, DEFAULT_CONTENT_URL).href) {
      if (!mode.connected) return route.abort("internetdisconnected");
      return route.fulfill({ contentType: "application/json", headers, body: mode.history.text });
    }
    throw new Error("Unexpected story request " + url);
  });
  return { mode, requests };
}

function newsRelease(...latest) {
  const pools = Object.fromEntries(newsCategories.map(category => [category, []]));
  const text = JSON.stringify({ schemaVersion: 1, files: [{ schemaVersion: 1, id: "national-news", kind: "national-news",
    archive: pools, regular: pools, latest }] });
  const sha256 = createHash("sha256").update(text).digest("hex");
  return { text, descriptor: { path: `modules/${sha256}.json`, bytes: Buffer.byteLength(text), sha256 } };
}
async function cachedContent(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open("bulgarity-content-v1", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction("catalogue", "readonly").objectStore("catalogue").get("active");
      request.onerror = () => { db.close(); reject(request.error); };
      request.onsuccess = () => {
        db.close();
        resolve(request.result ? JSON.parse(request.result) : null);
      };
    };
  }));
}
const cachedManifestVersion = async page => (await cachedContent(page))?.manifest?.catalogVersion;
async function resume(page) {
  await page.getByRole("button", { name: /^Continue/ }).tap();
}
async function advanceRemoteScene(page) {
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(new RegExp("^" + (fixture.age + 1) + "(?!\\d)"));
  const entry = page.locator(`[data-event-id="remote-content.${fixture.selected.eventId}"]`);
  await expect(entry).toContainText(fixture.selected.text.en);
  await entry.getByRole("button", { name: "See options" }).tap();
  const dialog = page.locator('dialog[data-kind="content"]');
  await expect(dialog.getByRole("heading")).toHaveText(fixture.selected.title.en);
  await dialog.getByRole("button", { name: "Keep the keepsake", exact: true }).tap();
  await expect(dialog).toHaveCount(0);
  return entry;
}

test("downloaded stories appear as real choices and persist exactly through an offline reload", async ({ page }) => {
  const service = await storyServer(page);
  await installSavedLife(page);
  await page.goto("./");
  await resume(page);
  await expect.poll(() => service.requests.pack).toBe(1);
  await expect.poll(() => cachedManifestVersion(page)).toBe("browser-v1");
  await page.getByTestId("settings").tap();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings).toBeVisible();
  await expect(settings.getByText("Stories and events")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Refresh stories" })).toHaveCount(0);
  await settings.getByRole("button", { name: "Close", exact: true }).tap();
  const entry = await advanceRemoteScene(page);
  const beforeReload = await savedLife(page);
  const last = beforeReload.commands.at(-1);
  expect(last).toMatchObject({ kind: "action", id: `remote-content.${fixture.selected.eventId}.keep` });
  const decoded = decodeSave(JSON.stringify(beforeReload));
  expect(decoded.content.seen[0].choiceId).toBe("keep");
  const visibleText = await entry.innerText();

  service.mode.connected = false;
  await page.reload();
  await resume(page);
  await expect(entry).toHaveText(visibleText, { useInnerText: true });
  expect(await savedLife(page)).toEqual(beforeReload);
  await expect(page.locator(`[data-event-id="remote-content.${fixture.selected.eventId}.keep"]`)).toHaveCount(1);
});

test("the background check applies a published disable switch and caches it for offline play", async ({ page }) => {
  const service = await storyServer(page);
  await installSavedLife(page);
  await page.clock.install();
  await page.goto("./");
  await resume(page);
  await expect.poll(() => service.requests.pack).toBe(1);
  await expect.poll(() => cachedManifestVersion(page)).toBe("browser-v1");

  service.mode.enabled = false;
  await page.clock.fastForward(CONTENT_REFRESH_INTERVAL + 1_000);
  await expect.poll(() => cachedManifestVersion(page)).toBe("browser-v2");
  await page.getByTestId("advance").tap();
  expect((await savedLife(page)).commands.at(-1)).toMatchObject({ kind: "year", contentEvent: null });
  await expect(page.locator('[data-event-id^="remote-content."]')).toHaveCount(0);

  service.mode.connected = false;
  await page.evaluate(saved => localStorage.setItem("bglife.journal.v1", saved), fixture.session);
  await page.reload();
  await resume(page);
  await page.getByTestId("advance").tap();
  expect((await savedLife(page)).commands.at(-1)).toMatchObject({ kind: "year", contentEvent: null });
  await expect(page.locator('[data-event-id^="remote-content."]')).toHaveCount(0);
});

test("first launch without a downloaded library keeps the original game playable", async ({ page }) => {
  await storyServer(page, { enabled: true, connected: false });
  await installSavedLife(page);
  await page.goto("./");
  await resume(page);
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(new RegExp("^" + (fixture.age + 1) + "(?!\\d)"));
  await expect(page.locator(`[data-life-year="${fixture.age + 1}"] > ul.life-entries`)).toContainText(/\S/);
  expect((await savedLife(page)).commands.at(-1)).toMatchObject({ kind: "year", contentEvent: null });
  await expect(page.locator('[data-event-id^="remote-content."]')).toHaveCount(0);
});

test("national headlines can be added, edited and removed in an open journal and restored offline", async ({ page }) => {
  const first = { id: "library-reopens", category: "society", ...t("Библиотеката отвори за читатели.", "The library reopened to readers.") };
  const revised = { ...first, ...t("Библиотеката отвори нова читалня.", "The library opened a new reading room.") };
  const next = { id: "park-festival", category: "music", ...t("В парка започна фестивалът.", "The festival began in the park.") };
  const service = await storyServer(page, { enabled: true, connected: true, modules: newsRelease(first) });
  await installSavedLife(page);
  await page.clock.install();
  await page.goto("./");
  await resume(page);
  const bulletin = page.locator(`[data-life-year="${fixture.age}"] [data-national-news]`);
  await expect(bulletin).toContainText(first.en);
  const saved = await savedLife(page);

  service.mode.modules = newsRelease(revised, next);
  await page.clock.fastForward(CONTENT_REFRESH_INTERVAL + 1_000);
  await expect(bulletin).toContainText(revised.en);
  await expect(bulletin).toContainText(next.en);
  await expect(bulletin).not.toContainText(first.en);

  service.mode.modules = newsRelease(next);
  await page.clock.fastForward(CONTENT_REFRESH_INTERVAL + 1_000);
  await expect(bulletin).not.toContainText(revised.en);
  await expect(bulletin).toContainText(next.en);
  await expect.poll(async () => (await cachedContent(page))?.modules?.descriptor.sha256).toBe(service.mode.modules.descriptor.sha256);

  service.mode.connected = false;
  await page.reload();
  await resume(page);
  await expect(bulletin).toContainText(next.en);
  await expect(bulletin).not.toContainText(revised.en);
  expect(await savedLife(page)).toEqual(saved);
});


function historyRelease(...facts) {
  const text = JSON.stringify({ schemaVersion: 1, facts });
  const sha256 = createHash("sha256").update(text).digest("hex");
  return { text, descriptor: { path: `history/${sha256}.json`, bytes: Buffer.byteLength(text), sha256 } };
}

test("BG History applies remote adds, edits and removals during a session and restores the verified cache offline", async ({ page }) => {
  const stone = { id: "cave-mark", topic: "archaeology", title: t("Знак в пещерата", "Cave mark"),
    text: t("Знакът е върху камък.", "The mark is on a stone."), source: "https://example.com/stone",
    latitude: 42, longitude: 25 };
  const revised = { ...stone, text: t("Знакът е върху плоча.", "The mark is on a slab.") };
  const bell = { ...stone, id: "bell", topic: "culture", title: t("Камбана", "The bell"),
    text: t("Камбаната е от бронз.", "The bell is made of bronze."), source: "https://example.com/bell" };
  const service = await storyServer(page, { enabled: true, connected: true, history: historyRelease(stone) });
  await installSavedLife(page);
  await page.clock.install();
  await page.goto("./");
  await page.getByTestId("open-history").tap();
  const entry = page.locator("[data-history-id]");
  await expect(entry).toHaveAttribute("data-history-id", stone.id);
  await expect(entry).toContainText(stone.text.en);
  await expect(page.getByRole("link", { name: "Source" })).toHaveAttribute("href", stone.source);

  service.mode.history = historyRelease(revised, bell);
  await page.clock.fastForward(CONTENT_REFRESH_INTERVAL + 1_000);
  await expect(entry).toHaveAttribute("data-history-id", stone.id);
  await expect(entry).toContainText(revised.text.en);
  await page.getByRole("button", { name: "Another fact" }).tap();
  await expect(entry).toHaveAttribute("data-history-id", bell.id);

  service.mode.history = historyRelease(revised);
  await page.clock.fastForward(CONTENT_REFRESH_INTERVAL + 1_000);
  await expect(entry).toHaveAttribute("data-history-id", stone.id);
  await expect(entry).not.toContainText(bell.title.en);
  await expect.poll(async () => (await cachedContent(page))?.history?.descriptor.sha256).toBe(service.mode.history.descriptor.sha256);

  service.mode.history = historyRelease({ ...revised, source: "javascript:alert(1)" });
  await page.clock.fastForward(CONTENT_REFRESH_INTERVAL + 1_000);
  await expect(page.getByRole("link", { name: "Source" })).toHaveAttribute("href", revised.source);

  service.mode.connected = false;
  await page.reload();
  await page.getByTestId("open-history").tap();
  await expect(entry).toContainText(revised.text.en);
  await expect(page.getByRole("button", { name: "Another fact" })).toHaveCount(0);
  service.mode.connected = true;
  service.mode.history = historyRelease();
  await page.clock.fastForward(CONTENT_REFRESH_INTERVAL + 1_000);
  await expect(entry).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("There are no published facts");
});
