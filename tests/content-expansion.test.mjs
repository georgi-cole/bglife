import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { defaultAvatar } from '../src/avatar.ts';
import { cityIds } from '../src/cities.ts';
import { decodeSave, doAction, encodeSave, getCityOpportunity, newProfileLife, playYear, startCareerLife } from '../src/engine.ts';
import { clearContentPacks, installContentPacks } from '../src/content/runtime.ts';
import { personAge } from '../src/peopleIdentity.ts';
import { buildContentCatalog } from '../scripts/content-build.mjs';
import { applyContentPlayPolicy, createPolicyProgress } from '../scripts/content-play-policies.mjs';

test('the expanded catalogue contains at least 3,000 scenes and city-specific packs for every playable city', async () => {
  const { manifest } = await buildContentCatalog({ write: false });
  assert.ok(manifest.counts.events >= 3000);
  const regional = manifest.packs.filter(pack => pack.categories.includes('regional-stories'));
  const regionalCities = new Set(regional.flatMap(pack => pack.cities ?? []));
  assert.deepEqual([...regionalCities].sort(), [...cityIds].sort());
});

test('a later scene from the parenting series retains the child from the earlier choice', async t => {
  t.after(clearContentPacks);
  const file = new URL('../content/catalog/life-raising-children.json', import.meta.url);
  const events = JSON.parse(await readFile(file, 'utf8'));
  const opening = 'life-raising-children-parent-drawing';
  const continuation = opening + '-again';
  installContentPacks([{ schema: 1, id: 'life-raising-children-001', version: '1',
    events: events.filter(event => event.id === opening || event.id.startsWith(opening + '-')) }]);
  let life = startCareerLife(newProfileLife({ seed: 11, city: 'plovdiv', presentation: 'female', avatar: defaultAvatar,
    profile: { name: 'Мира Петрова', talent: 'none', vip: false, wealthy: false, disposition: null } }));
  const progress = createPolicyProgress();
  for (let turn = 0; turn < 125 && !life.finished && !life.content?.seen.some(entry => entry.eventId === continuation); turn++) {
    life = playYear(applyContentPlayPolicy(life, 'parenthood', 0, progress));
  }
  const initial = life.content?.seen.find(entry => entry.eventId === opening);
  const later = life.content?.seen.find(entry => entry.eventId === continuation);
  assert.ok(initial && later);
  assert.equal(initial.choiceId, 'a');
  assert.match(later.actorId, /^child-/);
  assert.equal(later.actorId, initial.actorId);
  const authored = events.find(event => event.id === continuation);
  const age = personAge(life, later.actorId);
  assert.ok(age >= authored.actor.minAge && age <= authored.actor.maxAge);
  clearContentPacks();
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});

test('each choice after a scheduling mistake leads to its own later scene and replays offline', async t => {
  t.after(clearContentPacks);
  const file = new URL('../content/catalog/life-work-mistake.json', import.meta.url);
  const events = JSON.parse(await readFile(file, 'utf8'));
  const family = 'work-unconfirmed-time';
  const routes = [
    { choices: ['own', 'coach'], scenes: [family, family + '-correction', family + '-own-end'] },
    { choices: ['review', 'edit'], scenes: [family, family + '-checklist', family + '-edit-end'] },
    { choices: ['handover'], scenes: [family, family + '-relay'] },
  ];
  for (const route of routes) {
    installContentPacks([{ schema: 1, id: 'life-work-mistake-001', version: '1', events }]);
    let life = startCareerLife(newProfileLife({ seed: 10, city: 'plovdiv', presentation: 'female', avatar: defaultAvatar,
      profile: { name: 'Мира Петрова', talent: 'none', vip: false, wealthy: false, disposition: null } }));
    const progress = createPolicyProgress();
    let decided = 0;
    while (!life.finished && life.age < 55 && (life.content?.seen.length ?? 0) < route.scenes.length) {
      const opportunity = getCityOpportunity(life);
      if (opportunity?.id === 'remote-content.' + route.scenes[decided]) {
        const next = doAction(life, opportunity.id + '.' + route.choices[decided]);
        assert.notEqual(next, life);
        life = next;
        decided++;
      }
      life = playYear(applyContentPlayPolicy(life, 'employment', 0, progress));
    }
    const seen = life.content?.seen ?? [];
    assert.deepEqual(seen.map(entry => entry.eventId), route.scenes);
    assert.deepEqual(seen.slice(0, -1).map(entry => entry.choiceId), route.choices);
    for (const [index, entry] of seen.entries()) {
      if (index === 0) continue;
      const gap = entry.age - seen[index - 1].age;
      const { after } = events.find(event => event.id === entry.eventId);
      assert.ok(gap >= after.minYears && gap <= after.maxYears);
    }
    clearContentPacks();
    assert.deepEqual(decodeSave(encodeSave(life)), life);
  }
});
