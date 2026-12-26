import { strict as assert } from "node:assert";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { decodeSave, doPremiumAction, encodeSave, newLife, newProfileLife, startCareerLife } from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import { pathRoll } from "../src/pathActions.ts";
import { closeEmploymentYear, employmentIncome, workView } from "../src/employment.ts";
import { politicalEmploymentBlock } from "../src/politicalOffice.ts";
import { applyPolitics, closePolitics, commerceRestricted, politicsAgenda, politicsView, settlePoliticsContactDeath } from "../src/premiumPolitics.ts";
import { candidacyBlock, chamberVote, groupQualifies, partyQualifies, presidentialFirstRound } from "../src/premiumPoliticsRules.ts";

const lifeAt = (age, seed = 1) => ({ ...newLife(seed), age, cash: 1_000_000, finished: false });
function chosen(life, state, id, rules = 1) {
  const result = applyPolitics(life, state, id, undefined, rules);
  assert.ok(result, id + " should be available");
  return result.state;
}
function active(life, state, id, rules = 1) {
  return politicsView(life, state, rules).actions.some(action => action.id === id && action.disabled === undefined);
}

function electedDeputy() {
  for (let seed = 1; seed < 100; seed++) {
    const life = lifeAt(22, seed);
    let state = chosen(life, undefined, "community");
    state = { ...state, support: 85, publicTrust: 82, integrity: 80 };
    state = chosen(life, state, "candidate.deputy");
    state = chosen(life, state, "canvass");
    const vote = chosen(life, state, "vote");
    if (vote.mandate?.role === "deputy") return { life: { ...life, age: 23 }, state: vote };
  }
  throw new Error("A prepared campaign never won.");
}

test("premium political eligibility guards 21/40 boundaries and has a durable joint ticket", () => {
  const youth = lifeAt(20);
  assert.equal(applyPolitics(youth, undefined, "candidate.deputy", undefined, 1), null);
  assert.equal(applyPolitics(lifeAt(39), undefined, "candidate.president", undefined, 1), null);
  const life = lifeAt(40);
  let state = chosen(life, undefined, "candidate.vicePresident");
  state = chosen(life, state, "canvass");
  assert.equal(applyPolitics(life, state, "vote", undefined, 1), null);
  state = chosen(life, { ...state, support: 90 }, "partner.rada");
  assert.equal(state.campaign.partner, "rada");
  assert.ok(active(life, state, "vote"));
  assert.equal(applyPolitics(life, state, "partner.rada", undefined, 1), null);
  assert.equal(applyPolitics(life, { ...state, campaign: undefined, viceTerms: 2 }, "candidate.vicePresident", undefined, 1), null);
});

test("a parliamentary election allocates 240 seats and a deputy can leave a ten-member group", () => {
  const { life, state } = electedDeputy();
  assert.equal(Object.values(state.parliament.seats).reduce((sum, seats) => sum + seats, 0), 240);
  const small = { ...state, assemblyRole: "group", parliament: { ...state.parliament,
    group: "renewal", seats: { renewal: 10, civic: 108, regions: 69, social: 53, independent: 0 } } };
  const left = chosen(life, small, "assembly.leave-group");
  assert.equal(left.mandate.role, "deputy");
  assert.equal(left.parliament.group, "independent");
  assert.equal(left.parliament.seats.renewal, 0);
  assert.equal(left.parliament.seats.independent, 10);
  assert.equal(left.assemblyRole, undefined);
  assert.ok(!active(life, left, "assembly.role.group"));
});

test("coalition confidence has a full chamber boundary and suspends parliamentary actions", () => {
  const { life, state } = electedDeputy();
  const withCoalition = votes => ({ ...state,
    parliament: { ...state.parliament, group: "renewal",
      seats: { renewal: 90, civic: votes - 90, regions: 80, social: 160 - votes, independent: 0 },
      formation: { groups: ["renewal", "regions", "civic"], contender: 0, complete: false, coalition: ["renewal", "civic"] } } });
  assert.equal(applyPolitics(life, withCoalition(120), "cabinet.submit", undefined, 1), null);
  const cabinet = chosen(life, withCoalition(121), "cabinet.submit");
  assert.equal(cabinet.executive.role, "premier");
  assert.equal(cabinet.mandate.role, "deputy");
  assert.ok(!active(life, cabinet, "assembly.hearing"));
  assert.ok(active(life, cabinet, "executive.answer"));
  assert.ok(commerceRestricted({ ...life, premium: { politics: cabinet } }));
  const restored = chosen(life, cabinet, "executive.resign");
  assert.equal(restored.executive, undefined);
  assert.ok(active(life, restored, "assembly.hearing"));
});

test("a vice president succeeds for the remaining term and eligibility returns after a full residence window", () => {
  const life = lifeAt(47);
  const state = chosen(life, undefined, "community");
  const vp = { ...state, presidentVacant: true, mandate: { role: "vicePresident", from: 45, until: 50 }, viceTerms: 1 };
  const president = chosen(life, vp, "vice.succeed");
  assert.equal(president.mandate.role, "president");
  assert.equal(president.mandate.until, 50);
  assert.equal(president.viceTerms, 1);
  const expired = closePolitics({ ...life, age: 49 }, president, false);
  assert.equal(expired.state.mandate, undefined);
  assert.ok(expired.events.some(event => event.id === "term-end"));
  assert.ok(!active(life, { ...state, returned: 43 }, "candidate.president"));
  assert.ok(active(life, { ...state, returned: 42 }, "candidate.president"));
});

test("an ambassador posting confirms after agrément and annual compensation stops on dismissal", () => {
  const life = lifeAt(45);
  let state = chosen(life, undefined, "community");
  state = chosen(life, { ...state, diplomaticRank: 4, integrity: 100 }, "diplomacy.propose.vienna");
  assert.equal(applyPolitics(life, state, "diplomacy.agrément", undefined, 1), null);
  let appointed;
  for (let seed = 1; seed < 100; seed++) {
    appointed = chosen(lifeAt(46, seed), state, "diplomacy.agrément");
    if (appointed.executive) break;
  }
  assert.equal(appointed.executive.role, "ambassador");
  assert.equal(appointed.mission, "vienna");
  assert.equal(chosen(lifeAt(47), appointed, "executive.resign").returned, 47);
  assert.ok(closePolitics(lifeAt(47), appointed, false).cashDelta > 0);
  assert.equal(closePolitics(lifeAt(47), appointed, true).state.mission, undefined);
});

const v2 = (life, state, id) => chosen(life, state, id, 2);
const enabled = (life, state, id) => active(life, state, id, 2);
const block = (life, state, id) => politicsView(life, state).actions.find(action => action.id === id)?.disabled?.en;

function v2Deputy(life = lifeAt(23), seats = { renewal: 90, civic: 51, regions: 60, social: 39, independent: 0 }) {
  return {
    ...v2(life, undefined, "community"), service: 2, support: 84, integrity: 92, approval: 70,
    mandate: { role: "deputy", from: 23, until: 27 },
    parliament: { from: 23, until: 27, group: "renewal", electedList: "renewal", seats,
      formation: { groups: ["renewal", "regions", "civic"], contender: 0, complete: false, coalition: ["renewal", "civic"] } },
  };
}

test("a paid council win awaits incompatible employment and blocks work through the term", () => {
  const started = startCareerLife(lifeAt(25));
  const work = { ...started.path.work, job: { job: "tryavna-workshop", city: "tryavna", gross: 180_000,
    hours: 8, monthsLeft: null, tenure: 24, performance: 75, startedAt: 23 } };
  const working = { ...started, path: { ...started.path, work } };
  const candidate = v2(working, undefined, "candidate.council");
  const ready = { ...candidate, support: 100, publicTrust: 100, integrity: 100,
    campaign: { ...candidate.campaign, registered: true, meetings: 10, funded: 500_000 } };

  assert.ok(workView(working, work).vacancies.length > 0);
  const elected = v2(working, ready, "vote");
  assert.equal(elected.mandate, undefined);
  assert.equal(elected.officeOffer.role, "council");
  assert.equal(elected.officeOffer.settlement.work, "end");
  assert.equal(applyPolitics(working, elected, "office.confirm", undefined, 2), null);
  const compatible = { ...working, path: { ...working.path, work: { ...work, job: null } } };
  const confirmed = v2(compatible, elected, "office.confirm");
  const incoming = { ...compatible, premium: { politics: confirmed } };
  assert.ok(politicalEmploymentBlock(incoming));
  assert.equal(workView(incoming, incoming.path.work).vacancies.length, 0);
  const overlap = { ...working, age: confirmed.mandate.from, premium: incoming.premium };
  assert.equal(employmentIncome(overlap, work).wage, 0);
  assert.deepEqual(closeEmploymentYear(overlap, work).work.job, work.job);
  const after = { ...overlap, age: confirmed.mandate.until };
  assert.equal(politicalEmploymentBlock(after), undefined);
  assert.ok(workView(after, after.path.work).vacancies.length > 0);

  const old = { ...working, politicalOffice: undefined };
  assert.equal(v2(old, ready, "vote").mandate.role, "council");
});

test("candidacy checks role-specific citizenship, age, residence, and a late move at election", () => {
  const base = { age: 40, citizenship: "bulgarian-born", localMonths: 6, countryMonths: 60, abroad: false };
  assert.equal(candidacyBlock("president", base), undefined);
  assert.match(candidacyBlock("president", { ...base, age: 39 }).en, /40/);
  assert.match(candidacyBlock("president", { ...base, citizenship: "bulgarian" }).en, /by birth/);
  assert.match(candidacyBlock("vicePresident", { ...base, citizenship: "dual-born" }).en, /another citizenship/);
  assert.match(candidacyBlock("deputy", { ...base, citizenship: "dual", countryMonths: 17 }).en, /18 months/);
  assert.equal(candidacyBlock("deputy", { ...base, citizenship: "dual", countryMonths: 18 }), undefined);
  assert.equal(candidacyBlock("council", { ...base, citizenship: "eu", euResidence: true }), undefined);
  assert.match(candidacyBlock("mayor", { ...base, citizenship: "eu", euResidence: true }).en, /Bulgarian citizens/);
  assert.match(candidacyBlock("council", { ...base, localMonths: 5 }).en, /six months/);
  const life = lifeAt(21);
  let state = v2(life, undefined, "candidate.mayor");
  state = v2(life, state, "campaign.register");
  state = v2(life, state, "canvass");
  const relocated = { ...life, city: "sofia", history: [{ age: 21, movedTo: "sofia" }] };
  assert.match(block(relocated, state, "vote"), /previous municipality/);
  assert.match(block(relocated, { ...state, campaign: undefined }, "candidate.mayor"), /six months/);
  assert.match(block(lifeAt(47), { ...state, campaign: undefined, civic: { returnedFromPrivateAbroad: 43 } },
    "candidate.president"), /Five years/);
  assert.ok(enabled(lifeAt(47), { ...state, campaign: undefined, returned: 43 }, "candidate.president"));
});

test("4.00% party and 10-member boundaries feed the playable legislature", () => {
  assert.equal(partyQualifies(399), false);
  assert.equal(partyQualifies(400), true);
  assert.equal(groupQualifies(9), false);
  assert.equal(groupQualifies(10), true);
  assert.deepEqual(chamberVote(120, 120), { quorum: false, required: 61, passed: false });
  assert.deepEqual(chamberVote(121, 60), { quorum: true, required: 61, passed: false });
  assert.deepEqual(chamberVote(121, 61), { quorum: true, required: 61, passed: true });
  for (const boundary of [399, 400]) {
    const seed = Array.from({length: 5000}, (_, index) => index + 1).find(value => {
      const life = lifeAt(22, value);
      return Math.round((.002 + 7 / 330 + .008 + pathRoll(life, "premium.politics.share.renewal") * .05) * 10_000) === boundary;
    });
    assert.ok(seed);
    const life = lifeAt(22, seed);
    let state = v2(life, undefined, "candidate.deputy");
    state = v2(life, state, "issue." + (state.campaign.issue === "culture" ? "education" : "culture"));
    state = v2(life, state, "canvass");
    state = v2(life, { ...state, support: 15, integrity: 100, publicTrust: 100 }, "campaign.register");
    const election = applyPolitics(life, state, "vote");
    if (boundary === 399) assert.match(election.text.en, /3\.99%.*4%/);
    else assert.doesNotMatch(election.text.en, /4% threshold/);
  }
});

test("committee amendments and group positions change the real floor result", () => {
  let found = false;
  for (let seed = 1; seed <= 30 && !found; seed++) {
    const life = lifeAt(23, seed);
    const start = { ...v2Deputy(life), assemblyRole: "group", assemblySponsor: "renewal" };
    const bill = v2(life, start, "assembly.bill.transport");
    const rejected = v2(life, v2(life, bill, "assembly.party.oppose"), "assembly.bill.report");
    let amended = v2(life, bill, "assembly.bill.amend");
    amended = v2(life, v2(life, amended, "assembly.party.support"), "assembly.bill.report");
    const negative = applyPolitics(life, rejected, "assembly.vote.for");
    const positive = applyPolitics(life, amended, "assembly.vote.for");
    found = /passed/.test(positive.text.en) && /rejected/.test(negative.text.en);
    if (found) assert.deepEqual(positive.state.programs, ["transport"]);
  }
  assert.ok(found);
});

test("dissolving a ten-person group clears dependent offices and preserves the Speaker", () => {
  const life = lifeAt(23);
  const start = v2Deputy(life, { renewal: 10, civic: 100, regions: 80, social: 50, independent: 0 });
  const lost = v2(life, { ...start, assemblyRole: "deputySpeaker", assemblySponsor: "renewal" }, "assembly.leave-group");
  assert.equal(lost.parliament.group, "independent");
  assert.equal(lost.parliament.seats.independent, 10);
  assert.equal(lost.assemblyRole, undefined);
  assert.equal(lost.mandate.role, "deputy");
  const speaker = v2(life, { ...start, assemblyRole: "speaker" }, "assembly.leave-group");
  assert.equal(speaker.assemblyRole, "speaker");
  assert.ok(enabled(life, speaker, "assembly.chair.session"));
  assert.match(block(life, speaker, "assembly.nominate.group"), /active parliamentary group/);
  const seed = Array.from({ length: 100 }, (_, index) => index + 1).find(seed =>
    pathRoll(lifeAt(23, seed), "premium.politics.group-resignation.renewal") < .12);
  assert.equal(closePolitics(lifeAt(23, seed), start, false).state.parliament.seats.renewal, 0);
});

test("coalition withdrawal and budget failure reduce support and a lost vote returns the deputy", () => {
  const life = lifeAt(23);
  const start = v2Deputy(life);
  const government = v2(life, start, "cabinet.submit");
  assert.equal(government.executive.role, "premier");
  assert.equal(government.parliament.replacement.group, "renewal");
  assert.equal(enabled(life, government, "assembly.hearing"), false);
  const shrunk = v2(life, government, "executive.partner.civic");
  assert.equal(shrunk.cabinetSupport.seats, 90);
  const powerless = { ...shrunk, approval: 10, cabinetSupport: { ...shrunk.cabinetSupport, seats: 10 } };
  const rejected = v2(life, powerless, "executive.budget");
  assert.equal(rejected.cabinetSupport.budget, "rejected");
  assert.equal(rejected.cabinetSupport.seats, 0);
  const fallen = v2(life, rejected, "executive.no-confidence");
  assert.equal(fallen.executive, undefined);
  assert.equal(fallen.parliament.replacement, undefined);
  assert.ok(enabled(life, fallen, "assembly.hearing"));
});

test("joint tickets verify both identities, run off at exactly 50% turnout, and carry the original succession term", () => {
  assert.equal(presidentialFirstRound(5000, [5600, 2500, 1900]).winner, undefined);
  assert.deepEqual(presidentialFirstRound(5000, [5600, 2500, 1900]).finalists, [0, 1]);
  assert.equal(presidentialFirstRound(5001, [5600, 2500, 1900]).winner, 0);
  assert.deepEqual(presidentialFirstRound(6100, [1900, 4100, 4000]).finalists, [1, 2]);
  const seed = Array.from({ length: 20_000 }, (_, index) => index + 1).find(seed =>
    Math.round((42 + pathRoll(lifeAt(40, seed), "premium.politics.turnout") * 23) * 100) === 5000);
  assert.ok(seed);
  const life = lifeAt(40, seed);
  const start = { ...v2(life, undefined, "community"), support: 100, integrity: 100, publicTrust: 100 };
  let state = v2(life, start, "candidate.vicePresident");
  assert.match(block(life, state, "partner.miro"), /40/);
  assert.match(block(life, state, "partner.diana"), /another citizenship/);
  assert.match(block(life, state, "campaign.register"), /running mate/);
  state = v2(life, v2(life, state, "partner.rada"), "campaign.register");
  state = v2(life, state, "canvass");
  const first = applyPolitics(life, state, "vote");
  assert.match(first.text.en, /50\.00% turnout/);
  assert.equal(first.state.mandate, undefined);
  assert.ok(first.state.campaign.runoff > 5000);
  const won = v2(life, first.state, "runoff.vote");
  assert.equal(won.mandate.role, "vicePresident");
  assert.equal(won.mandate.until, 46);
  const vacancy = settlePoliticsContactDeath(lifeAt(42), { ...won, ticketContact: "friend" }, "friend");
  const succeeded = v2(lifeAt(42), vacancy, "vice.succeed");
  assert.equal(succeeded.mandate.role, "president");
  assert.equal(succeeded.mandate.until, 46);
  assert.equal(succeeded.viceTerms, 1);
});

test("diplomatic refusals vary, external nominees need no rank, and the household has real costs", () => {
  const prepared = startCareerLife(newLife(1));
  const graduate = (age, seed) => ({ ...prepared, age, seed, cash: 1_000_000, lifeSystems: { ...prepared.lifeSystems,
    family: { ...prepared.lifeSystems.family, partner: "friend" } }, path: { ...prepared.path, university: { ...prepared.path.university,
      degrees: [{ program: "law", field: "law", city: "sofia", mark: 5, age: 27 }] } } });
  const seed = Array.from({ length: 100 }, (_, index) => index + 1).find(seed =>
    pathRoll(graduate(46, seed), "premium.politics.diplomat-quota.vienna") < .2);
  const life = graduate(46, seed);
  const external = { ...v2(life, undefined, "community"), diplomaticRank: 0, integrity: 86, publicTrust: 80, results: 3 };
  const nominated = v2(life, external, "diplomacy.propose.vienna");
  assert.equal(nominated.diplomaticRank, 0);
  assert.equal(enabled(life, nominated, "diplomacy.agrément"), false);
  const next = (accept) => Array.from({ length: 100 }, (_, index) => index + 1).map(seed => graduate(47, seed))
    .find(life => (pathRoll(life, "premium.politics.agrement.vienna") < .35 + .0018 * 86) === accept);
  const rejected = v2(next(false), nominated, "diplomacy.agrément");
  assert.equal(rejected.rejectedMission, "vienna");
  assert.equal(enabled(next(false), rejected, "diplomacy.propose.vienna"), false);
  assert.ok(enabled(next(false), rejected, "diplomacy.project"));
  const acceptedLife = next(true);
  const accepted = v2(acceptedLife, nominated, "diplomacy.agrément");
  assert.equal(accepted.mission, "vienna");
  assert.deepEqual(politicsAgenda(acceptedLife, accepted)[0].participants, ["friend"]);
  const together = applyPolitics(acceptedLife, accepted, "diplomacy.family.together");
  assert.equal(together.cashDelta, -250_000);
  const visits = v2(acceptedLife, accepted, "diplomacy.family.visits");
  assert.equal(closePolitics(acceptedLife, together.state, false).cashDelta - closePolitics(acceptedLife, visits, false).cashDelta, 80_000);
});

test("the engine purchase gate and v2 election survive normal command replay", () => {
  let life = startCareerLife(newProfileLife({ seed: 783128, city: "sofia", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Неда Николова", talent: "none", vip: true, wealthy: true, disposition: null } }));
  for (let steps = 0; life.age < 22 && steps < 25; steps++) life = playYear(life);
  assert.equal(life.age, 22);
  assert.equal(doPremiumAction(life, "politics", "community", []), life);
  assert.equal(doPremiumAction(life, "politics", "community", ["politics"], undefined, 21), life);
  const run = id => {
    const next = doPremiumAction(life, "politics", id, ["politics"]);
    assert.notEqual(next, life, id);
    life = next;
  };
  run("candidate.deputy");
  run("nominate.independent");
  assert.equal(doPremiumAction(life, "politics", "campaign.register", ["politics"]), life);
  run("campaign.signatures");
  run("campaign.register");
  run("canvass");
  run("vote");
  assert.equal(life.premium.politics.rules, 2);
  assert.equal(life.commands.at(-1).rules, 2);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
  const legacySave = JSON.parse(encodeSave(life));
  legacySave.commands = legacySave.commands.filter(command => command.kind !== "premium" || !["campaign.register", "campaign.signatures"].includes(command.id))
    .map(command => command.kind === "premium" ? { ...command, rules: 1 } : command);
  const legacy = decodeSave(JSON.stringify(legacySave));
  assert.ok(legacy);
  assert.equal(legacy.premium.politics.rules, undefined);
  const migrated = doPremiumAction(legacy, "politics", "community", ["politics"]);
  assert.equal(migrated.premium.politics.rules, 2);
  assert.deepEqual(decodeSave(encodeSave(migrated)), migrated);
});

test("the office confirmation resolves all three live conflicts and honors refusal", () => {
  const owned = ["politics", "rentals", "actor", "creator"];
  const start = startCareerLife(newProfileLife({ seed: 783128, city: "sofia", presentation: "female", avatar: defaultAvatar,
    profile: { name: "Неда Николова", talent: "none", vip: true, wealthy: true, disposition: null } }));
  let life = { ...start, age: 23, cash: 25_000_000 };
  const run = (from, pack, id) => {
    const next = doPremiumAction(from, pack, id, owned);
    assert.notEqual(next, from, pack + "/" + id);
    return next;
  };
  life = run(life, "creator", "open.short");
  life = run(life, "rentals", "rentals.buy.tryavna.cash");
  life = run(life, "actor", "train.stage");
  const film = { id: "festival-23", title: { bg: "Фестивален филм", en: "Festival film" }, medium: "screen", role: 2,
    director: { bg: "Димитър Лаков", en: "Dimitar Lakov" }, partner: { bg: "Ирина Данева", en: "Irina Daneva" },
    years: 2, fee: 200_000, due: 24, started: 23, quality: 55, press: 0, rights: true, changedDates: false };
  life = { ...life, premium: { ...life.premium, politics: v2Deputy(life),
    creator: { ...life.premium.creator, deals: [{ brand: "local", category: "lifestyle", gross: 60_000, exclusivity: 1 }] },
    actor: { ...life.premium.actor, contract: film } } };
  const offer = run(life, "politics", "cabinet.submit");
  assert.equal(offer.premium.politics.executive, undefined);
  assert.equal(offer.premium.actor.contract.due, 24);
  assert.equal(offer.premium.rentals.properties[0].managed, undefined);
  assert.equal(offer.premium.creator.deals.length, 1);
  const declined = run(offer, "politics", "office.decline");
  assert.equal(declined.premium.politics.executive, undefined);
  assert.equal(declined.premium.creator.deals.length, 1);
  const accepted = run(offer, "politics", "office.confirm");
  assert.equal(accepted.premium.politics.executive.role, "premier");
  assert.equal(accepted.premium.actor.contract, undefined);
  assert.equal(accepted.premium.rentals.properties[0].managed, true);
  assert.equal(accepted.premium.creator.deals.length, 0);
  assert.equal(doPremiumAction(accepted, "politics", "office.confirm", owned), accepted);
});

test("influencer trust earns a list invitation and leaves the election outcome independent", () => {
  const life = lifeAt(22);
  const creator = { audience: { core: 5000, casual: 6000, new: 2400 }, publishedYears: 3, trust: 72 };
  const platform = { ...life, premium: { creator } };
  assert.ok(enabled(platform, undefined, "candidate.creator-invite"));
  const direct = v2(platform, undefined, "candidate.creator-invite");
  assert.equal(direct.campaign.invited, true);
  assert.equal(direct.mandate, undefined);
  assert.equal(enabled(platform, direct, "vote"), false);
  assert.equal(enabled({ ...platform, premium: { creator: { ...creator, trust: 62 } } }, undefined, "candidate.creator-invite"), false);
});
