import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { MAX_AGE, newProfileLife, startCareerLife, playYear, decodeSave, encodeSave } from '../src/engine.ts';
import { automaticAppearance } from '../src/lifeProfile.ts';
import { cityIds } from '../src/cities.ts';
import { relativesOf } from '../src/birthFamily.ts';
import { isKnownPerson, personAge, personCity, personRelationship, storyPeople } from '../src/peopleIdentity.ts';
import { chooseContentPacks } from '../src/content/manifest.ts';
import { contentContextForLife } from '../src/content/context.ts';
import { clearContentPacks, contentConditionsMatch, installContentPacks, setContentHistory } from '../src/content/runtime.ts';
import { buildContentCatalog, REPO_ROOT } from './content-build.mjs';
import { CONTENT_PLAY_POLICIES, ORIGINAL_CONTENT_PLAY_POLICY_IDS, POLICY_MILESTONES, applyContentPlayPolicy, createPolicyProgress, observePolicyState, recognizedPolicyWorkTrack } from './content-play-policies.mjs';

// Freeze the original CE01 question independently of future simulation output.
// These IDs were absent from the 250-life, 125/153 birthday-only report at a21cb561.
export const ORIGINAL_UNOBSERVED_EVENTS = Object.freeze([
  'arc-notebook-result', 'archive-no-names', 'birthday-collection', 'birthday-question', 'broken-handover', 'child-knows-more',
  'credit-in-meeting', 'fridge-label', 'late-favour', 'married-calendar-joke', 'meeting-about-meetings', 'old-fashion-return',
  'partner-gift-hint', 'partner-plans-alone', 'partner-quiet-evening', 'partner-small-thanks', 'partner-thermostat',
  'partner-unheard-story', 'partner-wrong-shopping', 'patient-chess', 'printer-instructions', 'recipe-annotation',
  'reply-all-lunch', 'retirement-schedule', 'suggestion-box-key', 'thankless-job', 'training-password', 'urgent-version',
]);
const sortedObject = map => Object.fromEntries([...map].sort(([a], [b]) => a.localeCompare(b)));
const increment = (map, key, amount = 1) => map.set(key, (map.get(key) ?? 0) + amount);
const average = (sum, count) => Number((sum / Math.max(1, count)).toFixed(2));

function actorsFor(life, rule) {
  if (!rule) return [];
  const relatives = relativesOf(life), partner = life.lifeSystems.family.partner;
  const children = life.lifeSystems.family.childProfiles.map((_, index) => 'child-' + index);
  const ids = rule.role === 'friend' ? ['friend'] : rule.role === 'partner' ? partner ? [partner] : []
    : rule.role === 'parent' ? relatives.filter(row => row.role === 'mother' || row.role === 'father').map(row => row.id)
    : rule.role === 'sibling' ? relatives.filter(row => row.role === 'sibling').map(row => row.id)
    : rule.role === 'child' ? children : [...relatives.map(row => row.id), ...children, ...storyPeople, ...(partner ? [partner] : [])];
  return [...new Set(ids)].filter(id => isKnownPerson(life, id) && !life.deceased[id]
    && (!rule.sameCity || personCity(life, id) === life.city)
    && (rule.minAge === undefined || (personAge(life, id) ?? -1) >= rule.minAge)
    && (rule.maxAge === undefined || (personAge(life, id) ?? Infinity) <= rule.maxAge)
    && (rule.minBond === undefined || (personRelationship(life, id) ?? 0) >= rule.minBond));
}

/** Context eligibility is diagnostic: it excludes pacing, tone and UI-slot gates. */
export function contentContextFailure(event, life, seen = life.content?.seen ?? [], actorId) {
  if (life.age < event.minAge || life.age > event.maxAge) return 'age';
  if (!contentConditionsMatch(life, event.conditions)) return 'conditions';
  let ancestor;
  if (event.after) {
    const after = event.after;
    ancestor = [...seen].reverse().find(row => row.eventId === after.eventId && row.choiceId !== 'skipped'
      && (!after.choiceId || row.choiceId === after.choiceId)
      && life.age - row.age >= after.minYears && life.age - row.age <= after.maxYears);
    if (!ancestor) return 'continuation';
  }
  if (event.actor) {
    const actors = actorsFor(life, event.actor).filter(id => !event.after?.sameActor || id === ancestor?.actorId);
    if (!actors.length || (actorId !== undefined && !actors.includes(actorId))) return 'actor';
  } else if (actorId !== undefined) return 'actor';
  return null;
}

function witness(life, snapshot, index) {
  return { life: index + 1, seed: life.seed, birthCity: life.birthCity, city: life.city,
    presentation: life.avatar?.presentation, age: life.age, eventId: snapshot.eventId,
    actorId: snapshot.actor?.id ?? null, actorAge: snapshot.actor ? personAge(life, snapshot.actor.id) : null,
    job: life.path?.work.job?.job ?? null, workTrack: recognizedPolicyWorkTrack(life), pension: life.path?.work.pension?.kind ?? null,
    university: life.path?.university.student?.program ?? null, relationship: life.lifeSystems.family.stage,
    children: life.lifeSystems.family.childProfiles.length };
}

export function simulationGateFailures(report) {
  const failures = [];
  for (const policy of report.policies) {
    for (const key of ['repeatedEventsBeyondConfiguredLimit', 'repeatedFamiliesBeyondConfiguredLimit', 'cooldownViolations',
      'ageViolations', 'conditionViolations', 'actorViolations', 'continuationViolations', 'unknownOrUnloadedEvents',
      'replayFailures', 'stalledLives', 'budgetExhaustedLives']) {
      if (policy[key]) failures.push(policy.id + ': ' + key + '=' + policy[key]);
    }
    if (report.gates.requirePolicyTargets) for (const target of policy.targets) {
      if (!policy.milestones[target].livesAchieving) failures.push(policy.id + ': no life achieved ' + target);
    }
  }
  if (report.gates.requireOriginal28 && report.originalBaseline.unobservedAcrossPolicies.length) {
    failures.push('Original baseline IDs still unobserved: ' + report.originalBaseline.unobservedAcrossPolicies.join(', '));
  }
  return failures;
}

async function simulatePolicies({ manifest, authoredEvents, lives, policies, maxTurns, rotateRemoteChoices, outputDir }) {
  const loaded = new Map(), metadata = new Map(), catalogue = [];
  const openingsByAge = Array.from({ length: MAX_AGE + 1 }, () => []);
  const continuationsByParent = new Map();
  for (const descriptor of manifest.packs) {
    const pack = JSON.parse(await readFile(join(outputDir, descriptor.path), 'utf8'));
    for (const event of pack.events) {
      metadata.set(event.id, event);
      catalogue.push(event);
      if (event.after) {
        const key = event.after.eventId;
        const continuations = continuationsByParent.get(key) ?? [];
        continuations.push(event);
        continuationsByParent.set(key, continuations);
      } else {
        for (let age = event.minAge; age <= event.maxAge; age++) openingsByAge[age].push(event);
      }
    }
  }
  const policyReports = [];
  let installedSignature = null;
  try {
    for (const id of policies) {
      installedSignature = null;
      const definition = CONTENT_PLAY_POLICIES.find(policy => policy.id === id);
      const archive = [], exposure = new Map(), topicCounts = new Map(), actionCounts = new Map(), workTrackYears = new Map();
      const eventMetrics = new Map(catalogue.map(event => [event.id, { contextEligibleYears: 0, loadedContextEligibleYears: 0, selected: 0, livesSelected: 0, firstWitness: null }]));
      const milestoneMetrics = Object.fromEntries(POLICY_MILESTONES.map(name => [name, { livesAchieving: 0, cohortLives: lives, firstAge: null, witnesses: [] }]));
      const result = { id, description: definition.description, targets: definition.targets, lives,
        yearsAdvanced: 0, turns: 0, pregnancyTurns: 0, selectedEvents: 0, continuationsObserved: 0,
        repeatedEventsBeyondConfiguredLimit: 0, repeatedFamiliesBeyondConfiguredLimit: 0, cooldownViolations: 0,
        ageViolations: 0, conditionViolations: 0, actorViolations: 0, continuationViolations: 0, unknownOrUnloadedEvents: 0,
        stalledLives: 0, budgetExhaustedLives: 0, completedLives: 0, replayChecksWithoutCatalogue: 0, replayFailures: 0,
        largestSaveBytes: 0, successfulActions: 0, attemptedActions: 0, maximumActionsInOneTurn: 0, samples: [], failureExamples: [] };
      let totalFamilies = 0, totalAge = 0;
      for (let index = 0; index < lives; index++) {
        const seed = (0x4bd23f1 + Math.imul(index + 1, 2654435761)) >>> 0;
        const presentation = index % 2 ? 'male' : 'female';
        let life = startCareerLife(newProfileLife({ seed, city: cityIds[index % cityIds.length], presentation,
          avatar: automaticAppearance(presentation, seed), profile: { name: presentation === 'male' ? 'Тест Иванов' : 'Тест Иванова', talent: 'none', vip: false, wealthy: false, disposition: null } }));
        // Cohorts share exactly the same births. Only the player strategy changes.
        if (index % 5 === 0) archive.length = 0;
        setContentHistory({ life, album: archive });
        const progress = createPolicyProgress(), seenCounts = new Map(), familyCounts = new Map();
        let stalled = false;
        for (let turn = 0; turn < maxTurns && !life.finished; turn++) {
          result.turns++;
          const opening = life;
          life = applyContentPlayPolicy(life, id, index, progress, { rotateRemoteChoices });
          // Policy actions may move a student or change job/family context. Use
          // the real selector again after those actions, before each birthday.
          const descriptors = chooseContentPacks(manifest, contentContextForLife(life));
          const packs = [];
          for (const descriptor of descriptors) {
            if (!loaded.has(descriptor.path)) loaded.set(descriptor.path, JSON.parse(await readFile(join(outputDir, descriptor.path), 'utf8')));
            packs.push(loaded.get(descriptor.path));
          }
          for (const key of loaded.keys()) if (loaded.size > 24 && !descriptors.some(pack => pack.path === key)) loaded.delete(key);
          // Controls are fixed for this run. Reuse an identical ordered pack
          // set just as the client does; a replay clear invalidates this marker.
          const signature = JSON.stringify(descriptors.map(({ id, path, sha256 }) => [id, path, sha256]));
          if (signature !== installedSignature) {
            installContentPacks(packs, manifest);
            installedSignature = signature;
          }
          const installed = new Set(packs.flatMap(pack => pack.events.map(event => event.id)));
          const before = life;
          life = playYear(life);
          observePolicyState(life, progress, life !== before ? 'birthday' : null);
          if (life === opening) {
            result.stalledLives++; stalled = true;
            if (result.failureExamples.length < 5) result.failureExamples.push({ kind: 'stall', life: index + 1, seed, age: life.age,
              sceneId: life.sceneId, choiceId: life.choiceId, notice: life.lifeSystems.reproduction.notice,
              naming: life.lifeSystems.reproduction.naming, pregnancy: life.lifeSystems.reproduction.pregnancy,
              justice: life.justice?.case ?? null });
            break;
          }
          if (life.commands.length > before.commands.length && life.commands.at(-1)?.kind === 'pregnancy-turn') result.pregnancyTurns++;
          if (life.age > before.age) result.yearsAdvanced++;
          const command = life !== before && life.commands.at(-1)?.kind === 'year' ? life.commands.at(-1) : null;
          if (!command || life.finished) continue;
          const currentTrack = recognizedPolicyWorkTrack(life);
          if (currentTrack) increment(workTrackYears, currentTrack);
          const priorSeen = before.content?.seen ?? [];
          // A branch cannot contribute an eligible year until its parent has
          // actually been seen. The context check still verifies its latest
          // qualifying choice, time window, actor and all other conditions.
          const seenIds = new Set(priorSeen.map(entry => entry.eventId));
          const countContextYear = event => {
            if (contentContextFailure(event, life, priorSeen)) return;
            const metrics = eventMetrics.get(event.id);
            metrics.contextEligibleYears++;
            if (installed.has(event.id)) metrics.loadedContextEligibleYears++;
          };
          for (const event of openingsByAge[life.age]) countContextYear(event);
          for (const id of seenIds) {
            for (const event of continuationsByParent.get(id) ?? []) countContextYear(event);
          }
          const snapshot = command.contentEvent;
          if (!snapshot) continue;
          result.selectedEvents++;
          const event = metadata.get(snapshot.eventId);
          if (!event || !installed.has(snapshot.eventId)) { result.unknownOrUnloadedEvents++; continue; }
          const failure = contentContextFailure(event, life, priorSeen, snapshot.actor?.id);
          if (failure) result[{ age: 'ageViolations', conditions: 'conditionViolations', actor: 'actorViolations', continuation: 'continuationViolations' }[failure]]++;
          if (Boolean(event.actor) !== Boolean(snapshot.actor)) result.actorViolations++;
          increment(seenCounts, snapshot.eventId);
          increment(familyCounts, snapshot.family);
          if (seenCounts.get(snapshot.eventId) > (event.maxPerLife ?? 1)) result.repeatedEventsBeyondConfiguredLimit++;
          if (!event.after && familyCounts.get(snapshot.family) > (event.maxPerLife ?? 1)) result.repeatedFamiliesBeyondConfiguredLimit++;
          if (!event.after && priorSeen.some(row => row.family === event.family && life.age - row.age < (event.cooldownYears ?? 5))) result.cooldownViolations++;
          if (event.after) result.continuationsObserved++;
          increment(exposure, snapshot.eventId); increment(topicCounts, snapshot.topic);
          const metrics = eventMetrics.get(snapshot.eventId);
          metrics.selected++;
          if (seenCounts.get(snapshot.eventId) === 1) metrics.livesSelected++;
          metrics.firstWitness ??= witness(life, snapshot, index);
          if (index < 2 && result.samples.length < 16) result.samples.push({ life: index + 1, age: snapshot.age, id: snapshot.eventId, bg: snapshot.text.bg, en: snapshot.text.en });
        }
        if (life.finished) result.completedLives++;
        else if (!stalled) {
          result.budgetExhaustedLives++;
          if (result.failureExamples.length < 5) result.failureExamples.push({ kind: 'turn-budget', life: index + 1, seed, age: life.age });
        }
        const save = encodeSave(life);
        result.largestSaveBytes = Math.max(result.largestSaveBytes, Buffer.byteLength(save));
        if (index < 5 || index % 50 === 0) {
          clearContentPacks(); installedSignature = null; result.replayChecksWithoutCatalogue++;
          try { assert.deepEqual(decodeSave(save), life); } catch (error) {
            result.replayFailures++;
            if (result.failureExamples.length < 5) result.failureExamples.push({ kind: 'replay', life: index + 1, seed, age: life.age, message: error.message.slice(0, 500) });
          }
        }
        result.successfulActions += progress.successfulActions;
        result.attemptedActions += progress.attemptedActions;
        result.maximumActionsInOneTurn = Math.max(result.maximumActionsInOneTurn, progress.maximumActionsInOneTurn);
        for (const [action, count] of progress.actionCounts) increment(actionCounts, action, count);
        for (const [name, age] of Object.entries(progress.milestones)) {
          const metric = milestoneMetrics[name]; metric.livesAchieving++;
          metric.firstAge = metric.firstAge === null ? age : Math.min(metric.firstAge, age);
          if (metric.witnesses.length < 2) metric.witnesses.push({ life: index + 1, seed, birthCity: life.birthCity, presentation, age,
            action: progress.milestoneActions[name], ...progress.milestoneContexts[name] });
        }
        totalFamilies += new Set(life.content?.seen.map(row => row.family) ?? []).size;
        totalAge += life.age;
        archive.push(life);
      }
      Object.assign(result, {
        distinctEventsObserved: exposure.size, authoredEvents,
        distinctEventCoverage: Number((exposure.size / authoredEvents).toFixed(4)),
        meanEventsPerLife: average(result.selectedEvents, lives), meanUniqueFamiliesPerLife: average(totalFamilies, lives), meanFinalAge: average(totalAge, lives),
        milestones: milestoneMetrics, actions: sortedObject(actionCounts), workTrackYears: sortedObject(workTrackYears), topics: sortedObject(topicCounts), eventExposure: sortedObject(eventMetrics),
        unobservedInThisPolicy: [...metadata.keys()].filter(eventId => !exposure.has(eventId)).sort(),
        original28Observed: ORIGINAL_UNOBSERVED_EVENTS.filter(eventId => exposure.has(eventId)),
      });
      policyReports.push(result);
    }
  } finally { clearContentPacks(); }
  return { policyReports, eventIds: [...metadata.keys()] };
}

async function runBatches(config, workers) {
  if (workers === 1) return simulatePolicies(config);
  const batches = Array.from({ length: Math.min(workers, config.policies.length) }, () => []);
  config.policies.forEach((policy, index) => batches[index % batches.length].push(policy));
  const threads = batches.map(policies => new Worker(new URL(import.meta.url), {
    workerData: { contentSimulation: { ...config, policies } },
    execArgv: [],
  }));
  try {
    const results = await Promise.all(threads.map(async thread => (await once(thread, 'message'))[0]));
    const byId = new Map(results.flatMap(result => result.policyReports.map(policy => [policy.id, policy])));
    return { policyReports: config.policies.map(policy => byId.get(policy)), eventIds: results[0].eventIds };
  } finally {
    await Promise.all(threads.map(thread => thread.terminate()));
  }
}

/** Deterministic reachability cohorts; these are not population probabilities. */
export async function simulateContent({ lives = 250, policies = CONTENT_PLAY_POLICIES.map(policy => policy.id), maxTurns = 300,
  requirePolicyTargets = lives >= 25, requireOriginal28 = lives >= 250 && ORIGINAL_CONTENT_PLAY_POLICY_IDS.every(id => policies.includes(id)),
  rotateRemoteChoices = false, workers = 1, outputDir = join(REPO_ROOT, 'content-dist'), reportDir = join(REPO_ROOT, 'content-reports') } = {}) {
  if (!Number.isInteger(lives) || lives < 1 || lives > 10000) throw new Error('lives must be an integer from 1 through 10000');
  if (!Number.isInteger(maxTurns) || maxTurns < 1 || maxTurns > 1000) throw new Error('maxTurns must be an integer from 1 through 1000');
  if (!Number.isInteger(workers) || workers < 1 || workers > CONTENT_PLAY_POLICIES.length) throw new Error('workers must be between 1 and the number of available policies');
  if (!Array.isArray(policies) || !policies.length || new Set(policies).size !== policies.length
    || policies.some(id => !CONTENT_PLAY_POLICIES.some(policy => policy.id === id))) throw new Error('Unknown or duplicate simulation policy');
  const { manifest, report: build } = await buildContentCatalog({ outputDir });
  const { policyReports, eventIds } = await runBatches({ manifest, authoredEvents: build.counts.events, lives, policies, maxTurns,
    rotateRemoteChoices, outputDir }, Math.min(workers, policies.length));
  const sum = key => policyReports.reduce((value, policy) => value + policy[key], 0);
  const observed = new Set(policyReports.flatMap(policy => Object.entries(policy.eventExposure).filter(([, metrics]) => metrics.selected).map(([id]) => id)));
  const baseline = policyReports.find(policy => policy.id === 'baseline');
  const report = {
    schema: 2, policy: 'Deterministic gameplay cohorts with matched births; coverage counts only events actually emitted by normal annual engine transitions.',
    livesPerPolicy: lives, lives: sum('lives'), yearsAdvanced: sum('yearsAdvanced'), selectedEvents: sum('selectedEvents'),
    authoredEvents: build.counts.events, distinctEventsObserved: observed.size,
    distinctEventCoverage: Number((observed.size / build.counts.events).toFixed(4)), continuationsObserved: sum('continuationsObserved'),
    replayChecksWithoutCatalogue: sum('replayChecksWithoutCatalogue'), replayFailures: sum('replayFailures'),
    largestSaveBytes: Math.max(...policyReports.map(policy => policy.largestSaveBytes)),
    seedRule: '(0x4bd23f1 + imul(index + 1, 2654435761)) >>> 0; same seeds and alternating presentations in every cohort; cycles through the 29 birth cities in fixed order; local albums reset every five lives.',
    contextMetric: 'contextEligibleYears checks player age, hard conditions, a live eligible actor, and actual prerequisite choices. It deliberately excludes once-per-life/cooldown, tone, busy-year slots and weighting. loadedContextEligibleYears additionally requires the real chosen pack to be installed. Only selected counts establish reachability.',
    originalBaseline: { commit: 'a21cb56143df075b8349dd83437fd48f2cf44d59', lives: 250, observed: 125, authored: 153,
      previouslyUnobserved: ORIGINAL_UNOBSERVED_EVENTS,
      observedByRefreshedBaseline: baseline?.original28Observed ?? [],
      observedAcrossPolicies: ORIGINAL_UNOBSERVED_EVENTS.filter(id => observed.has(id)),
      unobservedAcrossPolicies: ORIGINAL_UNOBSERVED_EVENTS.filter(id => !observed.has(id)),
      exposureByPolicy: Object.fromEntries(ORIGINAL_UNOBSERVED_EVENTS.map(id => [id, Object.fromEntries(policyReports.map(policy => [policy.id, policy.eventExposure[id]?.selected ?? 0]))])),
    },
    unobservedAcrossPolicies: eventIds.filter(id => !observed.has(id)).sort(),
    ...(rotateRemoteChoices && { remoteChoices: 'Rotate through affordable remote options by life index and age in every cohort.' }),
    gates: { requirePolicyTargets, requireOriginal28, maxTurnsPerLife: maxTurns, failures: [] }, policies: policyReports,
    observations: 'A selected event is reachability evidence for these deterministic strategies, not a population frequency or exhaustive coverage of every branch, fragment, gender, city or seed. Professional milestones and workTrackYears require an actual recognized current job; generic employment is not proof of a profession. Healthcare deliberately uses secondary-qualified administrative roles and does not establish a clinical qualification. The original five cohorts remain separately selectable, including the original birthday strategy and changes exposed by runtime fixes.',
  };
  report.gates.failures = simulationGateFailures(report);
  await mkdir(reportDir, { recursive: true });
  await writeFile(join(reportDir, 'simulation.json'), JSON.stringify(report, null, 2) + '\n');
  await writeFile(join(reportDir, 'build.json'), JSON.stringify(build, null, 2) + '\n');
  if (report.gates.failures.length) throw new Error('Content simulation failed: ' + report.gates.failures.join('; ') + '. Inspect ' + join(reportDir, 'simulation.json'));
  return report;
}

if (!isMainThread && workerData?.contentSimulation) {
  parentPort.postMessage(await simulatePolicies(workerData.contentSimulation));
} else if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), options = {};
  for (let index = 0; index < args.length; index += 2) {
    const [key, value] = args.slice(index, index + 2);
    if (key === '--lives' && value) options.lives = Number(value);
    else if (key === '--policy' && value) options.policies = value.split(',');
    else if (key === '--choices' && value === 'rotate') options.rotateRemoteChoices = true;
    else if (key === '--workers' && value) options.workers = Number(value);
    else throw new Error('Usage: node scripts/content-simulate.mjs [--lives 250] [--policy ' + CONTENT_PLAY_POLICIES.map(policy => policy.id).join(',') + '] [--choices rotate] [--workers 4]');
  }
  const result = await simulateContent(options);
  console.log(JSON.stringify({ ...result, policies: result.policies.map(({ eventExposure, actions, samples, ...policy }) => policy) }, null, 2));
}
