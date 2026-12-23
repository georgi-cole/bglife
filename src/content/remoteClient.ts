import { type ContentPack, type ContentControl, parseContentPack } from "./schema.ts";
import { chooseContentPacks, DEFAULT_CONTENT_URL, MAX_CACHE_BYTES, MAX_CACHE_PACKS, MAX_MANIFEST_BYTES,
  parseContentManifest, parseHistoryDescriptor, type ContentContext, type ContentManifest, type PackDescriptor } from "./manifest.ts";
import { sha256, utf8Bytes } from "./sha256.ts";
import { MAX_HISTORY_BYTES, parseHistoryCatalogue, type HistoryCatalogue } from "./historySchema.ts";
import { MAX_MODULE_BYTES, parseModuleBundle, parseModuleDescriptor, type ModuleBundle, type ModuleDescriptor } from "./moduleSchema.ts";

export const CONTENT_REFRESH_INTERVAL = 15 * 60 * 1000;
const REQUEST_TIMEOUT = 8000;
type CachedPack = { descriptor: PackDescriptor; text: string; lastUsed: number };
type CachedJson = { descriptor: ModuleDescriptor; text: string };
type CacheSnapshot = {
  schemaVersion: 1; sourceUrl: string; manifest: ContentManifest | null;
  control: ContentControl; entries: CachedPack[]; checkedAt: number;
  modules?: CachedJson;
  history?: CachedJson;
};
export type ContentStore = { read(): Promise<string | null>; write(raw: string): Promise<void> };
export type ContentStatus = {
  state: "loading" | "ready" | "offline" | "disabled" | "updating";
  version: string | null; events: number; packs: number; cacheBytes: number; checkedAt: number | null;
  persistent: boolean;
};
export const initialContentStatus: ContentStatus = {
  state: "loading", version: null, events: 0, packs: 0, cacheBytes: 0, checkedAt: null, persistent: true,
};
export type ContentClient = ReturnType<typeof createContentClient>;
const bytes = (text: string) => utf8Bytes(text).length;
const empty = (sourceUrl: string): CacheSnapshot => ({ schemaVersion: 1, sourceUrl, manifest: null, control: {}, entries: [], checkedAt: 0 });
const controls = (manifest: ContentManifest): ContentControl => ({
  enabled: manifest.enabled, disabledEventIds: manifest.disabledEventIds, disabledFamilies: manifest.disabledFamilies,
});

function safeSource(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash || !parsed.pathname.endsWith("/manifest.json")) {
    throw new Error("Content source must be an HTTPS manifest.json URL without credentials");
  }
  return parsed.href;
}

function verifiedPack(entry: CachedPack): ContentPack | null {
  if (entry.text.length > entry.descriptor.bytes || bytes(entry.text) !== entry.descriptor.bytes
    || sha256(entry.text) !== entry.descriptor.sha256) return null;
  try {
    const pack = parseContentPack(JSON.parse(entry.text));
    return pack && pack.id === entry.descriptor.id && pack.events.length === entry.descriptor.eventCount
      && pack.events.every(event => event.minAge >= entry.descriptor.minAge && event.maxAge <= entry.descriptor.maxAge
        && entry.descriptor.categories.includes(event.topic)) ? pack : null;
  } catch { return null; }
}

function verifiedJson<T>(entry: CachedJson, parse: (value: unknown) => T | null): T | null {
  if (entry.text.length > entry.descriptor.bytes || bytes(entry.text) !== entry.descriptor.bytes
    || sha256(entry.text) !== entry.descriptor.sha256) return null;
  try { return parse(JSON.parse(entry.text)); }
  catch { return null; }
}

function cachedJson(value: unknown, parseDescriptor: (value: unknown) => ModuleDescriptor | null): CachedJson | undefined {
  if (!value || typeof value !== "object" || !("descriptor" in value) || !("text" in value) || typeof value.text !== "string") return;
  const descriptor = parseDescriptor(value.descriptor);
  if (descriptor && value.text.length <= descriptor.bytes) return { descriptor, text: value.text };
}

function uniquePacks(packs: ContentPack[]): boolean {
  const ids = new Set<string>();
  for (const pack of packs) for (const event of pack.events) {
    if (ids.has(event.id)) return false;
    ids.add(event.id);
  }
  return true;
}

/** Hash-verified local data is staged before activation; corrupt cache is discardable, saves are not. */
function readCache(raw: string | null, sourceUrl: string): CacheSnapshot {
  if (!raw || raw.length > (MAX_CACHE_BYTES + MAX_MODULE_BYTES + MAX_HISTORY_BYTES) * 3) return empty(sourceUrl);
  try {
    const value = JSON.parse(raw);
    if (value?.schemaVersion !== 1 || value.sourceUrl !== sourceUrl || !Array.isArray(value.entries) || value.entries.length > MAX_CACHE_PACKS) return empty(sourceUrl);
    const manifest = value.manifest === null ? null : parseContentManifest(value.manifest);
    if (value.manifest !== null && !manifest) return empty(sourceUrl);
    // Validate persisted controls with the same bounded lists used for remote manifests.
    const controlManifest = parseContentManifest({ schemaVersion: 1, catalogVersion: "cache", minEngineVersion: 1,
      enabled: value.control?.enabled ?? true, disabledEventIds: value.control?.disabledEventIds ?? [],
      disabledFamilies: value.control?.disabledFamilies ?? [], packs: [] });
    if (!controlManifest) return empty(sourceUrl);
    let total = 0;
    const hashes = new Set<string>();
    const entries: CachedPack[] = [];
    for (const entry of value.entries) {
      const wrapper = parseContentManifest({ ...controlManifest, packs: [entry?.descriptor] });
      if (!wrapper || typeof entry.text !== "string" || !Number.isFinite(entry.lastUsed)) continue;
      if (hashes.has(entry.descriptor.sha256) || total + entry.descriptor.bytes > MAX_CACHE_BYTES || !verifiedPack(entry)) continue;
      total += entry.descriptor.bytes;
      hashes.add(entry.descriptor.sha256);
      entries.push(entry);
    }
    const modules = cachedJson(value.modules, parseModuleDescriptor);
    const history = cachedJson(value.history, parseHistoryDescriptor);
    return { schemaVersion: 1, sourceUrl, manifest, entries, control: controls(controlManifest), ...(modules && { modules }), ...(history && { history }),
      checkedAt: typeof value.checkedAt === "number" && Number.isFinite(value.checkedAt) && value.checkedAt >= 0 ? value.checkedAt : 0 };
  } catch { return empty(sourceUrl); }
}

async function fetchText(fetcher: typeof fetch, url: string, limit: number, mutable = false): Promise<string> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error("Content request timed out")); }, REQUEST_TIMEOUT);
  });
  try {
    return await Promise.race([timeout, (async () => {
      const response = await fetcher(url, { signal: controller.signal, credentials: "omit", cache: mutable ? "no-cache" : "default" });
      if (!response.ok) throw new Error("Content is unavailable");
      const declared = Number(response.headers.get("content-length"));
      if (declared > limit) throw new Error("Content response exceeds its budget");
      // Fetch streams in browsers; Hermes can fall back to its bounded post-read check.
      const reader = typeof TextDecoder !== "undefined" ? response.body?.getReader?.() : undefined;
      if (reader) {
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let length = 0, result = "";
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            length += chunk.value.byteLength;
            if (length > limit) {
              controller.abort();
              await reader.cancel().catch(() => undefined);
              throw new Error("Content response exceeds its budget");
            }
            result += decoder.decode(chunk.value, { stream: true });
          }
          return result + decoder.decode();
        } finally { reader.releaseLock(); }
      }
      const text = await response.text();
      if (text.length > limit || bytes(text) > limit) throw new Error("Content response exceeds its budget");
      return text;
    })()]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}

export function createContentClient(options: {
  store: ContentStore; activate: (packs: ContentPack[], control: ContentControl) => void;
  activateModules?: (modules: ModuleBundle | null) => void;
  activateHistory?: (catalogue: HistoryCatalogue | null) => void;
  sourceUrl?: string; fetcher?: typeof fetch; now?: () => number;
}) {
  const sourceUrl = safeSource(options.sourceUrl ?? DEFAULT_CONTENT_URL);
  const fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  const now = options.now ?? Date.now;
  let snapshot = empty(sourceUrl);
  let status: ContentStatus = { ...initialContentStatus };
  const listeners = new Set<(status: ContentStatus) => void>();
  let initial: Promise<void> | null = null;
  let running: Promise<void> | null = null;
  let latest: { context: ContentContext; force: boolean } | null = null;
  let active: ContentPack[] = [];
  let lastAttempt: number | null = null;
  const failedPacks = new Map<string, number>();
  let reusableSelection: string | null = null;

  const selectionSignature = (descriptors: PackDescriptor[]) => JSON.stringify([descriptors, snapshot.control]);

  function report(state: ContentStatus["state"]) {
    status = { ...status, state, version: snapshot.manifest?.catalogVersion ?? null,
      events: active.reduce((sum, pack) => sum + pack.events.length, 0), packs: active.length,
      cacheBytes: snapshot.entries.reduce((sum, pack) => sum + pack.descriptor.bytes, 0), checkedAt: snapshot.checkedAt || null };
    listeners.forEach(listener => listener(status));
  }

  async function persist() {
    try { await options.store.write(JSON.stringify(snapshot)); status.persistent = true; }
    catch { status.persistent = false; }
  }

  function activateCachedJson<T>(slot: "modules" | "history", parse: (value: unknown) => T | null, activate?: (value: T | null) => void) {
    if (!activate) return;
    const entry = snapshot[slot];
    const value = entry ? verifiedJson(entry, parse) : null;
    if (!value) delete snapshot[slot];
    activate(value);
  }

  async function initialize() {
    initial ??= (async () => {
      try { snapshot = readCache(await options.store.read(), sourceUrl); }
      catch { status.persistent = false; }
      activateCachedJson("modules", parseModuleBundle, options.activateModules);
      activateCachedJson("history", parseHistoryCatalogue, options.activateHistory);
    })();
    await initial;
  }

  async function refreshJson<T>(slot: "modules" | "history", descriptor: ModuleDescriptor | undefined,
    parse: (value: unknown) => T | null, activate?: (value: T | null) => void) {
    if (!activate || snapshot[slot]?.descriptor.sha256 === descriptor?.sha256) return;
    if (!descriptor) {
      delete snapshot[slot];
      activate(null);
      return;
    }
    try {
      const text = await fetchText(fetcher, new URL(descriptor.path, sourceUrl).href, descriptor.bytes);
      const entry = { descriptor, text };
      const value = verifiedJson(entry, parse);
      if (value) {
        snapshot[slot] = entry;
        activate(value);
      }
    } catch { /* The last verified catalogue is still usable. */ }
  }

  function cachedSelection(manifest: ContentManifest, context: ContentContext): ContentPack[] {
    const packs = chooseContentPacks(manifest, context).flatMap(descriptor => {
      const entry = snapshot.entries.find(item => item.descriptor.sha256 === descriptor.sha256);
      if (!entry) return [];
      const pack = verifiedPack({ ...entry, descriptor });
      return pack ? [pack] : [];
    });
    return uniquePacks(packs) ? packs : [];
  }

  function activate(packs: ContentPack[]) {
    active = snapshot.control.enabled === false ? [] : packs;
    options.activate(active, snapshot.control);
  }

  async function update(context: ContentContext, force: boolean) {
    await initialize();
    let manifest = snapshot.manifest;
    const due = force || !snapshot.checkedAt || now() - snapshot.checkedAt >= CONTENT_REFRESH_INTERVAL;
    // Reuse only this client's fully verified, installed and persisted selection.
    // Full ordered descriptors and controls matter even when pack IDs stay the same.
    if (!due && manifest && reusableSelection !== null && status.state === "ready" && status.persistent
      && selectionSignature(chooseContentPacks(manifest, context)) === reusableSelection) return;
    reusableSelection = null;
    for (const [hash, failedAt] of failedPacks) if (now() - failedAt >= CONTENT_REFRESH_INTERVAL) failedPacks.delete(hash);
    if (snapshot.manifest) activate(cachedSelection(snapshot.manifest, context));
    else activate([]);
    report(snapshot.control.enabled === false ? "disabled" : active.length ? "ready" : "offline");
    // Back off failed background requests too; an explicit refresh can retry immediately.
    const attempt = force || lastAttempt === null || now() - lastAttempt >= CONTENT_REFRESH_INTERVAL;
    let networkFailed = false;
    if (due && attempt) {
      lastAttempt = now();
      report("updating");
      try {
        const next = parseContentManifest(JSON.parse(await fetchText(fetcher, sourceUrl, MAX_MANIFEST_BYTES, true)));
        if (!next) throw new Error("Unsupported or invalid content manifest");
        manifest = next;
        // A newly fetched kill switch takes effect even if a subsequent pack download fails.
        snapshot.control = controls(next);
        snapshot.checkedAt = now();
        activate(active);
        if (!next.enabled) snapshot.manifest = next;
        await Promise.all([
          refreshJson("modules", next.modules, parseModuleBundle, options.activateModules),
          // Older releases may omit the atlas. A verified empty catalogue withdraws its facts.
          next.history && refreshJson("history", next.history, parseHistoryCatalogue, options.activateHistory),
        ]);
        await persist();
      } catch { networkFailed = true; }
    }
    if (!manifest || snapshot.control.enabled === false) {
      activate([]);
      report(snapshot.control.enabled === false ? "disabled" : "offline");
      return;
    }
    const wanted = chooseContentPacks(manifest, context);
    const staged: CachedPack[] = [];
    try {
      // Bounded batches prevent a new catalogue from flooding the network.
      for (let offset = 0; offset < wanted.length; offset += 2) {
        const batch = await Promise.allSettled(wanted.slice(offset, offset + 2).map(async descriptor => {
          const cached = snapshot.entries.find(entry => entry.descriptor.sha256 === descriptor.sha256);
          if (cached && verifiedPack({ ...cached, descriptor })) return { ...cached, descriptor, lastUsed: now() };
          const failure = failedPacks.get(descriptor.sha256);
          if (!force && failure !== undefined && now() - failure < CONTENT_REFRESH_INTERVAL) throw new Error("Content pack retry is cooling down");
          try {
            const text = await fetchText(fetcher, new URL(descriptor.path, sourceUrl).href, descriptor.bytes);
            const entry = { descriptor, text, lastUsed: now() };
            if (!verifiedPack(entry)) throw new Error("Content integrity or schema check failed");
            failedPacks.delete(descriptor.sha256);
            return entry;
          } catch (error) {
            if (failedPacks.size >= 2000) failedPacks.delete(failedPacks.keys().next().value!);
            failedPacks.set(descriptor.sha256, now());
            throw error;
          }
        }));
        const failed = batch.find(result => result.status === "rejected");
        if (failed?.status === "rejected") throw failed.reason;
        for (const result of batch) if (result.status === "fulfilled") staged.push(result.value);
      }
      const seen = new Set(staged.map(entry => entry.descriptor.sha256));
      const entries = [...staged];
      let total = staged.reduce((sum, entry) => sum + entry.descriptor.bytes, 0);
      for (const entry of [...snapshot.entries].sort((a, b) => b.lastUsed - a.lastUsed)) {
        // The active selection is already protected. Match both cache-reader
        // bounds so tiny shards cannot make the next offline boot discard it.
        if (entries.length >= MAX_CACHE_PACKS) break;
        if (seen.has(entry.descriptor.sha256) || total + entry.descriptor.bytes > MAX_CACHE_BYTES) continue;
        entries.push(entry); seen.add(entry.descriptor.sha256); total += entry.descriptor.bytes;
      }
      const packs = staged.map(entry => verifiedPack(entry)!);
      if (!uniquePacks(packs)) throw new Error("Duplicate events across downloaded packs");
      snapshot = { ...snapshot, manifest, entries };
      await persist();
      activate(packs);
      report(networkFailed ? "offline" : "ready");
      if (!networkFailed && status.persistent) reusableSelection = selectionSignature(wanted);
    } catch {
      // Keep the last complete valid selection and its journal snapshots intact.
      activate(active);
      report("offline");
    }
  }

  function refresh(context: ContentContext, force = false): Promise<void> {
    latest = { context: { ...context, ...(context.pinnedPackIds && { pinnedPackIds: [...context.pinnedPackIds] }) }, force: force || latest?.force === true };
    if (!running) running = (async () => {
      try {
        while (latest) {
          const request = latest; latest = null;
          await update(request.context, request.force);
        }
      } finally { running = null; }
    })();
    return running;
  }

  return {
    refresh,
    getStatus: () => status,
    subscribe(listener: (status: ContentStatus) => void) {
      listeners.add(listener); listener(status);
      return () => { listeners.delete(listener); };
    },
  };
}
