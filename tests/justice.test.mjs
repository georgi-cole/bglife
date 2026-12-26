import test from "node:test";
import assert from "node:assert/strict";
import {
  annualBudget, decodeSave, doAction, doJusticeAction, doLifeActivity, doPathAction,
  encodeSave, newLife, startCareerLife,
} from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import { justiceView } from "../src/justice.ts";
import { inCustody, recentConviction } from "../src/justiceState.ts";
import { healthCareActivities } from "../src/lifeCare.ts";

function atAge(seed, age) {
  let life = startCareerLife(newLife(seed, null, "sofia"));
  while (life.age < age && !life.finished) {
    const next = playYear(life);
    assert.notEqual(next, life);
    life = next;
  }
  assert.equal(life.age, age);
  assert.equal(life.finished, false);
  return life;
}

function apply(life, ...ids) {
  for (const id of ids) {
    const next = doJusticeAction(life, id);
    assert.notEqual(next, life, id);
    life = next;
  }
  return life;
}

function roundTrip(life) {
  const restored = decodeSave(encodeSave(life));
  assert.ok(restored);
  assert.deepEqual(restored.justice, life.justice);
  assert.deepEqual(restored.history, life.history);
  assert.equal(restored.cash, life.cash);
  return restored;
}

function prisonLife(seed = 5) {
  return apply(atAge(seed, 19), "offence.murder:friend", "defense", "counsel.appointed", "trial", "accept");
}

test("a lie changes the chosen relationship while crime and contact selections obey age and eligibility", () => {
  const life = atAge(1, 12);
  assert.equal(doJusticeAction(life, "offence.shoplift"), life);
  assert.equal(doJusticeAction(life, "offence.murder:friend"), life);
  assert.equal(doJusticeAction(life, "lie:child-42"), life);
  const lied = apply(life, "lie:friend");
  assert.equal(lied.trust.friend, life.trust.friend - 16);
  assert.equal(lied.justice, undefined);
  assert.equal(doJusticeAction(lied, "lie:friend"), lied);
  roundTrip(lied);
});

test("an investigation can reopen two years later and keeps the victim and case on reload", () => {
  let offence = apply(atAge(46, 19), "offence.murder:friend");
  assert.equal(offence.deceased.friend.cause, "homicide");
  assert.equal(offence.justice.case.stage, "investigation");
  for (let step = 0; step < 2 && offence.lifeSystems.medicalIssue; step++) offence = doLifeActivity(offence, healthCareActivities(offence)[0].id);
  const pending = playYear(roundTrip(offence));
  assert.equal(pending.age, 20);
  assert.equal(pending.justice.case.stage, "investigation");
  const arrest = playYear(pending);
  assert.equal(arrest.age, 21);
  assert.equal(arrest.justice.case.stage, "arrest");
  assert.equal(playYear(arrest), arrest);
  assert.equal(doAction(arrest, "move.plovdiv"), arrest);
  assert.equal(doPathAction(arrest, "work.prepare"), arrest);
  const verdict = apply(roundTrip(arrest), "defense", "counsel.appointed", "trial");
  assert.equal(verdict.justice.case.ruling.kind, "custody");
  assert.equal(verdict.justice.convictions.length, 0);
  assert.equal(playYear(verdict), verdict);
  const final = apply(verdict, "accept");
  assert.ok(inCustody(final));
  assert.ok(Number.isInteger(final.justice.custody.total));
  assert.equal(final.justice.convictions.length, 1);
  assert.equal(doJusticeAction(final, "accept"), final);
  roundTrip(final);
});

test("an appeal can overturn a ruling, and a plea keeps fines and restitution due beyond the wallet", () => {
  let arrested = apply(atAge(7, 19), "offence.murder:stranger");
  const reviewAt = arrested.justice.case.reviewAt ?? arrested.age;
  for (let age = arrested.age; age < reviewAt; age++) arrested = playYear(arrested);
  assert.equal(arrested.justice.case.stage, "arrest");
  const verdict = apply(arrested, "defense", "counsel.appointed", "trial");
  assert.equal(verdict.justice.case.ruling.kind, "custody");
  const appealed = apply(verdict, "appeal");
  assert.equal(appealed.justice.case, null);
  assert.equal(appealed.justice.convictions.length, 0);
  assert.equal(appealed.justice.custody, null);
  roundTrip(appealed);

  const arrestedForFraud = apply(atAge(8, 19), "offence.fraud", "defense");
  const defenseCost = justiceView(arrestedForFraud).sections[0].actions.find(option => option.id === "counsel.specialist").cost;
  const defended = apply(arrestedForFraud, "counsel.specialist");
  assert.equal(defended.cash, arrestedForFraud.cash - defenseCost);
  assert.equal(doJusticeAction(defended, "counsel.specialist"), defended);
  const settled = apply(defended, "agreement");
  assert.equal(settled.justice.case, null);
  assert.equal(settled.justice.convictions[0].ruling.kind, "probation");
  assert.equal(settled.cash, 0);
  assert.ok(settled.justice.owed > 0);
  assert.equal(settled.justice.supervision[0].until, settled.age + 1);
  const next = playYear(settled);
  assert.equal(next.justice.supervision.length, 0);
  roundTrip(next);
});

test("a reported guard bribe goes to court, adds to the remaining term, and ordinary life resumes after release", () => {
  const first = prisonLife();
  const total = first.justice.custody.total;
  assert.equal(annualBudget(first).pay, 0);
  assert.equal(doLifeActivity(first, "gym.walk"), first);
  assert.equal(doJusticeAction(first, "prison.parole"), first);
  const tried = apply(first, "prison.bribe");
  assert.equal(tried.justice.custody.total, total);
  assert.equal(tried.justice.case.offence, "bribery");
  assert.equal(playYear(tried), tried);
  let life = apply(tried, "defense", "counsel.appointed", "trial", "accept");
  const extended = life.justice.custody.total;
  assert.ok(extended > total);
  assert.equal(life.justice.convictions.length, 2);
  assert.ok(life.justice.owed > 0);
  life = apply(life, "prison.work");
  assert.equal(doJusticeAction(life, "prison.work"), life);
  const afterFirst = playYear(life);
  assert.equal(afterFirst.age, life.age + 1);
  assert.equal(afterFirst.justice.custody.served, 1);
  assert.ok(afterFirst.justice.owed < life.justice.owed);
  life = roundTrip(afterFirst);
  for (let served = 1; served < extended; served++) life = playYear(life);
  assert.equal(life.finished, false);
  assert.equal(life.justice.custody, null);
  assert.equal(life.justice.releasedAt, first.age + extended);
  assert.ok(recentConviction(life));
  assert.notEqual(doLifeActivity(life, "gym.walk"), life);
  roundTrip(life);
});

test("a minor can receive a diversion measure or enter juvenile detention without advancing school", () => {
  const life = atAge(14, 14);
  const diversion = apply(life, "offence.shoplift", "defense", "counsel.appointed", "trial", "accept");
  assert.equal(diversion.history.at(-1).title.en, "Juvenile diversion");
  assert.equal(diversion.justice.custody, null);
  assert.deepEqual(diversion.justice.convictions, []);
  const detained = apply(life, "offence.theft", "defense", "counsel.appointed", "trial", "accept");
  assert.ok(inCustody(detained));
  assert.equal(justiceView(detained).title.en, "Juvenile detention");
  assert.equal(doJusticeAction(detained, "prison.work"), detained);
  const later = playYear(detained);
  assert.equal(later.path.school.grade, life.path.school.grade);
  roundTrip(later);
});

test("a custodial sentence ends a real job contract and records no new employment service during the term", () => {
  let life = atAge(1, 19);
  for (const id of ["work.prepare", "work.apply.sofia-shop", "work.interview.sofia-shop.learn", "work.accept.sofia-shop"])
    life = doPathAction(life, id);
  assert.equal(life.path.work.job.job, "sofia-shop");
  assert.ok(annualBudget(life).pay > 0);
  const imprisoned = apply(life, "offence.murder:stranger", "defense", "counsel.appointed", "trial", "accept");
  assert.ok(inCustody(imprisoned));
  assert.equal(imprisoned.path.work.job, null);
  assert.equal(annualBudget(imprisoned).pay, 0);
  const next = playYear(imprisoned);
  assert.equal(next.path.work.insuredMonths, life.path.work.insuredMonths);
  roundTrip(next);
});

test("a life with good conduct can apply after serving part of the sentence and returns under supervision", () => {
  let life = prisonLife();
  const minimum = Math.ceil(life.justice.custody.total / 2);
  for (let year = 0; year < minimum; year++) life = playYear(apply(life, "prison.study", "prison.work"));
  const age = life.age;
  const left = life.justice.custody.total - life.justice.custody.served;
  const released = apply(life, "prison.parole");
  assert.equal(released.age, age);
  assert.equal(released.justice.custody, null);
  assert.deepEqual(released.justice.supervision, [{ kind: "parole", until: age + left, deferred: left }]);
  assert.equal(doJusticeAction(released, "prison.parole"), released);
  roundTrip(released);
});
