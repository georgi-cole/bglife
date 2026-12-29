import { expect, test as base } from "@playwright/test";
import { once } from "node:events";
import { advance, doPremiumAction, newLife, newProfileLife, startCareerLife } from "../src/engine.ts";
import { defaultAvatar } from "../src/avatar.ts";
import { playYearWithEmergencyCare as playYear } from "../tests/play-year.mjs";
import { deserialize, serialize } from "../src/sessionCodec.ts";
import { builtGameServer, sitePath } from "./serve-built-game.mjs";

const test = base.extend({
  baseURL: async ({}, use) => {
    const server = builtGameServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      await use(`http://127.0.0.1:${server.address().port}${sitePath}`);
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  },
});

test.use({ reducedMotion: "reduce" });

// Keep baseline fixtures independent of the live editorial release.
test.beforeEach(async ({ page }) => {
  await page.route("https://raw.githubusercontent.com/georgi-cole/bglife/content-live/**", route => route.abort("internetdisconnected"));
});

test("the shop shows each pack and its interactive scene without updating the current life", async ({ page }) => {
  await page.goto("./");
  const savedLife = () => page.evaluate(() => localStorage.getItem("bglife.journal.v1"));
  await expect.poll(savedLife).not.toBeNull();
  const before = await savedLife();
  await expect(page.getByRole("navigation", { name: "Начално меню" }).getByRole("button", { name: "Албум", exact: true })).toHaveCount(0);
  await page.getByTestId("open-store").tap();
  const store = page.getByTestId("premium-store");
  await expect(store.getByRole("heading", { name: "Магазин" })).toBeVisible();
  await expect(store.getByTestId("store-product-actor")).toHaveCSS("background-color", "rgb(32, 47, 41)");
  await expect(store.locator('[data-testid^="store-product-"]')).toHaveCount(10);
  await store.getByRole("button", { name: "Кариери", exact: true }).tap();
  await expect(store.locator('[data-testid^="store-product-"]')).toHaveCount(4);
  await store.getByRole("button", { name: "Всички", exact: true }).tap();

  const images = await store.locator(".store-card-art img").evaluateAll(items => items.map(image => image.src));
  expect(images).toHaveLength(8);
  expect(new Set(images).size).toBe(8);

  for (const id of ["vip", "rentals", "creator", "vampire", "actor", "politics", "writer", "aesthetics"]) {
    await store.getByTestId("store-product-" + id).tap();
    await expect(store.getByText("Покупките предстоят")).toBeVisible();
    await expect(store.getByRole("heading", { name: "Какво включва" })).toBeVisible();
    const choices = store.getByRole("region", { name: "Пробна сцена" }).getByRole("button");
    await expect(choices).toHaveCount(2);
    await choices.first().tap();
    const first = await store.getByTestId("store-scene-outcome").textContent();
    await store.getByRole("button", { name: "Друг избор" }).tap();
    await choices.last().tap();
    await expect(store.getByTestId("store-scene-outcome")).not.toHaveText(first);
    await store.getByRole("button", { name: "Към магазина" }).tap();
  }

  await store.getByRole("button", { name: "Назад", exact: true }).tap();
  await expect(page.getByTestId("open-store")).toBeVisible();
  expect(await savedLife()).toBe(before);
});

test("women’s and men’s wardrobes each allow age changes and independent try-on choices", async ({ page }) => {
  await page.goto("./");
  await page.getByTestId("open-store").tap();
  const store = page.getByTestId("premium-store");
  await store.getByRole("button", { name: "Гардероб" }).tap();
  await expect(store.locator('[data-testid^="store-product-"]')).toHaveCount(2);

  for (const [id, piece] of [["female", "Кадифено каре"], ["male", "Свободни кичури"]]) {
    await store.getByTestId("store-product-after-eight-" + id).tap();
    const portrait = store.getByRole("img", { name: "Пробна визия" });
    const teen = store.getByRole("button", { name: "Тийнейджър" });
    await teen.tap();
    await expect(portrait).toHaveAttribute("data-avatar-stage", "teen");
    const thePiece = store.getByRole("button", { name: piece });
    const before = await portrait.evaluate(canvas => canvas.toDataURL());
    await thePiece.tap();
    await expect(thePiece).toHaveAttribute("aria-pressed", "true");
    expect(await portrait.evaluate(canvas => canvas.toDataURL())).not.toBe(before);
    await store.getByRole("button", { name: "Млад възрастен" }).tap();
    await expect(portrait).toHaveAttribute("data-avatar-stage", "youngAdult");
    await store.getByRole("button", { name: "Зряла възраст" }).tap();
    await expect(portrait).toHaveAttribute("data-avatar-stage", "adult");
    await store.getByRole("button", { name: "Възрастен", exact: true }).tap();
    await expect(portrait).toHaveAttribute("data-avatar-stage", "elder");
    await expect(thePiece).toHaveAttribute("aria-pressed", "true");
    await store.getByRole("button", { name: "Изчисти визията" }).tap();
    await expect(thePiece).toHaveAttribute("aria-pressed", "false");
    await store.getByRole("button", { name: "Към магазина" }).tap();
  }
});

test("try-on layers color, eyeliner, lashes, eyewear and jewelry without saving", async ({ page }) => {
  await page.goto("./");
  const savedLife = () => page.evaluate(() => localStorage.getItem("bglife.journal.v1"));
  await expect.poll(savedLife).not.toBeNull();
  const before = await savedLife();
  await page.getByTestId("open-store").tap();
  const store = page.getByTestId("premium-store");
  await store.getByRole("button", { name: "Гардероб" }).tap();
  await store.getByTestId("store-product-after-eight-female").tap();
  await store.getByRole("button", { name: "Изчисти визията" }).tap();
  const portrait = store.getByRole("img", { name: "Пробна визия" });
  const image = () => portrait.evaluate(canvas => canvas.toDataURL());
  let previous = await image();

  async function wear(id) {
    const piece = store.getByTestId("wardrobe-piece-" + id);
    await piece.tap();
    await expect(piece).toHaveAttribute("aria-pressed", "true");
    const updated = await image();
    expect(updated).not.toBe(previous);
    previous = updated;
  }

  await store.getByTestId("wardrobe-length-long").tap();
  await expect(store.getByTestId("wardrobe-piece-french-bob")).toHaveCount(0);
  await wear("xxl-waves");
  await store.getByTestId("wardrobe-slot-hairColor").tap();
  await wear("mocha-balayage");
  await store.getByRole("button", { name: "Очи", exact: true }).tap();
  await store.getByTestId("wardrobe-slot-liner").tap();
  await wear("cobalt-wing");
  await store.getByTestId("wardrobe-slot-lashes").tap();
  await wear("cat-eye-clusters");
  await store.getByRole("button", { name: "Аксесоари", exact: true }).tap();
  await store.getByTestId("wardrobe-slot-hairAccessory").tap();
  await wear("pearl-barrette");
  await store.getByTestId("wardrobe-slot-jewelry").tap();
  await wear("gold-hoops");
  await store.getByTestId("wardrobe-slot-eyewear").tap();
  await wear("amber-tortoise");
  await store.getByTestId("wardrobe-slot-jewelry").tap();
  await expect(store.getByTestId("wardrobe-piece-gold-hoops")).toHaveAttribute("aria-pressed", "true");
  await store.getByRole("button", { name: "Коса", exact: true }).tap();
  await expect(store.getByTestId("wardrobe-piece-xxl-waves")).toHaveAttribute("aria-pressed", "true");
  expect(await savedLife()).toBe(before);
});

test("salon upkeep shows its yearly cost and can be canceled from the appearance screen", async ({ page }) => {
  let life = startCareerLife(newLife(108, defaultAvatar, "sofia"));
  while (life.age < 18) life = playYear(life);
  await page.addInitScript(save => {
    const key = "bglife.premium.playtest.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
  }, serialize({ life, album: [] }));
  await page.goto("./?premium=playtest");
  await page.getByTestId("open-store").tap();
  await page.getByTestId("store-product-aesthetics").tap();
  await page.getByTestId("premium-play").tap();
  const salon = page.getByTestId("premium-gameplay-aesthetics");
  const upkeep = salon.getByTestId("premium-action-upkeep.brows");
  await expect(upkeep).toHaveCount(0);
  await salon.getByTestId("premium-action-brows").tap();
  await salon.getByRole("button", { name: "Приложи", exact: true }).tap();
  await expect(upkeep).toContainText("Включи поддръжка");
  await upkeep.tap();
  await expect(salon.getByTestId("salon-upkeep")).toContainText("17,6");
  await salon.getByRole("button", { name: "Потвърди", exact: true }).tap();
  await expect(upkeep).toContainText("Спри поддръжката");
  await upkeep.tap();
  await salon.getByRole("button", { name: "Потвърди", exact: true }).tap();
  await expect(upkeep).toContainText("Включи поддръжка");
});

test("test access keeps purchases separate and reopens a real premium action from the save", async ({ page }) => {
  let life = startCareerLife(newLife(41, null, "sofia"));
  for (let age = 0; age < 20; age++) life = playYear(life);
  expect(life.age).toBe(20);
  await page.addInitScript(save => {
    const key = "bglife.premium.playtest.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
  }, serialize({ life, album: [] }));

  async function openVampire() {
    await page.getByTestId("open-store").tap();
    await page.getByTestId("store-product-vampire").tap();
    await page.getByTestId("premium-play").tap();
  }
  await page.goto("./");
  await page.getByTestId("open-store").tap();
  await page.getByTestId("store-product-vampire").tap();
  await expect(page.getByTestId("premium-play")).toHaveCount(0);

  await page.goto("./?premium=playtest");
  await openVampire();
  const mode = page.getByTestId("premium-gameplay-vampire");
  await expect(mode).toBeVisible();
  await mode.getByTestId("premium-action-vampire.awaken.stranger").tap();
  await mode.getByRole("button", { name: "Потвърди" }).tap();
  await expect(page.getByTestId("journal-night")).toContainText("Първа нощ като кръволак");
  await expect(page.getByTestId("advance")).toBeVisible();
  await expect(page.locator(".character-status")).toContainText("Кръволак");
  await page.getByTestId("journal-open-night").tap();
  await expect(mode.getByText("Кръвен глад", { exact: true })).toBeVisible();
  await expect(mode.locator("[data-testid^='premium-action-']")).toHaveCount(0);
  await mode.getByTestId("night-section-supplies").tap();
  await mode.getByTestId("premium-action-vampire.drink").tap();
  const scene = page.getByRole("dialog", { name: "Използвай синтетичния запас" });
  await scene.getByRole("button", { name: "Потвърди" }).tap();
  await expect(scene.getByRole("status")).toContainText("Глад −38");
  await expect(scene.getByRole("status")).toContainText("Дажби −1");
  await scene.getByRole("button", { name: "Продължи", exact: true }).tap();
  await mode.getByRole("button", { name: "Назад", exact: true }).tap();
  await mode.getByRole("button", { name: "Назад", exact: true }).tap();
  await page.locator('[data-tab="people"]').tap();
  await page.locator('[data-person="friend"]').tap();
  await page.getByTestId("premium-action-vampire.donor.friend").tap();
  const donor = page.getByRole("dialog", { name: /^Помоли за дарение/ });
  await expect(donor).toContainText("Дарението е доброволно");
  await donor.getByRole("button", { name: "Затвори" }).tap();
  await expect(page.locator(".people-profile")).toBeVisible();
  await page.getByRole("button", { name: "Назад към Хора" }).tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await page.locator('[data-tab="more"]').tap();
  await page.getByTestId("open-city").tap();
  await expect(page.getByTestId("premium-action-vampire.lore")).toBeVisible();
  await page.getByTestId("premium-action-vampire.lore").tap();
  await expect(page.getByRole("dialog", { name: "Потърси местна легенда" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  await expect(page.getByTestId("journal-night")).toContainText("0 дажби");
  await page.locator('[data-tab="more"]').tap();
  await page.getByTestId("more-open-night").tap();
  await expect(mode.getByText("Кръвен глад", { exact: true })).toBeVisible();
  await expect(mode.getByTestId("premium-action-vampire.awaken.stranger")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bglife.journal.v1")).life.includes('"kind":"premium"'))).toBe(false);
});

test("the family letter opens from the journal after the eighteenth birthday and stays until answered", async ({ page }) => {
  let life = doPremiumAction(startCareerLife(newLife(41, null, "sofia")), "vampire", "vampire.origin.legacy", ["vampire"]);
  for (let year = 0; year < 17; year++) life = playYear(life);
  expect(life.age).toBe(17);
  await page.addInitScript(saved => {
    const key = "bglife.premium.playtest.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
  }, serialize({ life, album: [] }));
  await page.goto("./?premium=playtest");
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  const letter = page.getByTestId("family-letter");
  await expect(letter).toHaveCount(0);
  await page.getByTestId("advance").tap();
  await expect(page.locator('[data-life-year="18"]')).toContainText("подадоха запечатано семейно писмо");
  await expect(letter).toBeVisible();
  await page.getByTestId("advance").tap();
  await expect(page.locator('[data-life-year="19"]')).toContainText("Отвори семейното писмо");
  await letter.getByRole("button", { name: "Отвори семейното писмо" }).tap();
  const mode = page.getByTestId("premium-gameplay-vampire");
  await expect(mode.getByText(/ключът за убежището е в плика/)).toBeVisible();
  await expect(mode.getByTestId("premium-action-vampire.awaken.legacy")).toHaveAttribute("aria-expanded", "true");
  await mode.getByTestId("premium-action-vampire.origin.decline").tap();
  await mode.getByRole("button", { name: "Потвърди", exact: true }).tap();
  await expect(mode.getByRole("status")).toContainText("Прибра писмото");
  await mode.getByRole("button", { name: "Назад", exact: true }).tap();
  await expect(letter).toHaveCount(0);
});

test("the calendar opens a VIP origin decision at its deadline and records the result", async ({ page }) => {
  let life = startCareerLife(newLife(41, null, "sofia"));
  life = doPremiumAction(life, "vip", "studio", ["vip"]);
  for (let year = 0; year < 15; year++) life = advance(life);
  life = doPremiumAction(life, "vip", "family", ["vip"]);
  for (let year = 0; year < 4; year++) life = advance(life);
  await page.addInitScript(save => {
    const key = "bglife.premium.playtest.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
  }, serialize({ life, album: [] }));
  await page.goto("./?premium=playtest");
  await page.locator(".start-primary").tap();
  await page.getByTestId("open-agenda").tap();
  const agenda = page.getByTestId("premium-agenda");
  await expect(agenda.getByRole("heading", { name: "Поръчка от ателието" })).toBeVisible();
  await expect(agenda.getByRole("button", { name: "До следващото важно събитие" })).toHaveCount(0);
  await agenda.getByRole("button", { name: "Назад", exact: true }).tap();
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^20(?!\d)/);
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^21(?!\d)/);
  await page.getByTestId("open-agenda").tap();
  await agenda.getByRole("button", { name: "Към решението" }).tap();
  await page.getByTestId("premium-action-vip.studio.first-order.accept").tap();
  await page.getByRole("button", { name: "Потвърди", exact: true }).tap();
  await expect(page.getByRole("status")).toContainText("Предаде поръчката навреме");
  await page.getByRole("button", { name: "Назад", exact: true }).tap();
  await expect(agenda.getByRole("heading", { name: "Поръчка от ателието" })).toHaveCount(0);
  await expect(agenda.getByRole("button", { name: "Към бюджета" })).toBeVisible();
});

test("the journal shop returns to the current life and VIP can branch, switch and archive a save", async ({ page }) => {
  let life = startCareerLife(newProfileLife({
    seed: 41, city: "sofia", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Яна Костова", talent: "none", vip: true, wealthy: false, disposition: null },
  }));
  for (let year = 0; year < 4; year++) life = advance(life);
  await page.addInitScript(save => {
    const key = "bglife.premium.playtest.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
  }, serialize({ life, album: [] }));
  await page.setViewportSize({ width: 320, height: 675 });
  await page.goto("./?premium=playtest");
  await page.locator(".start-primary").tap();
  const age = page.getByTestId("chapter-age");
  await expect(age).toHaveText("4 г.");
  const journal = page.locator(".journal-layout");
  const position = await journal.evaluate(node => { node.scrollTop = 90; return node.scrollTop; });
  expect(position).toBeGreaterThan(0);
  const shop = page.getByTestId("journal-store");
  await expect(shop).toHaveAccessibleName("Магазин");
  await shop.tap();
  const store = page.getByTestId("premium-store");
  await expect(store.getByRole("heading", { name: "Магазин" })).toBeVisible();
  await store.getByRole("button", { name: "Назад", exact: true }).tap();
  await expect(age).toHaveText("4 г.");
  expect(await journal.evaluate(node => node.scrollTop)).toBe(position);
  async function openVip() {
    await shop.tap();
    await store.getByTestId("store-product-vip").tap();
    await store.getByRole("button", { name: "Отвори в играта" }).tap();
  }
  await openVip();
  const vip = page.getByTestId("premium-gameplay-vip");
  await expect(vip.getByTestId("vip-slot-0")).toContainText("Яна Костова");
  await expect(vip.getByTestId("vip-slot-1")).toContainText("Свободно място");
  expect(await vip.evaluate(node => node.scrollWidth)).toBe(await vip.evaluate(node => node.clientWidth));
  await vip.getByTestId("vip-section-family").tap();
  await vip.getByTestId("premium-action-studio").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Потвърди" }).tap();
  await expect(vip.getByRole("status")).toBeVisible();
  await expect(vip.locator(".vip-origin-summary")).toContainText("Семейно ателие");
  await vip.getByTestId("vip-section-style").tap();
  const theme = vip.getByRole("switch", { name: "Тема на дневника" });
  await expect(theme).toHaveAttribute("aria-checked", "false");
  await theme.tap();
  await expect(theme).toHaveAttribute("aria-checked", "true");
  await vip.getByTestId("vip-section-lives").tap();
  await vip.getByTestId("vip-current-0").tap();
  await expect(page.locator(".app-shell")).toHaveAttribute("data-vip-theme", "true");
  await expect(journal).toHaveCSS("background-image", /radial-gradient/);
  await openVip();
  await vip.getByTestId("vip-branch").tap();
  const branch = page.getByRole("dialog", { name: "Ами ако?" });
  await expect(branch.getByTestId("vip-confirm-fork")).toBeDisabled();
  await branch.getByTestId("vip-fork-2").tap();
  await branch.getByRole("button", { name: "Място 3" }).tap();
  await branch.getByTestId("vip-confirm-fork").tap();
  await expect(age).toHaveText("2 г.");
  const saved = async () => deserialize(await page.evaluate(() => localStorage.getItem("bglife.premium.playtest.v1")));
  expect((await saved()).vip.parked[0].age).toBe(4);
  await openVip();
  await vip.getByTestId("vip-switch-0").tap();
  await expect(age).toHaveText("4 г.");
  await openVip();
  await vip.getByTestId("vip-archive-2").tap();
  await page.getByTestId("vip-confirm-archive-2").tap();
  await expect(vip.getByRole("status")).toContainText("Дневникът е преместен в албума.");
  await expect(vip.getByTestId("vip-slot-2")).toContainText("Свободно място");
  expect((await saved()).album.map(entry => entry.age)).toEqual([2]);
});

test("creator, acting and writing packs lead into Career and share the regular Work screen and save", async ({ page }) => {
  let life = startCareerLife(newLife(1, null, "sofia"));
  while (life.age < 22) life = advance(life);
  for (const id of ["train.stage", "train.camera", "train.voice", "showreel", "audition.theatre-22"])
    life = doPremiumAction(life, "actor", id, ["actor"]);
  expect(life.premium.actor.offer).toBeDefined();
  await page.addInitScript(saved => {
    const key = "bglife.premium.playtest.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
  }, serialize({ life, album: [] }));
  await page.goto("./?premium=playtest");
  await page.locator(".start-primary").tap();
  const career = page.locator('.career-view[data-panel="special"]');
  const work = page.getByTestId("workplace");
  const openPack = async pack => {
    await page.getByTestId("journal-store").tap();
    await page.getByTestId("store-product-" + pack).tap();
    await page.getByTestId("premium-play").tap();
    await expect(career.getByTestId("career-pack-" + pack)).toBeVisible();
    await expect(page.getByTestId("premium-gameplay-" + pack)).toHaveCount(0);
    return career.getByTestId("career-pack-" + pack);
  };
  const perform = async (container, id, fields) => {
    await container.getByTestId("premium-action-" + id).tap();
    const sheet = page.getByRole("dialog");
    if (fields) await sheet.getByRole("textbox").fill(fields);
    await sheet.getByRole("button", { name: "Потвърди", exact: true }).tap();
    await expect(sheet.getByRole("status")).toBeVisible();
    await sheet.getByRole("button", { name: "Продължи", exact: true }).tap();
  };
  const openJournal = () => page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  const actor = await openPack("actor");
  await perform(actor, "sign.fixed");
  await actor.getByRole("button", { name: "Към работа" }).tap();
  await perform(work.getByTestId("career-pack-actor"), "rehearse");
  await openJournal();
  await expect(page.getByTestId("journal-career-actor")).toContainText(life.premium.actor.offer.project.title.bg);

  const creator = await openPack("creator");
  await perform(creator, "open.short");
  await perform(creator, "post.story", "Зад кулисите в София");
  await creator.getByRole("button", { name: "Към работа" }).tap();
  await expect(work.getByTestId("career-pack-creator")).toBeVisible();
  await openJournal();
  await expect(page.getByTestId("journal-career-creator")).toContainText("последователи");

  const writer = await openPack("writer");
  await perform(writer, "start.poetry", "Градът след дъжда");
  await writer.getByTestId("premium-action-draft.w1").tap();
  const conflict = page.getByRole("dialog");
  await expect(conflict).toContainText("Първо приключи „" + life.premium.actor.offer.project.title.bg + "“.");
  await expect(conflict.getByRole("button", { name: "Потвърди", exact: true })).toBeDisabled();
  await conflict.getByRole("button", { name: "Затвори", exact: true }).tap();
  await writer.getByRole("button", { name: "Към работа" }).tap();
  await expect(work.getByTestId("career-pack-writer")).toContainText("Градът след дъжда");
  await openJournal();
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText("23 г.");
  await page.getByTestId("journal-career-writer").tap();
  await perform(work.getByTestId("career-pack-writer"), "draft.w1");
  await openJournal();
  await page.reload();
  await page.locator(".start-primary").tap();
  await expect(page.getByTestId("journal-career-writer")).toContainText("Градът след дъжда");
  const saved = deserialize(await page.evaluate(() => localStorage.getItem("bglife.premium.playtest.v1"))).life;
  expect(saved.premium.actor.credits[0].title.bg).toBe(life.premium.actor.offer.project.title.bg);
  expect(saved.premium.creator.last.title.bg).toBe("Зад кулисите в София");
  expect(saved.premium.writer.works[0].pages).toBeGreaterThan(0);
  expect(saved.history.map(item => item.id)).toEqual(expect.arrayContaining([
    "premium-actor-rehearse", "premium-creator-post.story", "premium-writer-draft.w1",
  ]));
});

test("the election can be resolved from the journal and the elected mandate continues in Work", async ({ page }) => {
  let life = startCareerLife(newLife(1, null, "sofia"));
  while (life.age < 16) life = advance(life);
  const act = id => { life = doPremiumAction(life, "politics", id, ["politics"]); };
  while (life.age < 22) {
    act("community");
    life = advance(life);
  }
  act("candidate.council");
  const election = life.premium.politics.campaign.election;
  while (life.age < election) {
    for (const id of ["community", "canvass", "debate"]) act(id);
    life = advance(life);
  }
  await page.addInitScript(saved => {
    const key = "bglife.premium.playtest.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
  }, serialize({ life, album: [] }));
  await page.goto("./?premium=playtest");
  await page.locator(".start-primary").tap();
  await page.getByTestId("journal-store").tap();
  await page.getByTestId("store-product-politics").tap();
  await page.getByTestId("premium-play").tap();
  await expect(page.locator('.career-view[data-panel="special"]').getByTestId("career-pack-politics")).toBeVisible();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  const note = page.getByTestId("journal-career-politics");
  const decide = async title => {
    await note.tap();
    const sheet = page.getByRole("dialog", { name: title });
    await sheet.getByRole("button", { name: "Потвърди", exact: true }).tap();
    await expect(sheet.getByRole("status")).toBeVisible();
    await sheet.getByRole("button", { name: "Продължи", exact: true }).tap();
  };
  await expect(note).toContainText("Регистрация за избори");
  await decide("Регистрирай кандидатурата");
  await expect(note).toContainText("Изборен ден");
  await decide("Премини към изборния ден");
  await page.getByTestId("advance").tap();
  await expect(page.locator(".character-status")).toContainText("Общински съветник");
  const press = page.getByTestId("work-decision");
  await expect(press).toContainText("Въпроси от медиите");
  await press.getByRole("button", { name: "Отговори с конкретни факти", exact: true }).tap();
  await note.tap();
  const work = page.getByTestId("workplace").getByTestId("career-pack-politics");
  await expect(work).toBeVisible();
  await expect(work).toContainText("Приоритет на мандата · Култура");
  await expect(work).toContainText("Разпознаваемост");
  await expect(work).toContainText("Последно публично развитие");
  await work.getByTestId("premium-action-local.education").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Потвърди", exact: true }).tap();
  await expect(page.getByRole("dialog").getByRole("status")).toBeVisible();
  const saved = deserialize(await page.evaluate(() => localStorage.getItem("bglife.premium.playtest.v1"))).life;
  expect(saved.history.some(entry => entry.id === "premium-politics-local.education")).toBe(true);
});
