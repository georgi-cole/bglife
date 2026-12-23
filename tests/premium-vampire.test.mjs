import assert from "node:assert/strict";
import test from "node:test";
import { advanceToNextEvent, decodeSave, doLifeActivity, doPremiumAction, encodeSave, newLife, playYear } from "../src/engine.ts";
import { healthCareActivities } from "../src/lifeCare.ts";
import {
  applyVampire, closeVampire, isTurned, turnedVampireDeath, vampireAgeRisk, vampireAppearanceAge, vampireDeath,
  vampirePersonActions, vampireRisk, vampireView,
} from "../src/premiumVampire.ts";

function adult(seed = 108, age = 25) {
  const original = newLife(seed, null, "sofia");
  return { ...original, age, cash: 800_000, trust: { ...original.trust, friend: 93 } };
}
function call(life, state, suffix) {
  const update = applyVampire(life, state, "vampire." + suffix);
  assert.ok(update, suffix + " should be available");
  return update;
}
function awakened(life, route = "legacy") {
  return call(life, undefined, "awaken." + route).state;
}

test("an adult can awaken by two routes, while minors and ended lives cannot", () => {
  const life = adult();
  assert.equal(vampireView(adult(108, 17)).actions.length, 0);
  assert.equal(applyVampire({ ...life, finished: true }, undefined, "vampire.awaken.legacy"), null);
  const legacy = awakened(life);
  const stranger = awakened(life, "stranger");
  assert.equal(legacy.refuge, life.city);
  assert.equal(stranger.refuge, null);
  assert.ok(stranger.resolve > legacy.resolve);
  assert.ok(stranger.exposure > legacy.exposure);
  assert.equal(vampireAppearanceAge({ ...life, age: 250 }, legacy), 57);
  assert.equal(applyVampire(life, legacy, "vampire.awaken.stranger"), null);
});

test("synthetic blood can be bought or earned and feeds once while a donor leaves a trail", () => {
  const life = adult();
  const initial = { ...awakened(life), hunger: 70, reserve: 0 };
  const buy = call(life, initial, "buy");
  assert.equal(buy.cashDelta, -8_000);
  assert.equal(initial.reserve, 0);
  assert.equal(buy.state.reserve, 1);
  assert.equal(applyVampire(life, buy.state, "vampire.buy"), null);
  assert.equal(applyVampire({ ...life, cash: 0 }, initial, "vampire.buy"), null);
  assert.equal(call({ ...life, cash: 0 }, initial, "trade").state.reserve, 1);
  const served = closeVampire(life, buy.state, false);
  assert.equal(served.state.hunger, 59);
  assert.equal(served.state.reserve, 0);
  assert.equal(served.events.filter(event => event.id === "vampire.reserve").length, 1);
  const donor = call(life, initial, "donor.friend").state;
  assert.ok(donor.hunger < served.state.hunger);
  assert.ok(donor.exposure > initial.exposure);
  assert.equal(applyVampire(life, donor, "vampire.donor.friend"), null);
});

test("rituals require acceptance and can turn the same contact, fail or be interrupted deterministically", () => {
  const outcomes = new Set();
  for (let seed = 0; seed < 80; seed++) {
    const life = adult(seed);
    const initial = awakened(life);
    const invite = call(life, initial, "invite.friend");
    assert.deepEqual(invite, call(life, initial, "invite.friend"));
    assert.equal(applyVampire(life, invite.state, "vampire.invite.friend"), null);
    if (!invite.state.ritual) {
      outcomes.add("refused");
      assert.equal(applyVampire(life, invite.state, "vampire.ritual.perform"), null);
      continue;
    }
    const resolve = call(life, invite.state, "ritual.perform");
    assert.deepEqual(resolve, call(life, invite.state, "ritual.perform"));
    assert.equal(applyVampire(life, resolve.state, "vampire.ritual.perform"), null);
    assert.equal(applyVampire({ ...life, city: "varna" }, invite.state, "vampire.ritual.perform"), null);
    if (isTurned(resolve.state, "friend")) {
      outcomes.add("turned");
      assert.deepEqual(Object.keys(resolve.state.turned), ["friend"]);
      assert.equal(turnedVampireDeath(life, resolve.state, "friend"), null);
      assert.equal(vampirePersonActions(life, resolve.state, "friend")[0].id, "vampire.counsel.friend");
      assert.deepEqual(life.deceased, {});
    } else outcomes.add(resolve.state.exposure > 12 ? "interrupted" : "failed");
    const expired = closeVampire(life, invite.state, false);
    assert.equal(expired.state.ritual, null);
    assert.equal(expired.events.some(event => event.id === "vampire.missed"), true);
  }
  assert.deepEqual([...outcomes].sort(), ["failed", "interrupted", "refused", "turned"]);
});

test("a night confrontation takes a second choice, may be fatal, and draws a different trail on escape", () => {
  const outcomes = new Set();
  for (let seed = 0; seed < 80; seed++) {
    const life = adult(seed);
    const initial = awakened(life);
    assert.equal(applyVampire(life, initial, "vampire.confront.commit"), null);
    const prepared = call(life, initial, "confront.friend").state;
    assert.equal(call(life, prepared, "confront.cancel").state.exposure, initial.exposure);
    assert.equal(applyVampire({ ...life, city: "varna" }, prepared, "vampire.confront.commit"), null);
    const attack = call(life, prepared, "confront.commit");
    assert.deepEqual(attack, call(life, prepared, "confront.commit"));
    assert.equal(applyVampire(life, attack.state, "vampire.confront.friend"), null);
    if (attack.deathOf) {
      assert.deepEqual(attack.deathOf, { id: "friend", cause: "external" });
      outcomes.add("fatal");
    } else outcomes.add(attack.state.exposure >= 38 ? "witness" : "escape");
  }
  assert.deepEqual([...outcomes].sort(), ["escape", "fatal", "witness"]);
});

test("hunters emerge from high exposure, with a shelter escape and loss of the refuge", () => {
  const life = adult();
  const original = { ...awakened(life), hunger: 79, exposure: 77, refuge: null };
  const pursued = closeVampire(life, original, false);
  assert.ok(pursued.state.pursuit);
  assert.ok(pursued.events.some(event => event.id === "vampire.hunters"));
  assert.equal(applyVampire(life, pursued.state, "vampire.hunter.hide"), null);
  const sheltered = call(life, pursued.state, "refuge").state;
  const escaped = call(life, sheltered, "hunter.hide").state;
  assert.equal(escaped.refuge, null);
  assert.equal(escaped.pursuit, null);
  assert.ok(escaped.exposure < pursued.state.exposure);
});

test("age risk is soft past 250 and reckless choices increase the annual risk", () => {
  const base = vampireAgeRisk(220);
  assert.ok(base > vampireAgeRisk(200) && base < vampireAgeRisk(250));
  assert.ok(vampireAgeRisk(251) > vampireAgeRisk(250) && vampireAgeRisk(251) < 1);
  assert.ok(vampireRisk(225, 89, 90, true, false) > vampireRisk(225, 20, 90, true, false));
  assert.ok(vampireRisk(225, 20, 90, true, false) > vampireRisk(225, 20, 90, true, true));
});

test("a night wanderer records local legends across real locations and can complete their own legacy", () => {
  const life = adult();
  const path = call(life, awakened(life), "path.wanderer").state;
  assert.equal(applyVampire(life, path, "vampire.legacy"), null);
  let state = { ...path, resolve: 45 };
  for (const [index, city] of ["vidin", "varna", "tryavna"].entries()) {
    state = call({ ...life, age: life.age + index, city }, state, "lore").state;
  }
  const journey = { ...life, age: life.age + 3, city: "tryavna" };
  const reached = call(journey, state, "legacy").state;
  assert.equal(reached.legacyWritten, true);
  assert.equal(applyVampire(journey, reached, "vampire.legacy"), null);
});

test("an authored story contact is protected until the shared storyline finishes", () => {
  const life = { ...adult(), storyRoute: true };
  const state = awakened(life);
  const confrontation = vampirePersonActions(life, state, "friend").find(action => action.id === "vampire.confront.friend");
  assert.ok(confrontation.disabled);
  assert.equal(applyVampire(life, state, confrontation.id), null);
  assert.ok(applyVampire({ ...life, age: 26 }, state, confrontation.id));
});

test("a protected vampire life survives past 250 and its entire command history replays", () => {
  let life = newLife(218, null, "sofia");
  const take = id => { life = doPremiumAction(life, "vampire", "vampire." + id, ["vampire"]); };
  while (!life.finished && life.age < 18) life = playYear(life);
  assert.equal(life.age, 18);
  const before = life;
  assert.equal(doPremiumAction(life, "vampire", "vampire.awaken.legacy", []), before);
  take("awaken.legacy");
  assert.equal(life.premium?.vampire?.awakenedAt, 18);
  while (!life.finished && life.age <= 250) {
    take("lore");
    if (life.premium.vampire.reserve < 2) take("trade");
    if (life.age === 249) {
      for (let step = 0; step < 2 && life.lifeSystems.medicalIssue; step++) {
        assert.strictEqual(advanceToNextEvent(life), life);
        life = doLifeActivity(life, healthCareActivities(life)[0].id);
      }
      const accelerated = advanceToNextEvent(life, 10);
      assert.equal(accelerated.age, 250);
      assert.ok(accelerated.history.some(row => row.id === "premium-vampire-vampire.milestone.250"));
    }
    life = playYear(life);
  }
  assert.equal(life.age, 251);
  assert.equal(life.finished, false);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test("a fatal encounter enters the standard people ledger once and survives reload", () => {
  let life = newLife(100, null, "sofia");
  while (!life.finished && life.age < 18) life = playYear(life);
  assert.equal(life.age, 18);
  const take = suffix => { life = doPremiumAction(life, "vampire", "vampire." + suffix, ["vampire"]); };
  take("awaken.legacy");
  take("confront.friend");
  assert.equal(life.deceased.friend, undefined);
  take("confront.commit");
  assert.deepEqual(life.deceased.friend, { age: 18, cause: "external" });
  assert.equal(life.history.filter(entry => entry.id === "loss-friend").length, 1);
  const after = life;
  take("confront.commit");
  assert.equal(life, after);
  assert.deepEqual(vampirePersonActions(life, life.premium.vampire, "friend"), []);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test("an actual Night Inheritance save stops the accelerated clock on awakening day", () => {
  let life = newLife(218, null, "sofia");
  life = doPremiumAction(life, "vampire", "vampire.origin.legacy", ["vampire"]);
  assert.equal(life.premium?.vampire?.night?.dormant, true);
  while (!life.finished && life.age < 17) life = playYear(life);
  assert.equal(life.age, 17);
  const milestone = advanceToNextEvent(life, 10);
  assert.equal(milestone.age, 18);
  assert.ok(milestone.history.some(row => row.id === "premium-vampire-vampire.inheritance"));
  assert.equal(milestone.premium.vampire.night.dormant, true);
  life = doPremiumAction(milestone, "vampire", "vampire.awaken.legacy", ["vampire"]);
  assert.equal(life.premium.vampire.night.dormant, undefined);
  assert.equal(life.premium.vampire.awakenedAt, 18);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test("blood hunger reaches the ordinary health and joy stats without changing earlier journals", () => {
  let life = newLife(218, null, "sofia");
  while (life.age < 18 && !life.finished) life = playYear(life);
  life = doPremiumAction(life, "vampire", "vampire.awaken.stranger", ["vampire"]);
  assert.equal(life.premium.vampire.awakenedAt, 18);
  life = playYear(playYear(life));
  assert.equal(life.age, 20);
  assert.equal(life.premium.vampire.reserve, 0);

  const hungry = playYear(life);
  assert.equal(hungry.age, 21);
  const transcript = JSON.parse(encodeSave(hungry));
  assert.equal(transcript.commands.at(-1).nightLife, 1);
  assert.deepEqual(decodeSave(encodeSave(hungry)), hungry);
  delete transcript.commands.at(-1).nightLife;
  const old = decodeSave(JSON.stringify(transcript));
  assert.ok(old);
  assert.equal(hungry.stats.health, Math.max(0, old.stats.health - 4));
  assert.equal(hungry.stats.joy, Math.max(0, old.stats.joy - 2));
  assert.match(hungry.history.find(entry => entry.id === "year-20").text.bg, /Кръвният глад ми отне сили/u);
  assert.doesNotMatch(old.history.find(entry => entry.id === "year-20").text.bg, /Кръвният глад ми отне сили/u);

  const resupplied = doPremiumAction(life, "vampire", "vampire.trade", ["vampire"]);
  assert.equal(resupplied.cash, life.cash);
  const rested = playYear(resupplied);
  assert.equal(rested.stats.health, old.stats.health);
  assert.equal(rested.stats.joy, old.stats.joy);
});

test("a v1 vampire playtest replays unchanged before its first valid v2 action", () => {
  let life = newLife(218, null, "sofia");
  while (!life.finished && life.age < 18) life = playYear(life);
  life = doPremiumAction(life, "vampire", "vampire.awaken.legacy", ["vampire"]);
  life = doPremiumAction(life, "vampire", "vampire.lore", ["vampire"]);
  const fixture = JSON.parse(encodeSave(life));
  for (const command of fixture.commands) if (command.kind === "premium") command.rules = 1;
  const old = decodeSave(JSON.stringify(fixture));
  assert.ok(old && old.premium.vampire);
  assert.equal(old.premium.vampire.night, undefined);
  assert.deepEqual(decodeSave(encodeSave(old)), old);
  assert.equal(doPremiumAction(old, "vampire", "vampire.travel.sozopol", ["vampire"]), old);
  const modern = doPremiumAction(old, "vampire", "vampire.trade", ["vampire"]);
  assert.equal(modern.premium.vampire.rules, 2);
  assert.deepEqual(decodeSave(encodeSave(modern)), modern);
});


function simulateVampireLifetimes(strategy) {
  const life = adult(0, 18);
  // Use the actual annual update under fixed supply and pursuit schedules.
  const years = [];
  let state = awakened(life);
  for (let age = 18; age < 330; age++) {
    const pursuit = strategy === "exposed" && age % 29 === 0;
    const missedSupply = strategy === "exposed" && age % 11 === 0;
    const year = {
      ...state,
      reserve: missedSupply ? 0 : 1,
      hunger: missedSupply ? Math.max(state.hunger, 51) : state.hunger,
      exposure: pursuit ? 76 : 4,
      refuge: pursuit ? null : life.city,
      pursuit: pursuit ? { since: age, city: life.city } : null,
    };
    years.push(year);
    state = closeVampire({ ...life, age }, year, false).state;
  }
  const outcomeAges = [];
  for (let seed = 0; seed < 10_000; seed++) {
    life.seed = seed;
    let age = 18;
    for (const year of years) {
      life.age = age;
      if (vampireDeath(life, year)) break;
      age++;
    }
    outcomeAges.push(age);
  }
  const older = outcomeAges.filter(age => age >= 200).sort((a, b) => a - b);
  return {
    reached200: older.length,
    median: older[Math.floor(older.length / 2)],
    ended220: older.filter(age => age === 220).length,
    tail251: older.filter(age => age >= 251).length / older.length,
  };
}

test("10,000 paired lifetimes preserve the post-250 tail and the cost of repeated exposure", () => {
  const cautious = simulateVampireLifetimes("cautious");
  const exposed = simulateVampireLifetimes("exposed");
  assert.ok(cautious.median >= 220 && cautious.median <= 235);
  assert.ok(cautious.tail251 >= .03 && cautious.tail251 <= .15);
  assert.ok(cautious.ended220 > 0 && exposed.ended220 > 0);
  assert.ok(exposed.reached200 < cautious.reached200);
  assert.ok(exposed.median < cautious.median);
  assert.ok(exposed.tail251 < cautious.tail251);
});

