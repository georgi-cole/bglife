import type { GameState, Memory, Text } from "./engine.ts";
import { justiceRestriction, type OfficeCorruptionReport } from "./justiceState.ts";
import { limit, pathRoll } from "./pathActions.ts";
import { pathMoney, pathText as t } from "./pathCatalog.ts";
import type { CareerDecision } from "./specialCareers.ts";

const cases = {
  bribe: {
    title: t("Плик преди гласуването", "An envelope before the vote"),
    situation: t("Посредник ти предлага лична облага, ако подкрепиш решение в полза на негов клиент.",
      "An intermediary offers you a personal payment for backing a decision that benefits their client."),
    reward: 4000, backing: 4,
  },
  procurement: {
    title: t("Наш човек за поръчката", "A preferred bidder"),
    situation: t("Предприемач иска да наклониш процедурата в полза на фирмата му. Обещава ти пари и публична подкрепа.",
      "A business owner asks you to steer a public contract toward their company. They promise money and public support."),
    reward: 7500, backing: 6,
  },
  pressure: {
    title: t("Подкрепа срещу услуга", "Backing with strings attached"),
    situation: t("Партиен посредник обещава да застане зад следващата ти кандидатура, ако уредиш пост за негов човек.",
      "A party intermediary promises to back your next candidacy if you help their associate land a public position."),
    reward: 0, backing: 12,
  },
} as const;

type CorruptionCase = keyof typeof cases;
type Incident = CorruptionCase | "press" | "scandal";
type Pending = { kind: Incident; age: number };
export type PoliticalOfficeState = {
  from: number;
  visibility: number;
  reputation: number;
  pending?: Pending;
  lastIncident?: Incident;
  accepted?: { kind: CorruptionCase; age: number; reviewId?: number };
};

const choices = {
  accept: t("Приеми предложението", "Accept the offer"),
  refuse: t("Откажи предложението", "Decline the offer"),
  report: t("Откажи и подай сигнал", "Decline and report it"),
  answer: t("Отговори с конкретни факти", "Answer with specific facts"),
  deflect: t("Отклони въпросите", "Deflect the questions"),
  account: t("Поеми отговорност и съдействай", "Take responsibility and cooperate"),
  silence: t("Остави въпросите без отговор", "Leave the questions unanswered"),
} satisfies Record<string, Text>;
type Choice = keyof typeof choices;
type Ratings = { support?: number; integrity?: number; approval?: number; trust?: number };

const officeCopy = t("Друга платена работа е спряна за срока на мандата.",
  "Other paid work is paused for the term in office.");
const pressCopy = {
  title: t("Въпроси от медиите", "Questions from the press"),
  situation: t("Журналисти искат отчет за свършеното. След интервюто ще публикуват проверка на отговорите ти.",
    "Reporters ask what you have accomplished and will fact-check your answers after the interview."),
};
const scandalCopy = {
  title: t("Разследване за конфликт на интереси", "Conflict-of-interest investigation"),
  situation: t("Медиите публикуваха информация за приетата услуга. Искат отговор и документите по случая.",
    "The press reported the favour you accepted. Reporters want a response and the records behind it."),
};
const recognition = (value: number) => limit(value, 0, 100);
const reputation = (value: number) => limit(value, -100, 100);

export function publicOfficeRole(life: GameState, includeIncoming = false) {
  if (life.finished) return;
  const paid = life.premium?.politics;
  const job = life.path?.work.job?.special;
  const legacy = job?.kind === "politics" ? job.office : undefined;
  if (!paid?.legacyOffice || legacy) {
    for (const office of [paid?.executive, paid?.mandate]) {
      if (office && office.until > life.age && (includeIncoming || office.from <= life.age)) return office.role;
    }
  }
  return legacy;
}

export function politicalEmploymentBlock(life: GameState) {
  return life.politicalOffice && publicOfficeRole(life, true) ? officeCopy : undefined;
}

export function startPoliticalOversight(life: GameState): GameState {
  return life.politicalOffice || life.finished || life.lifespanStart === null ? life
    : { ...life, politicalOffice: { from: life.commands.length, visibility: 0, reputation: 0 } };
}

export function politicalMediaSummary(life: GameState) {
  const office = life.politicalOffice;
  if (!office || (!office.visibility && !publicOfficeRole(life))) return;
  const sign = office.reputation > 0 ? "+" : "";
  return t(`Разпознаваемост ${office.visibility}% · Репутация ${sign}${office.reputation}`,
    `Recognition ${office.visibility}% · Reputation ${sign}${office.reputation}`);
}

export function politicalOfficeUpdate(life: GameState, since: number) {
  const pending = politicalOfficeDecision(life);
  if (pending) return { label: t("Решение в дневника", "Decision in the journal"), value: pending.title };
  for (let index = life.history.length - 1; index >= 0; index--) {
    const entry = life.history[index];
    if (entry.age < since) break;
    if (entry.id.startsWith("public-office.") && entry.id !== "public-office.coverage") {
      return { label: t("Последно публично развитие", "Latest public development"), value: entry.text };
    }
  }
}

export function politicalReputationEffect(life: GameState) {
  return (life.politicalOffice?.reputation ?? 0) * .14;
}

function applyRatings(life: GameState, ratings: Ratings): GameState {
  const path = life.path;
  const special = path?.special;
  const premium = life.premium;
  const paid = premium?.politics;
  return {
    ...life,
    ...(path && special && { path: { ...path, special: { ...special, politics: {
      ...special.politics, standing: recognition(special.politics.standing + (ratings.support ?? 0)),
      integrity: recognition(special.politics.integrity + (ratings.integrity ?? 0)),
      approval: recognition(special.politics.approval + (ratings.approval ?? 0)),
    } } } }),
    ...(premium && paid && { premium: { ...premium, politics: {
      ...paid, support: recognition(paid.support + (ratings.support ?? 0)),
      integrity: recognition(paid.integrity + (ratings.integrity ?? 0)),
      approval: recognition(paid.approval + (ratings.approval ?? 0)),
      publicTrust: recognition(paid.publicTrust + (ratings.trust ?? 0)),
    } } }),
  };
}

function copyFor(kind: Incident) {
  return kind === "press" ? pressCopy : kind === "scandal" ? scandalCopy : cases[kind];
}

export function politicalOfficeDecision(life: GameState): CareerDecision | null {
  const pending = life.politicalOffice?.pending;
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  if (!pending || life.finished || justiceRestriction(life) || pending.age !== life.age || naming || notice || pregnancy?.gestation) return null;
  if (pending.kind !== "scandal" && !publicOfficeRole(life)) return null;
  const key = "public-office." + pending.kind;
  const options: Choice[] = pending.kind === "press" ? ["answer", "deflect", "silence"]
    : pending.kind === "scandal" ? ["account", "deflect", "silence"] : ["accept", "refuse", "report"];
  const issue = copyFor(pending.kind);
  const payment = "reward" in issue ? issue.reward : 0;
  const amount = new Intl.NumberFormat("bg-BG").format(payment);
  const situation = payment ? t(issue.situation.bg + " Предлагат ти " + amount + " €.",
    issue.situation.en + " The offer is €" + new Intl.NumberFormat("en-IE").format(payment) + ".") : issue.situation;
  return { key: key + "." + pending.age, title: issue.title, situation, employer: t("Публична длъжност", "Public office"),
    choices: options.map(choice => ({ id: key + "." + choice, label: choices[choice] })) };
}

export function choosePoliticalOfficeDecision(life: GameState, id: string, criminalReview: boolean): GameState {
  const decision = politicalOfficeDecision(life);
  const option = decision?.choices.find(choice => choice.id === id);
  const office = life.politicalOffice;
  const pending = office?.pending;
  if (!decision || !option || !office || !pending) return life;
  const choice = id.split(".").at(-1) as Choice;
  let cash = 0;
  let ratings: Ratings;
  let delta = 0;
  let note: Text;
  let accepted = office.accepted;
  const review = criminalReview && choice === "accept" && (pending.kind === "bribe" || pending.kind === "procurement");
  if (choice === "accept" && pending.kind !== "press" && pending.kind !== "scandal") {
    const offer = cases[pending.kind];
    accepted = { kind: pending.kind, age: life.age, ...(review && { reviewId: life.commands.length }) };
    cash = pathMoney(offer.reward);
    ratings = { support: offer.backing, integrity: -18 };
    delta = -12;
    note = cash ? t("Приех личната облага. Решението ми остави следа, която може да излезе наяве.",
      "I accepted the payment. The decision left a trail that could come to light.")
      : t("Размених услуга срещу политическа подкрепа. Остана следа от уговорката.",
        "I traded a favour for political support. The agreement left a trail.");
  } else if (choice === "report") {
    ratings = { integrity: 12, approval: 4, trust: 5 };
    delta = 8;
    note = t("Отказах и подадох сигнал. Последва проверка по предложението.", "I declined and reported the offer. It was referred for review.");
  } else if (choice === "refuse") {
    ratings = { integrity: 4 };
    delta = 2;
    note = t("Отказах предложението. Решението остана за разглеждане по обичайния ред.", "I declined the offer. The decision went through its usual review.");
  } else if (choice === "answer" || choice === "account") {
    const accountable = choice === "account";
    ratings = { integrity: accountable ? 5 : 2, approval: 5, trust: 5 };
    delta = accountable ? 8 : 6;
    note = accountable ? t("Поех отговорност и предоставих наличните документи. Скандалът остана част от публичния ми запис.",
      "I took responsibility and shared the records. The scandal remained part of my public record.")
      : t("Посочих какво е изпълнено и за какво още няма резултат. Проверката потвърди фактите.",
        "I explained what was done and what was still outstanding. The fact-check supported my account.");
  } else {
    const penalty = choice === "deflect" ? 9 : 6;
    ratings = { approval: -penalty, trust: -penalty };
    delta = -penalty;
    note = choice === "deflect" ? t("Отклоних въпросите. Вечерните новини показаха отговора ми до фактите по случая.",
      "I deflected the questions. The evening news put my answer alongside the known facts.")
      : t("Оставих въпросите без отговор. Материалът излезе без моята позиция.", "I did not reply. The story ran without my response.");
  }
  const nextReputation = reputation(office.reputation + delta);
  const memory: Memory = { age: life.age, city: life.city, kind: "path", id, title: decision.title, text: note, witnesses: [],
    cashDelta: cash, decision: { choice: option.label, situation: decision.situation },
    ...(nextReputation !== office.reputation && { workImpact: { performance: 0,
      career: [{ label: t("Репутация", "Reputation"), delta: nextReputation - office.reputation }] } }) };
  return {
    ...applyRatings(life, ratings), cash: life.cash + cash,
    politicalOffice: { ...office, accepted, pending: undefined, reputation: nextReputation },
    history: [...life.history, memory], commands: [...life.commands, { age: life.age, kind: "path", id, ...(review && { criminalReview: 1 as const }) }],
  };
}

export function advancePoliticalOversight(before: GameState, life: GameState): { life: GameState; report?: OfficeCorruptionReport } {
  const office = life.politicalOffice;
  if (!office || life.finished) return { life };
  const previous = publicOfficeRole(before);
  const current = publicOfficeRole(life);
  if (!previous && !current && !office.accepted && !office.pending) return { life };
  let visibility = office.visibility;
  let standing = office.reputation;
  const history: Memory[] = [];
  function news(id: string, title: Text, note: Text) {
    history.push({ age: life.age, city: life.city, kind: "event", id, title, text: note, witnesses: [], cashDelta: 0 });
  }
  if (previous || current) {
    const local = (previous ?? current) === "council" || (previous ?? current) === "mayor";
    visibility = recognition(visibility + (local ? 5 : 9));
    if (office.pending?.kind === "press" || office.pending?.kind === "scandal") {
      standing = reputation(standing - 6);
      news("public-office.no-comment", pressCopy.title, t("Медиите публикуваха материала без моята позиция.",
        "The press published the story without my response."));
    } else {
      standing = reputation(standing + (standing < 0 ? 1 : 3));
    }
    const report = local ? t("Местните медии следиха решенията и изпълнението на обещанията ми.",
      "Local reporters covered my decisions and checked my promises.") : t("В националните новини проследиха гласуванията и публичните ми изяви.",
      "National news outlets followed my votes and public appearances.");
    news("public-office.coverage", t("Политически обзор", "Political coverage"), report);
  }
  let pending: Pending | undefined;
  let report: OfficeCorruptionReport | undefined;
  let next = life;
  const accepted = office.accepted;
  if (accepted && accepted.age < life.age) {
    const exposed = pathRoll(life, "public-office.investigation." + accepted.kind) < .6 + visibility * .003;
    if (exposed) {
      standing = reputation(standing - 36);
      visibility = recognition(visibility + 10);
      next = applyRatings(next, { support: -18, integrity: -7, approval: -23, trust: -20 });
      pending = { kind: "scandal", age: life.age };
      if (accepted.reviewId !== undefined) report = { id: accepted.reviewId, age: accepted.age,
        procurement: accepted.kind === "procurement", proceeds: pathMoney(cases[accepted.kind].reward) };
      news("public-office.exposed", scandalCopy.title, t("Предишната уговорка излезе наяве. Доверието и подкрепата ми спаднаха.",
        "The previous deal came to light. Trust and political support fell."));
    } else {
      news("public-office.audit", t("Проверка по сигнал", "A review after a complaint"),
        t("Проверка засегна старото решение. Засега резултатът не стана публичен.", "A review reached the previous decision. Its findings remained private for now."));
    }
  }
  if (!pending && current) {
    const pool: Incident[] = current === "council" || current === "mayor"
      ? ["press", "bribe", "procurement"] : ["press", "bribe", "pressure", "procurement"];
    const available = pool.filter(kind => kind !== office.lastIncident);
    const kind = available[Math.floor(pathRoll(life, "public-office.incident." + current) * available.length)];
    pending = { kind, age: life.age };
  }
  return { report, life: { ...next, politicalOffice: { ...office, visibility, reputation: standing, pending,
    lastIncident: pending?.kind ?? office.lastIncident, accepted: accepted && accepted.age >= life.age ? accepted : undefined },
    history: [...next.history, ...history] } };
}
