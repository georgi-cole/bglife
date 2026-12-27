import assert from "node:assert/strict";
import test from "node:test";
import { avatarPalettes, defaultAvatar, defaultMaleAvatar, getAvatarLook } from "../src/avatar.ts";
import { drawAvatar } from "../src/avatarArt.ts";
import { storePortrait, storeProducts, wardrobeStages } from "../src/premiumStore.ts";
import { fitWardrobe, toggleWardrobePiece, wardrobeCollections, wardrobeOpeningLook, wardrobeHairLengths, wardrobeItemsFor } from "../src/premiumWardrobe.ts";

function portraitSignature(look, region) {
  const operations = [];
  const painter = {};
  for (const method of ["save", "restore", "translate", "scale", "setOpacity", "clip", "fillPath", "strokePath", "fillEllipse", "fillRect"]) {
    painter[method] = (...args) => operations.push([method, ...args]);
  }
  drawAvatar(painter, look, region, 152);
  return JSON.stringify(operations);
}

test("the store keeps the existing packs and expands both wardrobe collections", () => {
  assert.deepEqual(storeProducts.filter(product => product.category === "packs").map(product => product.id),
    ["vip", "rentals", "creator", "vampire", "actor", "politics", "writer", "aesthetics"]);
  assert.deepEqual(storeProducts.filter(product => product.category === "wardrobe").map(product => product.presentation),
    ["female", "male"]);
  const ids = Object.values(wardrobeCollections).flat().map(piece => piece.id);
  assert.equal(new Set(ids).size, 116);
  for (const [presentation, collection] of Object.entries(wardrobeCollections)) {
    assert.equal(new Set(collection.map(piece => piece.id)).size, collection.length);
    const bySlot = Object.groupBy(collection, piece => piece.slot);
    assert.deepEqual(Object.fromEntries(Object.entries(bySlot).map(([slot, pieces]) => [slot, pieces.length])), {
      hair: presentation === "female" ? 16 : 14, eyes: 3, lips: 3, makeup: 8, outfit: 5, hairColor: 15,
      eyeColor: 5, lipstick: 5, liner: 8, lashes: 8, hairAccessory: 7, jewelry: 6, eyewear: 5,
    });
    const lengths = Object.keys(wardrobeHairLengths).filter(length => length !== "all");
    for (const length of lengths) assert.ok(wardrobeItemsFor(presentation, "hair", length).length > 0);
    assert.equal(lengths.flatMap(length => wardrobeItemsFor(presentation, "hair", length)).length, bySlot.hair.length);
  }
});

test("each wardrobe piece draws at every age stage from 13 through elder and keeps the avatar's colors", () => {
  for (const [presentation, pieces] of Object.entries(wardrobeCollections)) {
    const base = presentation === "male" ? defaultMaleAvatar : defaultAvatar;
    for (const age of [13, ...wardrobeStages.map(stage => stage.previewAge), 131, 250]) {
      for (const { id: skin } of avatarPalettes.skin) {
        const traits = { ...base, skin };
        const plain = storePortrait(presentation, traits, age, {});
        const fullBaseline = portraitSignature(plain, "portrait");
        const badgeBaseline = portraitSignature(plain, "badge");
        for (const piece of pieces) {
          const look = storePortrait(presentation, traits, age, { [piece.slot]: piece.id });
          assert.equal(look.wardrobe[piece.slot], piece.id);
          assert.equal(look.skin, plain.skin);
          assert.equal(look.hair, plain.hair);
          assert.equal(look.iris, plain.iris);
          assert.notEqual(portraitSignature(look, "portrait"), fullBaseline, piece.id + " at age " + age);
          assert.notEqual(portraitSignature(look, "badge"), badgeBaseline, piece.id + " at age " + age);
        }
      }
    }
  }
});

test("the preview fits the matching collection and leaves younger or incompatible portraits unmodified", () => {
  assert.equal(getAvatarLook(defaultAvatar, 12, [], wardrobeOpeningLook.female).wardrobe, undefined);
  for (const [presentation, other] of [["female", "male"], ["male", "female"]]) {
    const stage = wardrobeStages[0];
    const fitted = fitWardrobe(wardrobeOpeningLook[other], presentation, stage);
    assert.equal(fitted.eyes, undefined);
    assert.equal(fitted.outfit, undefined);
    assert.equal(fitted.hairColor, wardrobeOpeningLook[other].hairColor);
    const [first, next] = wardrobeCollections[presentation];
    const initial = wardrobeOpeningLook[presentation];
    const firstSelection = toggleWardrobePiece({}, first);
    const secondSelection = toggleWardrobePiece(firstSelection, next);
    assert.equal(secondSelection.hair, next.id);
    assert.equal(toggleWardrobePiece(secondSelection, next).hair, undefined);
    assert.notEqual(initial, secondSelection);
  }
});
