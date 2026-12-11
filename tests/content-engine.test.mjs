import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { advance, decodeSave, doAction, encodeSave, getCityOpportunity, newLife, playYear, skipDecision, startCareerLife } from "../src/engine.ts";
import { cityDecision } from "../src/journalDecisions.ts";
import { parseContentPack } from "../src/content/schema.ts";
import {
  applyContentYear, chooseRemoteContent, clearContentPacks, contentCatalogueStatus, contentConditionsMatch,
  drawContentEvent, getRemoteOpportunity, installContentPacks, parseResolvedContentEvent, setContentHistory, skipRemoteContent,
} from "../src/content/runtime.ts";

const t = (bg = "Една случка", en = "An event") => ({ bg, en });
const event = (extra = {}) => ({
  id: "shared-table", version: 1, family: "sharing-food", topic: "neighbourhood", minAge: 4, maxAge: 131,
  title: t("Маса пред блока", "A table outside"), variants: [{ id: "first", text: t("Пред блока имаше маса.", "There was a table outside.") }], ...extra,
});
const choices = [
  { id: "help", label: t("Помогни", "Help"), result: t("Помогнах с масата.", "I helped with the table."), effect: { cash: -200, stats: { joy: 2 }, bond: 3, flags: ["content.helped-table"] } },
  { id: "leave", label: t("Продължи", "Keep walking"), result: t("Продължих по пътя.", "I continued on my way.") },
];
const pack = (...events) => ({ schema: 1, id: "community", version: "2026-12-11.1", events });
const life = () => startCareerLife(newLife(112, null, "sofia"));
const atAge = age => ({ ...life(), age, cash: 5000 });
const advanceUntilRemote = () => {
  let s = life();
  for (let i = 0; i < 16 && !s.content?.seen.length; i++) s = playYear(s);
  assert.ok(s.content?.seen.length, "a compatible free year must select content");
  return s;
};
afterEach(() => { clearContentPacks(); setContentHistory({ life: life(), album: [] }); });

test("remote pack schema rejects executable fields, unsafe effects, invalid slots and incompatible translations", () => {
  assert.ok(parseContentPack(pack(event({ choices }))));
  assert.equal(parseContentPack(pack(event({ script: "alert(1)" }))), null);
  assert.equal(parseContentPack(pack(event({ choices: [{ ...choices[0], effect: { premium: "vip" } }, choices[1]] }))), null);
  assert.equal(parseContentPack(pack(event({ choices: [{ ...choices[0], effect: { cash: 500001 } }, choices[1]] }))), null);
  assert.equal(parseContentPack(pack(event({ choices: [{ ...choices[0], effect: { flags: ["vip-unlocked"] } }, choices[1]] }))), null);
  assert.equal(parseContentPack(pack(event({ variants: [{ id: "bad", text: t("{{actor}} е тук.", "A person is here.") }] }))), null);
  assert.equal(parseContentPack(pack(event({ variants: [{ id: "bad", text: t("{{unknown}}", "{{unknown}}") }] }))), null);
  assert.equal(parseContentPack(pack(event({ conditions: { employment: "employed", script: true } }))), null);
  assert.equal(parseContentPack(pack(event({ minAge: 30, maxAge: 20 }))), null);
  assert.equal(parseContentPack(pack(event(), event())), null);
});

test("catalogue replacement is atomic and a failed replacement retains the previous content", () => {
  installContentPacks([pack(event())]);
  assert.throws(() => installContentPacks([pack(event(), event())]));
  assert.equal(contentCatalogueStatus().events, 1);
  assert.throws(() => installContentPacks([pack(event()), { ...pack(event()), id: "second" }]));
  assert.equal(contentCatalogueStatus().events, 1);
});

test("hard context filters never relax to fill an empty candidate pool", () => {
  const s = atAge(14);
  installContentPacks([pack(event({ minAge: 18, conditions: { employment: "employed" } }))]);
  assert.equal(drawContentEvent(s, true), null);
  assert.equal(drawContentEvent(atAge(25), true), null);
  assert.equal(contentConditionsMatch(s, { cities: ["varna"] }), false);
  assert.equal(contentConditionsMatch(s, { relationship: "married" }), false);
  assert.equal(contentConditionsMatch(s, { children: true }), false);
  assert.equal(contentConditionsMatch(s, { minCash: 9000 }), false);
  assert.equal(contentConditionsMatch(s, { flags: ["content.missing"] }), false);
  assert.equal(contentConditionsMatch(s, { schooling: "university" }), false);
});

test("families prevent superficial variants and sibling event IDs from repeating within a life", () => {
  installContentPacks([pack(event(), event({ id: "another-table" }))]);
  const s = atAge(20);
  const chosen = drawContentEvent(s, true);
  assert.ok(chosen);
  const after = applyContentYear(s, chosen);
  assert.equal(drawContentEvent({ ...after, age: 30 }, true), null);
  installContentPacks([pack(event({ maxPerLife: 2, cooldownYears: 5 }))]);
  const current = applyContentYear(s, { ...chosen, eventId: "shared-table" });
  assert.equal(drawContentEvent({ ...current, age: 22 }, true), null);
  assert.ok(drawContentEvent({ ...current, age: 26 }, true));
});

test("local session history prefers a different event family in subsequent lives", () => {
  const past = { ...atAge(30), content: { seen: [{ eventId: "shared-table", family: "sharing-food", topic: "neighbourhood", age: 29, variantId: "first" }] } };
  const current = { ...atAge(20), seed: 445 };
  setContentHistory({ life: current, album: [past] });
  installContentPacks([pack(event({ weight: 100 }), event({ id: "lost-book", family: "book-return", weight: .01 }))]);
  assert.equal(drawContentEvent(current, true).eventId, "lost-book");
});

test("selected fragments are coherent across both languages and all choices", () => {
  installContentPacks([pack(event({
    slots: { gift: [{ id: "book", text: t("книга", "a book") }, { id: "flower", text: t("цвете", "a flower") }] },
    variants: [{ id: "one", text: t("Получих {{gift}} в {{city}}.", "I received {{gift}} in {{city}}.") }],
    choices: [
      { id: "keep", label: t("Запази {{gift}}", "Keep {{gift}}"), result: t("Прибрах {{gift}}.", "I kept {{gift}}.") },
      { id: "give", label: t("Подари {{gift}}", "Give away {{gift}}"), result: t("Подарих {{gift}}.", "I gave away {{gift}}.") },
    ],
  }))]);
  const selected = drawContentEvent(atAge(20), true);
  assert.ok(parseResolvedContentEvent(selected));
  const gift = selected.componentIds[0] === "gift:book" ? t("книга", "a book") : t("цвете", "a flower");
  for (const language of ["bg", "en"]) {
    assert.ok(selected.text[language].includes(gift[language]));
    assert.ok(selected.choices.every(choice => choice.label[language].includes(gift[language]) && choice.result[language].includes(gift[language])));
  }
  assert.equal(drawContentEvent(atAge(20), false), null);
});

test("NPC actors are bound to living known people in the requested location", () => {
  installContentPacks([pack(event({ actor: { role: "friend", sameCity: true }, variants: [{ id: "one", text: t("{{actor}} донесе книга.", "{{actor}} brought a book.") }] }))]);
  const s = atAge(20);
  assert.equal(drawContentEvent({ ...s, city: "varna" }, true), null);
  assert.equal(drawContentEvent({ ...s, deceased: { friend: { age: 20, cause: "other" } } }, true), null);
  const chosen = drawContentEvent(s, true);
  assert.equal(chosen.actor.id, "friend");
  assert.ok(chosen.text.bg.includes(chosen.actor.name.bg));
});

test("actor age gates use the bound contact age instead of the player's age", () => {
  const childEvent = event({ actor: { role: "child", minAge: 8, maxAge: 12 },
    variants: [{ id: "one", text: t("{{actor}} ми показа функцията.", "{{actor}} showed me the feature.") }] });
  assert.ok(parseContentPack(pack(childEvent)));
  assert.equal(parseContentPack(pack(event({ actor: { role: "child", minAge: -1 } }))), null);
  assert.equal(parseContentPack(pack(event({ actor: { role: "child", maxAge: 132 } }))), null);
  assert.equal(parseContentPack(pack(event({ actor: { role: "child", minAge: 12, maxAge: 8 } }))), null);
  installContentPacks([pack(childEvent)]);
  const parent = atAge(30);
  parent.lifeSystems = { ...parent.lifeSystems, family: { ...parent.lifeSystems.family, children: 1,
    childProfiles: [{ joinedAt: 30, ageAtJoin: 0, bond: 70, gender: "female" }] } };
  assert.equal(drawContentEvent(parent, true), null, "a newborn cannot give phone instructions");
  const selected = drawContentEvent({ ...parent, age: 38 }, true);
  assert.equal(selected.actor.id, "child-0");
  assert.equal(selected.actor.rule.minAge, 8);
  assert.ok(parseResolvedContentEvent(selected), "age-gated actor snapshots remain replayable");
  assert.equal(drawContentEvent({ ...parent, age: 43 }, true), null, "maximum actor age is enforced too");
});

test("remote choices apply bounded outcomes once and use existing social bonds", () => {
  installContentPacks([pack(event({ choices, actor: { role: "friend", sameCity: true } }))]);
  const s = atAge(20);
  const selected = applyContentYear(s, drawContentEvent(s, true));
  const actionId = getRemoteOpportunity(selected).options[0].option.id;
  const resolved = chooseRemoteContent(selected, actionId);
  assert.equal(resolved.cash, selected.cash - 200);
  assert.equal(resolved.trust.friend, Math.min(100, selected.trust.friend + 3));
  assert.ok(resolved.flags.includes("content.helped-table"));
  assert.equal(getRemoteOpportunity(resolved), null);
  assert.equal(chooseRemoteContent(resolved, actionId), resolved);
  assert.equal(resolved.content.seen[0].choiceId, "help");
  const broke = { ...selected, cash: 100 };
  assert.equal(chooseRemoteContent(broke, actionId), broke);
  const moved = { ...selected, city: "varna" };
  assert.equal(getRemoteOpportunity(moved), null);
});

test("story continuations require the actual earlier choice and preserve actor identity", () => {
  const first = event({ choices, actor: { role: "friend", sameCity: true } });
  const followup = event({ id: "table-return", minAge: 4, maxAge: 131, family: "sharing-food", actor: { role: "friend", sameCity: true }, after: { eventId: "shared-table", choiceId: "help", minYears: 2, maxYears: 5, sameActor: true } });
  installContentPacks([pack(first, followup)]);
  const s = atAge(20);
  const selected = applyContentYear(s, drawContentEvent(s, true));
  const resolved = chooseRemoteContent(selected, "remote-content.shared-table.help");
  assert.equal(drawContentEvent({ ...resolved, age: 21 }, true), null);
  const next = drawContentEvent({ ...resolved, age: 22 }, true);
  assert.equal(next.eventId, "table-return");
  assert.equal(next.actor.id, selected.content.pending.actor.id);
  assert.equal(drawContentEvent({ ...resolved, age: 22, deceased: { friend: { age: 22, cause: "other" } } }, true), null);
  assert.equal(drawContentEvent({ ...resolved, age: 26 }, true), null);
  const skipped = skipRemoteContent(selected, "remote-content.shared-table");
  assert.equal(drawContentEvent({ ...skipped, age: 22 }, true), null);
});

test("live remote withdrawals suppress future selection but retain the already-open saved decision", () => {
  installContentPacks([pack(event({ choices }))]);
  const s = atAge(20);
  const selected = applyContentYear(s, drawContentEvent(s, true));
  installContentPacks([pack(event({ choices }))], { disabledEventIds: ["shared-table"] });
  assert.equal(drawContentEvent(s, true), null);
  assert.ok(getRemoteOpportunity(selected));
  assert.equal(getRemoteOpportunity({ ...selected, city: "varna" }), null);
  installContentPacks([pack(event({ choices }))], { disabledFamilies: ["sharing-food"] });
  assert.equal(drawContentEvent(s, true), null);
  installContentPacks([pack(event({ choices }))], { enabled: false });
  assert.equal(drawContentEvent(s, true), null);
});

test("saved lives replay exact text and effects when catalogue changes or is unavailable", () => {
  installContentPacks([pack(event({ choices }))]);
  let s = advanceUntilRemote();
  const opportunity = getCityOpportunity(s);
  assert.ok(opportunity?.id.startsWith("remote-content."));
  assert.equal(cityDecision(s)?.kind, "content");
  s = doAction(s, opportunity.options[0].option.id);
  const original = encodeSave(s);
  const originalHistory = s.history;
  installContentPacks([pack(event({ version: 2, variants: [{ id: "revised", text: t("Съвсем друг текст.", "Entirely different text.") }], choices: [{ ...choices[0], effect: { cash: 40000 } }, choices[1]] }))]);
  let restored = decodeSave(original);
  assert.ok(restored);
  assert.deepEqual(restored.history, originalHistory);
  assert.equal(restored.cash, s.cash);
  assert.equal(encodeSave(restored), original);
  clearContentPacks();
  restored = decodeSave(original);
  assert.ok(restored);
  assert.deepEqual(restored.content, s.content);
  assert.equal(encodeSave(restored), original);
});

test("unresolved remote choices survive cold/offline restore and skipping remains replayable", () => {
  installContentPacks([pack(event({ choices }))]);
  const s = advanceUntilRemote();
  const raw = encodeSave(s);
  clearContentPacks();
  const restored = decodeSave(raw);
  assert.ok(restored);
  assert.equal(getCityOpportunity(restored).id, getCityOpportunity(s).id);
  const skipped = skipDecision(restored, getCityOpportunity(restored).id);
  assert.equal(getCityOpportunity(skipped), null);
  assert.deepEqual(decodeSave(encodeSave(skipped)).content, skipped.content);
});

test("old transcripts never draw new content while loading", () => {
  let s = life();
  for (let i = 0; i < 12; i++) s = playYear(s);
  const old = JSON.parse(encodeSave(s));
  for (const command of old.commands) delete command.contentEvent;
  installContentPacks([pack(event({ choices }))]);
  const restored = decodeSave(JSON.stringify(old));
  assert.ok(restored);
  assert.equal(restored.content, undefined);
  assert.deepEqual(restored.history, s.history);
  assert.equal(restored.commands.some(command => Object.hasOwn(command, "contentEvent")), false);
});

test("corrupt historical content is rejected before oversized or unauthorized effects execute", () => {
  installContentPacks([pack(event({ choices }))]);
  const s = advanceUntilRemote();
  const bad = JSON.parse(encodeSave(s));
  const snapshot = bad.commands.find(command => command.contentEvent)?.contentEvent;
  snapshot.choices[0].effect.cash = 999999999;
  assert.equal(decodeSave(JSON.stringify(bad)), null);
  snapshot.choices[0].effect.cash = -200;
  snapshot.age = 130;
  assert.equal(decodeSave(JSON.stringify(bad)), null);
  snapshot.age = s.age;
  snapshot.text = t("а".repeat(7900), "b".repeat(7900));
  assert.equal(decodeSave(JSON.stringify(bad)), null);
});

test("humour does not interrupt an acute bereavement and remote content replaces a routine slot", () => {
  installContentPacks([pack(event({ tone: "humour" }))]);
  const s = atAge(20);
  assert.equal(drawContentEvent({ ...s, history: [{ age: 20, kind: "event", id: "loss-friend" }] }, true), null);
  const selected = drawContentEvent(s, true);
  const before = { ...s, history: [{ age: 20, id: "diary-keys", title: t(), text: t(), kind: "event", city: "sofia", witnesses: [], cashDelta: 0 }] };
  const after = applyContentYear(before, selected);
  assert.equal(after.history.length, before.history.length);
  assert.equal(after.history[0].id, "remote-content.shared-table");
});

test("health contribution ledgers and ordinary care descriptions do not suppress humour", () => {
  installContentPacks([pack(event({ tone: "humour" }))]);
  const s = atAge(20);
  for (const entry of [
    { age: 20, kind: "path", id: "health-contributions-20" },
    { age: 20, kind: "event", id: "health-contributions-20" },
    { age: 20, kind: "path", id: "health-20" },
    { age: 20, kind: "event", id: "caregiver-book" },
  ]) assert.ok(drawContentEvent({ ...s, history: [entry] }, true), entry.kind + ":" + entry.id);
});

test("actual health, grief and care changes retain a bounded two-year humour pause", () => {
  installContentPacks([pack(event({ tone: "humour" }))]);
  const s = atAge(20);
  for (const id of ["health-20", "caregiver-20", "loss-friend", "pregnancy-loss"]) {
    for (const age of [19, 20]) {
      assert.equal(drawContentEvent({ ...s, history: [{ age, kind: "event", id }] }, true), null, id);
    }
    assert.ok(drawContentEvent({ ...s, history: [{ age: 18, kind: "event", id }] }, true), id + " expires");
    assert.ok(drawContentEvent({ ...s, history: [{ age: 21, kind: "event", id }] }, true), id + " is not in the past");
  }
});
