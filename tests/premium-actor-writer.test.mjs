import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, decodeSave, doPremiumAction, encodeSave, newLife, startCareerLife } from "../src/engine.ts";
import { actorView, applyActor, closeActor, settleActorOffice } from "../src/premiumActor.ts";
import { applyWriter, closeWriter, screenOffers, writerView, writerInheritedRights } from "../src/premiumWriter.ts";
import { adaptationOpportunities } from "../src/premiumWriterV2.ts";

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

const act2 = (s, state, id) => applyActor(s, state, id, undefined, 2);
const write2 = (s, state, id, input) => applyWriter(s, state, id, input, 2);

function writerWork(genre, fields = {}) {
  return {
    id:"w1",title:"Independent Edition",genre,stage:"published",pages:4,research:2,polish:3,
    quality:82,pitches:0,nextPitchAge:0,readers:150,editions:1,seasons:1,releaseAge:24,
    advanceDue:0,acclaim:75,publicity:0,licenses:[],rightsDeals:[],channel:"independent",...fields,
  };
}

function writerState(work, fields = {}) {
  return {works:[work],craft:55,standing:36,earnings:0,nextId:2,usedAge:-1,used:[],...fields};
}

test("v2 has a separate community route, route-specific training and feedback followed by another try", () => {
  const s = life(16);
  let actor = act2(s, undefined, "join.troupe").state;
  actor = act2(s, actor, "troupe.rehearse").state;
  actor = act2(s, actor, "troupe.perform").state;
  assert.equal(actor.credits[0].projectId, "troupe-16");
  assert.equal(actor.credits[0].role, 0);
  const voice = act2({...s,age:18}, actor, "train.voice").state;
  assert.equal(voice.specialties.voice, 6);
  assert.equal(voice.specialties.screen, 0);
  let rejection;
  for (let seed=1; seed<=180 && !rejection; seed++) {
    const attempt = act2({...s,age:18,seed}, actor, "audition.voice-18");
    if (attempt && !attempt.state.offer) rejection={attempt,seed};
  }
  assert.ok(rejection);
  assert.match(rejection.attempt.text.en, /Rejected.*(sync|partner|interpretation)/);
  assert.ok(actorView({...s,age:18,seed:rejection.seed}, rejection.attempt.state, 2).actions.some(action =>
    action.id==="audition.screen-18" && !action.disabled));
});

test("v2 negotiates appearance and overlapping production offers, then settles each contract once", () => {
  let from;
  let actor;
  for (let seed=1; seed<=200 && !actor; seed++) {
    const s=life(24,seed);
    const screen=act2(s,undefined,"audition.screen-24");
    if (!screen?.state.offer) continue;
    const signed=act2(s,screen.state,"sign.fixed");
    const voice=act2(s,signed.state,"audition.voice-24");
    if (voice?.state.opportunities?.length) {
      actor=voice.state;
      from=s;
    }
  }
  assert.ok(actor);
  const options=actorView(from,actor,2).actions;
  for (const action of ["hold.voice-24","leave","reschedule","sign.queue.voice-24","sign.replace.voice-24","decline.voice-24"]) {
    assert.ok(options.some(item=>item.id===action&&!item.disabled),action);
  }
  assert.match(options.find(action=>action.id==="rehearse").label.en,/test scenes/);
  actor=act2(from,actor,"negotiate-look").state;
  assert.equal(actor.contract.allowAppearanceChange,true);
  actor=act2(from,actor,"sign.queue.voice-24").state;
  const yearly=closeActor(from,actor,false,2);
  assert.equal(yearly.state.contract.medium,"voice");
  assert.ok(yearly.cashDelta>0);
  assert.equal(closeActor(from,yearly.state,false,2).cashDelta,undefined);
  assert.match(actorView({...from,age:25},yearly.state,2).actions.find(action=>action.id==="rehearse").label.en,/lip sync/);
  assert.equal(actorView({...from,age:25},yearly.state,2).actions.some(action=>action.id==="negotiate-look"),false);
  const released = closeActor({...from,age:25},yearly.state,false,2);
  assert.equal(released.state.credits.length,2);
  assert.equal(settleActorOffice(released.state,"withdraw"),released.state);
});

test("v2 article deadlines, fact checks, review and corrections each have separate state", () => {
  let s=life(25);
  let writer=write2(s,undefined,"start.article","A Feature in Print").state;
  writer=write2(s,writer,"research.w1").state;
  writer=write2(s,writer,"draft.w1").state;
  writer=write2(s,writer,"factcheck.w1").state;
  assert.equal(write2(s,writer,"edit.w1"),null);
  const missed={...s,age:27};
  assert.equal(write2(missed,writer,"factcheck.w1"),null);
  assert.ok(write2(missed,writer,"extend.w1").state.works[0].deadline>=27);
  s={...s,age:26};
  writer=write2(s,writer,"factcheck.w1").state;
  writer=write2(s,writer,"edit.w1").state;
  let received;
  for (let seed=1;seed<150&&!received;seed++) {
    const pitch=write2({...s,seed},writer,"pitch.w1");
    if (pitch?.state.works[0].stage==="offered") received={pitch,seed};
  }
  assert.ok(received);
  s={...s,seed:received.seed};
  const counter=write2(s,received.pitch.state,"counter-advance.w1");
  assert.equal(counter.state.works[0].terms.responded,true);
  assert.equal(write2(s,counter.state,"counter-advance.w1"),null);
  const release=write2(s,counter.state,"accept.w1");
  assert.equal(release.cashDelta,counter.state.works[0].terms.advance);
  const read=closeWriter(s,release.state,false,2);
  s={...s,age:27};
  const correction=write2(s,read.state,"correct.w1");
  assert.equal(correction.state.works[0].readers,read.state.works[0].readers);
  assert.ok(correction.state.trust>read.state.trust);
  const interviewed=write2(s,correction.state,"interview.w1");
  const reviewed=write2(s,interviewed.state,"review.w1");
  assert.deepEqual(reviewed.state.works[0].media.map(item=>item.kind),["correction","interview","review"]);
});

test("v2 one shared adaptation premiere follows production delays, with paid backup and death branches", () => {
  let s=life(25);
  let writer=writerState(writerWork("novel"));
  const license=write2(s,writer,"rights-screen.w1");
  assert.ok(license.cashDelta>0);
  writer=license.state;
  const alternative=write2(s,writer,"rights-voice-europe.w1");
  assert.ok(alternative);
  assert.equal(alternative.state.works[0].licenses[1].territory,"europe");
  const [project]=adaptationOpportunities(s,writer);
  assert.equal(project.due,27);
  assert.equal(project.deadline,28);
  let actor;
  for (let seed=1;seed<200&&!actor;seed++) {
    s={...s,seed,premium:{writer}};
    const offer=act2(s,undefined,"audition."+project.id);
    if (offer?.state.offer) actor=act2(s,offer.state,"sign.fixed").state;
  }
  assert.ok(actor);
  s={...s,age:27};
  actor=act2(s,actor,"reschedule").state;
  const afterFirst=closeActor(s,actor,false,2);
  const waiting=closeWriter({...s,premium:{writer,actor:afterFirst.state}},writer,false,2);
  assert.equal(waiting.state.works[0].licenses[0].premiere,undefined);
  const finalAge={...s,age:28,premium:{writer:waiting.state,actor:afterFirst.state}};
  const acted=closeActor(finalAge,afterFirst.state,false,2);
  assert.ok(acted.cashDelta>0);
  assert.equal(acted.events.some(event=>event.id.startsWith("release.")),false);
  const premiered=closeWriter({...finalAge,premium:{writer:waiting.state,actor:acted.state}},waiting.state,false,2);
  assert.deepEqual(premiered.state.works[0].licenses[0].premiere,{age:28,cast:"player"});
  assert.equal(premiered.events.filter(event=>event.id==="premiere."+project.id).length,1);
  const again=closeWriter({...finalAge,age:29},premiered.state,false,2);
  assert.equal(again.events.some(event=>event.id.startsWith("premiere.")),false);
  const renewed=write2({...finalAge,age:29},premiered.state,"rights-screen.w1");
  assert.notEqual(renewed.state.works[0].licenses[1].projectId,project.id);
  const deceasedActor=closeActor({...s,age:26},actor,true,2);
  const estate=closeWriter({...s,age:26,premium:{writer,actor:deceasedActor.state}},writer,true,2);
  assert.equal(deceasedActor.cashDelta,0);
  assert.deepEqual(estate.state.works[0].licenses[0].premiere,{age:26,cast:"producer"});
  assert.ok(writerInheritedRights(estate.state).some(asset=>asset.workId==="w1"&&asset.shares[0].heir==="estate"));
});

test("v2 targeted promotion helps the exact work and paused channels confer no visibility", () => {
  const s=life(25);
  const work=writerWork("novel");
  const writer=writerState(work);
  const promotion={projectId:work.id,age:s.age,views:35000};
  const calculate=(creator) => closeWriter({...s,premium:{writer,creator}},writer,false,2).state.works[0].readers;
  assert.ok(calculate({releasePromotions:[promotion]})>calculate(undefined));
  assert.equal(calculate({releasePromotions:[{...promotion,projectId:"w19"}]}),calculate(undefined));
  assert.equal(calculate({releasePromotions:[promotion],crisis:{stage:"paused"}}),calculate(undefined));
});

test("v2 hard work unlocks named invitations and an actor can reach A-list before taking a comeback role", () => {
  let s=life(21,111), actor, invited;
  for (let age=21;age<=45;age++) {
    s={...s,age};
    for (const id of ["train.stage","train.camera","train.voice"]) {
      const take=act2(s,actor,id);
      if (take) actor=take.state;
    }
    if (!actor.contract) {
      const choices=actorView(s,actor,2).actions;
      const invite=choices.find(action=>action.id.startsWith("invite.")&&!action.disabled);
      const audition=choices.find(action=>action.id==="audition.theatre-"+age&&!action.disabled);
      const take=invite??audition;
      if (take) {
        if (invite) {
          invited=true;
          assert.match(invite.label.en,/invites you to a read/);
        }
        actor=act2(s,actor,take.id).state;
        if (actor.offer) actor=act2(s,actor,"sign.fixed").state;
      }
    }
    if (actor.contract) for (const id of ["rehearse","notes"]) {
      const take=act2(s,actor,id);
      if (take) actor=take.state;
    }
    actor=closeActor(s,actor,false,2).state;
  }
  assert.ok(invited);
  assert.ok(actor.credits.some(credit=>credit.role===4));
  assert.match(actorView(s,actor,2).facts[0].en,/A-list/);
  const choices=actorView({...s,age:46},{...actor,comeback:true},2).actions;
  assert.ok(choices.find(action=>action.id==="audition.indie-46"));
  assert.ok(choices.find(action=>action.id==="audition.return-46"));
  assert.ok(choices.find(action=>action.id==="mentor"));
});

test("v2 production revenue and acclaim can diverge in either direction", () => {
  const base=life(25);
  let novice, acclaimAndLow, hitAndPoor;
  for (let seed=1;seed<=400 && (!acclaimAndLow || !hitAndPoor);seed++) {
    const s={...base,seed};
    const offered=act2(s,undefined,"audition.screen-25");
    if (!offered?.state.offer) continue;
    const signed=act2(s,offered.state,"sign.fixed").state;
    novice=signed;
    const well=closeActor(s,{...signed,contract:{...signed.contract,quality:84,press:0}},false,2).state.credits[0];
    const weak=closeActor(s,{...signed,contract:{...signed.contract,quality:24,press:2}},false,2).state.credits[0];
    if (well.reviews>=75 && !well.popular) acclaimAndLow=well;
    if (weak.reviews<45 && weak.popular) hitAndPoor=weak;
  }
  assert.ok(novice && acclaimAndLow && hitAndPoor);
  assert.ok(hitAndPoor.marketRevenue>acclaimAndLow.marketRevenue);
});

test("v2 settles a territory licence, named literary heir and same-year royalties once", () => {
  const basis=life(25);
  const s={...basis,lifeSystems:{...basis.lifeSystems,legacy:{prepared:true,heirs:["friend","rumi"]}}};
  let writer=writerState(writerWork("novel"));
  writer=write2(s,writer,"rights-translation-europe.w1").state;
  writer=write2(s,writer,"estate-friend.w1").state;
  const ending={...s,age:26};
  const finished=closeWriter(ending,writer,true,2);
  assert.ok(finished.cashDelta>0);
  assert.deepEqual(writerInheritedRights(finished.state)[0].shares,[{heir:"friend",fraction:1}]);
  assert.equal(writerInheritedRights(finished.state)[0].licenses[0].territory,"europe");
  assert.equal(closeWriter(ending,finished.state,true,2).cashDelta,undefined);
});

test("saved rules 1 careers replay before the first rules 2 actions update them", () => {
  let game=startCareerLife(newLife(111,null,"sofia"));
  while (game.age<17) game=advance(game);
  const saved=JSON.parse(encodeSave(game));
  saved.commands.push(
    {age:17,kind:"premium",pack:"actor",id:"train.stage",rules:1},
    {age:17,kind:"premium",pack:"writer",id:"start.article",input:"First Article",rules:1},
  );
  const previous=decodeSave(JSON.stringify(saved));
  assert.equal(previous.premium.actor.skill,7);
  assert.equal(previous.premium.actor.specialties.theatre,5);
  assert.equal(previous.premium.writer.works[0].deadline,undefined);
  game=doPremiumAction(previous,"actor","train.voice",["actor"]);
  game=doPremiumAction(game,"writer","research.w1",["writer"]);
  assert.equal(game.premium.actor.specialties.voice,6);
  assert.equal(game.premium.writer.works[0].deadline,18);
  const next=advance(game);
  assert.deepEqual(decodeSave(encodeSave(next)),next);
});
