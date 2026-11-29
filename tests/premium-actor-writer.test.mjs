import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, decodeSave, doPremiumAction, encodeSave, newLife, startCareerLife } from "../src/engine.ts";
import { actorView, applyActor, closeActor } from "../src/premiumActor.ts";
import { applyWriter, closeWriter, screenOffers, writerView } from "../src/premiumWriter.ts";

function life(age = 22, seed = 40810) {
  return { ...startCareerLife(newLife(seed, null, "sofia")), age, cash: 620_000 };
}

test("an unknown writer creates two identically titled works, submits drafts and releases independently", () => {
  let s = life();
  let writer;
  function act(id, input) {
    const result = applyWriter(s, writer, id, input);
    assert.ok(result, id);
    writer = result.state;
    return result;
  }
  assert.equal(applyWriter(s, writer, "start.poetry", "<bad title>"), null);
  act("start.poetry", "Стихове на улицата");
  act("start.novel", "Стихове на улицата");
  assert.equal(new Set(writer.works.map(work => work.id)).size, 2);
  assert.equal(applyWriter(s, writer, "edit.w1"), null);
  act("research.w1");
  act("draft.w1");
  assert.equal(applyWriter(s, writer, "draft.w1"), null);
  s = {...s, age: 23};
  act("draft.w1");
  act("edit.w1");
  act("revise.w1");
  assert.equal(act("publish.w1").cashDelta, -9000);
  assert.equal(applyWriter(s, writer, "publish.w1"), null);
  const report = closeWriter(s, writer, false);
  assert.equal(report.cashDelta, report.state.works[0].readers * 180);
  assert.ok(report.events.some(event => event.id === "w1.reviews"));
  assert.equal(report.state.works[1].stage, "draft");
  assert.ok(writerView(s, report.state).facts.some(fact => fact.en.includes("Debut")));
});

test("literary projects can generate a screen license and share the same adaptation with acting", () => {
  let s = life();
  let writer;
  const act = (id, input) => {
    const next = applyWriter(s, writer, id, input);
    assert.ok(next, id);
    writer = next.state;
    return next;
  };
  act("start.novel", "Тихата улица");
  act("draft.w1");
  act("research.w1");
  for (let age = 23; age <= 25; age++) {
    s = {...s, age};
    act("draft.w1");
    if (age < 25) act("research.w1");
  }
  act("edit.w1");
  act("revise.w1");
  act("publish.w1");
  writer = closeWriter(s, writer, false).state;
  s = {...s, age: 26};
  assert.ok(act("rights-screen.w1").cashDelta > 0);
  assert.equal(applyWriter(s, writer, "rights-screen.w1"), null);
  let staged;
  for (let seed = 1; seed <= 100 && !staged; seed++) {
    s = {...s, seed, premium: { writer }};
    const applied = applyActor(s, undefined, "audition.adapt-w1-screen");
    if (applied?.state.offer) staged = applied.state;
  }
  assert.ok(staged, "at least one deterministic casting offer");
  const slot = screenOffers(s, writer)[0];
  assert.deepEqual(slot, {id:"adapt-w1-screen",title:"Тихата улица",medium:"screen",due:28});
  const signed = applyActor(s, staged, "sign.fixed");
  assert.equal(signed.state.contract.due, 28);
  assert.equal(closeActor({...s,age:27},signed.state,false).state.credits.length, 0);
  const release = closeActor({...s,age:28},signed.state,false);
  assert.equal(release.state.credits[0].projectId, slot.id);
  for (const actor of [undefined, release.state]) {
    const writersRelease = closeWriter({...s,age:28,premium:{writer,actor}},writer,false);
    assert.ok(writersRelease.events.some(event =>
      event.id === "w1.screen" && event.text.en.includes(actor ? "with you" : "producer's cast")));
  }
});

test("actors land speaking roles, gain reputation and reach the A-list with no influencer audience", () => {
  let s = life(22, 111), actor;
  for (let age = 22; age <= 52; age++) {
    s = {...s, age};
    for (const id of ["train.stage","train.camera"]) {
      const result = applyActor(s, actor, id);
      if (result) actor = result.state;
    }
    if (!actor.contract) {
      const options = actorView(s, actor).actions.filter(action => action.id.startsWith("audition.") && !action.disabled);
      const stage = options.find(action => action.id.startsWith("audition.theatre-"));
      const offer = applyActor(s, actor, stage.id);
      actor = offer.state;
      if (actor.offer) actor = applyActor(s, actor, "sign.fixed").state;
    }
    if (actor.contract) for (const id of ["rehearse", "notes"]) {
      const result = applyActor(s, actor, id);
      if (result) actor = result.state;
    }
    actor = closeActor(s, actor, false).state;
  }
  assert.ok(actor.credits.some(credit => credit.role === 0));
  assert.ok(actor.credits.some(credit => credit.role === 4));
  assert.match(actorView(s, actor).facts[0].en, /A-list/);
  assert.ok(actor.receipts > 0);
  assert.ok(actor.connections.includes("theatre"));
});

test("underage production waits for a permit and conflicted productions can be rescheduled", () => {
  let s = life(16);
  let state = applyActor(s, undefined, "train.stage").state;
  let offered;
  for (let seed = 1; seed < 60 && !offered; seed++) {
    s = {...s,seed};
    const next = applyActor(s, state, "audition.theatre-16");
    if (next?.state.offer) offered = next.state;
  }
  assert.ok(offered);
  assert.equal(applyActor(s, offered, "sign.fixed"), null);
  const permitted = applyActor(s, offered, "permit");
  const signed = applyActor(s, permitted.state, "sign.fixed");
  assert.ok(signed);
  const delayed = applyActor(s, signed.state, "reschedule");
  assert.equal(delayed.state.contract.due, s.age + 1);
  assert.equal(closeActor(s, delayed.state, false).cashDelta, 0);
  assert.equal(applyActor(s, delayed.state, "reschedule"), null);
});

test("real yearly and premium commands reopen as an identical actor and writer transcript", () => {
  let s = startCareerLife(newLife(111, null, "sofia"));
  while (s.age < 17) {
    const next = advance(s);
    assert.notEqual(next, s);
    s = next;
  }
  assert.equal(doPremiumAction(s, "writer", "start.poetry", [], "Тихата улица"), s);
  s = doPremiumAction(s, "writer", "start.poetry", ["writer"], "Тихата улица");
  s = doPremiumAction(s, "writer", "draft.w1", ["writer"]);
  s = advance(s);
  s = doPremiumAction(s, "writer", "draft.w1", ["writer"]);
  s = doPremiumAction(s, "writer", "edit.w1", ["writer"]);
  s = doPremiumAction(s, "actor", "train.stage", ["actor"]);
  const replay = decodeSave(encodeSave(s));
  assert.ok(replay);
  assert.equal(replay.premium.writer.works[0].stage, "edited");
  assert.equal(replay.premium.actor.skill, 7);
  assert.deepEqual(replay.history, s.history);
  assert.equal(encodeSave(replay), encodeSave(s));
});
