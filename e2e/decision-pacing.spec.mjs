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

// Keep childhood fixtures independent of the live editorial release.
test.beforeEach(async ({ page }) => {
  await page.route("https://raw.githubusercontent.com/georgi-cole/bglife/content-live/**", route => route.abort("internetdisconnected"));
});

test.use({ reducedMotion: "reduce" });

test("the first childhood scene resumes and its choice changes the next year's journal", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("bglife.language", "en");
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = values => {
      if (values instanceof Uint32Array && values.length === 1) {
        values[0] = 108;
        return values;
      }
      return getRandomValues(values);
    };
  });

  await page.goto("./");
  await page.getByRole("button", { name: /^New life/i }).tap();
  await page.getByRole("button", { name: "Random Life", exact: true }).tap();

  const advance = page.getByTestId("advance");
  const decision = page.locator('dialog[data-kind="childhood"]');
  for (let age = 1; age <= 5 && !await decision.isVisible(); age += 1) {
    await advance.tap();
    await expect(page.getByTestId("chapter-age")).toHaveText(new RegExp("^" + age + "(?!\\d)"));
  }
  await expect(decision).toBeVisible();
  const heading = await decision.getByRole("heading").innerText();
  const option = decision.locator("button[data-choice]").first();
  const choiceId = await option.getAttribute("data-choice");

  const resume = page.getByRole("button", { name: /^Continue/ });
  await page.reload();
  await resume.tap();
  await expect(decision.getByRole("heading")).toHaveText(heading);
  await option.tap();

  const result = page.locator('[data-event-id="' + choiceId + '"]');
  await expect(decision).toHaveCount(0);
  await expect(result).toHaveCount(1);
  await page.reload();
  await resume.tap();
  await expect(decision).toHaveCount(0);
  await expect(result).toHaveCount(1);
  await advance.tap();
  await expect(page.locator('[data-event-id^="childhood-followup."]')).toBeVisible();
});
