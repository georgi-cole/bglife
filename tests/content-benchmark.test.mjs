import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildContentCatalog } from '../scripts/content-build.mjs';
import { DEFAULT_BENCHMARK_SIZES, assertResourceBudget, estimateFixtureResources,
  generateSyntheticFixture, parseBenchmarkArgs, runBenchmark, validateBenchmarkSizes,
  verifyCompiledOutput } from '../scripts/content-benchmark.mjs';

async function scratch(t) {
  const root = await mkdtemp(join(tmpdir(), 'bglife-benchmark-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
const sha256 = value => createHash('sha256').update(value).digest('hex');

test('benchmark CLI rejects malformed, repeated and out-of-budget requests before writing', () => {
  assert.deepEqual(parseBenchmarkArgs([]).sizes, DEFAULT_BENCHMARK_SIZES);
  assert.deepEqual(parseBenchmarkArgs(['--sizes', '16,251', '--timeout-ms', '45000', '--compile-only']),
    { sizes: [16, 251], timeoutMs: 45000, delivery: false });
  for (const sizes of [[], [0], [-1], [1.5], [1_000_001], [1, 1], ['10'], null]) {
    assert.throws(() => validateBenchmarkSizes(sizes), /sizes/);
  }
  for (const args of [['--unknown'], ['--sizes'], ['--sizes', '10,'], ['--sizes', '10,10'],
    ['--sizes', '10', '--sizes', '20'], ['--timeout-ms', '0'], ['--timeout-ms', '1.5'],
    ['--timeout-ms', '14400001'], ['--compile-only', '--compile-only'], ['--report', '--sizes', '10']]) {
    assert.throws(() => parseBenchmarkArgs(args));
  }
  const estimate = estimateFixtureResources(1000);
  assert.throws(() => assertResourceBudget({ diskAvailableBytes: estimate.requiredFreeDiskBytes - 1,
    memory: { effectiveAvailableBytes: Number.MAX_SAFE_INTEGER } }, estimate), /Insufficient scratch disk/);
  assert.throws(() => assertResourceBudget({ diskAvailableBytes: Number.MAX_SAFE_INTEGER,
    memory: { effectiveAvailableBytes: estimate.requiredAvailableMemoryBytes - 1 } }, estimate), /Insufficient available memory/);
});

test('preflight source upper bounds include arc-heavy partial shards', async t => {
  for (const size of [16, 32, 100, 251]) {
    const root = await scratch(t);
    const fixture = await generateSyntheticFixture({ root, size });
    const estimate = estimateFixtureResources(size);
    assert.ok(estimate.sourceBytesUpper >= fixture.sourceBytes,
      `${size}: source ${fixture.sourceBytes} must fit preflight ${estimate.sourceBytesUpper}`);
  }
});

test('representative fixture compiles complete in-shard arcs, exact counts and verified immutable bytes', async t => {
  const root = await scratch(t);
  const fixture = await generateSyntheticFixture({ root, size: 501 });
  const files = await readdir(fixture.sourceDir);
  assert.equal(files.length, 3);
  const sources = await Promise.all(files.sort().map(async file => JSON.parse(await readFile(join(fixture.sourceDir, file), 'utf8'))));
  assert.deepEqual(sources.map(rows => rows.length), [250, 250, 1]);
  for (const rows of sources) {
    const ids = new Set(rows.map(event => event.id));
    for (const event of rows.filter(event => event.after)) assert.ok(ids.has(event.after.eventId), 'Continuation stays in the source shard');
  }
  assert.equal(fixture.distribution.familyIds, 453);
  assert.equal(fixture.distribution.fourNodeArcs, 16);
  assert.equal(fixture.distribution.followUps, 48);
  assert.deepEqual(fixture.distribution.familySizeHistogram, { '1': 437, '4': 16 });
  const { report, manifest } = await buildContentCatalog({ ...fixture, write: true });
  assert.equal(report.counts.events, 501);
  assert.equal(report.counts.families, 453);
  assert.equal(report.counts.bodyVariants, 612);
  assert.equal(report.counts.fragmentAlternatives, 216);
  assert.equal(report.counts.followUps, 48);
  assert.equal(report.sourceBytes, fixture.sourceBytes);
  const verified = await verifyCompiledOutput({ outputDir: fixture.outputDir, expectedEvents: 501 });
  assert.equal(verified.eventCount, 501);
  assert.equal(verified.checkedPacks, 3);
  assert.equal(verified.packBytes, report.publishedBytes);
  assert.equal(verified.buildReportBytes, (await stat(join(fixture.outputDir, 'build-report.json'))).size);
  assert.ok(verified.largestPackBytes <= 512 * 1024);
  assert.ok(verified.recordBytes.meanIncludingPackOverhead > 1300, 'Fixture includes representative bilingual payload rather than tiny ID-only rows');
  for (const descriptor of manifest.packs) {
    const raw = await readFile(join(fixture.outputDir, descriptor.path));
    assert.equal(raw.length, descriptor.bytes);
    assert.equal(sha256(raw), descriptor.sha256);
  }
  const target = join(fixture.outputDir, manifest.packs[0].path);
  const original = await readFile(target);
  const corrupted = Buffer.from(original);
  const titleAt = corrupted.indexOf('Test situation');
  assert.ok(titleAt > 0);
  corrupted[titleAt] = 'B'.charCodeAt(0);
  await writeFile(target, corrupted);
  await assert.rejects(verifyCompiledOutput({ outputDir: fixture.outputDir, expectedEvents: 501 }), /SHA-256/);
  await writeFile(target, original);
  await writeFile(join(fixture.outputDir, 'packs', 'unexpected.json'), '{}');
  await assert.rejects(verifyCompiledOutput({ outputDir: fixture.outputDir, expectedEvents: 501 }), /No missing or extra pack files/);
});

test('isolated compiler runs are reproducible, checkpoint compact reports and remove every fixture', async t => {
  const root = await scratch(t), firstPath = join(root, 'first.json'), secondPath = join(root, 'second.json');
  const completed = [];
  const first = await runBenchmark({ sizes: [16, 251], reportPath: firstPath, tempParent: root,
    delivery: false, authoredReference: false, timeoutMs: 45000,
    onProgress: row => { if (row.phase === 'size-complete') completed.push(row); } });
  assert.equal(first.status, 'complete');
  assert.equal(completed.length, 2);
  assert.ok(completed.every(row => row.cleaned && row.status === 'complete'));
  assert.notEqual(first.runs[0].compiler.memory.pid, first.runs[1].compiler.memory.pid);
  for (const row of first.runs) {
    assert.equal(row.compiler.exitCode, 0);
    assert.equal(row.compiler.exitSignal, null);
    assert.equal(row.compiler.build.counts.events, row.size);
    assert.equal(row.compiler.verification.eventCount, row.size);
    assert.equal(row.compiler.build.repeatedFamilies, undefined, 'Report retains a group count rather than every family ID');
    assert.ok(row.compiler.memory.peakRssBytes > 0);
    assert.match(row.compiler.memory.scope, /generation.*build.*verification/);
    assert.equal(row.delivery.status, 'not-run');
    assert.equal(row.cleanup.removed, true);
    await assert.rejects(stat(row.fixtureRoot), { code: 'ENOENT' });
  }
  const checkpoint = JSON.parse(await readFile(firstPath, 'utf8'));
  assert.equal(checkpoint.status, 'complete');
  assert.equal(checkpoint.runs.length, 2);
  const second = await runBenchmark({ sizes: [16], reportPath: secondPath, tempParent: root,
    delivery: false, authoredReference: false, timeoutMs: 45000 });
  assert.equal(second.status, 'complete');
  assert.equal(first.sourceFingerprint.sha256, second.sourceFingerprint.sha256);
  assert.equal(first.runs[0].compiler.generation.sourceDigestSha256, second.runs[0].compiler.generation.sourceDigestSha256);
  assert.equal(first.runs[0].compiler.verification.manifestSha256, second.runs[0].compiler.verification.manifestSha256);
  assert.equal(first.runs[0].compiler.verification.packDigestSha256, second.runs[0].compiler.verification.packDigestSha256);
  assert.deepEqual((await readdir(root)).sort(), ['first.json', 'second.json']);
});

test('worker timeout reports failure honestly and removes partially created fixtures', async t => {
  const root = await scratch(t), reportPath = join(root, 'timeout.json');
  const report = await runBenchmark({ sizes: [250], reportPath, tempParent: root,
    delivery: false, authoredReference: false, timeoutMs: 1 });
  assert.equal(report.status, 'failed');
  assert.equal(report.runs[0].status, 'failed');
  assert.equal(report.runs[0].compiler.error.name, 'TimeoutError');
  assert.equal(report.runs[0].compiler.status, 'failed');
  assert.equal(report.runs[0].compiler.memory.unavailable, true);
  assert.equal(report.runs[0].cleanup.removed, true);
  await assert.rejects(stat(report.runs[0].fixtureRoot), { code: 'ENOENT' });
  assert.equal(JSON.parse(await readFile(reportPath, 'utf8')).status, 'failed');
  assert.deepEqual(await readdir(root), ['timeout.json']);
});
