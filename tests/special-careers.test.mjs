import test from "node:test";
import assert from "node:assert/strict";
import { defaultAvatar, defaultMaleAvatar } from "../src/avatar.ts";
import { decodeSave, doPathAction, doPremiumAction, encodeSave, newLife, playYear, startCareerLife } from "../src/engine.ts";
import { serviceMonths, workView } from "../src/employment.ts";
import { pathBudget, pathOccupation } from "../src/lifePath.ts";
import { nextElectionAge } from "../src/politicalCareer.ts";
import { politicalExpertise } from "../src/politicalConnections.ts";
import { politicalEmploymentBlock, politicalOfficeDecision } from "../src/politicalOffice.ts";
import { premiumView } from "../src/premiumGameplay.ts";
import { deserialize, serialize } from "../src/sessionCodec.ts";
import { getSpecialDecision, specialCareerView } from "../src/specialCareers.ts";
import { clubs } from "../src/specialCareerCatalog.ts";

const newCareerLife = (seed, city = "sofia", avatar = defaultAvatar) => startCareerLife(newLife(seed, avatar, city));

function toAge(life, age) {
  while (life.age < age && !life.finished) {
    const prompt = politicalOfficeDecision(life);
    if (prompt) life = act(life, prompt.choices.find(choice => /\.(report|answer|account)$/.test(choice.id)).id);
    const next = playYear(life);
    assert.notEqual(next, life, "Year must advance");
    life = next;
  }
  return life;
}

function act(life, id) {
  const next = doPathAction(life, id);
  assert.notEqual(next, life, id);
  return next;
}

function replay(life) {
  assert.deepEqual(decodeSave(encodeSave(life)), life);
}

function trainingLife(seed = 1) {
  let life = toAge(newCareerLife(seed), 8);
  for (let age = 8; age < 14; age++) {
    life = act(act(life, "special.actor.drama"), "special.actor.camera");
    life = toAge(life, age + 1);
  }
  return toAge(life, 19);
}

function getPart() {
  for (let seed = 1; seed <= 30; seed++) {
    const trained = trainingLife(seed);
    if (trained.finished) continue;
    const applied = act(trained, "special.actor.audition.sofia-dub");
    if (applied.path.special.actor.offer) return act(applied, "special.actor.sign.sofia-dub.license");
  }
  assert.fail("No role offer in the fixture range");
}

test("a creator starts as a teenager and receives a labelled sponsorship once as an adult", () => {
  let life = toAge(newCareerLife(1), 13);
  assert.equal(doPathAction(life, "special.creator.open.tiktok"), life);
  life = act(toAge(life, 14), "special.creator.open.tiktok");
  life = act(act(life, "special.creator.publish.long"), "special.creator.publish.short");
  assert.ok(life.path.special.channel.followers > 0);
  assert.equal(doPathAction(life, "special.creator.sponsor.book"), life);
  for (let year = 15; year < 37; year++) {
    life = toAge(life, year);
    life = act(act(life, "special.creator.publish.long"), "special.creator.publish.short");
    life = doPathAction(life, "special.creator.collab");
    if (year >= 18 && life.path.special.channel.followers >= 1500) break;
  }
  const booked = act(life, "special.creator.sponsor.book");
  const paid = act(booked, "special.creator.sponsor.publish");
  const transferred = Math.floor(booked.path.special.channel.sponsor.gross * .82);
  assert.equal(paid.cash - booked.cash, transferred);
  assert.equal(paid.history.at(-1).cashDelta, transferred);
  assert.equal(doPathAction(paid, "special.creator.sponsor.publish"), paid);
  assert.equal(paid.path.work.job, null);
  assert.equal(pathBudget(paid, paid.path).special.independent.net, 0);
  replay(paid);
  const following = playYear(paid);
  assert.equal(following.path.special.independentGross, 0);
  replay(following);
});

test("YouTube monetization checks followers and qualifying formats together", () => {
  const opened = act(toAge(newCareerLife(1), 19), "special.creator.open.youtube");
  const withNumbers = (watchHours, shorts) => ({ ...opened, path: { ...opened.path, special: {
    ...opened.path.special, channel: { ...opened.path.special.channel, followers: 1000, watchHours, shorts, views: 60_000 },
  } } });
  const below = withNumbers(3999, 9_999_999);
  assert.equal(doPathAction(below, "special.creator.monetize"), below);
  const eligible = act(withNumbers(4000, 0), "special.creator.monetize");
  const payout = pathBudget(eligible, eligible.path).special.independent;
  assert.deepEqual(payout, { gross: 14_400, net: 11_808 });
  assert.equal(playYear(eligible).path.special.careerReceipts, payout.net);
  assert.equal(act(withNumbers(0, 10_000_000), "special.creator.monetize").path.special.channel.monetized, true);
});

test("NATFA practical admissions have three paid rounds, a secondary diploma and an offer", () => {
  let life = trainingLife();
  assert.ok(life.path.school.diploma);
  assert.equal(doPathAction(life, "university.apply.natfiz-acting"), life);
  assert.equal(doPathAction(life, "university.practical-2.natfiz-acting"), life);
  life = act(life, "university.prepare.natfiz-acting");
  const cash = life.cash;
  for (let round = 1; round <= 3; round++) {
    const id = "university.practical-" + round + ".natfiz-acting";
    life = act(life, id);
    assert.equal(doPathAction(life, id), life);
  }
  assert.equal(cash - life.cash, 15_500);
  const application = act(life, "university.apply.natfiz-acting");
  assert.ok(["state", "paid"].includes(application.path.university.applications["natfiz-acting"].outcome));
  replay(application);
});

test("a completed acting contract pays salary and service before separate royalties", () => {
  let life = getPart();
  assert.equal(life.path.work.job.special.kind, "actor");
  assert.equal(pathOccupation(life).en, "Actor");
  assert.ok(specialCareerView(life, "actor").work.some(card => card.id === "production"));
  const prompt = getSpecialDecision(life);
  assert.match(life.commands.at(-1).specialEvent, /^actor-(voice|timing)$/);
  assert.ok(prompt);
  replay(act(life, prompt.choices[0].id));
  const legacy = JSON.parse(encodeSave(life));
  delete legacy.commands.at(-1).specialEvent;
  assert.equal(getSpecialDecision(decodeSave(JSON.stringify(legacy))), null);
  life = act(life, "special.actor.work.rehearse");
  const service = serviceMonths(life.path.work);
  const budget = pathBudget(life, life.path);
  assert.ok(budget.wage > 0);
  assert.equal(budget.special.independent.net, 0);
  const wrapped = playYear(life);
  assert.equal(wrapped.path.work.job, null);
  assert.equal(serviceMonths(wrapped.path.work), service + 12);
  assert.equal(wrapped.path.special.actor.credits, 1);
  assert.ok(pathBudget(wrapped, wrapped.path).special.independent.net > 0);
  assert.equal(wrapped.history.filter(item => item.id === "special.actor.release.sofia-dub").length, 1);
  replay(wrapped);
  replay(playYear(wrapped));
});

function recruit() {
  for (let seed = 1; seed <= 40; seed++) {
    let life = toAge(newCareerLife(seed, "sofia", defaultMaleAvatar), 14);
    if (life.finished) continue;
    life = act(act(life, "special.athlete.select.football"), "special.athlete.academy");
    for (let age = 14; age < 19; age++) {
      life = act(act(life, "special.athlete.train"), "special.athlete.fitness");
      life = toAge(life, age + 1);
    }
    const targets = specialCareerView(life, "athlete").cards.map(card => card.id);
    assert.ok(targets.includes("levski"));
    assert.ok(!targets.includes("nsa-w"));
    const tried = act(life, "special.athlete.trial.levski");
    if (tried.path.special.sport.offer) return tried;
  }
  assert.fail("No club offer in the fixture range");
}

test("football uses club divisions, a medical clearance, a contract and real season accounting", () => {
  let life = recruit();
  assert.equal(doPathAction(life, "special.athlete.sign.levski"), life);
  life = act(act(life, "special.athlete.medical"), "special.athlete.sign.levski");
  assert.equal(life.path.work.job.special.club, "levski");
  assert.equal(specialCareerView(life, "athlete").work[0].title.en, "Levski Sofia");
  life = act(act(life, "special.athlete.work.drills"), "special.athlete.work.match");
  const service = serviceMonths(life.path.work);
  life = playYear(life);
  assert.equal(serviceMonths(life.path.work), service + 12);
  assert.equal(life.path.special.sport.seasons, 1);
  const result = life.path.special.sport.last;
  assert.equal(result.field, clubs.filter(club => club.sport === "football" && club.level === 1 && club.division === "male").length);
  assert.ok(result.rank >= 1 && result.rank <= result.field);
  assert.ok(result.appearances > 0);
  replay(life);
  life = act(act(life, "special.athlete.work.leave"), "special.athlete.retire");
  assert.equal(life.path.special.sport.retired, true);
  assert.equal(doPathAction(life, "special.athlete.train"), life);
  const prepared = life.path.special.sport.skills.football;
  life = act(life, "special.athlete.resume");
  assert.equal(life.path.special.sport.retired, false);
  assert.equal(life.path.special.sport.skills.football, prepared);
  assert.equal(life.path.special.sport.seasons, 1);
  assert.ok(specialCareerView(life, "athlete").cards.some(card => card.id === "levski"));
  replay(life);
});

test("a creator can pause and return without opening a new channel", () => {
  let life = act(toAge(newCareerLife(1), 19), "special.creator.open.youtube");
  life = act(life, "special.creator.publish.long");
  const followers = life.path.special.channel.followers;
  life = act(life, "special.creator.pause");
  assert.equal(doPathAction(life, "special.creator.publish.short"), life);
  life = act(life, "special.creator.resume");
  life = act(life, "special.creator.publish.short");
  assert.ok(life.path.special.channel.followers > followers);
  assert.equal(life.path.special.channel.platform, "youtube");
  replay(life);
});

test("a special career prompt can be chosen or skipped once and replays cleanly", () => {
  let life = recruit();
  life = act(act(life, "special.athlete.medical"), "special.athlete.sign.levski");
  const end = life.age + 10;
  for (; !getSpecialDecision(life) && life.age < end; life = playYear(life)) {
    if (!life.path.work.job) {
      for (const item of ["levski", "cska", "slavia"]) {
        const tried = doPathAction(life, "special.athlete.trial." + item);
        if (tried.path.special.sport.offer) {
          life = act(act(tried, "special.athlete.medical"), "special.athlete.sign." + item);
          break;
        }
        life = tried;
      }
    }
    life = doPathAction(life, "special.athlete.recover");
    life = doPathAction(life, "special.athlete.work.drills");
    life = doPathAction(life, "special.athlete.work.match");
    life = doPathAction(life, "special.athlete.work.renew");
  }
  const decision = getSpecialDecision(life);
  assert.ok(decision);
  const record = life.commands.at(-1);
  assert.equal(record.kind, "year");
  assert.match(record.specialEvent, /^sport-/);
  const saved = JSON.parse(encodeSave(life));
  saved.commands.at(-1).specialEvent = "invalid-sport-scenario";
  assert.equal(decodeSave(JSON.stringify(saved)), null);
  delete saved.commands.at(-1).specialEvent;
  assert.notEqual(getSpecialDecision(decodeSave(JSON.stringify(saved))).title.en, decision.title.en);
  const skipped = act(life, decision.dismiss);
  assert.deepEqual(skipped.history, life.history);
  assert.equal(getSpecialDecision(skipped), null);
  replay(skipped);
  const chosen = act(life, decision.choices[0].id);
  assert.equal(chosen.history.length, life.history.length + 1);
  assert.deepEqual(chosen.history.at(-1).decision.situation, decision.situation);
  assert.equal(doPathAction(chosen, decision.choices[1].id), chosen);
  replay(chosen);
});

test("political introductions follow career stages and carry across the regular and premium paths", () => {
  const youth = toAge(newCareerLife(1), 16);
  assert.equal(doPathAction(youth, "special.politics.circle.meet.kvadratov"), youth);
  assert.equal(doPathAction(youth, "special.politics.circle.meet.gadev"), youth);
  let life = act(youth, "special.politics.circle.debating");
  assert.equal(politicalExpertise(life), 2);
  life = act(life, "special.politics.circle.meet.yana");
  const premiumAct = (id) => doPremiumAction(life, "politics", id, ["politics"]);
  assert.equal(premiumAct("circle.scene.yana"), life);
  life = toAge(life, 17);
  const talked = premiumAct("circle.scene.yana");
  assert.notEqual(talked, life);
  assert.ok(talked.politicalCircle.contacts.yana.trust > life.politicalCircle.contacts.yana.trust);
  assert.equal(doPathAction(talked, "special.politics.circle.scene.yana"), talked);
  life = act(toAge(talked, 18), "special.politics.run.council.list");
  life = act(life, "special.politics.circle.meet.chetirifonov");
  assert.equal(premiumAct("circle.meet.asfaltov"), life);
  assert.equal(doPathAction(life, "special.politics.circle.meet.vasilev"), life);
  assert.ok(premiumView(life, "politics").actions.some(action => action.id === "circle.scene.chetirifonov"));
  replay(life);
});

test("the political favour costs integrity and produces one replayable follow-up", () => {
  let life = toAge(newCareerLife(1), 18);
  life = act(act(life, "special.politics.circle.debating"), "special.politics.circle.meet.kvadratov");
  for (const age of [19, 20]) life = act(toAge(life, age), "special.politics.circle.scene.kvadratov");
  life = act(toAge(life, 21), "special.politics.run.assembly.independent");
  const accepted = act(life, "special.politics.circle.patron.accept");
  assert.equal(accepted.path.special.politics.standing, life.path.special.politics.standing + 14);
  assert.equal(accepted.path.special.politics.integrity, life.path.special.politics.integrity - 12);
  assert.equal(doPathAction(accepted, "special.politics.circle.patron.refuse"), accepted);
  const following = toAge(accepted, accepted.age + 2);
  assert.ok(["exposed", "quiet"].includes(following.politicalCircle.patron.status));
  assert.equal(following.history.filter(entry => entry.id === "politics.kvadratov.press").length, 1);
  replay(following);
});

test("municipal election registration, voting, a paid term and the term end replay", () => {
  let life = toAge(newCareerLife(1), 16);
  assert.equal(doPathAction(life, "special.politics.run.council.independent"), life);
  assert.equal(doPathAction(life, "special.politics.run.president.list"), life);
  life = act(act(life, "special.politics.circle.debating"), "special.politics.circle.meet.yana");
  for (let age = 16; age <= nextElectionAge(18, "council"); age++) {
    life = toAge(life, age);
    life = act(act(life, "special.politics.civic"), "special.politics.volunteer");
    if (age > 16) life = act(life, "special.politics.circle.scene.yana");
    if (age === 18) life = act(life, "special.politics.run.council.independent");
    if (age >= 18) life = act(life, "special.politics.campaign.field");
  }
  assert.equal(life.age, nextElectionAge(18, "council"));
  assert.equal(doPathAction(life, "special.politics.run.assembly.independent"), life);
  life = act(life, "special.politics.campaign.register");
  life = act(act(life, "special.politics.campaign.meeting"), "special.politics.campaign.debate");
  life = playYear(life);
  assert.ok(life.path.special.politics.last.won);
  const first = act(life, "special.politics.swear.council");
  assert.equal(first.path.work.job.monthsLeft, 48);
  assert.equal(first.path.work.job.special.office, "council");
  const proposal = act(first, "special.politics.circle.project.yana");
  const workProposal = act(first, "special.politics.work.circle.project.yana");
  assert.ok(proposal.path.special.politics.approval > first.path.special.politics.approval);
  assert.equal(proposal.path.work.worked, true);
  assert.ok(proposal.path.work.job.performance > first.path.work.job.performance);
  assert.deepEqual(proposal.path.work, workProposal.path.work);
  assert.equal(doPathAction(proposal, "special.politics.work.circle.project.yana"), proposal);
  assert.equal(doPathAction(workProposal, "special.politics.circle.project.yana"), workProposal);
  const voted = act(proposal, "special.politics.work.vote");
  assert.ok(voted.path.special.politics.approval > proposal.path.special.politics.approval);
  assert.ok(pathBudget(voted, voted.path).wage > 0);
  assert.ok(politicalEmploymentBlock(voted));
  assert.equal(workView(voted, voted.path.work).vacancies.length, 0);
  const priorSave = { ...voted };
  delete priorSave.politicalOffice;
  replay(priorSave);
  const resumed = deserialize(serialize({ life: priorSave, album: [] })).life;
  assert.deepEqual(resumed.history, priorSave.history);
  assert.equal(resumed.politicalOffice.from, priorSave.commands.length);
  replay(resumed);
  const firstHeadline = playYear(voted);
  assert.ok(firstHeadline.politicalOffice.visibility > 0);
  assert.ok(firstHeadline.politicalOffice.reputation > 0);
  const decision = politicalOfficeDecision(firstHeadline);
  assert.equal(decision.key, "public-office.bribe." + firstHeadline.age);
  assert.equal(decision.dismiss, undefined);
  assert.equal(playYear(firstHeadline), firstHeadline);
  const reported = act(firstHeadline, "public-office.bribe.report");
  assert.equal(reported.cash, firstHeadline.cash);
  assert.ok(reported.path.special.politics.integrity > firstHeadline.path.special.politics.integrity);
  const accepted = act(firstHeadline, "public-office.bribe.accept");
  assert.ok(accepted.cash > firstHeadline.cash);
  assert.ok(accepted.path.special.politics.integrity < firstHeadline.path.special.politics.integrity);
  assert.equal(doPathAction(accepted, "public-office.bribe.accept"), accepted);
  replay(accepted);
  const resigned = act(accepted, "special.politics.work.resign");
  assert.equal(politicalEmploymentBlock(resigned), undefined);
  const exposed = playYear(resigned);
  assert.ok(exposed.politicalOffice.reputation < 0);
  assert.ok(exposed.history.some(entry => entry.id === "public-office.exposed"));
  assert.ok(politicalOfficeDecision(exposed)?.key.startsWith("public-office.scandal."));
  assert.equal(accepted.commands.at(-1).criminalReview, 1);
  assert.equal(exposed.justice.case.stage, "investigation");
  assert.equal(exposed.justice.case.offence, "bribery");
  assert.equal(exposed.justice.case.proceeds, accepted.cash - firstHeadline.cash);
  assert.deepEqual(decodeSave(encodeSave(exposed)).justice, exposed.justice);
  replay(exposed);

  const oldTranscript = JSON.parse(encodeSave(accepted));
  delete oldTranscript.commands.at(-1).criminalReview;
  const oldDecision = decodeSave(JSON.stringify(oldTranscript));
  assert.ok(oldDecision);
  const oldExposure = playYear(act(oldDecision, "special.politics.work.resign"));
  assert.ok(oldExposure.history.some(entry => entry.id === "public-office.exposed"));
  assert.equal(oldExposure.justice, undefined);
  const end = toAge(reported, voted.age + 4);
  assert.equal(end.path.work.job, null);
  assert.equal(politicalEmploymentBlock(end), undefined);
  assert.ok(workView(end, end.path.work).vacancies.length > 0);
  assert.equal(end.path.special.politics.service, 4);
  assert.ok(end.history.some(item => item.id === "special.politics.term-end"));
  replay(end);
});

test("a local teen debut requires a production permit and ends as short part-time work", () => {
  let selected;
  for (let seed = 1; seed < 20; seed++) {
    let life = toAge(newCareerLife(seed), 13);
    for (let age = 13; age < 16; age++) {
      life = act(act(life, "special.actor.drama"), "special.actor.camera");
      life = toAge(life, age + 1);
    }
    const tried = act(life, "special.actor.audition.sofia-background");
    if (tried.path.special.actor.offer) { selected = tried; break; }
  }
  assert.ok(selected);
  const sign = "special.actor.sign.sofia-background.fixed";
  assert.equal(doPathAction(selected, sign), selected);
  assert.equal(doPathAction(selected, "special.actor.sign.sofia-background.license"), selected);
  const hired = act(act(selected, "special.actor.permit.sofia-background"), sign);
  assert.equal(hired.path.work.job.hours, 4);
  assert.equal(hired.path.work.job.monthsLeft, 2);
  const wrapped = playYear(act(hired, "special.actor.work.rehearse"));
  assert.equal(wrapped.path.work.job, null);
  assert.equal(wrapped.path.special.actor.credits, 1);
  assert.equal(wrapped.path.work.insuredMonths, 2);
  replay(wrapped);
});

test("the presidency requires a running mate and caps the number of terms", () => {
  let life = toAge(newCareerLife(1), nextElectionAge(40, "president"));
  life = act(life, "special.politics.civic");
  life = { ...life, path: { ...life.path, special: { ...life.path.special,
    politics: { ...life.path.special.politics, standing: 76 },
  } } };
  const campaign = act(life, "special.politics.run.president.list");
  const registration = "special.politics.campaign.register";
  assert.equal(doPathAction(campaign, registration), campaign);
  const ticket = act(campaign, "special.politics.campaign.ticket.transport");
  assert.equal(act(ticket, registration).path.special.politics.campaign.registered, true);
  const served = { ...life, path: { ...life.path, special: { ...life.path.special,
    politics: { ...life.path.special.politics, presidentialTerms: 2 },
  } } };
  assert.equal(doPathAction(served, "special.politics.run.president.list"), served);
  assert.equal(doPathAction(served, "special.politics.run.premier.list"), served);
});
