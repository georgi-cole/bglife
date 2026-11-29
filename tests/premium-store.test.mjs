import assert from "node:assert/strict";
import test from "node:test";
import { avatarPalettes, defaultAvatar, defaultMaleAvatar, getAvatarLook } from "../src/avatar.ts";
import { drawAvatar } from "../src/avatarArt.ts";
import { storePortrait, storeProducts, wardrobeStages } from "../src/premiumStore.ts";
import { fitWardrobe, toggleWardrobePiece, wardrobeCollections, wardrobeOpeningLook } from "../src/premiumWardrobe.ts";

function portraitSignature(look, region) {
  const operations = [];
  const painter = {};
  for (const method of ["save", "restore", "translate", "scale", "setOpacity", "clip", "fillPath", "strokePath", "fillEllipse", "fillRect"]) {
    painter[method] = (...args) => operations.push([method, ...args]);
  }
  drawAvatar(painter, look, region, 152);
  return JSON.stringify(operations);
}

test("the store lists eight independent packs and two distinct 12-piece collections", () => {
  assert.deepEqual(storeProducts.filter(product => product.category === "packs").map(product => product.id),
    ["vip", "rentals", "creator", "vampire", "actor", "politics", "writer", "aesthetics"]);
  assert.deepEqual(storeProducts.filter(product => product.category === "wardrobe").map(product => product.presentation),
    ["female", "male"]);
  const ids = Object.values(wardrobeCollections).flat().map(piece => piece.id);
  assert.equal(new Set(ids).size, 24);
  for (const collection of Object.values(wardrobeCollections)) {
    assert.deepEqual(Object.groupBy(collection, piece => piece.slot).hair.length, 4);
    assert.equal(collection.length, 12);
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
    assert.ok(Object.values(fitWardrobe(wardrobeOpeningLook[other], presentation, stage)).every(value => value === undefined));
    const [first, next] = wardrobeCollections[presentation];
    const initial = wardrobeOpeningLook[presentation];
    const firstSelection = toggleWardrobePiece({}, first);
    const secondSelection = toggleWardrobePiece(firstSelection, next);
    assert.equal(secondSelection.hair, next.id);
    assert.equal(toggleWardrobePiece(secondSelection, next).hair, undefined);
    assert.notEqual(initial, secondSelection);
  }
});
