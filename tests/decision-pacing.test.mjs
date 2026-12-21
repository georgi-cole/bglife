import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { advance, advanceToNextEvent, decodeSave, doAction, doLifeActivity, encodeSave, newChapterLife, newProfileLife, skipDecision, startCareerLife } from "../src/engine.ts";
import { childhoodDecision, familyDecision, journalPrompt } from "../src/journalDecisions.ts";
import { healthCareActivities } from "../src/lifeCare.ts";

function newborn(seed, city = "tryavna") {
  return startCareerLife(newProfileLife({
    seed, city, presentation: "female", avatar: defaultAvatar,
    profile: { name: "Мила Николова", talent: "none", disposition: null, vip: true, wealthy: false },
  }));
}

test("a childhood choice appears once by the fifth birthday and survives a restart", () => {
  const openingAges = new Set();
  const openingTitles = new Set();
  for (let seed = 0; seed < 40; seed += 1) {
    let child = advanceToNextEvent(newborn(seed, seed % 2 === 0 ? "tryavna" : "sofia"), 5);
    while (child.lifeSystems.medicalIssue && !childhoodDecision(child) && child.age < 5 && !child.finished) {
      assert.strictEqual(advanceToNextEvent(child), child);
      const afterCare = doLifeActivity(child, healthCareActivities(child)[0].id);
      assert.notEqual(afterCare, child);
      child = advanceToNextEvent(afterCare, 5 - child.age);
    }
    if (child.finished) continue;
    const prompt = childhoodDecision(child);
    assert.ok(prompt, "childhood decision for seed " + seed);
    assert.ok(child.age >= 3 && child.age <= 5, "opening age " + child.age);
    assert.equal(journalPrompt(child).decision?.key, prompt.key);
    openingAges.add(child.age);
    openingTitles.add(prompt.title.en);

    const restored = decodeSave(encodeSave(child));
    assert.deepEqual(restored, child);
    assert.equal(journalPrompt(restored).decision?.key, prompt.key);

    const firstOption = prompt.options[0].option;
    const next = doAction(restored, firstOption.id, child.age);
    assert.equal(next.history.at(-1)?.decision?.choice.en, firstOption.label.en);
    assert.equal(next.age, child.age);
    assert.equal(doAction(next, firstOption.id, child.age), next);
    assert.equal(childhoodDecision(next), null);
    assert.equal(journalPrompt(next).decision, null);
    assert.ok(Object.entries(firstOption.effect.stats).some(([stat, value]) => value > 0 && next.stats[stat] > child.stats[stat]));

    const year = advance(next);
    if (!year.finished) assert.ok(year.history.some(entry => entry.age === year.age && entry.id.startsWith("childhood-followup.")));
    assert.deepEqual(decodeSave(encodeSave(year)), year);
  }
  assert.equal(openingAges.size, 3);
  assert.equal(openingTitles.size, 3);
});

test("dismissing a childhood scene persists, and old annual transcripts replay their original years", () => {
  const child = advanceToNextEvent(newborn(0), 5);
  const prompt = childhoodDecision(child);
  assert.ok(prompt);
  const dismissed = skipDecision(child, prompt.id);
  const restored = decodeSave(encodeSave(dismissed));
  assert.equal(journalPrompt(restored).decision, null);
  assert.equal(skipDecision(restored, prompt.id), restored);

  const throughChildhood = advance(restored);
  assert.ok(throughChildhood.history.every(entry => !entry.id.startsWith("childhood-followup.")));
  const old = JSON.parse(encodeSave(child));
  old.commands.forEach(command => delete command.childhood);
  const migrated = decodeSave(JSON.stringify(old));
  assert.equal(migrated.age, child.age);
  assert.equal(journalPrompt(migrated).decision, null);
  assert.ok(migrated.history.every(entry => !entry.id.startsWith("childhood.")));

  old.commands[0].childhood = 1;
  assert.equal(decodeSave(JSON.stringify(old)), null, "an impossible opening is rejected");
});

test("an unresolved required story is still selected ahead of optional journal scenes after resume", () => {
  const life = newChapterLife(42, defaultAvatar);
  const restored = decodeSave(encodeSave(life));
  assert.equal(advance(restored), restored);
  const prompt = journalPrompt(restored, "stale-optional-key");
  assert.equal(prompt.decision?.id, life.sceneId);
  assert.equal(prompt.decision?.kind, "story");
  assert.equal(prompt.explicit, false);
  assert.equal(prompt.workDecision, null);
});

test("a workplace decision leaves a same-year optional family scene available in the journal", () => {
  const life = { ...newborn(0), age: 24 };
  life.lifeSystems.familyDrama = {
    from: 0, settlementDue: 0, issue: { kind: "relative", relative: "kin-mother", at: 24, scene: 0 },
  };
  const family = familyDecision(life);
  assert.ok(family);
  const event = { age: life.age, city: life.city, kind: "event", id: family.id,
    title: family.title, text: family.body, cashDelta: 0, witnesses: [] };
  const sameYear = { ...life, history: [...life.history, event] };
  assert.equal(journalPrompt(sameYear).decision?.id, family.id);

  const afterWork = { ...sameYear, commands: [...sameYear.commands,
    { age: life.age, kind: "path", id: "workplace.event.shift-cover.dismiss" }] };
  assert.equal(journalPrompt(afterWork).decision, null);
  const opened = journalPrompt(afterWork, family.key);
  assert.equal(opened.decision?.id, family.id);
  assert.equal(opened.explicit, true);
});
