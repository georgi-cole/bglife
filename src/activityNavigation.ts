import type { GameState } from "./engine.ts";
import type { LifeActivityCategory, LifeActivityOption } from "./lifeActivities.ts";

export function isAdoptionApplication(id: string) {
  return id === "adoption.apply" || id === "adoption.apply-resources";
}

export function adoptionOptions(options: readonly LifeActivityOption[]) {
  return options.filter(option => option.category === "adoption");
}

// These sections also show records, status or other tools.
const sectionsWithContext = new Set<LifeActivityCategory>([
  "hospital", "fertility", "family", "bank", "legacy", "social", "aesthetics", "pets", "assets",
]);

export function singleDirectoryAction(category: LifeActivityCategory, options: readonly LifeActivityOption[]) {
  if (sectionsWithContext.has(category)) return undefined;
  const rows = options.filter(option => option.category === category);
  return rows.length === 1 ? rows[0] : undefined;
}

export function canRunInline(option: LifeActivityOption) {
  return isAdoptionApplication(option.id) || (option.category !== "adoption" && !option.confirm && option.cashDelta >= 0);
}

export function groupActivityOptions(options: readonly LifeActivityOption[]) {
  const rows = new Map<string, LifeActivityOption[]>();
  for (const option of options) {
    const id = option.branch?.id ?? option.id;
    const row = rows.get(id);
    if (row) row.push(option);
    else rows.set(id, [option]);
  }
  return [...rows.values()];
}

export function showActivityInDirectory(life: GameState, option: LifeActivityOption) {
  if (option.category === "legacy") return option.id === "legacy.equal" || option.id.startsWith("legacy.designate");
  if (option.category !== "social") return true;
  const [, platform, action] = option.id.split(".");
  const account = life.lifeSystems.social[platform as keyof GameState["lifeSystems"]["social"]];
  return account ? action !== "register" : action === "register";
}
