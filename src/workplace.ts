
import type { AvatarPresentation } from "./avatar.ts";
import { contactBackground, nextPersonalContact } from "./contactBackground.ts";
import { introduceContact } from "./contactLives.ts";
import type { MatchId } from "./peopleIdentity.ts";
import { currentJobActions, findJob, type EmploymentState } from "./employment.ts";
import type { GameState, Text } from "./engine.ts";
import { onMaternityLeave } from "./maternity.ts";
import { limit, pathRoll, type PathAction, type PathResult } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import { politicalEmploymentBlock } from "./politicalOffice.ts";
import { laterWorkScenarios, promotionScenarios, workScenarios, workTrack, type WorkContactId, type WorkEffect } from "./workplaceContent.ts";
import { moduleText } from "./content/modules.ts";
import { hasWorkSample, workplaceTitle, workGrowthFor, workGrowthTitle, type WorkGrowth } from "./workplaceGrowth.ts";
import { additionalWorkScenarios } from "./workplaceSituations.ts";
import { positionScenarios } from "./workplace/positionScenarios.ts";

export type WorkplaceProgress = {
  bonds: Partial<Record<WorkContactId, number>>;
  social?: Partial<Record<WorkContactId, { metOutsideWork: true; friendId?: MatchId }>>;
  event?: { id: string; age: number; handled?: true };
  growth?: WorkGrowth;
  longRole?: WorkEffect["longRole"];
};
export type WorkImpact = {
  performance: number;
  relationship?: { name: Text; delta: number };
  career?: { label: Text; delta: number }[];
};

const teamMember = (bg: string, en: string, gender: AvatarPresentation) => ({ name: t(bg, en), gender });
const names = [
  teamMember("Анна Василева", "Anna Vasileva", "female"),
  teamMember("Борис Маринов", "Boris Marinov", "male"),
  teamMember("Гергана Димова", "Gergana Dimova", "female"),
  teamMember("Даниел Костов", "Daniel Kostov", "male"),
  teamMember("Елица Тодорова", "Elitsa Todorova", "female"),
  teamMember("Зорница Николова", "Zornitsa Nikolova", "female"),
  teamMember("Ивайло Бояджиев", "Ivaylo Boyadzhiev", "male"),
  teamMember("Калина Георгиева", "Kalina Georgieva", "female"),
  teamMember("Мартин Илиев", "Martin Iliev", "male"),
  teamMember("Надя Петрова", "Nadya Petrova", "female"),
  teamMember("Николай Ангелов", "Nikolay Angelov", "male"),
  teamMember("Ралица Янкова", "Ralitsa Yankova", "female"),
  teamMember("Росен Христов", "Rosen Hristov", "male"),
  teamMember("Симона Михайлова", "Simona Mihaylova", "female"),
  teamMember("Теодор Стоянов", "Teodor Stoyanov", "male"),
];

const contacts = ["boss", "colleague-1", "colleague-2"] as const;
const startingWorkBond = (id: WorkContactId) => id === "boss" ? 55 : 50;

function workplaceContext(s: GameState) {
  if (onMaternityLeave(s) || politicalEmploymentBlock(s)) return null;
  const work = s.path?.work;
  const contract = work?.job;
  const job = contract && findJob(contract.city, contract.job);
  if (!work || !contract || !job) return null;
  const track = workTrack(job);
  const key = ["workplace", contract.city, contract.job, contract.startedAt].join(".");
  const available = [...names];
  const staff = contacts.map(id => {
    const draw = pathRoll({ seed: s.seed, age: contract.startedAt }, key + "." + id);
    const profile = available.splice(Math.floor(draw * available.length), 1)[0];
    const bond = contract.workplace?.bonds[id] ?? startingWorkBond(id);
    const friendId = contract.workplace?.social?.[id]?.friendId;
    const friendWork = friendId ? s.lifeSystems.contacts?.lives[friendId]?.work : undefined;
    const departed = friendId && (s.deceased[friendId] || (friendWork &&
      (friendWork === "retired" || !("contract" in friendWork) || friendWork.contract.id !== contract.job)));
    return { id, ...profile, bond, friendId, departed, role: id === "boss" ? track.boss : track.colleague };
  });
  return { key, work, contract, job, track, staff };
}
type Workplace = NonNullable<ReturnType<typeof workplaceContext>>;

function applyWorkEffect(place: Workplace, effect: WorkEffect, note: Text,
  social?: WorkplaceProgress["social"]): PathResult<EmploymentState> {
  const { work, contract, staff } = place;
  const progress = contract.workplace ?? { bonds: {} };
  const contact = staff.find(person => person.id === effect.contact);
  const bonds = { ...progress.bonds };
  let relationship: WorkImpact["relationship"];
  if (contact && effect.relationship) {
    const next = limit(contact.bond + effect.relationship, 0, 100);
    bonds[contact.id] = next;
    if (next !== contact.bond) relationship = { name: contact.name, delta: next - contact.bond };
  }
  const performance = limit(contract.performance + (effect.performance ?? 0), 0, 100);
  const longRole = effect.longRole ?? progress.longRole;
  const gross = effect.longRole && !progress.longRole ? Math.round(contract.gross * (effect.longRole === "lead" ? 1.09 : 1.05)) : contract.gross;
  return {
    state: { ...work, worked: work.worked || Boolean(effect.performance && effect.performance > 0),
      job: { ...contract, performance, gross, workplace: { ...progress, bonds,
        ...(longRole && { longRole }), ...(social && { social }) } } },
    note, cash: effect.cash, stats: effect.stats,
    workImpact: { performance: performance - contract.performance, ...(relationship && { relationship }) },
  };
}

const handovers = {
  qa: t("Прегледайте тестовете за новата версия", "Compare release checks"),
  software: t("Прегледайте решение заедно", "Review a solution together"),
  health: t("Уточнете дежурствата и предаването на смяната", "Review shifts and handover together"),
  cafe: t("Подгответе се за натоварения час", "Plan for the busy hour"),
  retail: t("Сверете наличностите преди смяната", "Check stock before the next shift"),
  logistics: t("Сверете пратките за следващата смяна", "Check shipments for the next shift"),
  hospitality: t("Уточнете резервациите за утре", "Review tomorrow’s reservations"),
  craft: t("Прегледайте поръчка в ателието", "Review a workshop order"),
  culture: t("Подгответе програмата за посетителите", "Prepare the visitor programme"),
  industry: t("Уточнете задачите по производството", "Review production assignments"),
  office: t("Прегледайте общия отчет", "Review the shared report"),
  service: t("Предайте сложен клиентски случай", "Hand over a tricky customer case"),
} satisfies Record<Workplace["track"]["id"], Text>;

function teamActions(s: GameState, place: Workplace, person: Workplace["staff"][number], used: readonly string[]): PathAction<EmploymentState>[] {
  const { key } = place;
  const id = key + ".person." + person.id;
  const first = { bg: person.name.bg.split(" ")[0], en: person.name.en.split(" ")[0] };
  const action = (suffix: string, label: Text, effect: Pick<WorkEffect, "performance" | "relationship" | "stats">, outcome: Text): PathAction<EmploymentState> => ({
    id: id + "." + suffix, label, ...(suffix !== "own-assignment" && { repeatable: true as const }),
    run: () => applyWorkEffect(place, used.includes(id + "." + suffix) ? {} : { ...effect, contact: person.id }, outcome),
  });
  if (person.id === "boss") return [
    action("feedback", t("Поискай обратна връзка", "Ask for feedback"), { performance: 5, relationship: 6 },
      place.track.id === "service"
        ? t(first.bg + " ме посъветва да казвам на чакащите колко време ще отнеме обслужването и да викам колега, преди да се натрупа опашка.",
          first.en + " suggested telling customers how long the wait will be and calling a colleague before the queue builds up.")
        : t(first.bg + " ме посъветва да уточнявам срока в началото и да казвам навреме, ако нещо бави задачата.",
          first.en + " suggested agreeing on a deadline at the start and speaking up early if anything delays the work.")),
    place.contract.performance >= 72 && person.bond >= 62
      ? action("own-assignment", t("Предложи да водиш задача", "Pitch taking the lead on an assignment"), { performance: 6, relationship: 5, stats: { influence: 2, joy: -1 } },
        t(first.bg + " ми повери задачата. Уточнихме срока и кой от екипа ще помага.",
          first.en + " put me in charge. We agreed on a deadline and who could help."))
      : action("set-priorities", t("Уточни приоритетите за смяната", "Agree on priorities for the shift"), { performance: 3, relationship: 3 },
        t(first.bg + " ми посочи кое е най-спешно. Подредих задачите за смяната.",
          first.en + " pointed out what was most urgent. I planned my shift around it.")),
  ];
  const social = place.contract.workplace?.social;
  const metOutsideWork = social?.[person.id]?.metOutsideWork;
  const socialWith = (friendId?: MatchId): WorkplaceProgress["social"] => ({
    ...social, [person.id]: { metOutsideWork: true, ...(friendId && { friendId }) },
  });
  const friendship: PathAction<EmploymentState>[] = person.friendId ? [] : [{
    id: id + ".befriend", label: t("Сприятели се", "Become friends"),
    blocked: !metOutsideWork
      ? t("Първо се вижте извън работа.", "Spend some time together outside work first.")
      : person.bond < 65 ? t("Сближете се още малко.", "Get to know each other a little better.") : undefined,
    run: () => {
      const match = `match-${nextPersonalContact(s)}` as const;
      const ageOffset = Math.round(pathRoll({ seed: s.seed, age: place.contract.startedAt }, id + ".age") * 20) - 7;
      const age = limit(s.age + ageOffset, 18, 67);
      const city = place.contract.city;
      const interest = t("разходки и срещи с приятели", "walks and catching up with friends");
      const background = contactBackground(s, match, age, person.gender, city, interest);
      const lifeSystems = introduceContact(s, match, {
        name: person.name, gender: person.gender, city, ageOffset: age - s.age,
        source: "coworker", bond: person.bond, background,
      }, { contract: { id: place.contract.job, title: person.role, monthlyGross: place.contract.gross }, since: place.contract.startedAt });
      const result = applyWorkEffect(place, { stats: { joy: 4 } },
        t(`С ${first.bg} си разменихме номерата и се разбрахме да се виждаме и извън работа. Вече сме приятели.`,
          `${first.en} and I swapped numbers and made plans to keep meeting up outside work. We’re friends now.`), socialWith(match));
      return { ...result, lifeSystems };
    },
  }];
  const coffeeCount = used.filter(chosen => chosen === id + ".coffee").length;
  const handover = handovers[place.track.id];
  return [{
    id: id + ".socialize", label: t("Покани на разходка след работа", "Invite them for a walk after work"),
    run: () => applyWorkEffect(place, { contact: person.id, relationship: 10, stats: { joy: 3 } },
      t(`С ${first.bg} се разходихме след работа. Заговорихме се за любими места в града и забравихме за смяната.`,
        `${first.en} and I went for a walk after work. We talked about our favourite places in town and forgot about the shift.`), socialWith(person.friendId)),
  }, ...friendship, {
    id: id + ".coffee", label: t("Пийте кафе в почивката", "Catch up over coffee"), repeatable: true,
    run: () => applyWorkEffect(place, {
      contact: person.id, relationship: [5, 2][coffeeCount] ?? 0, stats: coffeeCount < 2 ? { joy: 2 - coffeeCount } : undefined,
    }, t("В почивката пих кафе с " + first.bg + ".", "I had coffee with " + first.en + " on our break.")),
  }, {
    id: id + ".help", label: t("Помогни със задача", "Help with a task"), repeatable: true,
    run: () => applyWorkEffect(place, used.includes(id + ".help") ? {} : { performance: 4, contact: person.id, relationship: 8 },
      t("Помогнах на " + first.bg + " да приключи навреме.", "I helped " + first.en + " finish on time.")),
  }, person.bond >= 58
    ? action("handover", handover, { performance: 6, relationship: 4, stats: { brains: 1 } },
      t("С " + first.bg + " разпределихме работата. Предадохме задачата навреме и управителят отбеляза добрата координация.",
        first.en + " and I split the work, met the deadline and got positive feedback for coordinating well."))
    : action("get-acquainted", t("Попитай как предпочита да работите", "Ask how they like to work together"), { relationship: 6 },
      t("Попитах " + first.bg + " как да си предаваме задачите. Уточнихме какво да записваме за следващата смяна.",
        "I asked " + first.en + " what a good handover looks like. We agreed on what to leave for the next shift."))];
}

function growthView(s: GameState, place: Workplace) {
  const { work, contract, track, key } = place;
  const details = workGrowthFor(track.id);
  const growth = contract.workplace?.growth;
  const sampleSaved = hasWorkSample(work, place.job);
  const actions: PathAction<EmploymentState>[] = [];
  if (!sampleSaved) actions.push({
    id: key + ".sample",
    label: t("Запази пример за CV", "Save a work sample"),
    blocked: !work.worked && contract.tenure < 12
      ? t("Изпълни работна задача, за да имаш какво да покажеш.", "Complete a work task so you have something to show.") : undefined,
    run: () => ({ state: { ...work, samples: { ...work.samples, [track.id]: true } },
      note: t(`Запази ${details.sample.bg}. Този пример помага при кандидатстване за сродна работа.`,
        `You saved ${details.sample.en}. It helps when you apply for related jobs.`) }),
  });
  const level = growth?.level === 1 ? 2 : 1;
  const months = level === 1 ? 12 : 36;
  const performance = level === 1 ? 70 : 76;
  const permanent = s.age >= 18 && contract.monthsLeft === null;
  const routeOption = (route: WorkGrowth["route"]): PathAction<EmploymentState> => {
    const next = { route, level, startedAt: s.age } satisfies WorkGrowth;
    const specialist = route === "specialist";
    const label = specialist ? (level === 1 ? details.specialist : details.advanced) : (level === 1 ? details.mentor : details.lead);
    const reward = specialist ? (level === 1 ? 12 : 10) : (level === 1 ? 5 : 6);
    const payNote = specialist ? t("По-отговорната работа носи по-висока заплата.", "The new responsibilities come with higher pay.")
      : t("Колегите вече разчитат на теб за обучението.", "Your coworkers now rely on you for training.");
    return {
      id: key + ".growth." + route + "." + level,
      label,
      blocked: contract.tenure < months || contract.performance < performance
        ? t(`Нужни са ${months} месеца на позицията и представяне ${performance}/100.`,
          `Requires ${months} months in the role and ${performance}/100 performance.`)
        : growth?.startedAt === s.age ? t("Следващата стъпка е възможна догодина.", "The next step is available next year.") : undefined,
      run: () => {
        const title = workGrowthTitle(next);
        const result = applyWorkEffect(place, {
          performance: 4, contact: specialist ? "boss" : "colleague-1", relationship: specialist ? 4 : 12,
          stats: specialist ? { brains: 3, joy: -2 } : { influence: 3, joy: 2 },
        }, t(`${title.bg} · ${payNote.bg} Брутната заплата се увеличи с ${reward}%.`,
          `${title.en} · ${payNote.en} Gross pay rose by ${reward}%.`));
        const current = result.state.job!;
        const gross = Math.round(current.gross * (100 + reward) / 100);
        return { ...result, state: { ...result.state,
          job: { ...current, gross, workplace: { ...current.workplace!, growth: next } } },
          decision: { title: label, situation: t(`${place.job.employer.bg} предлага нови отговорности по текущия договор.`,
            `${place.job.employer.en} is offering more responsibility under your current contract.`) } };
      },
    };
  };
  if (permanent && growth?.level !== 2) {
    if (growth) actions.push(routeOption(growth.route));
    else actions.push(routeOption("specialist"), routeOption("mentor"));
  }
  const detail = permanent && !growth
    ? t("Самостоятелните задачи носят повече заплащане. Наставничеството изгражда доверие в екипа.",
      "Independent assignments pay more. Mentoring builds stronger relationships with the team.")
    : sampleSaved ? t("Примерът ти за CV остава с теб при смяна на работа.", "Your work sample stays on your CV when you change jobs.")
      : t(`Можеш да запазиш ${details.sample.bg}.`, `You can keep ${details.sample.en} for your CV.`);
  return { actions, detail };
}

export function workplaceView(s: GameState) {
  const place = workplaceContext(s);
  if (!place) return null;
  const contractActions = currentJobActions(s, place.work);
  const key = `${place.contract.city}.${place.job.id}`;
  const title = moduleText("work", `${key}.title`, place.job.title);
  return {
    ...place,
    title: workplaceTitle({ ...place.job, title }, place.contract),
    employer: moduleText("work", `${key}.employer`, place.job.employer),
    growth: growthView(s, place),
    tasks: place.track.tasks.map((task, i): PathAction<EmploymentState> => ({
      id: place.key + ".task." + i, label: task.label, repeatable: true,
      run: () => applyWorkEffect(place, s.path?.used.includes(place.key + ".task." + i) ? {} : task, task.outcome),
    })),
    team: place.staff.filter(person => !person.departed).map(person => ({
      ...person, actions: [...teamActions(s, place, person, s.path!.used), ...contractActions.filter(action => person.id === "boss" && action.id === "work.raise")],
    })),
    contractActions: contractActions.filter(action => action.id === "work.leave"),
  };
}

function roleScenarios(place: Workplace) {
  return [place.track.scenario, ...additionalWorkScenarios[place.track.id]];
}

function scenarioPool(place: Workplace) {
  const promotion = place.contract.workplace?.growth;
  return [...positionScenarios(place.job.id), ...roleScenarios(place), ...workScenarios, ...Object.values(laterWorkScenarios),
    ...(promotion?.level === 2 ? [promotionScenarios[promotion.route]] : [])];
}

function workAppearances(s: GameState, place: Workplace) {
  const previous = place.contract.workplace?.event;
  const lastShown = new Map<string, number>();
  let latestAge = previous?.age;
  if (previous) lastShown.set(previous.id, previous.age);
  for (const command of s.commands) {
    if ((command.kind !== "year" && command.kind !== "path") || !command.workEvent) continue;
    const age = command.kind === "year" ? command.age + 1 : command.age;
    lastShown.set(command.workEvent, Math.max(lastShown.get(command.workEvent) ?? age, age));
    latestAge = Math.max(latestAge ?? age, age);
  }
  return { lastShown, latestAge };
}

// Older track scenes are shared only where the actual work in their setup fits.
const relatedTrackCases = /^(?:(?:shop|cafe|doctor|nurse)-|(?:sofia|tryavna)-(?:shop|cafe|doctor|nurse)$|sofia-(?:qa|developer|warehouse)$|local-(?:software|warehousing|food|machine|textiles|glass|heritage)$)/;

export function drawWorkEvent(s: GameState): string | undefined {
  const place = workplaceContext(s);
  if (!place || place.contract.tenure < 12 || s.age < 18 || s.finished) return;
  const { lastShown, latestAge } = workAppearances(s, place);
  const gap = latestAge === undefined ? Math.floor(place.contract.tenure / 12) : s.age - latestAge;
  if (latestAge !== undefined && gap < 2) return;
  if (s.progressionFrom !== undefined && place.contract.monthsLeft === null) {
    const opportunities = [[120, laterWorkScenarios.direction], [300, laterWorkScenarios.legacy]] as const;
    for (const [tenure, opportunity] of opportunities) {
      if (place.contract.tenure >= tenure && (lastShown.get(opportunity.id) ?? -1) < place.contract.startedAt) return opportunity.id;
    }
  }
  const promotion = place.contract.workplace?.growth;
  if (promotion?.level === 2 && s.age > promotion.startedAt) {
    const id = promotionScenarios[promotion.route].id;
    if ((lastShown.get(id) ?? -1) <= promotion.startedAt) return id;
  }
  if (gap < 4 && pathRoll(s, "work-event." + place.key) >= .32) return;
  const specific = positionScenarios(place.job.id);
  const related = !specific.length || relatedTrackCases.test(place.job.id);
  const role = related ? [...specific, ...roleScenarios(place)] : specific;
  const draw = pathRoll(s, "work-event-choice." + place.key);
  const newForPosition = specific.filter(item => !lastShown.has(item.id));
  if (newForPosition.length) return newForPosition[Math.floor(draw * newForPosition.length)].id;
  const eligible = role.filter(item => place.contract.tenure >= (item.minTenure ?? 0));
  const newForRole = eligible.filter(item => !lastShown.has(item.id));
  if (newForRole.length) return newForRole[Math.floor(draw * newForRole.length)].id;
  if (place.track.id !== "service") {
    const newGeneral = workScenarios.filter(item => !lastShown.has(item.id));
    if (newGeneral.length) return newGeneral[Math.floor(draw * newGeneral.length)].id;
  }
  const oldest = Math.min(...eligible.map(item => lastShown.get(item.id)!));
  if (s.age - oldest < 12) return;
  const returning = eligible.filter(item => lastShown.get(item.id) === oldest);
  return returning[Math.floor(draw * returning.length)]?.id;
}

function shortContractCases(place: Workplace) {
  return place.contract.tenure === 0 && place.contract.monthsLeft !== null && place.contract.monthsLeft <= 12
    ? positionScenarios(place.job.id) : [];
}

export function drawShortContractEvent(s: GameState): string | undefined {
  const place = workplaceContext(s);
  if (!place) return;
  const { lastShown, latestAge } = workAppearances(s, place);
  if (latestAge !== undefined && s.age - latestAge < 2) return;
  const unseen = shortContractCases(place).filter(item => !lastShown.has(item.id));
  return unseen[Math.floor(pathRoll(s, "short-contract." + place.key) * unseen.length)]?.id;
}

export function queueWorkEvent(s: GameState, id: string, shortContract = false): GameState {
  const place = workplaceContext(s);
  if (!place || s.finished) return s;
  const pool = shortContract ? shortContractCases(place)
    : place.contract.tenure >= 12 && s.age >= 18 ? scenarioPool(place) : [];
  if (!pool.some(item => item.id === id)) return s;
  const progress = place.contract.workplace ?? { bonds: {} };
  if (progress.event && s.age - progress.event.age < 2) return s;
  const path = s.path!;
  return { ...s, path: { ...path, work: { ...place.work,
    job: { ...place.contract, workplace: { ...progress, event: { id, age: s.age } } },
  } } };
}

function decisionFor(s: GameState, place: Workplace) {
  const progress = place.contract.workplace;
  const event = progress?.event;
  if (s.finished || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.notice
    || s.lifeSystems.reproduction.pregnancy?.gestation || !progress || !event || event.handled || event.age !== s.age) return null;
  const scenario = scenarioPool(place).find(item => item.id === event.id);
  if (!scenario) return null;
  const key = place.key + ".event." + scenario.id;
  const dismiss = key + ".dismiss";
  const handled = { ...event, handled: true as const };
  const actions: PathAction<EmploymentState>[] = scenario.choices.map(choice => ({
    id: key + "." + choice.id, label: choice.label,
    run: () => {
      const result = applyWorkEffect(place, choice, choice.outcome);
      const job = result.state.job!;
      return {
        ...result, state: { ...result.state, job: { ...job, workplace: { ...job.workplace!, event: handled } } },
        decision: { title: scenario.title, situation: scenario.situation },
      };
    },
  }));
  actions.push({
    id: dismiss, label: t("Пропусни ситуацията", "Skip this situation"),
    run: () => ({ state: { ...place.work, job: { ...place.contract, workplace: { ...progress, event: handled } } },
      note: t("", ""), silent: true }),
  });
  return {
    actions, dismiss, key, employer: moduleText("work", `${place.contract.city}.${place.job.id}.employer`, place.job.employer),
    title: moduleText("workplace", `${scenario.id}.title`, scenario.title),
    situation: moduleText("workplace", `${scenario.id}.situation`, scenario.situation),
    choices: scenario.choices.map(choice => ({ id: key + "." + choice.id,
      label: moduleText("workplace", `${scenario.id}.${choice.id}.label`, choice.label) })),
  };
}

export function getWorkDecision(s: GameState) {
  if (s.path?.work.job?.workplace?.event?.age !== s.age) return null;
  const place = workplaceContext(s);
  return place && decisionFor(s, place);
}

export function resolveWorkplaceAction(s: GameState, id: string) {
  if (id.includes(".event.")) return getWorkDecision(s)?.actions.find(action => action.id === id);
  const view = workplaceView(s);
  return view && [...view.tasks, ...view.growth.actions, ...view.team.flatMap(person => person.actions)].find(action => action.id === id);
}
