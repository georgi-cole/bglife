import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { defaultAvatar } from "../../src/avatar.ts";
import { doLifeActivity, getEstate, newProfileLife, playYear, startCareerLife } from "../../src/engine.ts";
import { lifeCue } from "../../src/gameAudio.ts";
import { healthCareStatus } from "../../src/lifeHealth.ts";
import { serialize } from "../../src/sessionCodec.ts";

const [simulator, appId, maestro, firstLaunch] = process.argv.slice(2);
const run = promisify(execFile);

async function testFlow(flow, variables = []) {
  const runner = spawn(maestro, [
    "--device", simulator, "test", "--debug-output", "smoke-results",
    "-e", `APP_ID=${appId}`, ...variables, flow,
  ], { stdio: "inherit", timeout: 9 * 60_000, killSignal: "SIGKILL" });
  const [code, signal] = await once(runner, "exit");
  if (code !== 0) throw new Error(`${flow} exited with ${signal ?? code}`);
}

await testFlow("e2e/life.yaml");

// A fresh XCTest session avoids querying a process that was just terminated.
console.log("Cold restarting BgLife after the first birthday");
const { stdout } = await run("xcrun", [
  "simctl", "launch", "--terminate-running-process", simulator, appId,
], { timeout: 110_000 });
const secondLaunch = stdout.trim();
if (!secondLaunch || secondLaunch === firstLaunch) {
  throw new Error("The simulator did not report a new BgLife process");
}
console.log(secondLaunch);

await testFlow("e2e/resume.yaml", [
  "-e", "SAVED_NAME=Mila Vasileva", "-e", "SAVED_AGE=1", "-e", "SCREENSHOT=journal",
]);

let pupil = startCareerLife(newProfileLife({
  seed: 87, city: "sofia", avatar: defaultAvatar, presentation: "female",
  profile: { name: "Лора Иванова", talent: "none", vip: false, wealthy: false, disposition: null },
}));
for (let year = 0; year < 7; year++) pupil = playYear(pupil);
const school = pupil.path?.school;
if (pupil.age !== 7 || school?.grade !== 1 || school.enrolled) throw new Error("Expected a life ready for first grade");

async function loadFixture(life) {
  await run("xcrun", ["simctl", "terminate", simulator, appId]);
  const { stdout: data } = await run("xcrun", ["simctl", "get_app_container", simulator, appId, "data"]);
  const db = new DatabaseSync(join(data.trim(), "Documents", "SQLite", "bglife.db"));
  try {
    db.prepare("UPDATE game SET current_save = ?, previous_save = NULL, language = 'bg' WHERE id = 1")
      .run(serialize({ life, album: [] }));
  } finally {
    db.close();
  }
  await run("xcrun", ["simctl", "launch", simulator, appId], { timeout: 110_000 });
}

await loadFixture(pupil);
await testFlow("e2e/ios-school.yaml", ["-e", "SCHOOL_ID=" + school.schoolId]);

let elder = startCareerLife(newProfileLife({
  seed: 2, city: "sofia", avatar: defaultAvatar, presentation: "female",
  profile: { name: "Лора Иванова", talent: "none", vip: true, wealthy: true, disposition: null },
}));
while (elder.age < 60 && !elder.finished) {
  if (elder.age === 20) elder = doLifeActivity(doLifeActivity(elder, "legacy.add.friend"), "legacy.prepare");
  if (healthCareStatus(elder)?.urgent) elder = doLifeActivity(elder, "hospital.emergency");
  const next = playYear(elder);
  if (next.age !== elder.age + 1) throw new Error("Expected the memorial fixture to reach age 60");
  elder = next;
}
if (healthCareStatus(elder)?.urgent) elder = doLifeActivity(elder, "hospital.emergency");
const death = playYear(elder);
if (!death.death || lifeCue(elder, death) !== "death" ||
  !getEstate(death).shares.some(share => share.heir === "friend" && share.amount > 0)) {
  throw new Error("Expected a death with a named heir and death cue");
}
await loadFixture(elder);
await testFlow("e2e/ios-death.yaml");
await loadFixture(death);
await testFlow("e2e/ios-succession.yaml");
