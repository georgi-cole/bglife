import assert from "node:assert/strict";
import test from "node:test";
import {
  advance,  decodeSave, doLifeActivity, encodeSave, getLifeActivities, newLife, playYear, startCareerLife,
} from "../src/engine.ts";
import { healthCareActivities } from "../src/lifeCare.ts";
import { healthCareStatus } from "../src/lifeHealth.ts";
import { calendarGuidance } from "../src/lifeGuidance.ts";

const start = seed => startCareerLife(newLife(seed, null, "sofia"));
const conditionOf = life => life.lifeSystems.healthCondition;

function doCare(life, id = healthCareActivities(life)[0].id) {
  const updated = doLifeActivity(life, id);
  assert.notEqual(updated, life, id);
  assert.deepEqual(decodeSave(encodeSave(updated)), updated);
  return updated;
}

function reachCase(seed, condition) {
  for (let life = start(seed); life.age < 90 && !life.finished;) {
    if (conditionOf(life)?.id === condition && conditionOf(life)?.care.stage === "symptoms") return life;
    for (let step = 0; step < 2 && life.lifeSystems.medicalIssue; step++) life = doLifeActivity(life, healthCareActivities(life)[0].id);
    const updated = playYear(life);
    assert.notEqual(updated, life);
    life = updated;
  }
  assert.fail("No " + condition + " case for seed " + seed);
}

test("an acute episode starts with symptoms, gets diagnosed and only then enters recovery", () => {
  const symptoms = reachCase(0, "infection");
  assert.equal(healthCareStatus(symptoms).title.en, "Fever and low energy");
  assert.ok(calendarGuidance(symptoms).some(entry => entry.id === "medical-care" && entry.destination === "hospital"));
  assert.equal(doLifeActivity(symptoms, "hospital.treatment"), symptoms);
  assert.equal(doLifeActivity(symptoms, "hospital.eyes"), symptoms);
  const assessed = doCare(symptoms, "hospital.clinic");
  assert.equal(assessed.stats.health, symptoms.stats.health);
  assert.equal(healthCareStatus(assessed).title.en, "Infection");
  assert.match(assessed.history.at(-1).text.en, /assessment identified Infection/);
  assert.equal(conditionOf(assessed).care.stage, "plan");
  assert.equal(conditionOf(assessed).since, conditionOf(symptoms).since);
  const care = doCare(assessed, "hospital.treatment");
  assert.equal(conditionOf(care).care.stage, "recovery");
  assert.equal(doLifeActivity(care, "hospital.treatment"), care);
  const recovered = playYear(care);
  assert.equal(conditionOf(recovered), null);
  assert.match(recovered.history.find(entry => entry.id === `health-${recovered.age}`).text.en, /records your recovery/);
  assert.ok(recovered.stats.health > playYear(symptoms).stats.health);
});

test("a delayed chronic case can become urgent and returns for follow-up after stabilization and care", () => {
  const symptoms = reachCase(2, "pressure");
  const assessed = doCare(symptoms, "hospital.cardiology");
  assert.equal(conditionOf(assessed).id, "pressure");
  assert.equal(conditionOf(assessed).care.stage, "plan");
  assert.equal(conditionOf(assessed).since, symptoms.age);
  assert.equal(doLifeActivity(assessed, "hospital.cardiology"), assessed);
  const emergency = playYear(playYear(symptoms));
  assert.equal(emergency.lifeSystems.medicalIssue, "urgent");
  assert.equal(conditionOf(emergency).since, symptoms.age);
  assert.equal(playYear(playYear(emergency)), emergency);
  assert.equal(advance(emergency), emergency);
  assert.equal(doLifeActivity(emergency, "hospital.clinic"), emergency);
  const inDebt = { ...emergency, cash: -1_000 };
  assert.equal(doLifeActivity(inDebt, "hospital.emergency").lifeSystems.medicalIssue, "routine");
  const stable = doCare(emergency, "hospital.emergency");
  assert.equal(stable.lifeSystems.medicalIssue, "routine");
  assert.equal(conditionOf(stable).id, "pressure");
  assert.equal(conditionOf(stable).care.stage, "plan");
  assert.equal(doLifeActivity(stable, "hospital.emergency"), stable);
  assert.equal(playYear(stable).age, stable.age + 1);
  const monitored = doCare(stable, "hospital.treatment");
  assert.equal(conditionOf(monitored).care.due, monitored.age + 3);
  assert.equal(monitored.lifeSystems.medicalIssue, null);
  const scheduled = calendarGuidance(monitored).find(entry => entry.id === "medical-review-scheduled-pressure");
  assert.match(scheduled.detail.en, new RegExp(`age ${monitored.age + 3}`));
  const review = playYear(playYear(playYear(monitored)));
  assert.equal(conditionOf(review).care.stage, "review");
  assert.equal(conditionOf(review).since, symptoms.age);
  assert.ok(calendarGuidance(review).some(entry => entry.id === "medical-care" && entry.destination === "hospital"));
  const renewed = doCare(review, "hospital.follow-up");
  assert.equal(healthCareStatus(renewed).attention, false);
  assert.equal(conditionOf(renewed).care.due, review.age + 3);
  const missed = playYear(review);
  assert.equal(conditionOf(missed).id, "pressure");
  assert.equal(conditionOf(missed).care.stage, "plan");
  assert.equal(healthCareActivities(missed)[0].id, "hospital.treatment");
});

test("stress and vision cases open the relevant specialists, and checkups never grant a free cure", () => {
  for (const [seed, name, specialist] of [[1, "stress", "hospital.therapy"], [6, "vision", "hospital.eyes"]]) {
    const symptoms = reachCase(seed, name);
    assert.equal(healthCareActivities(symptoms)[0].id, specialist);
    assert.equal(doLifeActivity(symptoms, "hospital.clinic"), symptoms);
    const treated = doCare(doCare(symptoms, specialist), "hospital.treatment");
    assert.equal(conditionOf(treated).id, name);
    assert.equal(doLifeActivity(treated, "hospital.clinic"), treated);
  }
  const well = start(108);
  const checkup = getLifeActivities(well).find(action => action.id === "hospital.clinic");
  assert.deepEqual(checkup.statDelta, {});
  assert.equal(conditionOf(doCare(well, "hospital.clinic")), undefined);
});

test("preventive appointments are open when well, and screening can start care for a new finding", () => {
  let well = start(0);
  while (well.age < 12) {
    const next = playYear(well);
    assert.notEqual(next, well);
    well = next;
  }
  assert.equal(well.lifeSystems.medicalIssue, null);
  for (const id of ["hospital.gp", "hospital.clinic", "hospital.vision-check", "hospital.dental", "hospital.psychology"]) {
    assert.equal(getLifeActivities(well).find(option => option.id === id)?.blocked, null, id);
  }
  assert.equal(doLifeActivity(well, "hospital.emergency"), well);

  const dental = doCare(well, "hospital.dental");
  const secondVisit = doCare(dental, "hospital.dental");
  assert.equal(secondVisit.cash, well.cash - 4_000);
  assert.deepEqual(secondVisit.stats, well.stats);
  assert.equal(secondVisit.lifeSystems.medicalIssue, null);

  const finding = doCare(secondVisit, "hospital.vision-check");
  assert.equal(conditionOf(finding).id, "vision");
  assert.equal(conditionOf(finding).care.stage, "plan");
  assert.equal(finding.history.at(-1).age, well.age);
  assert.equal(doLifeActivity(finding, "hospital.vision-check"), finding);
  const separateVisit = doCare(finding, "hospital.dental");
  assert.deepEqual(conditionOf(separateVisit), conditionOf(finding));
  const monitored = doCare(separateVisit, "hospital.treatment");
  assert.equal(conditionOf(monitored).care.stage, "managed");
  const checkup = doCare(monitored, "hospital.physical-check");
  assert.deepEqual(conditionOf(checkup), conditionOf(monitored));
});

test("another illness can open during monitoring without losing the prior condition’s follow-up", () => {
  let life = start(0);
  while (!life.finished && life.age < 67) {
    for (let step = 0; step < 2 && life.lifeSystems.medicalIssue; step++) life = doLifeActivity(life, healthCareActivities(life)[0].id);
    life = playYear(life);
  }
  assert.equal(conditionOf(life).id, "diabetes");
  const monitoring = life.lifeSystems.healthFollowUps[0];
  assert.equal(monitoring.id, "heart");
  assert.deepEqual(decodeSave(encodeSave(life)), life);
  const treated = doCare(doCare(life, "hospital.emergency"), "hospital.treatment");
  assert.equal(conditionOf(treated).care.stage, "managed");
  const review = playYear(playYear(treated));
  assert.equal(review.age, monitoring.care.due);
  assert.equal(conditionOf(review).id, "heart");
  assert.equal(conditionOf(review).care.stage, "review");
  assert.equal(review.lifeSystems.healthFollowUps[0].id, "diabetes");
  assert.equal(doCare(review, "hospital.follow-up").lifeSystems.healthFollowUps[0].id, "diabetes");
});

test("a recorded legacy hospital visit retains the old outcome, with new care available afterwards", () => {
  const save = JSON.parse(encodeSave(start(10)));
  save.commands = Array.from({ length: 42 }, (_, age) => ({ kind: "year", age }));
  const legacyCase = decodeSave(JSON.stringify(save));
  assert.equal(conditionOf(legacyCase).id, "pressure");
  assert.equal(conditionOf(legacyCase).care, undefined);
  const contemporary = doCare(legacyCase, "hospital.emergency");
  assert.equal(contemporary.commands.at(-1).care, 1);
  assert.equal(conditionOf(contemporary).care.stage, "plan");
  save.commands.push({ kind: "action", age: 42, id: "hospital.emergency" });
  const historical = decodeSave(JSON.stringify(save));
  assert.equal(historical.lifeSystems.medicalIssue, null);
  assert.equal(conditionOf(historical).managedUntil, 45);
  assert.equal(historical.commands.at(-1).care, undefined);
  assert.equal(conditionOf(playYear(historical)).care.stage, "managed");
});

test("saved birthdays that already skipped an emergency still replay", () => {
  const save = JSON.parse(encodeSave(start(10)));
  save.commands = Array.from({ length: 44 }, (_, age) => ({ kind: "year", age }));
  const life = decodeSave(JSON.stringify(save));
  assert.equal(life.age, 44);
  assert.equal(healthCareStatus(life).urgent, true);
  assert.equal(playYear(life), life);
  assert.equal(playYear(doCare(life, "hospital.emergency")).age, 45);
});
