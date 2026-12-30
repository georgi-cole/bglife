import test from "node:test";
import assert from "node:assert/strict";
import { defaultAvatar } from "../src/avatar.ts";
import {
  decodeSave, doLifeActivity, doPregnancyAction, encodeSave, getEstate, getLifeActivities, getPersonActivities, nameNewborns,
  newProfileLife, playYear, startCareerLife,
} from "../src/engine.ts";
import { familyTree } from "../src/familyTree.ts";
import { relativesOf } from "../src/birthFamily.ts";
import { healthCareStatus } from "../src/lifeHealth.ts";
import { personAvatarTraits, personName } from "../src/peopleIdentity.ts";
import { deserialize, serialize } from "../src/sessionCodec.ts";
import { continueAsHeir, heirsForSuccession, livingHeirs, previousGeneration, reconcileSuccession, switchToHeir } from "../src/succession.ts";

function playParent(stop = life => life.finished) {
  let life = startCareerLife(newProfileLife({
    seed: 1, city: "sofia", avatar: defaultAvatar, presentation: "female",
    profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null },
  }));
  for (let turn = 0; turn < 150 && !life.finished && !stop(life); turn++) {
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
  return life;
}

function finishedParent() {
  const life = playParent();
  assert.ok(life.death);
  return life;
}

test("a living parent can hand off to a child without a death or estate transfer", () => {
  const life = playParent(current => current.lifeSystems.family.children > 0 && !current.lifeSystems.reproduction.naming);
  const session = { life, album: [] };
  assert.equal(life.finished, false);
  assert.ok(life.cash > 0);
  assert.equal(continueAsHeir(session, "child-0"), session);
  assert.equal(switchToHeir(session, "friend"), session);
  const heir = livingHeirs(life).find(person => person.id === "child-0");
  assert.ok(heir);
  const next = switchToHeir(session, heir.id);
  assert.equal(next.life.age, heir.age);
  assert.equal(next.life.profile.name, heir.name.bg);
  assert.equal(next.life.cash, 0);
  assert.equal(next.life.deceased["kin-mother"], undefined);
  assert.equal(next.life.birthFamily.orphan, false);
  assert.equal(next.life.history[0].id, "generation-handoff");
  assert.deepEqual(next.album, [life]);
  const restored = deserialize(serialize(next));
  assert.deepEqual(restored, next);
  assert.equal(previousGeneration(restored.life, restored.album), 0);
  const followingYear = playYear(restored.life);
  assert.equal(followingYear.age, heir.age + 1);
  assert.deepEqual(decodeSave(encodeSave(followingYear)), followingYear);
});

test("the voluntary handoff lists living children and rejects grandchildren", () => {
  const livingGrandchild = life => relativesOf(life).find(person => person.role === "grandchild" && !life.deceased[person.id]);
  const life = playParent(current => Boolean(livingGrandchild(current)) && livingHeirs(current).length > 0);
  const grandchild = livingGrandchild(life);
  assert.ok(grandchild);
  const heirs = livingHeirs(life);
  assert.ok(heirs.length > 0);
  assert.ok(heirs.every(person => person.id.startsWith("child-") && !life.deceased[person.id]));
  const session = { life, album: [] };
  assert.equal(switchToHeir(session, grandchild.id), session);
});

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
  assert.equal(continued.life.cash, heir.amount + (continued.life.succession.savings ?? 0));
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

test("the new will is repeatable and replayable, and leaves reserved shares to the other heirs", () => {
  let life = startCareerLife(newProfileLife({
    seed: 1, city: "sofia", avatar: defaultAvatar, presentation: "female",
    profile: { name: "Лора Иванова", talent: "none", vip: false, wealthy: false, disposition: null },
  }));
  while (life.age < 18) life = playYear(life);
  const adult = life;
  const [parent] = getLifeActivities(adult).filter(option => option.id.startsWith("legacy.designate.kin-"));
  assert.ok(parent);
  life = doLifeActivity(adult, parent.id);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
  assert.strictEqual(doLifeActivity(life, "legacy.designate.friend"), life);
  life = doLifeActivity(life, "legacy.equal");
  assert.deepEqual(life.lifeSystems.legacy.plan, { mode: "equal" });
  life = doLifeActivity(life, parent.id);
  assert.deepEqual(decodeSave(encodeSave(life)), life);

  const family = {
    ...adult.lifeSystems.family, stage: "married", partner: "appMatch",
    childProfiles: [
      { joinedAt: 17, ageAtJoin: 0, bond: 60, gender: "female", origin: "birth" },
      { joinedAt: 18, ageAtJoin: 0, bond: 60, gender: "male", origin: "adoption" },
    ],
  };
  const married = { ...adult, cash: 120001, lifeSystems: { ...adult.lifeSystems, family } };
  const choices = getLifeActivities(married).filter(option => option.branch?.id === "legacy.designate");
  assert.deepEqual(choices.map(option => option.id), ["legacy.designate.child-0", "legacy.designate.child-1", "legacy.designate.appMatch"]);
  assert.strictEqual(doLifeActivity(married, parent.id), married);
  const equal = getEstate(doLifeActivity(married, "legacy.equal"));
  const named = getEstate(doLifeActivity(married, "legacy.designate.child-1"));
  assert.ok(Math.max(...equal.shares.map(share => share.amount)) - Math.min(...equal.shares.map(share => share.amount)) <= 1);
  assert.deepEqual(named.shares.map(({ heir }) => heir), ["child-0", "child-1", "appMatch"]);
  assert.equal(named.shares.reduce((total, share) => total + share.amount, 0), named.net);
  assert.ok(Math.abs(named.shares[1].amount - named.net / 2) <= 1);

  const unmarried = { ...married, lifeSystems: { ...married.lifeSystems, family: { ...family, stage: "committed" } } };
  const legal = getEstate(unmarried).beneficiaries;
  assert.deepEqual(legal.map(person => person.id), ["child-0", "child-1"]);
});

test("a grandchild can represent a deceased parent and appear in the succession picker", () => {
  const life = finishedParent();
  const deceasedChild = life.lifeSystems.family.childProfiles.map((_, index) => `child-${index}`).find(id => life.deceased[id]);
  assert.ok(deceasedChild);
  const grandchild = {
    id: "kin-test-grandchild", role: "grandchild", gender: "female", name: { bg: "Ива Иванова", en: "Iva Ivanova" },
    ageAtBirth: 20 - life.age, household: false, bond: 60, parentIds: [deceasedChild],
  };
  const cash = life.cash + Math.max(0, 100000 - getEstate(life).net);
  const withGrandchild = { ...life, cash,
    birthFamily: { ...life.birthFamily, relatives: [...life.birthFamily.relatives, grandchild] } };
  const choices = heirsForSuccession(withGrandchild);
  const heir = choices.find(person => person.id === grandchild.id);
  assert.equal(heir?.relation.bg, "Внучка");
  assert.ok(heir.amount > 0);
  assert.equal(choices.reduce((total, person) => total + person.amount, 0), getEstate(withGrandchild).net);
});

test("an adult handoff preserves years of work, personal savings and an existing marriage", () => {
  function employedSpouse(life) {
    return livingHeirs(life).find(candidate => {
      const contact = life.lifeSystems.contacts?.lives[candidate.id];
      return contact?.work && contact.work !== "retired" && contact.relationship?.married;
    });
  }
  const parent = playParent(life => Boolean(employedSpouse(life)));
  const heir = employedSpouse(parent);
  assert.ok(heir);
  const next = switchToHeir({ life: parent, album: [] }, heir.id);
  const work = next.life.path.work;
  assert.ok(work.job);
  assert.ok(work.insuredMonths > 0);
  assert.ok(work.incomeTotal > 0);
  assert.ok(next.life.cash > 0);
  assert.equal(next.life.history[0].cashDelta, 0);
  assert.equal(next.life.history[1].id, "handoff-savings");
  assert.equal(next.life.lifeSystems.family.stage, "married");
  const spouse = next.life.lifeSystems.family.partner;
  const gestures = getPersonActivities(next.life, spouse);
  assert.ok(gestures.some(action => action.id === `people.${spouse}.kiss`));
  assert.ok(!gestures.some(action => action.id === `people.${spouse}.first-kiss`));
  assert.deepEqual(deserialize(serialize(next)), next);
  const old = JSON.parse(encodeSave(next.life));
  delete old.succession.savings;
  const legacy = { ...next, life: decodeSave(JSON.stringify(old)) };
  assert.equal(legacy.life.cash, 0);
  const restored = deserialize(serialize(legacy));
  assert.equal(restored.life.cash, next.life.cash);
  assert.equal(restored.life.commands.at(-1).kind, "handoff-savings");
  assert.deepEqual(deserialize(serialize(restored)), restored);
});

test("the former player's death pays the heir once and can transfer the parent's home", () => {
  const base = playParent(life => life.age === 58);
  const parent = {
    ...base,
    cash: 40_000_000,
    lifeSystems: { ...base.lifeSystems,
      bank: { ...base.lifeSystems.bank, ownsHome: true, homeCity: base.city, mortgage: 0 },
      assets: { ...base.lifeSystems.assets, home: { paid: 3_600_000, purchasedAt: 48, listing: "studio" } },
    },
  };
  const heir = livingHeirs(parent)[0];
  const transferred = switchToHeir({ life: parent, album: [] }, heir.id);
  assert.equal(transferred.life.lifeSystems.bank.ownsHome, false);
  assert.strictEqual(reconcileSuccession(transferred), transferred);
  let life = transferred.life;
  for (let turn = 0; turn < 125 && !life.finished && !life.deceased["kin-mother"]; turn++) {
    if (healthCareStatus(life)?.urgent) life = doLifeActivity(life, "hospital.emergency");
    const { notice, naming } = life.lifeSystems.reproduction;
    if (notice) life = doPregnancyAction(life, notice.kind === "test" ? "pregnancy-test" : "pregnancy-read");
    else if (naming) life = nameNewborns(life, naming.newborns.map((_, index) => ["Ива", "Ана", "Мария"][index]), naming.surnames[0]);
    else life = playYear(life);
  }
  assert.ok(life.deceased["kin-mother"]);
  assert.ok(!life.finished);
  const paid = reconcileSuccession({ ...transferred, life });
  assert.equal(paid.life.history.at(-1).id, "parent-estate");
  assert.ok(paid.life.cash > life.cash);
  assert.equal(paid.life.lifeSystems.bank.homeCity, parent.city);
  assert.equal(paid.life.lifeSystems.assets.home.listing, "studio");
  assert.deepEqual(decodeSave(encodeSave(paid.life)), paid.life);
  assert.strictEqual(reconcileSuccession(paid), paid);
});
