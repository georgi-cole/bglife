import { expect, test as base } from "@playwright/test";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { defaultAvatar } from "../src/avatar.ts";
import { builtGameServer, sitePath } from "./serve-built-game.mjs";
import { advance, choose, decodeSave, doAction, doLifeActivity, doPathAction, encodeSave, getChoices, hasPendingStoryDecision, newChapterLife, newLife, newProfileLife, skipDecision, startCareerLife } from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "../tests/play-year.mjs";
import { weddingDecision } from "../src/journalDecisions.ts";
import { healthCareActivities } from "../src/lifeCare.ts";
import { healthCareStatus } from "../src/lifeHealth.ts";
import { familyRoll } from "../src/fertilityModel.ts";
import { startPregnancyPlay } from "../src/pregnancyTimeline.ts";
import { getWorkDecision } from "../src/workplace.ts";
import { nextElectionAge } from "../src/politicalCareer.ts";
import { getRelative } from "../src/birthFamily.ts";
import { personRelationship } from "../src/peopleIdentity.ts";
import { recentBereavements } from "../src/lifeLoss.ts";
import { deserialize, serialize } from "../src/sessionCodec.ts";
import { heirsForSuccession } from "../src/succession.ts";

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

// Keep baseline fixtures independent of the live editorial release.
test.beforeEach(async ({ context }) => {
  await context.route("https://raw.githubusercontent.com/georgi-cole/bglife/content-live/**", route => route.abort("internetdisconnected"));
});

async function changeLanguage(page, language) {
  await expect(page.getByTestId("language")).toHaveCount(0);
  await page.getByTestId("settings").tap();
  await page.getByTestId("language").tap();
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  const back = language === "bg" ? /^(Затвори|Назад към менюто)$/u : /^(Close|Back to main menu)$/u;
  await page.getByRole("dialog").getByRole("button", { name: back }).tap();
}

test("crime leads to a court hearing, prison actions, and a sentence that resumes after reload", async ({ page }) => {
  let life = startCareerLife(newLife(5, null, "sofia"));
  while (life.age < 19 && !life.finished) life = playYear(life);
  expect(life.age).toBe(19);
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  const resume = page.getByRole("button", { name: /^Continue/ });
  await page.goto("./");
  await resume.tap();
  await page.locator('[data-tab="more"]').tap();
  await page.locator('[data-category="crime"]').tap();
  const court = page.locator(".justice-screen");
  await expect(court.getByRole("heading", { name: "Crime", exact: true })).toBeVisible();
  await court.getByTestId("offence.murder").tap();
  const confirm = court.getByRole("button", { name: "Confirm", exact: true });
  await expect(confirm).toBeDisabled();
  await court.getByLabel("Choose a person").selectOption("stranger");
  await confirm.tap();
  await expect(court.getByRole("heading", { name: "Criminal case", exact: true })).toBeVisible();
  await court.getByTestId("defense").tap();
  await court.getByTestId("counsel.appointed").tap();
  await court.getByTestId("trial").tap();
  await court.getByTestId("accept").tap();
  await expect(court.getByRole("heading", { name: "Prison", exact: true })).toBeVisible();
  await expect(court.getByTestId("prison.parole")).toBeDisabled();
  await court.getByTestId("prison.study").tap();
  await expect(court.getByTestId("prison.study")).toBeDisabled();
  await court.getByTestId("serve-year").tap();
  await expect(court.getByRole("progressbar")).toHaveAttribute("value", "1");
  await page.reload();
  await resume.tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^20(?!\d)/);
  await page.getByTestId("open-court").tap();
  await expect(court.getByRole("progressbar")).toHaveAttribute("value", "1");
  await expect(court.getByTestId("prison.study")).toBeEnabled();
});

test("a revealed affair opens a family decision and a breakup survives reload", async ({ page }) => {
  let life = newProfileLife({ seed: 108, city: "plovdiv", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null } });
  while (life.age < 18 && !life.finished) life = playYear(life);
  for (const id of ["family.dating-service", "family.time-together", "family.commit", "family.affair", "family.drama-confess"]) {
    const next = doLifeActivity(life, id);
    expect(next).not.toBe(life);
    life = next;
  }
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  const resume = page.getByRole("button", { name: /^Continue/ });
  await page.goto("./");
  await resume.tap();
  const decision = page.locator('dialog[data-kind="family"]');
  await expect(decision.getByRole("heading", { name: "Trust shaken" })).toBeVisible();
  await decision.getByRole("button", { name: /Break up/ }).tap();
  await expect(decision).toHaveCount(0);
  await expect(page.locator('[data-event-id="family.separate"]')).toBeVisible();
  await page.reload();
  await resume.tap();
  await expect(decision).toHaveCount(0);
  await expect(page.locator('[data-event-id="family.separate"]')).toHaveCount(1);
});

test("a new life advances, keeps its journal after reload, and recovers the previous save", async ({ page, baseURL }) => {
  const localOrigin = new URL(baseURL).origin + "/";
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  page.on("response", response => {
    if (response.url().startsWith(localOrigin) && response.status() >= 400) {
      problems.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on("requestfailed", request => {
    if (request.url().startsWith(localOrigin)) {
      problems.push(`${request.failure()?.errorText} ${request.url()}`);
    }
  });

  // Fix the newborn's seed so the first two birthdays never depend on a mortality roll.
  await page.addInitScript(() => {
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
  await expect(page.locator("html")).toHaveAttribute("lang", "bg");
  await expect(page.getByRole("heading", { name: "Булгарити", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("Булгарити");
  await changeLanguage(page, "en");
  await expect(page.getByRole("heading", { name: "Bulgarity", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("Bulgarity");
  await page.getByRole("button", { name: /^New life/ }).tap();
  await expect(page.getByLabel("Birth city")).toHaveText("Random city");
  await page.getByLabel("Name", { exact: true }).fill("Eva Petrova");
  await page.getByLabel("Birth city").tap();
  const cities = page.getByRole("dialog", { name: "Choose a city" });
  await cities.getByRole("searchbox", { name: "Search cities" }).fill("Sofia");
  await cities.getByRole("button", { name: "Sofia", exact: true }).tap();
  await expect(page.getByLabel("Birth city")).toHaveText("Sofia");
  await page.getByRole("button", { name: "Start life" }).tap();

  const age = page.getByTestId("chapter-age");
  const advance = page.getByTestId("advance");
  await expect(age).toHaveText(/^0(?!\d)/);
  await expect(advance).toBeInViewport({ ratio: 1 });
  await advance.tap();
  await expect(age).toHaveText(/^1(?!\d)/);
  const firstYear = page.locator('[data-life-year="1"]');
  await expect(firstYear).toBeVisible();
  await expect(firstYear.locator("[data-national-news]").getByRole("heading", { name: "National news" })).toBeVisible();
  const firstYearEvents = firstYear.locator(":scope > ul.life-entries");
  const peopleUpdates = firstYear.getByText("Updates from people", { exact: true });
  await expect(peopleUpdates).toBeVisible();
  const firstYearText = await firstYearEvents.innerText();
  await advance.tap();
  await expect(age).toHaveText(/^2(?!\d)/);

  const resume = page.getByRole("button", { name: /^Continue.*Eva Petrova.*Sofia/ });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await resume.tap();
  await expect(age).toHaveText(/^2(?!\d)/);
  await expect(firstYearEvents).toHaveText(firstYearText, { useInnerText: true });
  await expect(peopleUpdates).toBeVisible();
  await expect(page.locator('[data-life-year="2"]')).toBeVisible();

  await page.evaluate(() => localStorage.setItem("bglife.journal.v1", "invalid save"));
  await page.reload();
  await expect(page.getByRole("status")).toContainText("Your journal was restored from its previous save.");
  await resume.tap();
  await expect(age).toHaveText(/^1(?!\d)/);
  await expect(firstYearEvents).toHaveText(firstYearText, { useInnerText: true });
  expect(problems, "runtime errors and failed production requests").toEqual([]);
});

test("the standalone playtest can open without network access", async ({ page, context }) => {
  await context.route(/^https?:\/\//, route => route.abort());
  await page.goto(pathToFileURL(resolve("release/BgLife-Playable.html")).href);
  await changeLanguage(page, "en");
  await page.getByRole("button", { name: /^New life/ }).tap();
  await expect(page.getByLabel("Birth city")).toBeVisible();
});

test("Upcoming leaves birthdays to the journal and opens first-grade enrollment when due", async ({ page }) => {
  let life = startCareerLife(newLife(108, null, "varna"));
  while (life.age < 6) life = playYear(life);
  for (let step = 0; step < 2 && life.lifeSystems.medicalIssue; step++) life = doLifeActivity(life, healthCareActivities(life)[0].id);
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.getByRole("button", { name: /^Continue/ }).tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^6(?!\d)/);
  await page.getByTestId("open-agenda").tap();
  const agenda = page.getByTestId("premium-agenda");
  await expect(agenda.getByRole("heading", { name: "First-grade enrollment" })).toHaveCount(0);
  await expect(agenda.getByRole("button", { name: "Until the next important event" })).toHaveCount(0);
  await agenda.getByRole("button", { name: "Back", exact: true }).tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^6(?!\d)/);
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^7(?!\d)/);
  await page.getByTestId("open-agenda").tap();
  await expect(page.getByRole("heading", { name: "First-grade enrollment" })).toBeVisible();
  await page.getByRole("button", { name: "Open education", exact: true }).tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^7(?!\d)/);
  const school = page.locator('.career-view[data-panel="education"]');
  await expect(school.getByRole("heading", { name: "First-grade enrollment" })).toBeVisible();
  await expect(school.getByRole("heading", { name: "Subjects" })).toHaveCount(0);
  const schoolId = playYear(life).path.school.schoolId;
  await school.locator(`[data-career-action="school.apply.${schoolId}"]`).tap();
  await expect(school.getByRole("heading", { name: "Subjects" })).toHaveCount(0);
  await school.locator(`[data-career-action="school.enroll.${schoolId}"]`).tap();
  await school.locator('[data-subject="math"]').tap();
  await expect(page.locator('[data-career-action="school.test.math"]')).toBeEnabled();
});

test("the hospital takes the same case from symptoms through treatment to a saved recovery", async ({ page }) => {
  let life = startCareerLife(newLife(0, null, "sofia"));
  while (life.age < 5) life = playYear(life);
  expect(life.lifeSystems.healthCondition?.id).toBe("infection");
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const resume = page.getByRole("button", { name: /^Continue/ });
  await resume.tap();
  const health = page.getByTestId("health-care-alert");
  await expect(health).toContainText("Fever and low energy");
  await health.getByRole("button", { name: "Hospital" }).tap();
  await expect(page.locator('[data-activity-id="hospital.treatment"]')).toHaveCount(0);
  await page.locator('[data-activity-id="hospital.clinic"]').tap();
  await page.locator('[data-activity-confirm="hospital.clinic"]').tap();
  await expect(page.getByText(/assessment identified Infection/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).tap();
  await page.locator('[data-activity-id="hospital.treatment"]').tap();
  await page.locator('[data-activity-confirm="hospital.treatment"]').tap();
  await expect(page.getByText(/Recovery is underway/)).toBeVisible();
  await page.reload();
  await resume.tap();
  await expect(health).toHaveCount(0);
  await page.getByTestId("advance").tap();
  await expect(page.locator('[data-life-year="6"]')).toContainText("The journal records your recovery.");
});

test("the play control opens Hospital without advancing an emergency", async ({ page }) => {
  const save = JSON.parse(encodeSave(startCareerLife(newLife(10, null, "sofia"))));
  save.commands = Array.from({ length: 42 }, (_, age) => ({ kind: "year", age }));
  const life = decodeSave(JSON.stringify(save));
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const resume = page.getByRole("button", { name: /^Continue/ });
  const play = page.getByTestId("advance");
  const health = page.getByTestId("health-care-alert");
  const call = page.locator('[data-activity-id="hospital.emergency"]');
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await page.reload();
    await resume.tap();
    await expect(health).toContainText("In-game emergency");
    await expect(page.locator('[data-life-year="43"]')).toHaveCount(0);
    await expect(play).toHaveAttribute("data-play-mode", "hospital");
    await play.tap();
    await expect(call).toBeVisible();
  }
  await call.tap();
  await page.locator('[data-activity-confirm="hospital.emergency"]').tap();
  await expect(page.getByText(/Emergency care stabilized/)).toBeVisible();
  await page.reload();
  await resume.tap();
  await expect(play).toHaveAttribute("data-play-mode", "year");
  await play.tap();
  await expect(page.locator('[data-life-year="43"]')).toBeVisible();
});

test("four Career tabs keep whole words visible at 320 pixels in both languages", async ({ page }) => {
  let life = startCareerLife(newLife(108, null, "sofia"));
  while (life.age < 19) life = playYear(life);
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.setViewportSize({ width: 320, height: 680 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.getByRole("button", { name: /^Continue/ }).tap();
  await page.locator('[data-tab="career"]').tap();
  const tabs = page.locator(".career-panel-tabs button");
  await expect(tabs).toHaveCount(4);
  const checkLabels = async () => {
    const box = await tabs.evaluateAll(items => items.map(button => {
      const { top } = button.getBoundingClientRect();
      const label = button.querySelector("span");
      const text = label.firstChild;
      const splitsWord = [...text.textContent.matchAll(/\S+/g)].some(match => {
        const range = document.createRange();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        return range.getClientRects().length > 1;
      });
      return { top, splitsWord, clipped: label.scrollWidth > label.clientWidth };
    }));
    expect(new Set(box.map(tab => tab.top)).size).toBe(2);
    expect(box.every(tab => !tab.splitsWord && !tab.clipped)).toBe(true);
  };
  await checkLabels();
  await changeLanguage(page, "bg");
  await checkLabels();
});

test("intimacy can repeat and a confirmed pregnancy changes Play until the birth", async ({ page }) => {
  const first = "appMatch.encounter.0";
  const second = "appMatch.encounter.1";
  const seed = Array.from({ length: 1024 }, (_, i) => i).find(i =>
    familyRoll(i, 21, first + ".conception") > 0.07 && familyRoll(i, 21, first + ".suspicion") > 0.02
    && familyRoll(i, 21, second + ".conception") < 0.05 && familyRoll(i, 21, second + ".loss") > 0.2
    && familyRoll(i, 21, second + ".late-loss") > 0.01);
  expect(seed).toBeDefined();
  const chooseStory = s => {
    const choices = getChoices(s);
    const option = choices.find(choice => choice.id === "stay") ?? choices[0];
    return option ? choose(s, option.id) : s;
  };
  let life = newChapterLife(seed);
  while (life.age < 21) {
    const next = playYear(chooseStory(life));
    expect(next.age).toBe(life.age + 1);
    life = next;
  }
  life = startPregnancyPlay(doLifeActivity(chooseStory(life), "family.tinder"));
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.goto("./");
  const resume = page.getByRole("button", { name: /^Continue.*Mila Nikolova/ });
  await resume.tap();
  await page.locator('[data-tab="people"]').tap();
  await page.locator('[data-person="appMatch"]').tap();
  await page.locator('[data-action-group="intimacy"]').tap();
  await page.getByRole("button", { name: /Without protection/ }).tap();
  const result = page.locator('dialog[data-action-phase="outcome"]');
  await expect(result).toBeVisible();
  await expect(result.getByRole("button", { name: "Repeat", exact: true })).toHaveCount(0);
  await result.getByRole("button", { name: "Continue", exact: true }).tap();
  await page.locator('[data-action-group="intimacy"]').tap();
  await page.getByRole("button", { name: /Without protection/ }).tap();

  const alert = page.locator("[data-pregnancy-notice]");
  await expect(alert).toHaveAttribute("data-pregnancy-notice", "test");
  await alert.getByRole("button", { name: "Take the test" }).tap();
  await expect(alert).toHaveAttribute("data-pregnancy-notice", "confirmed");
  await alert.getByRole("button", { name: "Continue", exact: true }).tap();

  const age = page.getByTestId("chapter-age");
  const play = page.getByTestId("advance");
  await expect(play).toHaveAttribute("data-play-mode", "pregnancy");
  await expect(play).toHaveAccessibleName("Trimester 1");
  await page.getByRole("button", { name: "End the pregnancy" }).tap();
  await page.getByRole("dialog", { name: "End the pregnancy" }).getByRole("button", { name: "Back" }).tap();
  await expect(play).toHaveAccessibleName("Trimester 1");
  await play.tap();
  await expect(page.locator('[data-event-id="pregnancy-dating-scan"]')).toBeVisible();
  const pregnancyCard = page.locator(".pregnancy-status");
  await expect(pregnancyCard).toContainText("First trimester");
  await expect(pregnancyCard).toContainText("Dating scan");
  await pregnancyCard.getByRole("button", { name: "Plan questions for the next appointment" }).tap();
  await expect(pregnancyCard).toContainText("You wrote down what you wanted to discuss");
  await expect(play).toHaveAccessibleName("Trimester 2");
  await play.tap();
  await expect(age).toHaveText(/^21(?!\d)/);
  await expect(page.getByRole("button", { name: "End the pregnancy" })).toHaveCount(0);

  await page.reload();
  await resume.tap();
  await expect(play).toHaveAccessibleName("Trimester 3");
  await expect(pregnancyCard).toContainText("Anatomy scan");
  await play.tap();
  await expect(pregnancyCard).toContainText("Third trimester");
  await pregnancyCard.getByRole("button", { name: "Pack the hospital bag" }).tap();
  await expect(pregnancyCard).toContainText("You packed the bag");
  await expect(play).toHaveAccessibleName("Birth");
  await play.tap();
  const naming = page.locator("dialog.birth-naming");
  await expect(naming).toBeVisible();
  await naming.getByRole("button", { name: /^Save name/ }).tap();
  await expect(play).toHaveAttribute("data-play-mode", "year");
  await expect(age).toHaveText(/^21(?!\d)/);
  const leave = page.locator("[data-maternity-status]");
  await expect(leave).toContainText("Maternity leave · first year");
  await leave.getByRole("button", { name: "Career" }).tap();
  const careerLeave = page.locator("[data-career-maternity]");
  await expect(careerLeave).toContainText("Benefit this year");
  await expect(page.getByTestId("open-workplace")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Return to work", exact: true })).toHaveCount(0);
  await play.tap();
  await expect(age).toHaveText(/^22(?!\d)/);
  await expect(leave).toContainText("Maternity leave · second year");
  await leave.getByRole("button", { name: "Career" }).tap();
  await expect(careerLeave).toContainText("4,785.72");
  await careerLeave.getByRole("button", { name: "Return to work", exact: true }).tap();
  await expect(careerLeave).toHaveCount(0);
  await page.getByTestId("open-workplace").tap();
  await expect(page.getByTestId("workplace").locator("[data-work-contact]")).toHaveCount(3);
  await expect(age).toHaveText(/^22(?!\d)/);
});

test("the shopping directory is separate from possessions and a purchase survives reopening the game", async ({ context, page }) => {
  let life = startCareerLife(newProfileLife({ seed: 108, city: "plovdiv", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null } }));
  for (let year = 0; year < 18; year++) life = playYear(life);
  expect(life.age).toBe(18);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(backup => {
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", backup);
  }, serialize({ life, album: [] }));

  await page.goto("./");
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  const assets = page.getByRole("navigation").getByRole("button", { name: "Пари", exact: true });
  await expect(assets).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("navigation").getByRole("button", { name: "Места", exact: true })).toHaveCount(0);
  await page.getByRole("navigation").getByRole("button", { name: "Дейности", exact: true }).tap();
  await page.getByTestId("open-city").tap();
  await expect(page.getByRole("heading", { name: "Град и преместване", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад към дейностите", exact: true }).tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();

  const menu = page.getByRole("region", { name: "Пари и имоти", exact: true });
  await assets.tap();
  await expect(menu.getByText("Нетно състояние")).toHaveCount(0);
  await expect(menu.getByText("В портфейла")).toHaveCount(0);
  await expect(menu.getByRole("button", { name: /^Автокъща/ })).toBeVisible();
  await menu.getByRole("button", { name: /^Жилище и имоти/ }).tap();
  await expect(page.getByRole("button", { name: /^Агенция за имоти/ })).toBeVisible();
  await page.getByRole("button", { name: /^Наеми жилище/ }).tap();
  await page.getByRole("button", { name: /^Самостоятелна гарсониера/ }).tap();
  await page.getByRole("button", { name: /^Подпиши договор за наем/ }).tap();
  await page.locator('[data-asset-confirm="asset.lease.start.studio"]').tap();
  await expect(page.getByRole("status")).toContainText("Подписах договор за наем");
  await page.getByTestId("receipt-open-home").tap();
  await expect(page.getByRole("heading", { name: "Твоята квартира" })).toBeVisible();
  await expect(page.getByText("Годишен наем", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).tap();
  await page.getByRole("button", { name: "Назад", exact: true }).tap();
  await menu.getByRole("button", { name: /^Лични вещи/ }).tap();
  await expect(page.getByRole("button", { name: "Магазини за лични вещи" })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).tap();
  await menu.getByRole("button", { name: "Пазаруване", exact: true }).tap();
  for (const store of [/^Агенция за имоти/, /^Автокъща/, /^Бижутерски магазин/, /^Музикален магазин/, /^Луксозни стоки/]) {
    await expect(page.getByRole("button", { name: store })).toBeVisible();
  }
  await page.getByRole("button", { name: "Магазин за техника", exact: true }).tap();
  await page.getByRole("button", { name: /^Лаптоп/ }).tap();
  await expect(page.getByText("Оценка при препродажба днес", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Купи/ }).tap();
  await page.locator('[data-asset-confirm="asset.buy.laptop"]').tap();
  await expect(page.getByRole("status")).toContainText("Лаптоп");
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await expect(page.locator('[data-event-id="asset.buy.laptop"]')).toBeFocused();
  await expect(page.locator('[data-event-id="asset.buy.laptop"]')).toContainText("Купих лаптоп.");
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^19(?!\d)/);

  await page.close();
  const reopened = await context.newPage();
  await reopened.emulateMedia({ reducedMotion: "reduce" });
  await reopened.goto("./");
  await reopened.getByRole("button", { name: /^Продължи/ }).tap();
  await expect(reopened.getByTestId("chapter-age")).toHaveText(/^19(?!\d)/);
  await reopened.getByRole("navigation").getByRole("button", { name: "Пари", exact: true }).tap();
  const reopenedMenu = reopened.getByRole("region", { name: "Пари и имоти", exact: true });
  await reopenedMenu.getByRole("button", { name: /^Лични вещи/ }).tap();
  await reopened.getByRole("button", { name: "Техника", exact: true }).tap();
  await reopened.getByRole("button", { name: /^Лаптоп/ }).tap();
  await expect(reopened.getByRole("meter", { name: "Състояние на притежанието" })).toHaveAttribute("aria-valuenow", "93");
  await reopened.getByRole("button", { name: /^Заложи/ }).tap();
  await reopened.locator('[data-asset-confirm="asset.pawn.laptop"]').tap();
  await expect(reopened.getByText("Залог · Откупи преди 21 г.")).toBeVisible();
  await expect(reopened.getByRole("button", { name: /^Продай/ })).toHaveCount(0);
  await reopened.getByRole("button", { name: /^Откупи/ }).tap();
  await reopened.locator('[data-asset-confirm="asset.release.laptop"]').tap();
  await expect(reopened.getByRole("button", { name: /^Продай/ })).toBeVisible();
  for (let level = 0; level < 3; level++) await reopened.getByRole("button", { name: "Назад", exact: true }).tap();
  await reopenedMenu.getByRole("button", { name: /^Вложения и придобивки/ }).tap();
  await expect(reopened.getByRole("button", { name: "Инвестиционни фондове", exact: true })).toBeVisible();
  await expect(reopened.getByRole("button", { name: /^Инвестиции/ })).toHaveCount(0);
  await reopened.getByRole("button", { name: "Придобивки", exact: true }).tap();
  await reopened.getByRole("button", { name: /^Лаптоп/ }).tap();
  await expect(reopened.locator('[data-event-id="asset.buy.laptop"]')).toBeFocused();
});

function beforeWorkDecision() {
  for (let seed = 1; seed <= 50; seed++) {
    let life = startCareerLife(newLife(seed, null, "sofia"));
    while (life.age < 19 && !life.finished) life = playYear(life);
    if (life.finished) continue;
    for (const action of ["work.prepare", "work.apply.sofia-shop", "work.interview.sofia-shop.learn", "work.accept.sofia-shop"]) {
      life = doPathAction(life, action);
    }
    if (!life.path.work.job) continue;
    for (let year = 0; year < 4 && !life.finished; year++) {
      const next = playYear(life);
      if (getWorkDecision(next) && !healthCareStatus(life)?.urgent && !healthCareStatus(next)?.urgent) return life;
      life = next;
    }
  }
  throw new Error("Missing workplace fixture");
}

test("Career and Work have separate screens and workplace decisions go to the journal", async ({ page }) => {
  const life = beforeWorkDecision();
  const decision = getWorkDecision(playYear(life));
  await page.addInitScript(saved => {
    if (sessionStorage.getItem("work-fixture")) return;
    sessionStorage.setItem("work-fixture", "loaded");
    localStorage.setItem("bglife.language", "en");
    localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.goto("./");
  const resume = page.getByRole("button", { name: /^Continue/ });
  await resume.tap();
  await expect(page.getByText("Current work", { exact: true })).toHaveCount(0);
  await page.locator('[data-tab="career"]').tap();
  await expect(page.getByRole("heading", { name: "Career", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vacancies · Sofia" })).toBeVisible();
  await page.getByTestId("open-workplace").tap();
  const work = page.getByTestId("workplace");
  await expect(work.getByRole("heading", { name: "Shop assistant" })).toBeVisible();
  await expect(work.getByRole("heading", { name: "Vacancies · Sofia" })).toHaveCount(0);
  await expect(work.getByTestId("work-growth").getByRole("heading", { name: "Career development" })).toBeVisible();
  await work.getByText("Employment contract", { exact: true }).tap();
  await work.getByRole("button", { name: "Resign", exact: true }).tap();
  const review = page.getByRole("dialog", { name: "Resign" });
  await expect(review).toContainText("You keep the service you already earned.");
  await review.getByRole("button", { name: "Cancel", exact: true }).tap();
  await expect(work.getByRole("heading", { name: "Shop assistant" })).toBeVisible();
  await expect(work.locator("[data-work-contact]")).toHaveCount(3);
  await work.locator('[data-work-contact="boss"] button').first().tap();
  await work.getByRole("button", { name: "Ask for feedback" }).tap();
  await expect(work.getByRole("status")).toContainText("suggested agreeing on a deadline at the start");
  await page.getByTestId("advance").tap();

  const prompt = page.getByTestId("work-decision");
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: decision.choices[0].label.en }).tap();
  await expect(prompt).toHaveCount(0);
  const entry = page.locator('[data-event-id="' + decision.choices[0].id + '"]');
  await expect(entry).toHaveCount(1);
  await expect(entry.locator("summary")).toBeVisible();
  await expect(entry.getByText(decision.situation.en, { exact: true })).toBeHidden();
  await entry.locator("summary").tap();
  await expect(entry.getByText(decision.situation.en, { exact: true })).toBeVisible();
  await expect(entry.getByText("I chose · " + decision.choices[0].label.en)).toBeVisible();
  await expect(entry.getByText(/^Performance \+/)).toBeVisible();
  await page.reload();
  await resume.tap();
  await expect(prompt).toHaveCount(0);
  await expect(page.getByText("Current work", { exact: true })).toHaveCount(0);
  await expect(entry).toHaveCount(1);
});

async function resumeFixture(page, life) {
  await page.addInitScript(save => {
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", save);
    localStorage.setItem("bglife.language", "bg");
  }, serialize({ life, album: [] }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.getByRole("button", { name: /^Продължи/ }).tap();
}

function chapterAtShelf() {
  let life = newChapterLife(108);
  while (life.age < 20) {
    const next = playYear(life.age === 19 ? choose(life, "shared") : life);
    expect(next.age).toBe(life.age + 1);
    life = next;
  }
  return life;
}

test("closing a story dialog skips it after reload and allows the next year", async ({ page }) => {
  await resumeFixture(page, chapterAtShelf());
  const decision = page.getByRole("dialog", { name: "Чий е този рафт?" });
  await expect(decision).toBeVisible();
  await expect(page.locator(".life-timeline [data-choice]")).toHaveCount(0);
  await decision.getByRole("button", { name: "Пропусни събитието" }).tap();
  await page.locator('[data-tab="more"]').tap();
  await page.locator('[data-category="gym"]').tap();
  const run = page.locator('[data-activity-id="gym.run"]');
  await expect(run).toHaveAttribute("data-locked", "false");
  await run.tap();
  await page.locator('[data-activity-confirm="gym.run"]').tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await expect(decision).toHaveCount(0);
  await expect(page.locator('[data-event-id="gym.run"]')).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  await expect(decision).toHaveCount(0);
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText(/^21\b/);
  await expect(decision).toHaveCount(0);
  await expect(page.locator('[data-life-year="20"] [data-decision-result]')).toHaveCount(0);
});

test("choosing a response still records its outcome in the current year", async ({ page }) => {
  await resumeFixture(page, chapterAtShelf());
  const decision = page.getByRole("dialog", { name: "Чий е този рафт?" });
  await expect(decision).toBeVisible();
  await decision.getByRole("button", { name: "Запази бурканите за гости" }).tap();
  const result = page.locator('[data-decision-result][data-event-id="keep"]');
  await expect(decision).toHaveCount(0);
  await expect(result).toHaveCount(1);
  await expect(result).toBeFocused();
  await expect(result).toContainText("Под леглото");
  await expect(page.getByTestId("chapter-age")).toHaveText(/^20\b/);
  await page.reload();
  await page.getByRole("button", { name: /^Продължи/ }).tap();
  await expect(result).toHaveCount(1);
});

test("city invitations show options only after opening the dialog", async ({ page }) => {
  let life = startCareerLife(newLife(112, null, "burgas"));
  while (life.age < 16) {
    const next = playYear(life);
    expect(next.age).toBe(life.age + 1);
    life = next;
  }
  await resumeFixture(page, life);
  const dialog = page.getByTestId("decision-dialog");
  const invitation = page.locator("[data-city-opportunity]");
  const choice = "city-life.burgas.story.join";
  await expect(dialog).toHaveCount(0);
  await invitation.tap();
  await expect(dialog).toHaveAttribute("data-kind", "city");
  await dialog.locator('[data-choice="' + choice + '"]').tap();
  await expect(dialog).toHaveCount(0);
  await expect(invitation).toHaveCount(0);
  await expect(page.locator('[data-decision-result][data-event-id="' + choice + '"]')).toBeFocused();
});

test("a preschool memory reads directly in the journal and keeps its heading as the life advances", async ({ page }) => {
  let life = startCareerLife(newLife(11, defaultAvatar, "sofia"));
  for (let year = 0; year < 4; year++) life = playYear(life);
  await page.setViewportSize({ width: 320, height: 760 });
  await resumeFixture(page, life);

  const year = page.locator('[data-life-year="4"]');
  const entry = year.locator('[data-event-id="city-life.sofia.life-preschool-puzzle"]');
  const heading = entry.getByRole("heading", { name: "Предучилищна група" });
  await expect(entry).toHaveClass(/life-event-featured/);
  await expect(heading).toBeVisible();
  await expect(entry).toContainText("две парчета от един пъзел");
  await expect(entry).not.toContainText(/септември|ясно/iu);
  await expect(entry.locator("details")).toHaveCount(0);
  await expect(entry).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(entry).toHaveCSS("border-left-width", "0px");
  const lines = year.locator(":scope > ul.life-entries .life-event-line");
  await expect(lines).toHaveCount(2);
  const metrics = await lines.evaluateAll(items => items.map(line => {
    const { fontSize, fontFamily } = getComputedStyle(line);
    return { left: line.getBoundingClientRect().left, fontSize, fontFamily };
  }));
  expect(metrics[0]).toEqual(metrics[1]);

  const bulletin = year.locator("[data-national-news]");
  await expect(bulletin.getByRole("heading", { name: "Национални новини" })).toBeVisible();
  await expect(bulletin).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(bulletin).toHaveCSS("border-left-width", "0px");
  await expect(bulletin).toHaveCSS("border-top-width", "0px");
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("chapter-age")).toHaveText("5 г.");
  await expect(heading).toBeVisible();
});

test("a partner activity after a skipped decision uses the same local detail in its result and journal", async ({ page }) => {
  let life = newChapterLife(107);
  while (life.age < 18) {
    const next = playYear(life);
    expect(next.age).toBe(life.age + 1);
    life = next;
  }
  const [choice] = getChoices(life);
  if (choice) life = choose(life, choice.id);
  life = doLifeActivity(life, "family.tinder");
  expect(life.lifeSystems.family.partner).toBe("appMatch");
  life = playYear(life);
  expect(life.age).toBe(19);
  await resumeFixture(page, life);

  await page.getByTestId("decision-dialog").getByRole("button", { name: "Пропусни събитието" }).tap();
  await page.locator('[data-tab="people"]').tap();
  await page.locator('[data-person="appMatch"]').tap();
  await page.getByRole("button", { name: "Комплимент", exact: true }).tap();
  const compliment = page.getByRole("dialog", { name: "Комплимент" });
  await expect(compliment).toHaveAttribute("data-action-phase", "choose");
  await compliment.getByRole("button", { name: /За стила/ }).tap();
  await expect(compliment).toHaveAttribute("data-action-phase", "outcome");
  await expect(compliment).toContainText("Похвалих стила");
  await expect(compliment.getByRole("button", { name: "Потвърди" })).toHaveCount(0);
  await compliment.getByRole("button", { name: "Продължи" }).tap();

  await page.getByRole("button", { name: /Поръчайте вечеря/ }).tap();
  const outcome = page.getByRole("dialog", { name: "Поръчайте вечеря" });
  await expect(outcome).toHaveAttribute("data-action-phase", "outcome");
  await expect(outcome).toContainText("„Ергенът“");
  await expect(outcome.locator(".person-dialog-avatar")).toBeVisible();
  await expect(outcome.getByRole("meter", { name: "Връзката се подобри" })).toHaveCount(1);
  await expect(outcome.getByRole("button", { name: "Към дневника" })).toHaveCount(0);
  await outcome.getByRole("button", { name: "Продължи" }).tap();
  await expect(page.locator(".people-profile")).toContainText("Александър Георгиев");
  await page.getByRole("button", { name: "Назад към Хора" }).tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await expect(page.getByTestId("decision-dialog")).toHaveCount(0);
  await expect(page.locator('[data-event-id="people.appMatch.takeaway"]')).toContainText("„Ергенът“");
});

test("a brother's family activities take one tap and use first names and kinship in the result and journal", async ({ page }) => {
  let life = startCareerLife(newProfileLife({
    seed: 5, city: "tryavna", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: false, disposition: null },
  }));
  while (life.age < 8) {
    const next = playYear(life);
    expect(next.age).toBe(life.age + 1);
    life = next;
  }
  const id = "kin-sibling-0";
  const brotherName = getRelative(life, id).name.bg;
  const [brotherFirst, brotherSurname] = brotherName.split(" ");
  await resumeFixture(page, life);
  await page.locator('[data-tab="people"]').tap();
  await page.locator('[data-person="' + id + '"]').tap();

  const timeId = "people." + id + ".family-time";
  await page.getByRole("button", { name: "Прекарайте време заедно", exact: true }).tap();
  life = doLifeActivity(life, timeId);
  const outcome = page.getByRole("dialog");
  await expect(outcome).toHaveAttribute("data-action-phase", "outcome");
  await expect(outcome.locator(".person-dialog-result")).toContainText("брат ми " + brotherFirst);
  await expect(outcome.getByRole("meter")).toHaveAttribute("value", String(personRelationship(life, id)));
  await expect(outcome.locator(".person-dialog-result")).not.toContainText(brotherSurname);
  await outcome.getByRole("button", { name: "Продължи" }).tap();
  await expect(page.locator(".people-profile")).toContainText(brotherName);

  const storyId = "people." + id + ".family-story";
  await page.getByRole("button", { name: "Попитай за семейна история", exact: true }).tap();
  const [, anecdote] = doLifeActivity(life, storyId).history.at(-1).text.bg.split(" · ");
  expect(anecdote).toBeTruthy();
  const text = "История от брат ми " + brotherFirst + ": " + anecdote;
  await expect(outcome.locator(".person-dialog-result")).toHaveText(text);
  await outcome.getByRole("button", { name: "Затвори" }).tap();
  await page.getByRole("button", { name: "Назад към Хора" }).tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await expect(page.locator('[data-event-id="' + storyId + '"]')).toContainText(text);
  await expect(page.locator('[data-event-id="' + timeId + '"]')).toHaveCount(1);
});

test("grandparents appear on the same row above their child in the family tree", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const life = newProfileLife({
    seed: 0, city: "burgas", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Яна Костова", talent: "none", vip: true, wealthy: false, disposition: null },
  });
  await resumeFixture(page, life);
  await page.getByRole("button", { name: "Профил на Яна Костова" }).tap();
  await page.getByRole("button", { name: "Родословно дърво" }).tap();
  const branch = page.locator('.tree-branch[data-side="maternal"]');
  const grandmother = await branch.locator('[data-family-member="kin-maternal-grandmother"]').boundingBox();
  const grandfather = await branch.locator('[data-family-member="kin-maternal-grandfather"]').boundingBox();
  const mother = await branch.locator('[data-family-member="kin-mother"]').boundingBox();
  expect(grandmother.y).toBe(grandfather.y);
  expect(grandmother.x + grandmother.width).toBeLessThan(grandfather.x);
  expect(mother.y).toBeGreaterThan(grandfather.y + grandfather.height);
  await page.getByRole("dialog").getByRole("button", { name: "Затвори" }).tap();
  await page.locator('[data-tab="people"]').tap();
  await page.getByTestId("open-family-tree").tap();
  await expect(page.getByRole("dialog", { name: "Родословно дърво" })).toContainText("Яна Костова");
});

test("More keeps one row per activity and shows a casual encounter and its clinic follow-up", async ({ page }) => {
  let life = startCareerLife(newProfileLife({
    seed: 10, city: "vratsa", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null },
  }));
  for (let year = 0; year < 18; year++) {
    if (healthCareStatus(life)?.urgent) life = doLifeActivity(life, "hospital.emergency");
    life = playYear(life);
  }
  expect(life.age).toBe(18);
  await page.setViewportSize({ width: 900, height: 800 });
  await resumeFixture(page, life);
  await page.locator('[data-tab="more"]').tap();
  const rows = page.locator(".more-directory > button");
  const first = await rows.nth(0).boundingBox();
  const second = await rows.nth(1).boundingBox();
  expect(first.x).toBe(second.x);
  expect(first.y + first.height).toBeLessThanOrEqual(second.y);
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await page.locator('[data-tab="people"]').tap();
  await page.getByTestId("open-family-activities").tap();
  await page.locator('[data-activity-id="family.casual.unprotected"]').tap();
  await page.locator('[data-activity-confirm="family.casual.unprotected"]').tap();
  const outcome = page.getByTestId("activity-outcome");
  await expect(outcome).toContainText("хамали");
  await expect(outcome).toContainText("полово предавана инфекция");
  await expect(outcome.locator(".activity-outcome-changes > span")).toHaveCount(2);
  await outcome.getByRole("button", { name: "Към болницата" }).tap();
  await page.locator('[data-activity-id="hospital.sti-test"]').tap();
  await page.locator('[data-activity-confirm="hospital.sti-test"]').tap();
  await expect(outcome).toContainText("Изследването установи полово предавана инфекция");
  await page.getByRole("dialog").getByRole("button", { name: "Затвори", exact: true }).tap();
  await page.locator('[data-activity-id="hospital.sti-treatment"]').tap();
  await page.locator('[data-activity-confirm="hospital.sti-treatment"]').tap();
  await expect(outcome).toContainText("Лечението приключи");
});

function adoptionFixture(age) {
  let life = startCareerLife(newProfileLife({
    seed: 117, city: "sofia", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Яна Иванова", talent: "none", vip: true, wealthy: true, disposition: null },
  }));
  for (let year = 0; year < age; year++) life = playYear(life);
  expect(life.age).toBe(age);
  return life;
}

for (const age of [21, 68]) {
  test(`an adoption application at age ${age} stays in Love and family and reports the outcome`, async ({ page }) => {
    await resumeFixture(page, adoptionFixture(age));
    await page.locator('[data-tab="people"]').tap();
    await page.getByTestId("open-family-activities").tap();
    const adoption = page.locator('[data-category="adoption"]');
    await expect(adoption).toHaveAttribute("aria-expanded", "false");
    await adoption.tap();
    await expect(adoption).toHaveAttribute("aria-expanded", "true");
    const region = page.getByRole("region", { name: "Любов и семейство" });
    const apply = region.getByRole("button", { name: /^Подай заявление/ });
    await expect(apply).toHaveCount(1);
    await apply.tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("status")).toContainText(age === 21 ? "социално проучване" : "между 15 и 50 години");
    await sheet.getByRole("button", { name: "Затвори", exact: true }).tap();
    await expect(region).toBeVisible();
    const saved = deserialize(await page.evaluate(() => localStorage.getItem("bglife.journal.v1"))).life;
    expect(saved.lifeSystems.reproduction.adoption?.stage).toBe(age === 21 ? "review" : undefined);
  });
}

test("the journal opens an adoption match inside the expanded family section", async ({ page }) => {
  const submitted = doLifeActivity(adoptionFixture(21), "adoption.apply-resources");
  const life = advance(advance(submitted));
  expect(life.lifeSystems.reproduction.adoption.stage).toBe("offer");
  await resumeFixture(page, life);
  await page.locator(".journal-family-alert").filter({ hasText: "Предложение за осиновяване" })
    .getByRole("button", { name: "Виж", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Любов и семейство" })).toBeVisible();
  const adoption = page.locator('[data-category="adoption"]');
  await expect(adoption).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator('[data-activity-id="adoption.start-placement"]')).toBeVisible();
  await expect(page.locator('[data-activity-id="adoption.decline"]')).toBeVisible();
});

test("social networks keep account creation and posting inside the chosen platform", async ({ page }) => {
  await resumeFixture(page, adoptionFixture(21));
  await page.locator('[data-tab="more"]').tap();
  await page.locator('[data-category="social"]').tap();
  const instagram = page.getByTestId("open-platform-instagram");
  await expect(instagram).toContainText("Нямаш профил");
  await expect(page.locator('[data-activity-id="social.instagram.register"]')).toHaveCount(0);
  await instagram.tap();
  await expect(page.getByRole("heading", { name: "Instagram", exact: true })).toBeVisible();
  await expect(page.getByTestId("open-platform-facebook")).toHaveCount(0);
  await page.locator('[data-activity-id="social.instagram.register"]').tap();
  const sheet = page.getByRole("dialog");
  await sheet.locator('[data-activity-confirm="social.instagram.register"]').tap();
  await expect(sheet.getByRole("status")).toContainText("Профилът ти в Instagram е готов");
  await sheet.getByRole("button", { name: "Затвори", exact: true }).tap();
  await expect(page.locator('[data-activity-id="social.instagram.photo"]')).toBeVisible();
  await expect(page.locator('[data-activity-id="social.facebook.register"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Назад към социалните мрежи" }).tap();
  await expect(instagram).toContainText("0 публикации");
  await expect(page.locator('[data-activity-id="social.instagram.photo"]')).toHaveCount(0);
  await instagram.tap();
  await expect(page.locator('[data-activity-id="social.instagram.photo"]')).toBeVisible();
});

test("pet directory opens only the selected companion's actions", async ({ page }) => {
  const life = doLifeActivity(doLifeActivity(adoptionFixture(21), "pets.adopt"), "pets.rescue");
  await resumeFixture(page, life);
  await page.locator('[data-tab="more"]').tap();
  await page.locator('[data-category="pets"]').tap();
  await expect(page.getByText("2/10")).toBeVisible();
  await expect(page.getByTestId("open-pet-1")).toBeVisible();
  await expect(page.getByTestId("open-pet-2")).toBeVisible();
  await expect(page.locator('[data-activity-id="pets.play.1"]')).toHaveCount(0);
  await page.getByTestId("open-pet-1").tap();
  await expect(page.getByRole("heading", { name: life.lifeSystems.pets.companions[0].name.bg })).toBeVisible();
  await expect(page.locator('[data-activity-id="pets.play.1"]')).toBeVisible();
  await expect(page.locator('[data-activity-id="pets.vet.1"]')).toBeVisible();
  await expect(page.locator('[data-activity-id="pets.play.2"]')).toHaveCount(0);
  await expect(page.locator('[data-activity-id="pets.adopt"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Назад към любимците" }).tap();
  await expect(page.getByTestId("open-pet-2")).toBeVisible();
});

test("the journal puts a close loss and its stat changes in a dedicated card", async ({ page }) => {
  let life = startCareerLife(newProfileLife({
    seed: 108, city: "tryavna", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Лора Найденова", talent: "none", vip: true, wealthy: true, disposition: null },
  }));
  const parentLoss = () => recentBereavements(life).find(row => /^(Mother|Father)$/.test(row.bereavement.relationship.en));
  while (life.age < 66 && !life.finished && !parentLoss()) {
    life = playYear(["gym.walk", "fun.drawing", "fun.practice-music"].reduce(
      (state, id) => doLifeActivity(state, id), life));
  }
  const loss = parentLoss();
  expect(loss?.statsDelta.joy).toBeLessThan(0);
  await resumeFixture(page, life);
  const card = page.getByTestId("journal-bereavement").filter({ hasText: loss.bereavement.name.bg });
  await expect(card).toBeVisible();
  await expect(card).toContainText(loss.bereavement.relationship.bg);
  await expect(card).toContainText(`Радост ${loss.statsDelta.joy}`);
  await expect(card).toContainText(`Здраве ${loss.statsDelta.health}`);
  const person = loss.bereavement.person;
  await card.getByText("Уреди прощаването", { exact: true }).tap();
  await card.getByTestId(`farewell.${person}.cremation`).tap();
  await expect(card.getByTestId(`farewell.${person}.burial`)).toHaveCount(0);
  await card.getByTestId(`farewell.${person}.attend`).tap();
  await expect(card.getByTestId(`farewell.${person}.skip`)).toHaveCount(0);
});

test("a death opens the animated memorial and a named heir can continue after reading the journal", async ({ page }) => {
  let life = startCareerLife(newProfileLife({
    seed: 2, city: "sofia", avatar: defaultAvatar, presentation: "female",
    profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null },
  }));
  for (let year = 0; year < 60; year++) {
    if (life.age === 20) life = doLifeActivity(doLifeActivity(life, "legacy.add.friend"), "legacy.prepare");
    if (healthCareStatus(life)?.urgent) life = doLifeActivity(life, "hospital.emergency");
    life = playYear(life);
  }
  if (healthCareStatus(life)?.urgent) life = doLifeActivity(life, "hospital.emergency");
  const ended = playYear(life);
  const [heir] = heirsForSuccession(ended);
  expect(heir?.id).toBe("friend");
  await page.addInitScript(() => {
    window.deathCues = 0;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.endsWith("/bglife_death.wav")) window.deathCues++;
      return Promise.resolve();
    };
  });
  await resumeFixture(page, life);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByTestId("advance").tap();
  const memorial = page.getByTestId("death-memorial");
  await expect(memorial).toContainText("Лора Иванова");
  await expect(memorial.getByTestId("death-cause")).toContainText(/\S/u);
  await expect(memorial.locator(".memorial-stone")).toHaveCSS("animation-name", "memorial-reveal");
  expect(await page.evaluate(() => window.deathCues)).toBe(1);
  await page.getByRole("button", { name: "Прочети дневника" }).tap();
  await expect(page.locator('[data-event-id="death"]')).toContainText("Животът ми приключи");
  await page.getByRole("button", { name: "Към епилога" }).tap();
  await page.getByTestId("epilogue-continue-heir").tap();
  await page.getByTestId("succession-heir-friend").tap();
  await page.getByTestId("succession-confirm").tap();
  await expect(page.getByTestId("chapter-age")).toContainText(String(heir.age));
  const saved = deserialize(await page.evaluate(() => localStorage.getItem("bglife.journal.v1")));
  expect(saved.life.profile.name).toBe(heir.name.bg);
  expect(saved.album.at(-1)?.death).toEqual(ended.death);
});

test("the playtest can turn back time from the journal or the first memorial action", async ({ page }) => {
  let life = startCareerLife(newLife(331, defaultAvatar, "sofia"));
  while (life.age < 3 && !life.finished) life = playYear(life);
  expect(playYear(life).death?.age).toBe(3);
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "bg");
    for (const key of ["bglife.journal.v1", "bglife.premium.playtest.v1"]) {
      if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
    }
  }, serialize({ life, album: [] }));
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const resume = page.getByRole("button", { name: /^Продължи/ });
  const rewind = page.getByTestId("rewind-year");
  const memorialRewind = page.getByTestId("epilogue-rewind");
  const confirm = page.getByTestId("confirm-rewind");
  const age = page.getByTestId("chapter-age");

  await page.goto("./");
  await resume.tap();
  await expect(rewind).toHaveCount(0);
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("death-memorial")).toBeVisible();
  await expect(memorialRewind).toHaveCount(0);

  await page.goto("./?premium=playtest");
  await resume.tap();
  const buttons = page.locator(".journal-banner button");
  await expect(buttons).toHaveCount(5);
  const bounds = await buttons.evaluateAll(items => items.map(button => {
    const { left, right, top, height } = button.getBoundingClientRect();
    return { left, right, center: top + height / 2 };
  }));
  expect(new Set(bounds.map(button => button.center)).size).toBe(1);
  expect(bounds.every((button, index) => button.left >= (bounds[index - 1]?.right ?? 0) && button.right <= 320)).toBe(true);
  await rewind.tap();
  await page.getByRole("dialog", { name: "Върни времето" }).getByRole("button", { name: "Отказ" }).tap();
  await expect(age).toHaveText("3 г.");
  await page.getByTestId("advance").tap();
  await expect(page.getByTestId("life-recap").locator(".ending-actions button").first()).toHaveText("Върни времето");
  await expect(memorialRewind).toHaveCSS("background-color", "rgb(185, 209, 246)");
  await memorialRewind.tap();
  await confirm.tap();
  await expect(age).toHaveText("2 г.");
  await expect(page.getByTestId("death-memorial")).toHaveCount(0);
  await rewind.tap();
  await confirm.tap();
  await expect(age).toHaveText("1 г.");
  await page.reload();
  await resume.tap();
  await expect(age).toHaveText("1 г.");
});

test("an out-of-town family profile offers contact by phone and a visit in the right city", async ({ page }) => {
  let life = startCareerLife(newProfileLife({
    seed: 108, city: "tryavna", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Яна Костова", talent: "none", vip: true, wealthy: true, disposition: null },
  }));
  while (life.age < 18) {
    const next = playYear(life);
    expect(next.age).toBe(life.age + 1);
    life = next;
  }
  life = doAction(life, "move.sofia");
  expect(life.city).toBe("sofia");
  const motherFirst = getRelative(life, "kin-mother").name.bg.split(" ")[0];
  const visitText = "майка ми " + motherFirst + " в Трявна";
  await resumeFixture(page, life);
  await page.locator('[data-tab="people"]').tap();
  await page.locator('[data-person="kin-mother"]').tap();

  await expect(page.locator(".people-profile")).toContainText("Трявна");
  await expect(page.getByRole("button", { name: "Прати съобщение", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Поискай семеен съвет", exact: true })).toBeVisible();
  await expect(page.locator('[data-action-group="walk"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Обади се", exact: true }).tap();
  const call = page.getByRole("dialog", { name: "Обади се" });
  await expect(call.getByRole("button", { name: /Как мина денят/ })).toBeVisible();
  await call.getByRole("button", { name: "Затвори" }).tap();

  const visit = page.getByRole("button", { name: /^Посети в Трявна/ });
  await expect(visit).toContainText("35");
  await visit.tap();
  const result = page.getByRole("dialog", { name: "Посети в Трявна" });
  await expect(result).toHaveAttribute("data-action-phase", "outcome");
  await expect(result.locator(".person-dialog-result")).toContainText(visitText);
  await result.getByRole("button", { name: "Продължи", exact: true }).tap();
  await expect(page.locator(".people-profile")).toContainText("Трявна");
  await page.getByRole("button", { name: "Назад към Хора" }).tap();
  await page.getByRole("button", { name: "Към дневника", exact: true }).tap();
  await expect(page.locator('[data-event-id="people.kin-mother.visit.tryavna"]')).toContainText(visitText);
});

test("closing a wedding invitation preserves the option to respond later", async ({page}) => {
  let life = startCareerLife(newProfileLife({
    seed: 5, city: "tryavna", presentation: "female", avatar: defaultAvatar,
    profile: {name: "Яна Костова", talent: "none", vip: true, wealthy: true, disposition: null},
  }));
  while (life.age < 30 && !weddingDecision(life)) {
    if (hasPendingStoryDecision(life)) {
      const [choice] = getChoices(life);
      life = choice ? choose(life, choice.id) : skipDecision(life, life.sceneId);
    }
    const next = playYear(life);
    expect(next.age).toBe(life.age + 1);
    life = next;
  }
  const wedding = weddingDecision(life);
  expect(wedding).not.toBeNull();
  await resumeFixture(page, life);
  await expect(page.getByTestId("decision-dialog")).toHaveCount(0);
  await page.getByRole("button", {name: "Покана за сватба", exact: true}).tap();
  const dialog = page.getByRole("dialog", {name: "Покана за сватба"});
  await expect(dialog.getByRole("button", {name: /^Отиди на сватбата/})).toBeVisible();
  await expect(dialog.getByRole("button", {name: "Изпрати поздравления", exact: true})).toBeVisible();
  await dialog.getByRole("button", {name: "Затвори", exact: true}).tap();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Покана за сватба", exact: true})).toBeVisible();
  await expect(page.locator('[data-event-id="' + wedding.id + '"]')).toContainText("сключи брак");
  await page.reload();
  await page.getByRole("button", {name: /^Продължи/}).tap();
  await page.getByRole("button", {name: "Покана за сватба", exact: true}).tap();
  await dialog.getByRole("button", {name: "Изпрати поздравления", exact: true}).tap();
  await expect(page.getByRole("button", {name: "Покана за сватба", exact: true})).toHaveCount(0);
  await expect(page.locator('[data-event-id="' + wedding.id + '"]')).toContainText("сключи брак");
});

test("special careers keep casting, the current role and side projects on distinct screens", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 730 });
  let life;
  for (let seed = 1; seed <= 12; seed++) {
    let candidate = startCareerLife(newLife(seed, defaultAvatar, "sofia"));
    while (candidate.age < 19 && !candidate.finished) {
      if (candidate.age >= 15) {
        candidate = doPathAction(candidate, "special.actor.drama");
        candidate = doPathAction(candidate, "special.actor.camera");
      }
      candidate = playYear(candidate);
    }
    if (candidate.finished) continue;
    const audition = doPathAction(candidate, "special.actor.audition.sofia-background");
    if (audition.path.special?.actor.offer) { life = candidate; break; }
  }
  expect(life).toBeDefined();
  await page.addInitScript(saved => {
    if (sessionStorage.getItem("special-career-fixture")) return;
    sessionStorage.setItem("special-career-fixture", "loaded");
    localStorage.setItem("bglife.language", "en");
    localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.goto("./");
  const resume = page.getByRole("button", { name: /^Continue/ });
  await resume.tap();
  const openSpecial = async () => {
    await page.locator('[data-tab="career"]').tap();
    const tabs = page.getByRole("group", { name: "Education and work" });
    expect(await tabs.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(await tabs.evaluate(element => element.clientWidth));
    await page.getByRole("button", { name: "Special", exact: true }).tap();
  };
  await openSpecial();
  await expect(page.getByTestId("special-careers")).toBeVisible();
  await expect(page.locator("[data-special-career]")).toHaveCount(5);
  await page.locator('[data-special-career="actor"]').tap();
  await page.locator("summary").filter({ hasText: "Under the Last Bridge" }).tap();
  const action = id => page.locator('[data-career-action="' + id + '"]');
  await action("special.actor.audition.sofia-background").tap();
  await action("special.actor.sign.sofia-background.fixed").tap();
  await page.getByTestId("open-workplace").tap();
  const work = page.getByTestId("workplace");
  await expect(work.getByRole("heading", { name: "Under the Last Bridge" })).toBeVisible();
  await expect(work.getByRole("button", { name: "Send a self-tape" })).toHaveCount(0);
  await action("special.actor.work.rehearse").tap();
  await expect(work.getByRole("status")).toContainText("toughest scene");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await openSpecial();
  await page.locator('[data-special-career="creator"]').tap();
  await action("special.creator.open.tiktok").tap();
  await action("special.creator.publish.long").tap();
  await expect(page.locator(".career-row").filter({ hasText: "Followers" })).not.toContainText(/^Followers0$/);
  await page.reload();
  await resume.tap();
  const productionDecision = page.getByTestId("work-decision");
  await expect(productionDecision.getByRole("heading")).toHaveText(/^(A line off camera|A heavy coat in a July scene|The cup is in the other hand)$/);
  await productionDecision.getByRole("button", { name: "Skip", exact: true }).tap();
  await expect(productionDecision).toHaveCount(0);
  await openSpecial();
  await page.locator('[data-special-career="creator"]').tap();
  await expect(page.getByRole("heading", { name: "TikTok" })).toBeVisible();
  expect(Number(await page.locator(".career-row").filter({ hasText: "Followers" }).locator("strong").textContent())).toBeGreaterThan(0);
  await page.getByTestId("open-workplace").tap();
  await expect(work.getByRole("heading", { name: "Under the Last Bridge" })).toBeVisible();
});

test("a political mandate blocks vacancies and requires a response to a bribe", async ({ page }) => {
  let life = startCareerLife(newLife(1, defaultAvatar, "sofia"));
  const apply = id => {
    const next = doPathAction(life, "special.politics." + id);
    expect(next).not.toBe(life);
    life = next;
  };
  const ageTo = age => {
    while (life.age < age && !life.finished) {
      const next = playYear(life);
      expect(next).not.toBe(life);
      life = next;
    }
  };
  for (let age = 16; age <= nextElectionAge(18, "council"); age++) {
    ageTo(age);
    apply("civic");
    apply("volunteer");
    if (age === 18) apply("run.council.independent");
    if (age >= 18) apply("campaign.field");
  }
  apply("campaign.register");
  apply("campaign.meeting");
  apply("campaign.debate");
  life = playYear(life);
  expect(life.path.special.politics.last.won).toBe(true);
  apply("swear.council");

  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  const resume = page.getByRole("button", { name: /^Continue/ });
  await page.goto("./");
  await resume.tap();
  await page.locator('[data-tab="career"]').tap();
  await expect(page.getByText("Other paid work is paused for the term in office.", { exact: true })).toBeVisible();
  await page.getByTestId("open-workplace").tap();
  await expect(page.getByText("Recognition 0% · Reputation 0", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to journal" }).tap();
  await page.getByTestId("advance").tap();
  const decision = page.getByTestId("work-decision");
  await expect(decision.getByRole("heading", { name: "An envelope before the vote" })).toBeVisible();
  await expect(decision.getByRole("button", { name: "Skip" })).toHaveCount(0);
  await decision.getByRole("button", { name: "Decline and report it" }).tap();
  await expect(decision).toHaveCount(0);
  const reported = page.locator('[data-event-id="public-office.bribe.report"]');
  await expect(reported).toBeVisible();
  await page.reload();
  await resume.tap();
  await expect(decision).toHaveCount(0);
  await expect(reported).toBeVisible();
});

test("politics lets a player meet a contact and find relevant degrees", async ({ page }) => {
  let life = startCareerLife(newLife(1, defaultAvatar, "sofia"));
  while (life.age < 19 && !life.finished) life = playYear(life);
  expect(life.path.school.diploma).toBeTruthy();
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.goto("./");
  await page.getByRole("button", { name: /^Continue/ }).tap();
  await page.locator('[data-tab="career"]').tap();
  await page.getByRole("button", { name: "Special", exact: true }).tap();
  await page.locator('[data-special-career="politics"]').tap();
  await page.locator("summary").filter({ hasText: "Political contacts" }).tap();
  await page.locator('[data-career-action="special.politics.circle.meet.yana"]').tap();
  await expect(page.getByTestId("career-feedback")).toContainText("actual schedule");
  await expect(page.locator("summary").filter({ hasText: "Yana Kvartalova" })).toBeVisible();
  await page.locator("summary").filter({ hasText: "Preparing for politics" }).tap();
  await page.getByRole("button", { name: "Browse degree programmes" }).tap();
  await expect(page.getByText("Political science", { exact: true })).toBeVisible();
  await expect(page.getByText("Public administration", { exact: true })).toBeVisible();
});

test("a partner can receive a custom gift and a breakup requires confirmation", async ({ page }) => {
  let life = newChapterLife(108);
  while (life.age < 18) life = playYear(choose(life, getChoices(life)[0].id));
  life = doLifeActivity(choose(life, getChoices(life)[0].id), "family.tinder");
  expect(life.lifeSystems.family.partner).toBe("appMatch");
  await page.addInitScript(saved => {
    localStorage.setItem("bglife.language", "en");
    if (!localStorage.getItem("bglife.journal.v1")) localStorage.setItem("bglife.journal.v1", saved);
  }, serialize({ life, album: [] }));
  await page.goto("./");
  await page.getByRole("button", { name: /^Continue.*Mila Nikolova/ }).tap();
  await page.locator('[data-tab="people"]').tap();
  await page.locator('[data-person="appMatch"]').tap();
  await page.getByRole("button", { name: "Ask for money" }).tap();
  const chooser = page.getByRole("dialog", { name: "Ask for money" });
  await expect(chooser.locator("[data-person-option] strong")).toHaveText(["€10", "€50", "€100", "€1000"]);
  await chooser.getByRole("button", { name: "Close" }).tap();
  await page.getByRole("button", { name: "Give money" }).tap();
  const gift = page.getByRole("dialog", { name: "Give money" });
  await gift.getByLabel("Custom amount in euros").fill("12,50");
  await gift.getByRole("button", { name: "Give €12.50" }).tap();
  await expect(gift).toHaveAttribute("data-action-phase", "outcome");
  await expect(gift.locator("#person-action-result")).toContainText("€12.50");
  await gift.getByRole("button", { name: "Continue" }).tap();
  await page.getByRole("button", { name: "Break up" }).tap();
  const confirmation = page.getByRole("dialog", { name: "Break up" });
  await expect(confirmation).toHaveAttribute("data-action-phase", "confirm");
  await confirmation.getByRole("button", { name: "Back" }).tap();
  await expect(page.locator(".people-profile")).toContainText("Dating");
  await page.getByRole("button", { name: "Break up" }).tap();
  await confirmation.getByRole("button", { name: "Confirm" }).tap();
  await expect(confirmation).toHaveAttribute("data-action-phase", "outcome");
  await confirmation.getByRole("button", { name: "Continue" }).tap();
  await page.getByRole("button", { name: "Back to People" }).tap();
  await expect(page.getByRole("heading", { name: "Former partners" })).toBeVisible();
  await expect(page.locator('[data-person="appMatch"]')).toContainText("Relationship ended at age " + life.age);
});

test("creator keeps the draft while previewing the character at an older age", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("bglife.language", "en");
    const getValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = values => {
      if (values instanceof Uint32Array && values.length === 1) { values[0] = 108; return values; }
      return getValues(values);
    };
  });
  await page.goto("./");
  await page.getByRole("button", { name: /^New life/i }).tap();
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Eva Petrova");
  await page.getByRole("button", { name: /^Appearance/ }).tap();
  const editor = page.getByRole("dialog", { name: "Appearance" });
  await editor.getByRole("button", { name: "Teen", exact: true }).tap();
  await expect(editor.getByRole("img", { name: "Character portrait" })).toHaveAttribute("data-avatar-stage", "teen");
  await editor.getByRole("button", { name: "Done" }).tap();
  await expect(name).toHaveValue("Eva Petrova");
  await expect(page.locator(".setup-baby")).toHaveAttribute("data-avatar-stage", "baby");
  await page.getByRole("button", { name: "Start life", exact: true }).tap();

  await expect(page.getByTestId("chapter-age")).toHaveText(/^0(?!\d)/);
});

test("inheritance shows two actions and lists eligible people inside the heir picker", async ({ page }) => {
  let adult = startCareerLife(newProfileLife({
    seed: 1, city: "sofia", avatar: defaultAvatar, presentation: "female",
    profile: { name: "Лора Иванова", talent: "none", vip: false, wealthy: false, disposition: null },
  }));
  while (adult.age < 18) adult = playYear(adult);
  await resumeFixture(page, adult);
  await page.locator('[data-tab="people"]').tap();
  await page.getByTestId("open-legacy").tap();

  const menu = page.getByRole("region", { name: "Наследство" });
  await expect(menu.locator("[data-activity-id]")).toHaveCount(2);
  const designate = menu.getByRole("button", { name: "Посочи наследник" });
  await designate.tap();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Посочи наследник" })).toBeVisible();
  const parent = sheet.getByRole("button", { name: /Майка/u });
  await expect(parent).toBeVisible();
  await expect(sheet.getByRole("button", { name: /Ели|Руми/u })).toHaveCount(0);
  await parent.tap();
  await expect(sheet.getByRole("status")).toContainText("Оставих свободната част");
  await sheet.getByRole("button", { name: "Затвори", exact: true }).tap();
  await expect(designate).toBeFocused();
  await menu.getByRole("button", { name: "Раздели по равно" }).tap();
  await sheet.getByRole("button", { name: "Потвърди" }).tap();
  await expect(sheet.getByRole("status")).toContainText("по равно");
  await sheet.getByRole("button", { name: "Затвори", exact: true }).tap();
  const saved = deserialize(await page.evaluate(() => localStorage.getItem("bglife.journal.v1")));
  expect(saved.life.lifeSystems.legacy.plan).toEqual({ mode: "equal" });
});

test("the home shortcuts fit on one row and open the guide, mail composer and history", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./");
  const home = page.getByRole("navigation", { name: "Начално меню" });
  const shortcuts = home.getByRole("group", { name: "Преки пътища" });
  const controls = shortcuts.locator("button, a");
  await expect(controls).toHaveCount(6);
  const tops = await controls.evaluateAll(items => items.map(item => item.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  await expect(shortcuts.getByRole("link", { name: "Докладвай бъг" })).toHaveAttribute("href", "mailto:support@kolequant.com");
  const music = shortcuts.getByRole("button", { name: "Музика" });
  await music.tap();
  await expect(music).toHaveAttribute("aria-pressed", "false");
  await shortcuts.getByRole("button", { name: "Как се играе" }).tap();
  const guide = page.getByRole("dialog");
  await expect(guide.getByText(/Автоматичен запис в браузъра/u)).toHaveCount(0);
  await guide.getByRole("button", { name: "Към менюто" }).tap();

  const history = home.getByRole("button", { name: "BG История" });
  const lives = home.getByRole("button", { name: "Животи" });
  expect((await history.boundingBox()).y).toBe((await lives.boundingBox()).y);
  await history.tap();
  const region = page.getByRole("region", { name: "BG История" });
  await expect(region.locator("img")).toBeVisible();
  await expect(region.getByRole("status")).toContainText("Свържи се с интернет");
  await region.getByRole("button", { name: "Назад към менюто" }).tap();
  await expect(history).toBeVisible();
});
