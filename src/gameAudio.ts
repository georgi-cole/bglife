import type { GameState } from "./engine.ts";

export type GameCue = "popup" | "birth" | "death" | "milestone";
export type AudioPreferences = { music: boolean; effects: boolean };

export const defaultAudioPreferences: AudioPreferences = { music: true, effects: true };
export const homeMusicVolume = 0.18;
export const cueVolume: Record<GameCue, number> = {
  popup: 0.28,
  birth: 0.55,
  death: 0.46,
  milestone: 0.52,
};

export function lifeCue(previous: GameState, next: GameState): GameCue | undefined {
  if (previous === next || previous.seed !== next.seed) return;
  if (!previous.finished && next.finished) return "death";

  const previousFamily = previous.lifeSystems.family;
  const nextFamily = next.lifeSystems.family;
  // The naming prompt is added when the birth happens, before the player names the baby.
  if (!previous.lifeSystems.reproduction.naming && next.lifeSystems.reproduction.naming) return "birth";
  if (previousFamily.stage !== "married" && nextFamily.stage === "married") return "milestone";
  if (next.justice?.case?.stage === "arrest" && previous.justice?.case?.stage !== "arrest") return "popup";
  if (next.history.slice(previous.history.length).some(({ id }) =>
    id.startsWith("school-diploma-") || id.startsWith("degree-") || id.startsWith("work.accept."))) return "milestone";
}
