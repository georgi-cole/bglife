import { getRelative, isKin, relativeLabel, relativesOf } from "./birthFamily.ts";
import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { beginCare, careProfile, careProviderLabel, conditionLabel, diagnosisPlan, healthCareCase, type HealthCareCase } from "./lifeHealth.ts";
import { lifeDraw } from "./mortality.ts";
import { childIndex, isChild, isKnownPerson, personAge, personGender, personName, type PeopleId } from "./peopleIdentity.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export const healthCareIds: ReadonlySet<string> = new Set([
  "hospital.gp", "hospital.clinic", "hospital.emergency", "hospital.therapy", "hospital.psychiatrist", "hospital.eyes",
  "hospital.treatment", "hospital.follow-up", "hospital.family-support", "hospital.physical-check",
  "hospital.vision-check", "hospital.dental", "hospital.cardiology", "hospital.endocrinology", "hospital.orthopaedics",
  "hospital.psychology", "hospital.cosmetic", "hospital.relax", "hospital.massage",
  "hospital.sti-test", "hospital.sti-treatment",
]);

function action(id: string, label: Text, description: Text, result: Text,
  rules: Pick<LifeActivityDefinition, "update" | "stats" | "minAge" | "cost" | "repeatable" | "trust"> = {}): LifeActivityDefinition {
  return { id: "hospital." + id, category: "hospital", medicalCare: true, beforeChoice: true, label, description, result, ...rules };
}

export function sexualHealthFollowUp(life: GameState) {
  const stage = life.lifeSystems.sexualHealth;
  if (!stage || life.finished || life.lifeSystems.medicalIssue === "urgent") return;
  return stage === "test" ? {
    title: t("Тест за полово предавана инфекция", "Sexual health test"),
    detail: t("Можеш да се изследваш в „Болница“.", "You can get tested in Hospital."),
  } : {
    title: t("Лечение на инфекцията", "Treatment for the infection"),
    detail: t("Резултатът е положителен. Планът за лечение е в „Болница“.", "The result is positive. Your care plan is available in Hospital."),
  };
}

function sexualHealthVisit(life: GameState): LifeActivityDefinition[] {
  const followUp = sexualHealthFollowUp(life);
  if (!followUp) return [];
  const testing = life.lifeSystems.sexualHealth === "test";
  const result = testing
    ? t("Изследването установи полово предавана инфекция. В „Болница“ вече можеш да започнеш назначеното лечение.",
      "The test found a sexually transmitted infection. You can now start the recommended treatment in Hospital.")
    : t("Лечението приключи и контролният тест е отрицателен.", "You completed treatment and the follow-up test came back negative.");
  return [action(testing ? "sti-test" : "sti-treatment", followUp.title, followUp.detail, result, {
    minAge: 18, repeatable: true,
    update: current => ({ ...current.lifeSystems, sexualHealth: testing ? "treatment" : undefined }),
  })];
}

const cardiology = t("Кардиолог", "Cardiologist");
const endocrinology = t("Ендокринолог", "Endocrinologist");
const orthopaedics = t("Ортопед", "Orthopaedic specialist");
const specialistFor: Partial<Record<HealthCareCase["id"], { id: string; label: Text }>> = {
  pressure: { id: "cardiology", label: cardiology },
  heart: { id: "cardiology", label: cardiology },
  diabetes: { id: "endocrinology", label: endocrinology },
  fall: { id: "orthopaedics", label: orthopaedics },
  collision: { id: "orthopaedics", label: orthopaedics },
};
const routineSpecialty: Partial<Record<HealthCareCase["id"], string>> = { vision: "vision-check", stress: "psychology" };

export function healthCaseActions(life: GameState): LifeActivityDefinition[] {
  const condition = healthCareCase(life);
  if (!condition) return [];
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
    { update: update(diagnosisPlan(condition, life.age)), stats: { health: 9, joy: -3 } })];

  switch (condition.care.stage) {
    case "symptoms": {
      const assess = (id: string, label: Text) => action(id, label,
        t("Прегледът установява причината за тези симптоми и показва следващата стъпка.",
          "The assessment identifies the cause of these symptoms and opens the next step."),
        t(`Прегледът установи „${name.bg}“. В „Болница“ вече има план за грижа.`,
          `The assessment identified ${name.en}. The care plan is available in Hospital.`),
        { update: update(diagnosisPlan(condition, life.age)) });
      const specialist = specialistFor[condition.id];
      return [assess(profile.provider, careProviderLabel[profile.provider]), ...(specialist ? [assess(specialist.id, specialist.label)] : [])];
    }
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
        { update: update(next), stats: condition.id === "stress" ? { joy: 5 } : { health: 4 } })];
    }
    default: return [];
  }
}

const routineCheckup = action("clinic", t("Профилактичен преглед", "Routine checkup"),
  t("Можеш да обсъдиш общото си състояние с лекар.", "Discuss your general health with the doctor."),
  t("Обсъди общото си състояние. Не беше нужен план за лечение.", "You discussed your general health and left without a treatment plan."));

function screening(life: GameState, id: string, label: Text, description: Text, clear: Text,
  age: number, cost: number, finding: { id: HealthCareCase["id"]; chance: number; stream: number } | null = null) {
  const discovered = finding && life.age >= age && !healthCareCase(life)
    && !life.lifeSystems.healthFollowUps?.some(review => review.id === finding.id)
    && lifeDraw(life.seed, life.age, finding.stream) < finding.chance;
  const rules = { minAge: age, cost, repeatable: true } as const;
  if (!discovered) return action(id, label, description, clear, rules);
  const condition = diagnosisPlan({ id: finding.id, since: life.age, severity: "routine" }, life.age);
  const name = conditionLabel(condition);
  return action(id, label, description,
    t(`При прегледа установиха „${name.bg}“. В здравния картон вече има план за грижа.`,
      `The screening identified ${name.en}. Your health record now has a care plan.`),
    { ...rules, update: current => ({ ...current.lifeSystems, healthCondition: condition, medicalIssue: "routine" }) });
}

function supportContact(life: GameState): PeopleId | undefined {
  const isAvailable = (id: PeopleId) => !life.deceased[id] && (personAge(life, id) ?? 0) >= 16;
  const partner = life.lifeSystems.family.partner;
  if (partner && isAvailable(partner)) return partner;
  const family = relativesOf(life).filter(person => isAvailable(person.id)
    && person.role !== "contact-partner" && person.role !== "contact-child");
  return (family.find(person => person.role === "grandmother") ?? family.find(person => person.household) ?? family[0])?.id
    ?? life.lifeSystems.family.childProfiles.map((_, index) => `child-${index}` as const).find(isAvailable)
    ?? (["friend", "mentor"] as const).find(id => isKnownPerson(life, id) && isAvailable(id));
}

function supportCall(life: GameState): LifeActivityDefinition | undefined {
  const contact = supportContact(life);
  if (!contact) return;
  const id = "family-support";
  const firstCall = !life.usedActions.includes("hospital." + id);
  const relative = isKin(contact) && getRelative(life, contact);
  const name = personName(life, contact);
  const male = personGender(life, contact) === "male";
  const isPartner = contact === life.lifeSystems.family.partner;
  const role = relative ? relativeLabel(relative)
    : isPartner ? male ? t("Партньор", "Partner") : t("Партньорка", "Partner")
    : isChild(contact) ? male ? t("Син", "Son") : t("Дъщеря", "Daughter")
    : contact === "friend" ? t("Приятелка", "Friend") : t("Наставник", "Mentor");
  const named = t(`${name.bg} (${role.bg.toLocaleLowerCase("bg")})`, `${name.en} (${role.en.toLowerCase()})`);
  const improveBond = (current: GameState) => {
    const systems = current.lifeSystems;
    if (relative) {
      const bond = systems.kinBonds?.[relative.id] ?? relative.bond;
      return { ...systems, kinBonds: { ...systems.kinBonds, [relative.id]: Math.min(100, bond + 4) } };
    }
    if (isPartner) return { ...systems, family: { ...systems.family, bond: Math.min(100, systems.family.bond + 4) } };
    if (!isChild(contact)) return systems;
    const childProfiles = systems.family.childProfiles.map((child, index) =>
      index === childIndex(contact) ? { ...child, bond: Math.min(100, child.bond + 4) } : child);
    return { ...systems, family: { ...systems.family, childProfiles } };
  };
  return action(id, t("Обади се на близък", "Call someone close"),
    t(`Обади се на ${named.bg}, за да поговорите.`, `Call ${named.en} to talk.`),
    firstCall ? t(`${named.bg} те изслуша. Уговорихте се да се чуете пак.`, `${named.en} heard you out. You agreed to talk again.`)
      : t(`Пак се чу с ${named.bg}. Разказахте си как е минал денят ви.`, `You checked in with ${named.en} again. You caught up on each other’s day.`),
    {
      minAge: 7, repeatable: true, stats: firstCall ? { joy: 7 } : undefined,
      update: firstCall ? improveBond : undefined,
      trust: firstCall && !isPartner && (contact === "friend" || contact === "mentor") ? { [contact]: 4 } : undefined,
    });
}

export function healthCareActivities(life: GameState): LifeActivityDefinition[] {
  const condition = healthCareCase(life);
  const currentCase = healthCaseActions(life);
  const call = supportCall(life);
  const support = call ? [call] : [];
  if (condition?.severity === "urgent") return [...currentCase, ...support];

  const gp = action("gp", t("Обади се на личния лекар", "Call your GP"),
    t("Обсъди състоянието си и избери къде да отидеш на преглед.", "Discuss how you are feeling and where to go for an appointment."),
    currentCase.length
      ? t("Обсъдихте оплакванията ти. Следващата стъпка е при текущия случай в „Болница“.",
        "You discussed your symptoms. Your next step is listed with the active case in Hospital.")
      : t("Уговорихте кога да минеш на преглед. Можеш да го отвориш от „Личен лекар и профилактика“.",
        "You arranged a checkup. You can open it under Primary care and screening."),
    { minAge: 7, repeatable: true });

  const general = condition ? action("physical-check", t("Общ преглед", "General checkup"),
    t("Направи общ преглед по време на проследяването.", "Have a routine checkup while your case is being monitored."),
    t("Лекарят прегледа здравния ти картон. Уговореното проследяване продължава по график.",
      "The doctor reviewed your record. Your current care continues on schedule."), { repeatable: true })
    : routineCheckup;
  const caseSpecialty = condition && (specialistFor[condition.id]?.id ?? routineSpecialty[condition.id]);
  const appointments = [
    screening(life, "vision-check", t("Профилактичен очен преглед", "Routine eye exam"),
      t("Провери зрението си в очния кабинет.", "Have your vision checked at the eye clinic."),
      t("Офталмологът не установи промяна, която изисква грижа.", "The eye exam found no change requiring care."),
      7, 2_500, { id: "vision", chance: 0.045, stream: 0x25ec639b }),
    screening(life, "dental", t("Стоматологичен преглед", "Dental checkup"),
      t("Посети стоматолог за профилактика.", "Go to the dentist for a routine exam."),
      t("Стоматологът провери зъбите ти. Не планирахте допълнителна процедура.", "The dentist checked your teeth. No procedure was scheduled."),
      7, 2_000),
    screening(life, "cardiology", cardiology,
      t("Запази час за профилактична консултация.", "Book a preventive cardiology consultation."),
      t("Кардиологът не назначи допълнително проследяване.", "The cardiologist did not schedule further monitoring."),
      18, 3_800, { id: "pressure", chance: life.age >= 40 ? 0.08 : 0.02, stream: 0x7d9d131b }),
    screening(life, "endocrinology", endocrinology,
      t("Обсъди общото си състояние със специалист.", "Discuss your general health with a specialist."),
      t("Ендокринологът не назначи лечение.", "The endocrinologist did not recommend treatment."),
      18, 3_600, { id: "diabetes", chance: life.age >= 50 ? 0.06 : 0.01, stream: 0xc633a80f }),
    screening(life, "orthopaedics", orthopaedics,
      t("Обсъди подвижността и физическото натоварване със специалист.", "Discuss mobility and physical activity with a specialist."),
      t("Ортопедът не установи причина за лечение.", "The specialist found no reason to start treatment."),
      12, 3_000),
    screening(life, "psychology", t("Психолог", "Psychologist"),
      t("Отдели време за разговор за настроение, навици или стрес.", "Make time to talk about mood, habits or stress."),
      t("Обсъдихте кое ти отнема сили напоследък и какво искаш да промениш.", "You talked about what has been tiring you lately and what you want to change."),
      12, 2_800),
    screening(life, "psychiatrist", t("Психиатър", "Psychiatrist"),
      t("Запази час за консултация за психично здраве.", "Book a mental-health consultation."),
      t("Поговорихте как се чувстваш. Не се наложи да започваш лечение.", "You talked about how you have been feeling. No treatment was needed."),
      16, 4_200),
  ].filter(option => !currentCase.length || option.id !== "hospital." + caseSpecialty);

  const relaxation = action("relax", t("Занимание за отпускане", "Guided relaxation"),
    t("Отдели спокойно време за разтоварване.", "Take some quiet time to unwind."),
    t("Дойде ти добре да намалиш темпото за малко.", "It felt good to slow down for a while."),
    { minAge: 12, repeatable: true, stats: life.usedActions.includes("hospital.relax") ? undefined : { joy: 2 } });
  const massage = action("massage", t("Масаж за отпускане", "Relaxation massage"),
    t("Запази час за почивка и отпускане.", "Book a session to unwind."),
    t("След посещението си остави свободен час за почивка.", "You kept the hour after the appointment free to rest."),
    { minAge: 18, cost: 2_400, repeatable: true, stats: life.usedActions.includes("hospital.massage") ? undefined : { joy: 2 } });
  const cosmetic = action("cosmetic", t("Консултация с пластичен хирург", "Consult a plastic surgeon"),
    t("Обсъди очакванията, цените и възстановяването преди да избереш процедура.", "Discuss expectations, prices and recovery before choosing a procedure."),
    t("Обсъдихте възможностите и възстановяването. Можеш да разгледаш процедурите в „Естетична клиника“.",
      "You discussed the options and recovery. You can browse procedures in the Aesthetics Clinic."),
    { minAge: 18, cost: 3_500, repeatable: true });

  return [
    ...currentCase, ...sexualHealthVisit(life), ...(currentCase.length ? [] : [general]), ...appointments, gp, ...support, relaxation,
    ...(currentCase.length ? [] : [massage, cosmetic]),
  ];
}
