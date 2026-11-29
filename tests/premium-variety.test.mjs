import assert from "node:assert/strict";
import test from "node:test";
import { simulatedPacks, simulatePremiumVariety } from "../scripts/premium-variety.mjs";

// The full acceptance run is opt-in because every turn renders and dispatches real game actions.
// Run `node scripts/premium-variety.mjs` for the full JSON report, or set BGLIFE_VARIETY_FULL=1 for assertions.
const full = process.env.BGLIFE_VARIETY_FULL === "1";
const sample = full ? 500 : 16;

for (const pack of simulatedPacks) {
  test("QA-03 runs " + sample + " fixed-seed " + pack + " lives across four city and strategy cohorts", { timeout: 300_000 }, context => {
    const result = simulatePremiumVariety(pack, sample);
    const variants = Object.entries(result.variants);
    const seen = variants.filter(([, value]) => value.lives);
    const families = new Map();
    for (const [key, value] of seen) {
      const group = key.split(".")[0];
      const family = families.get(group) ?? { variants: 0, cities: new Set() };
      family.variants++;
      for (const city of Object.keys(value.cities)) family.cities.add(city);
      families.set(group, family);
    }
    const varied = [...families].filter(([, value]) => value.variants >= 2 && value.cities.size >= 2);
    const rare = variants.filter(([, value]) => value.frequency === "rare").map(([key, value]) => key + " (" + value.lives + ")");
    const unobserved = variants.filter(([, value]) => value.frequency === "unobserved").map(([key]) => key);
    const cooldown = Object.fromEntries(Object.entries(result.repeatGaps).filter(([key]) =>
      key === "mandate.challenge" || key === "legacy.decade" || key === "tenancy.turnover"));
    context.diagnostic(JSON.stringify({
      entered: result.entered, ended: result.ended, years: result.years,
      applied: result.actionsApplied, blockedYears: result.globalBlockedYears,
      calendarStops: result.calendarStops, noActions: result.activityFreeYears,
      blankEventYears: result.blankEventYears, longestBlankStreak: result.longestBlankStreak,
      withDelayed: result.livesWithDelayedConsequences, stackedNoticeYears: result.yearsWithStackedNotices,
      peakNotices: result.peakNotifications, sameYearBlocks: result.sameYearBlocks,
      variedFamilies: varied.map(([name]) => name), rare, unobserved, cooldown,
      rejectedEnabled: result.rejectedEnabled,
    }));

    assert.equal(result.lives, sample);
    assert.equal(Object.keys(result.cohorts).length, 4);
    for (const strategies of Object.values(result.cohorts)) assert.equal(Object.keys(strategies).length, 4);
    assert.ok(result.entered >= Math.ceil(sample * .99), "a main path should be available at the fixture starting age");
    assert.ok(result.actionsApplied >= result.entered * 4, "a cohort must traverse gameplay after entering");
    assert.equal(result.calendarStops, 0, "the normal yearly loop must advance or end the life");
    assert.deepEqual(result.rejectedEnabled, {}, "visible enabled actions must dispatch when the global journal permits them");
    assert.ok(result.livesWithDelayedConsequences > 0, "exercise at least one later consequence of starting the career");
    assert.ok(varied.length >= (full ? 3 : 2), "exercise three distinct families with two variants across at least two cities");
    assert.ok(result.sameYearBlocks > 0, "exercise an action cooldown");
    if (pack === "politics" && full) {
      const minimum = Math.min(...Object.keys(result.repeatGaps["mandate.challenge"] ?? {}).map(Number));
      assert.ok(Number.isFinite(minimum) && minimum >= 2, "mandate challenge families must not repeat in consecutive years");
    }
    if (pack === "vampire" && full) {
      const minimum = Math.min(...Object.keys(result.repeatGaps["legacy.decade"] ?? {}).map(Number));
      assert.equal(minimum, 10, "repeat decadal events at intervals of at least ten birthdays");
    }
  });
}
