import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cityIds } from '../src/cities.ts';
import { createContentClient } from '../src/content/remoteClient.ts';
import { chooseContentPacks, parseContentManifest, MAX_ACTIVE_BYTES, MAX_ACTIVE_PACKS,
  MAX_CACHE_BYTES, MAX_CACHE_PACKS, MAX_MANIFEST_BYTES } from '../src/content/manifest.ts';
import { clearContentPacks, contentCatalogueStatus, installContentPacks } from '../src/content/runtime.ts';

const SOURCE_URL = 'https://content-benchmark.invalid/manifest.json';
const MAX_ROTATIONS = 32;
const MAX_REQUESTS = 600;
const round = value => Number(value.toFixed(3));
const percentile = (values, fraction) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(values.length * fraction) - 1)] ?? 0;
const hash = text => createHash('sha256').update(text).digest('hex');
const payload = descriptors => descriptors.reduce((sum, pack) => sum + pack.bytes, 0);
const descriptorEvents = descriptors => descriptors.reduce((sum, pack) => sum + pack.eventCount, 0);

/** Local transport measurement only: no synthetic data or player context leaves loopback. */
export async function benchmarkDelivery({ outputDir }) {
  if (!outputDir) throw new Error('benchmarkDelivery requires a compiled outputDir');
  outputDir = resolve(outputDir);
  const began = performance.now();
  const rssAtStart = process.memoryUsage().rss;
  const peakRssAtStart = process.resourceUsage().maxRSS * 1024;
  const manifestPath = join(outputDir, 'manifest.json');
  const manifestSize = (await stat(manifestPath)).size;
  assert.ok(manifestSize <= MAX_MANIFEST_BYTES, 'Manifest exceeds the client byte budget');
  const manifestText = await readFile(manifestPath, 'utf8');
  const manifest = parseContentManifest(JSON.parse(manifestText));
  assert.ok(manifest, 'Generated manifest must pass the real client schema');
  assert.equal(Buffer.byteLength(manifestText), manifestSize);
  assert.equal(manifest.enabled, true, 'A delivery fixture must be enabled');
  const fullEventCount = descriptorEvents(manifest.packs);
  assert.ok(Number.isSafeInteger(manifest.counts?.events), 'Compiler must report the complete event count');
  assert.equal(manifest.counts.events, fullEventCount, 'Manifest count must include every compiled record');
  const descriptors = new Map(manifest.packs.map(pack => [pack.id, pack]));
  const routes = new Map([['/manifest.json', { path: manifestPath, bytes: manifestSize, kind: 'manifest' }],
    ...manifest.packs.map(pack => ['/' + pack.path, { path: join(outputDir, pack.path), bytes: pack.bytes, kind: 'pack' }])]);

  // The actual ContentStore contract stores the entire serialized snapshot.
  // Keep reads/writes minimal; parsing and independent assertions happen outside phase timers.
  let serialized = null, reads = 0, writes = 0;
  const store = { async read() { reads++; return serialized; }, async write(raw) { writes++; serialized = raw; } };
  const requests = [], verifiedHashes = new Set(), downloadedHashes = new Set();
  let requestInFlight = 0, maximumConcurrency = 0, serverRequests = 0;
  let offline = false, clock = Date.now(), activations = 0, activePacks = [];
  let maximumActiveBytes = 0, maximumActivePacks = 0, maximumActiveEvents = 0;
  let maximumCacheBytes = 0, maximumCacheEntries = 0, maximumSerializedBytes = 0;
  let sampledPeakRss = rssAtStart;
  const sampleRss = () => { sampledPeakRss = Math.max(sampledPeakRss, process.memoryUsage().rss); };
  const sampler = setInterval(sampleRss, 20);
  sampler.unref();

  const server = createServer((request, response) => {
    serverRequests++;
    const route = request.method === 'GET' ? routes.get(request.url) : null;
    if (!route) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': route.bytes,
      'Cache-Control': route.kind === 'manifest' ? 'no-cache' : 'public, max-age=31536000, immutable' });
    const source = createReadStream(route.path, { highWaterMark: 32 * 1024 });
    source.on('error', error => response.destroy(error));
    response.on('close', () => source.destroy());
    source.pipe(response);
  });
  server.requestTimeout = 8000;
  server.headersTimeout = 8000;
  server.keepAliveTimeout = 500;
  let listening = false;
  try {
    await new Promise((resolveListen, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => { server.removeListener('error', reject); resolveListen(); });
    });
    listening = true;
    const loopback = 'http://127.0.0.1:' + server.address().port;
    const fetcher = async (input, init) => {
      const url = new URL(input);
      assert.equal(url.origin, new URL(SOURCE_URL).origin, 'Benchmark must never contact an external origin');
      assert.ok(routes.has(url.pathname) && !url.search, 'Client requested a file outside the compiled fixture');
      assert.ok(requests.length < MAX_REQUESTS, 'Delivery benchmark request budget exceeded');
      const entry = { kind: url.pathname === '/manifest.json' ? 'manifest' : 'pack', path: url.pathname,
        bytes: 0, chunks: 0, completed: false, failed: false, network: !offline };
      requests.push(entry);
      if (offline) { entry.failed = true; throw new Error('Deliberate offline fetch adapter'); }
      requestInFlight++;
      maximumConcurrency = Math.max(maximumConcurrency, requestInFlight);
      let finished = false;
      const finish = failed => {
        if (finished) return;
        finished = true; entry.failed = Boolean(failed); entry.completed = !failed; requestInFlight--;
      };
      try {
        const response = await fetch(loopback + url.pathname, init);
        const reader = response.body.getReader();
        // Count actual received stream chunks. The client still consumes a normal
        // Response with its own getReader/timeout/UTF-8/length/hash/schema checks.
        const body = new ReadableStream({
          async pull(controller) {
            try {
              const next = await reader.read();
              if (next.done) { finish(false); reader.releaseLock(); controller.close(); }
              else { entry.bytes += next.value.byteLength; entry.chunks++; controller.enqueue(next.value); }
            } catch (error) { finish(true); controller.error(error); }
          },
          async cancel(reason) { finish(true); await reader.cancel(reason); reader.releaseLock(); },
        });
        return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
      } catch (error) { finish(true); throw error; }
    };
    const activate = (packs, control) => {
      installContentPacks(packs, control);
      activations++;
      activePacks = packs;
      const selected = packs.map(pack => {
        const descriptor = descriptors.get(pack.id);
        assert.ok(descriptor, 'Activated pack absent from the complete manifest');
        assert.equal(pack.events.length, descriptor.eventCount);
        return descriptor;
      });
      const bytes = payload(selected), events = descriptorEvents(selected);
      assert.ok(packs.length <= MAX_ACTIVE_PACKS, 'Active pack cap exceeded');
      assert.ok(bytes <= MAX_ACTIVE_BYTES, 'Active payload cap exceeded');
      assert.equal(contentCatalogueStatus().events, events, 'Runtime installation must contain the selected events');
      maximumActivePacks = Math.max(maximumActivePacks, packs.length);
      maximumActiveBytes = Math.max(maximumActiveBytes, bytes);
      maximumActiveEvents = Math.max(maximumActiveEvents, events);
    };
    const clientOptions = { store, sourceUrl: SOURCE_URL, fetcher, now: () => clock, activate };
    let client = createContentClient(clientOptions);
    let previousCache = [];
    const evicted = new Set();
    let evictionOccurrences = 0, evictionBytes = 0;

    const cacheMetadata = (wanted, wroteSnapshot) => {
      assert.ok(serialized, 'Actual client must persist a cache snapshot');
      const snapshot = JSON.parse(serialized);
      assert.equal(snapshot.manifest.packs.length, manifest.packs.length, 'Cached manifest lost descriptors');
      assert.equal(snapshot.manifest.counts.events, fullEventCount, 'Cached manifest lost the catalogue count');
      assert.deepEqual(snapshot.manifest, manifest, 'Fetched manifest must match the complete generated manifest');
      assert.equal(snapshot.sourceUrl, SOURCE_URL);
      const current = snapshot.entries.map(entry => {
        const descriptor = descriptors.get(entry.descriptor.id);
        assert.deepEqual(entry.descriptor, descriptor, 'Cached descriptor differs from the generated one');
        assert.equal(Buffer.byteLength(entry.text), descriptor.bytes);
        if (!verifiedHashes.has(descriptor.sha256)) {
          assert.equal(hash(entry.text), descriptor.sha256, 'Independent Node SHA-256 disagrees with descriptor');
          verifiedHashes.add(descriptor.sha256);
        }
        return { descriptor, lastUsed: entry.lastUsed };
      });
      const bytes = payload(current.map(entry => entry.descriptor));
      assert.ok(bytes <= MAX_CACHE_BYTES, 'Raw pack cache exceeds 16 MiB');
      assert.ok(current.length <= MAX_CACHE_PACKS, 'Cache entry cap exceeded');
      assert.equal(new Set(current.map(entry => entry.descriptor.sha256)).size, current.length);
      const hashes = new Set(current.map(entry => entry.descriptor.sha256));
      assert.ok(wanted.every(pack => hashes.has(pack.sha256)), 'Selected pack missing from persisted cache');

      // Check observable cache invariants without reproducing the eviction algorithm.
      // The transport suite separately proves oldest-inactive vs active-pack protection.
      const activeHashes = new Set(wanted.map(pack => pack.sha256));
      const previousByHash = new Map(previousCache.map(entry => [entry.descriptor.sha256, entry]));
      for (const entry of current) {
        if (wroteSnapshot && activeHashes.has(entry.descriptor.sha256)) {
          assert.equal(entry.lastUsed, clock, 'Selected pack must have its use timestamp refreshed');
        } else {
          const previous = previousByHash.get(entry.descriptor.sha256);
          assert.ok(previous, 'An unrequested new pack appeared in the cache');
          assert.equal(entry.lastUsed, previous.lastUsed, wroteSnapshot
            ? 'Retained inactive pack timestamp changed' : 'Persisted timestamp changed without a cache write');
        }
      }
      for (const entry of previousCache) if (!hashes.has(entry.descriptor.sha256)) {
        evictionOccurrences++; evictionBytes += entry.descriptor.bytes; evicted.add(entry.descriptor.sha256);
      }
      previousCache = current;
      maximumCacheBytes = Math.max(maximumCacheBytes, bytes);
      maximumCacheEntries = Math.max(maximumCacheEntries, current.length);
      const serializedBytes = Buffer.byteLength(serialized);
      maximumSerializedBytes = Math.max(maximumSerializedBytes, serializedBytes);
      return { packs: current.length, rawPackBytes: bytes, serializedStoreBytes: serializedBytes };
    };

    const phase = async (name, context, force = false) => {
      clock += 1000;
      const wanted = chooseContentPacks(manifest, context);
      const startRequests = requests.length, startWrites = writes, startReads = reads;
      const startServer = serverRequests, startActivations = activations;
      const startCpu = process.cpuUsage();
      const start = performance.now();
      await client.refresh(context, force);
      const elapsedMs = performance.now() - start;
      const cpu = process.cpuUsage(startCpu);
      sampleRss();
      assert.deepEqual(activePacks.map(pack => pack.id), wanted.map(pack => pack.id), name + ': incomplete or wrong active selection');
      assert.equal(client.getStatus().state, offline ? 'offline' : 'ready', name + ': client must complete the requested phase');
      const cache = cacheMetadata(wanted, writes > startWrites);
      assert.equal(client.getStatus().cacheBytes, cache.rawPackBytes);
      const phaseRequests = requests.slice(startRequests);
      for (const request of phaseRequests.filter(request => request.kind === 'pack' && request.completed)) {
        const descriptor = manifest.packs.find(pack => '/' + pack.path === request.path);
        downloadedHashes.add(descriptor.sha256);
        assert.equal(request.bytes, descriptor.bytes, 'Received pack byte count differs from descriptor');
      }
      return { name, context, elapsedMs: round(elapsedMs), state: client.getStatus().state,
        processCpuMs: { user: round(cpu.user / 1000), system: round(cpu.system / 1000), total: round((cpu.user + cpu.system) / 1000) },
        requests: phaseRequests.length, networkRequests: serverRequests - startServer,
        manifestRequests: phaseRequests.filter(request => request.kind === 'manifest').length,
        packRequests: phaseRequests.filter(request => request.kind === 'pack').length,
        manifestBytes: phaseRequests.filter(request => request.kind === 'manifest').reduce((n, request) => n + request.bytes, 0),
        packBytes: phaseRequests.filter(request => request.kind === 'pack').reduce((n, request) => n + request.bytes, 0),
        receivedChunks: phaseRequests.reduce((n, request) => n + request.chunks, 0),
        storeReads: reads - startReads, storeWrites: writes - startWrites, activations: activations - startActivations,
        active: { packs: wanted.length, events: descriptorEvents(wanted), payloadBytes: payload(wanted), ids: wanted.map(pack => pack.id) },
        cache, processPeakRssBytes: process.resourceUsage().maxRSS * 1024 };
    };

    const initialContext = { age: 35, city: 'sofia', seed: 0x4bd23f1 };
    const cold = await phase('cold-client-cache', initialContext);
    assert.ok(cold.active.packs > 0, 'Fixture must offer an eligible adult selection');
    assert.equal(cold.manifestRequests, 1);
    assert.equal(cold.manifestBytes, manifestSize);
    assert.equal(cold.packRequests, cold.active.packs);
    const warm = await phase('warm-same-context', initialContext);
    assert.equal(warm.requests, 0, 'Warm same-context refresh must reuse downloaded packs');
    assert.equal(warm.storeReads, 0, 'Existing client should reuse its initialized snapshot');
    assert.equal(warm.storeWrites, 0, 'Unchanged validated active selection should not rewrite its cache');
    assert.equal(warm.activations, 0, 'Unchanged validated active selection should not reinstall its runtime data');

    const rotations = [];
    let lastContext = initialContext;
    for (let index = 0; index < MAX_ROTATIONS; index++) {
      lastContext = { age: [18, 25, 40, 65, 90, 35][index % 6], city: cityIds[(index * 7) % cityIds.length],
        seed: (0x4bd23f1 + Math.imul(index + 1, 2654435761)) >>> 0 };
      rotations.push(await phase('context-rotation-' + (index + 1), lastContext));
      const uniqueDownloadedBytes = payload(manifest.packs.filter(pack => downloadedHashes.has(pack.sha256)));
      if (rotations.length >= 12 && (downloadedHashes.size === manifest.packs.length
        || (evicted.size > 0 && uniqueDownloadedBytes >= MAX_CACHE_BYTES * 1.25))) break;
    }
    const catalogueCanExceedCache = payload(manifest.packs) > MAX_CACHE_BYTES;
    const downloadedUniqueBytes = payload(manifest.packs.filter(pack => downloadedHashes.has(pack.sha256)));
    if (downloadedUniqueBytes > MAX_CACHE_BYTES) assert.ok(evicted.size > 0, 'Rotation must exercise eviction after exceeding the raw cache budget');

    // Drop the online client and clear installed runtime data. The replacement
    // must deserialize and validate the actual serialized store before it can activate.
    client = null;
    activePacks = [];
    clearContentPacks();
    offline = true;
    clock += 16 * 60 * 1000;
    client = createContentClient(clientOptions);
    const offlineBoot = await phase('new-client-offline-cache-boot', lastContext, true);
    assert.equal(offlineBoot.storeReads, 1);
    assert.equal(offlineBoot.manifestRequests, 1);
    assert.equal(offlineBoot.packRequests, 0, 'Offline boot should already have its last selected packs');
    assert.equal(offlineBoot.networkRequests, 0, 'Deliberate offline adapter must make no HTTP requests');
    assert.deepEqual(offlineBoot.active, rotations.at(-1).active);

    const selectorContexts = [];
    for (const age of [0, 16, 18, 30, 45, 65, 90, 131]) for (const city of ['sofia', 'varna', 'tryavna']) {
      for (const seed of [0x4bd23f1, 0x9e3779b1]) selectorContexts.push({ age, city, seed });
    }
    const selectorSamples = [];
    for (const context of selectorContexts) {
      chooseContentPacks(manifest, context); // one unmeasured warmup per context
      const times = [];
      for (let repeat = 0; repeat < 3; repeat++) {
        const start = performance.now();
        const selection = chooseContentPacks(manifest, context);
        times.push(performance.now() - start);
        assert.ok(selection.length <= MAX_ACTIVE_PACKS && payload(selection) <= MAX_ACTIVE_BYTES);
      }
      selectorSamples.push({ context, selectedPacks: chooseContentPacks(manifest, context).length,
        meanMs: round(times.reduce((sum, n) => sum + n, 0) / times.length), samplesMs: times.map(round) });
    }
    sampleRss();
    const selectorTimes = selectorSamples.flatMap(row => row.samplesMs);
    assert.ok(maximumConcurrency <= 2, 'Client exceeded its two-request concurrency bound');
    assert.equal(requestInFlight, 0, 'Benchmark left a request body unfinished');
    return {
      schema: 1,
      runtime: { node: process.version, platform: process.platform, architecture: process.arch },
      methodology: {
        environment: 'Node.js on the recorded host; actual remote client and runtime installer; memory ContentStore; local static HTTP server.',
        transport: 'HTTPS source URL remapped only to 127.0.0.1 HTTP. Native fetch response bodies are streamed and counted; normal client UTF-8/length/SHA-256/schema checks remain active.',
        cold: 'Empty client cache; operating-system filesystem/page cache is uncontrolled.',
        warm: 'Same initialized client and context before the manifest refresh interval. Observed request/write/activation counts verify reuse of the already validated active selection. Elapsed and CPU times still measure the selector and reuse decision; persisted use timestamps remain unchanged when no cache write occurs.',
        offline: 'A new client restores the serialized cache with no installed runtime data and a failing fetch adapter. This is not a new operating-system process or a disk/SQLite read.',
        timing: 'Phase wall/CPU timers cover client.refresh, including loopback server work, stream instrumentation and the memory-store adapter. Independent cache assertions and selector microbenchmarks are outside phase timers but inside total wall time and process RSS.',
        excluded: ['TLS negotiation', 'WAN latency or bandwidth', 'CDN behavior', 'HTTP compression', 'native SQLite', 'IndexedDB', 'mobile hardware or native startup', 'gameplay event drawing'],
        syntheticDataPublished: false,
      },
      catalogue: { events: fullEventCount, packs: manifest.packs.length, manifestBytes: manifestSize,
        descriptorPayloadBytes: payload(manifest.packs), verifiedDownloadedPacks: verifiedHashes.size,
        downloadedUniquePackBytes: downloadedUniqueBytes, allCataloguePacksDownloaded: downloadedHashes.size === manifest.packs.length },
      limits: { activePacks: MAX_ACTIVE_PACKS, activeBytes: MAX_ACTIVE_BYTES, cacheBytes: MAX_CACHE_BYTES,
        cachePacks: MAX_CACHE_PACKS, manifestBytes: MAX_MANIFEST_BYTES, requests: MAX_REQUESTS, rotations: MAX_ROTATIONS },
      phases: { cold, warm, rotations, offlineBoot },
      observed: { maximumActivePacks, maximumActiveEvents, maximumActiveBytes, maximumCacheBytes,
        maximumCacheEntries, maximumSerializedStoreBytes: maximumSerializedBytes, maximumRequestConcurrency: maximumConcurrency,
        requestAttempts: requests.length, networkRequests: serverRequests,
        receivedPayloadBytes: requests.reduce((n, request) => n + request.bytes, 0),
        evictionOccurrences, distinctEvictedPacks: evicted.size, evictionBytes,
        catalogueCanExceedCache, byteEvictionExercised: evicted.size > 0 && downloadedUniqueBytes > MAX_CACHE_BYTES,
        evictionNote: evicted.size > 0 ? 'Observed before/after eviction; active retention, byte/entry caps, identities and use timestamps checked.'
          : catalogueCanExceedCache ? 'Selected contexts did not exceed cache capacity; no byte-eviction evidence from this run.'
          : 'Entire fixture fits the raw pack cache; byte eviction cannot be established at this size.' },
      selector: { implementation: 'chooseContentPacks', contexts: selectorContexts.length, timedCalls: selectorTimes.length,
        p50Ms: round(percentile(selectorTimes, .50)), p95Ms: round(percentile(selectorTimes, .95)), maxMs: round(Math.max(...selectorTimes)), samples: selectorSamples },
      memory: { rssAtStartBytes: rssAtStart, processPeakRssAtStartBytes: peakRssAtStart,
        processPeakRssBytes: process.resourceUsage().maxRSS * 1024, sampledPeakRssBytes: sampledPeakRss,
        rssAtEndBytes: process.memoryUsage().rss,
        note: 'Process high-water RSS includes module loading, server, client, parsed/serialized cache, runtime copies and benchmark assertions. Run in an isolated worker; do not treat 16 MiB raw pack retention as total process memory or serialized storage.' },
      elapsedMs: round(performance.now() - began), assertionsPassed: true,
    };
  } finally {
    clearInterval(sampler);
    clearContentPacks();
    if (listening) await new Promise(resolveClose => { server.close(resolveClose); server.closeAllConnections(); });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, outputDir, ...rest] = process.argv.slice(2);
  if (flag !== '--output-dir' || !outputDir || rest.length) throw new Error('Usage: node scripts/content-benchmark-delivery.mjs --output-dir compiled-directory');
  console.log(JSON.stringify(await benchmarkDelivery({ outputDir }), null, 2));
}
