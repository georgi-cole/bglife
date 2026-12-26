import type { City, GameState, Text } from "./engine.ts";
import type { LifeSystems } from "./lifeActivities.ts";
import { lifeDraw, type DeathCause, type MortalityProfile } from "./mortality.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const conditions = {
  infection: { name: t("Инфекция", "Infection"), cause: "illness", chronic: false },
  pneumonia: { name: t("Пневмония", "Pneumonia"), cause: "respiratory", chronic: false },
  pressure: { name: t("Високо кръвно налягане", "High blood pressure"), cause: "circulatory", chronic: true },
  heart: { name: t("Сърдечно заболяване", "Heart disease"), cause: "heart", chronic: true },
  diabetes: { name: t("Диабет тип 2", "Type 2 diabetes"), cause: "illness", chronic: true },
  cancer: { name: t("Онкологично заболяване", "Cancer"), cause: "cancer", chronic: true },
  fall: { name: t("Травма след падане", "Injury after a fall"), cause: "fall", chronic: false },
  collision: { name: t("Травма при пътен инцидент", "Injury in a road accident"), cause: "traffic", chronic: false },
  stress: { name: t("Продължителен стрес", "Persistent stress"), cause: "illness", chronic: false },
  vision: { name: t("Промяна в зрението", "Changes in vision"), cause: "illness", chronic: true },
  general: { name: t("Общо неразположение", "General health concern"), cause: "illness", chronic: false },
} as const satisfies Record<string, { name: Text; cause: DeathCause; chronic: boolean }>;

type ConditionId = keyof typeof conditions;
type Severity = NonNullable<LifeSystems["medicalIssue"]>;
type CareStage = "symptoms" | "plan" | "recovery" | "managed" | "review";
type CareProgress = { stage: CareStage; due: number };
export type HealthCondition = { id: ConditionId; severity: Severity; since: number; managedUntil?: number; care?: CareProgress };
export type HealthCareCase = Omit<HealthCondition, "managedUntil" | "care"> & { care: CareProgress };

type Provider = "clinic" | "therapy" | "eyes";
type CareProfile = { symptoms: Text; treatment: Text; provider: Provider; canSettle?: true; canEscalate?: true };
export const careProfiles = {
  infection: { symptoms: t("Температура и отпадналост", "Fever and low energy"), treatment: t("Започни курса, назначен от лекаря", "Start the prescribed course of care"), provider: "clinic", canSettle: true, canEscalate: true },
  pneumonia: { symptoms: t("Кашлица и затруднено дишане", "Cough and breathing trouble"), treatment: t("Започни проследяваното лечение", "Start the supervised course of care"), provider: "clinic", canEscalate: true },
  pressure: { symptoms: t("Няколко високи измервания", "Several high readings"), treatment: t("Започни проследяване на кръвното", "Start blood pressure monitoring"), provider: "clinic", canEscalate: true },
  heart: { symptoms: t("Умора при обичайни усилия", "Fatigue during everyday activity"), treatment: t("Започни плана на кардиолога", "Start the cardiologist’s care plan"), provider: "clinic", canEscalate: true },
  diabetes: { symptoms: t("Трайна жажда и умора", "Persistent thirst and tiredness"), treatment: t("Започни плана за проследяване", "Start the diabetes care plan"), provider: "clinic", canEscalate: true },
  cancer: { symptoms: t("Промяна, която не отшумява", "A persistent health change"), treatment: t("Започни грижа с онкологичния екип", "Start care with the oncology team"), provider: "clinic", canEscalate: true },
  fall: { symptoms: t("Болка след падане", "Pain after a fall"), treatment: t("Започни назначеното възстановяване", "Start the recommended rehabilitation"), provider: "clinic", canSettle: true },
  collision: { symptoms: t("Травма след пътен инцидент", "Injury after a road accident"), treatment: t("Започни назначената рехабилитация", "Start the recommended rehabilitation"), provider: "clinic", canEscalate: true },
  stress: { symptoms: t("Стресът пречи на ежедневието ти", "Stress is disrupting daily life"), treatment: t("Започни планираните срещи с психолог", "Start the planned therapy sessions"), provider: "therapy" },
  vision: { symptoms: t("Четенето и фокусирането те изморяват", "Reading and focusing are tiring"), treatment: t("Използвай препоръчаната корекция", "Use the recommended vision correction"), provider: "eyes" },
  general: { symptoms: t("Неразположение за преглед", "Symptoms to have checked"), treatment: t("Следвай плана след прегледа", "Follow the plan from your assessment"), provider: "clinic", canSettle: true },
} as const satisfies Record<ConditionId, CareProfile>;

export function careProfile(condition: HealthCondition): CareProfile {
  return careProfiles[condition.id];
}

export function healthCareCase(s: GameState): HealthCareCase | null {
  const { medicalIssue, healthCondition } = s.lifeSystems;
  if (!healthCondition) return medicalIssue ? {
    id: "general", severity: medicalIssue, since: s.age, care: { stage: "symptoms", due: s.age + 1 },
  } : null;
  const { id, since, severity, care, managedUntil } = healthCondition;
  if (care) return { id, since, severity, care };
  // Earlier versions stored a diagnosis at onset and used one visit to start monitoring.
  return { id, since, severity, care: managedUntil !== undefined ? { stage: "managed", due: managedUntil }
    : { stage: "symptoms", due: s.age + 1 } };
}

export function scheduledHealthReviews(s: GameState): HealthCareCase[] {
  const current = healthCareCase(s);
  const reviews = [...(s.lifeSystems.healthFollowUps ?? [])];
  if (current?.care.stage === "managed") reviews.push(current);
  return reviews.sort((a, b) => a.care.due - b.care.due || a.since - b.since);
}

export const careProviderLabel: Record<Provider, Text> = {
  clinic: t("Преглед в поликлиниката", "Clinic assessment"),
  therapy: t("Консултация с психолог", "Psychologist assessment"),
  eyes: t("Очен преглед", "Eye exam"),
};

export function healthCareStatus(s: GameState): { title: Text; detail: Text; attention: boolean; urgent: boolean } | null {
  if (s.finished) return null;
  const condition = healthCareCase(s);
  if (!condition) return null;
  const { stage, due } = condition.care;
  const urgent = condition.severity === "urgent";
  const name = conditionLabel(condition);
  const profile = careProfile(condition);
  if (urgent) return { urgent, attention: true,
    title: t("Спешен случай в играта", "In-game emergency"),
    detail: t("Обади се на 112 от „Болница“, за да продължиш към следващата година.",
      "Call 112 from Hospital before advancing to the next year.") };
  if (stage === "symptoms") return { urgent, attention: true, title: profile.symptoms, detail: careProviderLabel[profile.provider] };
  if (stage === "plan") return { urgent, attention: true, title: name, detail: profile.treatment };
  if (stage === "review") return { urgent, attention: true, title: name,
    detail: t("Време е за контролен преглед.", "Your follow-up is due.") };
  if (stage === "recovery") return { urgent, attention: false, title: name,
    detail: t("Възстановяването ще се отчете на следващия рожден ден.", "The journal will record your recovery at the next birthday.") };
  return { urgent, attention: false, title: name,
    detail: t(`Състоянието се проследява. Контролен преглед на ${due} г.`, `Under monitoring. Follow-up at age ${due}.`) };
}

export function conditionLabel(condition: HealthCondition): Text {
  return conditions[condition.id].name;
}

export function mortalityCondition(s: GameState): MortalityProfile["condition"] {
  if (!s.lifeSystems.medicalIssue) return undefined;
  const condition = s.lifeSystems.healthCondition;
  // The game treats ordinary vision concerns and stress separately from mortality risk.
  if (condition?.id === "vision" || condition?.id === "stress") return undefined;
  return { cause: condition ? conditions[condition.id].cause : "illness", severity: s.lifeSystems.medicalIssue };
}

export function treatHealth(systems: LifeSystems, age: number): LifeSystems {
  const condition = systems.healthCondition;
  if (!condition) return { ...systems, medicalIssue: null };
  return {
    ...systems, medicalIssue: null,
    healthCondition: conditions[condition.id].chronic
      ? { ...condition, severity: "routine", managedUntil: age + 3 }
      : null,
  };
}

function drawCondition(age: number, roll: number): ConditionId {
  const pool: ConditionId[] = age < 7 ? ["infection", "infection", "fall", "pneumonia"]
    : age < 18 ? ["infection", "fall", "fall", "collision"]
    : age < 40 ? ["infection", "infection", "fall", "collision", "pressure", "cancer"]
    : age < 65 ? ["pressure", "pressure", "diabetes", "heart", "collision", "cancer", "pneumonia"]
    : ["fall", "heart", "pressure", "diabetes", "pneumonia", "pneumonia", "cancer"];
  return pool[Math.floor(roll * pool.length)];
}

function diagnosis(id: ConditionId, city: City): Text {
  if (id === "collision") {
    return city === "sofia"
      ? t("Пострада при сблъсък на оживено кръстовище. След първия преглед имаш нужда от проследяване.",
        "You were injured in a collision at a busy junction. You need follow-up after the first assessment.")
      : t("Пострада при инцидент на пътя. След първия преглед имаш нужда от проследяване.",
        "You were injured in an accident on the road. You need follow-up after the first assessment.");
  }
  if (id === "fall") {
    return t("Едно падане завърши с травма. Прегледът ще ти помогне да се върнеш към обичайния ритъм.",
      "A fall left you with an injury. A checkup will help you get back into your usual routine.");
  }
  const { name } = conditions[id];
  return t("На преглед откриха нов здравословен проблем. " + name.bg + ".",
    "A checkup identified a new health problem. " + name.en + ".");
}

type HealthYear = { issue: LifeSystems["medicalIssue"]; condition?: HealthCondition | null; health: number;
  note?: Text; followUps?: HealthCareCase[] };

function yearlyHealthChange(s: GameState, active: boolean) {
  const nextAge = s.age + 1;
  return active ? 1 : nextAge >= 85 ? -2 : nextAge >= 50 ? -1 : s.stats.health < 78 ? 1 : 0;
}

export function ageHealth(s: GameState, active: boolean, died: boolean): HealthYear {
  const nextAge = s.age + 1;
  const { medicalIssue, healthCondition } = s.lifeSystems;
  const normal = yearlyHealthChange(s, active);
  if (died) return { issue: medicalIssue, condition: healthCondition, health: 0 };
  const roll = lifeDraw(s.seed, nextAge, 0x544fc181);
  if (healthCondition?.managedUntil !== undefined) {
    if (nextAge < healthCondition.managedUntil) return { issue: null, condition: healthCondition, health: normal };
    return {
      issue: "routine",
      condition: { id: healthCondition.id, since: nextAge, severity: "routine" },
      health: normal,
      note: t("Време е за контролен преглед на хроничното ти състояние.", "Your chronic condition is due for a follow-up."),
    };
  }
  if (medicalIssue) {
    const chronic = healthCondition && conditions[healthCondition.id].chronic;
    if (!chronic && roll < (medicalIssue === "urgent" ? 0.24 : 0.55)) {
      return { issue: null, condition: null, health: normal + 4,
        note: t("Здравословният проблем отшумя.", "The health issue cleared up.") };
    }
    const escalated = medicalIssue === "routine" && roll > 0.82 && (chronic || s.stats.health < 55);
    if (escalated) {
      return { issue: "urgent", condition: healthCondition && { ...healthCondition, severity: "urgent" }, health: normal - 12,
        note: t("Състоянието се влоши и в играта вече е нужна спешна помощ.", "The condition worsened and now needs emergency care in the game.") };
    }
    return { issue: medicalIssue, condition: healthCondition, health: normal - (medicalIssue === "urgent" ? 7 : 3) };
  }
  return healthOnset(s, normal, roll);
}

function healthOnset(s: GameState, normal: number, roll: number): HealthYear {
  const nextAge = s.age + 1;
  const newIssueChance = nextAge < 18 ? 0.053 : nextAge < 40 ? 0.042 : nextAge < 65 ? 0.085 : 0.125;
  if (roll >= newIssueChance * (s.stats.health < 50 ? 1.35 : 1)) return { issue: null, condition: null, health: normal };
  const id = drawCondition(nextAge, lifeDraw(s.seed, nextAge, 0xe8ea1c3f));
  const severity = lifeDraw(s.seed, nextAge, 0x4d3925bd) < (id === "collision" ? 0.42 : 0.14) ? "urgent" : "routine";
  return { issue: severity, condition: { id, severity, since: nextAge }, health: normal - (severity === "urgent" ? 14 : 6),
    note: diagnosis(id, s.city) };
}

function startHealthCareCase(s: GameState, normal: number, previousOutcome?: Text): HealthYear {
  const nextAge = s.age + 1;
  const reviews = scheduledHealthReviews(s);
  const [next, ...later] = reviews;
  const queue = (followUps: HealthCareCase[]) => followUps.length || s.lifeSystems.healthFollowUps ? { followUps } : {};
  if (next && nextAge >= next.care.due) {
    const name = conditionLabel(next);
    const reminder = t(`Време е за контролен преглед за „${name.bg}“.`, `Your follow-up for ${name.en} is due.`);
    return { issue: "routine", condition: { ...next, care: { stage: "review", due: nextAge + 1 } }, health: normal,
      note: previousOutcome ? t(`${previousOutcome.bg} ${reminder.bg}`, `${previousOutcome.en} ${reminder.en}`) : reminder,
      ...queue(later) };
  }
  if (!previousOutcome) {
    const onset = healthOnset(s, normal, lifeDraw(s.seed, nextAge, 0x544fc181));
    if (onset.condition) {
      const draw = lifeDraw(s.seed, nextAge, 0x1706c821);
      const id = s.stats.joy < 36 && nextAge >= 15 && onset.issue !== "urgent" && draw < .22 ? "stress"
        : nextAge >= 45 && onset.issue !== "urgent" && draw > .86 ? "vision" : onset.condition.id;
      if (!reviews.some(review => review.id === id)) {
        const onsetCase: HealthCareCase = { ...onset.condition, id, care: { stage: "symptoms", due: nextAge + 1 } };
        const symptoms = careProfile(onsetCase).symptoms;
        return { ...onset, condition: onsetCase, ...queue(reviews),
          note: t(`${symptoms.bg}. Отвори „Болница“, за да видиш следващата стъпка.`, `${symptoms.en}. Open Hospital to see the next step.`) };
      }
    }
  }
  return { issue: null, condition: next ?? null, health: normal, note: previousOutcome, ...queue(later) };
}

export function ageHealthCare(s: GameState, active: boolean, died: boolean): HealthYear {
  if (died) return ageHealth(s, active, true);
  const nextAge = s.age + 1;
  const normal = yearlyHealthChange(s, active);
  const condition = healthCareCase(s);
  if (!condition || condition.care.stage === "managed") return startHealthCareCase(s, normal);

  const { stage, due } = condition.care;
  const profile = careProfile(condition);
  const name = conditionLabel(condition);
  if (stage === "recovery") return startHealthCareCase(s, normal + (condition.id === "stress" ? 0 : 6),
    t(`Приключи назначената грижа за „${name.bg}“. Възстановяването е отбелязано в дневника.`,
      `You completed the care plan for ${name.en}. The journal records your recovery.`));
  if (stage === "review" && nextAge >= due) return { issue: "routine", condition: { ...condition, care: { stage: "plan", due: nextAge + 1 } }, health: normal - 3,
    note: t(`Пропусна контролния преглед за „${name.bg}“. В „Болница“ можеш да подновиш грижата.`,
      `You missed the follow-up for ${name.en}. You can restart care in Hospital.`) };
  if (stage === "symptoms" && condition.severity === "routine" && profile.canSettle && nextAge >= due) return startHealthCareCase(s,
    normal + 2, t("Леките симптоми отшумяха и приключи наблюдението за този случай.", "The mild symptoms settled, closing this case."));
  if (condition.severity === "routine" && profile.canEscalate && nextAge > due) return {
    issue: "urgent", condition: { ...condition, severity: "urgent" }, health: normal - 12,
    note: t("Същият здравословен проблем се влоши и вече изисква спешна помощ в играта.",
      "The same health problem worsened and now needs emergency care in the game."),
  };
  const decline = condition.severity === "urgent" ? 9 : ["stress", "vision"].includes(condition.id) ? 0 : 3;
  return { issue: condition.severity, condition, health: normal - decline };
}

export function diagnosisPlan(condition: Omit<HealthCareCase, "care">, age: number): HealthCareCase {
  return { ...condition, severity: "routine", care: { stage: "plan", due: age + 1 } };
}

export function beginCare(condition: HealthCareCase, age: number): HealthCareCase {
  const chronic = conditions[condition.id].chronic;
  return { ...condition, severity: "routine", care: chronic ? { stage: "managed", due: age + 3 } : { stage: "recovery", due: age + 1 } };
}
