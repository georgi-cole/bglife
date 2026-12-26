import type { GameState, Memory, Text } from "./engine.ts";
import { hasPendingStoryDecision } from "./story.ts";
import { justiceRestriction } from "./justiceState.ts";
import { premiumAgenda, premiumDisplayView } from "./premiumGameplay.ts";
import { isAwakenedVampire, vampireAppearanceAge, vampireNightContext, vampireYearImpact } from "./premiumVampire.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export const nightSections = {
  supplies: t("Дажби", "Rations"),
  places: t("Убежище и места", "Refuge and places"),
  path: t("Пътят на Обета", "Path of the Oath"),
  decisions: t("Нощни решения", "Night decisions"),
} as const;
export type NightSection = keyof typeof nightSections;

export function nightSectionForAction(id: string): NightSection | undefined {
  const [, action] = id.split(".");
  switch (action) {
    case "buy": case "trade": case "drink": return "supplies";
    case "refuge": case "lay-low": case "veil": case "travel": case "keeper": case "lore": return "places";
    case "path": case "legacy": return "path";
    case "hunter": case "decade": case "ritual": case "confront": case "public": return "decisions";
  }
}

export function nightActions(life: GameState, section?: NightSection) {
  return premiumDisplayView(life, "vampire").actions.filter(action => {
    const category = nightSectionForAction(action.id);
    // Starting a confrontation belongs to a specific person. Only its resolution goes in the docket.
    if (action.id.startsWith("vampire.confront.") && !["vampire.confront.commit", "vampire.confront.cancel"].includes(action.id)) return false;
    return section ? category === section : Boolean(category);
  });
}

export function nightActionBlock(life: GameState): Text | null {
  const { pregnancy, naming, notice } = life.lifeSystems.reproduction;
  return justiceRestriction(life) ?? (hasPendingStoryDecision(life) || naming || notice || pregnancy?.gestation
    ? t("Първо довърши текущото събитие в Дневника.", "Finish the current journal event first.") : null);
}

export function nightStatus(life: GameState) {
  const state = life.premium?.vampire;
  if (life.finished || !isAwakenedVampire(state)) return null;
  const local = vampireNightContext(life, state);
  const hunger = state.hunger >= 77 ? t("Критичен глад", "Critical hunger")
    : state.hunger >= 58 ? t("Гладът се засилва", "Hunger is rising")
    : state.hunger >= 38 ? t("Гладът се обажда", "Getting hungry") : t("Гладът е овладян", "Hunger under control");
  const trail = state.pursuit ? t("Ловците са по следите ти", "Hunters are on your trail")
    : state.exposure >= 53 ? t("Вече се носят слухове", "Rumours are spreading") : t("Тайната ти е в безопасност", "Your secret is safe");
  const rank = state.resolve >= 75 ? t("Старейшина", "Elder of the Night")
    : state.resolve >= 45 ? t("Нощен сродник", "Kin of the Night") : t("Пробуждане", "Awakening");
  const rations = state.reserve === 1 ? t("1 дажба", "1 ration") : t(state.reserve + " дажби", state.reserve + " rations");
  const urgent = premiumAgenda(life).filter(entry => entry.pack === "vampire" && !entry.heldBy && entry.dueAge <= life.age);
  const kin = Object.keys(state.turned).filter(id => !life.deceased[id as keyof typeof life.deceased]).length;
  const impact = vampireYearImpact(life, state);
  return {
    state, ...local, hunger, trail, rank, rations, urgent, kin, impact,
    appearanceAge: vampireAppearanceAge(life, state),
    danger: local.hungerNextYear >= 64 || Boolean(state.pursuit),
    awakening: state.awakenedAt === life.age ? life.history.find(entry =>
      entry.id.startsWith("premium-vampire-vampire.awaken.") && entry.age === life.age) : undefined,
  };
}

export type NightReceipt = { entry: Memory; before: GameState; after: GameState };
export type NightAct = (id: string) => NightReceipt | undefined;

export function nightReceiptChanges({ entry, before, after }: NightReceipt): { label: Text; delta: number }[] {
  const previous = before.premium?.vampire;
  const current = after.premium?.vampire;
  if (!isAwakenedVampire(previous) || !isAwakenedVampire(current)) return [];
  return [
    { label: t("Дажби", "Rations"), delta: current.reserve - previous.reserve },
    { label: t("Глад", "Hunger"), delta: current.hunger - previous.hunger },
    { label: t("Следи", "Trail"), delta: current.exposure - previous.exposure },
    { label: t("Нощна сила", "Night strength"), delta: current.resolve - previous.resolve },
    { label: t("Здраве", "Health"), delta: entry.statsDelta?.health ?? 0 },
    { label: t("Радост", "Joy"), delta: entry.statsDelta?.joy ?? 0 },
    { label: t("Влияние", "Influence"), delta: entry.statsDelta?.influence ?? 0 },
  ].filter(change => change.delta !== 0);
}

export function nightFollowUps({ before, after }: NightReceipt) {
  const old = before.premium?.vampire;
  const current = after.premium?.vampire;
  if (!current) return [];
  const prefixes = [
    !old?.ritual && current.ritual ? "vampire.ritual." : null,
    !old?.confrontation && current.confrontation ? "vampire.confront." : null,
  ].filter(prefix => prefix !== null);
  return prefixes.length ? nightActions(after, "decisions").filter(action => prefixes.some(prefix => action.id.startsWith(prefix))) : [];
}
