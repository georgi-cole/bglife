import assert from "node:assert/strict";
import test from "node:test";
import { avatarPalettes, avatarPresets, defaultAvatar, defaultMaleAvatar, getAvatarLook, getAvatarTreatments } from "../src/avatar.ts";
import { drawAvatar } from "../src/avatarArt.ts";
import { decodeSave, doAction, doPremiumAction, encodeSave, newLife, startCareerLife } from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import { applyLooks, closeLooks, currentWardrobe, getLifeAvatarLook, looksComparison, looksNeedsAppearanceApproval, looksPrice, looksView, wardrobeComparison, wearWardrobe } from "../src/premiumLooks.ts";
import { premiumDisplayView } from "../src/premiumGameplay.ts";
import { wardrobeCollections, wardrobeSlots } from "../src/premiumWardrobe.ts";

function character(age = 45, avatar = defaultAvatar) {
  return { ...newLife(783128, avatar, "sofia"), age, cash: 200_000 };
}

function withLooks(life, update) {
  assert.ok(update);
  return {
    ...life,
    cash: life.cash + (update.cashDelta ?? 0),
    premium: { ...life.premium, aesthetics: update.state },
  };
}

function portraitOperations(look, region) {
  const operations = [];
  const painter = Object.fromEntries(["save", "restore", "translate", "scale", "setOpacity", "clip",
    "fillPath", "strokePath", "fillEllipse", "fillRect"]
    .map(name => [name, (...args) => operations.push([name, ...args])]));
  drawAvatar(painter, look, region, 152);
  return operations;
}

function portraitSignature(look, region) {
  return JSON.stringify(portraitOperations(look, region));
}

test("every named aesthetics procedure visibly applies over a wardrobe and expires at the next birthday", () => {
  for (const avatar of [defaultAvatar, defaultMaleAvatar]) {
    const presentation = avatar.presentation ?? "female";
    const outfit = wardrobeCollections[presentation].find(piece => piece.slot === "outfit");
    const base = character(45, avatar);
    const inWardrobe = withLooks(base, wearWardrobe(base, undefined, outfit.id, presentation));
    const original = getLifeAvatarLook(inWardrobe);
    for (const id of ["lip-filler", "lip-filler-defined", "cheek-contour", "botox", "extensions", "lashes", "brows"]) {
      assert.ok(looksView(inWardrobe).actions.find(action => action.id === id && !action.disabled), id);
      const preview = getLifeAvatarLook(inWardrobe, { previewProcedure: id });
      const update = applyLooks(inWardrobe, inWardrobe.premium.aesthetics, id);
      const changed = withLooks(inWardrobe, update);
      const current = getLifeAvatarLook(changed);
      assert.equal(changed.cash, inWardrobe.cash - looksPrice(id));
      assert.deepEqual(changed.avatar, avatar);
      assert.deepEqual(changed.stats, base.stats);
      assert.deepEqual(current.traits, original.traits);
      assert.deepEqual(current.wardrobe, original.wardrobe);
      assert.deepEqual(current, preview);
      for (const region of ["portrait", "badge"]) {
        assert.notEqual(portraitSignature(current, region), portraitSignature(original, region), id + " " + region);
      }
      assert.equal(applyLooks(changed, changed.premium.aesthetics, id), null, id);
      const nextYear = { ...changed, age: 46, premium: JSON.parse(JSON.stringify(changed.premium)) };
      assert.deepEqual(getLifeAvatarLook(nextYear), getLifeAvatarLook({ ...inWardrobe, age: 46 }));
      assert.equal(looksView(nextYear).facts.length, 0);
    }
  }
});

test("salon and injectables have independent age and eligibility checks", () => {
  const minor = character(17);
  const teenSalon = applyLooks(minor, undefined, "lashes");
  assert.ok(teenSalon);
  assert.equal(applyLooks(minor, undefined, "lip-filler"), null);
  assert.equal(applyLooks(character(12), undefined, "lashes"), null);
  assert.ok(applyLooks(character(18), undefined, "lip-filler"));
  assert.equal(applyLooks({ ...character(18), cash: 20_000 }, undefined, "lip-filler"), null);
  assert.equal(applyLooks({ ...character(18), stats: { ...minor.stats, health: 59 } }, undefined, "botox"), null);
  const pregnancy = { ...character(25), lifeSystems: {
    ...minor.lifeSystems,
    reproduction: { ...minor.lifeSystems.reproduction, pregnancy: { mother: { id: "player" } } },
  } };
  assert.equal(applyLooks(pregnancy, undefined, "cheek-contour"), null);
  assert.ok(applyLooks(pregnancy, undefined, "brows"));
  assert.equal(applyLooks(character(), undefined, "__proto__"), null);
});

test("wardrobe saves exact collection pieces and allows mixing without rewriting the avatar", () => {
  for (const [presentation, pieces] of Object.entries(wardrobeCollections)) {
    const baseAvatar = presentation === "female" ? defaultAvatar : defaultMaleAvatar;
    for (const age of [13, 18, 35, 65, 251]) {
      const base = character(age, { ...baseAvatar, skin: avatarPalettes.skin.at(-1).id });
      let life = base;
      for (const item of pieces) {
        life = withLooks(life, wearWardrobe(life, life.premium?.aesthetics, item.id, presentation));
        assert.equal(currentWardrobe(life)[item.slot], item.id);
        assert.equal(getLifeAvatarLook(life).wardrobe[item.slot], item.id);
        assert.equal(wearWardrobe(life, life.premium.aesthetics, item.id, presentation === "female" ? "male" : "female"), null);
      }
      assert.equal(Object.values(currentWardrobe(life)).filter(Boolean).length, Object.keys(wardrobeSlots).length);
      assert.deepEqual(life.avatar, base.avatar);
    }
  }
});

test("extensions conflict with short cuts and legacy filler keeps its second year", () => {
  const shortLife = character(24, { ...defaultMaleAvatar, hair: "buzz" });
  assert.equal(applyLooks(shortLife, undefined, "extensions"), null);
  const longLife = withLooks(shortLife, wearWardrobe(shortLife, undefined, "loose-curtains", "male"));
  const extended = withLooks(longLife, applyLooks(longLife, longLife.premium.aesthetics, "extensions"));
  assert.ok(getLifeAvatarLook(extended).procedures.extensions);
  assert.equal(wearWardrobe(extended, extended.premium.aesthetics, "textured-crop", "male"), null);
  assert.equal(getLifeAvatarLook(extended, { wardrobe: { hair: "textured-crop" } }).procedures.extensions, false);
  const legacy = { ...character(36), history: [{ kind: "action", id: "aesthetics.filler", age: 35 }] };
  assert.ok(getAvatarTreatments(legacy.history, 36).some(treatment => treatment.effect === "volume"));
  assert.ok(getLifeAvatarLook(legacy).lipVolume > getAvatarLook(legacy.avatar, 36).lipVolume);
  assert.deepEqual(getLifeAvatarLook({ ...legacy, age: 37 }), getLifeAvatarLook(character(37)));
});


test("visible acting contracts delay appearance appointments while voice work leaves them available", () => {
  const life = character(28);
  const filmed = { ...life, premium: { actor: { contract: { medium: "screen" } } } };
  assert.equal(applyLooks(filmed, undefined, "brows"), null);
  assert.match(looksView(filmed).actions.find(action => action.id === "brows").disabled.en, /contract/);
  assert.equal(looksNeedsAppearanceApproval(filmed), true);
  const negotiated = { ...filmed, premium: { actor: { contract: { medium: "screen", allowAppearanceChange: true } } } };
  assert.equal(looksNeedsAppearanceApproval(negotiated), false);
  assert.ok(applyLooks(negotiated, undefined, "brows"));
  assert.equal(applyLooks(negotiated, undefined, "brows", 1), null);
  const voice = { ...life, premium: { actor: { contract: { medium: "voice" } } } };
  assert.ok(applyLooks(voice, undefined, "brows"));
  const stage = { ...life, premium: { actor: { contract: { medium: "theatre" } } } };
  assert.ok(applyLooks(stage, undefined, "brows"));
  assert.equal(applyLooks(stage, undefined, "brows", 1), null);
});

test("Kravolak appearance ages slowly while appointments expire on the chronological birthday", () => {
  const life = { ...character(79), premium: { vampire: { awakenedAt: 25 } } };
  assert.equal(getLifeAvatarLook(life).stage.id, "youngAdult");
  const treated = withLooks(life, applyLooks(life, undefined, "botox"));
  assert.equal(getLifeAvatarLook(treated).procedures.lines, true);
  const nextYear = { ...treated, age: 80 };
  assert.equal(getLifeAvatarLook(nextYear).stage.id, "youngAdult");
  assert.equal(getLifeAvatarLook(nextYear).procedures.lines, false);
});

test("normal game commands check each entitlement and reconstruct the visible look after save and aging", () => {
  let life = startCareerLife(newLife(108, defaultAvatar, "sofia"));
  for (let year = 0; year < 18; year++) life = playYear(life);
  assert.equal(life.age, 18);
  const owned = ["after-eight-female", "aesthetics"];
  assert.equal(doPremiumAction(life, "aesthetics", "lip-filler", ["after-eight-female"]), life);
  assert.equal(doPremiumAction(life, "after-eight-male", "loose-curtains", owned), life);
  const dressed = doPremiumAction(life, "after-eight-female", "plum-line", owned);
  assert.equal(currentWardrobe(dressed).makeup, "plum-line");
  const styled = doPremiumAction(dressed, "aesthetics", "lip-filler-defined", owned);
  assert.equal(styled.cash, life.cash - looksPrice("lip-filler-defined"));
  const reloaded = decodeSave(encodeSave(styled));
  assert.ok(reloaded);
  assert.deepEqual(getLifeAvatarLook(reloaded), getLifeAvatarLook(styled));
  const aged = playYear(reloaded);
  assert.equal(aged.age, 19);
  assert.equal(getLifeAvatarLook(aged).procedures.lips, 0);
  assert.equal(getLifeAvatarLook(aged).wardrobe.makeup, "plum-line");
});

test("wardrobe commands persist a mixed look and remove an individual piece", () => {
  let life = startCareerLife(newLife(783128, defaultAvatar, "sofia"));
  while (life.age < 18) life = playYear(life);
  const product = "after-eight-female";
  const pieces = {
    hair: "xxl-waves", hairColor: "mocha-balayage", liner: "emerald-cut", lashes: "cat-eye-clusters",
    hairAccessory: "pearl-barrette", jewelry: "gold-hoops",
  };
  assert.equal(doPremiumAction(life, product, pieces.hairColor, []), life);
  for (const id of Object.values(pieces)) life = doPremiumAction(life, product, id, [product]);
  const reloaded = decodeSave(encodeSave(life));
  assert.ok(reloaded);
  for (const [slot, id] of Object.entries(pieces)) assert.equal(currentWardrobe(reloaded)[slot], id);
  const changed = doPremiumAction(reloaded, product, pieces.lashes, [product]);
  assert.equal(currentWardrobe(changed).lashes, undefined);
  assert.equal(currentWardrobe(changed).liner, pieces.liner);
  assert.equal(currentWardrobe(playYear(changed)).hairColor, pieces.hairColor);
});

test("incompatible hair offers two before-and-after styles with one charge and restores the original hair", () => {
  const cases = [
    [defaultAvatar, "bun", "female", ["extensions.silk-wave", "extensions.city-layers"]],
    [defaultMaleAvatar, "buzz", "male", ["extensions.loose-curtains", "extensions.brushed-back"]],
  ];
  for (const [avatar, hair, presentation, styles] of cases) {
    const life = character(37, { ...avatar, hair });
    const shortHairId = presentation === "female" ? "low-knot" : "textured-crop";
    const original = withLooks(life, wearWardrobe(life, undefined, shortHairId, presentation));
    assert.ok(looksView(original).actions.find(action => action.id === "extensions").disabled);
    assert.deepEqual(looksView(original).actions.filter(action => action.id.startsWith("extensions.")).map(action => action.id), styles);
    assert.equal(looksView(original, undefined, 1).actions.some(action => action.id.startsWith("extensions.")), false);
    assert.equal(applyLooks(original, original.premium.aesthetics, styles[0], 1), null);
    const comparison = looksComparison(original, styles[0]);
    assert.equal(comparison.before.wardrobe.hair, shortHairId);
    assert.equal(comparison.after.wardrobe.hair, styles[0].split(".")[1]);
    assert.equal(comparison.after.procedures.extensions, true);
    assert.equal(comparison.before.hair, comparison.after.hair);
    const applied = withLooks(original, applyLooks(original, original.premium.aesthetics, styles[0]));
    assert.deepEqual(getLifeAvatarLook(applied), comparison.after);
    assert.equal(applied.cash, original.cash - looksPrice("extensions"));
    assert.equal(currentWardrobe(applied).hair, shortHairId);
    assert.equal(applyLooks(applied, applied.premium.aesthetics, styles[1]), null);
    const birthday = { ...applied, age: 38 };
    assert.equal(getLifeAvatarLook(birthday).procedures.extensions, false);
    assert.equal(getLifeAvatarLook(birthday).wardrobe.hair, shortHairId);
  }
});

test("each compatible cut renders a fitted extension silhouette with its chosen dye", () => {
  const silhouettes = new Map();
  const cases = [
    ...avatarPresets.hair.map(({ id }) => [id, character(34, { ...defaultAvatar, hair: id })]),
    ...Object.entries(wardrobeCollections).flatMap(([presentation, pieces]) => {
      const avatar = presentation === "female" ? defaultAvatar : defaultMaleAvatar;
      const base = character(34, avatar);
      const dyed = withLooks(base, wearWardrobe(base, undefined, "mocha-balayage", presentation));
      return pieces.filter(piece => piece.slot === "hair").map(({ id }) =>
        [id, withLooks(dyed, wearWardrobe(dyed, dyed.premium.aesthetics, id, presentation))]);
    }),
  ];
  for (const [id, life] of cases) {
    const active = applyLooks(life, life.premium?.aesthetics, "extensions");
    if (!active) continue;
    const comparison = looksComparison(life, "extensions");
    assert.deepEqual(comparison.after, getLifeAvatarLook(withLooks(life, active)), id);
    assert.equal(comparison.after.wardrobe?.hairColor, comparison.before.wardrobe?.hairColor, id);
    const baseOutline = portraitOperations(comparison.before, "portrait").find(([op]) => op === "fillPath")[1];
    const extended = portraitOperations(comparison.after, "portrait");
    const outline = extended.find(([op]) => op === "fillPath")[1];
    assert.notEqual(outline, baseOutline, id);
    assert.ok(extended.some(([op, art]) => op === "clip" && art === outline), id);
    silhouettes.set(id, outline);
  }
  assert.ok(silhouettes.has("brushed-back") && silhouettes.has("silk-wave") && silhouettes.has("curly-wolf"));
  assert.equal(new Set(silhouettes.values()).size, silhouettes.size, "each compatible cut owns its outline");
});

test("wardrobe previews show the exact added or removed piece without committing it", () => {
  const life = character(30);
  const before = encodeSave(life);
  const add = wardrobeComparison(life, "female", "mocha-balayage");
  assert.equal(add.equipped, false);
  assert.equal(add.previewAge, life.age);
  assert.equal(encodeSave(life), before);
  const dressed = withLooks(life, wearWardrobe(life, undefined, "mocha-balayage", "female"));
  assert.deepEqual(add.after, getLifeAvatarLook(dressed));
  const remove = wardrobeComparison(dressed, "female", "mocha-balayage");
  assert.equal(remove.equipped, true);
  assert.deepEqual(remove.after, getLifeAvatarLook(life));
  const child = wardrobeComparison(character(7), "female", "mocha-balayage");
  assert.equal(child.appearanceAge, 7);
  assert.equal(child.previewAge, 13);
  assert.equal(child.after.wardrobe.hairColor, "mocha-balayage");
});

test("partial pregnancy turns and a cancelled or unopened preview leave the same earnings and effects", () => {
  const life = character(30);
  const before = encodeSave(life);
  const comparison = looksComparison(life, "lashes");
  assert.notDeepEqual(comparison.before, comparison.after);
  assert.equal(encodeSave(life), before);
  const applied = withLooks(life, applyLooks(life, undefined, "lashes"));
  const pregnancy = { mother: { id: "player" }, gestation: 2 };
  const during = { ...applied, lifeSystems: {
    ...applied.lifeSystems, reproduction: { ...applied.lifeSystems.reproduction, pregnancy },
  } };
  assert.equal(getLifeAvatarLook(during).procedures.lashes, true);
  assert.equal(getLifeAvatarLook({ ...during, age: during.age + 1 }).procedures.lashes, false);
});

test("moving through the normal game action preserves the specific wardrobe item after restart", () => {
  let life = startCareerLife(newLife(783128, defaultAvatar, "sofia"));
  for (let year = 0; year < 18; year++) life = playYear(life);
  const dressed = doPremiumAction(life, "after-eight-female", "plum-line", ["after-eight-female"]);
  const moved = doAction(dressed, "move.varna");
  assert.equal(moved.city, "varna");
  assert.equal(currentWardrobe(moved).makeup, "plum-line");
  assert.equal(currentWardrobe(decodeSave(encodeSave(moved))).makeup, "plum-line");
});

test("earrings and eyewear layer independently and preserve the meaning of older commands", () => {
  let life = startCareerLife(newLife(108, defaultAvatar, "sofia"));
  while (life.age < 18) life = playYear(life);
  const pack = "after-eight-female";
  const wear = (s, id) => doPremiumAction(s, pack, id, [pack]);
  const actions = premiumDisplayView(life, pack).actions.map(action => action.id);
  assert.ok(actions.includes("earrings.gold-hoops") && actions.includes("amber-tortoise"));
  assert.ok(!actions.includes("tortoise-frames") && !actions.includes("gold-hoops"));
  const oldEarrings = wear(life, "gold-hoops");
  const oldGlasses = wear(oldEarrings, "tortoise-frames");
  const oldSave = decodeSave(encodeSave(oldGlasses));
  assert.equal(currentWardrobe(oldSave).eyewear, "amber-tortoise");
  assert.equal(currentWardrobe(oldSave).jewelry, undefined);
  assert.equal(currentWardrobe(wear(oldGlasses, "gold-hoops")).eyewear, undefined);

  const mixed = decodeSave(encodeSave(wear(oldSave, "earrings.gold-hoops")));
  assert.equal(currentWardrobe(mixed).eyewear, "amber-tortoise");
  assert.equal(currentWardrobe(mixed).jewelry, "gold-hoops");
  const withoutGlasses = wear(mixed, "amber-tortoise");
  const withoutEarrings = wear(mixed, "earrings.gold-hoops");
  assert.equal(currentWardrobe(withoutGlasses).eyewear, undefined);
  assert.equal(currentWardrobe(withoutGlasses).jewelry, "gold-hoops");
  assert.equal(currentWardrobe(withoutEarrings).eyewear, "amber-tortoise");
  assert.equal(currentWardrobe(withoutEarrings).jewelry, undefined);
  const portrait = s => portraitSignature(getLifeAvatarLook(s), "portrait");
  assert.notEqual(portrait(mixed), portrait(withoutGlasses));
  assert.notEqual(portrait(mixed), portrait(withoutEarrings));
});

test("yearly upkeep charges once on a birthday, replays, and leaves the current effect when canceled", () => {
  let life = startCareerLife(newLife(108, defaultAvatar, "sofia"));
  while (life.age < 18) life = playYear(life);
  const pack = "aesthetics";
  const upkeep = "upkeep.brows";
  const choose = (s, id) => doPremiumAction(s, pack, id, [pack]);
  assert.equal(choose(life, upkeep), life);
  const treated = choose(life, "brows");
  const signedUp = choose(treated, upkeep);
  assert.equal(signedUp.cash, treated.cash);
  const aged = playYear(decodeSave(encodeSave(signedUp)));
  const withoutUpkeep = playYear(treated);
  assert.equal(aged.cash, withoutUpkeep.cash - Math.round(looksPrice("brows") * .55));
  assert.equal(getLifeAvatarLook(aged).procedures.brows, true);
  assert.equal(getLifeAvatarLook(withoutUpkeep).procedures.brows, false);
  assert.equal(aged.history.filter(event => event.id === "premium-aesthetics-salon-upkeep-18").length, 1);
  assert.equal(aged.cash, decodeSave(encodeSave(aged)).cash);
  const canceled = choose(aged, upkeep);
  assert.equal(getLifeAvatarLook(canceled).procedures.brows, true);
  assert.equal(getLifeAvatarLook(playYear(canceled)).procedures.brows, false);
});

test("upkeep lapses with a reason when the next appointment cannot be paid or approved", () => {
  let life = character();
  life = withLooks(life, applyLooks(life, undefined, "lip-filler-defined"));
  life = withLooks(life, applyLooks(life, life.premium.aesthetics, "upkeep.lip-filler"));
  const state = life.premium.aesthetics;
  const declined = closeLooks({ ...life, stats: { ...life.stats, health: 59 } }, state, false, 2);
  assert.equal(declined.cashDelta, 0);
  assert.equal(declined.state.upkeep["lip-filler"], undefined);
  assert.match(declined.events[0].text.en, /health event/);
  const failed = closeLooks({ ...life, cash: 0 }, state, false, 2);
  assert.equal(failed.cashDelta, 0);
  assert.equal(failed.state.upkeep["lip-filler"], undefined);
  assert.match(failed.events[0].text.en, /funds/);
  const renewed = closeLooks(life, state, false, 2);
  assert.equal(renewed.cashDelta, -Math.round(looksPrice("lip-filler-defined") * .55));
  assert.deepEqual(renewed.state.procedures["lip-filler"], { age: life.age + 1, intensity: 2 });
});
