import assert from "node:assert/strict";
import test from "node:test";
import { decodeSave, doPremiumAction, encodeSave, playYear } from "../src/engine.ts";
import { getLifeAvatarLook } from "../src/premiumLooks.ts";

// Captured from the original PR #23 branch at ef6f7c0 before rules 2.
const legacyCommands = [
  {"age":0,"kind":"premium","rules":1,"pack":"vip","id":"studio"},
  {"age":0,"kind":"year","cityEvent":{"id":"life-birthday-helper","month":12,"weather":"snow"},"contactLives":1},
  {"age":1,"kind":"year","cityEvent":{"id":"life-toddler-buttons","month":2,"weather":"snow"},"contactLives":1},
  {"age":2,"kind":"year","cityEvent":{"id":"life-toddler-name","month":11,"weather":"rain"},"contactLives":1},
  {"age":3,"kind":"year","cityEvent":{"id":"life-preschool-cubby","month":9,"weather":"clear"},"contactLives":1},
  {"age":4,"kind":"year","cityEvent":{"id":"life-window-gardener","month":4,"weather":"rain"},"contactLives":1},
  {"age":5,"kind":"year","cityEvent":{"id":"life-sibling-secret","month":3,"weather":"rain"},"contactLives":1},
  {"age":6,"kind":"year","cityEvent":{"id":"life-first-class-flowers","month":9,"weather":"rain"},"contactLives":1},
  {"age":7,"kind":"year","cityEvent":{"id":"occasion","month":9,"weather":"clear","day":17},"contactLives":1},
  {"age":8,"kind":"year","cityEvent":{"id":"life-neighbour-recipe","month":12,"weather":"snow"},"contactLives":1},
  {"age":9,"kind":"year","cityEvent":{"id":"childhood","month":5,"weather":"clear"},"contactLives":1},
  {"age":10,"kind":"year","cityEvent":{"id":"life-rain-stand","month":6,"weather":"heat"},"contactLives":1},
  {"age":11,"kind":"year","cityEvent":{"id":"life-school-shortcut","month":5,"weather":"clear"},"contactLives":1},
  {"age":12,"kind":"year","cityEvent":{"id":"story","month":1,"weather":"clear"},"contactLives":1},
  {"age":13,"kind":"year","cityEvent":{"id":"life-teen-field-photo","month":12,"weather":"rain"},"contactLives":1},
  {"age":14,"kind":"year","cityEvent":{"id":"day-trip","month":8,"weather":"clear"},"contactLives":1},
  {"age":15,"kind":"year","cityEvent":{"id":"life-teen-coat","month":5,"weather":"clear"},"contactLives":1},
  {"age":16,"kind":"year","cityEvent":{"id":"life-teen-quiet","month":5,"weather":"clear"},"contactLives":1},
  {"age":17,"kind":"year","cityEvent":null,"contactLives":1},
  {"age":18,"kind":"premium","rules":1,"pack":"rentals","id":"rentals.buy.tryavna.cash"},
  {"age":18,"kind":"premium","rules":1,"pack":"rentals","id":"rentals.list.1"},
  {"age":18,"kind":"premium","rules":1,"pack":"rentals","id":"rentals.lease.1.stable"},
  {"age":18,"kind":"premium","rules":1,"pack":"writer","id":"start.poetry","input":"Тихата улица"},
  {"age":18,"kind":"premium","rules":1,"pack":"writer","id":"draft.w1"},
  {"age":18,"kind":"premium","rules":1,"pack":"creator","id":"open.short"},
  {"age":18,"kind":"premium","rules":1,"pack":"vampire","id":"vampire.awaken.legacy"},
  {"age":18,"kind":"premium","rules":1,"pack":"after-eight-female","id":"plum-line"},
  {"age":18,"kind":"premium","rules":1,"pack":"aesthetics","id":"lip-filler-defined"},
  {"age":18,"kind":"year","cityEvent":{"id":"life-adult-quiet-gift","month":10,"weather":"rain"},"contactLives":1},
];

const legacy = {
  "format": "bglife.chapter",
  "seed": 783128,
  "avatar": {
    "face": "oval",
    "hair": "waves",
    "eyes": "almond",
    "brows": "soft",
    "lips": "bow",
    "skin": "peach",
    "hairColor": "chestnut",
    "eyeColor": "hazel"
  },
  "familyEventsFrom": 0,
  "familyPlayFrom": 0,
  "careerFrom": 0,
  "version": 4,
  "content": "bulgarian-career-1",
  "birthCity": "sofia",
  "profile": {
    "name": "Мила Иванова",
    "talent": "none",
    "vip": true,
    "wealthy": true,
    "disposition": null
  }
};
const journal = [
  ["premium-vip-studio",0,0],
  ["premium-vip-studio-7",7,0],
  ["premium-vip-studio-15",15,0],
  ["premium-rentals-rentals.buy.tryavna.cash",18,-3280000],
  ["premium-rentals-rentals.list.1",18,0],
  ["premium-rentals-rentals.lease.1.stable",18,0],
  ["premium-writer-start.poetry",18,0],
  ["premium-writer-draft.w1",18,0],
  ["premium-creator-open.short",18,0],
  ["premium-vampire-vampire.awaken.legacy",18,0],
  ["premium-after-eight-female-plum-line",18,0],
  ["premium-aesthetics-lip-filler-defined",18,-39000],
  ["premium-rentals-rentals.annual",18,191908],
  ["premium-vip-studio-18",18,0],
];
const raw = JSON.stringify({ ...legacy, commands: legacyCommands });

test("original premium rules replay the same journal and cents through a v2 engine", () => {
  const life = decodeSave(raw);
  assert.ok(life);
  assert.equal(life.age, 19);
  assert.equal(life.cash, 96943408);
  assert.deepEqual(life.premium.rentals.lastYear, {"age":18,"rentalIncome":214908,"operatingPaid":23000,"mortgagePaid":0,"net":191908});
  assert.deepEqual(life.premium.rentals.properties[0].lease, {"tenant":"stable","annualRent":214908,"deposit":17909,"endsAt":21,"arrears":0,noticeAt:undefined,planAt:undefined});
  assert.deepEqual(life.premium.creator.audience, {"core":0,"casual":0,"new":0});
  assert.equal(life.premium.writer.works[0].title, "Тихата улица");
  assert.equal(life.premium.vampire.awakenedAt, 18);
  assert.equal(getLifeAvatarLook(life).wardrobe.makeup, "plum-line");
  assert.equal(getLifeAvatarLook(life).procedures.lips, 0);
  assert.deepEqual(life.history.filter(row => row.id.startsWith("premium-")).map(row => [row.id, row.age, row.cashDelta]), journal);
  assert.deepEqual(JSON.parse(encodeSave(life)).commands, legacyCommands);

  const modern = doPremiumAction(life, "rentals", "rentals.visit.1", ["rentals"]);
  assert.notEqual(modern, life);
  assert.equal(modern.commands.at(-1).rules, 2);
  assert.deepEqual(modern.commands.slice(0, -1), legacyCommands);
  assert.equal(modern.premium.rules.rentals, 2);
  assert.equal(modern.premium.rules.writer, undefined);
  const ageTwenty = playYear(modern);
  assert.equal(ageTwenty.age, 20);
  assert.ok(ageTwenty.premium.rentals.lastYear.taxPaid >= 0);
  assert.deepEqual(decodeSave(encodeSave(ageTwenty)), ageTwenty);
});
