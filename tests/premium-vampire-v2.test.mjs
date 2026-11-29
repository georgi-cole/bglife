import assert from "node:assert/strict";
import test from "node:test";
import {
  applyVampire, closeVampire, isAwakenedVampire, vampireAgenda, vampireAppearanceAge, vampireDeath,
  vampireImportantEvent, vampirePersonActions, vampirePublicity, vampireView,
} from "../src/premiumVampire.ts";
import { nightSupplyInterrupted } from "../src/premiumVampireLore.ts";

function live(seed = 110, age = 25, city = "sofia") {
  return { seed, age, city, birthCity: city, cash: 1_000_000, lifespanStart: true, finished: false,
    trust: { friend: 92, mentor: 80, niki: 72, rumi: 75 }, deceased: {},
    lifeSystems: { family: { partner: null, formerPartners: [], childProfiles: [] } } };
}

const take = (life, state, id) => applyVampire(life, state, "vampire." + id, undefined, 2);
const awake = life => take(life, undefined, "awaken.legacy").state;
const actions = (life, state) => vampireView(life, state).actions;

test("Night Inheritance remains mortal until an adult accepts it and the portrait age persists independently", () => {
  const life = live(110, 0);
  assert.equal(take(life, undefined, "awaken.legacy"), null);
  const origin = take(life, undefined, "origin.legacy").state;
  assert.equal(isAwakenedVampire(origin), false);
  assert.equal(vampireAppearanceAge({ ...life, age: 17 }, origin), 17);
  assert.equal(vampireDeath({ ...life, age: 300 }, origin), null);
  assert.equal(take({ ...life, age: 17 }, origin, "awaken.legacy"), null);
  const birthday = closeVampire({ ...life, age: 17 }, origin, false);
  assert.ok(birthday.events.some(event => vampireImportantEvent("premium-vampire-" + event.id)));
  const grown = { ...life, age: 18 };
  assert.equal(vampireAgenda(grown, birthday.state)[0].action, "vampire.awaken.legacy");
  const declined = take(grown, origin, "origin.decline").state;
  assert.equal(isAwakenedVampire(declined), false);
  assert.equal(vampireAgenda(grown, declined).length, 0);
  const accepted = take(grown, origin, "awaken.legacy").state;
  const older = closeVampire({ ...grown, age: 249 }, accepted, false).state;
  assert.equal(older.night.appearanceAge, 51);
  assert.equal(vampireAppearanceAge({ ...grown, age: 250 }, older), 51);
  assert.equal(applyVampire(life, undefined, "vampire.origin.legacy"), null);
});

test("ordinary deliveries can fail while stock, emergency trades and willing donors remain viable", () => {
  const age = Array.from({ length: 40 }, (_, index) => index + 19).find(age => nightSupplyInterrupted("sofia", age));
  const life = live(2, age);
  const state = { ...awake(life), reserve: 1, hunger: 59 };
  assert.match(actions(life, state).find(row => row.id === "vampire.buy").disabled.en, /interrupted/);
  assert.equal(take(life, state, "buy"), null);
  assert.equal(take(life, state, "trade").state.reserve, 2);
  assert.equal(closeVampire(life, state, false).state.hunger, 48);
  assert.ok(closeVampire({ ...life, age: age - 1 }, state, false).events.some(row => row.id === "vampire.shortage"));

  const results = new Set();
  for (let seed = 0; seed < 100; seed++) {
    const year = { ...life, seed };
    const asked = take(year, { ...state, exposure: 58 }, "donor.friend");
    if (asked.state.hunger < state.hunger) results.add("donated");
    else if (asked.state.exposure > 58) results.add("refused and told others");
    else results.add("refused privately");
    assert.equal(take(year, asked.state, "donor.friend"), null);
  }
  assert.equal(results.size, 3);
});

test("an unresolved trail leads from inquiry to surveillance to clash with a different response at each stage", () => {
  const life = live(4, 36);
  const start = { ...awake(life), exposure: 61, hunger: 77, reserve: 2 };
  let state = vampirePublicity(life, start);
  assert.equal(state.pursuit.stage, "inquiry");
  const query = vampireAgenda(life, state)[0];
  assert.equal(query.action, "vampire.hunter.inquiry");
  assert.ok(take(life, state, "hunter.inquiry").state.exposure < state.exposure);
  for (let index = 0; index < 4; index++) state = vampirePublicity(life, state);
  let later = closeVampire(life, state, false);
  assert.equal(later.state.pursuit.stage, "watch");
  assert.ok(later.events.some(row => row.id === "vampire.hunter.watch" && vampireImportantEvent(row.id)));
  assert.ok(take({ ...life, age: 37 }, later.state, "hunter.watch"));
  later = closeVampire({ ...life, age: 37 }, later.state, false);
  assert.equal(later.state.pursuit.stage, "clash");
  assert.equal(vampireAgenda({ ...life, age: 38 }, later.state)[0].priority, "immediate");
  assert.ok(take({ ...life, age: 38 }, later.state, "hunter.clash"));
  assert.equal(take({ ...life, age: 38 }, later.state, "hunter.hide").state.refuge, null);
  assert.equal(vampirePublicity(life, start).exposure, 68);
  assert.equal(vampirePublicity(life, start).night.witnesses, 1);
  const guarded = take(life, start, "public.prepare").state;
  assert.equal(vampirePublicity(life, guarded), guarded);
  assert.equal(vampirePublicity(life, { ...start, exposure: 30 }).exposure, 30);
});

test("ritual risk reacts to trust and hunger, rejects unavailable people, and resolves reproducibly", () => {
  const life = live();
  const state = awake(life);
  const invitation = take(life, state, "invite.friend");
  assert.ok(invitation.state.ritual);
  const strong = { ...invitation.state, hunger: 15, resolve: 75 };
  const weaker = { ...invitation.state, hunger: 60, resolve: 20, exposure: 56, refuge: null };
  const choice = state => actions(life, state).find(row => row.id === "vampire.ritual.perform").detail.en;
  assert.match(choice(strong), /Low risk.*protected refuge/);
  assert.match(choice(weaker), /risk.*no refuge here.*strong hunger.*visible trail/);
  assert.deepEqual(take(life, JSON.parse(JSON.stringify(strong)), "ritual.perform"), take(life, strong, "ritual.perform"));
  assert.equal(take({ ...life, city: "varna" }, strong, "ritual.perform"), null);
  assert.equal(take({ ...life, deceased: { friend: { age: 25, cause: "oldAge" } } }, strong, "ritual.perform"), null);
});

test("deferred oath retains its occurrence identity, waits until the due age, and revalidates the participant", () => {
  const life = live();
  const invitation = take(life, awake(life), "invite.friend").state;
  const original = vampireAgenda(life, invitation)[0];
  const deferred = take(life, invitation, "ritual.defer").state;
  const due = vampireAgenda(life, deferred)[0];
  assert.equal(due.id, original.id);
  assert.equal(due.dueAge, 26);
  assert.equal(take(life, deferred, "ritual.perform"), null);
  assert.equal(take(life, deferred, "ritual.defer"), null);
  const next = closeVampire(life, deferred, false);
  assert.ok(next.events.some(event => event.id === "vampire.oath-due" && vampireImportantEvent(event.id)));
  const birthday = { ...life, age: 26 };
  assert.ok(take(birthday, next.state, "ritual.perform"));
  assert.equal(take({ ...birthday, city: "varna" }, next.state, "ritual.perform"), null);
  assert.equal(take({ ...birthday, deceased: { friend: { age: 25, cause: "oldAge" } } }, next.state, "ritual.perform"), null);
});

test("old rules stay replayable and v2 state is written only when a new valid action takes place", () => {
  const life = live(7, 25);
  const legacy = applyVampire(life, undefined, "vampire.awaken.legacy").state;
  assert.equal(legacy.night, undefined);
  assert.equal(vampireView(life, legacy, 1).facts.length, 5);
  assert.ok(vampireView(life, legacy, 2).facts.some(line => line.en.includes("Appearance age")));
  assert.equal(take(life, legacy, "travel.sozopol"), null);
  assert.equal(legacy.night, undefined);
  assert.equal(closeVampire(life, legacy, false).state.night, undefined);
  const modernized = take(life, legacy, "lore").state;
  assert.equal(modernized.rules, 2);
  assert.equal(modernized.night.appearanceAge, 25);
});

test("independent and loyal kin make separate choices and stay reachable by letter after relocation", () => {
  const life = live(6, 27);
  const family = life.lifeSystems.family;
  const kin = { ...awake(life), turned: {
    friend: { turnedAt: 25, affinity: "independent", hunger: 35, resolve: 32 },
    niki: { turnedAt: 25, affinity: "loyal", hunger: 35, resolve: 32 },
  } };
  let journey;
  for (let seed = 0; seed < 100; seed++) {
    const current = { ...life, seed };
    const annual = closeVampire(current, kin, false);
    if (annual.events.some(row => row.id === "vampire.kin.journey.friend")) {
      journey = annual.state;
      assert.equal(journey.turned.niki.awayUntil, undefined);
      break;
    }
  }
  assert.ok(journey);
  assert.equal(vampirePersonActions({ ...life, age: 28 }, journey, "friend")[0].id, "vampire.letter.friend");
  const elsewhere = { ...life, city: "varna" };
  assert.equal(vampirePersonActions(elsewhere, kin, "friend")[0].id, "vampire.letter.friend");
  const reply = take(elsewhere, kin, "letter.friend").state;
  assert.equal(reply.turned.friend.lastLetter, 27);
  assert.equal(reply.turned.friend.affinity, "independent");
  assert.deepEqual(life.lifeSystems.family, family);
});

test("the three named hubs have different refuges and keepers, and all three divergent endings can be earned", () => {
  const life = live(22, 38, "vidin");
  const old = awake(life);
  const vidin = take(life, old, "keeper");
  assert.match(vidin.text.en, /Rada/);
  assert.ok(vampireView(life, vidin.state).facts.some(fact => fact.en.includes("River Watch")));
  const tryavna = { ...life, age: 39, city: "tryavna" };
  const mountain = take(tryavna, vidin.state, "keeper");
  assert.match(mountain.text.en, /Dimo/);
  assert.equal(take(tryavna, mountain.state, "refuge").cashDelta, -18_000);
  const burgas = { ...life, age: 40, city: "burgas" };
  const shore = take(burgas, mountain.state, "travel.sozopol").state;
  const sozopol = take(burgas, shore, "keeper");
  assert.match(sozopol.text.en, /Neda/);
  assert.ok(sozopol.state.reserve > shore.reserve);
  const refuge = take(burgas, sozopol.state, "refuge");
  assert.equal(refuge.cashDelta, -21_000);
  assert.equal(refuge.state.night.refugeSite, "sozopol");
  assert.equal(take(burgas, refuge.state, "travel.burgas").state.night.sojourn, undefined);
  for (const path of ["wanderer", "guardian", "council"]) {
    const chosen = take(burgas, { ...refuge.state, resolve: 85, turned: {
      friend: { turnedAt: 35, affinity: "loyal", hunger: 15, resolve: 70 },
      niki: { turnedAt: 35, affinity: "independent", hunger: 25, resolve: 40 },
    } }, "path." + path).state;
    const end = take(burgas, chosen, "legacy");
    assert.equal(end.state.night.endings[0], path);
    assert.equal(take(burgas, end.state, "legacy"), null);
  }
});

test("successive decades change their stakes and all six aging boundaries create distinct stopping events", () => {
  const base = live(6);
  const fresh = awake(base);
  const milestones = [131, 220, 249, 250, 251, 300];
  const readings = new Set();
  for (const age of milestones) {
    const { events, state } = closeVampire({ ...base, age: age - 1 }, fresh, false);
    const event = events.find(event => event.id === "vampire.milestone." + age);
    assert.ok(event && vampireImportantEvent("premium-vampire-" + event.id));
    readings.add(event.text.en);
    assert.equal(state.night.appearanceAge, fresh.awakenedAt + Math.floor((age - fresh.awakenedAt) / 7));
  }
  assert.equal(readings.size, 6);
  const topics = new Set();
  for (const age of [210, 220, 230, 240]) {
    const { state } = closeVampire({ ...base, age: age - 1 }, fresh, false);
    const life = { ...base, age };
    topics.add(state.night.decade.era);
    assert.ok(vampireAgenda(life, state).some(row => row.action === "vampire.decade.act"));
    assert.equal(take(life, state, "decade.act").state.night.decade, undefined);
  }
  assert.equal(topics.size, 4);
});

function simulate(city, risky, seedStart, count) {
  const life = live(0, 18, city);
  let state = awake(life);
  if (city === "burgas") {
    state = take(life, state, "travel.sozopol").state;
    state = take(life, state, "refuge").state;
  }
  const years = [];
  for (; life.age < 330; life.age++) {
    const missed = risky && life.age % 11 === 0;
    const caught = risky && life.age % 29 === 0;
    state = { ...state, exposure: caught ? 76 : 4, pursuit: caught ? { city, since: life.age, stage: "watch" } : null };
    if (missed) state = { ...state, reserve: 0, hunger: Math.max(51, state.hunger) };
    else if (state.reserve < 2) state = (take(life, state, "buy") ?? take(life, state, "trade"))?.state ?? state;
    years.push(state);
    state = closeVampire(life, state, false).state;
  }
  const ages = [];
  for (let seed = seedStart; seed < seedStart + count; seed++) {
    life.seed = seed;
    life.age = 18;
    for (const annual of years) {
      if (vampireDeath(life, annual)) break;
      life.age++;
    }
    ages.push(life.age);
  }
  return ages;
}

function summarize(ages) {
  const older = ages.filter(age => age >= 200).sort((a, b) => a - b);
  return { older: older.length, median: older[Math.floor(older.length / 2)], exactly220: older.filter(age => age === 220).length,
    tail: older.filter(age => age >= 251).length / older.length, oldest: Math.max(...older) };
}

test("QA-04 runs 10,000 paired lives across the three hubs and measures the survival tail", context => {
  const sites = [["vidin", 0, 3_334], ["tryavna", 3_334, 3_333], ["burgas", 6_667, 3_333]];
  const cautious = summarize(sites.flatMap(([city, start, count]) => simulate(city, false, start, count)));
  const risky = summarize(sites.flatMap(([city, start, count]) => simulate(city, true, start, count)));
  assert.ok(cautious.median >= 220 && cautious.median <= 235, JSON.stringify(cautious));
  assert.ok(cautious.tail >= .03 && cautious.tail <= .15, JSON.stringify(cautious));
  assert.ok(cautious.exactly220 > 0 && risky.exactly220 > 0);
  assert.ok(risky.older < cautious.older && risky.median < cautious.median && risky.tail < cautious.tail,
    JSON.stringify({ cautious, risky }));
  context.diagnostic(JSON.stringify({ cautious, risky }));
});
