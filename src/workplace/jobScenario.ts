import { pathText as t } from "../pathCatalog.ts";
import { scenario, task, type WorkEffect } from "../workplaceContent.ts";

type Script = readonly [title: string, situation: string,
  firstLabel: string, firstResult: string, secondLabel: string, secondResult: string];

const effects = {
  investigate: { performance: 8, stats: { brains: 1 } },
  team: { performance: 5, contact: "colleague-1", relationship: 7 },
  coach: { performance: 5, contact: "colleague-2", relationship: 8, stats: { influence: 1 } },
  lead: { performance: 7, contact: "boss", relationship: 5 },
  reassure: { performance: 5, stats: { influence: 2 } },
  overtime: { performance: 9, stats: { joy: -3 } },
  boundaries: { performance: 3, stats: { joy: 2 } },
} satisfies Record<string, WorkEffect>;

export function jobScenario(id: string, bg: Script, en: Script,
  first: keyof typeof effects = "investigate", second: keyof typeof effects = "team") {
  return scenario(id, t(bg[0], en[0]), t(bg[1], en[1]), [
    task(t(bg[2], en[2]), t(bg[3], en[3]), effects[first]),
    task(t(bg[4], en[4]), t(bg[5], en[5]), effects[second]),
  ]);
}
