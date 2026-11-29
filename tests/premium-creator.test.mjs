import assert from "node:assert/strict";
import test from "node:test";
import { startingStats } from "../src/lifeStats.ts";
import { applyCreator, closeCreator, creatorAgenda, creatorRank, creatorReach, creatorUnderBoycott, creatorView,
  settleCreatorOffice } from "../src/premiumCreator.ts";
import { applyCreator as legacyApply, closeCreator as legacyClose } from "../src/premiumCreatorLegacy.ts";

const at = (age, seed = 77) => ({ age, seed, city: "tryavna", stats: { ...startingStats(), health: 88, brains: 12 },
  finished: false, path: null, cash: 100_000 });

function act(life, state, id, input) {
  const update = applyCreator(life, state, id, input);
  assert.ok(update, id);
  return update;
}

test("creator thresholds and yearly action limits are enforced in the simulation", () => {
  assert.equal(applyCreator(at(13), undefined, "open.short"), null);
  const underage = at(17);
  let state = act(underage, undefined, "open.short").state;
  state = { ...state, audience: { core: 3000, casual: 3000, new: 1000 } };
  assert.equal(applyCreator(underage, state, "sponsor.sign.local"), null);
  const first = act(underage, state, "post.comedy", "  Какво става в блока?  ");
  assert.deepEqual(first, act(underage, state, "post.comedy", "Какво става в блока?"));
  assert.equal(first.state.last.title.bg, "Какво става в блока?");
  assert.ok(first.state.last.views);
  for (let i = 0; i < 4; i++) state = act(underage, state, "post.comedy").state;
  assert.equal(applyCreator(underage, state, "post.story"), null);
});

test("legacy creator replay retains its exact old tier progression and annual projection", () => {
  const first = at(14);
  let state = applyCreator(first, undefined, "open.short", undefined, 1).state;
  assert.deepEqual(state, legacyApply(first, undefined, "open.short").state);
  const historicalPost = applyCreator(first, state, "post.comedy", undefined, 1).state;
  assert.deepEqual(
    [historicalPost.last.views, historicalPost.last.gained, historicalPost.last.lost, historicalPost.trust, historicalPost.engagement],
    [1388, 158, 0, 61, 37],
  );
  assert.deepEqual(historicalPost.audience, { core: 48, casual: 64, new: 46 });
  const visited = new Set();
  for (let age = 14; age < 55; age++) {
    const life = at(age);
    for (let i = 0; i < 4; i++) {
      const next = applyCreator(life, state, "post.comedy", undefined, 1);
      assert.deepEqual(next, legacyApply(life, state, "post.comedy"));
      state = next.state;
    }
    visited.add(creatorRank(state));
    const closed = closeCreator(life, state, false, 1);
    assert.deepEqual(closed, legacyClose(life, state, false));
    state = closed.state;
  }
  for (const rank of ["nano", "micro", "macro", "star"]) assert.ok(visited.has(rank), rank);
  assert.ok(creatorReach(state) <= 2_400_000);
  assert.equal(state.expansion, undefined);
  assert.ok(creatorView(at(55), state, 2).actions.some(action => action.id === "goal.loyalty"));
});

test("a serialized rules 1 channel restores before its first rules 2 purchase-backed choice", async () => {
  const { decodeSave, doPremiumAction, encodeSave, newLife, playYear, startCareerLife } = await import("../src/engine.ts");
  let runner = startCareerLife(newLife(77, null, "sofia"));
  for (let age = 0; age < 14; age++) {
    const next = playYear(runner);
    assert.notEqual(next, runner);
    runner = next;
  }
  assert.equal(runner.age, 14);
  const payload = JSON.parse(encodeSave(runner));
  payload.commands.push({ age: 14, kind: "premium", rules: 1, pack: "creator", id: "open.short" });
  payload.commands.push({ age: 14, kind: "premium", rules: 1, pack: "creator", id: "post.comedy", input: "Първа публикация" });
  const restored = decodeSave(JSON.stringify(payload));
  assert.ok(restored);
  assert.equal(restored.premium.creator.last.title.bg, "Първа публикация");
  assert.equal(restored.premium.creator.expansion, undefined);
  assert.equal(restored.premium.rules?.creator ?? 1, 1);
  const upgraded = doPremiumAction(restored, "creator", "goal.loyalty", ["creator"]);
  assert.notEqual(upgraded, restored);
  assert.equal(upgraded.premium.creator.last.title.bg, "Първа публикация");
  assert.equal(upgraded.premium.creator.expansion.goal, "loyalty");
  assert.equal(upgraded.commands.at(-1).rules, 2);
  const next = playYear(upgraded);
  assert.deepEqual(decodeSave(encodeSave(next)), next);
});

test("a broad audience reaches every tier by varying formats of content across real seasons", () => {
  const start = 18;
  const topics = ["everyday", "culture", "fashion", "curiosities", "sport"];
  const preferred = ["post.comedy", "post.story", "post.guide", "post.guide", "post.guide"];
  let state = act(at(start), undefined, "open.short").state;
  const ranks = new Set([creatorRank(state)]);
  for (let age = start; age < 32; age++) {
    const life = at(age);
    const index = (age - start) % topics.length;
    const topic = topics[index];
    if (topic !== state.topic) state = act(life, state, "topic." + topic).state;
    state = act(life, state, "community.reply").state;
    for (const id of [preferred[index], "post.guide", "post.story", "calendar.event"]) state = act(life, state, id).state;
    ranks.add(creatorRank(state));
    state = closeCreator(life, state, false).state;
  }
  assert.deepEqual([...ranks], ["new", "nano", "micro", "macro", "star"]);
  assert.ok(creatorReach(state) >= 250_000);
  assert.ok(creatorView(at(32), state).facts.some(fact => fact.en.includes("highest tier")));
});

test("following a fictional star does not automatically lead to a follow-back or collaboration", () => {
  const life = at(24);
  let state = act(life, undefined, "open.long").state;
  state = act(life, state, "topic.fashion").state;
  state = act(life, state, "follow.alex").state;
  assert.deepEqual(state.following, ["alex"]);
  assert.deepEqual(state.followers, []);
  assert.equal(applyCreator(life, state, "follow.alex"), null);
  assert.equal(applyCreator(life, state, "collab.alex"), null);
  state = { ...state, audience: { core: 700, casual: 750, new: 500 } };
  state = act(life, state, "community.reply").state;
  state = closeCreator(life, state, false).state;
  const nextYear = at(25);
  state = act(nextYear, state, "community.reply").state;
  state = act(nextYear, state, "post.guide").state;
  assert.ok(state.followers.includes("alex"));
  const invitation = act(nextYear, state, "collab.alex").state;
  assert.equal(invitation.expansion.collaborations.alex.stage, "pending");
  assert.equal(invitation.year.posts, state.year.posts);
  assert.equal(applyCreator(nextYear, invitation, "collab.publish.alex"), null);
  const offer = act(nextYear, invitation, "collab.answer.alex").state;
  assert.equal(offer.expansion.collaborations.alex.stage, "offered");
  const agreement = act(nextYear, offer, "collab.sign.alex").state;
  assert.equal(agreement.expansion.collaborations.alex.stage, "signed");
  assert.equal(agreement.year.posts, state.year.posts);
  const archived = closeCreator(nextYear, agreement, false).state;
  const released = act(at(26), archived, "collab.publish.alex").state;
  assert.equal(released.expansion.collaborations.alex.stage, "released");
  assert.equal(released.year.collab, true);
  assert.equal(applyCreator(at(26), released, "collab.publish.alex"), null);
});

test("an NPC can initiate following, then leave and block collaboration during a boycott", () => {
  let scene;
  for (let seed = 1; seed < 50 && !scene; seed++) {
    const life = at(28, seed);
    const state = { ...act(life, undefined, "open.short").state, trust: 80, audience: { core: 4500, casual: 6500, new: 5000 } };
    const { state: posted } = act(life, state, "post.comedy");
    if (posted.followers.length) scene = { life, posted };
  }
  assert.ok(scene);
  const { life, posted } = scene;
  const npc = posted.followers[0];
  assert.ok(!posted.following.includes(npc));
  const reciprocal = act(life, posted, "follow." + npc).state;
  assert.ok(reciprocal.following.includes(npc));
  assert.equal(applyCreator(life, reciprocal, "follow." + npc), null);
  const restricted = { ...reciprocal, crisis: { age: life.age, kind: "claim", pressure: 90, stage: "paused" } };
  assert.equal(applyCreator(life, restricted, "collab." + npc), null);
  const close = closeCreator(life, restricted, false);
  assert.ok(!close.state.followers.includes(npc));
  assert.ok(close.events.some(event => event.id === "unfollow"));
});

test("paid disclosure pays once, carries category exclusivity, and blocks political conflicts", () => {
  const life = at(30);
  const opened = act(life, undefined, "open.long").state;
  const state = { ...opened, trust: 75, audience: { core: 6500, casual: 10000, new: 4500 } };
  const deal = act(life, state, "sponsor.sign.review").state;
  const politics = { ...life, path: { work: { job: { special: { kind: "politics", office: "premier" } } } } };
  assert.equal(applyCreator(politics, deal, "sponsor.publish"), null);

  assert.ok(applyCreator(politics, state, "post.story"));
  const paid = act(life, deal, "sponsor.publish");
  assert.equal(paid.cashDelta, Math.floor(deal.deals[0].gross * .82));
  assert.equal(applyCreator(life, paid.state, "sponsor.publish"), null);
  assert.equal(paid.state.earnings.length, 1);
  const next = closeCreator(life, paid.state, false).state;
  assert.equal(applyCreator(at(31), next, "sponsor.sign.festival"), null);
  const conflict = creatorView(at(31), next).actions.find(action => action.id === "sponsor.sign.festival");
  assert.match(conflict.disabled.bg, /Медии и култура.+Буква и кадър.+31 г.+Пропусната оферта/u);
  assert.ok(act(at(31), next, "sponsor.decline.festival"));
  assert.ok(applyCreator(at(32), next, "sponsor.sign.festival"));
  const renegotiated = act(life, deal, "sponsor.negotiate").state;
  assert.equal(renegotiated.deals[0].exclusivity, 0);
  assert.ok(renegotiated.deals[0].gross < deal.deals[0].gross);
});


test("criticism can lose followers and bring a boycott, then a correction can earn trust back", () => {
  let candidate;
  for (let seed = 1; seed < 50 && !candidate; seed++) {
    const life = at(29, seed);
    const open = act(life, undefined, "open.community").state;
    let state = { ...open, trust: 92, audience: { core: 12000, casual: 27000, new: 15000 } };
    for (let i = 0; i < 4 && !creatorUnderBoycott(state); i++) state = act(life, state, "post.critique").state;
    if (creatorUnderBoycott(state)) candidate = { life, state };
  }
  assert.ok(candidate);
  const { life, state } = candidate;
  assert.ok(state.last.lost > 0);
  assert.ok(creatorReach(state) < 54_000);
  assert.equal(applyCreator(life, state, "sponsor.sign.local"), null);
  const response = act(life, state, "crisis.correct").state;
  assert.ok(response.trust >= state.trust);
  assert.equal(applyCreator(life, response, "crisis.correct"), null);
  const year = closeCreator(life, response, false).state;
  assert.equal(creatorUnderBoycott(year), false);
  assert.ok(applyCreator(at(30), year, "sponsor.sign.local"));
});

test("advertising is recorded once at year-end and receipts remain visible", () => {
  const life = at(30);
  const state = act(life, undefined, "open.long").state;
  const ready = { ...state, audience: { core: 1200, casual: 800, new: 300 }, year: { ...state.year, views: 8_000 } };
  const enabled = act(life, ready, "ads.enable").state;
  const close = closeCreator(life, enabled, false);
  assert.equal(close.cashDelta, 1640);
  assert.equal(close.state.earnings[0].source, "advertising");
  assert.equal(closeCreator(life, close.state, false).cashDelta, undefined);
  assert.equal(closeCreator(life, enabled, true).cashDelta, undefined);
  assert.equal(close.state.year.views, 0);
});

test("recent premium projects feed creator posts without making a second pack mandatory", () => {
  const life = at(28);
  const state = act(life, undefined, "open.short").state;
  assert.equal(applyCreator(life, state, "post.release.actor"), null);
  const credit = { projectId: "studio", year: 27, medium: "screen", title: { bg: "Тиха сцена", en: "A quiet scene" } };
  const work = { id: "book", stage: "published", releaseAge: 28, title: "Листове" };
  const cross = { ...life, premium: { actor: { credits: [credit] }, writer: { works: [work] } } };
  const view = creatorView(cross, state);
  assert.ok(view.actions.some(action => action.id === "post.release.writer"));
  assert.ok(view.actions.some(action => action.id === "post.release.actor"));
  const shared = act(cross, state, "post.release.actor").state;
  assert.equal(shared.last.title.bg, "Тиха сцена");
  assert.deepEqual(shared.releasePromotions, [{ projectId: "studio", age: 28, views: shared.last.views }]);
  const paid = act(cross, state, "post.release.promote.writer");
  const organic = act(cross, state, "post.release.writer");
  assert.ok(paid.state.last.views > organic.state.last.views);
  assert.equal(paid.state.releasePromotions[0].projectId, "book");
  assert.equal(paid.cashDelta, -18_000);
  assert.equal(applyCreator({ ...cross, cash: 100 }, state, "post.release.promote.writer"), null);
  const withContract = { ...cross, premium: { ...cross.premium,
    actor: { credits: [credit], contract: { id: "unreleased", due: 28, title: { bg: "Предстояща премиера", en: "Coming soon" } } } } };
  const promoted = act(withContract, state, "post.release.promote.preview");
  assert.equal(promoted.cashDelta, -18_000);
  assert.equal(promoted.state.releasePromotions[0].projectId, "unreleased");
  assert.equal(act(withContract, state, "post.release.actor").state.releasePromotions[0].projectId, "studio");
  assert.equal(applyCreator(withContract, state, "post.release.commission.preview"), null);
  const licensedBook = { ...work, licenses: [{ projectId: "unreleased", age: 28, until: 32, format: "screen" }] };
  const licensed = { ...withContract, premium: { ...withContract.premium, writer: { works: [licensedBook] } } };
  const commission = act(licensed, state, "post.release.commission.preview");
  assert.equal(commission.cashDelta, 36_900);
  assert.equal(commission.state.earnings.at(-1).source, "project-commission");
  assert.equal(commission.state.releasePromotions.at(-1).projectId, "unreleased");
  const commissionedBook = act(licensed, state, "post.release.commission.writer").state;
  const nextSeason = closeCreator(licensed, commissionedBook, false).state;
  assert.equal(applyCreator({ ...licensed, age: 29 }, nextSeason, "post.release.commission.writer"), null);
  assert.equal(applyCreator(cross, shared, "post.release.writer"), null);
  assert.ok(applyCreator(life, state, "post.story"));
});

test("short, long, and community channels diverge while a modest niche pays membership income", () => {
  const first = at(21);
  const sample = id => act(first, act(first, undefined, "open." + id).state, "post.comedy").state;
  const short = sample("short");
  const long = sample("long");
  const community = sample("community");
  assert.ok(short.last.views > long.last.views && long.last.views > community.last.views);
  assert.ok(community.audience.core / creatorReach(community) > long.audience.core / creatorReach(long));
  assert.ok(long.audience.core / creatorReach(long) > short.audience.core / creatorReach(short));
  let niche = act(first, act(first, undefined, "open.community").state, "goal.loyalty").state;
  assert.match(creatorView(first, niche).facts.at(-1).en, /sustainable niche requires/i);
  assert.equal(applyCreator(first, niche, "membership.enable"), null);
  let opened;
  for (let age = 21; age <= 28 && !opened; age++) {
    const life = at(age);
    niche = act(life, niche, age % 2 === 0 ? "topic.everyday" : "topic.culture").state;
    for (const id of [age % 2 === 0 ? "post.comedy" : "post.story", "post.guide", "calendar.event"]) {
      niche = act(life, niche, id).state;
    }
    niche = act(life, niche, "community.reply").state;
    const membership = applyCreator(life, niche, "membership.enable");
    if (membership) opened = { life, state: membership.state };
    else niche = closeCreator(life, niche, false).state;
  }
  assert.ok(opened);
  assert.ok(creatorReach(opened.state) < 10_000);
  assert.ok(creatorView(opened.life, opened.state).facts.some(fact => fact.en.includes("Sustainable niche community")));
  const year = closeCreator(opened.life, opened.state, false);
  assert.ok(year.cashDelta > 0);
  assert.equal(year.state.earnings.at(-1).source, "membership");
  assert.equal(closeCreator(opened.life, year.state, false).cashDelta, undefined);
});

test("a publication can split audience groups and accounts for all subscriber changes", () => {
  let sample;
  for (let seed = 1; seed < 30 && !sample; seed++) {
    const life = at(22, seed);
    const state = { ...act(life, undefined, "open.short").state, trust: 75, audience: { core: 2000, casual: 4000, new: 6000 } };
    const update = act(life, state, "post.critique");
    if (update.state.expansion.reactions[0].mood === "enthusiastic") sample = { life, state, update };
  }
  assert.ok(sample);
  const result = sample.update.state;
  assert.deepEqual(result.expansion.reactions.map(row => row.mood), ["enthusiastic", "divided", "skeptical"]);
  assert.equal(result.expansion.reactions.reduce((sum, row) => sum + row.followersLost, 0), result.last.lost);
  assert.equal(creatorReach(result), creatorReach(sample.state) + result.last.gained - result.last.lost);
  const dashboard = creatorView(sample.life, result);
  for (const name of ["Core", "Regular", "New"]) assert.ok(dashboard.facts.some(fact => fact.en.startsWith(name + " · +")));
});

test("a sponsorship disclosure dispute records uncovered churn and pays a reduced correction exactly once", () => {
  const life = at(32);
  const initial = { ...act(life, undefined, "open.long").state, trust: 87, audience: { core: 4000, casual: 4000, new: 4000 } };
  const signed = act(life, initial, "sponsor.sign.local").state;
  const clear = act(life, signed, "sponsor.publish");
  const disputed = act(life, signed, "sponsor.publish.unclear");
  assert.equal(disputed.cashDelta, undefined);
  assert.ok(disputed.state.trust < clear.state.trust);
  assert.ok(disputed.state.last.lost > clear.state.last.lost);
  assert.equal(creatorReach(disputed.state), creatorReach(initial) + disputed.state.last.gained - disputed.state.last.lost);
  assert.ok(creatorAgenda(life, disputed.state).some(event => event.action === "sponsor.correct" && event.dueAge === 32));
  const remedy = act(life, disputed.state, "sponsor.correct");
  assert.ok(remedy.cashDelta > 0 && remedy.cashDelta < clear.cashDelta);
  assert.equal(applyCreator(life, remedy.state, "sponsor.correct"), null);
  assert.equal(remedy.state.earnings.length, 1);
});

test("political office can explicitly cancel an active campaign or hold it until it can resume", () => {
  const age = 29;
  const life = at(age);
  const state = { ...act(life, undefined, "open.short").state, audience: { core: 3000, casual: 3000, new: 1000 } };
  const signed = act(life, state, "sponsor.sign.local").state;
  assert.equal(settleCreatorOffice(signed, "cancel").deals.length, 0);
  const suspended = settleCreatorOffice(signed, "suspend");
  assert.equal(suspended.deals.length, 1);
  const office = { ...life, path: { work: { job: { special: { kind: "politics", office: "premier" } } } } };
  assert.equal(applyCreator(office, suspended, "sponsor.publish"), null);
  const held = closeCreator(office, suspended, false).state;
  assert.equal(held.deals.length, 1);
  assert.ok(act(at(age + 1), held, "sponsor.publish").cashDelta > 0);
  assert.equal(closeCreator({ ...office, age: age + 1 }, held, false).state.deals.length, 0);
});

test("local sessions rotate and a copyright claim has proof, cost, and the risk of a missed deadline", () => {
  const life = at(26, 19);
  const initial = act(life, undefined, "open.long").state;
  function slots(s) {
    return creatorAgenda(s, initial).filter(event => event.priority === "optional").map(event => event.title.en);
  }
  assert.equal(new Set(slots(life)).size, 3);
  assert.notDeepEqual(slots(life), slots({ ...life, age: 27 }));
  assert.notDeepEqual(creatorAgenda(life, initial), creatorAgenda({ ...life, city: "varna" }, initial));
  const guest = creatorAgenda(life, initial).find(event => event.action.startsWith("calendar.meet."));
  const met = act(life, initial, guest.action).state;
  assert.equal(met.rapport[guest.action.split(".").at(-1)], 2);
  assert.equal(applyCreator(life, met, guest.action), null);
  assert.ok(!creatorAgenda(life, met).some(event => event.id === guest.id));
  assert.ok(!creatorAgenda(life, act(life, initial, "calendar.event").state).some(event => event.action === "calendar.event"));
  function flagged(id) {
    for (let seed = 1; seed < 40; seed++) {
      const rolled = at(life.age, seed);
      const result = act(rolled, initial, id).state;
      if (result.expansion.claim) return { rolled, result };
    }
    assert.fail("No claim was found in the deterministic scenarios");
  }
  const original = flagged("post.remix.own");
  assert.equal(act(original.rolled, original.result, "copyright.appeal").state.expansion.claim, undefined);
  const disputed = flagged("post.remix.unverified");
  assert.equal(applyCreator(disputed.rolled, disputed.result, "copyright.appeal"), null);
  assert.equal(act(disputed.rolled, disputed.result, "copyright.license").cashDelta, -14_000);
  assert.equal(act(disputed.rolled, disputed.result, "copyright.replace").state.expansion.claim, undefined);
  assert.ok(creatorAgenda(disputed.rolled, disputed.result).some(event => event.dueAge === 27 && event.action === "copyright.replace"));
  const outstanding = closeCreator(disputed.rolled, disputed.result, false).state;
  assert.ok(outstanding.expansion.claim);
  const expired = closeCreator({ ...disputed.rolled, age: 27 }, outstanding, false);
  assert.equal(expired.state.expansion.claim, undefined);
  assert.ok(expired.events.some(event => event.id === "copyright-expired"));
  assert.ok(expired.state.trust < outstanding.trust);
});

test("same content loses reach across seasons and the forecast identifies the next level or the reason it fell", () => {
  const life = at(28);
  let state = { ...act(life, undefined, "open.short").state, publishedYears: 4, trust: 80, engagement: 55,
    audience: { core: 3400, casual: 3900, new: 2850 } };
  assert.equal(creatorRank(state), "micro");
  assert.ok(creatorView(life, state).facts.some(fact => /Still needed:.*followers/.test(fact.en)));
  for (let i = 0; i < 4; i++) state = act(life, state, "post.comedy").state;
  const next = at(29);
  const rollover = closeCreator(life, state, false).state;
  const repeated = act(next, rollover, "post.comedy").state;
  const rested = act(next, { ...rollover, expansion: { ...rollover.expansion, patterns: {} } }, "post.comedy").state;
  assert.ok(repeated.last.views < rested.last.views * .75);
  assert.match(repeated.last.reaction.en, /tired of repeated content/i);
  const precarious = { ...rollover, audience: { core: 140, casual: 300, new: 9560 }, engagement: 25 };
  assert.equal(creatorRank(precarious), "micro");
  const resent = act(next, precarious, "post.comedy").state;
  assert.notEqual(creatorRank(resent), "micro");
  assert.match(resent.expansion.rankChange.en, /Rank fell.*Requirement lost/);
});
