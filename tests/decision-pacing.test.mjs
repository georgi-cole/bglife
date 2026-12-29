import { advanceWithEmergencyCare as advance, playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { decodeSave, doAction, encodeSave, newChapterLife, newProfileLife, skipDecision, startCareerLife } from "../src/engine.ts";
import { childhoodDecision, familyDecision, journalPrompt } from "../src/journalDecisions.ts";

function newborn(seed, city = "tryavna") {
  return startCareerLife(newProfileLife({
    seed, city, presentation: "female", avatar: defaultAvatar,
    profile: { name: "Мила Николова", talent: "none", disposition: null, vip: true, wealthy: false },
  }));
}

function firstChildhoodChoice(child) {
  while (child.age < 5 && !child.finished && !childhoodDecision(child)) {
    const next = playYear(child);
    assert.notEqual(next, child);
    child = next;
  }
  return child;
}

test("the third birthday opens a varied childhood choice that survives restart", () => {
  const openingTitles = new Set();
  for (let seed = 0; seed < 40; seed += 1) {
    const child = firstChildhoodChoice(newborn(seed, seed % 2 === 0 ? "tryavna" : "sofia"));
    if (child.finished) continue;
    const prompt = childhoodDecision(child);
    assert.ok(prompt, "childhood decision for seed " + seed);
    assert.equal(child.age, 3);
    assert.equal(journalPrompt(child).decision?.key, prompt.key);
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
  assert.ok(openingTitles.size >= 4);
  assert.equal(childhoodDecision(firstChildhoodChoice(newborn(0, "tryavna"))).id, "childhood.workshop-offcuts");
  assert.equal(childhoodDecision(firstChildhoodChoice(newborn(0, "sofia"))).id, "childhood.courtyard-chalk");
  assert.equal(childhoodDecision(firstChildhoodChoice(newborn(0, "varna"))).id, "childhood.shells-by-the-sea");
});

test("dismissing a childhood scene persists, and old annual transcripts replay their original years", () => {
  const child = firstChildhoodChoice(newborn(0));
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
  const laterOpening = firstChildhoodChoice(migrated);
  assert.equal(laterOpening.age, 5);
  assert.equal(childhoodDecision(laterOpening).id, "childhood.puppet-show");
  assert.equal(laterOpening.commands.at(-1).childhood, 1);
  assert.deepEqual(decodeSave(encodeSave(laterOpening)), laterOpening);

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
