import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseContentManifest } from "../src/content/manifest.ts";
import { parseContentPack } from "../src/content/schema.ts";
import { parseHistoryCatalogue } from "../src/content/historySchema.ts";
import { parseModuleBundle } from "../src/content/moduleSchema.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "content-dist");
const manifest = parseContentManifest(JSON.parse(await readFile(path.join(output, "manifest.json"), "utf8")));
if (!manifest) throw new Error("Build a valid content catalogue before publication");
const eventIds = new Set();
for (const descriptor of manifest.packs) {
  const raw = await readFile(path.join(output, descriptor.path));
  const text = raw.toString("utf8");
  const pack = parseContentPack(JSON.parse(text));
  if (raw.length !== descriptor.bytes || !Buffer.from(text, "utf8").equals(raw)
    || createHash("sha256").update(raw).digest("hex") !== descriptor.sha256
    || !pack || pack.id !== descriptor.id || pack.events.length !== descriptor.eventCount) {
    throw new Error("Publication integrity check failed for " + descriptor.id);
  }
  for (const event of pack.events) {
    if (eventIds.has(event.id)) throw new Error("Duplicate published event " + event.id);
    eventIds.add(event.id);
  }
}
const catalogues = [
  ["modules", manifest.modules, parseModuleBundle],
  ["history", manifest.history, parseHistoryCatalogue],
];
for (const [directory, descriptor, parse] of catalogues) {
  if (!descriptor) continue;
  const raw = await readFile(path.join(output, descriptor.path));
  const text = raw.toString("utf8");
  if (raw.length !== descriptor.bytes || !Buffer.from(text, "utf8").equals(raw)
    || createHash("sha256").update(raw).digest("hex") !== descriptor.sha256 || !parse(JSON.parse(text))) {
    throw new Error("Publication integrity check failed for " + directory);
  }
}
const git = (args, cwd = root) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const source = git(["rev-parse", "HEAD"]);
const temporary = await mkdtemp(path.join(tmpdir(), "bulgarity-content-"));
const checkout = path.join(temporary, "live");
const orphan = "content-publication-" + process.pid;
let createdOrphan = false;
try {
  const exists = git(["ls-remote", "--heads", "origin", "content-live"]).length > 0;
  if (exists) {
    git(["fetch", "origin", "refs/heads/content-live"]);
    git(["worktree", "add", "--detach", checkout, "FETCH_HEAD"]);
  } else {
    git(["worktree", "add", "--detach", "--no-checkout", checkout, "HEAD"]);
    git(["switch", "--orphan", orphan], checkout);
    createdOrphan = true;
  }
  // Old hash-addressed packs remain available; changing the manifest is the atomic release switch.
  await mkdir(path.join(checkout, "packs"), { recursive: true });
  // Ignore obsolete local build files: only a previously published branch may supply historical packs.
  for (const descriptor of manifest.packs) await cp(path.join(output, descriptor.path), path.join(checkout, descriptor.path));
  for (const [directory, descriptor] of catalogues) {
    if (!descriptor) continue;
    await mkdir(path.join(checkout, directory), { recursive: true });
    await cp(path.join(output, descriptor.path), path.join(checkout, descriptor.path));
  }
  await cp(path.join(output, "manifest.json"), path.join(checkout, "manifest.json"));
  await writeFile(path.join(checkout, "README.md"),
    `# Bulgarity published game content\n\nCatalogue: ${manifest.catalogVersion}\n\nSource: ${source}\n\n` +
    "Generated from reviewed content/ sources. Edit those on main and run Publish story content. " +
    "The manifest points to story packs, module catalogues and the BG History atlas. Saved event snapshots preserve existing decisions. " +
    "These files are never bundled in the mobile app.\n");
  git(["add", "--all"], checkout);
  if (!git(["diff", "--cached", "--name-only"], checkout)) console.log("Published catalogue is already current.");
  else {
    git(["-c", "user.name=Bulgarity Content", "-c", "user.email=content@users.noreply.github.com",
      "commit", "-m", "Publish story catalogue " + manifest.catalogVersion], checkout);
    git(["push", "origin", "HEAD:refs/heads/content-live"], checkout);
    console.log("Published " + manifest.catalogVersion + " at " + git(["rev-parse", "HEAD"], checkout));
  }
} finally {
  try { git(["worktree", "remove", "--force", checkout]); } catch { /* A failed checkout may not exist. */ }
  if (createdOrphan) { try { git(["branch", "-D", orphan]); } catch { /* Already removed. */ } }
  await rm(temporary, { recursive: true, force: true });
}
