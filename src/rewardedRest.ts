import type { GameState, Option } from "./engine.ts";
import { justiceRestriction } from "./justiceState.ts";
import { hasPendingStoryDecision } from "./story.ts";

export const sponsoredRestJoy = 5;

export const sponsoredRest: Option = {
  id: "sponsored-rest",
  label: { bg: "Кратка почивка", en: "A short break" },
  result: { bg: "Отделих малко време за себе си и се почувствах по-добре.", en: "I took some time for myself and felt better." },
  effect: { stats: { joy: sponsoredRestJoy } },
};

export function canTakeSponsoredRest(life: GameState) {
  if (life.finished || life.age < 18 || life.stats.joy > 100 - sponsoredRestJoy) return false;
  if (life.lifeSystems.reproduction.naming || life.lifeSystems.reproduction.notice
    || justiceRestriction(life) || hasPendingStoryDecision(life)) return false;
  return !life.commands.some(command => command.kind === "action" && command.id === sponsoredRest.id
    && life.age - command.age < 3);
}
