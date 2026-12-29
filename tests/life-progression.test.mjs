import assert from "node:assert/strict";
import { test } from "node:test";
import {
  annualBudget, decodeSave, doAction, doLifeActivity, doPathAction, doPremiumAction, encodeSave, getLifeActivities, getPersonActivities,
  newLife, newProfileLife, playYear, skipDecision, startCareerLife,
} from "../src/engine.ts";
import { automaticAppearance } from "../src/lifeProfile.ts";
import { ANNUAL_PET_CARE, activeCompanionCount, advanceCompanions, companionState, companionsAtHome, parseHomeCompanions } from "../src/companions.ts";
import { activitySubdirectories, optionsForActivityDirectory } from "../src/activityNavigation.ts";
import { activeLodging } from "../src/householdBudget.ts";
import { farewellOptions, recentBereavements, recentContactLosses, recordContactDeath } from "../src/lifeLoss.ts";
import { activityMoment } from "../src/activityMoments.ts";
import { contactDetails } from "../src/contactLives.ts";
import { filterDatingOptions } from "../src/matchmaking.ts";
import { getPeople } from "../src/peopleDirectory.ts";
import { journalPrompt } from "../src/journalDecisions.ts";
import { personCity, personName } from "../src/peopleIdentity.ts";
import { pathBudget, pathOccupation } from "../src/lifePath.ts";
import { markAnniversaries } from "../src/relationships.ts";
import { cityEventMemory, parseCityEvent } from "../src/cityLife.ts";
import { getWorkDecision, workplaceView } from "../src/workplace.ts";

function born(seed, city = "sofia", wealthy = false) {
  return startCareerLife(newProfileLife({ seed, city, presentation: "female", avatar: automaticAppearance("female", seed),
    profile: { name: "Яна Петрова", talent: "none", vip: wealthy, wealthy, disposition: null } }));
}

function toAge(life, age, prepare = state => state) {
  while (life.age < age && !life.finished) {
    const next = playYear(prepare(life));
    assert.equal(next.age, life.age + 1);
    life = next;
  }
  assert.equal(life.age, age);
  return life;
}

function act(life, id, action = doLifeActivity) {
  const next = action(life, id);
  assert.notEqual(next, life, id);
  return next;
}

const replay = life => assert.deepEqual(decodeSave(encodeSave(life)), life);

test("legacy pet owners keep their journal and acquire a roster on the next birthday", () => {
  const legacy = JSON.parse(encodeSave(toAge(newLife(218, null, "sofia"), 18)));
  delete legacy.progressionFrom;
  legacy.commands.push({ age: 18, kind: "action", id: "pets.adopt" });
  const restored = decodeSave(JSON.stringify(legacy));
  assert.ok(restored?.lifeSystems.pets.adopted);
  assert.equal(restored.lifeSystems.pets.companions, undefined);
  const next = playYear(restored);
  assert.deepEqual(next.history.slice(0, restored.history.length), restored.history);
  assert.equal(next.lifeSystems.pets.companions[0].age, 2);
  replay(next);
});

test("a household can acquire ten active pets in one year and manage each pet separately", () => {
  let life = toAge(born(108, "sofia", true), 18);
  const obligations = annualBudget(life).obligations;
  for (let count = 0; count < 8; count++) life = act(life, "pets.adopt");
  for (let count = 0; count < 2; count++) life = act(life, "pets.rescue");
  const pets = companionsAtHome(life.lifeSystems.pets);
  assert.equal(activeCompanionCount(life.lifeSystems.pets), 10);
  assert.equal(new Set(pets.map(pet => pet.name.bg)).size, 10);
  assert.deepEqual(parseHomeCompanions(pets), pets);
  assert.equal(annualBudget(life).obligations - obligations, 10 * ANNUAL_PET_CARE);
  for (const id of ["pets.adopt", "pets.rescue"]) {
    assert.equal(getLifeActivities(life).find(option => option.id === id).blocked.en, "Your home already has 10 pets.");
    assert.equal(doLifeActivity(life, id), life);
  }
  const options = getLifeActivities(life);
  assert.deepEqual(optionsForActivityDirectory("pets", options).map(option => option.id), ["pets.adopt", "pets.rescue"]);
  assert.deepEqual(optionsForActivityDirectory("pets", options, { kind: "pet", id: 2 }).map(option => option.id),
    ["pets.play.2", "pets.vet.2"]);
  replay(life);

  life = act(life, "pets.play.2");
  const firstBond = life.lifeSystems.pets.companions[1].bond;
  life = act(life, "pets.play.2");
  assert.equal(life.lifeSystems.pets.companions[1].bond, firstBond);
  assert.equal(life.lifeSystems.pets.companions[0].bond, pets[0].bond);
  replay(life);

  const journey = [{ ...pets[0], age: 99, program: "extended", journeyYears: 0 }, ...pets.slice(1)];
  life = { ...life, lifeSystems: { ...life.lifeSystems, pets: companionState(journey) } };
  assert.equal(activeCompanionCount(life.lifeSystems.pets), 9);
  assert.equal(annualBudget(life).obligations - obligations, 9 * ANNUAL_PET_CARE);
  const travelling = activitySubdirectories(life, "pets", getLifeActivities(life)).at(-1);
  assert.deepEqual(travelling.target, { kind: "pet", id: 1 });
  assert.match(travelling.subtitle.en, /rescue mission/);
  assert.deepEqual(optionsForActivityDirectory("pets", getLifeActivities(life), travelling.target), []);
  life = act(life, "pets.rescue");
  assert.equal(life.lifeSystems.pets.companions.at(-1).id, 11);
  assert.equal(activeCompanionCount(life.lifeSystems.pets), 10);
});

test("senior companions can enrol later, leave alive at 99, and send their own postcards every five years", () => {
  const pack = ["vampire"];
  let life = toAge(newLife(218, null, "sofia"), 18);
  life = doPremiumAction(life, "vampire", "vampire.awaken.legacy", pack);
  life = act(act(life, "pets.adopt"), "pets.rescue");
  const keepAlive = state => {
    let updated = doPremiumAction(state, "vampire", "vampire.lore", pack);
    if (updated.premium.vampire.reserve < 2) updated = doPremiumAction(updated, "vampire", "vampire.trade", pack);
    return updated;
  };
  life = toAge(life, 27, keepAlive);
  assert.equal(life.lifeSystems.pets.companions[0].age, 10);
  assert.equal(journalPrompt(life).decision?.id, "pets-offer-1");
  life = act(life, "pets.wait.1");
  assert.equal(journalPrompt(life).decision, null);
  life = toAge(life, 28, keepAlive);
  life = act(life, "pets.enrol.1");
  assert.equal(life.lifeSystems.pets.companions[0].program, "enrolled");
  assert.equal(life.history.some(row => row.id === "pets-extended-1"), false);
  life = toAge(life, 29, keepAlive);
  assert.equal(life.history.filter(row => row.id === "pets-extended-1").length, 1);
  assert.equal(life.lifeSystems.pets.companions[0].program, "extended");
  assert.equal(life.lifeSystems.pets.companions[1].program, "offered");
  life = act(life, "pets-offer-2", skipDecision);
  life = toAge(life, 31, keepAlive);
  assert.equal(life.lifeSystems.pets.companions[1].program, "offered");
  life = toAge(life, 32, keepAlive);
  assert.equal(life.lifeSystems.pets.companions[1].program, "enrolled");
  assert.equal(life.history.filter(row => row.id === "pets-community-enrolment-2").length, 1);
  assert.equal(life.history.some(row => row.id === "pets-community-enrolment-1"), false);
  assert.equal(life.history.some(row => row.id === "pets-extended-2"), false);
  assert.ok(!getLifeActivities(life).some(row => row.id === "pets.enrol.2"));
  replay(life);

  life = toAge(life, 33, keepAlive);
  assert.equal(life.lifeSystems.pets.companions[1].program, "extended");
  assert.equal(life.history.find(row => row.id === "pets-extended-2").age, 33);
  replay(life);

  life = toAge(life, 116, keepAlive);
  assert.equal(companionsAtHome(life.lifeSystems.pets).length, 0);
  assert.ok(life.lifeSystems.pets.companions.every(pet => pet.age === 99 && pet.journeyYears === 0 && pet.program === "extended"));
  assert.equal(life.history.filter(row => row.id.startsWith("pets-departure-")).length, 2);
  assert.equal(doLifeActivity(life, "pets.play.1"), life);
  assert.equal(getLifeActivities(life).some(row => row.id === "pets.vet.2"), false);
  assert.equal(life.lifeSystems.pets.adopted, false);
  life = toAge(life, 126, keepAlive);
  for (const id of [1, 2]) {
    const cards = life.history.filter(row => row.id === "pets-postcard-" + id);
    assert.deepEqual(cards.map(row => row.age), [121, 126]);
    assert.notEqual(cards[0].text.en, cards[1].text.en);
  }
  replay(life);
});

test("the pet programme chooses a living adult relative, then a friend, then a neighbour", () => {
  const life = toAge(act(toAge(born(108), 18), "pets.adopt"), 29);
  const relatives = life.birthFamily.relatives;
  const relative = relatives.find(person => life.age + person.ageAtBirth >= 18 && !life.deceased[person.id]);
  assert.ok(relative);
  function enrolledBy(previous) {
    const next = advanceCompanions({ ...previous, age: previous.age + 1 }, previous, true);
    assert.equal(next.lifeSystems.pets.companions[0].program, "enrolled");
    return next.history.at(-1).text.bg;
  }
  const withRelative = { ...life, birthFamily: { ...life.birthFamily, relatives: [relative] } };
  assert.ok(enrolledBy(withRelative).startsWith(relative.name.bg));

  const deceased = { ...life.deceased, ...Object.fromEntries(relatives.map(person => [person.id, { age: 70, cause: "natural" }])) };
  const withoutRelatives = { ...life, deceased };
  assert.ok(enrolledBy(withoutRelatives).startsWith(personName(life, "friend").bg));
  const alone = { ...withoutRelatives, deceased: { ...deceased, friend: { age: 29, cause: "natural" } } };
  assert.match(enrolledBy(alone), /^Съсед от квартала/);
});

test("old pet journals can replay voluntary enrolment more than three years after the offer", () => {
  const life = toAge(act(toAge(born(108), 18), "pets.adopt"), 31);
  assert.equal(life.lifeSystems.pets.companions[0].program, "extended");
  const oldSave = JSON.parse(encodeSave(life));
  for (const command of oldSave.commands) delete command.companionCare;
  oldSave.commands.push({ age: 31, kind: "action", id: "pets.enrol.1" });
  const restored = decodeSave(JSON.stringify(oldSave));
  assert.equal(restored?.lifeSystems.pets.companions[0].program, "enrolled");
  assert.equal(restored.history.some(row => row.id === "pets-community-enrolment-1"), false);
  const next = playYear(restored);
  assert.equal(next.lifeSystems.pets.companions[0].program, "extended");
  replay(next);
});

test("a legacy pet that first receives the offer at 99 stays for the result", () => {
  let life = act(toAge(born(108), 18), "pets.adopt");
  const pets = life.lifeSystems.pets;
  life = { ...life, lifeSystems: { ...life.lifeSystems,
    pets: { ...pets, companions: [{ ...pets.companions[0], age: 98 }] },
  } };
  for (let year = 1; year <= 5; year++) {
    life = advanceCompanions({ ...life, age: life.age + 1 }, life, true);
    const pet = life.lifeSystems.pets.companions[0];
    if (year < 5) assert.deepEqual(parseHomeCompanions([pet]), [pet]);
    if (year === 4) assert.equal(pet.program, "enrolled");
    if (year === 5) {
      assert.equal(pet.program, "extended");
      assert.equal(pet.journeyYears, 0);
      assert.deepEqual(life.history.slice(-2).map(row => row.id), ["pets-extended-1", "pets-departure-1"]);
    }
  }
});

test("players with sustained shortfalls can earn money or accept lodging, and inaction changes where they stay", () => {
  const broke = toAge(born(108, "plovdiv"), 21);
  assert.equal(broke.cash, 0);
  assert.ok(broke.history.some(row => /Uncovered basic expenses/.test(row.text.en)));
  assert.ok(getLifeActivities(broke).some(row => row.id === "budget.shifts" && !row.blocked));
  const working = act(broke, "budget.shifts");
  assert.ok(annualBudget(working).pay > annualBudget(broke).pay);
  const volunteerLodging = act(broke, "budget.community");
  assert.equal(activeLodging(volunteerLodging).until, 23);
  assert.equal(pathBudget(volunteerLodging, volunteerLodging.path).housingDue, 0);
  assert.ok(pathBudget(volunteerLodging, volunteerLodging.path).essentialsDue < pathBudget(broke, broke.path).essentialsDue);
  const neglected = toAge(broke, 25);
  assert.ok(neglected.history.some(row => row.id === "budget-emergency-lodging"));
  for (const life of [playYear(working), playYear(volunteerLodging), neglected]) replay(life);
});

test("dating profiles vary by city, commitment follows closeness, and partners decide whether to move", () => {
  const single = toAge(born(108, "plovdiv", true), 18);
  const varna = toAge(born(108, "varna"), 18);
  const matches = life => getLifeActivities(life).filter(row => row.branch?.id === "dating-app");
  assert.equal(matches(single).length, 12);
  assert.ok(filterDatingOptions(matches(single), { gender: "female", local: "true" }).length >= 2);
  assert.ok(filterDatingOptions(matches(single), { gender: "female", local: "true" })
    .every(row => row.datingProfile.gender === "female" && row.datingProfile.local));
  assert.notDeepEqual(matches(single).map(row => row.label), matches(varna).map(row => row.label));
  let life = act(single, matches(single)[0].id);
  const partner = life.lifeSystems.family.partner;
  const identity = personName(life, partner);
  assert.ok(contactDetails(life, partner).biography.length >= 4);
  assert.deepEqual(contactDetails(life, partner).children.length, life.lifeSystems.family.individuals[partner].background.childAges.length);
  assert.equal(doLifeActivity(life, "family.commit"), life);
  for (let meeting = 0; meeting < 3; meeting++) {
    if (!getLifeActivities(life).find(row => row.id === "family.commit").blocked) break;
    life = act(life, "family.time-together");
  }
  life = act(life, "family.commit");
  assert.equal(life.age, single.age);
  assert.equal(life.lifeSystems.family.stage, "committed");
  life = act(life, "move.sofia", doAction);
  assert.equal(personCity(life, partner), "plovdiv");
  assert.equal(journalPrompt(life).decision?.id, "family-relocation");
  const remote = act(life, "family.long-distance");
  assert.equal(personCity(remote, partner), "plovdiv");
  const together = act(remote, "family.move-together");
  assert.equal(personCity(together, partner), "sofia");
  assert.deepEqual(personName(together, partner), identity);
  const fifth = markAnniversaries({ ...together, age: 23 }).history.at(-1);
  const tenth = markAnniversaries({ ...together, age: 28 }).history.at(-1);
  assert.equal(fifth.id, "relationship-anniversary");
  assert.equal(tenth.id, fifth.id);
  assert.notEqual(tenth.text.en.split(". ").slice(1).join(". "), fifth.text.en.split(". ").slice(1).join(". "));
  replay(remote);
  replay(together);

  const old = JSON.parse(encodeSave(single));
  old.commands.push({ age: single.age, kind: "action", id: "family.meet.match-1" });
  assert.equal(decodeSave(JSON.stringify(old)).lifeSystems.family.partner, "match-1");
});

test("a night out produces a durable contact and different results for consecutive visits", () => {
  const adult = toAge(born(108, "varna", true), 18);
  const first = act(adult, "night-out.dinner.visit");
  const second = act(first, "night-out.dinner.visit");
  assert.notDeepEqual(first.history.at(-1).text, second.history.at(-1).text);
  const met = act(second, "night-out.bar.meet");
  const people = getPeople(met, "en").find(group => group.title === "New contacts").people;
  const [person] = people;
  assert.ok(person);
  assert.ok(contactDetails(met, person.id).biography.length > 0);
  assert.ok(getPersonActivities(met, person.id).some(option => option.id.endsWith(".catch-up")));
  const friends = act(act(met, "people." + person.id + ".meet-again"), "people." + person.id + ".catch-up");
  const date = act(friends, "people." + person.id + ".ask-out");
  assert.equal(date.lifeSystems.family.partner, person.id);
  for (const life of [second, met, date]) replay(life);
});

test("playing with a child opens separate stories and games with rotating same-year results", () => {
  const adult = toAge(born(108, "gabrovo", true), 23);
  const family = { ...adult.lifeSystems.family, children: 1,
    childProfiles: [{ joinedAt: 17, ageAtJoin: 0, bond: 45, gender: "female" }] };
  const parent = { ...adult, lifeSystems: { ...adult.lifeSystems, family } };
  const options = getPersonActivities(parent, "child-0");
  assert.ok(options.filter(row => row.branch?.id === "bedtime").length >= 4);
  assert.ok(options.filter(row => row.branch?.id === "board-game").length >= 2);
  const first = act(parent, "people.child-0.bedtime.local");
  const second = act(first, "people.child-0.bedtime.local");
  assert.notDeepEqual(first.history.at(-1).text, second.history.at(-1).text);
  const walk = act(parent, "gym.walk");
  const again = act(walk, "gym.walk");
  assert.notDeepEqual(activityMoment(walk.history.at(-1), parent.seed), activityMoment(again.history.at(-1), parent.seed));
});

test("close losses are visible and their exact impact survives a saved life", () => {
  let life = born(108, "tryavna", true);
  while (life.age < 66 && !life.finished && !recentBereavements(life).some(row =>
    row.bereavement.relationship.en === "Mother" || row.bereavement.relationship.en === "Father")) {
    life = playYear(["gym.walk", "fun.drawing", "fun.practice-music"].reduce(
      (state, id) => doLifeActivity(state, id), life));
  }
  const loss = recentBereavements(life).find(row => /^(Mother|Father)$/.test(row.bereavement.relationship.en));
  assert.ok(loss, "A parent should die during this fixture");
  assert.ok(loss.statsDelta.joy < 0);
  assert.ok(loss.statsDelta.health < 0);
  assert.ok(life.deceased[loss.bereavement.person]);
  assert.equal(life.commands.at(-1).grief, 1);
  replay(life);
  const pending = recentContactLosses(life).find(row => row.id === loss.id);
  const person = pending.deathNotice.person;
  const planned = act(life, `farewell.${person}.cremation`);
  assert.equal(doLifeActivity(planned, `farewell.${person}.burial`), planned);
  const attended = act(planned, `farewell.${person}.attend`);
  assert.equal(doLifeActivity(attended, `farewell.${person}.skip`), attended);
  replay(attended);

  const withFriendLoss = recordContactDeath(toAge(born(108, "sofia", true), 20), "friend", "accident");
  const [news] = recentContactLosses(withFriendLoss);
  assert.equal(news.deathNotice.relationship.en, "Friend");
  assert.equal(news.deathNotice.memorial, false);
  assert.deepEqual(farewellOptions(withFriendLoss, news).plans, []);
  assert.equal(farewellOptions(withFriendLoss, news).attendance.length, 2);

  const old = JSON.parse(encodeSave(life));
  delete old.commands.at(-1).grief;
  const legacy = decodeSave(JSON.stringify(old));
  assert.ok(legacy);
  assert.equal(recentBereavements(legacy).find(row => row.id === loss.id).statsDelta.health, undefined);
});

test("city outings draw age-appropriate stories once per town and keep the chosen variant in a save", () => {
  let life = born(87, "tryavna");
  const outings = [];
  while (life.age < 85 && !life.finished) {
    const next = playYear(life);
    assert.notEqual(next, life);
    const roll = next.commands.at(-1).cityEvent;
    if (roll?.outing !== undefined) {
      outings.push({ age: next.age, roll });
      assert.deepEqual(parseCityEvent(roll, next.city), roll);
      assert.ok(next.history.some(row => row.age === next.age && row.text.bg === cityEventMemory(next, roll).text.bg));
    }
    life = next;
  }
  assert.ok(outings.length > 2);
  assert.equal(new Set(outings.map(row => row.roll.outing)).size, outings.length);
  assert.ok(outings.some(row => row.age > 60));
  assert.equal(parseCityEvent({ ...outings[0].roll, outing: 999 }, "tryavna"), null);
  replay(life);
});

test("promoted roles appear in the yearly journal, routine entries stop, and experienced staff get a new role", () => {
  let life = toAge(born(1), 19);
  const path = (state, id) => act(state, id, doPathAction);
  life = path(path(path(path(life, "work.prepare"), "work.apply.sofia-shop"), "work.interview.sofia-shop.learn"), "work.accept.sofia-shop");
  const take = (state, suffix, options) => path(state, options.find(row => row.id.endsWith(suffix)).id);
  for (const task of workplaceView(life).tasks) life = path(life, task.id);
  life = take(life, ".feedback", workplaceView(life).team[0].actions);
  life = take(life, ".sample", workplaceView(life).growth.actions);
  life = playYear(life);
  life = take(life, ".growth.specialist.1", workplaceView(life).growth.actions);
  const promotedTitle = pathOccupation(life);
  life = playYear(life);
  assert.deepEqual(life.history.find(row => row.id === "work-year-20").title, promotedTitle);
  while (life.age < 36 && !life.history.some(row => row.id.includes(".event.long-service-direction.first"))) {
    const decision = getWorkDecision(life);
    if (decision?.key.includes("long-service-direction")) life = path(life, decision.actions[0].id);
    else life = path(life, "work.practice");
    life = playYear(life);
  }
  assert.match(pathOccupation(life).en, /Team coordination/);
  assert.ok(life.history.filter(row => row.id.startsWith("work-year-")).length < 6);
  replay(life);
});
