import type { GameState, Memory, Text } from "./engine.ts";
import { counselRules, chargeTitle, offenceRules, sentenceFine, sentenceText, yearsText } from "./justiceCatalog.ts";
import {
  custodyTitle, emptyJustice, hasCourtDecision, inCustody, justiceTitle, playableOffences,
  type Charge, type Counsel, type CourtCase, type Investigation, type JusticeState, type Offence, type OfficeCorruptionReport, type Ruling,
} from "./justiceState.ts";
import { recordContactDeath } from "./lifeLoss.ts";
import { applyStats, boundStat, statsChange, type StatDelta } from "./lifeStats.ts";
import { limit, pathRoll } from "./pathActions.ts";
import { pathMoney as euros, pathText as t } from "./pathCatalog.ts";
import { contactReaction } from "./peopleActivities.ts";
import { isKnownPerson, personAge, personCity, personName, personRelationship, storyPeople, type PeopleId } from "./peopleIdentity.ts";
import { hasPendingStoryDecision } from "./story.ts";
import { politicalOfficeDecision } from "./politicalOffice.ts";
import { moduleText } from "./content/modules.ts";

type Target = PeopleId | "stranger";
type JusticeTarget = { id: Target; label: Text };
type JusticeOption = { id: string; label: Text; detail?: Text; blocked?: Text; cost?: number; confirm?: true; targets?: JusticeTarget[] };
type JusticeAction = JusticeOption & { run: (target: Target) => GameState };
type JusticeSection = { title?: Text; actions: JusticeAction[] };
type CaseStage<K extends CourtCase["stage"]> = CourtCase & { stage: K };

const stateOf = (s: GameState) => s.justice ?? emptyJustice;

function closeCase(s: GameState): JusticeState {
  const justice = stateOf(s);
  const [following, ...queued] = justice.queued;
  return { ...justice, case: following ?? null, queued };
}
const bribeCost = euros(250);
const caseRoll = (s: GameState, charge: Charge, key: string) => pathRoll({ seed: s.seed, age: charge.age }, "justice." + charge.id + "." + key);
const used = (s: GameState, prefix: string) => s.usedActions.some(id => id.startsWith("justice." + prefix));
const onceThisYear = t("Вече използва това действие тази година.", "You already used this action this year.");
const insufficient = t("Парите в портфейла не стигат.", "There is not enough money in your wallet.");
const paidBlock = (s: GameState, cost: number) => cost > Math.max(0, s.cash) ? insufficient : undefined;

function writeEvent(s: GameState, id: string, title: Text, body: Text, cashDelta = 0, delta: StatDelta = {}): GameState {
  const stats = applyStats(s.stats, delta);
  const event: Memory = { age: s.age, city: s.city, kind: "event", id: "justice-" + id, title, text: body,
    cashDelta, witnesses: [], statsDelta: statsChange(s.stats, stats) };
  return { ...s, stats, cash: s.cash + cashDelta, history: [...s.history, event] };
}

function contacts(s: GameState, minimumAge: number, local = false): PeopleId[] {
  const children = s.lifeSystems.family.childProfiles.map((_, index) => ("child-" + index) as PeopleId);
  const people = new Set<PeopleId>([...storyPeople, "appMatch", "serviceMatch", ...children,
    ...(s.birthFamily?.relatives.map(relative => relative.id) ?? [])]);
  return [...people].filter(person => !s.deceased[person] && isKnownPerson(s, person)
    && (personAge(s, person) ?? -1) >= minimumAge && (!local || personCity(s, person) === s.city));
}

function targets(s: GameState, people: PeopleId[]): JusticeTarget[] {
  return people.map(id => ({ id, label: personName(s, id) }));
}

function changeRelationship(s: GameState, person: PeopleId, delta: number): GameState {
  const change = contactReaction(s, person, delta);
  const trust = { ...s.trust };
  for (const id of storyPeople) trust[id] = boundStat(trust[id] + (change.trust?.[id] ?? 0));
  return { ...s, trust, lifeSystems: change.lifeSystems ?? s.lifeSystems };
}

function tellLie(s: GameState, person: PeopleId): GameState {
  const name = personName(s, person);
  const exposed = pathRoll(s, "justice.lie." + person) < .57;
  const title = t("Лъжа", "A lie");
  if (!exposed) return writeEvent(s, "lie", title,
    t(name.bg + " повярва на историята ти.", name.en + " believed your story."));
  return writeEvent(changeRelationship(s, person, -16), "lie", title,
    t(name.bg + " разбра истината. Доверието помежду ви спадна.", name.en + " found out the truth. Your relationship lost trust."),
    0, { joy: -3 });
}

function arrest(s: GameState, charge: Charge): GameState {
  const next = { ...s, justice: { ...stateOf(s), case: { ...charge, stage: "arrest" } as const } };
  if (inCustody(s)) return writeEvent(next, "new-charge", t("Допълнително обвинение", "Additional charge"),
    t("Прокуратурата образува ново дело. То минава през отделно решение на съда.",
      "A new criminal case was opened. It will go through a separate hearing."), 0, { joy: -5 });
  return writeEvent(next, "arrest", t("Задържане", "Arrest"),
    t("Полицията те задържа по подозрение за престъпление. Избери как ще продължиш в „Наказателно дело“.",
      "The police took you into custody. Open Criminal case to choose how to proceed."), 0, { joy: -5 });
}

function commitOffence(s: GameState, offence: Offence, target: Target): GameState {
  const { proceeds, immediate, title } = offenceRules[offence];
  const id = s.commands.length;
  const charge: Charge = { id, age: s.age, offence, proceeds,
    evidence: .20 + .75 * pathRoll(s, "justice.evidence." + id) };
  if (offence === "murder" && caseRoll(s, charge, "outcome") > .78) charge.attempted = true;
  let next = s;
  if (offence === "murder" && !charge.attempted && target !== "stranger") next = recordContactDeath(s, target, "homicide");
  const victim = target === "stranger" ? t("непознат човек", "a stranger") : personName(s, target);
  const body = offence === "murder"
    ? charge.attempted ? t(victim.bg + " оцеля.", victim.en + " survived.")
      : t("Нападението завърши със смърт. Жертвата е " + victim.bg + ".", "The attack was fatal. The victim was " + victim.en + ".")
    : t("Получаваш пари от деянието. Може да последва разследване.", "You made money from the offence. An investigation could follow.");
  next = writeEvent(next, "offence-" + offence, charge.attempted ? chargeTitle(charge) : title, body, proceeds,
    offence === "murder" ? { joy: -7 } : {});
  const prior = Math.min(.18, stateOf(s).convictions.length * .06);
  if (caseRoll(s, charge, "arrest") < immediate + prior) return arrest(next, charge);
  const reviewAt = s.age + (caseRoll(s, charge, "wait") < .65 ? 1 : 2);
  return { ...next, justice: { ...stateOf(next), case: { ...charge, stage: "investigation", reviewAt } } };
}

export function reportOfficeCorruption(s: GameState, { id, age, procurement, proceeds }: OfficeCorruptionReport): GameState {
  const justice = stateOf(s);
  const investigation: Investigation = { id, age, proceeds, offence: procurement ? "office-corruption" : "bribery",
    stage: "investigation", reviewAt: s.age + 1, evidence: .62 + pathRoll(s, "justice.office." + id) * .32 };
  const filed = justice.case ? { ...justice, queued: [...justice.queued, investigation] } : { ...justice, case: investigation };
  return writeEvent({ ...s, justice: filed }, "office-investigation", t("Прокурорска проверка", "Prosecutor’s inquiry"),
    t("След разкритията за мандата прокуратурата започна проверка.",
      "Prosecutors opened an inquiry after the revelations about your term in office."));
}

function offerBribe(s: GameState, trial?: CourtCase): GameState {
  const charge: Charge = trial ?? { id: s.commands.length, age: s.age, offence: "bribery", evidence: .89, proceeds: 0 };
  const roll = caseRoll(s, charge, "bribe");
  const accepted = roll < (trial?.offence === "murder" ? .08 : .25);
  const reported = roll >= .55;
  const title = t("Подкуп", "Bribery");
  const next = writeEvent(s, "bribe", title, reported
    ? t("Подкупът беше отказан и беше подаден сигнал.", "The offer was refused and reported.")
    : accepted
      ? trial ? t("Сигналът потъна. Засега обвинение няма.", "The complaint was buried. No charges were filed.")
        : t("Надзирателят ти уреди привилегия за тази година.", "The guard granted you a privilege for the year.")
      : t("Предложението беше отказано.", "The offer was refused."), -bribeCost, accepted && !trial ? { joy: 8 } : {});
  const justice = stateOf(next);
  if (trial) return { ...next, justice: accepted ? closeCase(next)
    : { ...justice, case: { ...charge, stage: "defense", ...(reported && { evidence: Math.max(.80, charge.evidence), bribery: true }) } } };
  if (!reported) return next;
  const custody = justice.custody!;
  return arrest({ ...next, justice: { ...justice, custody: { ...custody, conduct: 0 } } }, charge);
}

function courtRuling(s: GameState, charge: Charge, agreement: boolean): Ruling {
  const rule = offenceRules[charge.offence];
  const youth = charge.age < 18;
  const prior = stateOf(s).convictions.length;
  const fine = rule.fine + (charge.bribery ? offenceRules.bribery.fine : 0);
  if (charge.offence === "murder") return {
    kind: "custody",
    years: (charge.attempted ? 5 : rule.years) + Math.floor(caseRoll(s, charge, "sentence") * 4) + Number(Boolean(charge.bribery)),
    fine,
  };
  if (youth) {
    if (charge.offence === "shoplift" && !prior) return { kind: "youth-measure" };
    if (prior || charge.evidence > .77) return { kind: "custody", years: 1 + Number(prior > 1), fine: 0 };
    return { kind: "probation", years: 1, fine: 0 };
  }
  if (charge.offence === "shoplift" && !prior && !charge.bribery) return { kind: "fine", fine };
  if (agreement) return { kind: "probation", years: 1 + Number(prior > 0), fine: Math.round(fine * .70) };
  const years = rule.years + Math.min(prior, 2) + Number(Boolean(charge.bribery));
  if (!prior && !charge.bribery && !inCustody(s) && charge.evidence < .78)
    return { kind: "suspended", years, term: years + 2, fine };
  return { kind: "custody", years, fine };
}

function hearCase(s: GameState, trial: CaseStage<"hearing">, agreement: boolean): GameState {
  const skill = counselRules[trial.counsel].skill;
  const acquittal = limit(.49 - trial.evidence * .59 + skill - Number(Boolean(trial.bribery)) * .10, .05, .72);
  const ruling: Ruling = !agreement && caseRoll(s, trial, "verdict") < acquittal
    ? { kind: "acquittal" } : courtRuling(s, trial, agreement);
  if (agreement) return finalise(s, trial, ruling, t("Съдът одобри споразумението.", "The court approved the agreement."));
  const next = { ...s, justice: { ...stateOf(s), case: { ...trial, stage: "verdict", ruling } as const } };
  return writeEvent(next, "hearing", t("Решение на съда", "Court ruling"),
    sentenceText(ruling, s.age < 18));
}

function appeal(s: GameState, trial: CaseStage<"verdict">, cost: number): GameState {
  const { ruling } = trial;
  const roll = caseRoll(s, trial, "appeal");
  const chance = limit(.48 - trial.evidence * .45 + counselRules[trial.counsel].skill, .09, .47);
  let result = ruling;
  let message = t("Апелативният съд потвърди решението.", "The appeals court upheld the ruling.");
  if (roll < chance * .36) {
    result = { kind: "acquittal" };
    message = t("Апелативният съд отмени осъждането.", "The appeals court overturned the conviction.");
  } else if (roll < chance && "years" in ruling && ruling.years > 1) {
    result = { ...ruling, years: ruling.years - 1 };
    message = t("Апелативният съд намали срока.", "The appeals court shortened the sentence.");
  } else if (roll < chance && "fine" in ruling && ruling.fine > 0) {
    result = { ...ruling, fine: Math.ceil(ruling.fine * .65) };
    message = t("Апелативният съд намали глобата.", "The appeals court reduced the fine.");
  }
  const paid = cost ? writeEvent(s, "appeal-fee", t("Хонорар за обжалване", "Appeal fee"),
    t("Защитникът подаде жалба.", "Your lawyer filed the appeal."), -cost) : s;
  return finalise(paid, trial, result, message);
}

function leaveWorkAndStudies(s: GameState): GameState {
  const path = s.path;
  const student = path?.university.student;
  const politics = s.premium?.politics;
  return {
    ...s, localJob: null, career: s.retirement ? s.career : "student",
    ...(!path && { enrollment: null }),
    ...(politics && { premium: { ...s.premium, politics: { ...politics, mandate: undefined, executive: undefined,
      assemblyRole: undefined, campaign: undefined, officeOffer: undefined, legacyOffice: undefined,
      mission: undefined, nomination: undefined, cabinetSupport: undefined, cabinetProposal: undefined,
      opposition: undefined, household: undefined, ticketContact: undefined, presidentVacant: undefined } } }),
    ...(path && { path: { ...path, work: { ...path.work, job: null, benefit: null, applications: {}, separation: null },
      university: { ...path.university, student: student ? { ...student, paused: true } : null } } }),
  };
}

function finalise(s: GameState, trial: Charge, ruling: Ruling, message?: Text): GameState {
  const justice = closeCase(s);
  const youth = s.age < 18;
  const title = sentenceText(ruling, youth);
  const convicted = ruling.kind !== "acquittal" && ruling.kind !== "youth-measure";
  const restitution = ruling.kind === "acquittal" ? 0 : trial.proceeds;
  const due = sentenceFine(ruling) + restitution;
  const paid = Math.min(Math.max(0, s.cash), due);
  justice.owed += due - paid;
  if (convicted) justice.convictions = [...justice.convictions, {
    id: trial.id, offence: trial.offence, attempted: trial.attempted, bribery: trial.bribery, at: s.age, youth, ruling,
  }];

  const details = [message];
  if (restitution) details.push(t("Дължиш възстановяване на сумата от деянието.", "You owe restitution for the money taken."));
  if (due > paid) details.push(t("Остатъкът остава като задължение.", "The unpaid balance remains due."));
  let next = s;
  if (ruling.kind === "probation" || ruling.kind === "suspended") {
    const term = ruling.kind === "suspended" ? ruling.term : ruling.years;
    justice.supervision = [...justice.supervision, { kind: ruling.kind, until: s.age + term,
      deferred: ruling.kind === "suspended" ? ruling.years : 0 }];
  } else if (ruling.kind === "custody") {
    const deferred = justice.supervision.reduce((sum, item) => sum + item.deferred, 0);
    const custody = justice.custody ?? { total: 0, served: 0, conduct: 0 };
    justice.custody = { ...custody, total: custody.total + ruling.years + deferred };
    justice.supervision = [];
    if (deferred) details.push(t("Към срока се добави неизтърпяното наказание от предишна присъда.",
      "Unserved time from an earlier sentence was added."));
    if (s.path?.work.job || s.localJob || s.premium?.politics?.mandate || s.premium?.politics?.executive)
      details.push(t("Загуби текущата си работа или мандат.", "You lost your job or term of office."));
    if (s.path?.university.student && !s.path.university.student.paused)
      details.push(t("Следването е прекъснато.", "Your university studies are on hold."));
    next = leaveWorkAndStudies(s);
  }

  const partner = next.lifeSystems.family.partner;
  if (convicted && partner && !next.deceased[partner]) next = changeRelationship(next, partner, ruling.kind === "custody" ? -16 : -6);
  const note = details.filter((detail): detail is Text => Boolean(detail));
  const body = chargeTitle(trial);
  return writeEvent({ ...next, justice }, "ruling", title,
    t([body.bg + ".", ...note.map(detail => detail.bg)].join(" "), [body.en + ".", ...note.map(detail => detail.en)].join(" ")),
    -paid, convicted ? { joy: -8, influence: ruling.kind === "custody" ? -13 : -5 } : { joy: 4 });
}

function prisonVisit(s: GameState, person: PeopleId): GameState {
  const name = personName(s, person);
  const call = personCity(s, person) !== s.city;
  if ((personRelationship(s, person) ?? 0) < 22) return writeEvent(s, "visit-declined", t("Отказано свиждане", "Contact declined"),
    t(name.bg + " отказа да разговаряте.", name.en + " declined to speak with you."), 0, { joy: -3 });
  const next = changeRelationship(withConduct(s, 1), person, 7);
  return writeEvent(next, "visit", call ? t("Разговор по телефона", "Phone call") : t("Свиждане", "Visit"),
    t("Разговорът с " + name.bg + " ти се отрази добре.", "Talking with " + name.en + " lifted your spirits."), 0, { joy: 7 });
}

function withConduct(s: GameState, delta: number): GameState {
  const justice = stateOf(s);
  const custody = justice.custody!;
  return { ...s, justice: { ...justice, custody: { ...custody, conduct: Math.max(0, custody.conduct + delta) } } };
}

function release(s: GameState, early: boolean): GameState {
  const justice = stateOf(s);
  const custody = justice.custody!;
  const remaining = custody.total - custody.served;
  const supervision = early
    ? [...justice.supervision, { kind: "parole" as const, until: s.age + remaining, deferred: remaining }] : justice.supervision;
  return writeEvent({ ...s, justice: { ...justice, custody: null, supervision, releasedAt: s.age } }, "release",
    early ? t("Условно предсрочно освобождаване", "Parole") : t("На свобода", "Released"),
    early ? t("Съдът одобри молбата. Оставаш в изпитателен срок за остатъка от наказанието.",
      "The court granted your request. You are under supervision for the remainder of your sentence.")
      : t("Изтърпя целия срок и се прибра у дома.", "You served the full sentence and went home."), 0, { joy: 9 });
}

function requestParole(s: GameState): GameState {
  const justice = stateOf(s);
  const custody = justice.custody!;
  if (pathRoll(s, "justice.parole." + custody.total) < Math.min(.90, .43 + custody.conduct * .055)) return release(s, true);
  return writeEvent({ ...s, justice: { ...justice, custody: { ...custody, paroleTriedAt: s.age } } }, "parole-denied",
    t("Молбата е отхвърлена", "Parole denied"),
    t("Продължаваш да изтърпяваш присъдата. Можеш да подадеш нова молба догодина.",
      "You will continue serving your sentence. You can apply again next year."));
}

export function settleJusticeYear(s: GameState, payment: number, visited: boolean): GameState {
  if (!s.justice) return s;
  const justice = { ...s.justice, owed: s.justice.owed - payment };
  let next: GameState = { ...s, justice };
  if (s.finished) return next;

  const expired = justice.supervision.filter(item => item.until <= s.age);
  justice.supervision = justice.supervision.filter(item => item.until > s.age);
  for (const item of expired) {
    next = writeEvent(next, "supervision-end-" + item.kind + "-" + item.until, t("Изтекъл срок", "Supervision ended"),
      item.kind === "probation" ? t("Срокът на пробацията изтече.", "You completed probation.")
        : t("Изпитателният срок изтече.", "Your period of supervision ended."));
  }
  const custody = justice.custody;
  if (custody) {
    const partner = s.lifeSystems.family.partner;
    if (partner && !visited && !s.deceased[partner]) next = changeRelationship(next, partner, -3);
    const served = custody.served + 1;
    const updated = { ...next, justice: { ...justice, custody: { ...custody, served } } };
    next = served >= custody.total ? release(updated, false)
      : writeEvent(updated, "prison-year", custodyTitle(s),
      t("Изтърпя още една година. Оставащ срок " + yearsText(custody.total - served).bg,
        "You served another year. Time remaining: " + yearsText(custody.total - served).en + "."),
      0, { joy: visited ? -1 : -5 });
  }

  const trial = justice.case;
  if (trial?.stage === "investigation" && s.age >= trial.reviewAt) {
    const threshold = offenceRules[trial.offence].followUp + Math.min(.15, justice.convictions.length * .05);
    if (caseRoll(s, trial, "follow-up") < threshold) return arrest(next, trial);
    return writeEvent({ ...next, justice: closeCase(next) }, "investigation-end", t("Разследването приключи", "Investigation closed"),
      t("Разследването приключи без обвинение.", "The investigation closed without charges."));
  }
  return next;
}

function courtSection(s: GameState, trial: CourtCase): JusticeSection | undefined {
  switch (trial.stage) {
    case "investigation": return;
    case "arrest": return { title: inCustody(s) ? t("Допълнително обвинение", "Additional charge") : t("Задържане", "Arrest"), actions: [
      { id: "defense", label: t("Поискай адвокат", "Ask for a lawyer"),
        run: () => ({ ...s, justice: { ...stateOf(s), case: { ...trial, stage: "defense" } } }) },
      ...(trial.age >= 18 && trial.offence !== "bribery" && !inCustody(s) ? [{
        id: "bribe-police", label: t("Предложи подкуп", "Offer a bribe"), detail: offenceRules.bribery.detail,
        cost: bribeCost, blocked: paidBlock(s, bribeCost), confirm: true as const, run: () => offerBribe(s, trial),
      }] : []),
    ] };
    case "defense": return { title: t("Избери защитник", "Choose counsel"), actions:
      (Object.keys(counselRules) as Counsel[]).map(id => {
        const { label, detail, cost } = counselRules[id];
        return { id: "counsel." + id, label, detail, cost, blocked: paidBlock(s, cost), run: () => writeEvent(
          { ...s, justice: { ...stateOf(s), case: { ...trial, stage: "hearing", counsel: id } } }, "counsel", label, detail, -cost) };
      }) };
    case "hearing": return { title: t("Съдебно заседание", "Hearing"), actions: [
      { id: "trial", label: t("Оспори обвинението", "Contest the charges"),
        detail: t("Съдът разглежда доказателствата и изслушва защитника ти.", "The court weighs the evidence and hears your lawyer."),
        run: () => hearCase(s, trial, false) },
      ...(trial.age >= 18 && trial.offence !== "murder" && trial.offence !== "bribery" && !trial.bribery ? [{
        id: "agreement", label: t("Приеми споразумение", "Accept a plea agreement"),
        detail: sentenceText(courtRuling(s, trial, true), false), confirm: true as const, run: () => hearCase(s, trial, true),
      }] : []),
    ] };
    case "verdict": {
      const cost = Math.floor(counselRules[trial.counsel].cost * .5);
      return { title: sentenceText(trial.ruling, s.age < 18), actions: [
        { id: "accept", label: trial.ruling.kind === "acquittal" ? t("Приключи делото", "Close the case") : t("Приеми решението", "Accept the ruling"),
          run: () => finalise(s, trial, trial.ruling) },
        ...(trial.ruling.kind !== "acquittal" ? [{
          id: "appeal", label: t("Обжалвай", "Appeal"), cost, blocked: paidBlock(s, cost),
          run: () => appeal(s, trial, cost),
        }] : []),
      ] };
    }
  }
}

function prisonSections(s: GameState): JusticeSection[] {
  const custody = stateOf(s).custody!;
  const minimum = Math.ceil(custody.total * (stateOf(s).convictions.length > 1 ? 2 / 3 : .5));
  const contactTargets = targets(s, contacts(s, 4).filter(id => personRelationship(s, id) !== null));
  return [{ title: t("Всекидневие", "Daily life"), actions: [
    { id: "prison.visit", label: t("Свържи се с близък", "Contact someone close"),
      detail: t("Свиждане с човек от същия град или разговор по телефона.", "Meet someone in the same city or make a phone call."),
      targets: contactTargets,
      blocked: used(s, "prison.visit") ? onceThisYear : !contactTargets.length ? t("Нямаш достъпни близки.", "No contacts are available.") : undefined,
      run: target => prisonVisit(s, target as PeopleId) },
    { id: "prison.study", label: t("Запиши се на курс", "Take a course"), blocked: used(s, "prison.study") ? onceThisYear : undefined,
      run: () => writeEvent(withConduct(s, 2), "prison-study", t("Курс", "Course"),
        t("Напредна с материала. Това се отчита като добро поведение.", "You made progress in class and earned credit for good conduct."), 0, { brains: 3 }) },
    ...(s.age >= 18 ? [{
      id: "prison.work", label: t("Работи в затвора", "Take prison work"), blocked: used(s, "prison.work") ? onceThisYear : undefined,
      run: () => writeEvent(withConduct(s, 2), "prison-work", t("Работа в затвора", "Prison work"),
        t("Помогна в стопанството и получи малко възнаграждение.", "You helped with upkeep and earned a small allowance."), euros(180)),
    }, {
      id: "prison.bribe", label: t("Предложи подкуп на надзирател", "Offer a guard a bribe"),
      detail: t("Залогът е привилегия или ново обвинение.", "It could buy a privilege or lead to another charge."),
      cost: bribeCost, confirm: true as const,
      blocked: used(s, "prison.bribe") ? onceThisYear : paidBlock(s, bribeCost), run: () => offerBribe(s),
    }] : []),
  ] }, { title: t("Изтърпяване на присъдата", "Serving the sentence"), actions: [
    { id: "prison.parole", label: t("Поискай предсрочно освобождаване", "Apply for parole"),
      blocked: custody.served < minimum ? t("Можеш да подадеш молба след " + yearsText(minimum).bg,
        "You can apply after serving " + yearsText(minimum).en + ".")
        : custody.conduct < 4 ? t("Нужно е добро поведение. Курсът и работата помагат.", "You need a stronger conduct record. Courses and work help.")
          : custody.paroleTriedAt === s.age ? onceThisYear : undefined,
      run: () => requestParole(s) },
  ] }];
}

function crimeSections(s: GameState): JusticeSection[] {
  const people = contacts(s, 10, true);
  const lieTargets = targets(s, people.filter(id => personRelationship(s, id) !== null));
  const crimeTargets: JusticeTarget[] = [{ id: "stranger", label: t("Непознат човек", "A stranger") },
    ...targets(s, people.filter(id => (personAge(s, id) ?? 0) >= 18 && !(s.storyRoute && s.age < 26 && storyPeople.some(person => person === id))))];
  const minimum = (age: number) => s.age < age ? t("Достъпно от " + age + " г.", "Available from age " + age + ".") : undefined;
  const offences: JusticeAction[] = playableOffences.map(offence => {
    const rule = offenceRules[offence];
    return { id: "offence." + offence, label: rule.title, detail: rule.detail, confirm: true,
      ...(offence === "murder" && { targets: crimeTargets }),
      blocked: minimum(rule.minAge) ?? (stateOf(s).case
        ? t("Вече има започнало разследване.", "An investigation is already open.")
        : used(s, "offence.") ? onceThisYear : undefined),
      run: target => commitOffence(s, offence, target) };
  });
  return [
    { title: t("Доверие", "Trust"), actions: [
      { id: "lie", label: t("Излъжи познат", "Lie to someone you know"), targets: lieTargets,
        detail: t("Една лъжа може да ти струва доверието на човек от обкръжението ти.", "A lie can cost you the trust of someone you know."),
        blocked: minimum(10) ?? (used(s, "lie") ? onceThisYear : !lieTargets.length
          ? t("Нямаш познати в града.", "You have no contacts in this city.") : undefined),
        run: target => tellLie(s, target as PeopleId) },
    ] },
    { title: t("Имуществени престъпления", "Property offences"), actions: offences.filter(option => option.id !== "offence.murder") },
    { title: t("Престъпления срещу личността", "Offences against a person"), actions: offences.filter(option => option.id === "offence.murder") },
  ];
}

function justiceActions(s: GameState): JusticeSection[] {
  if (s.finished || s.lifespanStart === null) return [];
  const { naming, notice, pregnancy } = s.lifeSystems.reproduction;
  const trial = stateOf(s).case;
  const section = trial && courtSection(s, trial);
  const sections = section ? [section] : inCustody(s) ? prisonSections(s) : crimeSections(s);
  const busy = naming || notice || pregnancy?.gestation || hasPendingStoryDecision(s) || politicalOfficeDecision(s);
  if (!busy) return sections;
  const blocked = t("Първо приключи текущото събитие в дневника.", "Resolve the current event in your journal first.");
  return sections.map(group => ({ ...group, actions: group.actions.map(action => ({ ...action, blocked })) }));
}

export function applyJusticeAction(s: GameState, input: string): GameState {
  const [id, target, extra] = input.split(":");
  if (extra !== undefined) return s;
  const option = justiceActions(s).flatMap(group => group.actions).find(row => row.id === id);
  if (!option || option.blocked || (option.targets ? !option.targets.some(row => row.id === target) : target !== undefined)) return s;
  const next = option.run((target ?? "stranger") as Target);
  return { ...next, usedActions: [...next.usedActions, "justice." + input] };
}

export function justiceView(s: GameState) {
  const { case: trial, custody, supervision, convictions, owed } = stateOf(s);
  const subtitle = trial ? chargeTitle(trial)
    : custody ? t("Остават " + yearsText(custody.total - custody.served).bg,
      yearsText(custody.total - custody.served).en + " remaining") : undefined;
  const status = custody ? t("Изтърпени " + yearsText(custody.served).bg + " от " + yearsText(custody.total).bg,
    "Served " + yearsText(custody.served).en + " of " + yearsText(custody.total).en)
    : trial?.stage === "investigation" ? t(
      "Досъдебно производство. В „Дневник“ ще видиш дали ще бъде повдигнато обвинение.",
      "Pre-trial investigation. The journal will show whether charges are filed.",
    ) : undefined;
  const courtFine = trial?.stage === "verdict" ? sentenceFine(trial.ruling) : 0;
  const evidence = trial?.stage === "hearing" || trial?.stage === "defense"
    ? trial.evidence >= .72 ? t("Обвинението разполага със силни доказателства.", "The prosecution has strong evidence.")
      : trial.evidence < .42 ? t("Доказателствата по делото са ограничени.", "The evidence is limited.")
        : t("По делото има доказателства, които защитата може да оспори.", "There is evidence the defense can challenge.")
    : undefined;
  const receipt = s.history.filter(entry => entry.age === s.age && entry.id.startsWith("justice-")).at(-1);
  const terms = supervision.map(term => ({
    label: term.kind === "probation" ? t("Пробация", "Probation") : term.kind === "suspended"
      ? t("Изпитателен срок", "Suspended-sentence supervision") : t("Условно предсрочно освобождаване", "Parole"),
    remaining: yearsText(term.until - s.age),
  }));
  return {
    title: trial?.stage === "investigation" && !custody ? t("Разследване", "Investigation") : justiceTitle(s),
    subtitle, status, receipt, terms, owed, courtFine, evidence,
    restitution: trial?.stage === "verdict" && trial.ruling.kind !== "acquittal" ? trial.proceeds : 0,
    sections: justiceActions(s).map(group => ({ ...group, actions: group.actions.map(({ run: _run, ...option }) => ({
      ...option,
      label: moduleText("justice", `${option.id}.label`, option.label),
      ...(option.detail && { detail: moduleText("justice", `${option.id}.detail`, option.detail) }),
    })) })),
    convictions: convictions.slice().reverse().map(record => ({
      id: record.id, age: record.at, label: chargeTitle(record), ruling: sentenceText(record.ruling, record.youth),
    })),
  };
}

export function justiceShortcut(s: GameState): Text | undefined {
  if (s.finished) return;
  if (hasCourtDecision(s)) return t("Виж делото", "Open criminal case");
  const custody = s.justice?.custody;
  if (custody) {
    const title = custodyTitle(s), remaining = yearsText(custody.total - custody.served);
    return t(title.bg + " · остават " + remaining.bg, title.en + " · " + remaining.en + " remaining");
  }
  if (s.justice?.supervision.length) return t("Виж срока на наказанието", "View time under supervision");
  if (s.justice?.case?.stage === "investigation") return t("Виж разследването", "View investigation");
}
