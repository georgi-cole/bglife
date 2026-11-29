import assert from "node:assert/strict";
import test from "node:test";
import { newLife } from "../src/engine.ts";
import { applyCreator, closeCreator, creatorRank, creatorReach, creatorUnderBoycott, creatorView } from "../src/premiumCreator.ts";

const at = (age, seed = 77) => ({ ...newLife(seed), age });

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

test("a creator can earn nano, micro, macro and star status by repeated well-matched posts", () => {
  let state = act(at(14), undefined, "open.short").state;
  const visited = new Set();
  for (let age = 14; age < 55; age++) {
    const life = at(age);
    for (let i = 0; i < 4; i++) state = act(life, state, "post.comedy").state;
    visited.add(creatorRank(state));
    state = closeCreator(life, state, false).state;
  }
  for (const rank of ["nano", "micro", "macro", "star"]) assert.ok(visited.has(rank), rank);
  assert.ok(creatorReach(state) <= 2_400_000);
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
  assert.ok(act(nextYear, state, "collab.alex").state.year.collab);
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
  assert.equal(applyCreator(cross, shared, "post.release.writer"), null);
  assert.ok(applyCreator(life, state, "post.story"));
});
