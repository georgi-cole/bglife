import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { defaultMaleAvatar } from "../../src/avatar.ts";
import { doAction, newProfileLife, playYear, startCareerLife } from "../../src/engine.ts";
import { childhoodDecision } from "../../src/journalDecisions.ts";
import { serialize } from "../../src/session.ts";

const output = process.argv[2];
if (!output) throw new Error("Provide the path for the web backup");

let life = startCareerLife(newProfileLife({
  seed: 314,
  city: "varna",
  presentation: "male",
  avatar: defaultMaleAvatar,
  profile: { name: "Nikolay Iliev", talent: "music", vip: false, wealthy: false, disposition: null },
}));
for (let age = 0; age < 3; age++) life = playYear(life);
assert.equal(life.age, 3);
const childhood = childhoodDecision(life);
assert.ok(childhood);
life = doAction(life, childhood.options[0].option.id);
assert.equal(childhoodDecision(life), null);
await writeFile(output, serialize({ life, album: [] }));
