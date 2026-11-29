import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { advance, encodeSave, giveUp, newLife, startCareerLife } from "../src/engine.ts";
import { archiveLifeSlot, createLifeInSlot, forkBirthdayChoices, forkLifeAtBirthday, moveLifeSlot, vipSlots } from "../src/premiumLives.ts";
import { deserialize, restoreSession, serialize } from "../src/sessionCodec.ts";

const start = (seed, city = "varna") => startCareerLife(newLife(seed, defaultAvatar, city));
const game = seed => ({ life: start(seed), album: [] });
const onBirthday = (seed, years) => {
  let life = start(seed);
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