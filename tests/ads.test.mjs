import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeSave, doAction, encodeSave, getLifeActivities, newLife, playYear } from "../src/engine.ts";
import { isAdBreakAfterBirthday } from "../src/adPlacements.ts";
import { recordContactDeath } from "../src/lifeLoss.ts";
import { canTakeSponsoredRest, sponsoredRest, sponsoredRestJoy } from "../src/rewardedRest.ts";

function toAge(life, age) {
  while (life.age < age) {
    const next = playYear(life);
    assert.equal(next.age, life.age + 1);
    life = next;
  }
  return life;
}

test("the opt-in reward is replayable and can be claimed only once in three years", () => {
  const teenager = toAge(newLife(218, null, "sofia"), 17);
  assert.equal(doAction(teenager, sponsoredRest.id), teenager);

  const life = playYear(teenager);
  assert.equal(getLifeActivities(life).some(action => action.id === sponsoredRest.id), false);
  const rewarded = doAction(life, sponsoredRest.id);
  assert.equal(rewarded.stats.joy, life.stats.joy + sponsoredRestJoy);
  assert.deepEqual(decodeSave(encodeSave(rewarded)), rewarded);
  assert.equal(doAction(rewarded, sponsoredRest.id), rewarded);
  assert.equal(canTakeSponsoredRest(toAge(rewarded, 20)), false);
  assert.equal(canTakeSponsoredRest(toAge(rewarded, 21)), true);
});

test("only actual birthdays without an interruption qualify for the interstitial", () => {
  const life = toAge(newLife(218, null, "sofia"), 17);
  const next = playYear(life);
  assert.equal(isAdBreakAfterBirthday(life, next), true);
  assert.equal(isAdBreakAfterBirthday(life, life), false);
  assert.equal(isAdBreakAfterBirthday(life, { ...next, finished: true }), false);
  assert.equal(isAdBreakAfterBirthday(life, { ...next, seed: next.seed + 1 }), false);

  const wedding = { ...next, lifeSystems: { ...next.lifeSystems, family: { ...next.lifeSystems.family, stage: "married" } } };
  assert.equal(isAdBreakAfterBirthday(life, wedding), false);
  const bereavement = recordContactDeath(next, "friend", "accident");
  assert.notEqual(bereavement, next);
  assert.equal(isAdBreakAfterBirthday(life, bereavement), false);
});
