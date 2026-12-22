import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { relativesOf } from "../src/birthFamily.ts";
import { cityIds } from "../src/cities.ts";
import {
  advanceToNextEvent, choose, decodeSave, doAction, doLifeActivity, encodeSave, getCityOpportunity,
  getLifeActivities, newProfileLife, startCareerLife,
} from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import { cityDecision } from "../src/journalDecisions.ts";
import { getCityEvent } from "../src/cityLife.ts";
import { guestEvents } from "../src/guestEvents.ts";
import { yearGuidance } from "../src/lifeGuidance.ts";
import { healthCareActivities } from "../src/lifeCare.ts";
import { lifeRecap, nextLifeAmbition } from "../src/lifeRecap.ts";
import { forkDecisionChoices, forkLifeAtCheckpoint } from "../src/premiumLives.ts";

function newborn(seed, city) {
  return startCareerLife(newProfileLife({
    seed, city, presentation: "female", avatar: defaultAvatar,
    profile: { name: "Мила Николова", talent: "none", disposition: null, vip: true, wealthy: false },
  }));
}

function toAge(life, age) {
  while (life.age < age && !life.finished) {
    const next = playYear(life);
    assert.notEqual(next, life, `Age ${life.age}`);
    life = next;
  }
  assert.equal(life.age, age);
  return life;
}

test("an unselected birthplace can draw every town and an explicit choice survives saving", () => {
  const drawn = new Set(Array.from({ length: 250 }, (_, seed) => newborn(seed).birthCity));
  assert.deepEqual(drawn, new Set(cityIds));
  const chosen = newborn(108, "varna");
  assert.equal(chosen.birthCity, "varna");
  assert.equal(chosen.history[0].city, "varna");
  assert.equal(decodeSave(encodeSave(chosen)).birthCity, "varna");
});

test("the calendar exposes both enrollment windows before taking the automatic placement", () => {
  for (const city of ["tryavna", "sofia", "varna", "plovdiv"]) {
    for (const [age, grade] of [[6, 1], [13, 8]]) {
      let before = toAge(newborn(108, city), age);
      for (let step = 0; step < 2 && before.lifeSystems.medicalIssue; step++) {
        before = doLifeActivity(before, healthCareActivities(before)[0].id);
      }
      const opened = advanceToNextEvent(before);
      assert.equal(opened.age, age + 1, city);
      assert.equal(opened.path.school.grade, grade, city);
      assert.equal(opened.path.school.enrolled, false, city);
      assert.ok(yearGuidance(opened).some(entry => entry.id === "school-enrollment"), city);
      assert.equal(advanceToNextEvent(opened), opened, city);
      assert.equal(playYear(opened).path.school.enrolled, true, city);
      assert.deepEqual(decodeSave(encodeSave(opened)), opened, city);
    }
  }
});

test("calling for support finds a living relative and preserves the interaction on replay", () => {
  const child = toAge(newborn(108, "burgas"), 7);
  const option = getLifeActivities(child).find(option => option.id === "hospital.family-support");
  assert.equal(option?.blocked, null);
  assert.match(option.description.bg, /\(баба\)/u);
  const called = doLifeActivity(child, "hospital.family-support");
  assert.match(called.history.at(-1).text.en, /\(grandmother\)/);
  assert.deepEqual(decodeSave(encodeSave(called)), called);
  const calledAgain = doLifeActivity(called, "hospital.family-support");
  assert.notEqual(calledAgain, called);
  assert.deepEqual(calledAgain.stats, called.stats);
  assert.deepEqual(calledAgain.lifeSystems.kinBonds, called.lifeSystems.kinBonds);
  assert.deepEqual(decodeSave(encodeSave(calledAgain)), calledAgain);

  const oldSave = JSON.parse(encodeSave(child));
  oldSave.commands.push({ age: child.age, kind: "action", id: "hospital.family-support" });
  const restored = decodeSave(JSON.stringify(oldSave));
  assert.match(restored.history.at(-1).text.en, /heard you out/);
  assert.doesNotMatch(restored.history.at(-1).text.en, /\(grandmother\)/);
  const continued = doLifeActivity(restored, "hospital.family-support");
  assert.equal(continued.commands.at(-1).care, 1);
  assert.deepEqual(continued.stats, restored.stats);
  assert.deepEqual(decodeSave(encodeSave(continued)), continued);

  const lateGrandmothers = Object.fromEntries(relativesOf(child).filter(relative => relative.role === "grandmother")
    .map(relative => [relative.id, { age: 71, cause: "heart" }]));
  assert.ok(Object.keys(lateGrandmothers).length);
  const withoutGrandma = { ...child, deceased: { ...child.deceased, ...lateGrandmothers } };
  const alternate = doLifeActivity(withoutGrandma, "hospital.family-support");
  assert.notEqual(alternate.history.at(-1).text.en, called.history.at(-1).text.en);
  assert.equal(getLifeActivities(withoutGrandma).some(option => option.id === "hospital.grandma"), false);
});

test("a guest choice is replayable and changes which later encounter can appear", () => {
  let guest;
  for (let seed = 0; seed < 100 && !guest; seed++) {
    for (let life = newborn(seed, "varna"); life.age < 22 && !life.finished; life = playYear(life)) {
      if (getCityOpportunity(life)?.entry.cityEvent?.id === "guest-berbatov") {
        guest = life;
        break;
      }
    }
  }
  assert.ok(guest);
  assert.equal(cityDecision(guest).context.en, "Fictional guest encounter");
  assert.equal(advanceToNextEvent(guest), guest);
  const [include, showcase] = getCityOpportunity(guest).options.map(choice => choice.option.id);
  const withSubstitutes = doAction(guest, include);
  const withShowcase = doAction(guest, showcase);
  assert.notDeepEqual(withSubstitutes.stats, withShowcase.stats);
  assert.deepEqual(decodeSave(encodeSave(withSubstitutes)), withSubstitutes);

  const after = toAge(withSubstitutes, guest.age + 4);
  assert.ok(after.history.some(entry => entry.cityEvent?.id === "guest-berbatov-return"));
  assert.ok(!toAge(withShowcase, guest.age + 4).history.some(entry => entry.cityEvent?.id === "guest-berbatov-return"));
});

test("one hundred separate guests have bilingual playable scenes and career gates remain relevant", () => {
  const introductions = guestEvents.filter(event => !event.after);
  assert.equal(introductions.length, 100);
  assert.equal(new Set(guestEvents.map(event => event.id)).size, guestEvents.length);
  assert.equal(new Set(introductions.map(event => event.title.en.split(" · ")[0])).size, 100);
  assert.equal(new Set(introductions.map(event => event.body.en)).size, 100);
  for (const event of introductions) {
    assert.ok(event.source?.startsWith("https://"), event.id);
    assert.equal(event.choices.length, 2, event.id);
    assert.notDeepEqual(event.choices[0].stats, event.choices[1].stats, event.id);
    for (const choice of event.choices) assert.ok(choice.label.bg && choice.label.en && choice.outcome.bg && choice.outcome.en, event.id);
    assert.equal(getCityEvent("vidin", event.id), event);
  }
  const role = getCityEvent("sofia", "guest-manchev");
  const life = toAge(newborn(108, "sofia"), 19);
  assert.equal(role.when(life), false);
  const employed = { ...life, path: { ...life.path, work: { ...life.path.work, job: { city: "sofia", job: "sofia-cafe" } } } };
  assert.equal(role.when(employed), true);
  assert.equal(role.choices[0].workSample, "cafe");
});

test("the spare key can produce a named branch while the original life keeps its choice and recap", () => {
  const before = toAge(newborn(108, "tryavna"), 19);
  const original = choose(before, "stay");
  assert.equal(original.choiceId, "stay");
  assert.ok(lifeRecap(original).moments.some(entry => entry.id === "stay"));
  assert.match(nextLifeAmbition(original).detail.en, /Rumi/);
  const session = { life: original, album: [] };
  const point = forkDecisionChoices(session).find(entry => entry.kind === "spare-key");
  assert.equal(point.age, 19);
  const branch = forkLifeAtCheckpoint(session, point.index);
  const alternate = choose(branch.life, "rumi");
  assert.equal(alternate.city, "sofia");
  assert.equal(branch.vip.parked[0].choiceId, "stay");
  assert.equal(branch.vip.parked[0].city, "tryavna");
});
