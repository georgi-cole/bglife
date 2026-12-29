import { expect, test as base } from "@playwright/test";
import { once } from "node:events";
import { automaticAppearance } from "../src/lifeProfile.ts";
import { decodeSave, doLifeActivity, encodeSave, getLifeActivities, newProfileLife, playYear, skipDecision, startCareerLife } from "../src/engine.ts";
import { contactDetails } from "../src/contactLives.ts";
import { filterDatingOptions } from "../src/matchmaking.ts";
import { continueAsHeir, heirsForSuccession, livingHeirs } from "../src/succession.ts";
import { deserialize, serialize } from "../src/sessionCodec.ts";
import { applyContentPlayPolicy, createPolicyProgress } from "../scripts/content-play-policies.mjs";
import { builtGameServer, sitePath } from "./serve-built-game.mjs";

const test = base.extend({
  baseURL: async ({}, use) => {
    const server = builtGameServer().listen(0, "127.0.0.1");
    await once(server, "listening");
    try { await use(`http://127.0.0.1:${server.address().port}${sitePath}`); }
    finally { await new Promise(resolve => server.close(resolve)); }
  },
});
test.use({ reducedMotion: "reduce" });

function born(seed, city) {
  return startCareerLife(newProfileLife({ seed, city, presentation: "female", avatar: automaticAppearance("female", seed),
    profile: { name: "Яна Петрова", talent: "none", vip: false, wealthy: false, disposition: null } }));
}

function adultForActivities() {
  let life = startCareerLife(newProfileLife({ seed: 108, city: "varna", presentation: "female",
    avatar: automaticAppearance("female", 108),
    profile: { name: "Яна Петрова", talent: "none", vip: true, wealthy: true, disposition: null } }));
  while (life.age < 18 && !life.finished) {
    const next = playYear(life);
    if (next === life) throw new Error("Adult fixture stalled at " + life.age);
    life = next;
  }
  return life;
}

async function open(page, life) {
  await page.route("https://raw.githubusercontent.com/georgi-cole/bglife/content-live/**", route => route.abort());
  await page.addInitScript(saved => {
    const key = "bglife.journal.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
    localStorage.setItem("bglife.language", "bg");
  }, serialize({ life, album: [] }));
  await page.goto("./");
  await page.getByRole("button", { name: /^Продължи/ }).tap();
}

async function readLife(page) {
  return deserialize(await page.evaluate(() => localStorage.getItem("bglife.journal.v1"))).life;
}

test("dating filters narrow the catalogue and a chosen NPC appears with their biography", async ({ page }) => {
  const life = adultForActivities();
  const options = getLifeActivities(life).filter(option => option.branch?.id === "dating-app");
  const candidates = filterDatingOptions(options, { gender: "female", local: "true" });
  await open(page, life);
  await page.locator('[data-tab="people"]').tap();
  await page.getByTestId("open-dating").tap();
  const sheet = page.getByRole("dialog");
  await sheet.getByText("Филтри", { exact: true }).tap();
  await sheet.getByLabel("Покажи ми").selectOption("female");
  await sheet.getByLabel("Местоположение").selectOption("true");
  await expect(sheet.locator("[data-activity-person]")).toHaveCount(candidates.length);
  await sheet.locator(`[data-activity-person="${candidates[0].id}"]`).tap();
  await sheet.getByRole("button", { name: "Потвърди", exact: true }).tap();
  await expect.poll(async () => (await readLife(page)).lifeSystems.family.partner).toBe(candidates[0].id.split(".").at(-1));
  await sheet.getByRole("button", { name: "Виж профила", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Живот и семейство" })).toBeVisible();
  await expect(page.getByText(/^Спестявания .*Имущество/)).toBeVisible();
});

test("the wedding menu applies a prenup before signing and offers a regional celebration", async ({ page }) => {
  let life = adultForActivities();
  const match = getLifeActivities(life).find(option => option.branch?.id === "dating-app");
  life = doLifeActivity(life, match.id);
  for (const id of ["family.time-together", "family.time-together", "family.time-together", "family.commit", "family.engage"]) {
    const next = doLifeActivity(life, id);
    expect(next, id).not.toBe(life);
    life = next;
  }
  await open(page, life);
  await page.locator('[data-tab="people"]').tap();
  await page.getByTestId("open-family-activities").tap();
  const wedding = page.locator('[data-activity-id="wedding-plan"]');
  await wedding.tap();
  const sheet = page.getByRole("dialog");
  await sheet.locator('[data-activity-person="family.marriage-contract"]').tap();
  await sheet.getByRole("button", { name: "Потвърди", exact: true }).tap();
  await sheet.getByRole("button", { name: "Затвори", exact: true }).tap();
  await wedding.tap();
  const ceremony = sheet.locator('[data-activity-person="family.marry.horo"]');
  await expect(ceremony).toContainText("Брачен договор");
  await ceremony.tap();
  await sheet.getByRole("button", { name: "Потвърди", exact: true }).tap();
  await expect(sheet).toContainText("край морето");
  const married = await readLife(page);
  expect(married.lifeSystems.familyDrama.marriage.regime).toBe("contract");
  const home = getLifeActivities(married).find(option => option.id.startsWith("asset.realty.cash.") && !option.blocked);
  expect(home).toBeDefined();
  const homeowners = doLifeActivity(married, home.id);
  const divorce = getLifeActivities(homeowners).find(option => option.id === "family.divorce");
  expect(divorce.description.bg).toContain("Твоят дял е 60%");
  const divorced = doLifeActivity(homeowners, "family.divorce");
  const due = divorced.lifeSystems.familyDrama.settlementDue;
  expect(due).toBeGreaterThan(0);
  expect(divorced.commands.at(-1)).toMatchObject({ marriageSettlement: 1 });
  expect(decodeSave(encodeSave(divorced))?.lifeSystems.familyDrama.settlementDue).toBe(due);

  const legacy = JSON.parse(encodeSave(divorced));
  delete legacy.commands.at(-1).marriageSettlement;
  expect(decodeSave(JSON.stringify(legacy))?.lifeSystems.familyDrama.settlementDue).toBe(0);
});

test("nightlife venues let the player meet someone and revisit their profile", async ({ page }) => {
  await open(page, adultForActivities());
  await page.getByRole("navigation").getByRole("button", { name: "Дейности", exact: true }).tap();
  await page.locator('[data-category="night-out"]').tap();
  for (const venue of ["bar", "club", "dinner", "live"]) {
    await expect(page.locator(`[data-activity-id="night-out.${venue}"]`)).toBeVisible();
  }
  await page.locator('[data-activity-id="night-out.bar"]').tap();
  const sheet = page.getByRole("dialog");
  await sheet.locator('[data-activity-person="night-out.bar.meet"]').tap();
  await sheet.getByRole("button", { name: "Потвърди", exact: true }).tap();
  const [id, person] = Object.entries((await readLife(page)).lifeSystems.family.individuals)[0];
  await expect(sheet).toContainText(person.name.bg);
  await sheet.getByRole("button", { name: "Затвори", exact: true }).tap();
  await page.getByRole("button", { name: "Назад към дейностите", exact: true }).tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await page.getByRole("navigation").getByRole("button", { name: "Хора", exact: true }).tap();
  await page.locator(`[data-person="${id}"]`).tap();
  await expect(page.getByRole("heading", { name: person.name.bg })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Живот и семейство" })).toBeVisible();
});

test("a move previews the deposit and opens housing in the new city after confirmation", async ({ page }) => {
  const life = doLifeActivity(adultForActivities(), "asset.lease.start.studio");
  expect(life.lifeSystems.homeLease?.city).toBe("varna");
  await open(page, life);
  await page.locator('[data-tab="more"]').tap();
  await page.getByTestId("open-city").tap();
  await page.locator("#places-city").tap();
  await page.getByRole("dialog").getByRole("button", { name: "София", exact: true }).tap();
  await page.getByTestId("review-move").tap();
  await expect(page.getByTestId("move-preview")).toContainText("Сегашният договор приключва");
  await expect(page.getByTestId("move-preview")).toContainText("Стая в София");
  expect((await readLife(page)).city).toBe("varna");
  await page.getByTestId("confirm-move").tap();
  await expect.poll(async () => (await readLife(page)).city).toBe("sofia");
  expect((await readLife(page)).lifeSystems.homeLease).toBeUndefined();
  await page.locator('[data-guidance="housing-after-move"]').getByRole("button", { name: "Намери жилище" }).tap();
  await expect(page.getByRole("heading", { name: "Жилище и имоти", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Наеми жилище/ })).toBeVisible();
});

function lifeWithLivingChild() {
  let life = born(42, "varna");
  const progress = createPolicyProgress();
  for (let turn = 0; turn < 160 && !life.finished; turn++) {
    life = applyContentPlayPolicy(life, "parenthood", 0, progress);
    if (livingHeirs(life).length && !life.lifeSystems.reproduction.naming && !life.lifeSystems.reproduction.notice) break;
    life = playYear(life);
  }
  return life;
}

test("Legacy switches to a living child only after confirmation and saves the previous life", async ({ page }) => {
  const life = lifeWithLivingChild();
  const heir = livingHeirs(life)[0];
  expect(heir).toBeDefined();
  await open(page, life);
  await page.locator('[data-tab="people"]').tap();
  await page.getByTestId("open-legacy").tap();
  await page.getByTestId("open-living-succession").tap();
  await page.getByTestId("succession-heir-" + heir.id).tap();
  expect((await readLife(page)).age).toBe(life.age);
  await page.getByTestId("succession-confirm").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(new RegExp("^" + heir.age + "(?!\\d)"));
  await page.reload();
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  const saved = deserialize(await page.evaluate(() => localStorage.getItem("bglife.journal.v1")));
  expect(saved.life.profile.name).toBe(heir.name.bg);
  expect(saved.life.succession.from.living).toBe(true);
  expect(saved.album).toEqual([life]);
});

test("the child profile opens confirmation for that child directly", async ({ page }) => {
  const life = lifeWithLivingChild();
  const heir = livingHeirs(life)[0];
  await open(page, life);
  await page.locator('[data-tab="people"]').tap();
  await page.locator(`[data-person="${heir.id}"]`).tap();
  const action = page.getByTestId("person-switch-to-child");
  await action.tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(heir.name.bg, { exact: true })).toBeVisible();
  await expect(dialog.getByTestId("succession-heir-" + heir.id)).toHaveCount(0);
  await dialog.getByRole("button", { name: "Затвори", exact: true }).tap();
  expect((await readLife(page)).age).toBe(life.age);
  await action.tap();
  await dialog.getByTestId("succession-confirm").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(new RegExp("^" + heir.age + "(?!\\d)"));
  expect((await readLife(page)).profile.name).toBe(heir.name.bg);
});

test("the Bulgarian pet offer enrols your named dog and the next birthday confirms the result", async ({ page }) => {
  let life = born(108, "sofia");
  while (life.age < 18) life = playYear(life);
  life = doLifeActivity(life, "pets.adopt");
  while (life.age < 27) life = playYear(life);
  const dog = life.lifeSystems.pets.companions[0];
  await open(page, life);

  const offer = page.getByTestId("decision-dialog");
  await expect(offer.getByRole("heading", { name: "Още години с " + dog.name.bg })).toBeVisible();
  await offer.getByRole("button", { name: "Запиши " + dog.name.bg + " в програмата" }).tap();
  expect((await readLife(page)).lifeSystems.pets.companions[0].program).toBe("enrolled");
  await expect(offer).toHaveCount(0);
  await page.getByRole("button", { name: "Към бюджета", exact: true }).tap();
  await page.getByRole("button", { name: "Уговори временни смени", exact: true }).tap();
  await page.locator('[data-asset-confirm="budget.shifts"]').tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^28(?!\d)/);
  await expect(page.locator('[data-event-id="pets-extended-1"]')).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  expect((await readLife(page)).lifeSystems.pets.companions[0].program).toBe("extended");
});

test("an unanswered pet offer leads to automatic enrolment and a result in the journal", async ({ page }) => {
  let life = born(108, "sofia");
  while (life.age < 18) life = playYear(life);
  life = doLifeActivity(life, "pets.adopt");
  while (life.age < 27) life = playYear(life);
  life = skipDecision(life, "pets-offer-1");
  while (life.age < 29) life = playYear(life);
  const dog = life.lifeSystems.pets.companions[0];
  expect(dog.program).toBe("offered");
  await open(page, life);

  await page.getByTestId("advance").tap();
  await expect(page.locator('[data-event-id="pets-community-enrolment-1"]')).toContainText(dog.name.bg);
  expect((await readLife(page)).lifeSystems.pets.companions[0].program).toBe("enrolled");
  await expect(page.locator('[data-event-id="pets-extended-1"]')).toHaveCount(0);

  await page.reload();
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  await page.getByTestId("advance").tap();
  await expect(page.locator('[data-event-id="pets-extended-1"]')).toBeVisible();
  expect((await readLife(page)).lifeSystems.pets.companions[0].program).toBe("extended");
});

test("the web memorial transfers a pet to a married heir with their education and job intact", async ({ page }) => {
  let life = born(42, "varna");
  const progress = createPolicyProgress();
  for (let turn = 0; turn < 160 && !life.finished; turn++) {
    life = applyContentPlayPolicy(life, "parenthood", 0, progress);
    if (life.age === 18 && !life.lifeSystems.pets.adopted) life = doLifeActivity(life, "pets.adopt");
    life = playYear(life);
  }
  const pet = life.lifeSystems.pets.companions[0];
  const heir = heirsForSuccession(life).find(row => contactDetails(life, row.id).relationship?.married);
  const retired = heirsForSuccession(life).find(row => contactDetails(life, row.id).work?.en === "Retired");
  expect(heir).toBeDefined();
  expect(retired).toBeDefined();
  const retiredSuccessor = continueAsHeir({ life, album: [] }, retired.id);
  expect(deserialize(serialize(retiredSuccessor)).life.path.work.pension.monthly).toBeGreaterThan(0);
  await open(page, life);

  await page.getByTestId("epilogue-continue-heir").tap();
  await page.getByTestId("succession-heir-" + heir.id).tap();
  await expect(page.getByText("Ще се грижиш за " + pet.name.bg + ".", { exact: true })).toBeVisible();
  await page.getByTestId("succession-confirm").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(new RegExp("^" + heir.age + "(?!\\d)"));
  const successor = await readLife(page);
  expect(successor.lifeSystems.family.stage).toBe("married");
  expect(successor.path.work.job).toBeTruthy();
  expect(successor.path.university.degrees[0].field).toBe("tech");
  expect(successor.lifeSystems.pets.companions[0]).toEqual(pet);
  await page.reload();
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  expect((await readLife(page)).succession).toBeTruthy();
});
