import { expect, test as base } from "@playwright/test";
import { once } from "node:events";
import { defaultAvatar } from "../src/avatar.ts";
import { doLifeActivity, newProfileLife, startCareerLife } from "../src/engine.ts";
import { serialize } from "../src/sessionCodec.ts";
import { playYearWithEmergencyCare as playYear } from "../tests/play-year.mjs";
import { builtGameServer, sitePath } from "./serve-built-game.mjs";

const test = base.extend({
  baseURL: async ({}, use) => {
    const server = builtGameServer().listen(0, "127.0.0.1");
    await once(server, "listening");
    try { await use(`http://127.0.0.1:${server.address().port}${sitePath}`); }
    finally { await new Promise(resolve => server.close(resolve)); }
  },
});

function adult(seed) {
  let life = startCareerLife(newProfileLife({
    seed, city: "gabrovo", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Лора Найденова", talent: "none", disposition: null, vip: true, wealthy: true },
  }));
  while (life.age < 22) {
    const next = playYear(life);
    if (next.age <= life.age) throw new Error("Adult test fixture could not advance");
    life = next;
  }
  return life;
}

async function open(page, life) {
  await page.route("https://raw.githubusercontent.com/georgi-cole/bglife/content-live/**", route => route.abort());
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.goto("./");
  await page.getByRole("button", { name: /^Continue/ }).tap();
  await page.locator('[data-tab="more"]').tap();
}

test("Holidays lets the player choose the destination, companion and who pays", async ({ page }) => {
  const life = Array.from({ length: 10 }, (_, seed) => adult(seed)).find(candidate => {
    const next = doLifeActivity(candidate, "holidays.plan.tokyo.friend.split");
    return next !== candidate && next.cash === candidate.cash;
  });
  expect(life).toBeDefined();
  await open(page, life);
  await page.locator('[data-category="holidays"]').tap();
  await page.getByTestId("open-travel-planner").tap();
  await page.getByTestId("travel-abroad").tap();
  await page.getByTestId("travel-tokyo").tap();
  await expect(page.getByTestId("travel-holidays.plan.tokyo")).toContainText("Travel on my own");
  await page.getByTestId("travel-friend").tap();
  await expect(page.getByTestId("travel-holidays.plan.tokyo.friend.cover")).toContainText("I pay for both of us");
  await page.getByTestId("travel-holidays.plan.tokyo.friend.split").tap();
  await expect(page.getByRole("status")).toContainText("Nothing was booked or charged");
});

test("Fertility lists clinics and shows why a procedure is unavailable", async ({ page }) => {
  await open(page, adult(8));
  await page.locator('[data-category="hospital"]').tap();
  await page.locator('[data-category="fertility"]').tap();
  await page.locator('[data-activity-id="fertility-clinic.yasna"]').tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: /Clear Horizon/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /IVF with donor eggs/ })).toContainText("Book a fertility consultation first");
  await dialog.getByRole("button", { name: /Consultation and tests/ }).tap();
  await expect(dialog.getByRole("status")).toContainText("Your tests are complete");
});
