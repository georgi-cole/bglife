import { hasSteadyIncome } from "./lifePath.ts";
import { activeContraceptive, conceptionWithProtection, contraceptionNames, type Contraceptive } from "./contraception.ts";
import { conceptionRoll, offerPregnancyCheck } from "./pregnancyTimeline.ts";
import type { GameState, Text } from "./engine.ts";
import { clinicChance, familyRoll, menopauseAge, naturalChance, type ConceptionMethod } from "./fertilityModel.ts";
import { clinicBranch, clinicServiceBlock, clinicTravelCost, fertilityClinics, type FertilityService } from "./fertilityClinics.ts";
import type { ActivityBranch, ActivityResolution, LifeActivityDefinition, PartnerId } from "./lifeActivities.ts";
import { isChild, personAge, personCity, personGender, type ContactId } from "./peopleIdentity.ts";
import { romanticEncounter, type IntimacyChoice } from "./romanticEncounters.ts";
import {
  acceptAdoption, adoptionAges, adoptionSpouse, casualParent, conception, contactParent, familyEvent, familyPlayEnabled, hasAdoptionResources, isExpecting,
  naturalParents, playerParent, updateReproduction, type Parent, type Parents,
} from "./reproduction.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

const expecting = (s: GameState): Text | null => isExpecting(s)
  ? t("Вече очакваш дете.", "You’re already expecting a child.") : null;
const menopauseFor = (s: GameState, person: Parent) => menopauseAge(s.seed, person.id + "." + person.name.bg);
const treated = (s: GameState) => s.lifeSystems.reproduction.treatmentUntil >= s.age;

const modes = {
  protected: { label: t("С предпазване", "Use protection"), description: t("И двамата сте съгласни да използвате презерватив.",
    "You both agree to use a condom.") },
  unprotected: { label: t("Без предпазване", "Without protection"), description: t("И двамата сте съгласни да не използвате презерватив. Действащата контрацепция остава в сила.",
    "You both agree to go without a condom. Any ongoing birth control still applies.") },
  try: { label: t("Опити за бебе", "Try for a baby"), description: t("Уговаряте се да опитате за дете в рамките на един цикъл.",
    "You agree to try for a baby over one cycle.") },
} satisfies Record<IntimacyChoice, { label: Text; description: Text }>;
const intimacy: ActivityBranch = { id: "intimacy", label: t("Интимност", "Intimacy"),
  description: t("Обсъдете какво искате и с какво се чувствате комфортно.", "Talk about what you want and what you’re comfortable with.") };
const ordinaryNight = t("Прекарахте вечерта заедно.", "You spent the evening together.");

function encounterCount(s: GameState, partner: Parent["id"]): number {
  const prefix = partner === "casual" ? "family.casual." : "people." + partner + ".intimacy.";
  return s.usedActions.filter(id => id.startsWith(prefix)).length;
}

function naturalPregnancyCheck(s: GameState, parents: Parents, mode: IntimacyChoice, key: string, cycles = 1) {
  const { mother } = parents;
  const stimulation = mother.id === "player" && treated(s);
  const basis = naturalChance(mother.age, menopauseFor(s, mother), mode === "try" || cycles > 1, stimulation);
  if (basis === 0) return null;
  const method = stimulation ? "stimulated" : "natural";
  const chance = conceptionWithProtection(1 - (1 - basis) ** cycles,
    mother.id === "player" ? activeContraceptive(s) : null, mode === "protected");
  const positive = conceptionRoll(s, mother, chance, key);
  const recoveredThisYear = s.lifeSystems.reproduction.recoveries[mother.id + "." + mother.name.bg]?.age === s.age;
  const falseAlarm = !recoveredThisYear && familyRoll(s.seed, s.age, key + ".suspicion") < (cycles > 1 ? 0.024 : 0.02);
  return positive || falseAlarm ? offerPregnancyCheck(s, parents, method, positive, key) : null;
}

export function backgroundPregnancy(s: GameState): GameState {
  const { partner, bond, stage, relationship } = s.lifeSystems.family;
  if (!familyPlayEnabled(s) || s.finished || s.age < 18 || !partner || s.deceased[partner] || bond < 48
    || !relationship || (stage === "dating" && bond < 60) || isExpecting(s)
    || (s.progressionFrom !== undefined && personCity(s, partner) !== s.city)
    || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.deliveredAt === s.age - 1) return s;
  const partnerParent = contactParent(s, partner);
  if (partnerParent.age < 18) return s;
  const parents = naturalParents(playerParent(s), partnerParent);
  if (!parents) return s;
  const check = naturalPregnancyCheck(s, parents, relationship.usesCondom === false ? "unprotected" : "protected",
    "couple." + partner + "." + relationship.startedAt, 2);
  return check ? familyEvent({ ...s, lifeSystems: check.lifeSystems }, "pregnancy-suspected",
    t("Неочаквана новина", "Unexpected news"), check.result) : s;
}

export function isIntimacyAction(id: string): boolean {
  return /^(family\.casual\.(protected|unprotected)|people\.[^.]+\.intimacy\.(protected|unprotected|try))$/u.test(id);
}

function resolveIntimacy(s: GameState, partner: Parent, mode: IntimacyChoice, encounter?: 1): ActivityResolution {
  const parents = naturalParents(playerParent(s), partner);
  if (familyPlayEnabled(s)) {
    const count = encounterCount(s, partner.id);
    const key = partner.id + ".encounter." + count;
    const check = parents && !isExpecting(s) ? naturalPregnancyCheck(s, parents, mode, key) : null;
    const stats = count === 0 ? { joy: 3 } : {};
    if (!encounter) return { result: ordinaryNight, stats, ...check };

    const story = romanticEncounter(s, partner, mode, count);
    const infection = partner.id === "casual" && mode === "unprotected" && !s.lifeSystems.sexualHealth
      && familyRoll(s.seed, s.age, key + ".sexual-health") < .07;
    const followUp = infection ? t(
      "След време получи съобщение от срещата, че е добре да се изследваш за полово предавана инфекция. Тестът е в „Болница“.",
      "Later, your date messaged to suggest getting tested for a sexually transmitted infection. The test is available in Hospital.",
    ) : null;
    const pregnancy = check?.result ?? (mode === "try"
      ? t("Този път опитът не доведе до бременност.", "This attempt did not result in a pregnancy.") : null);
    const lines = [story, pregnancy, followUp].filter(line => line !== null);
    return {
      result: t(lines.map(line => line.bg).join("\n\n"), lines.map(line => line.en).join("\n\n")),
      stats,
      lifeSystems: infection ? { ...(check?.lifeSystems ?? s.lifeSystems), sexualHealth: "test" } : check?.lifeSystems,
    };
  }
  if (mode === "protected" || !parents || isExpecting(s)) return { result: ordinaryNight, stats: { joy: 3 } };
  const { mother } = parents;
  const stimulation = mother.id === "player" && treated(s);
  const chance = naturalChance(mother.age, menopauseFor(s, mother), mode === "try", stimulation);
  // Each encounter uses an age- and contact-specific draw that survives replay.
  if (familyRoll(s.seed, s.age, partner.id + ".conception") < chance) {
    return { ...conception(s, parents, stimulation ? "stimulated" : "natural"), stats: { joy: 5 } };
  }
  return {
    result: mode === "try" ? t("Този път опитът не доведе до бременност.", "This attempt did not result in a pregnancy.") : ordinaryNight,
    stats: mode === "try" ? {} : { joy: 3 },
  };
}

export function partnerIntimacy(contact: ContactId): LifeActivityDefinition[] {
  if (isChild(contact) || contact === "rumi" || contact === "niki") return [];
  const modesForPartner: IntimacyChoice[] = ["protected", "unprotected", "try"];
  return modesForPartner.map(mode => ({
    id: "people." + contact + ".intimacy." + mode, category: "family", contact, minAge: 18, branch: intimacy, repeatable: true,
    ...modes[mode], result: ordinaryNight,
    visible: s => s.age >= 18 && s.lifeSystems.family.partner === contact && (personAge(s, contact) ?? 0) >= 18
      && (mode !== "try" || personGender(s, contact) !== playerParent(s).gender),
    requires: s => {
      const { family } = s.lifeSystems;
      if (family.bond < (mode === "try" ? 55 : 28)) {
        return t("И двамата трябва да сте готови за тази стъпка. Прекарайте още време заедно.",
          "You both need to feel ready for this step. Spend more time together.");
      }
      if (mode !== "try") return null;
      if (familyPlayEnabled(s) && playerParent(s).gender === "female" && activeContraceptive(s)) {
        return t("Промени метода за контрацепция в „Фертилност“, преди да планираш опити.",
          "Review your birth control in Fertility before trying for a baby.");
      }
      return expecting(s);
    },
    resolve: (s, encounter) => {
      const other = contactParent(s, contact);
      const outcome = resolveIntimacy(s, other, mode, encounter);
      const systems = outcome.lifeSystems ?? s.lifeSystems;
      const gain = familyPlayEnabled(s) && encounterCount(s, contact) > 0 ? 0 : 3;
      return { ...outcome, lifeSystems: { ...systems, family: { ...systems.family, bond: Math.min(100, systems.family.bond + gain) } } };
    },
  }));
}

const casualActivities: LifeActivityDefinition[] = (["protected", "unprotected"] as const).map(mode => ({
  id: "family.casual." + mode, category: "family", minAge: 18, exclusive: "casual-encounter", cost: 2400, repeatable: true,
  label: mode === "protected" ? t("Среща за една вечер · с предпазване", "One-night encounter · use protection")
    : t("Среща за една вечер · без предпазване", "One-night encounter · without protection"),
  description: mode === "protected"
    ? t("Запознай се с друг пълнолетен човек и се уговорете да използвате предпазни средства.", "Meet another adult and agree to use protection.")
    : t("Запознай се с друг пълнолетен човек и се уговорете да продължите без предпазване.", "Meet another adult and agree to go ahead without protection."),
  result: ordinaryNight,
  visible: s => s.age >= 18 && s.lifeSystems.family.stage === "single",
  resolve: (s, encounter) => resolveIntimacy(s, casualParent(s, playerParent(s).gender === "female" ? "male" : "female"), mode, encounter),
}));

export const canAccessFertility = (s: GameState): boolean => s.age >= 18 && s.avatar?.presentation !== "male";
const canManageContraception = (s: GameState) => canAccessFertility(s) && familyPlayEnabled(s);
const contraceptionOptions: { method: Contraceptive; cost: number; description: Text; result: Text }[] = [
  { method: "pill", cost: 3500, description: t("Започни редовен прием за предпазване от бременност.",
      "Start a regular method of birth control."),
    result: t("Започна прием на противозачатъчни таблетки.", "You started taking birth control pills.") },
  { method: "iud", cost: 14000, description: t("Уговори поставяне на медна спирала. В играта действа до десет години.",
      "Arrange a copper IUD fitting. It lasts up to ten years in the game."),
    result: t("Поставиха ти медна спирала.", "You had a copper IUD fitted.") },
  { method: "tubal", cost: 48000, description: t("Връзване на маточните тръби. Решението е трайно, а рискът от бременност остава много малък.",
      "Tubal ligation is a permanent choice. A very small chance of pregnancy remains."),
    result: t("Избра трайна контрацепция чрез връзване на маточните тръби.", "You chose permanent contraception through tubal ligation.") },
];

const contraceptionActivities: LifeActivityDefinition[] = [
  ...contraceptionOptions.map(({ method, cost, description, result }) => ({
    id: "fertility.contraception-" + method, category: "fertility" as const, minAge: 18, beforeChoice: true, cost,
    label: method === "tubal" ? t("Връзване на тръбите", "Tubal ligation") : contraceptionNames[method],
    description, result, repeatable: true,
    visible: (s: GameState) => canManageContraception(s) && activeContraceptive(s) !== "tubal",
    requires: (s: GameState) => clinicRestriction(s) ?? (activeContraceptive(s) === method
      ? t("Вече използваш този метод.", "You’re already using this method.") : null),
    update: (s: GameState) => updateReproduction(s, { contraception: { method, startedAt: s.age } }),
  })),
  {
    id: "fertility.contraception-stop", category: "fertility", minAge: 18, beforeChoice: true, repeatable: true,
    label: t("Спри контрацепцията", "Stop birth control"),
    description: t("Спри приема на таблетките или уговори премахване на спиралата.",
      "Stop taking the pill or arrange to have the IUD removed."),
    result: t("Прекрати текущия метод за контрацепция.", "You stopped your current birth control method."),
    visible: s => canManageContraception(s) && activeContraceptive(s) !== "tubal" && s.lifeSystems.reproduction.contraception !== null,
    requires: clinicRestriction,
    update: s => updateReproduction(s, { contraception: null }),
  },
];

function clinicRestriction(s: GameState): Text | null {
  if (s.lifeSystems.medicalIssue === "urgent") return t("Първо потърси помощ за спешния проблем.", "Get help for the urgent health issue first.");
  return expecting(s);
}

function fertilityClearance(s: GameState, method: ClinicalMethod | "treatment", clinic?: (typeof fertilityClinics)[number]): Text | null {
  const blocked = clinicRestriction(s);
  if (blocked) return blocked;
  if (s.lifeSystems.reproduction.evaluationAt === null) return t("Първо запази консултация.", "Book a fertility consultation first.");
  const contraception = activeContraceptive(s);
  if (contraception === "pill" || contraception === "iud") return t("Първо промени контрацепцията си.", "Review your birth control first.");
  if (contraception === "tubal" && (method === "iui" || method === "treatment")) {
    return t("След тази операция можеш да обсъдиш инвитро с клиниката.", "You can discuss IVF with the clinic after this surgery.");
  }
  if (method === "donor-ivf") {
    if (clinic) return clinicServiceBlock(s, clinic, method);
    if (s.age > 50) return t("Тази клиника приема до 50 г. в играта. Провери друг център.",
      "This clinic accepts up to age 50 in the game. Check another centre.");
    return s.stats.health < 40 ? t("Тази клиника изисква поне 40% здраве в играта.",
      "This clinic requires at least 40% Health in the game.") : null;
  }
  return s.age >= menopauseFor(s, playerParent(s))
    ? t("Процедурата е недостъпна след настъпила менопауза.", "This option is unavailable after menopause.") : null;
}

type ClinicalMethod = Extract<ConceptionMethod, "iui" | "ivf" | "donor-ivf">;
const procedures: { id: ClinicalMethod; cost: number; label: Text; description: Text }[] = [
  { id: "iui", cost: 37_000, label: t("Инсеминация", "Insemination"),
    description: t("Един опит с партньорски или донорски материал според семейното ти положение.",
      "One attempt with partner or donor sperm, depending on your circumstances.") },
  { id: "ivf", cost: 260_000, label: t("Инвитро със собствени яйцеклетки", "IVF with your own eggs"),
    description: t("Един опит за инвитро с трансфер на ембрион.", "One IVF attempt with an embryo transfer.") },
  { id: "donor-ivf", cost: 390_000, label: t("Инвитро с донорски яйцеклетки", "IVF with donor eggs"),
    description: t("Един опит с донорска яйцеклетка след преценка от клиниката.", "One attempt with a donor egg after clinical review.") },
];
function resolveProcedure(s: GameState, method: ClinicalMethod, clinicId?: string): ActivityResolution {
  const mother = playerParent(s);
  const partner = s.lifeSystems.family.partner;
  const father = partner && personGender(s, partner) === "male" && (personAge(s, partner) ?? 0) >= 18
    ? contactParent(s, partner) : null;
  const chance = clinicChance(method, s.age, menopauseFor(s, mother), treated(s));
  const key = "clinic." + method + (clinicId ? "." + clinicId : "");
  if (familyPlayEnabled(s)) return offerPregnancyCheck(s, { mother, father }, method,
    conceptionRoll(s, mother, chance, key), key);
  if (familyRoll(s.seed, s.age, key) < chance) {
    return { ...conception(s, { mother, father }, method), stats: { joy: 6 } };
  }
  return { result: t("Този опит не доведе до бременност. Клиниката предлага да обсъдите следващата стъпка.",
    "This attempt did not result in pregnancy. The clinic suggests a follow-up to discuss the next step."), stats: { joy: -2 } };
}

const fertilityActivities: LifeActivityDefinition[] = [
  {
    id: "fertility.checkup", category: "fertility", minAge: 18, visible: canAccessFertility, cost: 8500,
    label: t("Консултация и изследвания", "Consultation and tests"),
    description: t("Специалист преглежда състоянието ти и обсъжда възможностите за бременност.", "A specialist reviews your health and discusses pregnancy options."),
    result: t("Изследванията са готови. Вече можеш да обсъдиш подходящите процедури с клиниката.",
      "Your tests are complete. You can now discuss suitable procedures with the clinic."),
    requires: s => clinicRestriction(s) ?? (s.lifeSystems.reproduction.evaluationAt !== null
      ? t("Вече имаш проведена консултация.", "You’ve already completed a consultation.") : null),
    update: s => updateReproduction(s, { evaluationAt: s.age }),
  }, {
    id: "fertility.treatment", category: "fertility", minAge: 18, visible: canAccessFertility, cost: 16_000,
    label: t("Лечение на овулацията", "Ovulation treatment"),
    description: t("Проследен курс, който повишава шанса при естествени опити и инсеминация за две игрови години.",
      "A supervised course that boosts natural attempts and insemination for two in-game years."),
    result: t("Започна лечение под наблюдение. То действа тази и следващата година.",
      "You started supervised treatment. It lasts through this year and the next."),
    requires: s => fertilityClearance(s, "treatment") ?? (treated(s) ? t("Лечението още действа.", "The treatment is still active.") : null),
    update: s => updateReproduction(s, { treatmentUntil: s.age + 1 }),
  },
  ...procedures.map(procedure => ({
    ...procedure, id: "fertility." + procedure.id, category: "fertility" as const, minAge: 18,
    visible: canAccessFertility, exclusive: "fertility-cycle",
    result: t("Приключи процедурата.", "You completed the procedure."),
    requires: (s: GameState) => fertilityClearance(s, procedure.id),
    resolve: (s: GameState) => resolveProcedure(s, procedure.id),
  })),
];

const fertilityClinicActivities = fertilityClinics.flatMap(clinic => {
  const branch = clinicBranch(clinic);
  return fertilityActivities.flatMap((original): LifeActivityDefinition[] => {
    const service = original.id.slice("fertility.".length) as FertilityService;
    const cost = clinic.costs[service];
    if (cost === undefined) return [];
    const id = "fertility.clinic." + clinic.id + "." + service;
    const describe = original.description;
    const describeCost = (s: GameState): Text => {
      const description = typeof describe === "function" ? describe(s) : describe;
      const travel = clinicTravelCost(s, clinic);
      if (!travel) return description;
      const text = (travel / 100).toFixed(0);
      return t(description.bg + " В общата цена са включени " + text + " € пътни.",
        description.en + " The total includes €" + text + " for travel.");
    };
    return [{
      ...original, id, branch, description: describeCost, walletDelta: s => -(cost + clinicTravelCost(s, clinic)),
      exclusive: original.exclusive ?? id,
      requires: s => service === "checkup" ? clinicRestriction(s)
        : fertilityClearance(s, service, clinic) ?? (service === "treatment" && treated(s)
          ? t("Лечението още действа.", "The treatment is still active.") : null),
      result: t(clinic.name.bg + " · " + original.result.bg, clinic.name.en + " · " + original.result.en),
      ...(service !== "checkup" && service !== "treatment" && { resolve: (s: GameState) => {
        const outcome = resolveProcedure(s, service, clinic.id);
        return { ...outcome, result: t(clinic.name.bg + " · " + outcome.result.bg, clinic.name.en + " · " + outcome.result.en) };
      } }),
    }];
  });
});

export const canAccessAdoption = (s: GameState): boolean => s.age >= 18;
const adoptionAgeNotice = (s: GameState) => adoptionAges(s, adoptionSpouse(s)).length ? null
  : t("В тази процедура няма дете, с което възрастовата разлика да е между 15 и 50 години.",
    "There is no child in this route with an age gap of 15 to 50 years.");
function adoptionHouseholdChanged(s: GameState): Text | null {
  return s.lifeSystems.reproduction.adoption?.spouse === adoptionSpouse(s) ? null
    : t("Семейното ти положение се промени. Можеш да оттеглиш кандидатурата.", "Your household changed. You can withdraw the application.");
}

const adoptionActions: LifeActivityDefinition[] = [
  {
    id: "adoption.apply", category: "adoption", minAge: 18,
    label: t("Подай заявление", "Submit an application"),
    description: t("Започни процедура в „Социално подпомагане“. Следва социално проучване.", "Apply through Social Assistance. A social assessment follows."),
    result: t("Документите са подадени. Социален работник ще направи проучване през следващата година.",
      "You submitted your documents. A social worker will assess your application next year."),
    visible: s => canAccessAdoption(s) && !s.lifeSystems.reproduction.adoption,
    requires: s => adoptionAgeNotice(s) ?? (!hasSteadyIncome(s) ? t("За кандидатурата ти е нужен постоянен доход или достатъчен резерв за издръжка.",
      "Your application needs steady income or sufficient reserves to cover living and childcare costs.") : null),
    update: s => updateReproduction(s, { adoption: { stage: "review", spouse: adoptionSpouse(s), nextAge: s.age + 1 } }),
  }, {
    id: "adoption.apply-resources", category: "adoption", minAge: 18,
    label: t("Подай заявление", "Submit an application"),
    description: t("В социалното проучване ще се вземат предвид наличните средства, спестяванията и имуществото ти.",
      "The social assessment will consider your available funds, savings and property."),
    result: t("Подаде документи за осиновяване и представи финансовия си резерв за издръжка. Следва социално проучване.",
      "You applied to adopt and presented your financial reserves. A social assessment will follow."),
    visible: s => canAccessAdoption(s) && !s.lifeSystems.reproduction.adoption && hasAdoptionResources(s),
    requires: adoptionAgeNotice,
    update: s => updateReproduction(s, {
      adoption: { stage: "review", spouse: adoptionSpouse(s), nextAge: s.age + 1, resourceReview: true },
    }),
  }, {
    id: "adoption.accept", category: "adoption", minAge: 18, beforeChoice: true, replayOnly: true,
    label: t("Продължи с предложението", "Accept the match"),
    description: t("В рамките на годината следват запознанство, срещи и решение на съда.", "Introductions, visits and a court decision follow within the year."),
    result: t("Осиновяването приключи.", "The adoption is complete."),
    visible: s => s.lifeSystems.reproduction.adoption?.stage === "offer",
    requires: adoptionHouseholdChanged,
    resolve: s => {
      const { adoption } = s.lifeSystems.reproduction;
      return adoption?.stage === "offer" ? acceptAdoption(s, adoption)
        : { result: t("Предложението е изтекло.", "The match is no longer available.") };
    },
  }, {
    id: "adoption.start-placement", category: "adoption", minAge: 18, beforeChoice: true,
    label: t("Продължи с предложението", "Proceed with the match"),
    description: t("Започват опознавателни срещи. Решението на съда ще дойде след края на тази година.",
      "Begin introductions and visits. The placement decision comes at the end of this year."),
    result: t("Уговорихте първите срещи със социалния работник. Детето още не е настанено при теб.",
      "You arranged the first visits with the social worker. The child has not yet joined your household."),
    visible: s => s.lifeSystems.reproduction.adoption?.stage === "offer",
    requires: s => s.lifeSystems.reproduction.adoption?.stage === "offer" ? adoptionHouseholdChanged(s)
      : t("Няма активно предложение.", "There is no active match."),
    update: s => {
      const { adoption } = s.lifeSystems.reproduction;
      return adoption?.stage === "offer" ? updateReproduction(s, {
        adoption: { ...adoption, stage: "placement", nextAge: s.age + 1 },
      }) : s.lifeSystems;
    },
  }, {
    id: "adoption.decline", category: "adoption", minAge: 18, beforeChoice: true,
    label: t("Изчакай друго предложение", "Wait for another match"),
    description: t("Оставаш в регистъра и чакането продължава.", "Stay on the register and continue waiting."),
    result: t("Освободи предложението. Социалните ще се свържат с теб при друга възможност.",
      "You passed on this match. Social services will contact you when another is available."),
    visible: s => s.lifeSystems.reproduction.adoption?.stage === "offer",
    requires: adoptionHouseholdChanged,
    update: s => updateReproduction(s, { adoption: {
      stage: "waiting", spouse: adoptionSpouse(s), nextAge: s.age + 1,
      ...(s.lifeSystems.reproduction.adoption?.resourceReview && { resourceReview: true }),
    } }),
  }, {
    id: "adoption.withdraw", category: "adoption", minAge: 18, beforeChoice: true,
    label: t("Оттегли кандидатурата", "Withdraw the application"),
    description: t("Приключи текущата процедура по осиновяване.", "Close your current adoption application."),
    result: t("Социалният работник отбеляза, че оттегляш кандидатурата.", "The social worker recorded your withdrawal."),
    visible: s => s.lifeSystems.reproduction.adoption !== null,
    update: s => updateReproduction(s, { adoption: null }),
  },
];

export const lifeReproduction = [...casualActivities, ...contraceptionActivities, ...fertilityActivities, ...fertilityClinicActivities, ...adoptionActions];
