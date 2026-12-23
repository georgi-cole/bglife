import test from "node:test";
import assert from "node:assert/strict";
import { defaultAvatar } from "../src/avatar.ts";
import {
  decodeSave, doLifeActivity, doPregnancyAction, encodeSave, getEstate, nameNewborns,
  newProfileLife, playYear, startCareerLife,
} from "../src/engine.ts";
import { familyTree } from "../src/familyTree.ts";
import { healthCareStatus } from "../src/lifeHealth.ts";
import { personAvatarTraits, personName } from "../src/peopleIdentity.ts";
import { deserialize, serialize } from "../src/sessionCodec.ts";
import { continueAsHeir, heirsForSuccession, previousGeneration } from "../src/succession.ts";

function finishedParent() {
  let life = startCareerLife(newProfileLife({
    seed: 1, city: "sofia", avatar: defaultAvatar, presentation: "female",
    profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null },
  }));
  for (let turn = 0; turn < 150 && !life.finished; turn++) {
    if (healthCareStatus(life)?.urgent) life = doLifeActivity(life, "hospital.emergency");
    const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
    if (naming) {
      life = nameNewborns(life, naming.newborns.map((_, index) => ["Ива", "Ния", "Борис"][index]), naming.surnames[0]);
    } else if (notice) {
      life = doPregnancyAction(life, notice.kind === "test" ? "pregnancy-test" : "pregnancy-read");
    } else {
      if (!pregnancy) {
        if (life.age === 18) life = doLifeActivity(doLifeActivity(life, "family.tinder"), "family.time-together");
        if (life.age === 19) life = doLifeActivity(doLifeActivity(life, "family.time-together"), "family.commit");
        if (life.age === 20) life = doLifeActivity(doLifeActivity(life, "family.engage"), "family.marry");
        if (life.age >= 21 && life.age < 30 && life.lifeSystems.family.children < 2)
          life = doLifeActivity(life, "people.appMatch.intimacy.try");
      }
      if (!life.lifeSystems.reproduction.notice) life = playYear(life);
    }
  }
  assert.ok(life.death);
  return life;
}

test("continuing as a child keeps their identity, inheritance, living family and previous generation on reload", () => {
  const life = finishedParent();
  const session = { life, album: [] };
  const heirs = heirsForSuccession(life);
  assert.ok(heirs.length > 2);
  assert.equal(heirs.reduce((sum, heir) => sum + heir.amount, 0), getEstate(life).net);
  const heir = heirs.find(item => item.id.startsWith("child-"));
  const continued = continueAsHeir(session, heir.id);
  assert.equal(continued.life.profile.name, heir.name.bg);
  assert.equal(continued.life.age, heir.age);
  assert.equal(continued.life.cash, heir.amount);
  assert.deepEqual(continued.life.avatar, personAvatarTraits(life, heir.id));
  assert.deepEqual(continued.album, [life]);
  assert.equal(previousGeneration(continued.life, continued.album), 0);
  assert.equal(personName(continued.life, "kin-mother").bg, "Лора Иванова");
  assert.deepEqual(continued.life.deceased["kin-mother"], life.death);
  assert.ok(familyTree(continued.life).siblings.length > 0);
  assert.ok(familyTree(continued.life).branches.some(branch => branch.elders.length > 0));
  const restored = deserialize(serialize(continued));
  assert.deepEqual(restored, continued);
  assert.equal(previousGeneration(restored.life, restored.album), 0);
  const record = JSON.parse(encodeSave(continued.life));
  assert.equal(record.version, 5);
  delete record.succession;
  assert.equal(decodeSave(JSON.stringify(record)), null);
  const next = playYear(restored.life);
  assert.equal(next.age, heir.age + 1);
  assert.deepEqual(decodeSave(encodeSave(next)), next);
  assert.equal(continueAsHeir(continued, heir.id), continued);
});

test("a confirmed estate controls eligibility and shares to the cent for living children", () => {
  const original = finishedParent();
  const withPlan = { ...original, lifeSystems: { ...original.lifeSystems, legacy: { prepared: true, heirs: ["children"] } } };
  const choices = heirsForSuccession(withPlan);
  assert.ok(choices.length > 1);
  assert.ok(choices.every(item => item.id.startsWith("child-") && !withPlan.deceased[item.id]));
  assert.equal(choices.reduce((sum, heir) => sum + heir.amount, 0), getEstate(withPlan).net);
  assert.ok(Math.max(...choices.map(item => item.amount)) - Math.min(...choices.map(item => item.amount)) <= 1);
  const session = { life: withPlan, album: [] };
  assert.equal(continueAsHeir(session, "appMatch"), session);
  const deceasedChild = Object.keys(withPlan.deceased).find(id => id.startsWith("child-"));
  assert.ok(deceasedChild);
  assert.equal(continueAsHeir(session, deceasedChild), session);
});
