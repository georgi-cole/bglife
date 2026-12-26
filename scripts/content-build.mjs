import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_PACK_BYTES, MAX_PACK_EVENTS, contentId, parseContentPack, validRemoteEvent } from '../src/content/schema.ts';
import { MAX_MANIFEST_BYTES, parseContentManifest } from '../src/content/manifest.ts';
import { MAX_HISTORY_BYTES, parseHistoryCatalogue } from '../src/content/historySchema.ts';
import { MAX_MODULE_BYTES, parseModuleBundle, parseModuleFile } from '../src/content/moduleSchema.ts';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
const hash = text => createHash('sha256').update(text).digest('hex');
const normal = text => text.normalize('NFC').toLocaleLowerCase('bg').replace(/[^\p{L}\p{N}\s{}]/gu, '').replace(/\s+/gu, ' ').trim();
const json = value => JSON.stringify(value) + '\n';
const error = (source, message) => { throw new Error(`${source}: ${message}`); };

export async function sourceFiles(sourceDir) {
  const names = await readdir(sourceDir, { withFileTypes: true });
  const files = [];
  for (const entry of names.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    if (entry.isSymbolicLink()) error(entry.name, 'symbolic links are not catalogue sources');
    if (entry.isDirectory()) files.push(...await sourceFiles(join(sourceDir, entry.name)));
    else if (entry.isFile() && entry.name.endsWith('.json')) files.push(join(sourceDir, entry.name));
  }
  return files;
}

/** Each reviewed source stays small; the compiler reads one source file at a time. */
export async function readSourceEvents(path) {
  if ((await stat(path)).size > MAX_SOURCE_BYTES) error(path, `source exceeds ${MAX_SOURCE_BYTES} bytes; split it into smaller files`);
  let events;
  try { events = JSON.parse(await readFile(path, 'utf8')); } catch { error(path, 'invalid JSON'); }
  if (!Array.isArray(events) || !events.length || events.length > MAX_PACK_EVENTS) error(path, `expected 1–${MAX_PACK_EVENTS} events in a source array`);
  const ids = new Set();
  for (const event of events) {
    if (!validRemoteEvent(event)) error(path, `invalid event ${event?.id ?? '(missing ID)'}`);
    if (ids.has(event.id)) error(path, `duplicate event ID ${event.id}`);
    ids.add(event.id);
  }
  return events;
}

export function validateControl(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).some(key => !['catalogVersion', 'enabled', 'disabledEventIds', 'disabledFamilies'].includes(key))
    || typeof value.catalogVersion !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value.catalogVersion)
    || typeof value.enabled !== 'boolean') throw new Error('Invalid content/control.json');
  for (const key of ['disabledEventIds', 'disabledFamilies']) {
    if (!Array.isArray(value[key]) || value[key].length > 10000 || value[key].some(id => !contentId(id)) || new Set(value[key]).size !== value[key].length) throw new Error('Invalid content control ' + key);
  }
  return value;
}

/** Keep complete linked stories together. References across source files are deliberately rejected. */
export function storyGroups(events, source = 'catalogue') {
  const byId = new Map(events.map(event => [event.id, event]));
  const roots = new Map();
  function root(event, visiting = new Set()) {
    if (roots.has(event.id)) return roots.get(event.id);
    if (visiting.has(event.id)) error(source, `cyclic follow-up at ${event.id}`);
    visiting.add(event.id);
    let id = event.id;
    if (event.after) {
      const parent = byId.get(event.after.eventId);
      if (!parent) error(source, `${event.id} references ${event.after.eventId}; put the entire arc in this source file`);
      if (event.after.choiceId && !parent.choices?.some(choice => choice.id === event.after.choiceId)) error(source, `${event.id} references an unknown choice`);
      if (event.minAge > parent.maxAge + event.after.maxYears || event.maxAge < parent.minAge + event.after.minYears) error(source, `${event.id} has an unreachable continuation age window`);
      if (event.after.sameActor && (!parent.actor || event.actor?.role !== parent.actor.role)) error(source, `${event.id} must retain the parent's actor role`);
      id = root(parent, visiting);
    }
    visiting.delete(event.id);
    roots.set(event.id, id);
    return id;
  }
  const groups = new Map();
  for (const event of events) {
    const id = root(event);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(event);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([, group]) => group.sort((a, b) => a.id.localeCompare(b.id, 'en')));
}

function bilingualUnits(event) {
  return [event.title, ...event.variants.map(row => row.text), ...Object.values(event.slots ?? {}).flatMap(options => options.map(row => row.text)), ...(event.choices ?? []).flatMap(choice => [choice.label, choice.result])];
}

/** Conservative resolved-size estimate includes every rendered choice; never counts slots as new scenarios. */
export function estimateSnapshotChars(event) {
  const worst = text => {
    let length = 0;
    for (const language of ['bg', 'en']) {
      length += text[language].replace(/\{\{([^{}]+)\}\}/g, (_match, slot) => {
        if (slot === 'actor') return 'N'.repeat(160);
        if (slot === 'city') return 'C'.repeat(80);
        return 'x'.repeat(Math.max(...event.slots[slot].map(option => option.text[language].length)));
      }).length;
    }
    return length;
  };
  return 1500 + worst(event.title) + Math.max(...event.variants.map(row => worst(row.text)))
    + (event.choices ?? []).reduce((total, choice) => total + worst(choice.label) + worst(choice.result) + 200, 0);
}

/** Lexical near-duplicate warnings are advisory, not a claim of semantic/creative quality. */
function lexicalWarningIndex() {
  const buckets = new Map();
  const warnings = [];
  let comparisons = 0;
  let skippedBuckets = 0;
  let indexedEvents = 0, unindexedEvents = 0;
  function add(event) {
    if (indexedEvents >= 10000) { unindexedEvents++; return; }
    indexedEvents++;
    const words = new Set(normal(event.variants[0].text.bg).split(' ').filter(word => word.length > 3));
    const signatures = [...words].sort((a, b) => hash(a).localeCompare(hash(b))).slice(0, 3);
    const compared = new Set();
    for (const signature of signatures) {
      const key = event.topic + ':' + signature;
      const bucket = buckets.get(key) ?? [];
      if (bucket.length >= 32) { skippedBuckets++; continue; }
      for (const prior of bucket) {
        if (compared.has(prior.id)) continue;
        compared.add(prior.id); comparisons++;
        const intersection = [...words].filter(word => prior.words.has(word)).length;
        const similarity = intersection / (words.size + prior.words.size - intersection || 1);
        if (similarity >= .82 && warnings.length < 500) warnings.push({ left: prior.id, right: event.id, similarity: Number(similarity.toFixed(3)) });
      }
      bucket.push({ id: event.id, words });
      buckets.set(key, bucket);
    }
  }
  return { add, report: () => ({ method: 'topic-scoped bounded lexical Jaccard candidates; no semantic model', comparisons, indexedEvents, unindexedEvents, skippedFullBuckets: skippedBuckets, warnings }) };
}

const defaultSourceDir = join(REPO_ROOT, 'content/catalog');

async function buildModules(modulesDir, outputDir, write) {
  if (!modulesDir) return;
  let sources;
  try { sources = await sourceFiles(modulesDir); }
  catch (failure) {
    if (failure.code === 'ENOENT' && failure.path === modulesDir) return;
    throw failure;
  }
  const files = [];
  for (const file of sources) {
    if ((await stat(file)).size > MAX_SOURCE_BYTES) error(file, 'module source exceeds its size limit');
    let value;
    try { value = JSON.parse(await readFile(file, 'utf8')); }
    catch { error(file, 'invalid module JSON'); }
    const parsed = parseModuleFile(value);
    if (!parsed || parsed.id !== basename(file, '.json')) error(file, 'invalid module data or mismatched file name and ID');
    files.push(parsed);
  }
  if (!files.length) return;
  const bundle = parseModuleBundle({ schemaVersion: 1, files });
  const raw = json(bundle), bytes = Buffer.byteLength(raw);
  if (!bundle || bytes > MAX_MODULE_BYTES) throw new Error('Invalid, duplicate or oversized module catalogues');
  return buildJsonAsset('modules', raw, bytes, outputDir, write);
}

async function buildJsonAsset(directory, raw, bytes, outputDir, write) {
  const sha256 = hash(raw), path = `${directory}/${sha256}.json`;
  if (write) {
    await mkdir(join(outputDir, directory), { recursive: true });
    await writeFile(join(outputDir, path), raw);
  }
  return { path, sha256, bytes };
}

async function buildHistory(file, outputDir, write) {
  if (!file) return;
  let raw;
  try { raw = await readFile(file, 'utf8'); }
  catch (failure) {
    if (failure.code === 'ENOENT') return;
    throw failure;
  }
  if (Buffer.byteLength(raw) > MAX_HISTORY_BYTES) error(file, 'history source exceeds its size limit');
  let value;
  try { value = JSON.parse(raw); }
  catch { error(file, 'invalid history JSON'); }
  const parsed = parseHistoryCatalogue(value);
  if (!parsed) error(file, 'invalid history catalogue');
  const output = json(parsed);
  return buildJsonAsset('history', output, Buffer.byteLength(output), outputDir, write);
}

export async function buildContentCatalog({ sourceDir = defaultSourceDir, outputDir = join(REPO_ROOT, 'content-dist'),
  controlFile = join(REPO_ROOT, 'content/control.json'), modulesDir = sourceDir === defaultSourceDir ? join(REPO_ROOT, 'content/modules') : undefined,
  historyFile = sourceDir === defaultSourceDir ? join(REPO_ROOT, 'content/bg-history.json') : undefined,
  write = true } = {}) {
  const control = validateControl(JSON.parse(await readFile(controlFile, 'utf8')));
  const files = await sourceFiles(sourceDir);
  if (!files.length) throw new Error('No content source files');
  const ids = new Set(), families = new Map(), packIds = new Set(), bodyHashes = new Map();
  const counts = { events: 0, families: 0, topics: 0, bodyVariants: 0, fragmentAlternatives: 0, choices: 0, followUps: 0, bilingualTextUnits: 0, theoreticalRenderedBodies: '0' };
  const topics = new Set(), descriptors = [], lexical = lexicalWarningIndex();
  let theoretical = 0n, sourceBytes = 0, largestSnapshotEstimate = 0;
  let minEngineVersion = 1;
  const manifestBase = { schemaVersion: 1, catalogVersion: control.catalogVersion, enabled: control.enabled,
    disabledEventIds: control.disabledEventIds, disabledFamilies: control.disabledFamilies };
  if (write) await mkdir(join(outputDir, 'packs'), { recursive: true });
  for (const file of files) {
    const label = relative(sourceDir, file);
    const sourceId = label.replace(/\.json$/, '').replaceAll(/[\\/]/g, '-');
    if (!contentId(sourceId, 39)) error(label, 'source path must form a lowercase, dash-separated ID of at most 39 characters');
    const events = await readSourceEvents(file);
    sourceBytes += (await stat(file)).size;
    for (const event of events) {
      minEngineVersion = Math.max(minEngineVersion, event.conditions?.module ? 3 : event.conditions?.workTracks ? 2 : 1);
      if (ids.has(event.id)) error(label, `duplicate event ID across sources: ${event.id}`);
      ids.add(event.id); topics.add(event.topic);
      families.set(event.family, [...(families.get(event.family) ?? []), event.id]);
      for (const variant of event.variants) {
        for (const language of ['bg', 'en']) {
          const key = language + ':' + hash(normal(variant.text[language]));
          const previous = bodyHashes.get(key);
          if (previous) error(label, `duplicate ${language} body text in ${event.id}/${variant.id} and ${previous}`);
          bodyHashes.set(key, event.id + '/' + variant.id);
        }
      }
      for (const unit of bilingualUnits(event)) {
        if (!/[А-Яа-я]/u.test(unit.bg) || !/[A-Za-z]/.test(unit.en)) error(label, `${event.id} needs actual BG and EN copy`);
      }
      // Intentional family aliases are reported; assigning fresh IDs to paraphrases is discouraged.
      lexical.add(event);
      const snapshotEstimate = estimateSnapshotChars(event);
      if (snapshotEstimate > 7500) error(label, `${event.id} conservative snapshot estimate ${snapshotEstimate} exceeds 7500 characters; shorten choices/text`);
      largestSnapshotEstimate = Math.max(largestSnapshotEstimate, snapshotEstimate);
      counts.events++; counts.bodyVariants += event.variants.length;
      counts.fragmentAlternatives += Object.values(event.slots ?? {}).reduce((n, options) => n + options.length, 0);
      counts.choices += event.choices?.length ?? 0; counts.followUps += Number(Boolean(event.after));
      counts.bilingualTextUnits += bilingualUnits(event).length;
      theoretical += BigInt(event.variants.length) * Object.values(event.slots ?? {}).reduce((n, options) => n * BigInt(options.length), 1n);
    }
    const groups = storyGroups(events, label);
    // One source file is one stable shard. Never move a released arc merely because
    // another event was inserted earlier in a list or another file was added.
    const chunk = groups.flat();
    const packVersion = 'data-v1-' + hash(JSON.stringify(chunk)).slice(0, 16);
    const pack = { schema: 1, id: `${sourceId}-001`, version: packVersion, events: chunk };
    const raw = json(pack), bytes = Buffer.byteLength(raw);
    if (!parseContentPack(pack) || bytes > MAX_PACK_BYTES) error(label, `source exceeds the ${MAX_PACK_BYTES}-byte shard limit; put NEW independent events in a NEW source file, keeping released arcs in their existing source`);
    if (packIds.has(pack.id)) error(label, `source paths collide at pack ID ${pack.id}`);
    packIds.add(pack.id);
    const sha256 = hash(raw), path = `packs/${pack.id}.${sha256}.json`;
    const descriptor = { id: pack.id, path, sha256, bytes, eventCount: chunk.length,
      minAge: Math.min(...chunk.map(event => event.minAge)), maxAge: Math.max(...chunk.map(event => event.maxAge)), categories: [...new Set(chunk.map(event => event.topic))].sort() };
    if (chunk.every(event => event.conditions?.cities?.length)) descriptor.cities = [...new Set(chunk.flatMap(event => event.conditions.cities))].sort();
    descriptors.push(descriptor);
    if (write) await writeFile(join(outputDir, path), raw);
  }
  counts.families = families.size; counts.topics = topics.size; counts.theoreticalRenderedBodies = theoretical.toString();
  const [modules, history] = await Promise.all([buildModules(modulesDir, outputDir, write), buildHistory(historyFile, outputDir, write)]);
  const manifest = { ...manifestBase, minEngineVersion, packs: descriptors, counts, ...(modules && { modules }), ...(history && { history }) };
  const manifestRaw = json(manifest);
  if (!parseContentManifest(manifest) || Buffer.byteLength(manifestRaw) > MAX_MANIFEST_BYTES) throw new Error('Generated manifest exceeds protocol limits');
  // Retired IDs may remain disabled after their source is removed; keep them, but report potential typos.
  const report = { counts, sourceFiles: files.length, sourceBytes, publishedBytes: descriptors.reduce((n, descriptor) => n + descriptor.bytes, 0), manifestBytes: Buffer.byteLength(manifestRaw), packCount: descriptors.length,
    largestPackBytes: Math.max(...descriptors.map(pack => pack.bytes)), largestSnapshotEstimate, ...(modules && { moduleBytes: modules.bytes }), ...(history && { historyBytes: history.bytes }),
    repeatedFamilies: [...families].filter(([, values]) => values.length > 1).map(([family, eventIds]) => ({ family, eventIds })),
    unknownDisabledIds: control.disabledEventIds.filter(id => !ids.has(id)), unknownDisabledFamilies: control.disabledFamilies.filter(id => !families.has(id)),
    lexicalReview: lexical.report(), limits: { eventsPerPack: MAX_PACK_EVENTS, packBytes: MAX_PACK_BYTES, manifestBytes: MAX_MANIFEST_BYTES, sourceFileBytes: MAX_SOURCE_BYTES, runtimeActivePacks: 8 },
    meaning: 'Events are authored templates. Theoretical rendered bodies multiply coherent body variants and fragment choices only; they are not independently authored situations or complete story paths. No million-record content-quality claim is made.' };
  if (write) { await writeFile(join(outputDir, 'manifest.json'), manifestRaw); await writeFile(join(outputDir, 'build-report.json'), JSON.stringify(report, null, 2) + '\n'); }
  return { manifest, report };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let write = true, outputDir;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') write = false;
    else if (args[i] === '--out' && args[i + 1] && !args[i + 1].startsWith('--')) outputDir = resolve(args[++i]);
    else throw new Error('Usage: node scripts/content-build.mjs [--check] [--out directory]');
  }
  const result = await buildContentCatalog({ write, ...(outputDir && { outputDir }) });
  console.log(JSON.stringify(result.report, null, 2));
}
