import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { beginCare, careProfile, careProviderLabel, conditionLabel, diagnosisPlan, healthCareCase, type HealthCareCase } from "./lifeHealth.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export const healthCareIds: ReadonlySet<string> = new Set([
  "hospital.gp", "hospital.clinic", "hospital.emergency", "hospital.therapy", "hospital.psychiatrist", "hospital.eyes",
  "hospital.treatment", "hospital.follow-up",
]);

export function healthCareActivities(life: GameState): LifeActivityDefinition[] {
  const condition = healthCareCase(life);
  const action = (id: string, label: Text, description: Text, result: Text,
    update?: LifeActivityDefinition["update"], stats?: LifeActivityDefinition["stats"]): LifeActivityDefinition => ({
    id: "hospital." + id, category: "hospital", medicalCare: true, beforeChoice: true, label, description, result, update, stats,
  });
  if (!condition) return [action("clinic", t("Профилактичен преглед", "Routine checkup"),
    t("Можеш да обсъдиш общото си състояние с лекар.", "Discuss your general health with the doctor."),
    t("Обсъди общото си състояние. Не беше нужен план за лечение.", "You discussed your general health and left without a treatment plan."))];

  const profile = careProfile(condition);
  const name = conditionLabel(condition);
  const update = (caseAfterVisit: HealthCareCase): LifeActivityDefinition["update"] => current => ({
    ...current.lifeSystems,
    healthCondition: caseAfterVisit,
    medicalIssue: caseAfterVisit.care.stage === "plan" ? "routine" : null,
  });
  if (condition.severity === "urgent") return [action("emergency", t("Обади се на 112", "Call 112"),
    t("Спешният екип ще оцени същия здравословен проблем и ще го стабилизира.", "Emergency care will assess and stabilize the current case."),
    t(`Спешният екип стабилизира състоянието ти. Причината е „${name.bg}“. Остава план за лечение.`,
      `Emergency care stabilized ${name.en}. The case still has a treatment plan to complete.`),
    update(diagnosisPlan(condition, life.age)), { health: 9, joy: -3 })];

  switch (condition.care.stage) {
    case "symptoms": return [action(profile.provider, careProviderLabel[profile.provider],
      t("Прегледът установява причината за тези симптоми и показва следващата стъпка.", "The assessment identifies the cause of these symptoms and opens the next step."),
      t(`Прегледът установи „${name.bg}“. В „Болница“ вече има план за грижа.`,
        `The assessment identified ${name.en}. The care plan is available in Hospital.`),
      update(diagnosisPlan(condition, life.age)))];
    case "plan": case "review": {
      const followup = condition.care.stage === "review";
      const next = beginCare(condition, life.age);
      const monitored = next.care.stage === "managed";
      const label = followup ? t("Направи контролния преглед", "Attend the follow-up") : profile.treatment;
      return [action(followup ? "follow-up" : "treatment", label,
        monitored ? t(`Следващият контролен преглед ще е на ${next.care.due} г.`, `Your next review will be at age ${next.care.due}.`)
          : t("Дневникът ще отчете възстановяването на следващия рожден ден.", "The journal will record your recovery at the next birthday."),
        monitored ? t(`Поднови грижата за „${name.bg}“. Следващият контролен преглед е на ${next.care.due} г.`,
          `You put a care plan in place for ${name.en}. Follow-up is due at age ${next.care.due}.`)
          : t(`Започна назначената грижа за „${name.bg}“. Възстановяването предстои.`,
            `You started the recommended care for ${name.en}. Recovery is underway.`),
        update(next), condition.id === "stress" ? { joy: 5 } : { health: 4 })];
    }
    default: return [];
  }
}
