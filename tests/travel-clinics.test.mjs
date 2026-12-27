import test from "node:test";
import assert from "node:assert/strict";
import { defaultAvatar } from "../src/avatar.ts";
import { showActivityInDirectory } from "../src/activityNavigation.ts";
import { decodeSave, doLifeActivity, encodeSave, getLifeActivities, newProfileLife, startCareerLife } from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import { availableTrips, travelActionId, travelCompanions } from "../src/travelPlanning.ts";
import { travelStepView } from "../src/travelPlannerFlow.ts";

function adult(seed, city = "gabrovo") {
  let life = startCareerLife(newProfileLife({
    seed, city, avatar: defaultAvatar, presentation: "female",
    profile: { name: "Лора Найденова", talent: "none", wealthy: true, vip: true, disposition: null },
  }));
  while (life.age < 22) {
    const next = playYear(life);
    assert.ok(next.age > life.age, "Fixture must reach adulthood");
    life = next;
  }
  return life;
}

function apply(life, action) {
  const next = doLifeActivity(life, action);
  assert.notEqual(next, life, action);
  return next;
}

function option(life, id) {
  const result = getLifeActivities(life).find(row => row.id === id);
  assert.ok(result, id);
  return result;
}

test("a trip supports destination, known companion and payment choices without charging a rejected invitation", () => {
  let scenario;
  for (let seed = 0; seed < 100; seed++) {
    const life = adult(seed);
    const tokyo = availableTrips(life).find(trip => trip.id === "tokyo");
    const split = doLifeActivity(life, travelActionId(tokyo, "friend", "split"));
    const covered = doLifeActivity(life, travelActionId(tokyo, "friend", "cover"));
    if (split !== life && split.cash === life.cash && covered.cash === life.cash - tokyo.price * 2) {
      scenario = { life, tokyo, split, covered };
      break;
    }
  }
  assert.ok(scenario, "Split invitation declined and covered invitation accepted");
  const { life, tokyo, split, covered } = scenario;
  assert.ok(travelCompanions(life).includes("friend"));
  assert.equal(availableTrips(life).some(trip => trip.id === life.city), false);
  assert.match(split.history.at(-1).text.en, /declined/);
  assert.equal(split.history.at(-1).cashDelta, 0);
  assert.strictEqual(doLifeActivity(split, travelActionId(tokyo, "friend", "split")), split);
  assert.match(covered.history.at(-1).text.en, /paid for both/);
  assert.ok(covered.trust.friend >= life.trust.friend);
  assert.equal(doLifeActivity(life, "holidays.plan.tokyo.kin-stranger.cover"), life);
  assert.deepEqual(decodeSave(encodeSave(split)), split);
  assert.deepEqual(decodeSave(encodeSave(covered)), covered);

  const payment = travelStepView(life, { kind: "payment", trip: tokyo, guest: "friend" });
  assert.deepEqual(payment.rows.map(choice => choice.price), [tokyo.price, tokyo.price * 2]);
  const solo = apply(life, travelActionId(tokyo, null));
  assert.equal(solo.cash, life.cash - tokyo.price);
  assert.equal(solo.city, life.city);
  assert.deepEqual(decodeSave(encodeSave(solo)), solo);
  const oldSolo = apply(life, "holidays.abroad.tokyo");
  assert.deepEqual(decodeSave(encodeSave(oldSolo)), oldSolo);
});

test("players can get a clinic consultation locally or compare centres in other cities", () => {
  const life = adult(8);
  const local = option(life, "fertility.clinic.stone.checkup");
  const abroad = option(life, "fertility.clinic.yasna.checkup");
  assert.equal(local.cashDelta, -6800);
  assert.equal(abroad.cashDelta, -19500);
  assert.match(abroad.description.en, /travel/);
  assert.equal(showActivityInDirectory(life, option(life, "fertility.checkup")), false);
  assert.equal(showActivityInDirectory(life, local), true);
  assert.equal(getLifeActivities(life).some(row => row.id === "fertility.clinic.stone.donor-ivf"), false);
  assert.match(option(life, "fertility.clinic.yasna.donor-ivf").blocked.en, /consultation/);
  const reviewed = apply(life, local.id);
  assert.equal(reviewed.lifeSystems.reproduction.evaluationAt, life.age);
  assert.equal(reviewed.cash, life.cash + local.cashDelta);
  assert.equal(reviewed.city, life.city);
  assert.strictEqual(doLifeActivity(reviewed, local.id), reviewed);
  const secondOpinion = apply(reviewed, abroad.id);
  assert.deepEqual(decodeSave(encodeSave(secondOpinion)), secondOpinion);
  const clinicCycle = apply(reviewed, "fertility.clinic.yasna.donor-ivf");
  assert.equal(clinicCycle.city, life.city);
  assert.deepEqual(decodeSave(encodeSave(clinicCycle)), clinicCycle);
});

test("clinics explain distinct age and health thresholds without opening extra conception attempts", () => {
  const adultLife = apply(adult(8), "fertility.clinic.stone.checkup");
  const later = { ...adultLife, age: 51, usedActions: [], stats: { ...adultLife.stats, health: 60 } };
  assert.match(option(later, "fertility.clinic.garden.donor-ivf").blocked.en, /age 50/);
  assert.match(option(later, "fertility.clinic.yasna.donor-ivf").blocked.en, /65% Health/);
  assert.equal(option(later, "fertility.clinic.hills.donor-ivf").blocked, null);
  const used = { ...later, usedActions: ["fertility.clinic.hills.donor-ivf"], stats: { ...later.stats, health: 85 } };
  assert.match(option(used, "fertility.clinic.yasna.donor-ivf").blocked.en, /Already done/);
});
