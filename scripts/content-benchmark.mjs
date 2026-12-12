import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { availableParallelism, freemem, release, tmpdir, totalmem } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { getHeapStatistics } from 'node:v8';
import { buildContentCatalog, REPO_ROOT } from './content-build.mjs';
import { MAX_PACK_BYTES, MAX_PACK_EVENTS, parseContentPack } from '../src/content/schema.ts';
import { MAX_MANIFEST_BYTES, parseContentManifest } from '../src/content/manifest.ts';

const SCRIPT = fileURLToPath(import.meta.url);
const MIB = 1024 * 1024;
export const DEFAULT_BENCHMARK_SIZES = [10_000, 50_000, 1_000_000];
export const FIXTURE_VERSION = 'synthetic-capacity-v1';
export const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;
const TOPICS = ['community', 'family', 'work', 'leisure', 'travel', 'money'];
const hash = value => createHash('sha256').update(value).digest('hex');
const rounded = value => Math.round(value * 1000) / 1000;
const text = (bg, en) => ({ bg, en });
const errorInfo = error => ({ name: error?.name ?? 'Error', message: String(error?.message ?? error) });
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

export function validateBenchmarkSizes(sizes) {
  if (!Array.isArray(sizes) || !sizes.length || sizes.length > 12
    || sizes.some(value => !integer(value, 1, 1_000_000)) || new Set(sizes).size !== sizes.length) {
    throw new Error('sizes must contain 1–12 distinct integers from 1 through 1000000');
  }
  return [...sizes];
}

export function parseBenchmarkArgs(args) {
  const options = { sizes: [...DEFAULT_BENCHMARK_SIZES], timeoutMs: DEFAULT_TIMEOUT_MS, delivery: true };
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const option = args[index];
    if (seen.has(option)) throw new Error(`Repeated option ${option}`);
    seen.add(option);
    if (option === '--compile-only') options.delivery = false;
    else if (['--sizes', '--report', '--timeout-ms'].includes(option)) {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${option}`);
      if (option === '--sizes') {
        if (!/^\d+(,\d+)*$/.test(value)) throw new Error('--sizes expects comma-separated positive integer counts');
        options.sizes = value.split(',').map(Number);
      } else if (option === '--timeout-ms') {
        if (!/^\d+$/.test(value)) throw new Error('--timeout-ms expects an integer');
        options.timeoutMs = Number(value);
      } else options.reportPath = resolve(value);
    } else throw new Error(`Unknown option ${option}; use --sizes counts --report path --timeout-ms ms [--compile-only]`);
  }
  validateBenchmarkSizes(options.sizes);
  if (!integer(options.timeoutMs, 1, 4 * 60 * 60 * 1000)) throw new Error('timeoutMs must be 1–14400000 milliseconds per worker');
  return options;
}

/** Numeric markers prevent exact-byte duplication only. They are NOT semantic novelty. */
export function syntheticEvent(index, offset, shardIndex, shardLength) {
  const serial = String(index).padStart(7, '0');
  const arcEvents = Math.min(8, Math.floor(shardLength / 4)) * 4;
  const inArc = offset < arcEvents, stage = offset % 4, mode = offset % 4;
  const modular = !inArc && mode === 2, actor = inArc || mode === 3;
  const id = 'synthetic-event-' + serial;
  const family = inArc ? 'synthetic-arc-' + String(index - stage).padStart(7, '0') : 'synthetic-single-' + serial;
  const detailBg = modular ? '{{detail}}' : 'реда на задачите';
  const detailEn = modular ? '{{detail}}' : 'the order of the tasks';
  const bodyBg = `Синтетичен пример ${serial}: ${actor ? 'с {{actor}} ' : ''}обсъждаме ${detailBg} и сравняваме две идеи за малък общ проект. Това е тестов запис, а не нова авторска история.`;
  const bodyEn = `Synthetic example ${serial}: ${actor ? 'with {{actor}}, ' : ''}we discuss ${detailEn} and compare two ideas for a small shared project. This is a test record, not a new authored story.`;
  const event = { id, version: 1, family, topic: TOPICS[shardIndex % TOPICS.length], minAge: 18, maxAge: 100,
    title: text('Тестова ситуация ' + serial, 'Test situation ' + serial),
    variants: [{ id: 'main', text: text(bodyBg, bodyEn) }], tone: 'neutral', maxPerLife: 1, cooldownYears: 5 };
  if (actor) event.actor = { role: 'friend', minAge: 18 };
  if (inArc || mode !== 0) event.choices = [
    { id: 'continue', label: text('Обсъди следващата стъпка', 'Discuss the next step'),
      result: text('Подредихме конкретните задачи и оставихме кратка бележка за следващия разговор.',
        'We organised the specific tasks and left a short note for the next conversation.'), effect: { stats: { brains: 1, joy: 1 } } },
    { id: 'stop', label: text('Остави проекта дотук', 'Leave the project here'),
      result: text('Приключихме разговора спокойно и запазихме полезното от този малък опит.',
        'We ended the conversation calmly and kept what was useful from this small attempt.'), effect: { stats: { joy: 1 } } },
  ];
  if (!inArc && mode === 0) event.variants.push({ id: 'alternate', text: text(
    `Алтернативен синтетичен пример ${serial}: сравняваме две подредби на същата малка задача. Различният текст проверява броенето на варианти, а не разнообразието на сюжети.`,
    `Alternative synthetic example ${serial}: we compare two ways to arrange the same small task. The different text tests variant counting, not plot diversity.`) });
  if (modular) event.slots = { detail: [
    { id: 'materials', text: text('подреждането на материалите', 'the arrangement of the materials') },
    { id: 'turns', text: text('редуването на участниците', 'the order of the participants') },
  ] };
  if (!inArc && mode === 3) event.conditions = { minCash: 0 };
  if (inArc && stage > 0) event.after = { eventId: 'synthetic-event-' + String(index - 1).padStart(7, '0'),
    choiceId: 'continue', minYears: 2, maxYears: 6, sameActor: true };
  return event;
}

function shardEvents(size, shardIndex) {
  const start = shardIndex * MAX_PACK_EVENTS, length = Math.min(MAX_PACK_EVENTS, size - start);
  return Array.from({ length }, (_, offset) => syntheticEvent(start + offset, offset, shardIndex, length));
}

/** Upper estimate uses complete representative shards, with no fixture written yet. */
export function estimateFixtureResources(size) {
  validateBenchmarkSizes([size]);
  const sampleBytes = TOPICS.map((_, shard) => Buffer.byteLength(JSON.stringify(shardEvents(MAX_PACK_EVENTS * TOPICS.length, shard)) + '\n'));
  const shards = Math.ceil(size / MAX_PACK_EVENTS), worstShardBytes = Math.max(...sampleBytes);
  // A short final shard can be arc-heavy. Budget it as a full representative
  // shard rather than multiplying the lighter full-shard average by its count.
  const sourceBytesUpper = shards * (worstShardBytes + 1024);
  const workingBytesUpper = sourceBytesUpper * 2 + shards * 8192 + 16 * MIB;
  const reserveBytes = Math.max(256 * MIB, Math.ceil(workingBytesUpper * .15));
  return { sourceBytesUpper, workingBytesUpper, reserveBytes, requiredFreeDiskBytes: workingBytesUpper + reserveBytes,
    requiredAvailableMemoryBytes: 256 * MIB + size * 1536,
    memoryEstimateMeaning: 'A conservative preflight index allowance, not a measured peak or a guarantee against OOM.',
    representativeFullShardSourceBytes: { minimum: Math.min(...sampleBytes), maximum: worstShardBytes } };
}

async function optionalText(path) {
  try { return { path, value: (await readFile(path, 'utf8')).trim() }; }
  catch (error) { return { path, error: error.code ?? error.message }; }
}
const finiteBytes = value => /^\d+$/.test(value ?? '') && BigInt(value) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : null;

export async function resourceSnapshot(diskPath = tmpdir()) {
  const disk = await statfs(diskPath);
  const memoryInfo = await optionalText('/proc/meminfo');
  const availableMatch = memoryInfo.value?.match(/^MemAvailable:\s+(\d+)\s+kB$/m);
  const hostAvailableBytes = availableMatch ? Number(availableMatch[1]) * 1024 : freemem();
  const membership = await optionalText('/proc/self/cgroup');
  const bases = new Map([
    ['/sys/fs/cgroup', 'v2'], ['/sys/fs/cgroup/memory', 'v1'],
  ]);
  for (const line of membership.value?.split('\n') ?? []) {
    const [hierarchy, controllers, groupPath] = line.split(':');
    if (groupPath && hierarchy === '0' && controllers === '') bases.set(join('/sys/fs/cgroup', groupPath.replace(/^\/+/, '')), 'v2');
    else if (groupPath && controllers?.split(',').includes('memory')) bases.set(join('/sys/fs/cgroup/memory', groupPath.replace(/^\/+/, '')), 'v1');
  }
  const observations = [];
  for (const [base, version] of bases) {
    const files = version === 'v2' ? ['memory.max', 'memory.current', 'memory.peak'] : ['memory.limit_in_bytes', 'memory.usage_in_bytes', 'memory.max_usage_in_bytes'];
    const [limit, current, peak] = await Promise.all(files.map(file => optionalText(join(base, file))));
    observations.push({ version, base, limit, current, peak });
  }
  const bounded = observations.map(row => ({ ...row, limitBytes: finiteBytes(row.limit.value), currentBytes: finiteBytes(row.current.value) }))
    .filter(row => row.limitBytes !== null && row.currentBytes !== null && row.limitBytes < 2 ** 50);
  const cgroupAvailableBytes = bounded.length ? Math.min(...bounded.map(row => Math.max(0, row.limitBytes - row.currentBytes))) : null;
  return { diskPath, diskAvailableBytes: disk.bavail * disk.bsize,
    memory: { hostTotalBytes: totalmem(), hostFreeBytes: freemem(), hostAvailableBytes,
      hostAvailableSource: availableMatch ? '/proc/meminfo MemAvailable' : 'os.freemem', cgroupAvailableBytes,
      effectiveAvailableBytes: Math.min(hostAvailableBytes, cgroupAvailableBytes ?? Infinity),
      cgroupStatus: bounded.length ? 'finite-limit-observed' : observations.some(row => row.limit.value) ? 'no-finite-readable-limit' : 'unavailable',
      cgroupObservations: observations } };
}

export function assertResourceBudget(resources, estimate) {
  if (resources.diskAvailableBytes < estimate.requiredFreeDiskBytes) throw new Error(`Insufficient scratch disk: ${resources.diskAvailableBytes} available bytes; ${estimate.requiredFreeDiskBytes} estimated required including reserve`);
  if (resources.memory.effectiveAvailableBytes < estimate.requiredAvailableMemoryBytes) throw new Error(`Insufficient available memory: ${resources.memory.effectiveAvailableBytes} available bytes; ${estimate.requiredAvailableMemoryBytes} preflight allowance required`);
}

export async function generateSyntheticFixture({ root, size, onProgress = () => {} }) {
  validateBenchmarkSizes([size]);
  const sourceDir = join(root, 'catalog'), outputDir = join(root, 'output'), controlFile = join(root, 'control.json');
  await mkdir(sourceDir, { recursive: false });
  const started = performance.now(), shardCount = Math.ceil(size / MAX_PACK_EVENTS);
  let sourceBytes = 0, arcCount = 0, decisionEvents = 0, modularEvents = 0, bodyVariants = 0, fragmentAlternatives = 0;
  const sourceDigest = createHash('sha256');
  for (let shard = 0; shard < shardCount; shard++) {
    const events = shardEvents(size, shard), file = 'synthetic-' + String(shard).padStart(6, '0') + '.json';
    const raw = JSON.stringify(events) + '\n';
    sourceBytes += Buffer.byteLength(raw); arcCount += Math.min(8, Math.floor(events.length / 4));
    for (const event of events) {
      decisionEvents += Number(Boolean(event.choices)); modularEvents += Number(Boolean(event.slots));
      bodyVariants += event.variants.length; fragmentAlternatives += Object.values(event.slots ?? {}).reduce((sum, rows) => sum + rows.length, 0);
    }
    sourceDigest.update(file + '\0' + hash(raw) + '\n');
    await writeFile(join(sourceDir, file), raw, { flag: 'wx' });
    if ((shard + 1) % Math.max(1, Math.ceil(shardCount / 10)) === 0 || shard + 1 === shardCount) onProgress({ phase: 'generation', shardsWritten: shard + 1, shardCount });
  }
  await writeFile(controlFile, JSON.stringify({ catalogVersion: FIXTURE_VERSION, enabled: true, disabledEventIds: [], disabledFamilies: [] }) + '\n', { flag: 'wx' });
  return { sourceDir, outputDir, controlFile, elapsedMs: rounded(performance.now() - started), sourceBytes, sourceFiles: shardCount,
    sourceDigestSha256: sourceDigest.digest('hex'), distribution: { events: size, decisionEvents, journalOnlyEvents: size - decisionEvents,
      modularEvents, bodyVariants, fragmentAlternatives, fourNodeArcs: arcCount, followUps: arcCount * 3,
      familyIds: size - arcCount * 3, familySizeHistogram: { '1': size - arcCount * 4, '4': arcCount },
      familyMeaning: 'Structural synthetic IDs only; these are not independently authored or semantically distinct families.' } };
}

export async function verifyCompiledOutput({ outputDir, expectedEvents }) {
  const started = performance.now(), manifestRaw = await readFile(join(outputDir, 'manifest.json'));
  assert.ok(manifestRaw.length <= MAX_MANIFEST_BYTES, 'Manifest byte limit');
  const manifest = parseContentManifest(JSON.parse(manifestRaw));
  assert.ok(manifest, 'Written manifest parses');
  assert.equal(manifest.counts.events, expectedEvents);
  assert.equal(manifest.packs.length, Math.ceil(expectedEvents / MAX_PACK_EVENTS));
  const expectedFiles = manifest.packs.map(pack => pack.path.slice('packs/'.length)).sort();
  assert.deepEqual((await readdir(join(outputDir, 'packs'))).sort(), expectedFiles, 'No missing or extra pack files');
  let eventCount = 0, packBytes = 0, largestPackBytes = 0, smallestPackBytes = Infinity, eventBytes = 0, minEventBytes = Infinity, maxEventBytes = 0;
  const packDigest = createHash('sha256');
  for (const descriptor of manifest.packs) {
    const raw = await readFile(join(outputDir, descriptor.path));
    assert.equal(raw.length, descriptor.bytes, 'Written pack byte count');
    assert.equal(hash(raw), descriptor.sha256, 'Written pack SHA-256');
    assert.ok(raw.length <= MAX_PACK_BYTES, 'Written pack byte cap');
    const pack = parseContentPack(JSON.parse(raw));
    assert.ok(pack, 'Written pack parses'); assert.equal(pack.id, descriptor.id); assert.equal(pack.events.length, descriptor.eventCount);
    eventCount += pack.events.length; packBytes += raw.length;
    smallestPackBytes = Math.min(smallestPackBytes, raw.length); largestPackBytes = Math.max(largestPackBytes, raw.length);
    for (const event of pack.events) {
      const bytes = Buffer.byteLength(JSON.stringify(event));
      eventBytes += bytes; minEventBytes = Math.min(minEventBytes, bytes); maxEventBytes = Math.max(maxEventBytes, bytes);
    }
    packDigest.update(descriptor.path + '\0' + descriptor.sha256 + '\n');
  }
  assert.equal(eventCount, expectedEvents, 'All written event counts add up');
  const buildReportBytes = (await stat(join(outputDir, 'build-report.json'))).size;
  return { elapsedMs: rounded(performance.now() - started), eventCount, checkedPacks: manifest.packs.length,
    allPackHashesVerified: true, allPackSchemasVerified: true, manifestSha256: hash(manifestRaw), packDigestSha256: packDigest.digest('hex'),
    packBytes, manifestBytes: manifestRaw.length, activeDistributionBytes: packBytes + manifestRaw.length,
    buildReportBytes, smallestPackBytes, largestPackBytes, averagePackBytes: rounded(packBytes / manifest.packs.length),
    recordBytes: { minimum: minEventBytes, maximum: maxEventBytes, mean: rounded(eventBytes / eventCount),
      meanIncludingPackOverhead: rounded(packBytes / eventCount) } };
}

function memorySampler() {
  let samples = 0, heapUsed = 0, heapTotal = 0, external = 0, rss = 0;
  const sample = () => { const memory = process.memoryUsage(); samples++; heapUsed = Math.max(heapUsed, memory.heapUsed);
    heapTotal = Math.max(heapTotal, memory.heapTotal); external = Math.max(external, memory.external); rss = Math.max(rss, memory.rss); };
  sample(); const interval = setInterval(sample, 25); interval.unref();
  return () => { clearInterval(interval); sample(); const usage = process.resourceUsage(); return { pid: process.pid,
    peakRssBytes: usage.maxRSS * 1024, peakRssSource: 'process.resourceUsage().maxRSS (KiB × 1024), full process lifetime',
    sampledPeakRssBytes: rss, observedHeapUsedPeakBytes: heapUsed, observedHeapTotalPeakBytes: heapTotal,
    observedExternalPeakBytes: external, sampleIntervalMs: 25, samples,
    heapMeasurementMeaning: 'Sampled high-water observations, not an exact heap peak; synchronous work can run between samples.',
    v8HeapLimitBytes: getHeapStatistics().heap_size_limit, userCpuMs: rounded(usage.userCPUTime / 1000), systemCpuMs: rounded(usage.systemCPUTime / 1000) }; };
}

function compactBuildReport(report) {
  return { counts: report.counts, sourceFiles: report.sourceFiles, sourceBytes: report.sourceBytes, packCount: report.packCount,
    publishedBytes: report.publishedBytes, manifestBytes: report.manifestBytes, largestPackBytes: report.largestPackBytes,
    largestSnapshotEstimate: report.largestSnapshotEstimate, repeatedFamilyGroups: report.repeatedFamilies.length,
    lexicalReview: { ...report.lexicalReview, warnings: undefined, warningCount: report.lexicalReview.warnings.length,
      warningReportCap: 500, warningExamples: report.lexicalReview.warnings.slice(0, 5),
      scope: 'Existing bounded topic/signature checks, unchanged. Synthetic numeric markers are not semantic diversity.' } };
}

async function workerMain(kind, root, size) {
  if (!process.send || !['compiler', 'delivery'].includes(kind)) throw new Error('Benchmark workers require the benchmark parent IPC channel');
  validateBenchmarkSizes([size]);
  const started = performance.now(), finishMemory = memorySampler();
  const result = { status: 'running', kind, size }, progress = value => { result.phase = value.phase; process.send({ type: 'progress', ...value }); };
  try {
    if (kind === 'compiler') {
      progress({ phase: 'generation' });
      const fixture = await generateSyntheticFixture({ root, size, onProgress: progress });
      result.generation = { ...fixture, sourceDir: undefined, outputDir: undefined, controlFile: undefined };
      progress({ phase: 'build', generationElapsedMs: fixture.elapsedMs });
      const buildStarted = performance.now();
      const { report } = await buildContentCatalog({ ...fixture, write: true });
      result.build = { elapsedMs: rounded(performance.now() - buildStarted), ...compactBuildReport(report) };
      assert.equal(report.counts.events, size); assert.equal(report.counts.families, fixture.distribution.familyIds);
      assert.equal(report.counts.followUps, fixture.distribution.followUps); assert.equal(report.counts.bodyVariants, fixture.distribution.bodyVariants);
      assert.equal(report.sourceBytes, fixture.sourceBytes);
      progress({ phase: 'verification', buildElapsedMs: result.build.elapsedMs });
      result.verification = await verifyCompiledOutput({ outputDir: fixture.outputDir, expectedEvents: size });
      assert.equal(result.verification.packBytes, report.publishedBytes); assert.equal(result.verification.manifestBytes, report.manifestBytes);
    } else {
      progress({ phase: 'delivery' });
      const { benchmarkDelivery } = await import('./content-benchmark-delivery.mjs');
      const deliveryStarted = performance.now();
      result.delivery = await benchmarkDelivery({ outputDir: join(root, 'output') });
      result.deliveryElapsedMs = rounded(performance.now() - deliveryStarted);
    }
    result.status = 'complete';
  } catch (error) { result.status = 'failed'; result.error = errorInfo(error); }
  result.elapsedMs = rounded(performance.now() - started);
  result.memory = { ...finishMemory(), scope: kind === 'compiler'
    ? 'Full compiler-worker lifetime: Node startup/module loading, fixture generation, complete build and output verification. This is not an isolated build-only peak.'
    : 'Full delivery-worker lifetime: Node startup/module loading, loopback transport, client, cache and benchmark assertions. Compiler-worker memory is excluded.' };
  await new Promise(resolve => process.send({ type: 'result', result }, resolve));
  process.disconnect(); process.exitCode = result.status === 'complete' ? 0 : 1;
}

async function runWorker({ kind, root, size, timeoutMs, onProgress, signal }) {
  return new Promise(resolveWorker => {
    const started = performance.now(), child = spawn(process.execPath, [SCRIPT, '--worker', kind, root, String(size)], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let result, lastPhase = 'starting', stderr = '', stdout = '', stopped;
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-32768); });
    child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-32768); });
    child.on('message', message => {
      if (message?.type === 'progress') { lastPhase = message.phase; onProgress({ size, worker: kind, ...message }); }
      if (message?.type === 'result') result = message.result;
    });
    const stop = reason => { stopped = reason; child.kill('SIGKILL'); };
    const timer = setTimeout(() => stop({ name: 'TimeoutError', message: `${kind} worker exceeded ${timeoutMs} ms` }), timeoutMs);
    const abort = () => stop({ name: 'AbortError', message: 'Benchmark interrupted' });
    signal?.addEventListener('abort', abort, { once: true }); if (signal?.aborted) abort();
    child.on('error', error => { stopped = errorInfo(error); });
    child.on('close', (code, exitSignal) => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      const wallElapsedMs = rounded(performance.now() - started);
      const cleanExit = code === 0 && exitSignal === null;
      resolveWorker(result && !stopped && cleanExit ? { ...result, wallElapsedMs, exitCode: code, exitSignal } : {
        ...result, status: 'failed', kind, size, phase: lastPhase, wallElapsedMs, exitCode: code, exitSignal,
        error: stopped ?? result?.error ?? { name: 'WorkerExitError', message: result
          ? `${kind} worker returned a report but exited with code ${code} and signal ${exitSignal}`
          : `${kind} worker exited before returning its report (code ${code}, signal ${exitSignal})` },
        memory: result?.memory ?? { unavailable: true, reason: 'Worker exited before its final resource measurement; no peak RSS is asserted.' },
        ...(stderr && { stderrTail: stderr }), ...(stdout && { stdoutTail: stdout }),
      });
    });
  });
}

async function sourceFingerprint() {
  const files = [];
  async function visit(directory) {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile() && /\.(?:[cm]?js|tsx?|json)$/.test(entry.name)) files.push(path);
    }
  }
  await visit(join(REPO_ROOT, 'src'));
  for (const name of ['content-build.mjs', 'content-benchmark.mjs', 'content-benchmark-delivery.mjs']) files.push(join(REPO_ROOT, 'scripts', name));
  const entries = [];
  for (const path of files.sort()) {
    try { const raw = await readFile(path); entries.push({ path: relative(REPO_ROOT, path), bytes: raw.length, sha256: hash(raw) }); }
    catch (error) { if (error.code === 'ENOENT') entries.push({ path: relative(REPO_ROOT, path), missing: true }); else throw error; }
  }
  const digest = hash(entries.map(row => row.path + '\0' + (row.sha256 ?? 'missing') + '\n').join(''));
  return { algorithm: 'SHA-256 of sorted relative path + NUL + file SHA-256 + newline', sha256: digest, files: entries };
}

async function checkpoint(path, report) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + '.tmp-' + process.pid;
  await writeFile(temporary, JSON.stringify(report, null, 2) + '\n');
  await rename(temporary, path);
}

export async function runBenchmark({ sizes = DEFAULT_BENCHMARK_SIZES, reportPath = join(REPO_ROOT, 'content-reports/benchmark.json'),
  timeoutMs = DEFAULT_TIMEOUT_MS, delivery = true, tempParent = tmpdir(), onProgress = () => {}, signal, authoredReference = true } = {}) {
  sizes = validateBenchmarkSizes(sizes); reportPath = resolve(reportPath);
  if (!integer(timeoutMs, 1, 4 * 60 * 60 * 1000)) throw new Error('timeoutMs must be 1–14400000 milliseconds per worker');
  if (typeof delivery !== 'boolean') throw new Error('delivery must be a boolean');
  if (!relative(join(REPO_ROOT, 'content'), reportPath).startsWith('..')) throw new Error('Benchmark reports must stay outside content/');
  const started = performance.now();
  const report = { reportVersion: 1, fixtureVersion: FIXTURE_VERSION, synthetic: true, status: 'running', sizes, timeoutMs,
    meaning: 'Compiler and delivery capacity only. Repeated bilingual synthetic payloads with unique numeric markers are not creative content or semantic diversity.',
    environment: { node: process.version, platform: process.platform, architecture: process.arch, osRelease: release(), parallelism: availableParallelism(),
      isolation: 'Each size compiles in a fresh Node process; delivery runs in a separate fresh process after compiler exit.',
      filesystemCache: 'OS filesystem cache is not cleared. Fresh process does not imply cold filesystem cache.' },
    sourceFingerprint: await sourceFingerprint(), deliveryRequested: delivery, runs: [] };
  if (authoredReference) {
    const { report: authored } = await buildContentCatalog({ write: false });
    report.authoredReference = { method: 'Current authored catalogue checked with write:false outside benchmark workers', events: authored.counts.events,
      packBytes: authored.publishedBytes, meanPackBytesPerEvent: rounded(authored.publishedBytes / authored.counts.events) };
  }
  await checkpoint(reportPath, report);
  for (const size of sizes) {
    const row = { size, status: 'preflight' }; report.runs.push(row);
    let fixtureRoot;
    try {
      if (signal?.aborted) throw new Error('Benchmark interrupted before the next size');
      row.preflight = await resourceSnapshot(tempParent); row.estimate = estimateFixtureResources(size);
      assertResourceBudget(row.preflight, row.estimate);
      onProgress({ size, phase: 'preflight', diskAvailableBytes: row.preflight.diskAvailableBytes, requiredFreeDiskBytes: row.estimate.requiredFreeDiskBytes });
      fixtureRoot = await mkdtemp(join(tempParent, 'bglife-content-benchmark-')); row.fixtureRoot = fixtureRoot;
      row.status = 'compiling'; await checkpoint(reportPath, report);
      row.compiler = await runWorker({ kind: 'compiler', root: fixtureRoot, size, timeoutMs, onProgress, signal });
      if (row.compiler.status !== 'complete') throw new Error(row.compiler.error?.message ?? 'Compiler worker failed');
      row.status = 'compiled'; await checkpoint(reportPath, report);
      if (delivery) {
        row.deliveryPreflight = await resourceSnapshot(tempParent);
        row.delivery = await runWorker({ kind: 'delivery', root: fixtureRoot, size, timeoutMs, onProgress, signal });
        if (row.delivery.status !== 'complete') throw new Error(row.delivery.error?.message ?? 'Delivery worker failed');
      } else row.delivery = { status: 'not-run', reason: 'Explicit compile-only run' };
      row.status = 'complete';
    } catch (error) { row.status = 'failed'; row.error = errorInfo(error); report.status = 'failed'; }
    finally {
      if (fixtureRoot) {
        try { await rm(fixtureRoot, { recursive: true, force: true, maxRetries: 3 }); row.cleanup = { removed: true }; }
        catch (error) { row.cleanup = { removed: false, error: errorInfo(error) }; row.status = 'failed'; report.status = 'failed'; }
      } else row.cleanup = { removed: true, meaning: 'No fixture was created' };
      report.elapsedMs = rounded(performance.now() - started); await checkpoint(reportPath, report);
    }
    onProgress({ size, phase: 'size-complete', status: row.status, cleaned: row.cleanup.removed });
    if (row.status !== 'complete') break;
  }
  if (report.status !== 'failed') report.status = 'complete';
  report.elapsedMs = rounded(performance.now() - started); await checkpoint(reportPath, report);
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === SCRIPT) {
  if (process.argv[2] === '--worker') await workerMain(process.argv[3], process.argv[4], Number(process.argv[5]));
  else {
    const controller = new AbortController(), interrupted = () => controller.abort();
    process.once('SIGINT', interrupted); process.once('SIGTERM', interrupted);
    try {
      const options = parseBenchmarkArgs(process.argv.slice(2));
      console.log('Synthetic capacity benchmark; no creative-quality claim. Fixtures stay in OS scratch and are deleted after each size.');
      const report = await runBenchmark({ ...options, signal: controller.signal, onProgress: row => {
        if (row.phase === 'generation' && row.shardsWritten && row.shardsWritten !== row.shardCount) return;
        const detail = row.shardsWritten ? ` ${row.shardsWritten}/${row.shardCount} shards` : row.status ? ` ${row.status}; cleaned=${row.cleaned}` : '';
        console.log(`[${row.size}] ${row.phase}${detail}`);
      } });
      console.log(`${report.status}; report: ${options.reportPath ?? join(REPO_ROOT, 'content-reports/benchmark.json')}`);
      process.exitCode = report.status === 'complete' ? 0 : 1;
    } finally { process.removeListener('SIGINT', interrupted); process.removeListener('SIGTERM', interrupted); }
  }
}
