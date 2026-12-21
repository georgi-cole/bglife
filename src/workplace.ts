
import { currentJobActions, findJob, type EmploymentState } from "./employment.ts";
import type { GameState, Text } from "./engine.ts";
import { onMaternityLeave } from "./maternity.ts";
import { limit, pathRoll, type PathAction, type PathResult } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import { politicalEmploymentBlock } from "./politicalOffice.ts";
import { promotionScenarios, workScenarios, workTrack, type WorkContactId, type WorkEffect } from "./workplaceContent.ts";
import { hasWorkSample, workplaceTitle, workGrowthFor, workGrowthTitle, type WorkGrowth } from "./workplaceGrowth.ts";

export type WorkplaceProgress = {
  bonds: Partial<Record<WorkContactId, number>>;
  event?: { id: string; age: number; handled?: true };
  growth?: WorkGrowth;
};
export type WorkImpact = {
  performance: number;
  relationship?: { name: Text; delta: number };
  career?: { label: Text; delta: number }[];
};

const names = [
  t("Анна Василева", "Anna Vasileva"), t("Борис Маринов", "Boris Marinov"), t("Гергана Димова", "Gergana Dimova"),
  t("Даниел Костов", "Daniel Kostov"), t("Елица Тодорова", "Elitsa Todorova"), t("Зорница Николова", "Zornitsa Nikolova"),
  t("Ивайло Бояджиев", "Ivaylo Boyadzhiev"), t("Калина Георгиева", "Kalina Georgieva"), t("Мартин Илиев", "Martin Iliev"),
  t("Надя Петрова", "Nadya Petrova"), t("Николай Ангелов", "Nikolay Angelov"), t("Ралица Янкова", "Ralitsa Yankova"),
  t("Росен Христов", "Rosen Hristov"), t("Симона Михайлова", "Simona Mihaylova"), t("Теодор Стоянов", "Teodor Stoyanov"),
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
    const name = available.splice(Math.floor(draw * available.length), 1)[0];
    const bond = contract.workplace?.bonds[id] ?? startingWorkBond(id);
    return { id, name, bond, role: id === "boss" ? track.boss : track.colleague };
  });
  return { key, work, contract, job, track, staff };
}
type Workplace = NonNullable<ReturnType<typeof workplaceContext>>;

function applyWorkEffect(place: Workplace, effect: WorkEffect, note: Text): PathResult<EmploymentState> {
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
  return {
    state: { ...work, worked: work.worked || Boolean(effect.performance && effect.performance > 0),
      job: { ...contract, performance, workplace: { ...progress, bonds } } },
    note, cash: effect.cash, stats: effect.stats,
    workImpact: { performance: performance - contract.performance, ...(relationship && { relationship }) },
  };
}

function teamActions(place: Workplace, person: Workplace["staff"][number]): PathAction<EmploymentState>[] {
  const { key } = place;
  const id = key + ".person." + person.id;
  const first = { bg: person.name.bg.split(" ")[0], en: person.name.en.split(" ")[0] };
  if (person.id === "boss") return [{
    id: id + ".feedback", label: t("Поискай обратна връзка", "Ask for feedback"),
    run: () => applyWorkEffect(place, { performance: 5, contact: person.id, relationship: 6 },
      t("Обсъдих с " + first.bg + " какво да подобря в работата си.", "I talked with " + first.en + " about how to improve my work.")),
  }];
  return [{
    id: id + ".coffee", label: t("Пийте кафе в почивката", "Catch up over coffee"),
    run: () => applyWorkEffect(place, { contact: person.id, relationship: 5, stats: { joy: 2 } },
      t("В почивката пих кафе с " + first.bg + ".", "I had coffee with " + first.en + " on our break.")),
  }, {
    id: id + ".help", label: t("Помогни със задача", "Help with a task"),
    run: () => applyWorkEffect(place, { performance: 4, contact: person.id, relationship: 8 },
      t("Помогнах на " + first.bg + " да приключи навреме.", "I helped " + first.en + " finish on time.")),
  }];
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
      note: t(`Запази ${details.sample}. Този пример помага при кандидатстване за сродна работа.`,
        `You saved ${details.sample}. It helps when you apply for related jobs.`) }),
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
      : t(`Можеш да запазиш ${details.sample}.`, `You can keep ${details.sample} for your CV.`);
  return { actions, detail };
}

export function workplaceView(s: GameState) {
  const place = workplaceContext(s);
  if (!place) return null;
  const contractActions = currentJobActions(s, place.work);
  return {
    ...place,
    title: workplaceTitle(place.job, place.contract),
    growth: growthView(s, place),
    tasks: place.track.tasks.map((task, i): PathAction<EmploymentState> => ({
      id: place.key + ".task." + i, label: task.label, run: () => applyWorkEffect(place, task, task.outcome),
    })),
    team: place.staff.map(person => ({
      ...person, actions: [...teamActions(place, person), ...contractActions.filter(action => person.id === "boss" && action.id === "work.raise")],
    })),
    contractActions: contractActions.filter(action => action.id === "work.leave"),
  };
}

function scenarioPool(place: Workplace) {
  const promotion = place.contract.workplace?.growth;
  return [place.track.scenario, ...workScenarios, ...(promotion?.level === 2 ? [promotionScenarios[promotion.route]] : [])];
}

export function drawWorkEvent(s: GameState): string | undefined {
  const place = workplaceContext(s);
  if (!place || place.contract.tenure < 12 || s.age < 18) return;
  const previous = place.contract.workplace?.event;
  const gap = previous ? s.age - previous.age : Math.floor(place.contract.tenure / 12);
  if (previous && gap < 2) return;
  const promotion = place.contract.workplace?.growth;
  if (promotion?.level === 2 && s.age > promotion.startedAt) {
    const id = promotionScenarios[promotion.route].id;
    const seen = s.commands.some(command => command.kind === "year" && command.age >= promotion.startedAt && command.workEvent === id);
    if (!seen) return id;
  }
  if (gap < 4 && pathRoll(s, "work-event." + place.key) >= .32) return;
  if (!previous) return place.track.scenario.id;
  const recent = new Set(s.commands.flatMap(command => command.kind === "year" && command.workEvent
    && command.age + 1 >= place.contract.startedAt && s.age - command.age <= 8 ? [command.workEvent] : []));
  const pool = [place.track.scenario, ...workScenarios].filter(scenario => scenario.id !== previous.id && !recent.has(scenario.id));
  return pool[Math.floor(pathRoll(s, "work-event-choice." + place.key) * pool.length)]?.id;
}

export function queueWorkEvent(s: GameState, id: string): GameState {
  const place = workplaceContext(s);
  if (!place || place.contract.tenure < 12 || s.age < 18 || s.finished || !scenarioPool(place).some(item => item.id === id)) return s;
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
    actions, dismiss, key, title: scenario.title, situation: scenario.situation, employer: place.job.employer,
    choices: scenario.choices.map(choice => ({ id: key + "." + choice.id, label: choice.label })),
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
