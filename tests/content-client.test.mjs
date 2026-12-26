import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { browserContentStore } from "../src/content/cacheWeb.ts";
import { chooseContentPacks, DEFAULT_CONTENT_URL, MAX_ACTIVE_BYTES, MAX_ACTIVE_PACKS, MAX_CACHE_BYTES, MAX_CACHE_PACKS, MAX_MANIFEST_BYTES, parseContentManifest } from "../src/content/manifest.ts";
import { createContentClient } from "../src/content/remoteClient.ts";
import { CONTENT_ENGINE_VERSION, MAX_PACK_BYTES, MAX_PACK_EVENTS } from "../src/content/schema.ts";
import { sha256, utf8Bytes } from "../src/content/sha256.ts";

const context = { age: 30, city: "sofia", seed: 3021 };
const clockStart = 1_000_000;
const interval = 15 * 60 * 1000;
const clone = value => JSON.parse(JSON.stringify(value));

function fixture(id = "daily-a", eventId = id, ages = [0, 131]) {
  const pack = {
    schema: 1, id, version: "v1", events: [{
      id: eventId, version: 1, family: "family-" + eventId, topic: "everyday", minAge: ages[0], maxAge: ages[1],
      title: { bg: "Една случка", en: "A moment" },
      variants: [{ id: "first", text: { bg: "Намерих бележката. 🙂", en: "I found the note. 🙂" } }],
    }],
  };
  const text = JSON.stringify(pack);
  const hash = createHash("sha256").update(text).digest("hex");
  const descriptor = { id, path: `packs/${id}.${hash}.json`, sha256: hash,
    bytes: Buffer.byteLength(text), eventCount: pack.events.length, minAge: ages[0], maxAge: ages[1], categories: ["everyday"] };
  return { pack, text, descriptor };
}

function manifest(fixtures, extra = {}) {
  return { schemaVersion: 1, catalogVersion: "v1", minEngineVersion: 1, enabled: true,
    disabledEventIds: [], disabledFamilies: [], packs: fixtures.map(row => row.descriptor), ...extra };
}

function memoryStore(initial = null) {
  return { raw: initial, reads: 0, writes: 0,
    async read() { this.reads++; return this.raw; },
    async write(raw) { this.raw = raw; this.writes++; },
  };
}

function setup(fixtures, initial = null, activateModules) {
  const store = memoryStore(initial);
  const state = { manifest: manifest(fixtures), text: new Map(fixtures.map(row => [row.descriptor.path, row.text])),
    requests: [], activations: [], offline: false, now: clockStart };
  const fetcher = async (url, options) => {
    state.requests.push({ url, options });
    if (state.offline) throw new Error("offline");
    if (url === DEFAULT_CONTENT_URL) return new Response(JSON.stringify(state.manifest));
    const path = new URL(url).pathname.split("/content-live/")[1];
    return state.text.has(path) ? new Response(state.text.get(path)) : new Response("missing", { status: 404 });
  };
  const client = createContentClient({ store, now: () => state.now, fetcher, activateModules,
    activate: (packs, control) => state.activations.push({ packs: clone(packs), control: clone(control) }) });
  return { client, store, state };
}

const current = state => state.activations.at(-1);
const operationCounts = ({ store, state }) => ({ requests: state.requests.length,
  activations: state.activations.length, reads: store.reads, writes: store.writes });
const cached = (fixtures, contentManifest = manifest(fixtures)) => JSON.stringify({
  schemaVersion: 1, sourceUrl: DEFAULT_CONTENT_URL, manifest: contentManifest,
  control: { enabled: true, disabledEventIds: [], disabledFamilies: [] }, checkedAt: clockStart,
  entries: fixtures.map(row => ({ descriptor: row.descriptor, text: row.text, lastUsed: clockStart })),
});

test("portable UTF-8 and SHA-256 agree with node for Cyrillic, emoji, malformed surrogates and padding boundaries", () => {
  const examples = ["", "abc", "Случки, шеги и български истории 🙂𐍈", "\ud800x\udc00", ...[55, 56, 63, 64, 65, 127, 128].map(length => "a".repeat(length)), "a".repeat(1_000_000)];
  for (const text of examples) {
    assert.deepEqual(Buffer.from(utf8Bytes(text)), Buffer.from(text));
    assert.equal(sha256(text), createHash("sha256").update(text).digest("hex"));
  }
});

test("manifest rejects unsupported engines, unbounded fields, duplicate IDs and path traversal", () => {
  const item = fixture();
  const good = manifest([item]);
  assert.ok(parseContentManifest(good));
  for (const path of ["../manifest.json", "/packs/other.json", "https://elsewhere.test/pack.json", "packs/%2e%2e/manifest.json", "packs/../manifest.json", item.descriptor.path + "?x=1"]) {
    const input = clone(good); input.packs[0].path = path;
    assert.equal(parseContentManifest(input), null, path);
  }
  for (const changes of [{ minEngineVersion: CONTENT_ENGINE_VERSION + 1 }, { minEngineVersion: 0 }, { catalogVersion: "../v1" },
    { packs: [item.descriptor, item.descriptor] }, { disabledEventIds: Array(10_001).fill("item") }]) {
    assert.equal(parseContentManifest({ ...good, ...changes }), null);
  }
  for (const changes of [{ bytes: MAX_PACK_BYTES + 1 }, { eventCount: MAX_PACK_EVENTS + 1 }, { minAge: 132 }, { cities: ["unknown-city"] }]) {
    assert.equal(parseContentManifest({ ...good, packs: [{ ...item.descriptor, ...changes }] }), null);
  }
});

test("a million-record descriptor index stays bounded, deterministic and varies by life", () => {
  const base = fixture().descriptor;
  const index = manifest([]);
  index.packs = Array.from({ length: 1_000_000 / MAX_PACK_EVENTS }, (_, i) => {
    const id = "shard-" + i;
    return { ...base, id, path: `packs/${id}.${base.sha256}.json`, bytes: MAX_PACK_BYTES,
      eventCount: MAX_PACK_EVENTS, categories: ["topic-" + i % 4] };
  });
  assert.ok(Buffer.byteLength(JSON.stringify(index)) <= MAX_MANIFEST_BYTES);
  assert.ok(parseContentManifest(index));
  assert.equal(index.packs.reduce((sum, pack) => sum + pack.eventCount, 0), 1_000_000);
  const chosen = chooseContentPacks(index, context);
  assert.equal(chosen.length, MAX_ACTIVE_PACKS);
  assert.ok(chosen.reduce((sum, pack) => sum + pack.bytes, 0) <= MAX_ACTIVE_BYTES);
  assert.equal(new Set(chosen.flatMap(pack => pack.categories)).size, 4);
  assert.deepEqual(chosen, chooseContentPacks(index, context));
  assert.notDeepEqual(chosen.map(pack => pack.id), chooseContentPacks(index, { ...context, seed: 9876 }).map(pack => pack.id));
});

test("current-age content has priority over prefetching and respects city restrictions", () => {
  const adult = fixture("current", "current", [30, 60]);
  const future = Array.from({ length: 30 }, (_, i) => fixture("future-" + i, "future-" + i, [32, 90]));
  const remote = fixture("another-city"); remote.descriptor.cities = ["varna"];
  const chosen = chooseContentPacks(manifest([...future, adult, remote]), context);
  assert.equal(chosen[0].id, "current");
  assert.ok(!chosen.some(pack => pack.id === "another-city"));
});

test("downloads verified packs without credentials and boots the same catalogue offline", async () => {
  const item = fixture();
  const { client, store, state } = setup([item]);
  await client.refresh(context);
  assert.deepEqual(current(state).packs, [item.pack]);
  assert.equal(client.getStatus().state, "ready");
  assert.equal(client.getStatus().cacheBytes, Buffer.byteLength(item.text));
  assert.equal(client.getStatus().events, 1);
  assert.ok(state.requests.every(request => request.options.credentials === "omit"));
  assert.equal(state.requests[0].options.cache, "no-cache");
  const reloaded = setup([item], store.raw);
  reloaded.state.offline = true; reloaded.state.now += interval;
  await reloaded.client.refresh(context);
  assert.deepEqual(current(reloaded.state).packs, [item.pack]);
  assert.equal(reloaded.client.getStatus().state, "offline");
  assert.equal(reloaded.state.requests.length, 1);
});

test("module data refreshes by hash, preserves the last good bundle and can be withdrawn", async () => {
  const story = fixture();
  const active = [];
  const { client, store, state } = setup([story], null, bundle => active.push(bundle));
  function release(file, servedText) {
    const bundle = { schemaVersion: 1, files: [file] };
    const text = JSON.stringify(bundle);
    const sha256 = createHash("sha256").update(text).digest("hex");
    const path = `modules/${sha256}.json`;
    state.manifest = manifest([story], { modules: { path, sha256, bytes: Buffer.byteLength(text) } });
    state.text.set(path, servedText ?? text);
    return bundle;
  }
  const copy = { schemaVersion: 1, id: "work", kind: "copy", strings: {
    "sofia.office.title": { bg: "Редактор", en: "Editor" },
  } };
  const first = release(copy);
  await client.refresh(context);
  assert.deepEqual(active.at(-1), first);
  assert.deepEqual(current(state).packs, [story.pack]);

  await client.refresh(context, true);
  assert.equal(state.requests.filter(request => request.url.includes("/modules/")).length, 1);
  assert.equal(active.length, 2, "the empty cache and first download were the only activations");

  release({ ...copy, strings: { test: { bg: "Липсва превод" } } });
  await client.refresh(context, true);
  assert.deepEqual(active.at(-1), first, "matching hashes do not bypass schema validation");
  release({ ...copy, strings: {} }, "different bytes");
  await client.refresh(context, true);
  assert.deepEqual(active.at(-1), first, "a bad response does not replace the cache");

  const second = release({ ...copy, strings: {} });
  await client.refresh(context, true);
  assert.deepEqual(active.at(-1), second);
  const offline = setup([story], store.raw, bundle => active.push(bundle));
  offline.state.offline = true;
  await offline.client.refresh(context, true);
  assert.deepEqual(active.at(-1), second);

  state.manifest = manifest([story]);
  await client.refresh(context, true);
  assert.equal(active.at(-1), null);
  assert.equal(JSON.parse(store.raw).modules, undefined);
});

test("an unchanged verified selection reuses installation and persistence, while a new client still restores its cache", async () => {
  const item = fixture();
  const run = setup([item]);
  const { client, state, store } = run;
  let notifications = 0;
  client.subscribe(() => { notifications++; });
  await client.refresh(context);
  const before = operationCounts(run), original = store.raw, ready = client.getStatus(), notified = notifications;
  state.now += 1000;
  await client.refresh({ ...context, age: context.age + 1 });
  assert.deepEqual(operationCounts(run), before);
  assert.equal(store.raw, original, "identical selection retains its persisted use timestamps");
  assert.equal(client.getStatus(), ready);
  assert.equal(notifications, notified);
  assert.deepEqual(current(state).packs, [item.pack]);

  const boot = setup([item], store.raw);
  boot.state.now = state.now;
  await boot.client.refresh(context);
  assert.equal(boot.state.requests.length, 0);
  assert.equal(boot.store.reads, 1);
  assert.equal(boot.store.writes, 1);
  assert.ok(boot.state.activations.length > 0, "persisted freshness does not count as an installation in this client");
  assert.deepEqual(current(boot.state).packs, [item.pack]);
  const restored = operationCounts(boot);
  await boot.client.refresh(context);
  assert.deepEqual(operationCounts(boot), restored);
});

test("changed ordered selections reinstall cached packs and newly eligible packs still download", async () => {
  const first = fixture("first", "first", [0, 60]), second = fixture("second", "second", [0, 60]);
  const later = fixture("later", "later", [65, 131]);
  const run = setup([first, second, later]);
  const { client, state, store } = run;
  await client.refresh({ ...context, pinnedPackIds: [first.pack.id, second.pack.id] });
  const before = operationCounts(run);
  state.now += 1000;
  const reversed = { ...context, pinnedPackIds: [second.pack.id, first.pack.id] };
  await client.refresh(reversed);
  assert.equal(state.requests.length, before.requests);
  assert.equal(store.writes, before.writes + 1);
  assert.ok(state.activations.length > before.activations);
  assert.deepEqual(current(state).packs.map(pack => pack.id), [second.pack.id, first.pack.id]);
  const reordered = operationCounts(run);
  await client.refresh(reversed);
  assert.deepEqual(operationCounts(run), reordered);

  state.now += 1000;
  await client.refresh({ ...context, age: 70 });
  assert.equal(state.requests.length, reordered.requests + 1);
  assert.ok(state.requests.at(-1).url.endsWith(later.descriptor.path));
  assert.deepEqual(current(state).packs, [later.pack]);
});

test("force and exact manifest interval expiry bypass reuse without redownloading unchanged verified packs", async () => {
  const item = fixture();
  const run = setup([item]);
  const { client, state, store } = run;
  await client.refresh(context);
  const beforeForce = operationCounts(run);
  state.now += 1000;
  await client.refresh(context, true);
  assert.equal(state.requests.length, beforeForce.requests + 1);
  assert.equal(state.requests.at(-1).url, DEFAULT_CONTENT_URL);
  assert.ok(store.writes > beforeForce.writes && state.activations.length > beforeForce.activations);
  assert.equal(client.getStatus().checkedAt, state.now);

  const refreshed = operationCounts(run);
  state.now += interval - 1;
  await client.refresh(context);
  assert.deepEqual(operationCounts(run), refreshed);
  state.now++;
  await client.refresh(context);
  assert.equal(state.requests.length, refreshed.requests + 1);
  assert.equal(state.requests.at(-1).url, DEFAULT_CONTENT_URL);
  assert.ok(store.writes > refreshed.writes && state.activations.length > refreshed.activations);
  assert.equal(client.getStatus().checkedAt, state.now);
});

test("same-ID descriptor changes still validate fully and changed withdrawal controls survive failure", async () => {
  const item = fixture();
  const run = setup([item]);
  const { client, state, store } = run;
  await client.refresh(context);
  const before = operationCounts(run);
  state.manifest = manifest([item], { catalogVersion: "v2", disabledEventIds: [item.pack.events[0].id] });
  state.manifest.packs[0] = { ...item.descriptor, eventCount: 2 };
  state.now += 1000;
  await client.refresh(context, true);
  assert.equal(state.requests.length, before.requests + 2, "manifest and payload are rechecked against changed metadata");
  assert.equal(client.getStatus().state, "offline");
  assert.deepEqual(current(state).packs, [item.pack]);
  assert.deepEqual(current(state).control.disabledEventIds, [item.pack.events[0].id]);
  const persisted = JSON.parse(store.raw);
  assert.equal(persisted.manifest.packs[0].eventCount, 1, "invalid new metadata cannot replace the last valid manifest");
  assert.deepEqual(persisted.control.disabledEventIds, [item.pack.events[0].id]);
});

test("a failed refresh cannot reuse a former successful selection on its next cache-only recovery", async () => {
  const item = fixture();
  const run = setup([item]);
  const { client, state, store } = run;
  await client.refresh(context);
  state.offline = true;
  state.now += 1000;
  await client.refresh(context, true);
  assert.equal(client.getStatus().state, "offline");
  const failed = operationCounts(run);
  await client.refresh(context);
  assert.equal(state.requests.length, failed.requests, "fresh cached manifest avoids retrying the failed network request");
  assert.equal(store.writes, failed.writes + 1);
  assert.ok(state.activations.length > failed.activations);
  assert.equal(client.getStatus().state, "ready");
  assert.deepEqual(current(state).packs, [item.pack]);
  const recovered = operationCounts(run);
  await client.refresh(context);
  assert.deepEqual(operationCounts(run), recovered);
});

test("failed persistence is retried before an unchanged selection becomes reusable", async () => {
  const item = fixture();
  const run = setup([item]);
  const { client, state, store } = run;
  let failWrites = true;
  store.write = async function (raw) {
    this.writes++;
    if (failWrites) throw new Error("Temporary persistence failure");
    this.raw = raw;
  };
  await client.refresh(context);
  assert.equal(client.getStatus().state, "ready");
  assert.equal(client.getStatus().persistent, false);
  assert.equal(store.raw, null);
  const failed = operationCounts(run);
  failWrites = false; state.now += 1000;
  await client.refresh(context);
  assert.equal(state.requests.length, failed.requests);
  assert.equal(store.writes, failed.writes + 1);
  assert.ok(state.activations.length > failed.activations);
  assert.equal(client.getStatus().persistent, true);
  assert.deepEqual(JSON.parse(store.raw).entries.map(entry => entry.descriptor.id), [item.pack.id]);
  const recovered = operationCounts(run);
  await client.refresh(context);
  assert.deepEqual(operationCounts(run), recovered);
});

test("cache entry limits retain active tiny shards and survive a cold offline restart", async () => {
  const history = Array.from({ length: MAX_CACHE_PACKS - 1 }, (_, index) => fixture("cached-" + index));
  const additions = [fixture("new-a"), fixture("new-b")];
  const initial = JSON.parse(cached(history, manifest([history[0]])));
  initial.entries.forEach((entry, index) => { entry.lastUsed = clockStart - history.length + index; });
  assert.ok([...history, ...additions].reduce((sum, item) => sum + item.descriptor.bytes, 0) < MAX_CACHE_BYTES);

  // The oldest cached shard is still active. Two downloads exceed the former
  // persisted-entry limit while total raw bytes remain below the byte budget.
  const wanted = [history[0], ...additions];
  const { client, store, state } = setup(wanted, JSON.stringify(initial));
  await client.refresh(context, true);
  assert.equal(client.getStatus().state, "ready");
  assert.equal(state.requests.length, 3, "one manifest plus two new pack requests");
  const expected = chooseContentPacks(state.manifest, context).map(descriptor => wanted.find(item => item.descriptor.id === descriptor.id).pack);
  assert.deepEqual(current(state).packs, expected);
  const retained = JSON.parse(store.raw).entries;
  assert.equal(retained.length, MAX_CACHE_PACKS);
  assert.ok(retained.some(entry => entry.descriptor.id === history[0].descriptor.id), "active oldest shard remains protected");
  assert.ok(!retained.some(entry => entry.descriptor.id === history[1].descriptor.id), "oldest inactive shard is evicted");
  assert.ok(retained.some(entry => entry.descriptor.id === history.at(-1).descriptor.id), "recent inactive history survives");
  assert.ok(client.getStatus().cacheBytes <= MAX_CACHE_BYTES);

  const boot = setup(wanted, store.raw);
  boot.state.offline = true; boot.state.now += interval;
  await boot.client.refresh(context);
  assert.equal(boot.client.getStatus().state, "offline");
  assert.equal(boot.state.requests.length, 1, "offline restart only attempts the manifest");
  assert.deepEqual(current(boot.state).packs, expected);
  assert.equal(JSON.parse(boot.store.raw).entries.length, MAX_CACHE_PACKS);
});

test("corrupt cache and cache copied from another source are discardable", async () => {
  const item = fixture();
  for (const mutate of [value => { value.entries[0].text = value.entries[0].text.replace("note", "coat"); },
    value => { value.sourceUrl = "https://other.test/manifest.json"; }]) {
    const data = JSON.parse(cached([item])); mutate(data);
    const { client, state } = setup([item], JSON.stringify(data)); state.offline = true;
    await client.refresh(context);
    assert.deepEqual(current(state).packs, []);
    assert.equal(client.getStatus().state, "offline");
  }
});

test("cached payload must match the requested descriptor, not just its hash", async () => {
  const item = fixture();
  const data = JSON.parse(cached([item])); data.manifest.packs[0].eventCount = 2;
  const { client, state } = setup([item], JSON.stringify(data)); state.offline = true;
  await client.refresh(context);
  assert.ok(state.activations.every(activation => activation.packs.length === 0));
});

test("hash mismatch and truncated payload roll back a refreshed catalogue", async () => {
  for (const corrupt of [text => text.replace("note", "coat"), () => "{}"]) {
    const original = fixture("original"), replacement = fixture("replacement");
    const { client, store, state } = setup([original]);
    await client.refresh(context);
    state.manifest = manifest([replacement], { catalogVersion: "v2" });
    state.text.set(replacement.descriptor.path, corrupt(replacement.text));
    await client.refresh(context, true);
    assert.deepEqual(current(state).packs, [original.pack]);
    assert.equal(client.getStatus().state, "offline");
    assert.equal(JSON.parse(store.raw).manifest.catalogVersion, "v1");
  }
});

test("a matching hash cannot make an invalid event schema eligible", async () => {
  const original = fixture("original"), invalid = fixture("invalid");
  invalid.pack.events[0].conditions = { script: "arbitrary expression" };
  invalid.text = JSON.stringify(invalid.pack);
  invalid.descriptor.sha256 = createHash("sha256").update(invalid.text).digest("hex");
  invalid.descriptor.bytes = Buffer.byteLength(invalid.text);
  invalid.descriptor.path = `packs/${invalid.descriptor.id}.${invalid.descriptor.sha256}.json`;
  const { client, state } = setup([original]);
  await client.refresh(context);
  state.manifest = manifest([invalid]); state.text.set(invalid.descriptor.path, invalid.text);
  await client.refresh(context, true);
  assert.deepEqual(current(state).packs, [original.pack]);
  assert.equal(client.getStatus().state, "offline");
});

test("duplicate events across individually valid packs cannot activate from network or cache", async () => {
  const original = fixture("original"), first = fixture("duplicate-a", "shared"), second = fixture("duplicate-b", "shared");
  const { client, state } = setup([original]);
  await client.refresh(context);
  state.manifest = manifest([first, second], { catalogVersion: "v2" });
  for (const item of [first, second]) state.text.set(item.descriptor.path, item.text);
  await client.refresh(context, true);
  assert.deepEqual(current(state).packs, [original.pack]);
  const boot = setup([first, second], cached([first, second])); boot.state.offline = true;
  await boot.client.refresh(context);
  assert.ok(boot.state.activations.every(activation => activation.packs.length === 0));
});

test("new disable controls persist even when updated content cannot be downloaded", async () => {
  const original = fixture("original"), missing = fixture("missing");
  const { client, store, state } = setup([original]);
  await client.refresh(context);
  state.manifest = manifest([missing], { catalogVersion: "v2", disabledEventIds: ["original"], disabledFamilies: ["family-original"] });
  await client.refresh(context, true);
  assert.deepEqual(current(state).control.disabledEventIds, ["original"]);
  assert.deepEqual(JSON.parse(store.raw).control.disabledFamilies, ["family-original"]);
  const boot = setup([original], store.raw); boot.state.offline = true;
  await boot.client.refresh(context);
  assert.deepEqual(current(boot.state).control.disabledEventIds, ["original"]);
});

test("global kill switch survives an offline restart and makes no pack requests", async () => {
  const original = fixture("original");
  const { client, store, state } = setup([original]);
  await client.refresh(context);
  state.requests.length = 0;
  state.manifest = manifest([original], { catalogVersion: "v2", enabled: false });
  await client.refresh(context, true);
  assert.equal(client.getStatus().state, "disabled");
  assert.deepEqual(current(state).packs, []);
  assert.equal(state.requests.length, 1);
  const boot = setup([original], store.raw); boot.state.offline = true; boot.state.now += interval;
  await boot.client.refresh(context);
  assert.equal(boot.client.getStatus().state, "disabled");
  assert.deepEqual(current(boot.state).packs, []);
});

test("oversized declared or streamed manifests and incompatible versions never activate", async () => {
  let cancelled = false;
  const responses = [
    () => new Response("{}", { headers: { "content-length": String(MAX_MANIFEST_BYTES + 1) } }),
    () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(MAX_MANIFEST_BYTES + 1)); }, cancel() { cancelled = true; } })),
    () => new Response(JSON.stringify(manifest([fixture()], { minEngineVersion: CONTENT_ENGINE_VERSION + 1 }))),
  ];
  for (const response of responses) {
    let requests = 0; const activations = [];
    const client = createContentClient({ store: memoryStore(), activate: packs => activations.push(packs),
      fetcher: async () => { requests++; return response(); } });
    await client.refresh(context);
    assert.equal(client.getStatus().state, "offline");
    assert.equal(requests, 1);
    assert.ok(activations.every(packs => packs.length === 0));
  }
  assert.equal(cancelled, true);
});

test("native-style non-streaming response is bounded by UTF-8 bytes", async () => {
  const client = createContentClient({ store: memoryStore(), activate() {},
    fetcher: async () => ({ ok: true, headers: new Headers(), body: null,
      text: async () => "б".repeat(MAX_MANIFEST_BYTES / 2 + 1) }) });
  await client.refresh(context);
  assert.equal(client.getStatus().state, "offline");
});

test("a runtime without TextDecoder uses text fallback without locking its response stream", async () => {
  const item = fixture();
  const decoder = globalThis.TextDecoder;
  let readerLocks = 0;
  try {
    globalThis.TextDecoder = undefined;
    const client = createContentClient({ store: memoryStore(), activate() {}, fetcher: async url => ({
      ok: true, headers: new Headers(), body: { getReader() { readerLocks++; return {}; } },
      text: async () => url === DEFAULT_CONTENT_URL ? JSON.stringify(manifest([item])) : item.text,
    }) });
    await client.refresh(context);
    assert.equal(client.getStatus().state, "ready");
    assert.equal(readerLocks, 0);
  } finally { globalThis.TextDecoder = decoder; }
});

test("failed pack downloads back off while an explicit refresh retries immediately", async () => {
  const young = fixture("young", "young", [0, 20]), adult = fixture("adult", "adult", [21, 131]);
  const { client, state } = setup([young, adult]);
  await client.refresh({ ...context, age: 10 });
  state.text.delete(adult.descriptor.path); state.requests.length = 0;
  await client.refresh({ ...context, age: 50 });
  await client.refresh({ ...context, age: 51 });
  assert.equal(state.requests.length, 1);
  state.text.set(adult.descriptor.path, adult.text);
  await client.refresh({ ...context, age: 51 }, true);
  assert.deepEqual(current(state).packs, [adult.pack]);
  assert.equal(state.requests.length, 3);
});

test("background manifest failures back off even when the clock begins at zero", async () => {
  const { client, state } = setup([]); state.now = 0; state.offline = true;
  await client.refresh(context);
  await client.refresh(context);
  assert.equal(state.requests.length, 1);
});

test("queued refreshes finish with the latest life context and limit download concurrency", async () => {
  const young = fixture("young", "young", [0, 20]);
  const adults = Array.from({ length: 8 }, (_, i) => fixture("adult-" + i, "adult-" + i, [21, 131]));
  let releaseManifest;
  const gate = new Promise(resolve => { releaseManifest = resolve; });
  let inFlight = 0, maximum = 0;
  const activations = [];
  const files = new Map([young, ...adults].map(row => [new URL(row.descriptor.path, DEFAULT_CONTENT_URL).href, row.text]));
  const client = createContentClient({ store: memoryStore(), now: () => clockStart,
    activate: packs => activations.push(clone(packs)), fetcher: async url => {
      if (url === DEFAULT_CONTENT_URL) { await gate; return new Response(JSON.stringify(manifest([young, ...adults]))); }
      inFlight++; maximum = Math.max(maximum, inFlight);
      await new Promise(resolve => setImmediate(resolve)); inFlight--;
      return new Response(files.get(url));
    } });
  const first = client.refresh({ ...context, age: 10 });
  await new Promise(resolve => setImmediate(resolve));
  const second = client.refresh({ ...context, age: 50 });
  assert.equal(first, second);
  releaseManifest();
  await second;
  assert.equal(activations.at(-1).length, 8);
  assert.ok(activations.at(-1).every(pack => pack.id.startsWith("adult-")));
  assert.ok(maximum <= 2);
});

test("a failed batch waits for its other request before another refresh can start", async () => {
  const first = fixture("first"), second = fixture("second");
  let finishSecond;
  const gate = new Promise(resolve => { finishSecond = resolve; });
  let packCalls = 0, finished = false;
  const client = createContentClient({ store: memoryStore(), activate() {}, fetcher: async url => {
    if (url === DEFAULT_CONTENT_URL) return new Response(JSON.stringify(manifest([first, second])));
    packCalls++;
    if (packCalls === 1) throw new Error("connection failed");
    await gate; return new Response(url.includes("/first.") ? first.text : second.text);
  } });
  const task = client.refresh(context); task.then(() => { finished = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(packCalls, 2);
  assert.equal(finished, false);
  finishSecond(); await task;
  assert.equal(client.getStatus().state, "offline");
});

test("cache write failures do not prevent playing downloaded content and report temporary storage", async () => {
  const item = fixture();
  const store = { async read() { throw new Error("storage unavailable"); }, async write() { throw new Error("disk full"); } };
  const client = createContentClient({ store, activate() {}, fetcher: async url =>
    new Response(url === DEFAULT_CONTENT_URL ? JSON.stringify(manifest([item])) : item.text) });
  await client.refresh(context);
  assert.equal(client.getStatus().state, "ready");
  assert.equal(client.getStatus().persistent, false);
});

test("browser cache can retry after IndexedDB is unavailable", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  let calls = 0;
  try {
    Object.defineProperty(globalThis, "indexedDB", { value: undefined, configurable: true });
    const store = browserContentStore();
    await assert.rejects(store.read(), /unavailable/);
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: { open() {
      calls++; const request = {};
      queueMicrotask(() => { request.error = new Error("retry reached"); request.onerror(); });
      return request;
    } } });
    await assert.rejects(store.read(), /retry reached/);
    assert.equal(calls, 1);
  } finally {
    if (original) Object.defineProperty(globalThis, "indexedDB", original);
    else delete globalThis.indexedDB;
  }
});
