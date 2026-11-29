import type { GameState, Text } from "./engine.ts";
import { limit, pathRoll } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import type { PremiumAction, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";

const officeTitles = {
  council: t("Общински съветник", "Municipal councillor"),
  mayor: t("Кмет", "Mayor"),
  deputy: t("Народен представител", "Member of Parliament"),
  vicePresident: t("Вицепрезидент", "Vice President"),
  president: t("Президент", "President"),
  minister: t("Министър", "Minister"),
  premier: t("Министър-председател", "Prime Minister"),
  ambassador: t("Посланик", "Ambassador"),
};
type ElectedRole = "council" | "mayor" | "deputy" | "vicePresident" | "president";
type AppointedRole = "minister" | "premier" | "ambassador";
type AssemblyRole = "committee" | "group" | "deputySpeaker" | "speaker";
type Issue = "education" | "transport" | "economy" | "culture";
type Group = "renewal" | "civic" | "regions" | "social" | "independent";
type Parties = Exclude<Group, "independent">;
type Mandate = { role: ElectedRole; from: number; until: number };
type Appointment = { role: AppointedRole; from: number; until: number };
type Campaign = {
  role: ElectedRole;
  group: Group;
  city: GameState["city"];
  election: number;
  issue: Issue;
  meetings: number;
  funded: number;
  partner?: string;
  runoff?: number;
};
type Parliament = {
  from: number; until: number; group: Group; seats: Record<Group, number>;
  formation?: { groups: Parties[]; contender: number; coalition?: Parties[]; complete: boolean };
};
type Portfolio = "education" | "transport" | "economy" | "culture";

export type PoliticsState = {
  support: number;
  integrity: number;
  approval: number;
  service: number;
  results: number;
  presidentialTerms: number;
  viceTerms: number;
  publicTrust: number;
  usedAge: number;
  used: string[];
  mandate?: Mandate;
  executive?: Appointment;
  parliament?: Parliament;
  assemblyRole?: AssemblyRole;
  agenda?: Issue;
  portfolio?: Portfolio;
  campaign?: Campaign;
  ticket?: string;
  presidentVacant?: true;
  permanentMandateEnd?: number;
  diplomaticRank: number;
  mission?: keyof typeof posts;
  nomination?: { post: keyof typeof posts; age: number };
  returned?: number;
  programs: Issue[];
  challenge?: { id: keyof typeof challenges; age: number };
  lastChallenge?: keyof typeof challenges;
  legacyOffice?: ElectedRole | AppointedRole;
};

const issueTitles: Record<Issue, Text> = {
  education: t("Училища", "Schools"), transport: t("Достъпен транспорт", "Public transport"),
  economy: t("Местен бизнес", "Local business"), culture: t("Култура", "Culture"),
};
const groupTitles: Record<Group, Text> = {
  renewal: t("Обновление", "Renewal"), civic: t("Граждански избор", "Civic Choice"),
  regions: t("Съюз на регионите", "Regional Alliance"), social: t("Социален съвет", "Social Council"),
  independent: t("Независим", "Independent"),
};
const assemblyTitles: Record<AssemblyRole, Text> = {
  committee: t("Председател на комисия", "Committee Chair"),
  group: t("Ръководител на парламентарна група", "Parliamentary Group Leader"),
  deputySpeaker: t("Заместник-председател на НС", "Deputy Speaker"),
  speaker: t("Председател на НС", "Speaker"),
};
const partyIds: Parties[] = ["renewal", "civic", "regions", "social"];
const issues = Object.keys(issueTitles) as Issue[];
const electedRoles: ElectedRole[] = ["council", "mayor", "deputy", "vicePresident", "president"];
const partners = [
  { id: "rada", name: "Рада Колевска", en: "Rada Kolevska", topic: "education" },
  { id: "miro", name: "Мирослав Данов", en: "Miroslav Danov", topic: "transport" },
  { id: "diana", name: "Диана Златарска", en: "Diana Zlatarska", topic: "economy" },
] as const;
const posts = {
  brussels: t("Брюксел", "Brussels"), athens: t("Атина", "Athens"), vienna: t("Виена", "Vienna"),
};
const challenges = {
  district: {
    detail: t("Местна група иска публично изслушване за проект, който забавя транспорта.", "A local group wants a hearing on a project that delays public transport."),
    address: t("Покани засегнатите на изслушване", "Invite those affected to a hearing"),
    defer: t("Отложи до следващо заседание", "Defer to a later sitting"),
  },
  press: {
    detail: t("Журналист иска да види как са оценени обещанията в предизборната програма.", "A journalist asks how campaign promises were evaluated."),
    address: t("Публикувай отчета и обясни пропуските", "Publish the report and explain what fell short"),
    defer: t("Отговори само с общо изявление", "Offer a broad statement"),
  },
  interest: {
    detail: t("Близък човек има интерес по решение, по което предстои да се произнесеш.", "Someone close to you has an interest in an upcoming decision."),
    address: t("Обяви интереса и се отведи", "Disclose the interest and recuse yourself"),
    defer: t("Поискай да отложат решението", "Request that the decision be deferred"),
  },
  coalition: {
    detail: t("Партньор поставя ново условие по общата програма.", "A coalition partner adds a condition to the shared programme."),
    address: t("Предложи писмен компромис", "Propose a written compromise"),
    defer: t("Откажи промяната", "Decline the change"),
  },
  consular: {
    detail: t("Група български граждани в приемащата страна иска съдействие.", "A group of Bulgarian citizens in the host country requests assistance."),
    address: t("Организирай обща консулска среща", "Organize a consular meeting"),
    defer: t("Насочи хората към нарочен приемен ден", "Direct people to a scheduled appointment day"),
  },
};
const pay: Record<ElectedRole | AppointedRole, number> = {
  council: 540_000, mayor: 2_280_000, deputy: 3_120_000, minister: 3_600_000, premier: 4_200_000,
  vicePresident: 3_720_000, president: 4_560_000, ambassador: 3_240_000,
};
const round = (value: number) => Math.round(limit(value, 0, 100));
const label = (prefix: Text, name: Text): Text => t(prefix.bg + name.bg, prefix.en + name.en);
const isPresidency = (role: ElectedRole | undefined) => role === "president" || role === "vicePresident";

function start(life: GameState): PoliticsState {
  const legacy = life.path?.special?.politics;
  const job = life.path?.work.job;
  const oldOffice = job?.special?.kind === "politics" ? job.special.office : undefined;
  const role = oldOffice === "assembly" ? "deputy" : oldOffice;
  const from = job?.startedAt ?? life.age;
  const until = life.age + Math.max(1, Math.ceil((job?.monthsLeft ?? 12) / 12));
  const inherited: Partial<PoliticsState> = role === undefined ? {}
    : role === "premier" ? { legacyOffice: role, executive: { role, from, until } }
    : { legacyOffice: role, mandate: { role, from, until },
      ...(role === "deputy" ? { parliament: newParliament(life, "renewal", from, until, .32) } : {}) };
  return {
    support: Math.max(8, legacy?.standing ?? 0), integrity: legacy?.integrity ?? 65,
    approval: legacy?.approval ?? 50, service: legacy?.service ?? 0,
    results: legacy?.delivered ?? 0, presidentialTerms: legacy?.presidentialTerms ?? 0, viceTerms: 0,
    publicTrust: 52, diplomaticRank: 0, usedAge: life.age, used: [], programs: [],
    ...inherited,
  };
}

function nationwideShare(life: GameState, campaign: Campaign, support: number): number {
  const nationalFit = campaign.issue === preferredIssue(life) ? .035 : 0;
  return limit(.014 + support / 280 + campaign.meetings * .005 + nationalFit
    + pathRoll(life, "premium.politics.share." + campaign.group) * .087, .01, .52);
}

function newParliament(life: GameState, group: Group, from: number, until: number, share: number): Parliament {
  const seats: Record<Group, number> = { renewal: 0, civic: 0, regions: 0, social: 0, independent: 0 };
  const opponents = partyIds.filter(party => party !== group);
  const weights = opponents.map(party => .5 + pathRoll(life, "premium.politics.seats." + party));
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  const remaining = group === "independent" ? 1 : 0;
  const values = opponents.map((party, index) => ({ party, raw: (1 - (remaining ? 0 : share)) * weights[index] / totalWeight }));
  if (group !== "independent") values.push({ party: group, raw: share });
  const qualified = values.filter(party => party.raw >= .04);
  const pool = qualified.reduce((sum, entry) => sum + entry.raw, 0);
  const totals = qualified.map(({ party, raw }) => ({ party, exact: raw / pool * (240 - remaining) }));
  seats.independent = remaining;
  for (const { party, exact } of totals) seats[party] = Math.floor(exact);
  const unallocated = 240 - Object.values(seats).reduce((sum, value) => sum + value, 0);
  totals.sort((a, b) => (b.exact % 1) - (a.exact % 1));
  for (const { party } of totals.slice(0, unallocated)) seats[party]++;
  const ranked = partyIds.filter(party => seats[party] >= 10).sort((a, b) => seats[b] - seats[a]);
  const others = ranked.slice(2);
  const chosenThird = others[Math.floor(pathRoll(life, "premium.politics.third-group") * others.length)];
  const groups = chosenThird ? [...ranked.slice(0, 2), chosenThird] : ranked;
  return { from, until, seats, group, formation: { groups, contender: 0, complete: false } };
}

function preferredIssue(life: GameState): Issue {
  return issues[Math.floor(pathRoll(life, "premium.politics.issue." + life.city) * issues.length)];
}

function electionIn(life: GameState, role: ElectedRole, state: PoliticsState) {
  const cycle = isPresidency(role) ? 5 : 4;
  if (role === "deputy" && state.permanentMandateEnd !== undefined && state.permanentMandateEnd >= life.age) return state.permanentMandateEnd;
  if (role === "deputy" && state.parliament && state.parliament.until >= life.age) return state.parliament.until;
  const phase = isPresidency(role) ? 0 : role === "deputy" ? 2 : 1;
  return life.age + ((phase - life.age % cycle + cycle) % cycle);
}

function eligibility(life: GameState, state: PoliticsState, role: ElectedRole): Text | undefined {
  const age = isPresidency(role) ? 40 : role === "deputy" ? 21 : 18;
  if (life.age < age) return t("Достъпно от " + age + " г.", "Available from age " + age + ".");
  if (role === "president" && state.presidentialTerms >= 2 || role === "vicePresident" && state.viceTerms >= 2)
    return t("Достигна лимита от два мандата на тази длъжност.", "You reached the two-term limit for this office.");
  if (isPresidency(role) && (state.mission || (state.returned !== undefined && life.age - state.returned < 5)))
    return t("Нужни са пет години живот в страната след мисията.", "Five years of residence are required after the posting.");
  if ((role === "council" || role === "mayor") && life.history.some(event => event.age === life.age && event.movedTo))
    return t("След преместване провери отново догодина.", "Check again the year after moving.");
  if (state.executive && state.executive.role !== "ambassador")
    return t("Приключи участието си в кабинета.", "Leave the cabinet before running.");
  if (!isPresidency(role) && isPresidency(state.mandate?.role))
    return t("Първо приключи мандата в президентството.", "End your presidential or vice-presidential term first.");
  return undefined;
}

function currentGroup(state: PoliticsState): Parties | undefined {
  const group = state.parliament?.group;
  return group && group !== "independent" && (state.parliament?.seats[group] ?? 0) >= 10 ? group : undefined;
}

function mediaRecognition(life: GameState) {
  const channel = life.premium?.creator;
  const actor = life.premium?.actor;
  const audience = channel && channel.publishedYears >= 2 ? limit((channel.trust - 50) * .08, -4, 4) : 0;
  const screentime = actor && actor.credits.length >= 3 ? Math.min(3, actor.reputation * .035) : 0;
  return audience + screentime;
}

function resolveElection(life: GameState, state: PoliticsState, campaign: Campaign): { state: PoliticsState; text: Text } {
  const score = state.support * .42 + state.integrity * .19 + state.publicTrust * .07
    + Math.min(20, campaign.meetings * 3) + (campaign.funded ? 5 : 0)
    + (campaign.issue === preferredIssue(life) ? 11 : 0)
    + mediaRecognition(life)
    + pathRoll(life, "premium.politics.vote." + campaign.role) * 23;
  const share = Math.round(limit(score * .83, 2, 88));
  const runoff = campaign.runoff !== undefined;
  const turnout = Math.round(42 + pathRoll(life, "premium.politics.turnout") * 23);
  if (!runoff && (campaign.role === "mayor" || isPresidency(campaign.role)) && share >= 22
    && (share <= 50 || isPresidency(campaign.role) && turnout <= 50)) {
    return {
      state: { ...state, campaign: { ...campaign, runoff: share } },
      text: t("Първи тур: " + share + "% при активност " + turnout + "%. Продължаваш на балотаж.",
        "First round: " + share + "% with " + turnout + "% turnout. You advance to the runoff."),
    };
  }
  const national = nationwideShare(life, campaign, state.support);
  const secondRound = Math.round(limit(share + (pathRoll(life, "premium.politics.runoff") - .29) * 29 + 9, 5, 91));
  const won = campaign.role === "council" ? share >= 24
    : campaign.role === "deputy" ? campaign.group === "independent" ? share >= 31 : national >= .04 && share >= 28
    : runoff ? secondRound > 50 : share > 50 && (!isPresidency(campaign.role) || turnout > 50);
  if (!won) return {
    state: { ...state, campaign: undefined, support: round(state.support + 4), approval: round(state.approval - 2) },
    text: t(campaign.role === "deputy" && campaign.group !== "independent" && national < .04
      ? "Листата не премина националния праг от 4%. Запазваш натрупаната местна подкрепа."
      : "Не спечели този избор. Срещите ти остават като подкрепа за следваща кампания.",
    "You did not win. Your campaign still builds support for a future run."),
  };
  const from = life.age + 1;
  const until = from + (isPresidency(campaign.role) ? 5 : 4);
  return {
    state: { ...state, campaign: undefined, mandate: { role: campaign.role, from, until },
      parliament: campaign.role === "deputy" ? newParliament(life, campaign.group, from, until, national) : undefined,
      assemblyRole: undefined, agenda: campaign.issue, programs: [], approval: round(state.approval + 6),
      presidentialTerms: state.presidentialTerms + Number(campaign.role === "president"),
      viceTerms: state.viceTerms + Number(campaign.role === "vicePresident"),
      ticket: campaign.partner, presidentVacant: undefined, legacyOffice: undefined, permanentMandateEnd: undefined },
    text: label(t("Спечели мандат · ", "Won a term · "), officeTitles[campaign.role]),
  };
}

type Option = PremiumAction & { run: () => PremiumUpdate<PoliticsState> };

function options(life: GameState, state: PoliticsState): Option[] {
  const result: Option[] = [];
  const done = t("Вече избра това тази година.", "Already chosen this year.");
  const ageUsed = state.usedAge === life.age ? state.used : [];
  const add = (id: string, name: Text, patch: PoliticsPatch, outcome: Text = name, disabled?: Text, cashDelta?: number) => {
    result.push({
      id, label: name, disabled: disabled ?? (ageUsed.includes(id) ? done : undefined),
      run: () => ({ state: { ...state, ...patch, usedAge: life.age, used: [...ageUsed, id] }, text: outcome, cashDelta }),
    });
  };
  function choice(id: string, name: Text, run: () => { state: PoliticsState; text: Text }, disabled?: Text) {
    result.push({ id, label: name, disabled: disabled ?? (ageUsed.includes(id) ? done : undefined), run: () => {
      const update = run();
      return { ...update, state: { ...update.state, usedAge: life.age, used: [...ageUsed, id] } };
    } });
  }
  const campaign = state.campaign;
  const mandate = state.mandate;
  const executive = state.executive;
  const parliament = state.parliament;
  const elected = mandate?.role;
  const offersMayProceed = !life.finished && life.age >= 16;
  if (!offersMayProceed) return result;
  add("community", t("Работи по местна кауза", "Work on a local cause"),
    { support: round(state.support + 6), publicTrust: round(state.publicTrust + 2) },
    label(t("Подготви доброволческа инициатива · ", "Organized a local volunteer initiative · "), issueTitles[preferredIssue(life)]));
  if (!campaign && !state.mission && (!mandate || life.age >= mandate.from)) {
    for (const role of electedRoles) add("candidate." + role, label(t("Подготви кандидатура · ", "Prepare candidacy · "), officeTitles[role]),
      { campaign: { role, group: "renewal", city: life.city, issue: preferredIssue(life), meetings: 0, funded: 0,
        election: electionIn(life, role, state) } },
      label(t("Отвори предизборен щаб · ", "Opened a campaign headquarters · "), officeTitles[role]),
      eligibility(life, state, role));
  }
  if (campaign && campaign.runoff === undefined) {
    for (const issue of issues) if (issue !== campaign.issue)
      add("issue." + issue, label(t("Избери тема · ", "Choose issue · "), issueTitles[issue]), { campaign: { ...campaign, issue } });
    for (const group of [...partyIds, "independent"] as const) if (group !== campaign.group)
      add("nominate." + group, label(t("Подкрепа от · ", "Nomination · "), groupTitles[group]), { campaign: { ...campaign, group } });
    if (isPresidency(campaign.role)) for (const partner of partners) if (campaign.partner !== partner.id)
      choice("partner." + partner.id, t("Покани " + partner.name, "Invite " + partner.en), () => {
        const joined = state.support >= 20 || campaign.issue === partner.topic
          || pathRoll(life, "premium.politics.partner." + partner.id) >= .55;
        return {
          state: joined ? { ...state, campaign: { ...campaign, partner: partner.id } } : state,
          text: joined ? t(partner.name + " влезе в кандидатската двойка.", partner.en + " joined the ticket.")
            : t(partner.name + " отказа. Можеш да промениш програмата или да поканиш друг човек.",
              partner.en + " declined. Change the platform or invite someone else."),
        };
      });
    add("canvass", t("Срещни се с избиратели", "Meet voters"),
      { support: round(state.support + 3), campaign: { ...campaign, meetings: Math.min(10, campaign.meetings + 2) } });
    choice("debate", t("Влез в предизборен дебат", "Join an election debate"), () => {
      const success = life.stats.brains * .007 + pathRoll(life, "premium.politics.debate." + campaign.issue) > .66;
      return { state: { ...state, support: round(state.support + (success ? 5 : -2)),
        campaign: { ...campaign, meetings: Math.min(10, campaign.meetings + (success ? 2 : 1)) } },
      text: success ? t("С ясен отговор спечели колебаещи се избиратели.", "A clear answer won over undecided voters.")
        : t("Обещанието ти срещна трудни въпроси. Част от доверието се стопи.", "Tough questions cost you some support.") };
    });
    const cost = campaign.role === "council" || campaign.role === "mayor" ? 30_000 : 150_000;
    if (campaign.funded === 0) add("fund", t("Финансирай и отчети кампанията", "Fund and disclose campaign spending"),
      { campaign: { ...campaign, funded: cost } }, t("Разходът е вписан в отчета на кампанията.", "Spending is recorded in the campaign ledger."),
      life.cash < cost ? t("Нямаш достатъчно пари.", "Not enough cash.") : undefined, -cost);
    if (life.age === campaign.election) {
      choice("vote", t("Премини към изборния ден", "Go to election day"), () => resolveElection(life, state, campaign),
        eligibility(life, state, campaign.role)
        ?? (!mayTakeOffice(life, state) ? t("Приключи несъвместимата работа преди встъпване.", "Leave incompatible employment before taking office.") : undefined)
        ?? (campaign.city !== life.city && (campaign.role === "council" || campaign.role === "mayor")
          ? t("Кандидатурата е за предишната община.", "This candidacy belongs to the previous municipality.") : undefined)
        ?? (isPresidency(campaign.role) && !campaign.partner ? t("Нужна е кандидатска двойка.", "Choose a running mate.") : undefined)
        ?? (campaign.meetings < 2 ? t("Проведи поне две единици предизборна работа.", "Do at least two points of campaign outreach.") : undefined));
    }
  }
  if (campaign?.runoff !== undefined) {
    add("runoff.appeal", t("Потърси подкрепа за балотажа", "Seek runoff endorsements"),
      { support: round(state.support + 5), publicTrust: round(state.publicTrust + 2) });
    choice("runoff.vote", t("Премини към балотажа", "Go to the runoff"), () => resolveElection(life, state, campaign),
      eligibility(life, state, campaign.role) ?? (!mayTakeOffice(life, state)
        ? t("Приключи несъвместимата работа преди встъпване.", "Leave incompatible employment before taking office.") : undefined));
  }
  if (campaign) add("withdraw", t("Оттегли кандидатурата", "Withdraw candidacy"), { campaign: undefined });

  if (mandate && !executive && life.age >= mandate.from) {
    add("resign", t("Подай оставка от избраната длъжност", "Resign from elected office"),
      { mandate: undefined, assemblyRole: undefined, ticket: undefined, presidentVacant: undefined, legacyOffice: undefined },
      undefined, state.legacyOffice ? t("Използвай оставката от основния договор в меню „Работа“.", "Use resignation in the Work menu.") : undefined);
    if (elected === "council" || elected === "mayor")
      for (const issue of issues) if (!state.programs.includes(issue))
        choice("local." + issue, label(t("Проект за общината · ", "Municipal project · "), issueTitles[issue]),
          () => deliverProject(life, state, issue, elected === "mayor" ? 4 : 0));
    if (elected === "deputy" && parliament) assemblyActions(life, state, parliament, add, choice);
    if (elected === "president") {
      add("president.consult", t("Проведи консултации", "Hold consultations"),
        { approval: round(state.approval + 3), publicTrust: round(state.publicTrust + 1) },
        t("Изслуша групите и остави публичен отчет.", "You heard the parliamentary groups and issued a public account."));
      choice("president.return-law", t("Върни закон за ново обсъждане", "Return a law for reconsideration"), () => {
        const seats = 88 + Math.round(pathRoll(life, "premium.politics.override") * 60);
        return { state: { ...state, approval: round(state.approval + (seats >= 121 ? -2 : 4)) },
          text: seats >= 121 ? t("НС прие закона повторно със " + seats + " гласа.", "Parliament repassed the law with " + seats + " votes.")
            : t("Повторното гласуване събра " + seats + " гласа. Законът не бе приет повторно.",
              "The second vote secured " + seats + " votes. The law was not repassed.") };
      });
    }
    if (elected === "vicePresident") {
      add("vice.delegated", t("Разгледай делегирани преписки", "Review delegated cases"),
        { approval: round(state.approval + 3), publicTrust: round(state.publicTrust + 2) },
        t("Разгледа възложени преписки по гражданство и помилване.", "Reviewed delegated citizenship and pardon files."));
      if (state.presidentVacant) add("vice.succeed", t("Встъпи до края на мандата", "Succeed for the remainder of the term"),
        { mandate: { ...mandate, role: "president", from: life.age }, presidentVacant: undefined },
        t("Президентският мандат продължава до първоначалния си край.", "You complete the original presidential term."));
    }
  }
  if (state.challenge?.age === life.age && (executive || mandate)) {
    const challenge = challenges[state.challenge.id];
    add("challenge.address", challenge.address,
      { challenge: undefined, integrity: round(state.integrity + 4), approval: round(state.approval + 3) },
      t("Обясни решението публично и запази доверието.", "You explained your decision in public and protected trust."));
    add("challenge.defer", challenge.defer,
      { challenge: undefined, approval: round(state.approval - 2), support: round(state.support - 1) },
      t("Повече време за решението, но част от подкрепата спада.", "You gained time, but some support fell away."));
  }
  if (executive && life.age >= executive.from) executiveActions(life, state, executive, add, choice);
  if (!campaign && !executive && !mandate) diplomatActions(life, state, add, choice);
  return result;
}

type PoliticsPatch = Partial<PoliticsState>;
type AddOption = (id: string, name: Text, patch: PoliticsPatch, outcome?: Text, disabled?: Text, cashDelta?: number) => void;
type AddChoice = (id: string, name: Text, run: () => { state: PoliticsState; text: Text }, disabled?: Text) => void;

function mayTakeOffice(life: GameState, state: PoliticsState) {
  if (life.path?.work.job?.special?.kind === "politics" && state.legacyOffice) return false;
  return !life.path?.work.job && !life.premium?.actor?.contract;
}

function deliverProject(life: GameState, state: PoliticsState, issue: Issue, leverage: number) {
  const backing = state.approval * .28 + state.support * .19 + state.integrity * .2 + leverage
    + pathRoll(life, "premium.politics.project." + issue) * 44;
  const passed = backing >= 45;
  return {
    state: { ...state, results: state.results + Number(passed), programs: passed ? [...state.programs, issue] : state.programs,
      approval: round(state.approval + (passed ? 6 : -3)) },
    text: label(passed ? t("Проектът е приет · ", "Project approved · ") : t("Предложението отпадна · ", "Proposal was defeated · "), issueTitles[issue]),
  };
}

function assemblyActions(life: GameState, state: PoliticsState, parliament: Parliament, add: AddOption, choice: AddChoice) {
  const group = currentGroup(state);
  const nominationBlock = state.service < 1 || state.support < 27
    ? t("Нужни са година парламентарна работа и 27 подкрепа.", "Requires a year of parliamentary service and 27 support.") : undefined;
  const partyBlock = !group ? t("Нужна е действаща парламентарна група.", "An active parliamentary group is required.") : undefined;
  add("assembly.hearing", t("Изслушай гражданите в комисия", "Hear constituents in committee"),
    { support: round(state.support + 4), publicTrust: round(state.publicTrust + 4) });
  for (const role of Object.keys(assemblyTitles) as AssemblyRole[]) if (state.assemblyRole !== role) {
    const internal = role === "group";
    const requiresGroup = role === "group" || role === "deputySpeaker";
    const seatCount = group ? parliament.seats[group] : 1;
    choice("assembly.role." + role, label(t("Кандидатирай се · ", "Stand for · "), assemblyTitles[role]), () => {
      const yes = internal
        ? Math.min(seatCount, Math.round(seatCount * (.32 + state.support * .004 + pathRoll(life, "premium.politics.group-lead") * .4)))
        : Math.min(240, Math.round(seatCount + (240 - seatCount) * (.20 + state.support * .004
          + pathRoll(life, "premium.politics.chamber-role." + role) * .26)));
      const threshold = internal ? Math.floor(seatCount / 2) + 1 : 121;
      const won = yes >= threshold;
      return { state: { ...state, ...(won ? { assemblyRole: role } : {}), support: round(state.support + (won ? 3 : 1)) },
        text: won ? label(t("Избраха те · ", "You were elected · "), assemblyTitles[role])
          : t("Кандидатурата за съответната длъжност получи " + yes + " от нужните " + threshold + " гласа.",
            "The nomination got " + yes + " of the " + threshold + " votes needed.") };
    }, requiresGroup && partyBlock ? partyBlock : nominationBlock);
  }
  if (state.assemblyRole === "committee") {
    add("assembly.committee.report", t("Внеси доклад на комисията", "Submit the committee report"),
      { integrity: round(state.integrity + 4), support: round(state.support + 4) },
      t("Докладът стигна до пленарната зала.", "The report moved to the floor."));
  }
  if (state.assemblyRole === "group") {
    add("assembly.group.prepare", t("Обсъди обща позиция на групата", "Agree a group position"),
      { support: round(state.support + 6), approval: round(state.approval + 2) });
  }
  if (state.assemblyRole === "speaker" || state.assemblyRole === "deputySpeaker") {
    add("assembly.chair.session", t("Ръководи заседание по дневния ред", "Chair the sitting according to the agenda"),
      { approval: round(state.approval + 4), integrity: round(state.integrity + 2) });
  }
  for (const issue of issues) if (!state.programs.includes(issue)) {
    choice("assembly.bill." + issue, label(t("Внеси законопроект · ", "Introduce a bill · "), issueTitles[issue]),
      () => deliverProject(life, state, issue, state.assemblyRole === "committee" ? 4 : 0));
  }
  if (group) {
    const seats = { ...parliament.seats };
    const displaced = seats[group] === 10 ? 10 : 1;
    seats[group] -= displaced;
    seats.independent += displaced;
    const formation = parliament.formation;
    const groups = formation?.groups.filter(party => seats[party] >= 10) ?? [];
    const contender = formation ? Math.min(formation.contender, groups.length - 1) : 0;
    add("assembly.leave-group", t("Напусни парламентарната група", "Leave the parliamentary group"),
      { parliament: { ...parliament, group: "independent", seats,
        formation: formation && groups.length ? { ...formation, groups, contender, coalition: undefined } : undefined }, assemblyRole: undefined },
      t("Запазваш депутатското място. Губиш груповите и ръководните роли, а гласът ти остава независим.",
        "You retain your parliamentary seat. Group offices and leadership end, and your vote is independent."));
  }
  cabinetActions(life, state, parliament, add, choice);
}

function cabinetActions(life: GameState, state: PoliticsState, parliament: Parliament, add: AddOption, choice: AddChoice) {
  const group = currentGroup(state);
  const formation = parliament.formation;
  const term = parliament.until - life.age;
  if (!formation || term < 1) return;
  if (formation.complete) {
    const invited = (group && formation.coalition?.includes(group)) || (state.integrity >= 74 && state.approval >= 61);
    for (const portfolio of issues) if (state.service >= 1 && invited) add("minister." + portfolio,
      label(t("Приеми ресор · ", "Accept portfolio · "), issueTitles[portfolio]),
      { assemblyRole: undefined, portfolio, programs: [], executive: { role: "minister", from: life.age, until: parliament.until } },
      t("НС избра кабинета. Депутатските ти правомощия са прекъснати за срока като министър.",
        "Parliament elected the cabinet. Your parliamentary powers are suspended while you serve as a minister."),
        !mayTakeOffice(life, state) ? t("Приключи несъвместимия договор.", "End the incompatible contract.") : undefined);
    return;
  }
  const active = formation.groups[formation.contender];
  if (!active) return;
  const coalition = formation.coalition ?? [active];
  const coalitionSeats = coalition.reduce((sum, party) => sum + parliament.seats[party], 0);
  const update = (next: NonNullable<Parliament["formation"]>): PoliticsPatch => ({ parliament: { ...parliament, formation: next } });
  if (active === group) {
    for (const other of partyIds) {
      if (coalition.includes(other) || parliament.seats[other] < 10) continue;
      choice("cabinet.talk." + other, label(t("Преговаряй с · ", "Negotiate with · "), groupTitles[other]), () => {
        const sameInterest = preferredIssue(life) === state.agenda;
        const accepted = state.integrity * .004 + state.support * .004 + (sameInterest ? .10 : 0)
          + pathRoll(life, "premium.politics.coalition." + other) >= .64;
        return { state: { ...state, ...update({ ...formation, coalition: accepted ? [...coalition, other] : [...coalition] }) },
          text: accepted ? label(t("Имаш подкрепа от · ", "You secured support from · "), groupTitles[other])
            : label(t("Отказаха коалиционното предложение · ", "Coalition offer declined · "), groupTitles[other]) };
      });
    }
    add("cabinet.submit", t("Предложи Министерски съвет за избор от НС", "Submit the cabinet to Parliament for election"),
      { ...update({ ...formation, complete: true, coalition }), assemblyRole: undefined, portfolio: undefined, programs: [],
        executive: { role: "premier", from: life.age, until: parliament.until } },
      t("НС избра кабинета със " + coalitionSeats + " гласа по симулираната коалиционна програма.",
        "Parliament elected the cabinet with " + coalitionSeats + " votes on the coalition programme."),
      !mayTakeOffice(life, state) ? t("Приключи несъвместимия договор.", "End the incompatible contract.")
        : coalitionSeats >= 121 ? undefined : t("Нужни са 121 гласа при пълна зала.", "You need 121 votes in the full chamber."));
  }
  choice("cabinet.next." + formation.contender, active === group
    ? t("Върни проучвателния мандат", "Return the exploratory mandate")
    : label(t("Проследи мандата на · ", "Follow the mandate of · "), groupTitles[active]), () => {
    const otherCabinet = active !== group && (parliament.seats[active] >= 121
      || pathRoll(life, "premium.politics.other-cabinet." + active) > .64);
    if (otherCabinet) return {
      state: { ...state, ...update({ ...formation, complete: true, coalition: [active] }) },
      text: label(t("НС избра кабинет на · ", "Parliament elected a cabinet led by · "), groupTitles[active]),
    };
    if (formation.contender < Math.min(2, formation.groups.length - 1)) {
      const contender = formation.contender + 1;
      return { state: { ...state, ...update({ groups: formation.groups, contender, complete: false }) },
        text: label(t("След консултации следващият мандат отиде при · ", "Following consultations the next mandate went to · "),
          groupTitles[formation.groups[contender]]) };
    }
    const next = life.age + 1;
    return { state: { ...state, parliament: { ...parliament, until: next, formation: undefined },
      mandate: state.mandate ? { ...state.mandate, until: next } : undefined, permanentMandateEnd: next },
    text: t("Мандатите приключиха без кабинет. Следват служебно правителство и предсрочни избори.",
      "The mandates ended without a cabinet. A caretaker government and an early election follow.") };
  });
}

function executiveActions(life: GameState, state: PoliticsState, office: Appointment, add: AddOption, choice: AddChoice) {
  add("executive.resign", t("Оттегли се от назначението", "Resign from the appointment"),
    { executive: undefined, portfolio: undefined, nomination: undefined, mission: undefined, programs: [],
      returned: office.role === "ambassador" ? life.age : state.returned, legacyOffice: undefined },
    office.role === "ambassador" ? t("Приключи дипломатическата мисия и се върна в България.", "You ended the diplomatic mission and returned to Bulgaria.")
      : t("След оставката приключва изпълнителната ти роля.", "Your executive role ends after resignation."),
    state.legacyOffice ? t("Използвай оставката от основния договор в меню „Работа“.", "Use resignation on the original contract in the Work menu.") : undefined);
  if (office.role === "ambassador") {
    const agenda = preferredIssue(life);
    choice("diplomacy.negotiate", label(t("Двустранна среща · ", "Bilateral meeting · "), issueTitles[agenda]),
      () => deliverProject(life, state, agenda, state.diplomaticRank * 3));
    add("diplomacy.assist", t("Координирай консулско съдействие", "Coordinate consular assistance"),
      { publicTrust: round(state.publicTrust + 5), approval: round(state.approval + 3) });
    return;
  }
  for (const issue of issues) if (!state.programs.includes(issue) && (!state.portfolio || issue === state.portfolio)) {
    choice("executive.program." + issue, label(t("Предложи секторна програма · ", "Propose a sector programme · "), issueTitles[issue]),
      () => deliverProject(life, state, issue, office.role === "premier" ? 9 : 5));
  }
  add("executive.answer", t("Отговори при парламентарен контрол", "Answer parliamentary questions"),
    { approval: round(state.approval + 2), integrity: round(state.integrity + 4) });
  if (office.role === "premier") choice("executive.confidence", t("Поискай парламентарно доверие", "Request a vote of confidence"), () => {
    const votes = Math.round(limit(84 + state.approval * .39 + (pathRoll(life, "premium.politics.confidence") - .5) * 53, 0, 240));
    if (votes < 121) return {
      state: { ...state, executive: undefined, portfolio: undefined, approval: round(state.approval - 3), legacyOffice: undefined,
        parliament: state.parliament ? { ...state.parliament, formation: state.parliament.formation
          ? { ...state.parliament.formation, complete: false, contender: 0, coalition: undefined } : undefined } : undefined },
      text: t("Кабинетът получи само " + votes + " гласа в пълната зала. Подаде оставка и предстоят консултации.",
        "The cabinet secured just " + votes + " votes in the full chamber. It resigned and consultations follow."),
    };
    return { state: { ...state, approval: round(state.approval + 4) },
      text: t("Кабинетът получи доверие със " + votes + " гласа.", "The cabinet won confidence with " + votes + " votes.") };
  }, state.legacyOffice ? t("Този кабинет е започнат по старите правила.", "This government began under the previous rules.") : undefined);
}

function diplomatActions(life: GameState, state: PoliticsState, add: AddOption, choice: AddChoice) {
  if (state.diplomaticRank < 4) {
    choice("diplomacy.prepare", state.diplomaticRank === 0
      ? t("Кандидатирай се в конкурс за дипломатическата служба", "Enter the diplomatic service competition")
      : t("Развий дипломатическия си ранг", "Develop your diplomatic rank"), () => {
      const passed = life.stats.brains * .009 + pathRoll(life, "premium.politics.diplomacy") >= .67;
      return { state: { ...state, diplomaticRank: state.diplomaticRank + Number(passed) },
        text: passed ? t("Етапът е издържан. Дипломатическият ти ранг се повиши.", "You passed and gained diplomatic seniority.")
          : t("Този опит не успя. Продължаваш подготовката.", "You did not pass. Preparation continues.") };
    }, life.age < 22 ? t("В игровия конкурс се влиза от 22 г.", "In this game the competition opens at 22.") : undefined);
  }
  const nomination = state.nomination;
  if (nomination) {
    choice("diplomacy.agrément", t("Провери отговора на приемащата държава", "Check the host country's response"), () => {
      const accepted = .47 + state.diplomaticRank * .055 + state.integrity * .0017
        > pathRoll(life, "premium.politics.agrement." + nomination.post);
      return { state: accepted ? { ...state, executive: { role: "ambassador", from: life.age, until: life.age + 4 },
        mission: nomination.post, nomination: undefined } : { ...state, nomination: undefined },
      text: accepted ? label(t("След агреман президентът подписа указ за мисията в ", "After agrément the president appointed you to "),
        posts[nomination.post])
        : t("Приемащата държава не даде агреман. Назначение няма.", "The host country did not grant agrément. There is no appointment.") };
    }, life.age <= nomination.age ? t("Отговорът пристига през следващата година.", "The response comes next year.")
      : !mayTakeOffice(life, state) ? t("Приключи текущия договор преди да заемеш длъжността.", "End your current contract before taking office.") : undefined);
    return;
  }
  const exception = state.diplomaticRank >= 2 && state.integrity >= 84 && state.publicTrust >= 82 && state.results >= 3;
  if (state.diplomaticRank >= 4 || exception) for (const [post, name] of Object.entries(posts) as [keyof typeof posts, Text][]) {
    const blocked = exception && state.diplomaticRank < 4 && pathRoll(life, "premium.politics.diplomat-quota." + post) > .20
      ? t("Местата за външни кандидати са запълнени.", "The allocation for outside candidates is full.") : undefined;
    add("diplomacy.propose." + post, label(t("Предложение за мисия · ", "Nomination for posting · "), name),
      { nomination: { post, age: life.age } }, t("Министерският съвет предложи кандидатурата. Предстои агреман.",
        "The Council of Ministers proposed your nomination. Agrément is pending."), blocked);
  }
  if (state.service >= 3 || (state.support >= 40 && state.integrity >= 79 && state.results >= 2)) {
    for (const portfolio of issues) add("expert.minister." + portfolio, label(t("Приеми място като експерт в кабинет · ", "Accept an expert cabinet seat · "), issueTitles[portfolio]),
      { portfolio, programs: [], executive: { role: "minister", from: life.age, until: life.age + 3 } },
      t("Кандидатурата ти като експерт беше предложена в състава на кабинета и получи подкрепа от НС.",
        "Your expert nomination was proposed as part of the cabinet and gained parliamentary backing."),
      !mayTakeOffice(life, state) ? t("Приключи текущия договор преди да заемеш длъжността.", "End your current contract before taking office.") : undefined);
  }
}

export function commerceRestricted(life: GameState): boolean {
  const state = life.premium?.politics;
  const legacy = life.path?.work.job?.special;
  return isPresidency(state?.mandate?.role) || state?.executive?.role === "minister"
    || state?.executive?.role === "premier" || state?.executive?.role === "ambassador"
    || legacy?.kind === "politics" && (legacy.office === "president" || legacy.office === "premier");
}

export function activePoliticalOffice(life: GameState): Text | null {
  const state = life.premium?.politics;
  if (state?.executive && life.age >= state.executive.from) return officeTitles[state.executive.role];
  if (state?.assemblyRole && state.mandate?.role === "deputy" && life.age >= state.mandate.from)
    return assemblyTitles[state.assemblyRole];
  return state?.mandate && life.age >= state.mandate.from ? officeTitles[state.mandate.role] : null;
}

export function politicsView(life: GameState, saved?: PoliticsState): PremiumView {
  const state = saved ?? start(life);
  const facts = [t("Подкрепа " + state.support + " · Почтеност " + state.integrity + " · Одобрение " + state.approval,
    "Support " + state.support + " · Integrity " + state.integrity + " · Approval " + state.approval),
    t("Години служба " + state.service + " · Резултати " + state.results,
      "Years in office " + state.service + " · Results " + state.results)];
  if (state.campaign) {
    const campaign = state.campaign;
    facts.push(t("Кампания за " + officeTitles[campaign.role].bg + " · Избори на " + campaign.election + " г. · " + issueTitles[campaign.issue].bg,
      "Campaign for " + officeTitles[campaign.role].en + " · Election at age " + campaign.election + " · " + issueTitles[campaign.issue].en));
    const partner = partners.find(person => person.id === campaign.partner);
    if (partner) facts.push(t("Кандидатска двойка с " + partner.name, "Running mate: " + partner.en));
  }
  if (state.mandate) facts.push(label(t(state.executive ? "Прекъснат мандат · " : "Избран мандат · ",
    state.executive ? "Suspended mandate · " : "Elected office · "), officeTitles[state.mandate.role]));
  if (state.executive) facts.push(label(t("Назначение · ", "Appointment · "), officeTitles[state.executive.role]));
  if (state.assemblyRole) facts.push(assemblyTitles[state.assemblyRole]);
  if (state.parliament && state.mandate?.role === "deputy") {
    const seats = state.parliament.seats;
    const breakdown = Object.entries(seats).filter(([, count]) => count > 0) as [Group, number][];
    facts.push(t(breakdown.map(([group, count]) => groupTitles[group].bg + " " + count).join(" · "),
      breakdown.map(([group, count]) => groupTitles[group].en + " " + count).join(" · ")));
  }
  if (state.challenge?.age === life.age) facts.push(challenges[state.challenge.id].detail);
  if (state.mission) facts.push(label(t("Дипломатическа мисия · ", "Diplomatic posting · "), posts[state.mission]));
  if (state.mandate || state.executive) facts.push(t("Край на срока на " + (state.executive ?? state.mandate)?.until + " г.",
    "Term ends at age " + (state.executive ?? state.mandate)?.until + "."));
  return { facts, actions: options(life, state).map(({ run: _, ...action }) => action) };
}

export function applyPolitics(life: GameState, saved: PoliticsState | undefined, id: string, _input?: string): PremiumUpdate<PoliticsState> | null {
  const state = saved ?? start(life);
  const match = options(life, state).find(action => action.id === id);
  return match && !match.disabled ? match.run() : null;
}

export function closePolitics(life: GameState, state: PoliticsState, ended: boolean): PremiumYear<PoliticsState> {
  const events: { id: string; text: Text }[] = [];
  const oldMandate = state.mandate;
  const oldExecutive = state.executive;
  const nextAge = life.age + 1;
  if (ended) {
    if (oldExecutive?.role === "premier")
      events.push({ id: "premier-end", text: t("След смъртта ти съставянето на нов кабинет започва отново.",
        "After your death, the process of forming a new cabinet begins again.") });
    return { state: { ...state, mandate: undefined, executive: undefined, assemblyRole: undefined, campaign: undefined,
      mission: undefined, nomination: undefined }, events };
  }
  const hasLegacyJob = life.path?.work.job?.special?.kind === "politics" && state.legacyOffice !== undefined;
  const role = oldExecutive && life.age >= oldExecutive.from ? oldExecutive.role
    : oldMandate && life.age >= oldMandate.from ? oldMandate.role : undefined;
  const cashDelta = role && !hasLegacyJob ? pay[role] : 0;
  const next: PoliticsState = { ...state, service: state.service + Number(role !== undefined), usedAge: nextAge, used: [], challenge: undefined };
  if (oldExecutive && (oldExecutive.until <= nextAge || state.legacyOffice && !hasLegacyJob)) {
    next.executive = undefined;
    next.portfolio = undefined;
    next.legacyOffice = undefined;
    if (oldExecutive.role === "ambassador") {
      next.mission = undefined;
      next.returned = nextAge;
    }
    events.push({ id: "appointment-end", text: label(t("Назначението приключи · ", "Appointment ended · "), officeTitles[oldExecutive.role]) });
    if (oldMandate?.role === "deputy" && oldMandate.until > nextAge)
      events.push({ id: "deputy-resumed", text: t("Възобнови депутатските си правомощия.", "You resumed your parliamentary mandate.") });
  }
  if (oldMandate && (oldMandate.until <= nextAge || state.legacyOffice && !hasLegacyJob && !oldExecutive)) {
    next.mandate = undefined;
    next.assemblyRole = undefined;
    next.ticket = undefined;
    next.presidentVacant = undefined;
    next.legacyOffice = undefined;
    events.push({ id: "term-end", text: label(t("Мандатът изтече · ", "Term ended · "), officeTitles[oldMandate.role]) });
  }
  if (oldMandate?.role === "vicePresident" && !state.presidentVacant && next.mandate && nextAge > oldMandate.from
      && pathRoll(life, "premium.politics.vacancy." + state.ticket) < .035) {
    next.presidentVacant = true;
    events.push({ id: "presidency-vacancy", text: t("Президентският мандат приключи предсрочно. Предстои да положиш клетва за остатъка.",
      "The presidential term ended early. You are due to take the oath for the remainder.") });
  }
  if (state.campaign && state.campaign.election <= life.age) {
    next.campaign = undefined;
    events.push({ id: "missed-election", text: t("Кампанията приключи след пропуснат изборен ден.", "Your campaign ended after missing election day.") });
  }
  const tookOfficeAt = (oldExecutive ?? oldMandate)?.from;
  const hasPublicDuty = state.used.some(id => /^(local\.|assembly\.|cabinet\.|executive\.|diplomacy\.|president\.|vice\.)/.test(id));
  if (role && tookOfficeAt !== undefined && life.age > tookOfficeAt && !hasPublicDuty) {
    next.approval = round(next.approval - 3);
    events.push({ id: "duty-missed", text: t("Годината без видима работа намали общественото одобрение.",
      "A year without visible work reduced public approval.") });
  }
  if ((next.mandate || next.executive) && nextAge % 2 === 0 && pathRoll(life, "premium.politics.challenge") >= .25) {
    const pool: (keyof typeof challenges)[] = [
      "district", "press", "interest", ...(next.executive?.role === "premier" ? ["coalition" as const] : []),
      ...(next.mission ? ["consular" as const] : []),
    ];
    const eligible = pool.filter(id => id !== state.lastChallenge);
    const id = eligible[Math.floor(pathRoll(life, "premium.politics.challenge-type") * eligible.length)];
    next.challenge = { id, age: nextAge };
    next.lastChallenge = id;
    events.push({ id: "challenge-" + id, text: challenges[id].detail });
  }
  return { state: next, cashDelta, events };
}
