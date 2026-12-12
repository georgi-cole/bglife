import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { buildContentCatalog, storyGroups } from '../scripts/content-build.mjs';
import { importContentProposal } from '../scripts/content-import.mjs';
import { parseContentPack } from '../src/content/schema.ts';

const text = (bg, en) => ({ bg, en });
const event = (id = 'sample', extra = {}) => ({ id, version: 1, family: id, topic: 'community', minAge: 18, maxAge: 90,
  title: text('Малка случка', 'A small event'), variants: [{ id: 'main', text: text('Оригинална случка ' + id, 'An original event ' + id) }], ...extra });
const choices = [
  { id: 'join', label: text('Участвай', 'Join'), result: text('Включих се.', 'I joined in.'), effect: { stats: { joy: 1 } } },
  { id: 'leave', label: text('Продължи', 'Continue'), result: text('Продължих.', 'I continued.') },
];
async function fixture(t, rows = [event()]) {
  const root = await mkdtemp(join(tmpdir(), 'bulgarity-factory-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sourceDir = join(root, 'catalog'), outputDir = join(root, 'out'), controlFile = join(root, 'control.json');
  await mkdir(sourceDir);
  await writeFile(join(sourceDir, 'community.json'), JSON.stringify(rows));
  await writeFile(controlFile, JSON.stringify({ catalogVersion: 'test-1', enabled: true, disabledEventIds: [], disabledFamilies: [] }));
  return { root, sourceDir, outputDir, controlFile };
}

test('catalogue bytes and digest paths are reproducible, and check mode writes nothing', async t => {
  const config = await fixture(t);
  const checked = await buildContentCatalog({ ...config, write: false });
  await assert.rejects(stat(config.outputDir), { code: 'ENOENT' });
  const first = await buildContentCatalog(config), second = await buildContentCatalog(config);
  assert.deepEqual(first, second);
  assert.deepEqual(first.manifest, checked.manifest);
  for (const descriptor of first.manifest.packs) {
    const raw = await readFile(join(config.outputDir, descriptor.path));
    assert.equal(raw.length, descriptor.bytes);
    assert.equal(createHash('sha256').update(raw).digest('hex'), descriptor.sha256);
    assert.ok(parseContentPack(JSON.parse(raw)));
  }
});

test('control-only releases change the manifest without invalidating unchanged pack hashes', async t => {
  const config = await fixture(t);
  const first = await buildContentCatalog(config);
  await writeFile(config.controlFile, JSON.stringify({ catalogVersion: 'test-2', enabled: false, disabledEventIds: ['sample'], disabledFamilies: [] }));
  const second = await buildContentCatalog(config);
  assert.notEqual(first.manifest.catalogVersion, second.manifest.catalogVersion);
  assert.equal(second.manifest.enabled, false);
  assert.deepEqual(first.manifest.packs, second.manifest.packs);
});

test('stable source shard IDs survive additions in earlier files and inside the same source', async t => {
  const config = await fixture(t, [event('zulu')]);
  const before = (await buildContentCatalog(config)).manifest.packs[0];
  await writeFile(join(config.sourceDir, 'aaa.json'), JSON.stringify([event('alpha')]));
  await writeFile(join(config.sourceDir, 'community.json'), JSON.stringify([event('beta'), event('zulu')]));
  const after = (await buildContentCatalog(config)).manifest.packs.find(pack => pack.id === before.id);
  assert.ok(after);
  assert.equal(after.id, 'community-001');
  assert.notEqual(after.sha256, before.sha256);
  assert.equal(JSON.parse(await readFile(join(config.outputDir, after.path), 'utf8')).events.find(row => row.id === 'zulu').id, 'zulu');
});

test('oversized source shard is rejected instead of silently moving existing arcs to new shard IDs', async t => {
  const rows = Array.from({ length: 210 }, (_, index) => event('large-' + index, { variants: [{ id: 'main', text: text('Б'.repeat(900) + index, 'A'.repeat(900) + index) }] }));
  const config = await fixture(t, rows);
  await assert.rejects(buildContentCatalog({ ...config, write: false }), /shard limit/);
});

test('duplicate event IDs and copied body texts across source files cannot be published', async t => {
  const config = await fixture(t);
  await writeFile(join(config.sourceDir, 'other.json'), JSON.stringify([event()]));
  await assert.rejects(buildContentCatalog({ ...config, write: false }), /duplicate event ID/);
  await writeFile(join(config.sourceDir, 'other.json'), JSON.stringify([event('other', { variants: event().variants })]));
  await assert.rejects(buildContentCatalog({ ...config, write: false }), /duplicate bg body/);
});

test('untrusted extra operations, missing translations and oversize resolved scenes are rejected', async t => {
  const config = await fixture(t, [event('unsafe', { execute: 'run code' })]);
  await assert.rejects(buildContentCatalog({ ...config, write: false }), /invalid event/);
  await writeFile(join(config.sourceDir, 'community.json'), JSON.stringify([event('missing', { title: { bg: 'Само български' } })]));
  await assert.rejects(buildContentCatalog({ ...config, write: false }), /invalid event/);
  const big = event('huge', { variants: [{ id: 'main', text: text('Б'.repeat(2300), 'A'.repeat(2300)) }], choices: choices.map(choice => ({ ...choice, result: text('Р'.repeat(2300), 'R'.repeat(2300)) })) });
  await writeFile(join(config.sourceDir, 'community.json'), JSON.stringify([big]));
  await assert.rejects(buildContentCatalog({ ...config, write: false }), /snapshot estimate/);
});

test('story graph checks choice links, cycles, age windows, actor continuity and source locality', () => {
  const parent = event('root', { choices, actor: { role: 'friend' } });
  const child = event('return', { actor: { role: 'friend' }, after: { eventId: 'root', choiceId: 'join', minYears: 2, maxYears: 5, sameActor: true } });
  assert.deepEqual(storyGroups([child, parent]).flat().map(row => row.id), ['return', 'root']);
  assert.throws(() => storyGroups([child]), /entire arc/);
  assert.throws(() => storyGroups([parent, { ...child, after: { ...child.after, choiceId: 'missing' } }]), /unknown choice/);
  assert.throws(() => storyGroups([{ ...parent, after: { eventId: child.id, minYears: 1, maxYears: 2 } }, child]), /cyclic/);
  assert.throws(() => storyGroups([parent, { ...child, minAge: 100, maxAge: 110 }]), /unreachable/);
  assert.throws(() => storyGroups([parent, { ...child, actor: { role: 'partner' } }]), /actor role/);
});

test('all nodes of a linked story are emitted in the same immutable pack', async t => {
  const config = await fixture(t, [event('root', { choices }), event('return', { after: { eventId: 'root', choiceId: 'join', minYears: 1, maxYears: 5 } })]);
  const { manifest } = await buildContentCatalog(config);
  assert.equal(manifest.packs.length, 1);
  assert.equal(manifest.packs[0].eventCount, 2);
});

test('counting distinguishes authored situations, bilingual text units, fragments and theoretical bodies', async t => {
  const modular = event('modular', { slots: { object: [{ id: 'book', text: text('книга', 'a book') }, { id: 'box', text: text('кутия', 'a box') }] },
    variants: [{ id: 'one', text: text('Намерих {{object}}.', 'I found {{object}}.') }, { id: 'two', text: text('Донесох {{object}}.', 'I brought {{object}}.') }], choices });
  const config = await fixture(t, [modular]);
  const { report } = await buildContentCatalog({ ...config, write: false });
  assert.equal(report.counts.events, 1);
  assert.equal(report.counts.bodyVariants, 2);
  assert.equal(report.counts.fragmentAlternatives, 2);
  assert.equal(report.counts.bilingualTextUnits, 9);
  assert.equal(report.counts.theoreticalRenderedBodies, '4');
});

test('generated proposals are checked against existing IDs and staged outside the published catalogue', async t => {
  const config = await fixture(t), input = join(config.root, 'input.json'), proposalsDir = join(config.root, 'proposals');
  await writeFile(input, JSON.stringify([event('proposed')]));
  const result = await importContentProposal({ ...config, input, name: 'review-batch', proposalsDir });
  assert.equal(result.staged, true);
  assert.deepEqual((await readdir(config.sourceDir)).sort(), ['community.json']);
  assert.deepEqual((await readdir(proposalsDir)).sort(), ['review-batch.json', 'review-batch.review.md']);
  assert.equal((await buildContentCatalog({ ...config, write: false })).report.counts.events, 1);
  await assert.rejects(importContentProposal({ ...config, input, name: 'review-batch', proposalsDir }), { code: 'EEXIST' });
  await writeFile(input, JSON.stringify([event()]));
  await assert.rejects(importContentProposal({ ...config, input, name: 'duplicate', proposalsDir }), /duplicate event ID/);
});
