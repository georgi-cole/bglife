import type { GameState, Memory, Text } from "./engine.ts";
import { getSpecialDecision } from "./specialCareers.ts";
import { hasPendingStoryDecision } from "./story.ts";
import { getWorkDecision } from "./workplace.ts";
import type { PremiumAgendaEvent } from "./premiumModel.ts";

const priority = { family: 0, immediate: 1, deadline: 2, optional: 3 };
export const agendaText = (bg: string, en: string): Text => ({ bg, en });

export function ordinaryAgenda(life: GameState): PremiumAgendaEvent[] {
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  const age = life.age;
  if (naming || notice || pregnancy?.gestation) {
    const title = naming ? agendaText("Избери име", "Choose a name")
      : notice ? agendaText("Виж семейното известие", "Read the family notice")
        : agendaText("Продължи бременността", "Continue the pregnancy");
    return [{ id: "journal.family." + age, title, detail: title, cause: agendaText("Семейно събитие", "Family event"),
      dueAge: age, priority: "family", resources: ["attention"] }];
  }
  if (hasPendingStoryDecision(life) || getWorkDecision(life) || getSpecialDecision(life)) {
    const story = hasPendingStoryDecision(life);
    const title = story ? agendaText("Решение в дневника", "Journal decision") : agendaText("Решение в работата", "Decision at work");
    const cause = story ? agendaText("Текуща история", "Current storyline") : agendaText("Получен ангажимент", "Current commitment");
    return [{ id: "journal." + (story ? "story." + life.sceneId : "work." + age), title, detail: title, cause,
      dueAge: age, priority: "immediate", resources: ["attention", ...(story ? [] : ["work"])] }];
  }
  return [];
}

function earlier(first: PremiumAgendaEvent, second: PremiumAgendaEvent) {
  return priority[first.priority] - priority[second.priority] || first.dueAge - second.dueAge
    || (first.id < second.id ? -1 : first.id === second.id ? 0 : 1);
}

export function orderAgenda(events: readonly PremiumAgendaEvent[], age: number) {
  const ids = new Set<string>();
  const claimed = new Map<string, PremiumAgendaEvent>();
  return [...events].filter(event => event.dueAge >= age).sort(earlier).flatMap(event => {
    if (ids.has(event.id)) return [];
    ids.add(event.id);
    const keys = [...(event.resources ?? []), ...(event.participants ?? []).map(id => "person:" + id)];
    const exclusive = keys.map(key => claimed.get(key)).find(Boolean);
    if (!exclusive) for (const key of keys) claimed.set(key, event);
    return [{ ...event, ...(exclusive && { heldBy: exclusive.id, heldTitle: exclusive.title }) }];
  });
}

export function isAgendaUrgent(event: PremiumAgendaEvent, age: number): boolean {
  return event.priority === "family" || event.priority === "immediate" || (event.priority === "deadline" && event.dueAge <= age);
}

export function agendaExpiries(life: GameState, events: readonly PremiumAgendaEvent[]): Memory[] {
  return orderAgenda(events, life.age).filter(row => row.pack && row.priority !== "optional" && row.dueAge === life.age).map(row => ({
    id: "agenda-expired-" + row.id, age: life.age, city: life.city, kind: "event", title: row.title, witnesses: [], cashDelta: 0,
    text: row.heldTitle
      ? agendaText("Срокът изтече, докато имаше по-спешно събитие: " + row.heldTitle.bg + ".", "The deadline expired while a higher-priority event was active: " + row.heldTitle.en + ".")
      : agendaText("Срокът изтече с края на годината.", "The deadline expired with the close of the year."),
  }));
}
