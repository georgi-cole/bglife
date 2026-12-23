import { companionActivities, companionPrompts, restoreCompanions } from "./companions.ts";
import type { GameState } from "./engine.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { budgetActivities, budgetRecovery } from "./householdBudget.ts";
import { datingActivities, partnerRelocation, relocationActivities } from "./matchmaking.ts";

export function startLifeProgression(life: GameState): GameState {
  if (life.progressionFrom !== undefined || life.lifespanStart === null || life.finished) return life;
  return { ...life, progressionFrom: life.commands.length,
    lifeSystems: { ...life.lifeSystems, pets: restoreCompanions(life) } };
}

export function progressionActivities(life: GameState): LifeActivityDefinition[] {
  return [...companionActivities(life), ...budgetActivities(life), ...datingActivities(life), ...relocationActivities(life)];
}

export function progressionPrompts(life: GameState) {
  const recovery = !life.usedActions.some(id => id.startsWith("budget."))
    && life.history.some(row => row.age === life.age && row.id === "budget-recovery") ? budgetRecovery(life) : null;
  const move = life.lifeSystems.family.relocation?.at === life.age ? partnerRelocation(life) : null;
  return [...companionPrompts(life), ...(move ? [move] : []), ...(recovery ? [recovery] : [])];
}
