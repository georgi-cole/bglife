import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar, defaultMaleAvatar } from "../src/avatar.ts";
import { decodeSave, doPremiumAction, encodeSave, newLife, newProfileLife, playYear, startCareerLife } from "../src/engine.ts";
import { premiumView } from "../src/premiumGameplay.ts";
import { getLifeAvatarLook } from "../src/premiumLooks.ts";
import { gameplayPacks, wardrobePacks } from "../src/premiumModel.ts";
import { commerceRestricted } from "../src/premiumPolitics.ts";

const products = [...gameplayPacks, ...wardrobePacks];
const examples = {
  vip: ["studio", 0],
  rentals: ["rentals.buy.tryavna.cash", 25],
  creator: ["open.short", 25],
  vampire: ["vampire.awaken.legacy", 25],
  actor: ["train.stage", 25],
  politics: ["community", 25],
  writer: ["start.poetry", 25, "Тихата улица"],
  aesthetics: ["lip-filler-defined", 25],
  "after-eight-female": ["plum-line", 25],
  "after-eight-male": ["loose-curtains", 25],
};

function paidBranch(product) {
  return wardrobePacks.includes(product) ? "aesthetics" : product;
}

function fixture(age, avatar = defaultAvatar, seed = 218) {
  return { ...startCareerLife(newLife(seed, avatar, "sofia")), age, cash: 25_000_000 };
}

function use(life, pack, id, owned, input) {
  const next = doPremiumAction(life, pack, id, owned, input);
  assert.notEqual(next, life, pack + "/" + id + " at age " + life.age);
  return next;
}

function ageTo(life, target) {
  for (let steps = 0; life.age < target && !life.finished && steps < target + 4; steps++) {
    const next = playYear(life);
    assert.notEqual(next, life, "could not advance at age " + life.age);
    life = next;
  }
  assert.equal(life.age, target);
  assert.equal(life.finished, false);
  return life;
}

function enabled(life, pack, id) {
  return premiumView(life, pack).actions.some(action => action.id === id && !action.disabled);
}

test("all 45 premium pairs enforce individual entitlements without changing either unlock", async context => {
  assert.equal(products.length, 10);
  let pairs = 0;
  for (const [index, first] of products.entries()) {
    for (const second of products.slice(index + 1)) {
      pairs++;
      await context.test(first + " × " + second, () => {
        let combined;
        const owned = Object.freeze([first, second]);
        for (const [product, other] of [[first, second], [second, first]]) {
          const [id, age, input] = examples[product];
          const avatar = product === "after-eight-male" || other === "after-eight-male" && product !== "after-eight-female"
            ? defaultMaleAvatar : defaultAvatar;
          const current = combined?.age === age && combined.avatar?.presentation === avatar.presentation
            ? combined : fixture(age, avatar);
          const snapshot = structuredClone(current);
          assert.equal(enabled(current, product, id), true, product + " should be eligible");
          assert.equal(doPremiumAction(current, product, id, [], input), current);
          assert.equal(doPremiumAction(current, product, id, [other], input), current);
          const next = use(current, product, id, owned, input);
          assert.deepEqual(next, doPremiumAction(current, product, id, [product], input));
          assert.deepEqual(current, snapshot);
          assert.deepEqual(owned, [first, second]);
          if (paidBranch(product) !== paidBranch(other)) {
            assert.deepEqual(next.premium[paidBranch(other)], current.premium?.[paidBranch(other)]);
          }
          assert.ok(next.premium[paidBranch(product)]);
          combined = next;
        }
      });
    }
  }
  assert.equal(pairs, 45);
});

test("VIP origins branch at fifteen and lead to different adult outcomes in a replayable life", () => {
  const owned = ["vip", "writer"];
  const selected = use(startCareerLife(newLife(783128, defaultAvatar, "sofia")), "vip", "studio", owned);
  assert.equal(doPremiumAction(selected, "vip", "sports", owned), selected);
  const teen = ageTo(selected, 15);
  const adultFamily = ageTo(use(teen, "vip", "family", owned), 19);
  const adultOwn = ageTo(use(teen, "vip", "own", owned), 19);
  assert.equal(adultFamily.cash - adultOwn.cash, 24_000);
  assert.notEqual(adultFamily.premium.vip.commitment, adultOwn.premium.vip.commitment);
  assert.equal(adultFamily.history.some(event => event.id === "premium-vip-studio-18"), true);
  assert.deepEqual(decodeSave(encodeSave(adultFamily)), adultFamily);
  assert.deepEqual(decodeSave(encodeSave(adultOwn)), adultOwn);
});

test("a vampire can wear a paid collection and temporary look through the ordinary birthday and save path", () => {
  const owned = ["vampire", "aesthetics", "after-eight-female"];
  let life = ageTo(startCareerLife(newLife(218, defaultAvatar, "sofia")), 18);
  life = use(life, "vampire", "vampire.awaken.legacy", owned);
  life = use(life, "vampire", "vampire.lore", owned);
  life = use(life, "after-eight-female", "plum-line", owned);
  life = use(life, "aesthetics", "lip-filler-defined", owned);
  assert.ok(getLifeAvatarLook(life).procedures.lips > 0);
  const aged = ageTo(life, 19);
  assert.equal(aged.premium.vampire.awakenedAt, 18);
  assert.equal(getLifeAvatarLook(aged).wardrobe.makeup, "plum-line");
  assert.equal(getLifeAvatarLook(aged).procedures.lips, 0);
  assert.deepEqual(decodeSave(encodeSave(aged)), aged);
});

test("a writer's adaptation reaches the actor and both releases reach the creator through gameplay", () => {
  const owned = ["writer", "actor", "creator"];
  let release;
  for (let seed = 1; seed <= 12 && !release; seed++) {
    let life = ageTo(startCareerLife(newProfileLife({
      seed, city: "sofia", presentation: "female", avatar: defaultAvatar,
      profile: { name: "Мила Иванова", talent: "none", vip: true, wealthy: true, disposition: null },
    })), 18);
    life = use(life, "creator", "open.short", owned);
    life = use(life, "writer", "start.novel", owned, "Последна спирка");
    life = use(life, "writer", "draft.w1", owned);
    life = use(life, "writer", "research.w1", owned);
    for (let age = 19; age <= 21; age++) {
      life = ageTo(life, age);
      life = use(life, "writer", "draft.w1", owned);
      if (age < 21) life = use(life, "writer", "research.w1", owned);
    }
    life = use(life, "writer", "edit.w1", owned);
    life = use(life, "writer", "revise.w1", owned);
    life = use(life, "writer", "publish.w1", owned);
    life = use(life, "creator", "post.release.writer", owned);
    assert.equal(life.premium.creator.last.title.bg, "Последна спирка");
    assert.equal(doPremiumAction(life, "creator", "post.release.writer", owned), life);
    life = ageTo(life, 22);
    life = use(life, "writer", "rights-screen.w1", owned);
    life = use(life, "actor", "audition.adapt-w1-screen", owned);
    if (!life.premium.actor.offer) continue;
    life = use(life, "actor", "sign.fixed", owned);
    release = ageTo(life, 25);
  }
  assert.ok(release, "no audition earned a role across the deterministic sample");
  assert.equal(release.premium.actor.credits.at(-1)?.projectId, "adapt-w1-screen");
  const shared = use(release, "creator", "post.release.actor", owned);
  assert.match(shared.premium.creator.last.title.bg, /Последна спирка/u);
  assert.deepEqual(shared.premium.writer, release.premium.writer);
  assert.deepEqual(shared.premium.actor, release.premium.actor);
  assert.deepEqual(decodeSave(encodeSave(shared)), shared);
});

test("a cabinet appointment blocks new rental, actor and creator commerce while preserving existing real estate", () => {
  const owned = ["rentals", "politics", "actor", "creator"];
  let life = fixture(35);
  life = use(life, "rentals", "rentals.buy.tryavna.cash", owned);
  life = use(life, "rentals", "rentals.list.1", owned);
  life = use(life, "rentals", "rentals.lease.1.stable", owned);
  life = use(life, "creator", "open.short", owned);
  life = use(life, "politics", "community", owned);
  life = {
    ...life,
    age: 36,
    premium: {
      ...life.premium,
      politics: { ...life.premium.politics, service: 3 },
      creator: { ...life.premium.creator, audience: { core: 3000, casual: 3000, new: 1000 } },
    },
  };
  assert.equal(enabled(life, "creator", "sponsor.sign.local"), true);
  assert.equal(enabled(life, "rentals", "rentals.buy.tryavna.cash"), true);
  const eligibleAudition = premiumView(life, "actor").actions.find(action => action.id.startsWith("audition.") && !action.disabled);
  assert.ok(eligibleAudition);
  const cabinet = premiumView(life, "politics").actions.find(action => action.id.startsWith("expert.minister.") && !action.disabled);
  assert.ok(cabinet);
  life = use(life, "politics", cabinet.id, owned);
  assert.equal(commerceRestricted(life), true);
  for (const [pack, id] of [
    ["rentals", "rentals.buy.tryavna.cash"], ["actor", eligibleAudition.id], ["creator", "sponsor.sign.local"],
  ]) {
    assert.equal(enabled(life, pack, id), false);
    assert.equal(doPremiumAction(life, pack, id, owned), life);
  }
  const annual = ageTo(life, 37);
  assert.equal(annual.premium.rentals.properties.length, 1);
  const sold = use(annual, "rentals", "rentals.sell.1", owned);
  assert.equal(sold.premium.rentals.properties.length, 0);
  const resigned = use(sold, "politics", "executive.resign", owned);
  assert.equal(commerceRestricted(resigned), false);
  assert.equal(enabled(resigned, "rentals", "rentals.buy.tryavna.cash"), true);
});