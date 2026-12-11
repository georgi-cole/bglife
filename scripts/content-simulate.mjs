import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newProfileLife, startCareerLife, playYear, doAction, getCityOpportunity, decodeSave, encodeSave } from '../src/engine.ts';
import { automaticAppearance } from '../src/lifeProfile.ts';
import { cityIds } from '../src/cities.ts';
import { chooseContentPacks } from '../src/content/manifest.ts';
import { contentContextForLife } from '../src/content/context.ts';
import { clearContentPacks, installContentPacks, setContentHistory } from '../src/content/runtime.ts';
import { buildContentCatalog, REPO_ROOT } from './content-build.mjs';

/** A deterministic baseline play policy, not a population or engagement forecast. */
export async function simulateContent({ lives = 250, outputDir = join(REPO_ROOT, 'content-dist'), reportDir = join(REPO_ROOT, 'content-reports') } = {}) {
  if (!Number.isInteger(lives) || lives < 1 || lives > 10000) throw new Error('lives must be an integer from 1 through 10000');
  const { manifest, report: build } = await buildContentCatalog({ outputDir });
  const loaded = new Map(), exposed = new Map(), topics = new Map(), archive = [];
  const allIds = new Set(), metadata = new Map();
  for (const descriptor of manifest.packs) {
    const pack = JSON.parse(await readFile(join(outputDir, descriptor.path), 'utf8'));
    for (const event of pack.events) { allIds.add(event.id); metadata.set(event.id, { family: event.family, minAge: event.minAge, maxAge: event.maxAge, after: event.after, maxPerLife: event.maxPerLife ?? 1 }); }
  }
  let years = 0, selections = 0, repeatedBeyondLimit = 0, repeatedFamiliesBeyondLimit = 0, ageViolations = 0, replayChecks = 0, replayFailures = 0, unfinished = 0, continuations = 0, largestSaveBytes = 0;
  const perLife = [], sampleJournal = [];
  try {
    for (let index = 0; index < lives; index++) {
      const seed = (0x4bd23f1 + Math.imul(index + 1, 2654435761)) >>> 0;
      const presentation = index % 2 ? 'male' : 'female';
      let life = startCareerLife(newProfileLife({ seed, city: cityIds[index % cityIds.length], presentation,
        avatar: automaticAppearance(presentation, seed), profile: { name: presentation === 'male' ? 'Тест Иванов' : 'Тест Иванова', talent: 'none', vip: false, wealthy: false, disposition: null } }));
      // Groups of five lives share a local album, modelling repeated play on one device.
      if (index % 5 === 0) archive.length = 0;
      setContentHistory({ life, album: archive });
      const seenCounts = new Map(), familyCounts = new Map();
      for (let step = 0; step < 150 && !life.finished; step++) {
        const descriptors = chooseContentPacks(manifest, contentContextForLife(life));
        const packs = [];
        for (const descriptor of descriptors) {
          if (!loaded.has(descriptor.path)) loaded.set(descriptor.path, JSON.parse(await readFile(join(outputDir, descriptor.path), 'utf8')));
          packs.push(loaded.get(descriptor.path));
        }
        // Bound this diagnostic's pack cache as well; only the eight selected packs enter the runtime.
        for (const key of loaded.keys()) if (loaded.size > 24 && !descriptors.some(pack => pack.path === key)) loaded.delete(key);
        installContentPacks(packs, manifest);
        const opportunity = getCityOpportunity(life);
        const options = opportunity?.options.filter(row => !row.blocked) ?? [];
        if (options.length) life = doAction(life, options[(index + life.age) % options.length].option.id);
        const before = life;
        life = playYear(life);
        if (life === before) { unfinished++; break; }
        if (life.age > before.age) years++;
        const snapshot = life.commands.at(-1)?.kind === 'year' ? life.commands.at(-1).contentEvent : null;
        if (!snapshot) continue;
        selections++;
        const info = metadata.get(snapshot.eventId);
        if (!info || snapshot.age < info.minAge || snapshot.age > info.maxAge) ageViolations++;
        const seenCount = (seenCounts.get(snapshot.eventId) ?? 0) + 1;
        seenCounts.set(snapshot.eventId, seenCount);
        if (seenCount > (info?.maxPerLife ?? 1)) repeatedBeyondLimit++;
        const familyCount = (familyCounts.get(snapshot.family) ?? 0) + 1;
        familyCounts.set(snapshot.family, familyCount);
        if (!info?.after && familyCount > (info?.maxPerLife ?? 1)) repeatedFamiliesBeyondLimit++;
        if (info?.after) continuations++;
        exposed.set(snapshot.eventId, (exposed.get(snapshot.eventId) ?? 0) + 1);
        topics.set(snapshot.topic, (topics.get(snapshot.topic) ?? 0) + 1);
        if (index < 2 && sampleJournal.length < 36) sampleJournal.push({ life: index + 1, age: snapshot.age, id: snapshot.eventId, bg: snapshot.text.bg, en: snapshot.text.en });
      }
      const save = encodeSave(life);
      largestSaveBytes = Math.max(largestSaveBytes, Buffer.byteLength(save));
      // Reconstruct sampled lives with no content installed: this is a real replay compatibility gate.
      if (index < 5 || index % 50 === 0) {
        clearContentPacks(); replayChecks++;
        try { assert.deepEqual(decodeSave(save), life); } catch { replayFailures++; }
      }
      perLife.push({ age: life.age, events: life.content?.seen.length ?? 0, uniqueFamilies: new Set(life.content?.seen.map(row => row.family) ?? []).size });
      archive.push(life);
    }
  } finally { clearContentPacks(); }
  const sum = key => perLife.reduce((value, row) => value + row[key], 0);
  const report = {
    policy: 'Deterministic baseline lives; cities rotate through the 29 playable locations; alternating presentations; birthdays plus affordable city/content decisions. No deliberate career applications, romance, pregnancy, crime or premium actions. Up to 8 currently eligible packs are installed, using actual pack selection and arc pinning.',
    lives, yearsAdvanced: years, selectedEvents: selections, distinctEventsObserved: exposed.size, authoredEvents: build.counts.events,
    distinctEventCoverage: Number((exposed.size / build.counts.events).toFixed(4)), continuationsObserved: continuations,
    meanEventsPerLife: Number((sum('events') / lives).toFixed(2)), meanUniqueFamiliesPerLife: Number((sum('uniqueFamilies') / lives).toFixed(2)),
    repeatedEventsBeyondConfiguredLimit: repeatedBeyondLimit, repeatedFamiliesBeyondConfiguredLimit: repeatedFamiliesBeyondLimit, ageViolations, stalledBaselineLives: unfinished,
    replayChecksWithoutCatalogue: replayChecks, replayFailures, largestSaveBytes,
    topics: Object.fromEntries([...topics].sort(([a], [b]) => a.localeCompare(b))),
    unobservedInThisPolicy: [...allIds].filter(id => !exposed.has(id)).sort(),
    observations: 'Unobserved does not mean unreachable: this baseline intentionally does not create employed, married, parenthood, university or prison scenarios. Graph validation and focused runtime tests check those filters separately. Exposure is a content diagnostic, not player analytics or a guarantee of lifetime novelty.',
    samples: sampleJournal,
  };
  await mkdir(reportDir, { recursive: true });
  await writeFile(join(reportDir, 'simulation.json'), JSON.stringify(report, null, 2) + '\n');
  await writeFile(join(reportDir, 'build.json'), JSON.stringify(build, null, 2) + '\n');
  if (repeatedBeyondLimit || repeatedFamiliesBeyondLimit || ageViolations || replayFailures || unfinished) throw new Error('Content simulation failed a gate; inspect ' + join(reportDir, 'simulation.json'));
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--lives')) throw new Error('Usage: node scripts/content-simulate.mjs [--lives 250]');
  const result = await simulateContent({ lives: args.length ? Number(args[1]) : 250 });
  console.log(JSON.stringify({ ...result, samples: undefined, unobservedInThisPolicy: result.unobservedInThisPolicy.length }, null, 2));
}
