import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONTENT_URL, MAX_MANIFEST_BYTES, chooseContentPacks, parseContentManifest } from '../src/content/manifest.ts';
import { parseContentPack } from '../src/content/schema.ts';

const digest = raw => createHash('sha256').update(raw).digest('hex');

async function readPublic(url, limit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const started = performance.now();
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', cache: 'no-cache' });
    assert.equal(response.status, 200, 'Expected a successful public GET');
    assert.ok(Number(response.headers.get('content-length')) <= limit, 'Declared body exceeds the limit');
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      assert.ok(bytes <= limit, 'Body exceeds the limit');
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks);
    return { raw, measure: { url, status: response.status, bytes,
      elapsedMs: Number((performance.now() - started).toFixed(3)), sha256: digest(raw),
      cors: response.headers.get('access-control-allow-origin'),
      cacheControl: response.headers.get('cache-control'),
      contentEncoding: response.headers.get('content-encoding') } };
  } finally { clearTimeout(timer); controller.abort(); }
}

/** Five bounded public GETs, not a load test or a delivery availability guarantee. */
export async function probeContentOrigin({ sourceUrl = DEFAULT_CONTENT_URL } = {}) {
  const source = new URL(sourceUrl);
  assert.ok(source.protocol === 'https:' && !source.username && !source.password && !source.hash
    && source.pathname.endsWith('/manifest.json'), 'Expected an anonymous HTTPS manifest.json URL');
  const measurements = [];
  let manifest;
  for (let sample = 0; sample < 3; sample++) {
    const { raw, measure } = await readPublic(source.href, MAX_MANIFEST_BYTES);
    manifest = parseContentManifest(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)));
    assert.ok(manifest, 'Live manifest must satisfy the actual client schema');
    measurements.push({ kind: 'manifest', sample: sample + 1, version: manifest.catalogVersion, ...measure });
  }
  // Select locally, exactly as the client does. Context is not uploaded.
  const context = { age: 40, city: 'sofia', seed: 20261211 };
  const chosen = chooseContentPacks(manifest, context);
  for (const descriptor of chosen.slice(0, 2)) {
    const { raw, measure } = await readPublic(new URL(descriptor.path, source).href, descriptor.bytes);
    assert.equal(raw.length, descriptor.bytes);
    assert.equal(digest(raw), descriptor.sha256);
    const pack = parseContentPack(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)));
    assert.ok(pack && pack.id === descriptor.id && pack.events.length === descriptor.eventCount,
      'Live pack must satisfy the client schema and manifest identity');
    measurements.push({ kind: 'pack', id: descriptor.id, events: descriptor.eventCount, ...measure });
  }
  return { schema: 1, sourceUrl: source.href, node: process.version,
    scope: 'Three sequential public manifest GETs and up to two selected pack GETs. Exact bytes, hashes and client schemas verified. This is a point-in-time reachability/latency observation, not a load, SLA, regional network or mobile-device benchmark. Proxy/CDN cache state is not controlled.',
    observedCatalogue: { version: manifest.catalogVersion, packs: manifest.packs.length,
      events: manifest.packs.reduce((sum, pack) => sum + pack.eventCount, 0), minEngineVersion: manifest.minEngineVersion },
    localSelection: { ...context, selectedPacks: chosen.length, fetchedPacks: Math.min(2, chosen.length) },
    measurements, allChecksPassed: true };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let output = resolve('content-reports/origin-probe.json'), sourceUrl;
  for (let index = 0; index < args.length; index += 2) {
    if (!args[index + 1]) throw new Error('Expected --out PATH or --url HTTPS_MANIFEST_URL');
    if (args[index] === '--out') output = resolve(args[index + 1]);
    else if (args[index] === '--url') sourceUrl = args[index + 1];
    else throw new Error('Expected --out PATH or --url HTTPS_MANIFEST_URL');
  }
  const report = await probeContentOrigin({ ...(sourceUrl && { sourceUrl }) });
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output, observedCatalogue: report.observedCatalogue,
    requests: report.measurements.map(({ kind, bytes, elapsedMs }) => ({ kind, bytes, elapsedMs })), allChecksPassed: report.allChecksPassed }));
}
