import { expect, test } from "@playwright/test";
import { once } from "node:events";
import { builtGameServer, sitePath } from "./serve-built-game.mjs";

// Keep baseline fixtures independent of the live editorial release.
test.beforeEach(async ({ page }) => {
  await page.route("https://raw.githubusercontent.com/georgi-cole/bglife/content-live/**", route => route.abort("internetdisconnected"));
});

test("the HomeHub and newborn play distinct cues, and audio preferences survive reload", async ({ page }) => {
  const server = builtGameServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await page.addInitScript(() => {
      window.playedBgLifeAudio = [];
      HTMLMediaElement.prototype.play = function () {
        window.playedBgLifeAudio.push(this.src);
        return Promise.resolve();
      };
    });
    const origin = "http://127.0.0.1:" + server.address().port + sitePath;
    await page.goto(origin);

    await page.getByTestId("settings").tap();
    await expect.poll(() => page.evaluate(() => window.playedBgLifeAudio)).toEqual([
      expect.stringMatching(/bglife_homehub\.mp3$/),
    ]);
    await page.getByTestId("language").tap();
    await page.getByRole("dialog", { name: "Settings" }).getByRole("button", { name: "Back to main menu", exact: true }).tap();
    await page.getByRole("button", { name: /^New life/ }).tap();
    await page.getByRole("button", { name: "Start life" }).tap();
    await expect(page.getByTestId("chapter-age")).toHaveText(/^0(?!\d)/);
    await expect.poll(() => page.evaluate(() => window.playedBgLifeAudio.filter(url => url.endsWith(".wav")))).toEqual([
      expect.stringMatching(/bglife_birth\.wav$/),
    ]);

    await page.getByTestId("settings").tap();
    await page.getByTestId("audio-music").tap();
    await page.getByTestId("audio-effects").tap();
    await page.reload();
    await page.getByRole("button", { name: /^Continue/ }).tap();
    await page.getByTestId("settings").tap();
    await expect(page.getByTestId("audio-music")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("audio-effects")).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => window.playedBgLifeAudio)).toEqual([]);
  } finally {
    await page.close();
    await new Promise(resolve => server.close(resolve));
  }
});
