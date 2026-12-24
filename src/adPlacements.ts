import type { GameState } from "./engine.ts";
import { lifeCue } from "./gameAudio.ts";
import { journalPrompt } from "./journalDecisions.ts";
import { hasCourtDecision, inCustody } from "./justiceState.ts";
import { healthCareStatus } from "./lifeHealth.ts";

export const birthdaysBetweenAds = 5;
export const fullscreenAdCooldown = 120_000;

export function isAdBreakAfterBirthday(previous: GameState, next: GameState) {
  if (next.age !== previous.age + 1 || previous.seed !== next.seed || previous.finished || next.finished
    || lifeCue(previous, next) || hasCourtDecision(next) || inCustody(next) || healthCareStatus(next)?.urgent) return false;
  const { naming, notice, pregnancy } = next.lifeSystems.reproduction;
  if (naming || notice || pregnancy?.gestation) return false;
  if (next.history.slice(previous.history.length).some(({ id }) => id.startsWith("loss-") || id.startsWith("pets-departure-"))) return false;
  const { decision, workDecision } = journalPrompt(next);
  return !decision && !workDecision;
}
