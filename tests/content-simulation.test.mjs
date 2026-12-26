import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newProfileLife, startCareerLife, playYear, decodeSave, encodeSave } from '../src/engine.ts';
import { automaticAppearance } from '../src/lifeProfile.ts';
import { clearContentPacks } from '../src/content/runtime.ts';
import { applyContentPlayPolicy, createPolicyProgress } from '../scripts/content-play-policies.mjs';
import { ORIGINAL_UNOBSERVED_EVENTS, simulateContent } from '../scripts/content-simulate.mjs';

async function directories(t) {
  const root = await mkdtemp(join(tmpdir(), 'bglife-content-simulation-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { outputDir: join(root, 'packs'), reportDir: join(root, 'reports') };
}

test('parallel cohorts preserve choices, selection counts and replay results', async t => {
  const options = { ...await directories(t), lives: 1, policies: ['baseline', 'employment'], rotateRemoteChoices: true };
  assert.deepEqual(await simulateContent({ ...options, workers: 2 }), await simulateContent(options));
});

test('matched real-play cohorts attain their states, select contextual events and replay offline', async t => {
  const report = await simulateContent({ ...await directories(t), lives: 4, requirePolicyTargets: true });
  assert.equal(report.lives, 32);
  assert.equal(report.policies.length, 8);
  assert.equal(report.replayChecksWithoutCatalogue, 32);
  assert.equal(report.replayFailures, 0);
  assert.deepEqual(report.gates.failures, []);
  assert.equal(report.originalBaseline.previouslyUnobserved.length, 28);
  assert.deepEqual(report.originalBaseline.previouslyUnobserved, ORIGINAL_UNOBSERVED_EVENTS);
  assert.equal(new Set(ORIGINAL_UNOBSERVED_EVENTS).size, 28);

  for (const policy of report.policies) {
    assert.equal(policy.completedLives, 4, policy.id);
    assert.equal(policy.budgetExhaustedLives, 0, policy.id);
    assert.equal(policy.stalledLives, 0, policy.id);
    assert.ok(policy.maximumActionsInOneTurn <= 48, policy.id);
    assert.equal(Object.values(policy.eventExposure).reduce((sum, event) => sum + event.selected, 0), policy.selectedEvents);
    for (const event of Object.values(policy.eventExposure)) {
      assert.ok(event.selected <= event.loadedContextEligibleYears);
      assert.ok(event.loadedContextEligibleYears <= event.contextEligibleYears);
      assert.equal(Boolean(event.selected), Boolean(event.firstWitness));
    }
    for (const target of policy.targets) {
      assert.ok(policy.milestones[target].livesAchieving > 0, policy.id + ':' + target);
      assert.equal(policy.milestones[target].cohortLives, 4);
    }
  }
  const byId = Object.fromEntries(report.policies.map(policy => [policy.id, policy]));
  assert.equal(byId.baseline.milestones.employed.livesAchieving, 0);
  assert.equal(byId.baseline.milestones.married.livesAchieving, 0);
  assert.ok(byId.baseline.actions['activity:hospital.emergency'] > 0);
  assert.ok(Object.keys(byId.baseline.actions).every(id => id.startsWith('decision:') || id === 'activity:hospital.emergency'));
  assert.ok(Object.keys(byId.employment.actions).some(id => id.startsWith('path:work.accept.')));
  assert.ok(byId.employment.actions['path:insurance.pension'] > 0);
  assert.ok(byId.employment.actions['path:work.leave'] > 0);
  assert.ok(Object.keys(byId.university.actions).some(id => id.startsWith('path:university.enroll.')));
  assert.ok(byId.university.actions['path:university.session'] > 0);
  assert.ok(byId.romance.actions['activity:family.marry'] > 0);
  assert.ok(byId.parenthood.actions['activity:adoption.start-placement'] > 0);
  assert.ok(Object.keys(byId.parenthood.actions).some(id => id.endsWith('.intimacy.try')));
  assert.ok(byId.parenthood.actions['naming:name-children'] > 0);
  assert.ok(byId.parenthood.pregnancyTurns > 0);
  assert.ok(byId.parenthood.turns > byId.parenthood.yearsAdvanced);

  for (const [policyId, milestone, tracks] of [['software', 'softwareWork', ['qa', 'software']],
    ['healthcare', 'healthcareWork', ['health']], ['logistics', 'logisticsWork', ['logistics']]]) {
    const policy = byId[policyId];
    assert.ok(Object.keys(policy.actions).some(id => id.startsWith('path:work.accept.')), policyId);
    assert.ok(tracks.some(track => policy.workTrackYears[track] > 0), policyId);
    for (const witness of policy.milestones[milestone].witnesses) {
      assert.ok(witness.job && tracks.includes(witness.workTrack), policyId);
      assert.ok(witness.action.startsWith('path:work.accept.'), policyId);
      if (policyId === 'software') assert.ok(witness.degreeFields.includes('tech') || witness.vocationalField === 'tech');
      if (policyId === 'healthcare') {
        assert.ok(witness.secondaryDiploma);
        assert.match(witness.job, /^local-(clinic|animal)$/);
      }
    }
  }
  assert.ok(byId.software.workTrackYears.qa > 0);
  assert.ok(byId.software.workTrackYears.software > 0);
  assert.ok(Object.keys(byId.software.actions).some(id => id.startsWith('path:university.enroll.')));
  assert.ok(byId.software.actions['path:work.leave'] > 0);

  // These are actual selected scenes with state evidence, not eligible IDs
  // being counted as if the weighted engine had selected them. The small
  // cohort must exercise the conditions, regardless of which authored scene
  // is drawn after another pack is added to the library.
  const catalogue = new URL('../content/catalog/', import.meta.url);
  const files = (await readdir(catalogue, { recursive: true })).filter(file => file.endsWith('.json'));
  const events = (await Promise.all(files.map(async file => JSON.parse(await readFile(new URL(file, catalogue), 'utf8'))))).flat();
  const workWitnesses = events.flatMap(event => event.conditions?.employment === 'employed'
    ? [byId.employment.eventExposure[event.id].firstWitness].filter(Boolean) : []);
  assert.ok(workWitnesses.length > 0);
  assert.ok(workWitnesses.every(witness => witness.job));
  const childEvents = events.filter(event => event.actor?.role === 'child' && event.actor.minAge >= 8);
  assert.ok(childEvents.some(event => byId.parenthood.eventExposure[event.id].contextEligibleYears > 0));
  for (const event of childEvents.filter(event => byId.parenthood.eventExposure[event.id].firstWitness)) {
    const witness = byId.parenthood.eventExposure[event.id].firstWitness;
    assert.ok(witness.age >= event.minAge && witness.actorAge >= event.actor.minAge && witness.children > 0);
  }
  assert.ok(report.originalBaseline.unobservedAcrossPolicies.length > 0, 'small cohort must honestly retain its uncovered IDs');
});

test('policy actions are deterministic and never modify the input state', () => {
  clearContentPacks();
  const seed = 87, presentation = 'female';
  let life = startCareerLife(newProfileLife({ seed, city: 'sofia', presentation,
    avatar: automaticAppearance(presentation, seed),
    profile: { name: 'Тест Иванова', talent: 'none', vip: false, wealthy: false, disposition: null } }));
  for (let age = 0; age < 7; age++) life = playYear(life);
  assert.equal(life.age, 7);
  const original = JSON.stringify(life);
  const a = applyContentPlayPolicy(life, 'university', 0, createPolicyProgress());
  const b = applyContentPlayPolicy(life, 'university', 0, createPolicyProgress());
  assert.equal(JSON.stringify(life), original);
  assert.ok(a.commands.length > life.commands.length);
  assert.deepEqual(a, b);
  assert.deepEqual(decodeSave(encodeSave(a)), a);
  assert.throws(() => applyContentPlayPolicy(life, 'invented-policy', 0, createPolicyProgress()), /Unknown content play policy/);
});

test('an unfinished life at the turn cap fails and leaves a diagnostic report', async t => {
  const options = { ...await directories(t), lives: 1, policies: ['parenthood'], maxTurns: 2, requirePolicyTargets: false };
  await assert.rejects(simulateContent(options), /budgetExhaustedLives=1/);
  const report = JSON.parse(await readFile(join(options.reportDir, 'simulation.json'), 'utf8'));
  assert.equal(report.policies[0].completedLives, 0);
  assert.equal(report.policies[0].budgetExhaustedLives, 1);
  assert.equal(report.policies[0].stalledLives, 0);
  assert.equal(report.policies[0].yearsAdvanced, 2);
  assert.equal(report.policies[0].failureExamples[0].kind, 'turn-budget');
});

test('the original 28-event gate cannot be satisfied by baseline context eligibility', async t => {
  const options = { ...await directories(t), lives: 1, policies: ['baseline'], requireOriginal28: true };
  await assert.rejects(simulateContent(options), /Original baseline IDs still unobserved/);
  const report = JSON.parse(await readFile(join(options.reportDir, 'simulation.json'), 'utf8'));
  assert.ok(report.originalBaseline.unobservedAcrossPolicies.includes('child-knows-more'));
  assert.equal(report.originalBaseline.exposureByPolicy['child-knows-more'].baseline, 0);
  assert.ok(report.gates.failures.some(message => message.includes('Original baseline IDs')));
});
