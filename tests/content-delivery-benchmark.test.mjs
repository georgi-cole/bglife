import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { benchmarkDelivery } from '../scripts/content-benchmark-delivery.mjs';
import { CONTENT_ENGINE_VERSION, MAX_PACK_BYTES } from '../src/content/schema.ts';
import { MAX_ACTIVE_BYTES, MAX_CACHE_BYTES } from '../src/content/manifest.ts';

/** Small compiled protocol fixtures; synthetic text measures bytes, not creative variety. */
async function fixture(t, { packs = 4, eventsPerPack = 3, textLength = 100 } = {}) {
  const outputDir = await mkdtemp(join(tmpdir(), 'bglife-delivery-benchmark-'));
  t.after(() => rm(outputDir, { recursive: true, force: true }));
  await mkdir(join(outputDir, 'packs'));
  const descriptors = [];
  for (let index = 0; index < packs; index++) {
    const id = 'bench-pack-' + String(index).padStart(4, '0');
    const topic = 'bench-topic-' + index % 4;
    const events = Array.from({ length: eventsPerPack }, (_, eventIndex) => {
      const eventId = id + '-event-' + eventIndex;
      return { id: eventId, version: 1, family: eventId, topic, minAge: 18, maxAge: 100,
        title: { bg: 'Синтетична проба ' + eventIndex, en: 'Synthetic fixture ' + eventIndex },
        variants: [{ id: 'main', text: {
          bg: ('Синтетичен запис за измерване. '.repeat(100)).slice(0, textLength),
          en: ('Synthetic payload for measurement. '.repeat(100)).slice(0, textLength),
        } }], tone: 'neutral' };
    });
    const raw = JSON.stringify({ schema: 1, id, version: 'fixture-v1', events }) + '\n';
    const bytes = Buffer.byteLength(raw);
    assert.ok(bytes <= MAX_PACK_BYTES);
    const sha256 = createHash('sha256').update(raw).digest('hex');
    const path = `packs/${id}.${sha256}.json`;
    await writeFile(join(outputDir, path), raw);
    descriptors.push({ id, path, sha256, bytes, eventCount: eventsPerPack, minAge: 18, maxAge: 100, categories: [topic] });
  }
  const manifest = { schemaVersion: 1, catalogVersion: 'delivery-fixture-v1', minEngineVersion: CONTENT_ENGINE_VERSION,
    enabled: true, disabledEventIds: [], disabledFamilies: [], packs: descriptors,
    counts: { events: packs * eventsPerPack } };
  await writeFile(join(outputDir, 'manifest.json'), JSON.stringify(manifest) + '\n');
  return { outputDir, manifest };
}

test('delivery benchmark uses real streaming client, warm cache and a new offline client', async t => {
  const { outputDir, manifest } = await fixture(t);
  const report = await benchmarkDelivery({ outputDir });
  assert.equal(report.assertionsPassed, true);
  assert.equal(report.catalogue.events, 12);
  assert.equal(report.catalogue.packs, 4);
  assert.equal(report.catalogue.verifiedDownloadedPacks, 4);
  assert.equal(report.phases.cold.manifestRequests, 1);
  assert.equal(report.phases.cold.packRequests, 4);
  assert.equal(report.phases.cold.packBytes, manifest.packs.reduce((sum, pack) => sum + pack.bytes, 0));
  assert.equal(report.phases.cold.active.events, 12);
  assert.ok(report.phases.cold.receivedChunks >= 5);
  assert.equal(report.phases.warm.requests, 0);
  assert.equal(report.phases.warm.storeWrites, 0);
  assert.equal(report.phases.warm.activations, 0);
  assert.ok(report.phases.warm.elapsedMs > 0);
  assert.ok(report.phases.warm.processCpuMs.total >= 0);
  assert.equal(report.phases.offlineBoot.storeReads, 1);
  assert.equal(report.phases.offlineBoot.state, 'offline');
  assert.equal(report.phases.offlineBoot.networkRequests, 0);
  assert.equal(report.phases.offlineBoot.active.events, 12);
  assert.equal(report.observed.maximumRequestConcurrency, 2);
  assert.ok(report.observed.maximumSerializedStoreBytes > report.observed.maximumCacheBytes);
  assert.equal(report.observed.byteEvictionExercised, false);
  assert.equal(report.selector.contexts, 48);
  assert.equal(report.selector.timedCalls, 144);
  assert.ok(report.memory.processPeakRssBytes >= report.memory.rssAtStartBytes);
  assert.ok(report.methodology.excluded.includes('native SQLite'));
});

test('rotations cross the real 16 MiB LRU budget and survive offline restart', { timeout: 120_000 }, async t => {
  const { outputDir } = await fixture(t, { packs: 56, eventsPerPack: 70, textLength: 2000 });
  const report = await benchmarkDelivery({ outputDir });
  assert.equal(report.catalogue.events, 3920);
  assert.ok(report.catalogue.descriptorPayloadBytes > MAX_CACHE_BYTES);
  assert.ok(report.catalogue.downloadedUniquePackBytes > MAX_CACHE_BYTES);
  assert.ok(report.observed.maximumActivePacks <= 8);
  assert.ok(report.observed.maximumActiveBytes <= MAX_ACTIVE_BYTES);
  assert.ok(report.observed.maximumCacheBytes <= MAX_CACHE_BYTES);
  assert.equal(report.observed.byteEvictionExercised, true);
  assert.ok(report.observed.distinctEvictedPacks > 0);
  assert.ok(report.observed.evictionBytes > 0);
  assert.ok(report.phases.rotations.length >= 12);
  assert.equal(report.phases.offlineBoot.active.packs, 8);
  assert.equal(report.phases.offlineBoot.active.events, 560);
  assert.equal(report.phases.offlineBoot.packRequests, 0);
  assert.ok(report.phases.offlineBoot.cache.rawPackBytes > 15 * 1024 * 1024);
});

test('delivery benchmark rejects a same-length pack whose real hash is wrong', async t => {
  const { outputDir, manifest } = await fixture(t, { packs: 1, eventsPerPack: 1 });
  const path = join(outputDir, manifest.packs[0].path);
  const original = await readFile(path, 'utf8');
  const changed = original.replace('"version":1', '"version":2');
  assert.notEqual(changed, original);
  assert.equal(Buffer.byteLength(changed), Buffer.byteLength(original));
  await writeFile(path, changed);
  await assert.rejects(benchmarkDelivery({ outputDir }), /cold-client-cache: incomplete or wrong active selection/);
});
