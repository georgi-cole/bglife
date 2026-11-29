import { expect, test as base } from "@playwright/test";
import { once } from "node:events";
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

test("the shop shows each pack and its interactive scene without updating the current life", async ({ page }) => {
  await page.goto("./");
  const savedLife = () => page.evaluate(() => localStorage.getItem("bglife.journal.v1"));
  const before = await savedLife();
  await page.getByTestId("open-store").tap();
  const store = page.getByTestId("premium-store");
  await expect(store.getByRole("heading", { name: "Магазин" })).toBeVisible();
  await expect(store.locator('[data-testid^="store-product-"]')).toHaveCount(6);

  for (const id of ["vip", "rentals", "creator", "vampire", "actor", "politics"]) {
    await store.getByTestId("store-product-" + id).tap();
    await expect(store.getByText("В разработка")).toBeVisible();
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
