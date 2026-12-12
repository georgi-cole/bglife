import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { contentId } from '../src/content/schema.ts';
import { buildContentCatalog, readSourceEvents, REPO_ROOT } from './content-build.mjs';

/** Validate an untrusted batch against the current catalogue, then stage it for human review only. */
export async function importContentProposal({ input, name, check = false, sourceDir = join(REPO_ROOT, 'content/catalog'), controlFile = join(REPO_ROOT, 'content/control.json'), proposalsDir = join(REPO_ROOT, 'content/proposals') }) {
  if (!input || !contentId(name, 35)) throw new Error('A proposal needs an input JSON path and a lowercase dash-separated name, at most 35 characters');
  const events = await readSourceEvents(resolve(input));
  const temporary = await mkdtemp(join(tmpdir(), 'bulgarity-content-review-'));
  try {
    const combined = join(temporary, 'catalog');
    await cp(sourceDir, combined, { recursive: true, errorOnExist: true });
    await writeFile(join(combined, name + '.json'), JSON.stringify(events, null, 2) + '\n', { flag: 'wx' });
    const { report } = await buildContentCatalog({ sourceDir: combined, controlFile, write: false });
    const proposal = { events: events.length, name, staged: !check, catalogueAfterApproval: report.counts,
      reviewRequired: 'Read both languages, assess humour and logic, review outcomes/conditions, then move the approved source into content/catalog in a reviewed change. Staged proposals are never published automatically.' };
    if (!check) {
      await mkdir(proposalsDir, { recursive: true });
      // wx prevents accidental replacement of a prior proposal.
      await writeFile(join(proposalsDir, name + '.json'), JSON.stringify(events, null, 2) + '\n', { flag: 'wx' });
      await writeFile(join(proposalsDir, name + '.review.md'), `# ${name}\n\nStatus: needs editorial review.\n\n${proposal.reviewRequired}\n\n- [ ] Both BG and EN read in context.\n- [ ] Same family used for paraphrases; no manufactured count inflation.\n- [ ] Conditions, NPC age/location, effects and free alternatives checked.\n- [ ] All story nodes remain in their original stable source shard.\n- [ ] Simulation exposure and lexical warnings reviewed.\n\nEvents: ${events.length}.\n`);
    }
    return proposal;
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = {};
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') options.check = true;
    else if (['--input', '--name'].includes(args[i]) && args[i + 1] && !args[i + 1].startsWith('--')) options[args[i].slice(2)] = args[++i];
    else throw new Error('Usage: node scripts/content-import.mjs --input batch.json --name batch-name [--check]');
  }
  console.log(JSON.stringify(await importContentProposal(options), null, 2));
}
