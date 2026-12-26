import { advanceWithEmergencyCare as advance } from "./play-year.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { doPremiumAction, encodeSave, giveUp, newLife, startCareerLife } from "../src/engine.ts";
import { archiveLifeSlot, createLifeInSlot, forkBirthdayChoices, forkDecisionChoices, forkLifeAtBirthday, forkLifeAtCheckpoint, moveLifeSlot, rewindLife, vipSlots } from "../src/premiumLives.ts";
import { deserialize, restoreSession, serialize } from "../src/sessionCodec.ts";
import { premiumView } from "../src/premiumGameplay.ts";

const start = (seed, city = "varna") => startCareerLife(newLife(seed, defaultAvatar, city));
const game = seed => ({ life: start(seed), album: [] });
const onBirthday = (seed, years, city) => {
  let life = start(seed, city);
  for (let index = 0; index < years; index++) life = advance(life);
  assert.equal(life.age, years);
  return life;
};

test("the player can switch among three independent lives and empty slots never erase the current one", () => {
  const first = game(45721);
  assert.equal(moveLifeSlot(first, 1), first);
  const second = createLifeInSlot(first, start(45722), 1);
  const third = createLifeInSlot(second, start(45723), 2);
  assert.deepEqual(vipSlots(third).map(({ id, active, life }) => [id, active, life.seed]), [[0, false, 45721], [1, false, 45722], [2, true, 45723]]);
  assert.equal(createLifeInSlot(third, start(45724), 0), third);
  const switched = moveLifeSlot(third, 0);
  assert.equal(switched.life.seed, 45721);
  assert.equal(switched.vip.parked[2].seed, 45723);
  assert.equal(switched.vip.parked[0], null);
});

test("replacing the current life archives it without discarding other saved lives", () => {
  const first = game(101);
  const second = createLifeInSlot(first, start(102), 1);
  const third = createLifeInSlot(second, start(103));
  assert.equal(third.vip.active, 1);
  assert.equal(third.vip.parked[0].seed, 101);
  assert.deepEqual(third.album.map(life => life.seed), [102]);
  assert.equal(archiveLifeSlot(third, 1), third);
  const ended = { ...third, life: giveUp(third.life) };
  const after = archiveLifeSlot(ended, 1);
  assert.equal(after.vip.active, 0);
  assert.equal(after.vip.parked[1], null);
  assert.ok(after.album.some(life => life.finished && life.seed === 103));
});

test("a branch replays the exact recorded birthday and can diverge while the first life remains intact", () => {
  const life = onBirthday(35, 8);
  const original = { life, album: [] };
  assert.deepEqual(forkBirthdayChoices(original), [7, 6, 5, 4, 3]);
  assert.equal(forkLifeAtBirthday(original, 2), original);
  const forked = forkLifeAtBirthday(original, 5, 2);
  assert.equal(forked.life.age, 5);
  assert.deepEqual(forked.life.commands, original.life.commands.slice(0, 5));
  const active = giveUp(forked.life);
  const returned = moveLifeSlot({ ...forked, life: active }, 0);
  assert.equal(encodeSave(returned.life), encodeSave(life));
  assert.equal(returned.vip.parked[2].age, 5);
  assert.equal(returned.vip.parked[2].finished, true);
  assert.ok(encodeSave(returned.vip.parked[2]) !== encodeSave(returned.life));
});

test("the oldest fork can return to birth without losing the established base costume", () => {
  const old = { life: onBirthday(35, 3), album: [] };
  const branch = forkLifeAtBirthday(old, 0);
  assert.equal(branch.life.age, 0);
  assert.deepEqual(branch.life.avatar, old.life.avatar);
});

test("VIP rewind restores the previous birthday while keeping parked lives and the album", () => {
  const birthday = onBirthday(35, 5);
  const after = advance(doPremiumAction(birthday, "vip", "studio", ["vip"]));
  assert.equal(after.age, 6);
  assert.equal(after.premium.vip.origin, "studio");
  const legacy = JSON.parse(encodeSave(after));
  delete legacy.familyDramaFrom;
  const loaded = deserialize(JSON.stringify({ version: 1, life: JSON.stringify(legacy), album: [] }));
  assert.equal(loaded.life.lifeSystems.familyDrama.from, after.commands.length);
  const session = { ...loaded, album: [start(10)], vip: { active: 0, parked: [null, start(11), start(12)] } };
  assert.equal(rewindLife(session, ["vampire"]), session);
  const rewound = rewindLife(session, ["vip"]);
  assert.equal(rewound.life.age, 5);
  assert.deepEqual(rewound.life.commands, birthday.commands);
  assert.deepEqual(rewound.life.history, birthday.history);
  assert.deepEqual(rewound.life.stats, birthday.stats);
  assert.equal(rewound.life.cash, birthday.cash);
  assert.equal(rewound.life.premium?.vip, undefined);
  assert.equal(rewound.vip, session.vip);
  assert.equal(rewound.album, session.album);
  assert.equal(encodeSave(deserialize(serialize(rewound)).life), encodeSave(rewound.life));
});

test("VIP rewind can restore a life that ended in its first year", () => {
  const birth = start(733, "sofia");
  const death = advance(birth);
  assert.equal(death.death?.age, 0);
  const rewound = rewindLife({ life: death, album: [] }, ["vip"]);
  assert.equal(rewound.life.finished, false);
  assert.deepEqual(rewound.life.history, birth.history);
  assert.equal(rewindLife(rewound, ["vip"]), rewound);
});

test("v1 imports still work, v2 round-trips both parked branches and rejects an invalid active slot", () => {
  const first = game(134);
  const legacy = serialize(first);
  assert.equal(JSON.parse(legacy).version, 1);
  assert.equal(deserialize(legacy).life.seed, 134);
  const branched = createLifeInSlot(createLifeInSlot(first, start(135), 1), start(136), 2);
  const updated = serialize(branched);
  assert.equal(JSON.parse(updated).version, 2);
  const copy = deserialize(updated);
  assert.equal(copy.vip.active, 2);
  assert.deepEqual(copy.vip.parked.map(life => life?.seed ?? null), [134, 135, null]);
  const tampered = JSON.parse(updated);
  tampered.vip.parked[2] = tampered.life;
  assert.equal(deserialize(JSON.stringify(tampered)), null);
});

test("restore prefers backup slots while preserving overflow and a replaced active life in the album", () => {
  const old = createLifeInSlot(createLifeInSlot(game(1), start(2), 1), start(3), 2);
  const backup = createLifeInSlot(game(4), start(5), 1);
  const restored = restoreSession(old, backup);
  assert.equal(restored.life.seed, 5);
  assert.equal(restored.vip.active, 1);
  assert.deepEqual(restored.vip.parked.map(life => life?.seed ?? null), [4, null, 1]);
  assert.deepEqual(restored.album.map(life => life.seed).sort(), [2, 3]);
  const legacyRestored = restoreSession(restored, game(6));
  assert.equal(legacyRestored.vip.active, 1);
  assert.deepEqual(legacyRestored.vip.parked.map(life => life?.seed ?? null), [4, null, 1]);
  assert.deepEqual(legacyRestored.album.map(life => life.seed).sort(), [2, 3, 5]);
});
const pendingPacks = ["vip", "actor", "politics", "vampire"];

function enabledActions(life, pack) {
  return premiumView(life, pack).actions.filter(action => !action.disabled).map(action => action.id);
}

function pendingContract(seed) {
  let life = onBirthday(seed, 18, "sofia");
  const act = id => { life = doPremiumAction(life, "actor", id, pendingPacks); };
  act("train.stage");
  const auditions = enabledActions(life, "actor").filter(id => id.startsWith("audition."));
  for (const id of auditions) {
    act(id);
    if (life.premium?.actor?.offer) return life;
  }
}

function pendingRitual(seed) {
  let life = onBirthday(seed, 18, "sofia");
  const act = id => { life = doPremiumAction(life, "vampire", id, pendingPacks); };
  act("vampire.awaken.legacy");
  for (const id of ["friend", "rumi", "niki"]) {
    act("vampire.invite." + id);
    if (life.premium?.vampire?.ritual) return life;
  }
}

function pendingRunoff(seed) {
  let life = onBirthday(seed, 18, "sofia");
  const act = id => { life = doPremiumAction(life, "politics", id, pendingPacks); };
  for (let year = 0; year < 12 && !life.finished; year++) {
    act("community");
    act("candidate.mayor");
    act("campaign.register");
    act("canvass");
    act("debate");
    act("vote");
    if (life.premium?.politics?.campaign?.runoff !== undefined) return life;
    if (life.premium?.politics?.mandate) return;
    const next = advance(life);
    if (next === life) return;
    life = next;
  }
}

function findPending(factory) {
  for (let seed = 1; seed <= 60; seed++) {
    const candidate = factory(seed);
    if (candidate) return candidate;
  }
  assert.fail("no pending decision in the deterministic seed range");
}

for (const [kind, pack, factory, resolve] of [
  ["contract", "actor", pendingContract, "decline"],
  ["ritual", "vampire", pendingRitual, "vampire.ritual.cancel"],
  ["runoff", "politics", pendingRunoff, "runoff.vote"],
]) {
  test("VIP restores and forks the exact pending " + kind, () => {
    const life = findPending(factory);
    const original = { life, album: [] };
    const point = forkDecisionChoices(original).find(checkpoint => checkpoint.kind === kind);
    assert.deepEqual(point, { age: life.age, index: life.commands.length, kind });
    const parked = createLifeInSlot(original, start(261), 1);
    const backup = deserialize(serialize(parked));
    assert.ok(backup);
    const resumed = moveLifeSlot(backup, 0);
    assert.equal(encodeSave(resumed.life), encodeSave(life));
    assert.deepEqual(resumed.life.premium[pack], life.premium[pack]);
    const changed = doPremiumAction(resumed.life, pack, resolve, pendingPacks);
    assert.notEqual(changed, resumed.life);
    const source = { ...resumed, life: changed };
    assert.ok(forkDecisionChoices(source).some(checkpoint => checkpoint.index === point.index && checkpoint.kind === kind));
    assert.equal(forkLifeAtCheckpoint(source, point.index + 1, 2), source);
    const forked = forkLifeAtCheckpoint(source, point.index, 2);
    assert.equal(forked.life.age, life.age);
    assert.deepEqual(forked.life.premium[pack], life.premium[pack]);
    assert.deepEqual(forked.vip.parked[0].premium[pack], changed.premium[pack]);
    assert.equal(forked.vip.parked[1].seed, 261);
    const roundTrip = deserialize(serialize(forked));
    assert.ok(roundTrip);
    assert.deepEqual(roundTrip.life.premium[pack], life.premium[pack]);
    assert.deepEqual(roundTrip.vip.parked[0].premium[pack], changed.premium[pack]);
  });
}

test("a deferred ritual remains a distinct checkpoint when it is carried across a birthday", () => {
  const original = findPending(pendingRitual);
  const deferred = doPremiumAction(original, "vampire", "vampire.ritual.defer", pendingPacks);
  assert.notEqual(deferred, original);
  const scheduled = advance(deferred);
  assert.equal(scheduled.age, original.age + 1);
  assert.equal(scheduled.premium.vampire.ritual.dueAge, scheduled.age);
  const dismissed = doPremiumAction(scheduled, "vampire", "vampire.ritual.cancel", pendingPacks);
  assert.notEqual(dismissed, scheduled);
  const later = advance(dismissed);
  const current = { life: later, album: [] };
  const entry = forkDecisionChoices(current).find(point => point.age === scheduled.age && point.kind === "ritual");
  assert.ok(entry);
  const fork = forkLifeAtCheckpoint(current, entry.index);
  assert.deepEqual(fork.life.premium.vampire.ritual, scheduled.premium.vampire.ritual);
  assert.equal(fork.vip.parked[0].premium.vampire.ritual, null);
});
