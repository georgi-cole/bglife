import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import {
  advance, decodeSave, doAction, encodeSave, getCityOpportunity,
  newProfileLife, playYear, skipDecision, startCareerLife,
} from "../src/engine.ts";
import { childhoodDecision, cityDecision, journalPrompt } from "../src/journalDecisions.ts";
import {
  applyContentYear, clearContentPacks, drawContentEvent, getRemoteOpportunity,
  installContentPacks, setContentHistory,
} from "../src/content/runtime.ts";
import { applyContentPlayPolicy, CONTENT_PLAY_POLICIES, createPolicyProgress } from "../scripts/content-play-policies.mjs";

const t = (bg, en) => ({ bg, en });
const newborn = (seed = 0) => startCareerLife(newProfileLife({
  seed, city: "sofia", presentation: "female", avatar: defaultAvatar,
  profile: { name: "Мила Николова", talent: "none", disposition: null, vip: true, wealthy: false },
}));
const event = (extra = {}) => ({
  id: "shared-book", version: 1, family: "sharing-books", topic: "neighbourhood", minAge: 6, maxAge: 131,
  title: t("Книга заедно", "A book to share"),
  variants: [{ id: "first", text: t("Намерих книга на пейката.", "I found a book on the bench.") }],
  choices: [
    { id: "read", label: t("Прочети я", "Read it"), result: t("Прочетох книгата.", "I read the book."),
      effect: { stats: { brains: 2 }, flags: ["content.read-book"] } },
    { id: "leave", label: t("Остави я", "Leave it"), result: t("Оставих книгата.", "I left the book.") },
  ],
  ...extra,
});
const pack = (extra) => ({ schema: 1, id: "integration", version: "2026-12-11.1", events: [event(extra)] });
const toAge = (initial, age) => {
  let life = initial;
  while (life.age < age && !life.finished) {
    const next = playYear(life);
    assert.notEqual(next, life);
    life = next;
  }
  assert.equal(life.age, age);
  return life;
};
const child = () => {
  let life = newborn();
  while (life.age < 5 && !life.finished && !childhoodDecision(life)) {
    life = toAge(life, life.age + 1);
  }
  assert.ok(childhoodDecision(life));
  return life;
};

afterEach(() => {
  clearContentPacks();
  setContentHistory({ life: newborn(), album: [] });
});

test("a childhood birthday records both feature fields without opening a remote decision", () => {
  const opening = child();
  const previous = toAge(newborn(), opening.age - 1);
  installContentPacks([pack({ minAge: opening.age })]);
  const next = advance(previous);
  const command = next.commands.at(-1);
  assert.equal(command.childhood, 1);
  assert.ok(Object.hasOwn(command, "contentEvent"));
  assert.equal(command.contentEvent, null);
  assert.ok(drawContentEvent(next, true), "the remote event is age/context eligible");
  assert.equal(getRemoteOpportunity(next), null);
  assert.equal(journalPrompt(next).decision?.kind, "childhood");
  assert.deepEqual(decodeSave(encodeSave(next)), next);
});

test("childhood prompts take priority over an explicitly opened saved remote decision", () => {
  let life = child();
  const local = getCityOpportunity(life);
  if (local) life = skipDecision(life, local.id);
  installContentPacks([pack({ minAge: life.age })]);
  // If both scenes are present, preserve the saved remote choice until the
  // childhood prompt is answered instead of displaying both decisions at once.
  const snapshot = drawContentEvent(life, true);
  assert.ok(snapshot);
  life = applyContentYear(life, snapshot);
  const remote = cityDecision(life);
  assert.equal(remote.kind, "content");
  const prompt = journalPrompt(life, remote.key);
  assert.equal(prompt.decision?.kind, "childhood");
  assert.equal(prompt.explicit, false);

  const answered = doAction(life, prompt.decision.options[0].option.id);
  assert.equal(childhoodDecision(answered), null);
  const resumed = journalPrompt(answered, remote.key);
  assert.equal(resumed.decision?.id, remote.id);
  assert.equal(resumed.explicit, true);
});

test("childhood choices and follow-ups replay with saved remote choices after withdrawal or offline restore", () => {
  let life = child();
  const childhood = childhoodDecision(life);
  life = doAction(life, childhood.options[0].option.id);
  installContentPacks([pack()]);
  for (let years = 0; years < 10 && !getRemoteOpportunity(life); years++) life = playYear(life);
  const remote = getRemoteOpportunity(life);
  assert.ok(remote);
  assert.ok(life.history.some(entry => entry.id.startsWith("childhood-followup.")));
  assert.ok(life.commands.some(command => command.childhood === 1));
  assert.ok(life.commands.some(command => command.contentEvent?.eventId === "shared-book"));
  const saved = encodeSave(life);

  installContentPacks([pack({ version: 2, variants: [{ id: "revised", text: t("Друг текст.", "Different text.") }] })],
    { disabledEventIds: ["shared-book"], disabledFamilies: ["sharing-books"], enabled: false });
  assert.deepEqual(decodeSave(saved), life, "withdrawals do not rewrite a recorded choice or childhood follow-up");
  const answered = doAction(decodeSave(saved), remote.options[0].option.id);
  assert.ok(answered.flags.includes("content.read-book"));
  assert.equal(getRemoteOpportunity(answered), null);
  assert.deepEqual(decodeSave(encodeSave(answered)), answered);

  clearContentPacks();
  assert.deepEqual(decodeSave(saved), life);
  const skipped = skipDecision(decodeSave(saved), remote.id);
  assert.equal(skipped.content.seen.at(-1).choiceId, "skipped");
  assert.equal(getRemoteOpportunity(skipped), null);
  assert.deepEqual(decodeSave(encodeSave(skipped)), skipped);
});

test("pre-merge transcripts enable childhood and remote snapshots independently", () => {
  const opening = child();
  const original = JSON.parse(encodeSave(opening));
  installContentPacks([pack({ minAge: opening.age })]);

  const childhoodOnly = structuredClone(original);
  for (const command of childhoodOnly.commands) delete command.contentEvent;
  const fromPolish = decodeSave(JSON.stringify(childhoodOnly));
  assert.ok(childhoodDecision(fromPolish));
  assert.equal(fromPolish.content, undefined);
  assert.deepEqual(fromPolish.history, opening.history);
  assert.deepEqual(JSON.parse(encodeSave(fromPolish)), childhoodOnly);

  const beforeBoth = structuredClone(childhoodOnly);
  for (const command of beforeBoth.commands) delete command.childhood;
  const legacy = decodeSave(JSON.stringify(beforeBoth));
  assert.ok(legacy);
  assert.equal(childhoodDecision(legacy), null);
  assert.equal(legacy.content, undefined);
  assert.deepEqual(JSON.parse(encodeSave(legacy)), beforeBoth);

  const remoteOnly = structuredClone(beforeBoth);
  const snapshot = drawContentEvent(legacy, true);
  assert.ok(snapshot);
  remoteOnly.commands.at(-1).contentEvent = snapshot;
  clearContentPacks();
  const fromContent = decodeSave(JSON.stringify(remoteOnly));
  assert.ok(fromContent);
  assert.equal(childhoodDecision(fromContent), null);
  assert.deepEqual(fromContent.content.pending, snapshot);
  assert.equal(fromContent.history.some(entry => entry.id.startsWith("childhood.")), false);
  assert.deepEqual(JSON.parse(encodeSave(fromContent)), remoteOnly);
});

test("malformed feature flags cannot be confused with saved event snapshots", () => {
  const original = JSON.parse(encodeSave(child()));
  for (const [field, values] of [["childhood", [true, false, 0, null, "draw", {}]],
    ["contentEvent", [true, false, 1, "draw", {}]]]) {
    for (const value of values) {
      const corrupt = structuredClone(original);
      corrupt.commands.at(-1)[field] = value;
      assert.equal(decodeSave(JSON.stringify(corrupt)), null, field + "=" + JSON.stringify(value));
    }
  }
});

test("every content simulation policy answers childhood through a replayable command exactly once", () => {
  const opening = child();
  const prompt = childhoodDecision(opening);
  for (const { id } of CONTENT_PLAY_POLICIES) {
    const progress = createPolicyProgress();
    const next = applyContentPlayPolicy(opening, id, 0, progress);
    const actions = next.commands.filter(command => command.kind === "action" && command.id.startsWith(prompt.id + "."));
    assert.equal(actions.length, 1, id);
    assert.equal(childhoodDecision(next), null, id);
    assert.equal(progress.actionCounts.get("decision:" + actions[0].id), 1, id);
    assert.deepEqual(decodeSave(encodeSave(next)), next, id);
    const again = applyContentPlayPolicy(next, id, 0, progress);
    assert.equal(again.commands.filter(command => command.kind === "action" && command.id.startsWith(prompt.id + ".")).length, 1, id);
    const year = playYear(again);
    assert.ok(year.history.some(entry => entry.age === year.age && entry.id.startsWith("childhood-followup.")), id);
    assert.deepEqual(decodeSave(encodeSave(year)), year, id);
  }
});
