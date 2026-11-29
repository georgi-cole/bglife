import { strict as assert } from "node:assert";
import test from "node:test";
import { newLife } from "../src/engine.ts";
import { applyPolitics, closePolitics, commerceRestricted, politicsView } from "../src/premiumPolitics.ts";

const lifeAt = (age, seed = 1) => ({ ...newLife(seed), age, cash: 1_000_000, finished: false });
function chosen(life, state, id) {
  const result = applyPolitics(life, state, id);
  assert.ok(result, id + " should be available");
  return result.state;
}
function active(life, state, id) {
  return politicsView(life, state).actions.some(action => action.id === id && action.disabled === undefined);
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
  assert.equal(applyPolitics(youth, undefined, "candidate.deputy"), null);
  assert.equal(applyPolitics(lifeAt(39), undefined, "candidate.president"), null);
  const life = lifeAt(40);
  let state = chosen(life, undefined, "candidate.vicePresident");
  state = chosen(life, state, "canvass");
  assert.equal(applyPolitics(life, state, "vote"), null);
  state = chosen(life, { ...state, support: 90 }, "partner.rada");
  assert.equal(state.campaign.partner, "rada");
  assert.ok(active(life, state, "vote"));
  assert.equal(applyPolitics(life, state, "partner.rada"), null);
  assert.equal(applyPolitics(life, { ...state, campaign: undefined, viceTerms: 2 }, "candidate.vicePresident"), null);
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
  assert.equal(applyPolitics(life, withCoalition(120), "cabinet.submit"), null);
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
  assert.equal(applyPolitics(life, state, "diplomacy.agrément"), null);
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
