
import test from "node:test";
import assert from "node:assert/strict";
import { decodeSave, doPathAction, encodeSave, newLife, startCareerLife } from "../src/engine.ts";
import { doLifeActivity, getPersonActivities } from "../src/engine.ts";
import { contactDetails } from "../src/contactLives.ts";
import { getPeople } from "../src/peopleDirectory.ts";
import { personRelationship } from "../src/peopleIdentity.ts";
import { playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import { cityIds } from "../src/cities.ts";
import { findJob, jobMatch, workView } from "../src/employment.ts";
import { emptyJustice } from "../src/justiceState.ts";
import { resolvePathAction } from "../src/lifePath.ts";
import { pathAmount, pathRoll } from "../src/pathActions.ts";
import { yearGuidance } from "../src/lifeGuidance.ts";
import { pathCities } from "../src/pathCatalog.ts";
import { pathReview } from "../src/pathReview.ts";
import { drawWorkEvent, getWorkDecision, workplaceView } from "../src/workplace.ts";
import { workTrack, workTrackIds } from "../src/workplaceContent.ts";
import { additionalWorkScenarios } from "../src/workplaceSituations.ts";
import { positionScenarios } from "../src/workplace/positionScenarios.ts";

function act(life, id) {
  const next = doPathAction(life, id);
  assert.notEqual(next, life, id);
  return next;
}

function employed(job, city = "sofia") {
  for (let seed = 1; seed <= 80; seed++) {
    let life = startCareerLife(newLife(seed, null, city));
    while (life.age < 19 && !life.finished) life = playYear(life);
    if (life.finished) continue;
    life = act(life, "work.prepare");
    life = act(life, "work.apply." + job);
    if (life.path.work.applications[job] !== "interview") continue;
    life = act(life, "work.interview." + job + ".learn");
    if (life.path.work.applications[job] === "offer") return act(life, "work.accept." + job);
  }
  assert.fail("No contract in the fixture range for " + job);
}

function nextDecision(life) {
  const until = life.age + 8;
  while (!life.finished && life.age < until) {
    const current = getWorkDecision(life);
    if (current) return { life, decision: current };
    life = playYear(life);
  }
  assert.fail("No workplace decision reached");
}

test("a workplace keeps its boss, colleagues and earned relationships with the current contract", () => {
  const life = employed("sofia-shop");
  const place = workplaceView(life);
  const [boss, teammate, other] = place.team;
  assert.equal(boss.id, "boss");
  assert.equal(new Set(place.team.map(person => person.name.bg)).size, 3);
  assert.match(place.tasks[0].label.en, /inventory/);
  assert.doesNotMatch(place.growth.detail.bg + place.growth.detail.en, /\[object Object\]/);
  const help = teammate.actions.find(action => action.id.endsWith(".help"));
  const feedback = boss.actions.find(action => action.id.endsWith(".feedback"));
  let next = act(act(life, help.id), feedback.id);
  assert.notEqual(doPathAction(next, help.id), next);
  next = act(next, help.id);
  let team = workplaceView(next).team;
  assert.equal(team[0].bond, boss.bond + 6);
  assert.equal(team[1].bond, teammate.bond + 8);
  assert.equal(team[2].bond, other.bond);
  assert.equal(next.path.work.job.performance, life.path.work.job.performance + 9);
  next = playYear(next);
  team = workplaceView(next).team;
  assert.deepEqual(team.map(person => person.name), place.team.map(person => person.name));
  assert.equal(team[1].bond, teammate.bond + 8);
  assert.deepEqual(decodeSave(encodeSave(next)), next);
  const left = act(next, "work.leave");
  assert.equal(workplaceView(left), null);
  assert.equal(getWorkDecision(left), null);
  assert.equal(doPathAction(left, help.id), left);
});

test("a coworker becomes a persistent friend with the normal social menu", () => {
  let life = employed("sofia-shop");
  const colleague = () => workplaceView(life).team[1];
  const action = (suffix) => colleague().actions.find(option => option.id.endsWith("." + suffix));
  const socialize = action("socialize").id;
  const befriend = action("befriend").id;
  assert.equal(doPathAction(life, befriend), life);
  life = act(life, socialize);
  assert.equal(doPathAction(life, socialize), life);
  assert.equal(doPathAction(life, befriend), life);
  life = act(life, action("coffee").id);
  life = act(life, befriend);
  const friend = colleague().friendId;
  assert.ok(friend);
  assert.equal(doPathAction(life, befriend), life);
  const friends = getPeople(life, "en").find(group => group.title === "Friends").people;
  assert.equal(friends.find(person => person.id === friend)?.name, colleague().name.en);
  assert.deepEqual(contactDetails(life, friend).work, colleague().role);

  const localActivities = getPersonActivities(life, friend);
  const ids = new Set(localActivities.map(option => option.id.slice(("people." + friend + ".").length)));
  for (const id of ["meme", "cinema", "conversation.week"]) assert.ok(ids.has(id), id);
  const meme = localActivities.find(option => option.id.endsWith(".meme"));
  const before = personRelationship(life, friend);
  life = doLifeActivity(life, meme.id);
  assert.equal(personRelationship(life, friend), before + 4);

  life = act(life, "work.leave");
  assert.equal(workplaceView(life), null);
  const restored = decodeSave(encodeSave(life));
  assert.deepEqual(restored, life);
  assert.ok(getPeople(restored, "en").find(group => group.title === "Friends").people.some(person => person.id === friend));
  const awayActivities = getPersonActivities({ ...restored, city: "plovdiv" }, friend);
  assert.ok(awayActivities.some(option => option.id.endsWith(".remote-message")));
  assert.ok(!awayActivities.some(option => option.id.endsWith(".cinema")));
});

test("workplace tasks and prompts follow the type of job, including shift-based roles", () => {
  const shop = workTrack(findJob("sofia", "sofia-shop"));
  const café = workTrack(findJob("sofia", "sofia-cafe"));
  const qa = workTrack(findJob("sofia", "sofia-qa"));
  const nursing = workTrack(findJob("sofia", "sofia-nurse"));
  assert.equal(new Set([shop, café, qa, nursing].map(track => track.tasks[0].label.bg)).size, 4);
  assert.equal(new Set([shop, café, qa, nursing].map(track => track.scenario.id)).size, 4);
  let warehouse = employed("sofia-warehouse");
  assert.match(workplaceView(warehouse).tasks[0].label.en, /shipments/);
  warehouse = playYear(warehouse);
  assert.equal(workplaceView(warehouse), null);
  assert.equal(getWorkDecision(warehouse), null);
});

test("each profession has distinct workplace situations with valid saved IDs", () => {
  const ids = new Set();
  for (const track of workTrackIds) {
    assert.ok(additionalWorkScenarios[track].length >= 2, track);
    for (const situation of additionalWorkScenarios[track]) {
      assert.match(situation.id, /^[a-z-]{3,40}$/);
      assert.ok(!ids.has(situation.id), situation.id);
      ids.add(situation.id);
    }
  }
  const resolved = new Set();
  for (const city of cityIds) for (const vacancy of pathCities[city].jobs) {
    const position = positionScenarios(vacancy.id);
    if (vacancy.id === "sofia-support") continue;
    assert.ok(position.length >= 2, vacancy.id);
    for (const situation of position) resolved.add(situation);
  }
  assert.ok(resolved.size >= 100);
  for (const situation of resolved) {
    assert.match(situation.id, /^[a-z-]{3,40}$/);
    assert.ok(!ids.has(situation.id), situation.id);
    ids.add(situation.id);
  }
});

test("customer support uses new cases before repeats and retains old generic decisions on replay", () => {
  let life = newLife(4, null, "sofia");
  while (life.age < 19) {
    const next = playYear(life);
    assert.equal(next.age, life.age + 1);
    life = next;
  }
  life = startCareerLife(life);
  for (const id of ["work.prepare", "work.apply.sofia-support", "work.interview.sofia-support.learn", "work.accept.sofia-support"]) {
    life = act(life, id);
  }
  const expected = new Set(["service-callback", ...additionalWorkScenarios.service.map(item => item.id)]);
  const seen = new Map();
  let latest = 0;
  let repeated = false;
  for (let year = 0; year < 65 && !life.finished && !repeated; year++) {
    const decision = getWorkDecision(life);
    if (decision) {
      const { id } = life.path.work.job.workplace.event;
      assert.ok(life.age - latest >= 2);
      latest = life.age;
      if (id === "long-service-direction" || id === "long-service-legacy") {
        life = act(life, decision.dismiss);
        life = playYear(life);
        continue;
      }
      assert.ok(expected.has(id), id);
      if (!seen.size) {
        const save = JSON.parse(encodeSave(life));
        save.commands.at(-1).workEvent = "cover-shift";
        const old = decodeSave(JSON.stringify(save));
        assert.match(getWorkDecision(old).key, /\.cover-shift$/);
        const paid = act(old, getWorkDecision(old).choices[0].id);
        assert.equal(paid.cash - old.cash, 6000);
        assert.deepEqual(decodeSave(encodeSave(paid)), paid);
      }
      if (seen.has(id)) {
        assert.equal(seen.size, expected.size);
        assert.ok(life.age - seen.get(id) >= 12);
        repeated = true;
      }
      seen.set(id, life.age);
      const needsTenure = additionalWorkScenarios.service.find(item => item.id === id)?.minTenure ?? 0;
      assert.ok(life.path.work.job.tenure >= needsTenure, id);
      life = act(life, decision.choices[0].id);
    }
    life = playYear(act(life, workplaceView(life).tasks[0].id));
  }
  assert.deepEqual(new Set(seen.keys()), expected);
  assert.ok(repeated, JSON.stringify({ age: life.age, death: life.death, pending: life.sceneId, care: life.lifeSystems.medicalIssue, seen: [...seen] }));
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test("switching jobs does not reset the gap between workplace decisions", () => {
  const { life } = nextDecision(employed("sofia-shop"));
  const { path } = life;
  const changed = { ...life, age: life.age + 1, path: { ...path, work: { ...path.work,
    job: { ...path.work.job, job: "sofia-cafe", tenure: 48, workplace: undefined },
  } } };
  assert.equal(drawWorkEvent(changed), undefined);
  const eligible = drawWorkEvent({ ...changed, commands: changed.commands.slice(0, -1) });
  assert.ok(positionScenarios("sofia-cafe").some(situation => situation.id === eligible));
});

test("a short contract opens a position-specific case and older hires replay without one", () => {
  const life = employed("sofia-warehouse");
  const decision = getWorkDecision(life);
  const record = life.commands.at(-1);
  assert.equal(record.kind, "path");
  assert.ok(positionScenarios("sofia-warehouse").some(item => item.id === record.workEvent));
  assert.ok(decision.key.endsWith(record.workEvent));
  assert.deepEqual(decodeSave(encodeSave(life)), life);
  assert.deepEqual(decodeSave(encodeSave(act(life, decision.choices[0].id))), act(life, decision.choices[0].id));
  const old = JSON.parse(encodeSave(life));
  delete old.commands.at(-1).workEvent;
  assert.equal(getWorkDecision(decodeSave(JSON.stringify(old))), null);
});

test("coworker actions respond to familiarity and coffee can repeat without stacking the first bonus", () => {
  let life = employed("sofia-shop");
  const member = () => workplaceView(life).team[1];
  assert.ok(member().actions.some(action => action.id.endsWith(".get-acquainted")));
  const coffee = member().actions.find(action => action.id.endsWith(".coffee")).id;
  life = act(life, coffee);
  const first = member().bond;
  life = act(life, coffee);
  assert.equal(member().bond, first + 2);
  life = act(life, coffee);
  assert.equal(member().bond, first + 2);
  life = act(life, member().actions.find(action => action.id.endsWith(".help")).id);
  const handover = member().actions.find(action => action.id.endsWith(".handover"));
  assert.match(handover.label.bg, /наличностите/);
  life = act(life, handover.id);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test("an agreed raise records the actual increase and new monthly pay in the outcome", () => {
  let life = employed("sofia-shop");
  for (const action of workplaceView(life).tasks.slice(0, 2)) life = act(life, action.id);
  life = playYear(life);
  for (const action of workplaceView(life).tasks.slice(0, 2)) life = act(life, action.id);
  const old = life.path.work.job.gross;
  const raised = act(life, "work.raise");
  const gross = raised.path.work.job.gross;
  const result = raised.history.at(-1).text.bg;
  assert.ok(gross > old);
  assert.ok(result.includes(pathAmount(gross - old, "bg")));
  assert.ok(result.includes(pathAmount(gross, "bg")));
  assert.deepEqual(decodeSave(encodeSave(raised)), raised);
});

test("job recommendations use sector experience and relevant degrees", () => {
  const life = playYear(employed("sofia-warehouse"));
  const work = life.path.work;
  const warehouse = findJob("sofia", "sofia-warehouse");
  const qa = findJob("sofia", "sofia-qa");
  assert.equal(work.job, null);
  assert.match(jobMatch(life, work, warehouse)[0].bg, /12 месеца/);
  assert.equal(jobMatch(life, work, qa).length, 0);
  const qualified = { ...life, path: { ...life.path, university: { ...life.path.university,
    degrees: [{ program: "su-computing", city: "sofia", field: "tech", mark: 5.3, age: life.age }],
  } } };
  assert.match(jobMatch(qualified, work, qa)[0].bg, /Диплома/);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test("a trusted local contact can turn a no-callback into an interview without guaranteeing a contract", () => {
  const fixture = playYear(employed("sofia-warehouse"));
  const seed = Array.from({ length: 60 }, (_, i) => i).find(value => {
    const roll = pathRoll({ age: fixture.age, seed: value }, "callback.sofia-shop");
    return roll > .71 && roll < .94;
  });
  assert.notEqual(seed, undefined);
  const path = { ...fixture.path, work: { ...fixture.path.work, insuredMonths: 0, prepared: false, samples: {} } };
  const life = { ...fixture, seed, path, stats: { ...fixture.stats, influence: 28 }, trust: { ...fixture.trust, friend: 80 },
    lifeSystems: { ...fixture.lifeSystems, contacts: { relatives: [], lives: { friend: { city: "sofia", work: { job: "trade", since: 18 } } } } } };
  const applied = act(life, "work.apply.sofia-shop");
  assert.equal(applied.path.work.applications["sofia-shop"], "no-callback");
  const referred = act(applied, "work.refer.sofia-shop");
  const memory = referred.history.at(-1);
  assert.match(memory.text.bg, /Елица.*предаде CV-то ти/);
  assert.equal(referred.path.work.applications["sofia-shop"], "interview");
  assert.equal(referred.path.work.job, null);
});

test("a recent criminal record blocks selected contracts without invalidating old game commands", () => {
  const fixture = playYear(employed("sofia-warehouse"));
  const work = { ...fixture.path.work, applications: { "sofia-law": "offer", "sofia-shop": "offer" } };
  const conviction = { id: 1, offence: "fraud", at: fixture.age - 1, youth: false, ruling: { kind: "fine", fine: 10000 } };
  const life = { ...fixture, path: { ...fixture.path, work }, justice: { ...emptyJustice, convictions: [conviction] } };
  assert.match(workView(life, work).actions.find(action => action.id === "work.accept.sofia-law").blocked.bg, /съдимостта/);
  assert.equal(doPathAction(life, "work.accept.sofia-law"), life);
  assert.ok(resolvePathAction(life, "work.accept.sofia-law", true));
  assert.equal(act(life, "work.accept.sofia-shop").path.work.job.job, "sofia-shop");
});

test("a work decision writes one replayable outcome with context, choice and effects", () => {
  const { life, decision } = nextDecision(employed("sofia-shop"));
  assert.ok(positionScenarios("sofia-shop").some(item => item.title.bg === decision.title.bg));
  assert.deepEqual(decodeSave(encodeSave(life)), life);
  const chosen = decision.choices[1];
  const oldPerformance = life.path.work.job.performance;
  const next = act(life, chosen.id);
  assert.equal(next.history.length, life.history.length + 1);
  const record = next.history.at(-1);
  assert.equal(record.age, life.age);
  assert.deepEqual(record.decision, { choice: chosen.label, situation: decision.situation });
  assert.equal(record.workImpact.performance, next.path.work.job.performance - oldPerformance);
  assert.ok(record.workImpact.relationship.delta > 0);
  assert.equal(getWorkDecision(next), null);
  assert.equal(doPathAction(next, chosen.id), next);
  assert.equal(doPathAction(next, decision.choices[0].id), next);
  assert.deepEqual(decodeSave(encodeSave(next)), next);
});

test("taking on extra assignments records how performance actually changed", () => {
  const life = employed("sofia-shop");
  const next = act(life, "work.practice");
  const difference = next.path.work.job.performance - life.path.work.job.performance;
  assert.ok(difference > 0);
  assert.equal(next.history.at(-1).workImpact.performance, difference);
  assert.deepEqual(decodeSave(encodeSave(next)), next);
});

test("dismissal or ageing out consumes an opportunity without a diary entry, and old years do not schedule work prompts", () => {
  const { life, decision } = nextDecision(employed("sofia-shop"));
  const skipped = act(life, decision.dismiss);
  assert.deepEqual(skipped.history, life.history);
  assert.equal(skipped.cash, life.cash);
  assert.equal(skipped.path.work.job.performance, life.path.work.job.performance);
  assert.equal(getWorkDecision(skipped), null);
  assert.deepEqual(decodeSave(encodeSave(skipped)), skipped);
  const followingYear = playYear(skipped);
  assert.equal(getWorkDecision(followingYear), null);
  assert.equal(doPathAction(followingYear, decision.choices[0].id), followingYear);
  assert.equal(getWorkDecision(playYear(life)), null);
  const save = JSON.parse(encodeSave(life));
  delete save.commands.at(-1).workEvent;
  const old = decodeSave(JSON.stringify(save));
  assert.ok(old);
  assert.deepEqual(old.history, life.history);
  assert.equal(getWorkDecision(old), null);
});

test("a paid scenario credits the wallet and diary once, independently of annual salary", () => {
  let life = employed("sofia-shop");
  let decision;
  for (let i = 0; i < 45 && !life.finished; i++) {
    const current = getWorkDecision(life);
    if (current?.key.endsWith(".cover-shift")) {
      decision = current;
      break;
    }
    if (current) life = act(life, current.dismiss);
    life = playYear(act(life, workplaceView(life).tasks[0].id));
  }
  assert.ok(decision, "Missing paid shift");
  const result = act(life, decision.choices[0].id);
  assert.equal(result.cash - life.cash, 6000);
  assert.equal(result.history.at(-1).cashDelta, 6000);
  assert.equal(result.path.work.job.gross, life.path.work.job.gross);
  assert.equal(doPathAction(result, decision.choices[0].id), result);
  assert.deepEqual(decodeSave(encodeSave(result)), result);
});

test("permanent jobs in all 29 cities support two distinct promotion routes through year three", () => {
  const tracks = new Set();
  for (const city of cityIds) {
    const job = pathCities[city].jobs.find(item => item.requirement === "none" && !item.termMonths && item.hours === 8);
    let life = employed(job.id, city);
    const initial = workplaceView(life);
    tracks.add(initial.track.id);
    assert.ok(initial.growth.actions.find(action => action.id.endsWith(".growth.mentor.1")).blocked, city);
    for (const task of initial.tasks) life = act(life, task.id);
    life = act(life, workplaceView(life).team[0].actions.find(action => action.id.endsWith(".feedback")).id);
    life = act(life, workplaceView(life).growth.actions.find(action => action.id.endsWith(".sample")).id);
    life = playYear(life);
    const place = workplaceView(life);
    const specialist = place.growth.actions.find(action => action.id.endsWith(".growth.specialist.1"));
    const mentor = place.growth.actions.find(action => action.id.endsWith(".growth.mentor.1"));
    const promoted = act(life, specialist.id);
    let teacher = act(life, mentor.id);
    assert.ok(promoted.path.work.job.gross > teacher.path.work.job.gross, city);
    assert.ok(workplaceView(teacher).team[1].bond > workplaceView(promoted).team[1].bond, city);
    assert.equal(doPathAction(promoted, mentor.id), promoted, city);
    assert.deepEqual(decodeSave(encodeSave(promoted)), promoted, city);
    for (let year = 0; year < 2; year++) {
      teacher = playYear(act(teacher, workplaceView(teacher).tasks[0].id));
    }
    teacher = act(teacher, workplaceView(teacher).growth.actions.find(action => action.id.endsWith(".growth.mentor.2")).id);
    assert.match(workplaceView(teacher).title.en, /Training lead/, city);
    assert.equal(teacher.path.work.samples[place.track.id], true, city);
    assert.deepEqual(decodeSave(encodeSave(teacher)), teacher, city);
  }
  assert.ok(tracks.size >= 4);
});

test("a fixed-term job lets you bank a sample before expiry and keeps it during the next job search", () => {
  let life = employed("sofia-warehouse");
  assert.ok(yearGuidance(life).some(entry => entry.id === "contract-deadline"));
  const place = workplaceView(life);
  const sample = place.growth.actions.find(action => action.id.endsWith(".sample"));
  assert.ok(sample.blocked);
  life = act(act(life, place.tasks[0].id), sample.id);
  life = playYear(life);
  assert.equal(life.path.work.job, null);
  assert.equal(life.path.work.samples.logistics, true);
  assert.ok(yearGuidance(life).some(entry => entry.id === "contract-ended"));
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test("a new offer can switch jobs in one action while keeping prior service and the CV", () => {
  let life = employed("sofia-shop");
  const initial = workplaceView(life);
  life = act(act(life, initial.tasks[0].id), initial.growth.actions.find(action => action.id.endsWith(".sample")).id);
  for (let attempt = 0; attempt < 8; attempt++) {
    life = playYear(act(life, workplaceView(life).tasks[1].id));
    life = act(act(life, "work.prepare"), "work.apply.sofia-bookshop");
    if (life.path.work.applications["sofia-bookshop"] === "interview") life = act(life, "work.interview.sofia-bookshop.example");
    if (life.path.work.applications["sofia-bookshop"] === "offer") break;
  }
  const id = "work.switch.sofia-bookshop";
  assert.match(pathReview(life, id).detail.en, /Shop assistant.*Bookshop assistant/);
  const service = life.path.work.serviceCredits;
  const next = act(life, id);
  assert.equal(next.path.work.job.job, "sofia-bookshop");
  assert.equal(next.path.work.job.tenure, 0);
  assert.equal(next.path.work.serviceCredits, service);
  assert.equal(next.path.work.samples.retail, true);
  assert.equal(doPathAction(next, id), next);
  assert.deepEqual(decodeSave(encodeSave(next)), next);
});
