import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { newProfileLife, playYear, doLifeActivity, encodeSave, decodeSave, skipDecision } from "../src/engine.ts";
import { familyRoll } from "../src/fertilityModel.ts";
import { familyDramaPrompt } from "../src/familyDrama.ts";
import { familyDecision } from "../src/journalDecisions.ts";
import { ownedAssetDetails } from "../src/lifeAssets.ts";
import { settleFinances } from "../src/lifeEconomy.ts";
import { currentMarriage, partnerFinances, playerJointShare } from "../src/maritalFinances.ts";
import { policy } from "../src/pathPolicy.ts";
import { childCareBudget, maritalEqualization } from "../src/separation.ts";

function ageTo(s, age) {
  while (s.age < age && !s.finished) {
    const next = playYear(s);
    assert.ok(next.age > s.age, "birthday advances");
    s = next;
  }
  assert.equal(s.age, age);
  return s;
}

const born = seed => newProfileLife({ seed, city: "plovdiv", presentation: "female", avatar: defaultAvatar,
  profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null } });

function act(s, id) {
  const next = doLifeActivity(s, id);
  assert.notStrictEqual(next, s, id);
  return next;
}

function committed(seed = 108) {
  let s = ageTo(born(seed), 18);
  s = act(s, "family.dating-service");
  s = act(s, "family.time-together");
  return act(s, "family.commit");
}

function engaged(seed = 108) {
  return act(committed(seed), "family.engage");
}

const roundTrip = s => assert.deepEqual(decodeSave(encodeSave(s)), s);

test("a secret date can be disclosed, changes trust and survives a save", () => {
  const couple = committed();
  const affair = act(couple, "family.affair");
  assert.equal(familyDramaPrompt(affair), null);
  roundTrip(affair);
  const confessed = act(affair, "family.drama-confess");
  assert.equal(familyDecision(confessed).kind, "family");
  assert.equal(confessed.lifeSystems.family.bond, couple.lifeSystems.family.bond - 18);
  const delayed = skipDecision(confessed, familyDecision(confessed).id);
  assert.equal(familyDecision(delayed), null);
  assert.ok(act(delayed, "family.drama-counselling").lifeSystems.family.bond > confessed.lifeSystems.family.bond);
  roundTrip(delayed);
});

test("annual turns can reveal a hidden affair or a partner's infidelity", () => {
  const hiddenSeed = Array.from({ length: 100 }, (_, seed) => seed)
    .find(seed => familyRoll(seed, 19, "drama-discover-18") < .36);
  const discovered = ageTo(act(committed(hiddenSeed), "family.affair"), 19);
  assert.match(familyDramaPrompt(discovered).id, /your-affair/);
  roundTrip(discovered);

  const incomingSeed = Array.from({ length: 1000 }, (_, seed) => seed)
    .find(seed => familyRoll(seed, 20, "family-drama") < .012
      && familyRoll(seed, 19, "family-drama") >= .094);
  const incoming = ageTo(committed(incomingSeed), 20);
  assert.match(familyDramaPrompt(incoming).id, /their-affair/);
  roundTrip(incoming);
});

test("difficult breakups take several years to repair while a friendly split can restart immediately", () => {
  const couple = act(committed(), "family.engage");
  const amicable = act(couple, "family.separate-mutually");
  const started = act(amicable, "people.serviceMatch.rekindle");
  assert.equal(started.lifeSystems.family.stage, "dating");
  assert.equal(started.lifeSystems.family.formerPartners.length, 0);
  roundTrip(started);

  let split = act(couple, "family.separate");
  assert.strictEqual(doLifeActivity(split, "family.dating-service"), split);
  assert.strictEqual(doLifeActivity(split, "people.serviceMatch.rekindle"), split);
  for (let year = 0; year < 3; year++) {
    // Use fixed contact-free yearly steps if the chosen ex is still available.
    split = act(split, "people.serviceMatch.rebuild-trust");
    assert.strictEqual(doLifeActivity(split, "people.serviceMatch.rebuild-trust"), split);
    assert.strictEqual(doLifeActivity(split, "people.serviceMatch.rekindle"), split);
    split = ageTo(split, split.age + 1);
  }
  assert.equal(act(split, "people.serviceMatch.rekindle").lifeSystems.family.stage, "dating");
  roundTrip(split);
});

test("the three marital regimes distinguish same-year premarital purchases and joint money", () => {
  for (const [regime, otherShare] of [["community", .5], ["separation", 0], ["contract", .4]]) {
    let life = act(engaged(), "asset.buy.golf-vi");
    if (regime !== "community") life = act(life, "family.marriage-" + regime);
    life = act(life, "family.marry");
    assert.equal(currentMarriage(life).regime, regime);
    assert.equal(maritalEqualization(life), 0);
    life = act(life, "asset.buy.gold-chain");
    assert.equal(maritalEqualization(life), 0);
    life = act(life, "asset.buy.octavia-combi");
    const equity = ownedAssetDetails(life, "octavia-combi").value;
    assert.ok(Math.abs(maritalEqualization(life) - equity * otherShare) < 1);

    const earlierSavings = partnerFinances(life, "serviceMatch").savings;
    life = act(life, "family.joint-open");
    assert.equal(partnerFinances(life, "serviceMatch").savings, earlierSavings - Math.min(20_000, earlierSavings));
    const jointShare = playerJointShare(currentMarriage(life));
    const divorced = act(life, "family.divorce");
    assert.equal(divorced.cash - life.cash, jointShare);
    assert.equal(divorced.lifeSystems.familyDrama.settlementDue, maritalEqualization(life));
    assert.equal(currentMarriage(divorced), undefined);
    roundTrip(divorced);
    if (otherShare) {
      const after = ageTo(divorced, divorced.age + 1);
      const paid = divorced.lifeSystems.familyDrama.settlementDue - after.lifeSystems.familyDrama.settlementDue;
      assert.ok(paid > 0);
      assert.equal(partnerFinances(after, "serviceMatch").savings, partnerFinances(divorced, "serviceMatch").savings + paid);
      roundTrip(after);
    }
  }
});

test("care arrangements use actual co-parent links and the support obligation stops at adulthood", () => {
  const s = act(engaged(), "family.marry");
  const otherParent = s.lifeSystems.family.partner;
  // A state fixture isolates the household accounts from chance of conception and delivery.
  s.lifeSystems.family.childProfiles = [{ joinedAt: s.age, ageAtJoin: 17, gender: "female", bond: 75, otherParent },
    { joinedAt: s.age, ageAtJoin: 12, gender: "male", bond: 60, otherParent: "appMatch" }];
  s.lifeSystems.family.children = 2;
  const ended = act(s, "family.divorce");
  const moved = act(ended, "people.serviceMatch.parenting-other");
  assert.deepEqual(moved.lifeSystems.family.childProfiles[0].parenting, { other: otherParent, home: "other" });
  assert.equal(moved.lifeSystems.family.childProfiles[1].parenting, undefined);
  assert.equal(childCareBudget(moved).support, policy.minimumWage * 3);
  assert.equal(settleFinances(moved, 0).supportPaid, policy.minimumWage * 3);
  assert.equal(childCareBudget({ ...moved, age: moved.age + 1 }).support, 0);
});
