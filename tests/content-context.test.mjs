import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { newLife, startCareerLife, playYear, doAction, encodeSave, decodeSave } from "../src/engine.ts";
import { contentContextForLife } from "../src/content/context.ts";
import { chooseContentPacks, MAX_ACTIVE_BYTES, MAX_ACTIVE_PACKS } from "../src/content/manifest.ts";
import { applyContentYear, chooseRemoteContent, clearContentPacks, drawContentEvent, installContentPacks, parseResolvedContentEvent, setContentHistory, skipRemoteContent } from "../src/content/runtime.ts";
import { sha256 } from "../src/content/sha256.ts";

const t = (bg, en) => ({ bg, en });
const choices = [
  { id: "help", label: t("Помогни", "Help"), result: t("Помогнах с писмото.", "I helped with the letter.") },
  { id: "leave", label: t("Продължи", "Keep walking"), result: t("Продължих по пътя.", "I kept walking.") },
];
const first = { id: "letter", version: 1, family: "letters", topic: "community", minAge: 4, maxAge: 131,
  title: t("Едно писмо", "A letter"), variants: [{ id: "first", text: t("Намерих старо писмо.", "I found an old letter.") }], choices };
const followup = { ...first, id: "letter-return", choices: [], after: { eventId: "letter", choiceId: "help", minYears: 2, maxYears: 5 } };
const pack = { schema: 1, id: "letters", version: "v1", events: [first, followup] };
const baseLife = () => startCareerLife(newLife(112, null, "sofia"));
const atAge = age => ({ ...baseLife(), age });
afterEach(() => { clearContentPacks(); setContentHistory({ life: baseLife(), album: [] }); });

function descriptor(id = "letters", extra = {}) {
  const hash = sha256(id);
  return { id, path: `packs/${id}.${hash}.json`, sha256: hash, bytes: 512 * 1024, eventCount: 250,
    minAge: 0, maxAge: 131, categories: ["community"], ...extra };
}
function manifest(packs) {
  return { schemaVersion: 1, catalogVersion: "v1", minEngineVersion: 1, enabled: true,
    disabledEventIds: [], disabledFamilies: [], packs };
}
function openedArc(age = 24) {
  installContentPacks([pack]);
  const life = atAge(age), snapshot = drawContentEvent(life, true);
  assert.equal(snapshot.eventId, "letter");
  return { snapshot, life: { ...applyContentYear(life, snapshot), commands: [{ kind: "year", age: age - 1, contentEvent: snapshot }] } };
}

test("selected root snapshots store bounded continuation windows and valid branches", () => {
  const { snapshot, life } = openedArc();
  assert.equal(snapshot.continuationUntil, 29);
  assert.deepEqual(snapshot.continuationChoiceIds, ["help"]);
  assert.deepEqual(contentContextForLife(life).pinnedPackIds, ["letters"]);
  assert.ok(parseResolvedContentEvent(snapshot));
  const legacy = { ...snapshot }; delete legacy.continuationUntil; delete legacy.continuationChoiceIds;
  assert.ok(parseResolvedContentEvent(legacy), "historical snapshots without delivery hints remain valid");
  for (const changes of [{ continuationUntil: 24 }, { continuationUntil: 132 }, { continuationUntil: 25.5 },
    { continuationChoiceIds: ["missing"] }, { continuationChoiceIds: ["help", "help"] }, { continuationUntil: undefined }]) {
    assert.equal(parseResolvedContentEvent({ ...snapshot, ...changes }), null);
  }
});

test("pins survive five-year rotation, choices and offline replay", () => {
  installContentPacks([pack]);
  let life = baseLife();
  for (let i = 0; i < 15 && !life.content?.pending; i++) life = playYear(life);
  assert.ok(life.content?.pending);
  life = doAction(life, "remote-content.letter.help");
  const before = contentContextForLife(life);
  assert.deepEqual(before.pinnedPackIds, ["letters"]);
  clearContentPacks();
  const loaded = decodeSave(encodeSave(life));
  assert.ok(loaded);
  assert.deepEqual(contentContextForLife(loaded), before);

  const opened = openedArc(24);
  const chosen = chooseRemoteContent(opened.life, "remote-content.letter.help");
  const context = contentContextForLife({ ...chosen, age: 26 });
  const allPacks = Array.from({ length: 60 }, (_, i) => descriptor("filler-" + i));
  const index = manifest([descriptor(), ...allPacks]);
  assert.ok(!chooseContentPacks(index, { ...context, pinnedPackIds: [] }).some(item => item.id === "letters"),
    "fixture exercises a shard that normal rotation would evict");
  const selected = chooseContentPacks(index, context);
  assert.equal(selected[0].id, "letters");
  assert.equal(selected.length, MAX_ACTIVE_PACKS);
  assert.ok(selected.reduce((sum, item) => sum + item.bytes, 0) <= MAX_ACTIVE_BYTES);
  installContentPacks([pack]);
  assert.equal(drawContentEvent({ ...chosen, age: 26 }, true).eventId, "letter-return");
});

test("expired, skipped and unchosen continuation branches release their pins", () => {
  const { life } = openedArc(24);
  const helped = chooseRemoteContent(life, "remote-content.letter.help");
  assert.deepEqual(contentContextForLife({ ...helped, age: 29 }).pinnedPackIds, ["letters"]);
  assert.equal(contentContextForLife({ ...helped, age: 30 }).pinnedPackIds, undefined);
  assert.equal(contentContextForLife(skipRemoteContent(life, "remote-content.letter")).pinnedPackIds, undefined);
  assert.equal(contentContextForLife(chooseRemoteContent(life, "remote-content.letter.leave")).pinnedPackIds, undefined);
  assert.equal(contentContextForLife({ ...life, age: 25 }).pinnedPackIds, undefined, "ignored choice-dependent roots do not hold shards");
  assert.equal(contentContextForLife({ ...helped, finished: true }).pinnedPackIds, undefined);
});

test("pins are bounded and prioritize the nearest deadlines without bypassing eligibility", () => {
  const { snapshot } = openedArc(24);
  const commands = Array.from({ length: 12 }, (_, i) => ({ kind: "year", age: 23, contentEvent: { ...snapshot,
    packId: "arc-" + i, eventId: "root-" + i, continuationUntil: 30 + i } }));
  const seen = commands.map(command => ({ eventId: command.contentEvent.eventId, age: 24, family: "family",
    topic: "community", variantId: "first", choiceId: "help" }));
  const context = contentContextForLife({ ...atAge(26), commands, content: { seen } });
  assert.equal(context.pinnedPackIds.length, MAX_ACTIVE_PACKS);
  assert.deepEqual(context.pinnedPackIds, Array.from({ length: 8 }, (_, i) => "arc-" + i));
  const index = manifest(context.pinnedPackIds.map(id => descriptor(id)));
  index.packs[0].cities = ["varna"];
  index.packs[1].maxAge = 25;
  const selected = chooseContentPacks(index, context);
  assert.ok(!selected.some(item => item.id === "arc-0" || item.id === "arc-1"));
  assert.equal(selected.length, 6);
  assert.ok(selected.reduce((sum, item) => sum + item.bytes, 0) <= MAX_ACTIVE_BYTES);
});

test("unconditional continuations pin their pack without requiring a choice", () => {
  const standalone = { ...first, choices: [] };
  const continuation = { ...followup, after: { eventId: "letter", minYears: 1, maxYears: 4 } };
  installContentPacks([{ ...pack, events: [standalone, continuation] }]);
  const life = atAge(20), snapshot = drawContentEvent(life, true);
  assert.equal(snapshot.continuationChoiceIds, undefined);
  const next = { ...applyContentYear(life, snapshot), age: 21, commands: [{ kind: "year", age: 19, contentEvent: snapshot }] };
  assert.deepEqual(contentContextForLife(next).pinnedPackIds, ["letters"]);
});
