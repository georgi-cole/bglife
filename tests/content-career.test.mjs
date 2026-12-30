import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { decodeSave, doAction, doLifeActivity, doPathAction, encodeSave, newLife, playYear, startCareerLife } from "../src/engine.ts";
import { budgetRecovery } from "../src/householdBudget.ts";
import { healthCareStatus } from "../src/lifeHealth.ts";
import { findJob } from "../src/employment.ts";
import { getWorkDecision } from "../src/workplace.ts";
import { workTrackIds } from "../src/workplaceContent.ts";
import { parseContentManifest } from "../src/content/manifest.ts";
import { CONTENT_ENGINE_VERSION, parseContentPack } from "../src/content/schema.ts";
import { applyContentYear, clearContentPacks, contentConditionsMatch, drawContentEvent,
  getRemoteOpportunity, installContentPacks, parseResolvedContentEvent, setContentHistory } from "../src/content/runtime.ts";

const text = (bg = "Работна бележка", en = "A work note") => ({ bg, en });
const choices = [
  { id: "continue", label: text("Продължи", "Continue"), result: text("Записах следващата стъпка.", "I noted the next step."), effect: { stats: { brains: 1 } } },
  { id: "stop", label: text("Остави засега", "Leave it for now"), result: text("Оставих бележката настрани.", "I put the note aside.") },
];
const event = (extra = {}) => ({ id: "work-note", version: 1, family: "work-note", topic: "work",
  minAge: 18, maxAge: 100, title: text(), variants: [{ id: "main", text: text() }], ...extra });
const pack = (...events) => ({ schema: 1, id: "career-test", version: "test-1", events });
const birth = seed => startCareerLife(newLife(seed, null, "sofia"));

// Small state fixtures isolate hard filters. The separate replay regression below
// obtains its real contract through normal births, years, applications and interviews.
const atAge = (age = 24) => ({ ...birth(112), age, cash: 10000 });
function withJob(jobId, city = "sofia") {
  const life = atAge();
  const job = findJob(city, jobId);
  assert.ok(job, "fixture must use an existing job: " + jobId);
  return { ...life, city, path: { ...life.path, work: { ...life.path.work,
    job: { job: job.id, city, gross: 100000, hours: 8, monthsLeft: null, tenure: 24, performance: 70, startedAt: 22 } } } };
}
const root = event({ id: "arc-start", family: "one-arc", topic: "stories", maxAge: 20, choices,
  actor: { role: "friend", sameCity: true } });
const follow = (extra = {}) => event({ id: "arc-next", family: "one-arc", topic: "stories", choices,
  weight: .01, actor: { role: "friend", sameCity: true },
  after: { eventId: "arc-start", choiceId: "continue", minYears: 1, maxYears: 5, sameActor: true }, ...extra });
const arcLife = (age = 24) => ({ ...atAge(age), content: { seen: [
  { eventId: "arc-start", family: "one-arc", topic: "stories", age: 20, variantId: "main", choiceId: "continue", actorId: "friend" },
] } });
const generic = (extra = {}) => event({ id: "generic-note", family: "generic-note", topic: "filler", weight: 100, ...extra });

afterEach(() => { clearContentPacks(); setContentHistory({ life: birth(112), album: [] }); });

test("workTracks uses the canonical workplace IDs and current clients retain earlier manifests and packs", () => {
  assert.deepEqual([...workTrackIds].sort(), ["cafe", "craft", "culture", "health", "hospitality", "industry", "logistics", "office", "qa", "retail", "service", "software"]);
  assert.ok(parseContentPack(pack(event({ conditions: { workTracks: [...workTrackIds] } }))));
  for (const workTracks of [[], ["qa", "qa"], ["surgeon"], ["QA"], [null], "software", null]) {
    assert.equal(parseContentPack(pack(event({ conditions: { workTracks } }))), null, JSON.stringify(workTracks));
  }
  for (const employment of ["unemployed", "retired"]) {
    assert.equal(parseContentPack(pack(event({ conditions: { employment, workTracks: ["qa"] } }))), null,
      "a profession cannot be combined with " + employment);
  }
  assert.ok(parseContentPack(pack(event({ conditions: { employment: "employed" } }))), "old condition shape stays valid");
  const manifest = { schemaVersion: 1, catalogVersion: "test", minEngineVersion: 1, enabled: true,
    disabledEventIds: [], disabledFamilies: [], packs: [] };
  assert.ok(parseContentManifest(manifest));
  assert.ok(parseContentManifest({ ...manifest, minEngineVersion: 2 }));
  assert.equal(parseContentManifest({ ...manifest, minEngineVersion: CONTENT_ENGINE_VERSION + 1 }), null);
  installContentPacks([pack(event())]);
  const historical = drawContentEvent(atAge(), true);
  assert.ok(parseResolvedContentEvent(historical));
  assert.equal(historical.conditions, undefined, "old snapshots do not acquire a new condition");
});

test("module stories require matching gameplay state and carry their condition into the saved event", () => {
  const life = atAge();
  const conditions = { module: "bank" };
  assert.equal(parseContentPack(pack(event({ conditions: { module: "unrecognized" } }))), null);
  installContentPacks([pack(event({ conditions }))]);
  assert.equal(drawContentEvent(life, true), null);
  const customer = { ...life, lifeSystems: { ...life.lifeSystems, bank: { ...life.lifeSystems.bank, accountOpen: true } } };
  const chosen = drawContentEvent(customer, true);
  assert.deepEqual(parseResolvedContentEvent(chosen)?.conditions, conditions);
  assert.ok(contentConditionsMatch({ ...life, premium: { writer: {} } }, { module: "premium-writer" }));
  assert.equal(contentConditionsMatch(life, { module: "premium-writer" }), false);
});

test("profession conditions use real job classifications, including existing local mappings", () => {
  for (const [city, jobId, expected] of [
    ["sofia", "sofia-qa-trainee", "qa"], ["sofia", "sofia-qa", "qa"],
    ["sofia", "sofia-developer", "software"], ["sofia", "sofia-nurse", "health"],
    ["sofia", "sofia-doctor", "health"], ["sofia", "sofia-warehouse", "logistics"],
    ["sofia", "sofia-shop", "retail"], ["sofia", "sofia-cafe", "cafe"],
    ["vratsa", "local-clinic", "health"], ["stara-zagora", "local-animal", "health"],
    ["varna", "local-software", "qa"], ["burgas", "local-port", "logistics"],
  ]) {
    const life = withJob(jobId, city);
    for (const track of workTrackIds) {
      assert.equal(contentConditionsMatch(life, { workTracks: [track] }), track === expected, jobId + ":" + track);
    }
    assert.ok(contentConditionsMatch(life, { employment: "employed", workTracks: [expected] }));
    installContentPacks([pack(event({ conditions: { workTracks: [expected] } }))]);
    assert.deepEqual(drawContentEvent(life, true).conditions.workTracks, [expected]);
  }
});

test("profession gates reject missing and unsupported jobs, maternity and retirement without work", () => {
  const life = withJob("sofia-qa");
  const conditions = { workTracks: ["qa", "software"] };
  const noJob = { ...life, path: { ...life.path, work: { ...life.path.work, job: null } } };
  assert.equal(contentConditionsMatch(noJob, conditions), false);
  assert.equal(contentConditionsMatch({ ...noJob, career: "qa", localJob: "software" }, conditions), false);
  assert.equal(contentConditionsMatch({ ...life, path: null, career: "qa" }, conditions), false);
  for (const job of ["invented-qa", "legacy-local-job"]) {
    const unsupported = { ...life, path: { ...life.path, work: { ...life.path.work, job: { ...life.path.work.job, job } } } };
    assert.equal(contentConditionsMatch(unsupported, { workTracks: [...workTrackIds] }), false, job);
  }
  const maternity = { ...life, lifeSystems: { ...life.lifeSystems, reproduction: { ...life.lifeSystems.reproduction,
    maternity: { birthAge: life.age, firstMonthly: 10000, firstPaidMonths: 12, returned: false } } } };
  assert.equal(contentConditionsMatch(maternity, conditions), false);
  const returned = { ...maternity, lifeSystems: { ...maternity.lifeSystems, reproduction: { ...maternity.lifeSystems.reproduction,
    maternity: { ...maternity.lifeSystems.reproduction.maternity, returned: true } } } };
  assert.equal(contentConditionsMatch(returned, conditions), true);
  const pension = { kind: "full", monthly: 50000 };
  const workingPensioner = { ...life, path: { ...life.path, work: { ...life.path.work, pension } } };
  assert.equal(contentConditionsMatch(workingPensioner, { employment: "employed", ...conditions }), true);
  assert.equal(contentConditionsMatch(workingPensioner, { employment: "retired" }), false);
  const retired = { ...workingPensioner, path: { ...workingPensioner.path, work: { ...workingPensioner.path.work, job: null } } };
  assert.equal(contentConditionsMatch(retired, { employment: "retired" }), true);
  assert.equal(contentConditionsMatch(retired, conditions), false);
});

function* normallyEmployed() {
  for (let seed = 1; seed <= 30; seed++) {
    clearContentPacks();
    let life = birth(seed);
    while (life.age < 19 && !life.finished) {
      if (healthCareStatus(life)?.urgent) life = doLifeActivity(life, "hospital.emergency");
      const next = playYear(life);
      if (next === life) break;
      life = next;
    }
    if (life.finished || life.age < 19) continue;
    for (const id of ["work.prepare", "work.apply.sofia-shop", "work.interview.sofia-shop.learn", "work.accept.sofia-shop"]) {
      life = doPathAction(life, id);
    }
    if (life.path.work.job?.job === "sofia-shop") yield life;
  }
}

test("profession-scoped pending choices retain saved conditions and replay offline after real employment", () => {
  const original = event({ conditions: { employment: "employed", workTracks: ["retail"] }, choices });
  let life;
  for (let candidate of normallyEmployed()) {
    setContentHistory({ life: candidate, album: [] });
    installContentPacks([pack(original)]);
    for (let turn = 0; turn < 12 && !getRemoteOpportunity(candidate) && !candidate.finished; turn++) {
      const decision = getWorkDecision(candidate);
      if (decision) candidate = doPathAction(candidate, decision.dismiss);
      if (healthCareStatus(candidate)?.urgent) candidate = doLifeActivity(candidate, "hospital.emergency");
      const relief = budgetRecovery(candidate)?.choices.find(id => id === "budget.family" || id === "budget.community");
      if (relief) candidate = doLifeActivity(candidate, relief);
      candidate = playYear(doPathAction(candidate, "work.practice"));
    }
    if (getRemoteOpportunity(candidate)) {
      life = candidate;
      break;
    }
  }
  assert.ok(life, "an annual draw must open the profession-scoped choice");
  assert.ok(life.commands.some(command => command.kind === "path" && command.id === "work.accept.sofia-shop"));
  const save = encodeSave(life);
  installContentPacks([pack(event({ version: 2, conditions: { workTracks: ["qa"] }, choices }))], { enabled: false });
  assert.deepEqual(getRemoteOpportunity(life).entry.text, original.variants[0].text);
  clearContentPacks();
  const restored = decodeSave(save);
  assert.deepEqual(restored, life);
  assert.deepEqual(restored.content.pending.conditions, { employment: "employed", workTracks: ["retail"] });
  const chosen = doAction(restored, getRemoteOpportunity(restored).options[0].option.id);
  assert.notEqual(chosen, restored);
  assert.deepEqual(decodeSave(encodeSave(chosen)), chosen);
  const left = doPathAction(restored, "work.leave");
  assert.notEqual(left, restored);
  assert.equal(getRemoteOpportunity(left), null, "leaving the job invalidates the displayed profession choice");
  assert.ok(left.content.pending, "the historical snapshot remains part of the save");
  assert.deepEqual(decodeSave(encodeSave(left)), left);
});

test("the final two eligible years prioritize a due continuation over a heavy generic pool", () => {
  const filler = Array.from({ length: 60 }, (_, i) => generic({ id: "filler-" + i, family: "filler-" + i }));
  installContentPacks([pack(root, follow(), ...filler)]);
  for (const age of [24, 25]) for (let seed = 1; seed <= 20; seed++) {
    const selected = drawContentEvent({ ...arcLife(age), seed }, true);
    assert.equal(selected.eventId, "arc-next", age + ":" + seed);
    assert.equal(selected.actor.id, "friend");
  }
  assert.equal(drawContentEvent(arcLife(23), true).topic, "filler", "earlier years retain weighted selection");
  assert.equal(drawContentEvent(arcLife(26), true).topic, "filler", "expired continuations cannot be rescued");
});

test("deadline priority uses both the child age ceiling and actual ancestor window, earliest first", () => {
  const ageLimited = follow({ id: "age-limited", maxAge: 24,
    after: { ...follow().after, maxYears: 20 } });
  const afterLimited = follow({ id: "after-limited", maxAge: 100, weight: 100 });
  installContentPacks([pack(root, ageLimited, afterLimited, generic())]);
  assert.equal(drawContentEvent(arcLife(24), true).eventId, "age-limited", "age 24 deadline beats age 25 despite lower weight");
  assert.equal(drawContentEvent(arcLife(25), true).eventId, "after-limited");
  const tied = follow({ id: "same-deadline", maxAge: 24, weight: 5 });
  installContentPacks([pack(root, ageLimited, tied, generic())]);
  const selected = drawContentEvent(arcLife(24), true);
  assert.ok(["age-limited", "same-deadline"].includes(selected.eventId));
  assert.deepEqual(drawContentEvent(arcLife(24), true), selected, "same-deadline draws remain deterministic");
  const recorded = applyContentYear(arcLife(24), selected);
  assert.notEqual(drawContentEvent(recorded, true).eventId, selected.eventId, "urgency cannot repeat an already emitted node");
});

test("a bound child's age limit creates an earlier continuation deadline", () => {
  const state = atAge(40);
  const life = { ...state, lifeSystems: { ...state.lifeSystems, family: { ...state.lifeSystems.family,
    children: 1, childProfiles: [{ joinedAt: 30, ageAtJoin: 0, bond: 70, gender: "female" }] } },
    content: { seen: [{ eventId: "child-start", family: "child-arc", topic: "stories", age: 36,
      variantId: "main", choiceId: "continue", actorId: "child-0" }] } };
  const parent = event({ id: "child-start", family: "child-arc", choices,
    actor: { role: "child", minAge: 6, maxAge: 10, sameCity: true } });
  const continuation = follow({ id: "child-next", family: "child-arc",
    actor: { role: "child", minAge: 7, maxAge: 11, sameCity: true },
    after: { eventId: "child-start", choiceId: "continue", minYears: 1, maxYears: 12, sameActor: true } });
  installContentPacks([pack(parent, continuation, ...Array.from({ length: 60 }, (_, i) => generic({ id: "filler-" + i, family: "filler-" + i })))]);
  assert.equal(drawContentEvent(life, true).eventId, "child-next", "actor age 10 leaves only ages 40 and 41 despite the age-48 story window");
  assert.equal(drawContentEvent({ ...life, age: 41 }, true).eventId, "child-next");
  assert.equal(drawContentEvent({ ...life, age: 42 }, true).topic, "filler", "age priority cannot retain an ineligible older actor");
});

test("urgency never overrides prerequisites, actors, hard conditions, withdrawals, tone or decision gates", () => {
  const base = arcLife();
  const cases = [
    ["missing ancestor", follow(), { ...base, content: { seen: [] } }],
    ["wrong branch", follow({ after: { ...follow().after, choiceId: "stop" } }), base],
    ["skipped root", follow(), { ...base, content: { seen: [{ ...base.content.seen[0], choiceId: "skipped" }] } }],
    ["too early", follow({ after: { ...follow().after, minYears: 5 } }), base],
    ["expired", follow({ after: { ...follow().after, maxYears: 3 } }), base],
    ["age ceiling", follow({ maxAge: 23 }), base],
    ["wrong city", follow({ conditions: { cities: ["varna"] } }), base],
    ["wrong profession", follow({ conditions: { workTracks: ["health"] } }), { ...withJob("sofia-shop"), content: base.content }],
    ["dead actor", follow(), { ...base, deceased: { friend: { age: 23, cause: "other" } } }],
    ["actor age", follow({ actor: { role: "friend", minAge: 30 } }), base],
    ["different actor", follow(), { ...base, content: { seen: [{ ...base.content.seen[0], actorId: "rumi" }] } }],
    ["node limit", follow(), { ...base, content: { seen: [...base.content.seen,
      { eventId: "arc-next", family: "one-arc", topic: "stories", age: 23, variantId: "main" }] } }],
    ["recent health humour", follow({ tone: "humour" }), { ...base, history: [{ age: 24, kind: "event", id: "health-24" }] }],
    ["busy decision slot", follow(), base, {}, false],
    ["unaffordable decisions", follow({ choices: choices.map(choice => ({ ...choice, effect: { cash: -20000 } })) }), base],
    ["withdrawn event", follow(), base, { disabledEventIds: ["arc-next"] }],
    ["withdrawn family", follow(), base, { disabledFamilies: ["one-arc"] }],
  ];
  for (const [name, continuation, life, controls = {}, allowDecision = true] of cases) {
    installContentPacks([pack(root, continuation, generic())], controls);
    assert.equal(drawContentEvent(life, allowDecision)?.eventId, "generic-note", name);
  }
  installContentPacks([pack(root, follow(), generic())], { enabled: false });
  assert.equal(drawContentEvent(base, true), null, "global withdrawal still stops all new content");
});
