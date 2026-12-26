import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar, defaultMaleAvatar } from "../src/avatar.ts";
import { decodeSave, doAction, doLifeActivity, doPremiumAction, doPregnancyAction, encodeSave, nameNewborns, newLife, newProfileLife, startCareerLife } from "../src/engine.ts";
import { playYearWithEmergencyCare as playYear } from "./play-year.mjs";
import { premiumAgenda, premiumView } from "../src/premiumGameplay.ts";
import { forkDecisionChoices, forkLifeAtBirthday, forkLifeAtCheckpoint } from "../src/premiumLives.ts";
import { deserialize, serialize } from "../src/sessionCodec.ts";
import { getLifeAvatarLook } from "../src/premiumLooks.ts";
import { gameplayPacks, wardrobePacks } from "../src/premiumModel.ts";
import { commerceRestricted } from "../src/premiumPolitics.ts";

const products = [...gameplayPacks, ...wardrobePacks];
const examples = {
  vip: { open: "vip.theme", later: "vip.frame" },
  rentals: { open: "rentals.buy.tryavna.cash", later: "rentals.visit.1" },
  creator: { open: "open.short", later: "post.comedy", laterInput: "История от квартала" },
  vampire: { open: "vampire.awaken.legacy", later: "vampire.lore" },
  actor: { open: "train.stage", later: "train.camera" },
  politics: { open: "community", later: "community" },
  writer: { open: "start.poetry", input: "Тихата улица", later: "draft.w1" },
  aesthetics: { open: "lashes", later: "brows" },
  "after-eight-female": { open: "plum-line", later: "plum-line" },
  "after-eight-male": { open: "loose-curtains", later: "loose-curtains" },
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

function fundedLife(age = 25, avatar = defaultAvatar, seed = 783128) {
  const presentation = avatar.presentation ?? "female";
  const profile = { name: presentation === "male" ? "Милен Иванов" : "Мила Иванова",
    talent: "none", vip: true, wealthy: true, disposition: null };
  return ageTo(startCareerLife(newProfileLife({ seed, city: "sofia", presentation, avatar, profile })), age);
}

function assertReplay(life) {
  assert.deepEqual(decodeSave(encodeSave(life)), life);
}

function premiumEntry(life, pack, action) {
  return life.history.findLast(entry => entry.id === "premium-" + pack + "-" + action);
}

test("all 45 paid pairs grant access independently, lose only the revoked actions, and preserve events and fallback routes", async context => {
  assert.equal(products.length, 10);
  const bases = { female: fundedLife(), male: fundedLife(25, defaultMaleAvatar) };
  let pairs = 0;
  for (const [index, first] of products.entries()) {
    for (const second of products.slice(index + 1)) {
      pairs++;
      await context.test(first + " × " + second, () => {
        let combined, firstLife;
        const owned = Object.freeze([first, second]);
        for (const [product, other] of [[first, second], [second, first]]) {
          const { open, input } = examples[product];
          const presentation = product === "after-eight-male" || other === "after-eight-male" && product !== "after-eight-female"
            ? "male" : "female";
          const current = (combined?.avatar?.presentation ?? "female") === presentation && combined ? combined : bases[presentation];
          const snapshot = structuredClone(current);
          assert.ok(enabled(current, product, open));
          assert.equal(doPremiumAction(current, product, open, [], input), current);
          assert.equal(doPremiumAction(current, product, open, [other], input), current);
          const next = use(current, product, open, owned, input);
          assert.deepEqual(next, doPremiumAction(current, product, open, [product], input));
          assert.deepEqual(current, snapshot);
          if (paidBranch(product) !== paidBranch(other)) {
            assert.deepEqual(next.premium[paidBranch(other)], current.premium?.[paidBranch(other)]);
          }
          assert.ok(next.premium[paidBranch(product)]);
          assert.ok(premiumEntry(next, product, open)?.text.bg);
          assertReplay(next);
          combined = next;
          if (product === first) firstLife = next;
        }

        const onlyWardrobes = first === "after-eight-female" && second === "after-eight-male";
        const variants = onlyWardrobes ? [[firstLife, [first]], [combined, [second]]] : [[combined, [first, second]]];
        for (const [base, active] of variants) {
          let nextYear = ageTo(base, 26);
          assertReplay(nextYear);
          for (const product of active) {
            const other = product === first ? second : first;
            const { open, later, laterInput } = examples[product];
            assert.ok(premiumEntry(nextYear, product, open), "previous paid journal event persists after the birthday");
            const revoked = doPremiumAction(nextYear, product, later, [other], laterInput);
            assert.equal(revoked, nextYear);
            assert.ok(enabled(nextYear, product, later));
            const restored = use(revoked, product, later, owned, laterInput);
            assert.ok(premiumEntry(restored, product, later));
            assertReplay(restored);
            nextYear = restored;
          }
          const moved = doAction(nextYear, "move.varna");
          assert.equal(moved.city, "varna", "a base game route stays open with either paid entitlement removed");
          assert.deepEqual(moved.premium, nextYear.premium);
          assertReplay(moved);
        }
        assert.deepEqual(owned, [first, second]);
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

function licenseNovel(seed) {
  const owned = ["writer", "actor", "creator"];
  let life = fundedLife(18, defaultAvatar, seed);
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
  const published = use(life, "creator", "post.release.writer", owned);
  assert.equal(published.premium.creator.last.title.bg, "Последна спирка");
  assert.equal(doPremiumAction(published, "creator", "post.release.writer", owned), published);
  const eligible = ageTo(published, 22);
  const licensed = use(eligible, "writer", "rights-screen.w1", owned);
  const license = licensed.premium.writer.works[0].licenses[0];
  assert.ok(license.fee > 0);
  assert.equal(licensed.cash - eligible.cash, license.fee);
  return { licensed, license };
}

function castNovel() {
  const owned = ["writer", "actor", "creator"];
  for (let seed = 1; seed <= 40; seed++) {
    const { licensed, license } = licenseNovel(seed);
    let candidate = use(licensed, "actor", "train.camera", owned);
    const audition = "audition." + license.projectId;
    if (!enabled(candidate, "actor", audition)) continue;
    candidate = use(candidate, "actor", audition, owned);
    if (!candidate.premium.actor.offer) continue;
    const cast = use(candidate, "actor", "sign.fixed", owned);
    assert.equal(cast.premium.actor.contract.id, license.projectId);
    return { cast, licensed, license };
  }
  assert.fail("no seeded audition earned the adaptation");
}

test("the novel, adaptation, actor credit and creator post use one project without blocking a writer-only backup premiere", () => {
  const { cast, licensed, license } = castNovel();
  const id = license.projectId;
  assertReplay(licensed);
  assertReplay(cast);
  const backup = ageTo(licensed, license.premiereAt + 1);
  assert.equal(backup.premium.writer.works[0].licenses[0].premiere.cast, "producer");
  assert.equal(backup.premium.actor, undefined);
  assertReplay(backup);

  const release = ageTo(cast, cast.premium.actor.contract.due + 1);
  const credit = release.premium.actor.credits.at(-1);
  assert.equal(credit.projectId, id);
  assert.ok(credit.receipts > 0);
  assert.equal(release.premium.writer.works[0].licenses[0].premiere.cast, "player");
  assert.equal(release.history.filter(entry => entry.id === "premium-actor-credit." + id).length, 1);
  const shared = use(release, "creator", "post.release.actor", ["writer", "actor", "creator"]);
  assert.match(shared.premium.creator.last.title.bg, /Последна спирка/u);
  assert.equal(shared.premium.creator.releasePromotions.at(-1).projectId, id);
  assert.deepEqual(shared.premium.writer, release.premium.writer);
  assert.deepEqual(shared.premium.actor, release.premium.actor);
  assertReplay(shared);
});

test("filming locks cosmetic changes until an actor negotiates continuity and retains their wardrobe through expiry", () => {
  const { cast } = castNovel();
  const owned = ["writer", "actor", "creator", "aesthetics", "after-eight-female"];
  assert.equal(enabled(cast, "aesthetics", "lashes"), false);
  assert.equal(doPremiumAction(cast, "aesthetics", "lashes", owned), cast);
  const permitted = use(cast, "actor", "negotiate-look", owned);
  assert.equal(permitted.premium.actor.contract.allowAppearanceChange, true);
  assert.ok(permitted.premium.actor.contract.quality < cast.premium.actor.contract.quality);
  let styled = use(permitted, "after-eight-female", "plum-line", owned);
  styled = use(styled, "aesthetics", "extensions", owned);
  styled = use(styled, "aesthetics", "lashes", owned);
  const untilBirthday = getLifeAvatarLook(styled);
  assert.equal(untilBirthday.wardrobe.makeup, "plum-line");
  assert.ok(untilBirthday.procedures.extension || untilBirthday.procedures.extensions);
  assert.ok(untilBirthday.procedures.lashes);
  assertReplay(styled);
  const aged = ageTo(styled, styled.age + 1);
  const after = getLifeAvatarLook(aged);
  assert.equal(after.wardrobe.makeup, "plum-line");
  assert.equal(after.procedures.lashes, false);
  assert.ok(premiumEntry(aged, "aesthetics", "extensions"));
  assertReplay(aged);
});

test("a ministerial appointment offers a choice and resolves sponsor and rental responsibilities once", () => {
  const owned = ["rentals", "politics", "actor", "creator"];
  let life = fixture(35);
  life = use(life, "rentals", "rentals.buy.tryavna.cash", owned);
  life = use(life, "rentals", "rentals.visit.1", owned);
  life = use(life, "rentals", "rentals.list.1", owned);
  life = use(life, "rentals", "rentals.lease.1.stable", owned);
  life = use(life, "creator", "open.short", owned);
  life = use(life, "politics", "community", owned);
  life = {
    ...life, age: 36,
    premium: {
      ...life.premium,
      politics: { ...life.premium.politics, service: 8, integrity: 90, results: 5 },
      creator: { ...life.premium.creator, audience: { core: 3000, casual: 3000, new: 1000 } },
    },
  };
  const sponsor = premiumView(life, "creator").actions.find(action => action.id.startsWith("sponsor.sign.") && !action.disabled);
  assert.ok(sponsor);
  life = use(life, "creator", sponsor.id, owned);
  assert.equal(life.premium.creator.deals.length, 1);
  assert.equal(enabled(life, "rentals", "rentals.buy.tryavna.cash"), true);
  const eligibleAudition = premiumView(life, "actor").actions.find(action => action.id.startsWith("audition.") && !action.disabled);
  assert.ok(eligibleAudition);
  const cabinet = premiumView(life, "politics").actions.find(action => action.id.startsWith("expert.minister.") && !action.disabled);
  assert.ok(cabinet);
  const nominated = use(life, "politics", cabinet.id, owned);
  const offered = use(nominated, "politics", "expert.vote", owned);
  assert.ok(offered.premium.politics.officeOffer);
  assert.equal(commerceRestricted(offered), false);
  const decline = use(offered, "politics", "office.decline", owned);
  assert.equal(commerceRestricted(decline), false);
  assert.deepEqual(decline.premium.creator, life.premium.creator);
  assert.deepEqual(decline.premium.rentals, life.premium.rentals);

  const accepted = use(offered, "politics", "office.confirm", owned);
  assert.equal(commerceRestricted(accepted), true);
  assert.equal(accepted.premium.creator.deals.length, 0);
  assert.equal(accepted.premium.rentals.properties[0].managed, true);
  assert.deepEqual(accepted.premium.rentals.properties[0].lease, life.premium.rentals.properties[0].lease);
  assert.equal(doPremiumAction(accepted, "politics", "office.confirm", owned), accepted);
  for (const [pack, id] of [
    ["rentals", "rentals.buy.tryavna.cash"], ["actor", eligibleAudition.id], ["creator", sponsor.id],
  ]) {
    assert.equal(enabled(accepted, pack, id), false);
    assert.equal(doPremiumAction(accepted, pack, id, owned), accepted);
  }
  const annual = ageTo(accepted, 37);
  assert.equal(annual.premium.rentals.properties.length, 1);
  assert.equal(annual.premium.creator.earnings.length, life.premium.creator.earnings.length);
  const sold = use(annual, "rentals", "rentals.sell.1", owned);
  assert.equal(sold.premium.rentals.properties.length, 0);
  const resigned = use(sold, "politics", "executive.resign", owned);
  assert.equal(commerceRestricted(resigned), false);
  assert.equal(enabled(resigned, "rentals", "rentals.buy.tryavna.cash"), true);
});

test("a creator breakout exposes an existing night trail, while preparation or a quiet history protects it", () => {
  const owned = ["creator", "vampire"];
  let quiet = fundedLife(25, defaultAvatar, 6);
  quiet = use(quiet, "creator", "open.short", owned);
  quiet = use(quiet, "vampire", "vampire.awaken.legacy", owned);
  const post = (life) => use(life, "creator", "post.comedy", owned, "История от квартала");
  const unnoticed = post(quiet);
  assert.ok(unnoticed.premium.creator.last.views > 2000);
  assert.equal(unnoticed.premium.vampire.exposure, quiet.premium.vampire.exposure);
  assert.equal(unnoticed.premium.vampire.night.witnesses, quiet.premium.vampire.night.witnesses);

  const meeting = use(quiet, "vampire", "vampire.confront.kin-mother", owned);
  const exposed = use(meeting, "vampire", "vampire.confront.commit", owned);
  assert.ok(exposed.premium.vampire.exposure >= 47);
  const visible = post(exposed);
  assert.ok(visible.premium.vampire.exposure > exposed.premium.vampire.exposure);
  assert.ok(visible.premium.vampire.night.witnesses > exposed.premium.vampire.night.witnesses);
  const prepared = use(exposed, "vampire", "vampire.public.prepare", owned);
  const protectedPost = post(prepared);
  assert.equal(protectedPost.premium.creator.last.views, visible.premium.creator.last.views);
  assert.equal(protectedPost.premium.vampire.exposure, prepared.premium.vampire.exposure);
  assert.equal(protectedPost.premium.vampire.night.witnesses, prepared.premium.vampire.night.witnesses);
  for (const result of [unnoticed, visible, protectedPost]) assertReplay(result);
});

test("a VIP fork reuses an actual runoff and can win an election that the original life lost", () => {
  const owned = ["vip", "politics"];
  let life = ageTo(startCareerLife(newLife(92, defaultAvatar, "sofia")), 18);
  for (let age = 18; age <= 21; age++) {
    for (const id of ["community", "candidate.mayor", "campaign.register", "canvass", "debate", "vote"]) {
      if (enabled(life, "politics", id)) life = use(life, "politics", id, owned);
    }
    if (age < 21) life = ageTo(life, age + 1);
  }
  assert.equal(life.premium.politics.campaign.runoff, 48);
  const original = use(life, "politics", "runoff.vote", owned);
  assert.equal(original.premium.politics.mandate, undefined);
  const session = { life: original, album: [] };
  const checkpoint = forkDecisionChoices(session).find(point => point.kind === "runoff");
  assert.equal(checkpoint.age, 21);

  const forked = forkLifeAtCheckpoint(session, checkpoint.index, 1);
  assert.deepEqual(forked.life.premium.politics.campaign, life.premium.politics.campaign);
  assert.equal(doPremiumAction(forked.life, "politics", "runoff.appeal", ["vip"]), forked.life);
  const canvassed = use(forked.life, "politics", "runoff.appeal", owned);
  const elected = use(canvassed, "politics", "runoff.vote", owned);
  assert.equal(elected.premium.politics.mandate.role, "mayor");
  assertReplay(elected);
  const restored = deserialize(serialize({ ...forked, life: elected }));
  assert.equal(restored.life.premium.politics.mandate.role, "mayor");
  assert.equal(restored.vip.parked[0].premium.politics.lastLoss, "mayor");
});

test("newborn naming takes priority over a hunter inquiry and election, and a VIP fork can take the missed vote", () => {
  const owned = ["vip", "vampire", "politics"];
  let life = fundedLife(21, defaultAvatar, 7);
  const base = (id) => {
    const next = doLifeActivity(life, id);
    assert.notEqual(next, life, id);
    life = next;
  };
  for (const id of ["family.tinder", "family.time-together"]) base(id);
  life = ageTo(life, 22);
  for (const id of ["family.time-together", "family.commit"]) base(id);
  for (const id of ["community", "candidate.council", "campaign.register", "canvass"]) life = use(life, "politics", id, owned);
  const election = life.premium.politics.campaign.election;
  assert.equal(election, 25);
  life = ageTo(life, 24);
  life = use(life, "vampire", "vampire.awaken.legacy", owned);
  for (const age of [24, 25]) {
    life = ageTo(life, age);
    life = use(life, "vampire", "vampire.lore", owned);
    if (enabled(life, "vampire", "vampire.buy")) life = use(life, "vampire", "vampire.buy", owned);
    const confrontation = premiumView(life, "vampire").actions.find(action => action.id.startsWith("vampire.confront.")
      && !action.disabled && !action.id.endsWith("appMatch"));
    assert.ok(confrontation);
    life = use(life, "vampire", confrontation.id, owned);
    life = use(life, "vampire", "vampire.confront.commit", owned);
  }
  base("people.appMatch.intimacy.try");
  life = doPregnancyAction(life, "pregnancy-test");
  assert.ok(life.lifeSystems.reproduction.pregnancy);
  life = doPregnancyAction(life, "pregnancy-read");
  for (let turn = 0; turn < 5 && !life.lifeSystems.reproduction.naming; turn++) {
    life = playYear(life);
    if (life.lifeSystems.reproduction.notice) life = doPregnancyAction(life, "pregnancy-read");
  }
  const naming = life.lifeSystems.reproduction.naming;
  assert.ok(naming);
  assert.equal(life.age, election);
  const agenda = premiumAgenda(life);
  assert.equal(agenda[0].priority, "family");
  const inquiry = agenda.find(entry => entry.action === "vampire.hunter.inquiry");
  const vote = agenda.find(entry => entry.action === "vote");
  assert.equal(inquiry.dueAge, 25);
  assert.equal(vote.dueAge, 25);
  assert.equal(doPremiumAction(life, "vampire", inquiry.action, owned), life);
  assert.equal(doPremiumAction(life, "politics", vote.action, owned), life);
  assertReplay(life);

  const named = nameNewborns(life, naming.newborns.map(baby => baby.firstName), "father");
  assert.equal(named.lifeSystems.reproduction.naming, null);
  assert.ok(premiumAgenda(named).some(entry => entry.id === inquiry.id));
  assert.ok(premiumAgenda(named).some(entry => entry.id === vote.id));
  const answered = use(named, "vampire", inquiry.action, owned);
  const original = ageTo(answered, 26);
  assert.equal(original.premium.politics.campaign, undefined);
  assert.equal(original.history.filter(entry => entry.id === "premium-politics-missed-election").length, 1);
  assertReplay(original);

  const forked = forkLifeAtBirthday({ life: original, album: [] }, 25, 1);
  assert.equal(forked.life.premium.politics.campaign.election, 25);
  const voted = use(forked.life, "politics", "vote", owned);
  assert.equal(voted.lifeSystems.family.children, 0);
  assert.equal(forked.vip.parked[0].lifeSystems.family.children, 1);
  assertReplay(voted);
});

test("one contact death invalidates both inheritance designations without disturbing the renter or adaptation", () => {
  const { licensed, license } = licenseNovel(5);
  const owned = ["writer", "rentals", "vampire"];
  let life = licensed;
  for (const id of ["legacy.add.friend", "legacy.prepare"]) {
    const next = doLifeActivity(life, id);
    assert.notEqual(next, life, id);
    life = next;
  }
  life = use(life, "writer", "estate-friend.w1", owned);
  for (const id of ["rentals.buy.tryavna.cash", "rentals.visit.1", "rentals.list.1", "rentals.lease.1.stable", "rentals.heir.friend"]) {
    life = use(life, "rentals", id, owned);
  }
  const lease = life.premium.rentals.properties[0].lease;
  assert.equal(life.premium.writer.works[0].beneficiary, "friend");
  assert.equal(life.premium.rentals.rentalHeir, "friend");
  life = use(life, "vampire", "vampire.awaken.legacy", owned);
  const pending = use(life, "vampire", "vampire.confront.friend", owned);
  const loss = use(pending, "vampire", "vampire.confront.commit", owned);
  assert.equal(loss.deceased.friend.cause, "external");
  assert.equal(loss.premium.writer.works[0].beneficiary, undefined);
  assert.equal(loss.premium.writer.works[0].licenses[0].projectId, license.projectId);
  assert.equal(loss.premium.rentals.rentalHeir, undefined);
  assert.deepEqual(loss.premium.rentals.properties[0].lease, lease);
  assert.equal(loss.cash, pending.cash);
  assert.equal(loss.history.filter(row => row.id === "loss-friend").length, 1);
  const notices = loss.history.filter(row => row.id === "agenda-settle-loss-friend");
  assert.equal(notices.length, 1);
  assert.match(notices[0].text.en, /Writer, Property & Rentals/u);
  assert.equal(doPremiumAction(loss, "vampire", "vampire.confront.commit", owned), loss);
  assertReplay(loss);
});
