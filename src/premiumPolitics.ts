import type { GameState, Text } from "./engine.ts";
import { limit, pathRoll } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import { hasLivingChildren, isKnownPerson, personAge, personName, personRelationship, storyPeople, type PeopleId } from "./peopleIdentity.ts";
import { politicalCommitteeHelp, politicalContacts, politicalExpertise, politicalPreparation, type CircleAction } from "./politicalConnections.ts";
import { politicalEmploymentBlock, politicalMediaSummary, politicalOfficeUpdate, politicalReputationEffect } from "./politicalOffice.ts";
import { candidacyBlock, chamberVote, civicEligibility, groupQualifies, partyQualifies, politicalRulebook, presidentialFirstRound, type CivicRecord, type PoliticalBallot } from "./premiumPoliticsRules.ts";
import type { OfficeSettlement, PremiumAction, PremiumAgendaEvent, PremiumRules, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";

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
type ElectedRole = PoliticalBallot;
type AppointedRole = "minister" | "premier" | "ambassador";
type Office = ElectedRole | AppointedRole;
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
  rival?: number;
  contact?: PeopleId;
  registered?: true;
  signatures?: number;
  invited?: true;
};
type Parliament = {
  from: number; until: number; group: Group; seats: Record<Group, number>;
  electedList?: Group;
  formation?: { groups: Parties[]; contender: number; coalition?: Parties[]; complete: boolean };
  bill?: { issue: Issue; stage: "committee" | "plenary"; amended?: true; partyLine?: "support" | "oppose"; recalled?: true };
  replacement?: { member: Text; group: Group; since: number };
};
type Portfolio = "education" | "transport" | "economy" | "culture";
type OfficeOffer = { role: Office; age: number; changes: Partial<PoliticsState>; outcome: Text; settlement: OfficeSettlement };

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
  rules?: 2;
  civic?: CivicRecord;
  assemblySponsor?: Parties;
  nominatedRoles?: AssemblyRole[];
  opposition?: true;
  lastLoss?: ElectedRole;
  officeOffer?: OfficeOffer;
  cabinetSupport?: { seats: number; budget: "pending" | "passed" | "rejected"; partners: Parties[] };
  cabinetProposal?: { age: number; portfolio: Portfolio; votes: number; present: number };
  rejectedMission?: keyof typeof posts;
  household?: { age: number; members: PeopleId[]; decision?: "together" | "visits" };
  diplomaticProject?: true;
  ticketContact?: PeopleId;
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
  { id: "rada", name: "Рада Колевска", en: "Rada Kolevska", topic: "education", offset: 5, citizenship: "bulgarian-born" },
  { id: "miro", name: "Мирослав Данов", en: "Miroslav Danov", topic: "transport", offset: -2, citizenship: "bulgarian-born" },
  { id: "diana", name: "Диана Златарска", en: "Diana Zlatarska", topic: "economy", offset: 7, citizenship: "dual-born" },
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

function withRules(life: GameState, saved: PoliticsState | undefined, rules: 1 | 2): PoliticsState {
  const state = saved ?? start(life);
  if (rules === 1 || state.rules === 2) return state;
  return { ...state, rules: 2, ...(state.assemblyRole && state.assemblyRole !== "speaker" && { assemblySponsor: currentGroup(state) }),
    ...(state.campaign && { campaign: { ...state.campaign,
    registered: !isPresidency(state.campaign.role) || state.campaign.partner ? true : undefined,
    runoff: state.campaign.runoff === undefined || !isPresidency(state.campaign.role) ? state.campaign.runoff : state.campaign.runoff * 100,
    rival: state.campaign.runoff === undefined ? undefined : 10_000 - state.campaign.runoff * 100,
  } }) };
}

function nationwideShare(life: GameState, campaign: Campaign, support: number): number {
  const nationalFit = campaign.issue === preferredIssue(life) ? .035 : 0;
  return limit(.014 + support / 280 + campaign.meetings * .005 + nationalFit
    + pathRoll(life, "premium.politics.share." + campaign.group) * .087, .01, .52);
}

function newParliament(life: GameState, group: Group, from: number, until: number, share: number, rules?: 2): Parliament {
  const seats: Record<Group, number> = { renewal: 0, civic: 0, regions: 0, social: 0, independent: 0 };
  const opponents = partyIds.filter(party => party !== group);
  const weights = opponents.map(party => .5 + pathRoll(life, "premium.politics.seats." + party));
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  const remaining = group === "independent" ? 1 : 0;
  const values = opponents.map((party, index) => ({ party, raw: (1 - (remaining ? 0 : share)) * weights[index] / totalWeight }));
  if (group !== "independent") values.push({ party: group, raw: share });
  const qualified = values.filter(party => rules ? partyQualifies(Math.round(party.raw * 10_000)) : party.raw >= .04);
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
  return { from, until, seats, group, ...(rules && { electedList: group }), formation: { groups, contender: 0, complete: false } };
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
  if (state.rules) {
    const civic = candidacyBlock(role, civicEligibility(life, state.civic));
    if (civic) return civic;
  }
  const age = isPresidency(role) ? 40 : role === "deputy" ? 21 : 18;
  if (life.age < age) return t("Достъпно от " + age + " г.", "Available from age " + age + ".");
  if (role === "president" && state.presidentialTerms >= 2 || role === "vicePresident" && state.viceTerms >= 2)
    return t("Достигна лимита от два мандата на тази длъжност.", "You reached the two-term limit for this office.");
  if (!state.rules && isPresidency(role) && (state.mission || (state.returned !== undefined && life.age - state.returned < 5)))
    return t("Нужни са пет години живот в страната след мисията.", "Five years of residence are required after the posting.");
  if (!state.rules && (role === "council" || role === "mayor") && life.history.some(event => event.age === life.age && event.movedTo))
    return t("След преместване провери отново догодина.", "Check again the year after moving.");
  if (state.rules && state.mission)
    return t("Първо приключи официалната мисия. Времето в нея се зачита за пребиваване в страната.",
      "End your official posting first. Time on the posting counts towards national residence.");
  if (state.executive && state.executive.role !== "ambassador")
    return t("Приключи участието си в кабинета.", "Leave the cabinet before running.");
  if (!isPresidency(role) && isPresidency(state.mandate?.role))
    return t("Първо приключи мандата в президентството.", "End your presidential or vice-presidential term first.");
  return undefined;
}

function runningMateName(life: GameState, campaign: Campaign) {
  if (campaign.contact) return personName(life, campaign.contact);
  const person = partners.find(profile => profile.id === campaign.partner);
  return person ? t(person.name, person.en) : undefined;
}

function runningMateBlock(life: GameState, candidate: Pick<Campaign, "role" | "partner" | "contact">): Text | undefined {
  const role = candidate.role === "president" ? "vicePresident" : "president";
  const contact = candidate.contact;
  const npc = partners.find(person => person.id === candidate.partner);
  if (contact && life.deceased[contact]) return t("Избраният партньор почина. Избери нова двойка.", "Your running mate died. Choose another candidate.");
  if (!contact && !npc) return t("Избери партньор за общата кандидатура.", "Choose a running mate for the joint ticket.");
  const block = candidacyBlock(role, { citizenship: npc?.citizenship ?? "bulgarian-born", countryMonths: 60,
    localMonths: 60, abroad: false, age: contact ? personAge(life, contact) ?? 0 : life.age + (npc?.offset ?? 0) });
  return block && label(t("Партньорът е недопустим · ", "Running mate ineligible · "), block);
}

function beginCampaign(life: GameState, state: PoliticsState, role: ElectedRole): Campaign {
  return { role, group: "renewal", city: life.city, issue: preferredIssue(life), meetings: 0, funded: 0,
    election: electionIn(life, role, state) };
}

function loseElection(state: PoliticsState, campaign: Campaign, text: Text) {
  return { state: { ...state, campaign: undefined, lastLoss: campaign.role, support: round(state.support + 4),
    approval: round(state.approval - 2) }, text };
}

function resolveElectionV2(life: GameState, state: PoliticsState, campaign: Campaign, score: number): { state: PoliticsState; text: Text } {
  const share = Math.round(limit(score * .83, 2, 88));
  const national = Math.round(limit(.002 + Math.max(0, state.support - 8) / 330 + campaign.meetings * .004
    + (campaign.issue === preferredIssue(life) ? .013 : 0)
    + pathRoll(life, "premium.politics.share." + campaign.group) * .05, .004, .52) * 10_000);
  const runoff = campaign.runoff !== undefined;
  let won: boolean;
  if (isPresidency(campaign.role)) {
    const ownBallots = share * 100;
    const remaining = 10_000 - ownBallots;
    const primary = Math.round(remaining * (.44 + pathRoll(life, "premium.politics.ticket.primary") * .25));
    const secondary = Math.round((remaining - primary) * (.54 + pathRoll(life, "premium.politics.ticket.secondary") * .28));
    const ballots = [ownBallots, primary, secondary, remaining - primary - secondary];
    const turnout = Math.round((42 + pathRoll(life, "premium.politics.turnout") * 23) * 100);
    if (!runoff) {
      const decision = presidentialFirstRound(turnout, ballots);
      if (decision.winner === undefined && decision.finalists.includes(0)) {
        const rival = ballots[decision.finalists[0] === 0 ? decision.finalists[1] : decision.finalists[0]];
        return { state: { ...state, campaign: { ...campaign, runoff: ownBallots, rival } },
          text: t(`Първи тур: ${share}% при активност ${(turnout / 100).toFixed(2)}%. Двойката ти е сред първите две и отива на балотаж.`,
            `First round: ${share}% with ${(turnout / 100).toFixed(2)}% turnout. Your ticket placed in the top two and advances to the runoff.`) };
      }
      won = decision.winner === 0;
    } else {
      const first = campaign.runoff ?? ownBallots;
      const rival = campaign.rival ?? 10_000 - first;
      const others = Math.max(0, 10_000 - first - rival);
      const transfers = limit(.35 + state.integrity * .002 + state.support * .0015
        + (pathRoll(life, "premium.politics.ticket.transfer") - .5) * .30, .1, .9);
      won = first + Math.round(others * transfers) > 5_000;
    }
  } else if (campaign.role === "mayor") {
    if (!runoff && share >= 22 && share <= 50) return {
      state: { ...state, campaign: { ...campaign, runoff: share } },
      text: t("Двама кандидати продължават на балотаж. Ти си сред тях.", "Two candidates advance to the runoff. You are one of them."),
    };
    won = runoff ? share + (pathRoll(life, "premium.politics.runoff") - .29) * 29 + 9 > 50 : share > 50;
  } else if (campaign.role === "council") won = share >= 24;
  else won = campaign.group === "independent" ? share >= 31 : partyQualifies(national) && share >= 28;

  if (!won) return loseElection(state, campaign, campaign.role === "deputy" && campaign.group !== "independent" && !partyQualifies(national)
    ? t(`Листата получи ${(national / 100).toFixed(2)}% и остана под прага от 4%. Можеш да работиш в опозиция, по местна кауза или да опиташ отново.`,
      `Your list got ${(national / 100).toFixed(2)}% and missed the 4% threshold. Try opposition work, a local cause or another campaign.`)
    : t("Кандидатурата не спечели. Можеш да работиш в опозиция, по местна кауза или да опиташ отново.",
      "The candidacy lost. Try opposition work, a local cause, or another campaign."));
  const from = life.age + 1;
  const until = from + (isPresidency(campaign.role) ? 5 : 4);
  return {
    state: { ...state, campaign: undefined, mandate: { role: campaign.role, from, until },
      parliament: campaign.role === "deputy" ? newParliament(life, campaign.group, from, until, national / 10_000, 2) : undefined,
      assemblyRole: undefined, assemblySponsor: undefined, agenda: campaign.issue, programs: [],
      approval: round(state.approval + 6), lastLoss: undefined, opposition: undefined,
      presidentialTerms: state.presidentialTerms + Number(campaign.role === "president"),
      viceTerms: state.viceTerms + Number(campaign.role === "vicePresident"),
      ticket: campaign.partner, ticketContact: campaign.contact, presidentVacant: undefined,
      legacyOffice: undefined, permanentMandateEnd: undefined },
    text: label(t("Спечели мандат · ", "Won a term · "), officeTitles[campaign.role]),
  };
}

function currentGroup(state: PoliticsState): Parties | undefined {
  const group = state.parliament?.group;
  return group && group !== "independent" && groupQualifies(state.parliament?.seats[group] ?? 0) ? group : undefined;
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
    + (state.rules ? politicalExpertise(life) * .65 : 0) + politicalReputationEffect(life)
    + pathRoll(life, "premium.politics.vote." + campaign.role) * 23;
  if (state.rules) return resolveElectionV2(life, state, campaign, score);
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

function officeSettlements(life: GameState, role: Office): OfficeSettlement {
  const work = life.politicalOffice && life.path?.work.job ? "end" as const : undefined;
  const creator = Boolean(life.premium?.creator?.deals.length);
  const actor = Boolean(life.premium?.actor?.contract || life.premium?.actor?.queued);
  const rentals = life.premium?.rentals?.properties.some(property => !property.managed);
  if (role === "president" || role === "vicePresident" || role === "premier")
    return { work, creator: creator ? "cancel" : undefined, actor: actor ? "withdraw" : undefined, rentals: rentals ? "delegate" : undefined };
  if (role === "minister" || role === "mayor")
    return { work, creator: creator ? role === "minister" ? "cancel" : "suspend" : undefined,
      actor: actor ? "defer" : undefined, rentals: rentals ? "delegate" : undefined };
  if (role === "ambassador" || life.politicalOffice)
    return { work, creator: creator ? "suspend" : undefined, actor: actor ? "defer" : undefined, rentals: rentals ? "freeze" : undefined };
  return {};
}

function officeSettlementText(settlement: OfficeSettlement): Text {
  const rows: Text[] = [];
  if (settlement.work) rows.push(t("Приключи текущата си работа", "End your current employment"));
  if (settlement.creator) rows.push(settlement.creator === "cancel" ? t("Прекрати платената кампания", "Cancel the paid campaign")
    : t("Спри временно платената кампания", "Suspend the paid campaign"));
  if (settlement.actor) rows.push(settlement.actor === "withdraw" ? t("Освободи филмовия договор", "Leave the film contract")
    : t("Отложи филмовия договор", "Defer the film contract"));
  if (settlement.rentals) rows.push(settlement.rentals === "delegate" ? t("Възложи управлението на имотите", "Delegate property management")
    : t("Спри новите сделки за имотите", "Freeze new property transactions"));
  return t(rows.map(row => row.bg).join(" · "), rows.map(row => row.en).join(" · "));
}

function stageOffice(life: GameState, before: PoliticsState, update: PremiumUpdate<PoliticsState>): PremiumUpdate<PoliticsState> {
  if (!before.rules || before.officeOffer) return update;
  const after = update.state;
  const role = after.executive && before.executive !== after.executive ? after.executive.role
    : after.mandate && before.mandate !== after.mandate && !before.presidentVacant ? after.mandate.role : undefined;
  if (!role) return update;
  const settlement = officeSettlements(life, role);
  if (!Object.values(settlement).some(Boolean)) return update;
  const changes = Object.fromEntries(Object.entries(after).filter(([key, value]) => key !== "used" && key !== "usedAge"
    && before[key as keyof PoliticsState] !== value)) as Partial<PoliticsState>;
  return { ...update, state: { ...before, rules: 2, campaign: after.campaign, used: after.used, usedAge: after.usedAge,
    officeOffer: { role, age: life.age, changes, settlement, outcome: update.text } },
    text: label(t("Предстои встъпване. Уреди текущите ангажименти · ", "Before taking office, resolve existing commitments · "),
      officeSettlementText(settlement)) };
}

function registrationBlock(life: GameState, state: PoliticsState, campaign: Campaign): Text | undefined {
  if ((campaign.role === "council" || campaign.role === "mayor") && campaign.city !== life.city)
    return t("Адресът е променен след откриването на кампанията. Кандидатурата е за предишната община.",
      "You moved after opening the campaign. This candidacy belongs to the previous municipality.");
  return eligibility(life, state, campaign.role)
    ?? (isPresidency(campaign.role) ? runningMateBlock(life, campaign) : undefined)
    ?? (campaign.group === "independent" && (campaign.signatures ?? 0) < 2 && !campaign.registered
      ? t("Нужна е подкрепата на инициативен комитет. Събери подписи.", "You need an initiative committee. Collect signatures first.") : undefined);
}

function knownRunningMates(life: GameState): PeopleId[] {
  const partner = life.lifeSystems.family.partner;
  return [...new Set<PeopleId>(partner ? [...storyPeople, partner] : storyPeople)]
    .filter(id => isKnownPerson(life, id) && !life.deceased[id] && (personRelationship(life, id) ?? 0) >= 55);
}

function civicActions(life: GameState, state: PoliticsState, add: AddOption) {
  if (state.civic?.privateAbroadSince !== undefined) {
    const citizenship = state.civic.citizenship ?? "bulgarian-born";
    if ((citizenship === "bulgarian-born" || citizenship === "bulgarian") && life.age - state.civic.privateAbroadSince >= 5)
      add("civic.dual", t("Впиши придобитото второ гражданство", "Register your acquired second citizenship"),
        { civic: { ...state.civic, citizenship: citizenship === "bulgarian-born" ? "dual-born" : "dual" } },
        t("Двойното гражданство променя условията за парламентарни и президентски избори.",
          "Dual citizenship changes eligibility for parliamentary and presidential elections."));
    add("civic.return", t("Върни се от частен престой в чужбина", "Return from a private stay abroad"),
      { civic: { ...state.civic, privateAbroadSince: undefined, returnedFromPrivateAbroad: life.age } },
      t("Обнови адреса и започна да натрупваш години пребиваване в България.", "You updated your address and started accruing residence in Bulgaria."),
      state.civic.privateAbroadSince === life.age ? t("Можеш да се върнеш след първата година.", "You can return after the first year.") : undefined);
    return;
  }
  if (life.age >= 18 && !state.mandate && !state.executive && !state.campaign) {
    add("civic.abroad", t("Замини на частен престой в чужбина", "Begin a private stay abroad"),
      { civic: { ...state.civic, privateAbroadSince: life.age } },
      t("Докато живееш извън страната по лични причини, не натрупваш уседналост за избори.",
        "While living abroad privately, you do not accrue domestic election residence."));
  }
}

function politicalCircleOptions(life: GameState, state: PoliticsState, ageUsed: string[]): Option[] {
  const { introductions, people } = politicalContacts(life, state);
  const preparation = politicalPreparation(life);
  function toOption(option: CircleAction, colleague = false): Option {
    return {
      id: option.id, label: option.label, detail: option.detail, disabled: option.disabled,
      section: colleague ? "politicalColleagues" : "politicalCircle",
      run: () => ({ text: option.note, politicalCircle: option.circle, state: {
        ...state, usedAge: life.age, used: [...ageUsed, option.id],
        support: round(state.support + (option.support ?? 0)),
        integrity: round(state.integrity + (option.integrity ?? 0)),
        approval: round(state.approval + (option.approval ?? 0)),
      } }),
    };
  }
  return [
    ...preparation.actions.map(option => toOption(option)),
    ...introductions.map(option => toOption(option, option.colleague)),
    ...people.flatMap(person => person.actions.map(option => toOption({
      ...option,
      label: label(t(person.name.bg + " · ", person.name.en + " · "), option.label),
      detail: option.detail ?? t(person.detail.bg + " · Доверие " + person.trust + "%",
        person.detail.en + " · Trust " + person.trust + "%"),
    }, person.colleague))),
  ];
}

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
  if (state.rules && state.officeOffer) {
    const offer = state.officeOffer;
    const settlement = officeSettlements(life, offer.role);
    result.push({ id: "office.confirm", label: label(t("Встъпи · ", "Take office · "), officeTitles[offer.role]),
      detail: Object.values(settlement).some(Boolean) ? officeSettlementText(settlement) : undefined,
      disabled: electionEmploymentBlock(life, state, offer.role),
      run: () => ({ state: { ...state, ...offer.changes, officeOffer: undefined, usedAge: life.age, used: [...ageUsed, "office.confirm"] },
        text: offer.outcome, officeSettlement: settlement }) });
    add("office.decline", t("Откажи длъжността и запази ангажиментите", "Decline the office and keep your commitments"),
      { officeOffer: undefined, ...(offer.role === "ambassador" && { nomination: undefined }) });
    return result;
  }
  if (state.rules) {
    civicActions(life, state, add);
    if (state.civic?.privateAbroadSince === undefined) result.push(...politicalCircleOptions(life, state, ageUsed));
  }
  add("community", t("Работи по местна кауза", "Work on a local cause"),
    { support: round(state.support + 6), publicTrust: round(state.publicTrust + 2) },
    label(t("Подготви доброволческа инициатива · ", "Organized a local volunteer initiative · "), issueTitles[preferredIssue(life)]));
  if (state.rules && state.lastLoss && !campaign && !executive) add("opposition", t("Организирай опозиционен форум", "Organize an opposition forum"),
    { opposition: true, integrity: round(state.integrity + 2), support: round(state.support + 6) },
    t("Публикува критика и алтернативна програма. Доверието се трупа преди следващите избори.",
      "You published a critique and an alternative platform. Public support builds before the next election."));
  if (!campaign && (state.rules || !state.mission) && (!mandate || life.age >= mandate.from)) {
    for (const role of electedRoles) add("candidate." + role, label(t("Подготви кандидатура · ", "Prepare candidacy · "), officeTitles[role]),
      { campaign: beginCampaign(life, state, role) },
      label(t("Отвори предизборен щаб · ", "Opened a campaign headquarters · "), officeTitles[role]),
      eligibility(life, state, role));
    const creator = life.premium?.creator;
    const audience = creator ? creator.audience.core + creator.audience.casual + creator.audience.new : 0;
    if (state.rules && creator && creator.publishedYears >= 2 && creator.trust >= 68 && audience >= 10_000 && !mandate) {
      const group = partyIds[Math.floor(pathRoll(life, "premium.politics.inviting-party") * partyIds.length)];
      add("candidate.creator-invite", label(t("Приеми покана за депутатска листа · ", "Accept a parliamentary list invitation · "), groupTitles[group]),
        { campaign: { ...beginCampaign(life, state, "deputy"), group, invited: true } },
        t("Местна организация те покани заради доверието на аудиторията ти. Гласовете ще се решат на изборите.",
          "A local organization invited you because your audience trusts you. Votes will be decided by the election."),
        eligibility(life, state, "deputy"));
    }
  }
  if (campaign && campaign.runoff === undefined) {
    for (const issue of issues) if (issue !== campaign.issue)
      add("issue." + issue, label(t("Избери тема · ", "Choose issue · "), issueTitles[issue]), { campaign: { ...campaign, issue } });
    for (const group of [...partyIds, "independent"] as const) if (group !== campaign.group)
      add("nominate." + group, label(state.rules && group === "regions"
        ? t("Коалиционна листа · ", "Coalition list · ") : t("Подкрепа от · ", "Nomination · "), groupTitles[group]),
        { campaign: { ...campaign, group, ...(state.rules && { registered: undefined }) } });
    if (isPresidency(campaign.role)) for (const partner of partners) if (campaign.partner !== partner.id || campaign.contact)
      choice("partner." + partner.id, t("Покани " + partner.name, "Invite " + partner.en), () => {
        const joined = state.support >= 20 || campaign.issue === partner.topic
          || pathRoll(life, "premium.politics.partner." + partner.id) >= .55;
        return {
          state: joined ? { ...state, campaign: { ...campaign, partner: partner.id,
            ...(state.rules && { contact: undefined, registered: undefined }) } } : state,
          text: joined ? t(partner.name + " влезе в кандидатската двойка.", partner.en + " joined the ticket.")
            : t(partner.name + " отказа. Можеш да промениш програмата или да поканиш друг човек.",
              partner.en + " declined. Change the platform or invite someone else."),
        };
      }, state.rules ? runningMateBlock(life, { role: campaign.role, partner: partner.id }) : undefined);
    if (state.rules && isPresidency(campaign.role)) for (const contact of knownRunningMates(life)) {
      if (contact === campaign.contact) continue;
      add("partner.contact." + contact, label(t("Покани · ", "Invite · "), personName(life, contact)),
        { campaign: { ...campaign, contact, partner: undefined, registered: undefined } },
        label(t("В общата кандидатура участва · ", "Joined your joint ticket · "), personName(life, contact)),
        runningMateBlock(life, { role: campaign.role, contact }));
    }
    if (state.rules && campaign.group === "independent" && (campaign.signatures ?? 0) < 2)
      add("campaign.signatures", t("Събери подписи с инициативния комитет", "Collect signatures with your initiative committee"),
        { campaign: { ...campaign, signatures: (campaign.signatures ?? 0) + 2 }, support: round(state.support + 2) });
    if (state.rules && !campaign.registered) add("campaign.register", isPresidency(campaign.role)
      ? t("Регистрирай и двамата кандидати", "Register both candidates") : t("Регистрирай кандидатурата", "Register the candidacy"),
      { campaign: { ...campaign, registered: true } }, isPresidency(campaign.role)
        ? t("Проверките и за двамата кандидати са успешни. Двойката ще бъде в една бюлетина.", "Both candidates passed the checks. You are on one ticket.")
        : t("Кандидатурата е вписана за изборите.", "Your candidacy has been registered."), registrationBlock(life, state, campaign));
    add("canvass", t("Срещни се с избиратели", "Meet voters"),
      { support: round(state.support + 3), campaign: { ...campaign, meetings: Math.min(10, campaign.meetings + 2) } });
    choice("debate", t("Влез в предизборен дебат", "Join an election debate"), () => {
      const expertise = state.rules ? politicalExpertise(life) * .025 : 0;
      const success = life.stats.brains * .007 + expertise + pathRoll(life, "premium.politics.debate." + campaign.issue) > .66;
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
      choice("vote", t("Премини към изборния ден", "Go to election day"), () => resolveElection(life, state, campaign), state.rules
        ? registrationBlock(life, state, campaign)
          ?? (!campaign.registered ? t("Първо регистрирай кандидатурата.", "Register the candidacy first.") : undefined)
          ?? (life.politicalOffice ? undefined : electionEmploymentBlock(life, state, campaign.role))
          ?? (campaign.meetings < 2 ? t("Проведи среща с избирателите преди вота.", "Meet voters before the election.") : undefined)
        :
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
      (state.rules ? registrationBlock(life, state, campaign) : eligibility(life, state, campaign.role))
      ?? (!(state.rules && life.politicalOffice) && !mayTakeOffice(life, state, campaign.role)
        ? t("Приключи несъвместимата работа преди встъпване.", "Leave incompatible employment before taking office.") : undefined));
  }
  if (campaign) add("withdraw", t("Оттегли кандидатурата", "Withdraw candidacy"), { campaign: undefined });

  if (mandate && !executive && life.age >= mandate.from) {
    add("resign", t("Подай оставка от избраната длъжност", "Resign from elected office"),
      { mandate: undefined, assemblyRole: undefined, ticket: undefined, presidentVacant: undefined, legacyOffice: undefined,
        ...(state.rules && { assemblySponsor: undefined, ticketContact: undefined }) },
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
  if (!campaign && !executive && !mandate && (!state.rules || state.civic?.privateAbroadSince === undefined))
    diplomatActions(life, state, add, choice);
  return result;
}

type PoliticsPatch = Partial<PoliticsState>;
type AddOption = (id: string, name: Text, patch: PoliticsPatch, outcome?: Text, disabled?: Text, cashDelta?: number) => void;
type AddChoice = (id: string, name: Text, run: () => { state: PoliticsState; text: Text }, disabled?: Text) => void;

function mayTakeOffice(life: GameState, state: PoliticsState, role?: Office): boolean {
  if (life.path?.work.job?.special?.kind === "politics" && state.legacyOffice) return false;
  if (!life.politicalOffice && state.rules === 2 && role === "council") return true;
  return !life.path?.work.job && (state.rules === 2 || !life.premium?.actor?.contract);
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

function recordGroupDeparture(state: PoliticsState, group: Parties, playerLeft: boolean): PoliticsState {
  const parliament = state.parliament;
  if (!parliament || !parliament.seats[group] || (playerLeft && parliament.group !== group)) return state;
  const seats = { ...parliament.seats };
  const original = seats[group];
  const dissolved = !groupQualifies(original - 1);
  const lost = dissolved ? original : 1;
  seats[group] -= lost;
  seats.independent += lost;
  const exits = parliament.group === group && (playerLeft || dissolved);
  const groupOffice = state.assemblySponsor === group || (state.assemblySponsor === undefined
    && (state.assemblyRole === "group" || state.assemblyRole === "deputySpeaker"));
  const formation = parliament.formation;
  const groups = dissolved ? formation?.groups.filter(party => party !== group) : formation?.groups;
  return { ...state,
    parliament: { ...parliament, seats, group: exits ? "independent" : parliament.group,
      formation: formation && groups?.length ? { ...formation, groups,
        contender: Math.max(0, Math.min(formation.contender, groups.length - 1)),
        coalition: dissolved ? formation.coalition?.filter(party => party !== group) : formation.coalition } : undefined },
    ...(exits && { nominatedRoles: state.nominatedRoles?.filter(role => role === "speaker") }),
    ...(exits && groupOffice && { assemblyRole: undefined, assemblySponsor: undefined }),
  };
}

function legislatureVote(life: GameState, state: PoliticsState, parliament: Parliament, key: string,
  issue: Issue, amended: boolean, partyLine?: "support" | "oppose", playerVote?: "for" | "against" | "abstain") {
  const partyFavours: Record<Parties, Issue> = { renewal: "education", civic: "culture", regions: "transport", social: "economy" };
  const committeeHelp = state.rules && amended ? politicalCommitteeHelp(life, issue) : 0;
  let present = playerVote ? 1 : 0;
  let yes = playerVote === "for" ? 1 : 0;
  for (const [group, total] of Object.entries(parliament.seats) as [Group, number][]) {
    const members = Math.max(0, total - Number(Boolean(playerVote) && group === parliament.group));
    const ownLine = group === parliament.group && group !== "independent" ? partyLine : undefined;
    const supplies = pathRoll(life, "premium.politics." + key + ".attend." + group);
    const attend = Math.round(members * limit(.26 + supplies * .65 + (ownLine ? .13 : 0), 0, 1));
    const stance = ownLine === "support" ? .88 : ownLine === "oppose" ? .12
      : .22 + (group !== "independent" && partyFavours[group] === issue ? .29 : 0)
        + (amended ? .20 : 0) + (group === "independent" ? 0 : committeeHelp)
        + state.integrity * .002 + pathRoll(life, "premium.politics." + key + ".views." + group) * .20;
    present += attend;
    yes += Math.round(attend * limit(stance, 0, 1));
  }
  return { present, yes, ...chamberVote(present, yes) };
}

function legislativeActions(life: GameState, state: PoliticsState, parliament: Parliament, add: AddOption, choice: AddChoice) {
  const bill = parliament.bill;
  const update = (next: Parliament["bill"]): PoliticsPatch => ({ parliament: { ...parliament, bill: next } });
  if (!bill) {
    for (const issue of issues) if (!state.programs.includes(issue)) add("assembly.bill." + issue,
      label(t("Внеси законопроект · ", "Introduce a bill · "), issueTitles[issue]), update({ issue, stage: "committee" }),
      t("Законопроектът е изпратен в комисия. Можеш да предложиш поправка и да потърсиш подкрепа.",
        "The bill went to committee. You can propose an amendment and seek backing."));
    return;
  }
  if (currentGroup(state)) for (const partyLine of ["support", "oppose"] as const) {
    if (bill.partyLine === partyLine) continue;
    choice("assembly.party." + partyLine, partyLine === "support" ? t("Поискай групата да подкрепи проекта", "Seek group backing for the bill")
      : t("Предложи групата да се противопостави", "Ask your group to oppose the bill"), () => {
      const accepted = state.assemblyRole === "group" || state.support + pathRoll(life, "premium.politics.bill.party." + partyLine) * 38 >= 63;
      return { state: accepted ? { ...state, ...update({ ...bill, partyLine }) } : state,
        text: accepted ? t("Групата прие позицията. Тя ще повлияе на присъствието и на гласовете.", "Your group agreed. Its position will affect attendance and votes.")
          : t("Групата не прие позицията. Депутатите ще преценят поотделно.", "Your group did not agree. Members will decide individually.") };
    });
  }
  if (bill.stage === "committee") {
    if (!bill.amended) add("assembly.bill.amend", t("Внеси поправка след изслушването", "File an amendment after the hearing"),
      update({ ...bill, amended: true }), t("Поправката дава шанс за подкрепа извън групата ти.", "The amendment can win support beyond your group."));
    add("assembly.bill.report", t("Изпрати текста в пленарната зала", "Send the bill to the floor"), update({ ...bill, stage: "plenary" }));
  } else for (const vote of ["for", "against", "abstain"] as const) {
    const labels = { for: t("Гласувай „за“", "Vote in favour"), against: t("Гласувай „против“", "Vote against"),
      abstain: t("Гласувай „въздържал се“", "Abstain") };
    choice("assembly.vote." + vote, labels[vote], () => {
      const tally = legislatureVote(life, state, parliament, "bill." + bill.issue, bill.issue, Boolean(bill.amended), bill.partyLine, vote);
      if (!tally.quorum) return { state: { ...state, ...update({ ...bill, recalled: true }) },
        text: t("Присъстваха " + tally.present + " депутати. Няма кворум. Гласуването се отлага.",
          tally.present + " deputies attended. There was no quorum. The vote is deferred.") };
      return { state: { ...state, ...update(undefined), results: state.results + Number(tally.passed),
        approval: round(state.approval + (tally.passed ? 6 : -3)), programs: tally.passed ? [...state.programs, bill.issue] : state.programs },
        text: t((tally.passed ? "Законопроектът е приет." : "Законопроектът е отхвърлен.") + " За: " + tally.yes + " от "
          + tally.present + ". Нужни: " + tally.required + ".",
          (tally.passed ? "The bill passed." : "The bill was rejected.") + " In favour: " + tally.yes + " of " + tally.present
          + ". Required: " + tally.required + ".") };
    }, state.usedAge === life.age && state.used.some(id => id.startsWith("assembly.vote."))
      ? t("Следващото заседание ще е догодина.", "The next sitting is next year.") : undefined);
  }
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
    const nomination = requiresGroup && partyBlock ? partyBlock : nominationBlock;
    if (state.rules && !state.nominatedRoles?.includes(role)) {
      add("assembly.nominate." + role, label(t("Поискай издигане · ", "Seek a nomination · "), assemblyTitles[role]),
        { nominatedRoles: [...(state.nominatedRoles ?? []), role] }, role === "group"
          ? t("Парламентарната група ще гласува за ръководството си.", "Your parliamentary group will vote on its leadership.")
          : t("Кандидатурата отива в пленарната зала.", "Your nomination goes to the floor."), nomination);
      continue;
    }
    choice("assembly.role." + role, label(t("Кандидатирай се · ", "Stand for · "), assemblyTitles[role]), () => {
      const yes = internal
        ? Math.min(seatCount, Math.round(seatCount * (.32 + state.support * .004 + pathRoll(life, "premium.politics.group-lead") * .4)))
        : Math.min(240, Math.round(seatCount + (240 - seatCount) * (.20 + state.support * .004
          + pathRoll(life, "premium.politics.chamber-role." + role) * .26)));
      const threshold = internal ? Math.floor(seatCount / 2) + 1 : 121;
      const won = yes >= threshold;
      return { state: { ...state, ...(won ? { assemblyRole: role, ...(state.rules && { assemblySponsor: role === "speaker" ? undefined : group }) } : {}),
        ...(state.rules && { nominatedRoles: state.nominatedRoles?.filter(entry => entry !== role) }),
        support: round(state.support + (won ? 3 : 1)) },
        text: won ? label(t("Избраха те · ", "You were elected · "), assemblyTitles[role])
          : t("Кандидатурата за съответната длъжност получи " + yes + " от нужните " + threshold + " гласа.",
            "The nomination got " + yes + " of the " + threshold + " votes needed.") };
    }, nomination);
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
  if (state.rules && state.assemblyRole === "speaker") add("assembly.speaker.agenda",
    t("Насрочи извънредно заседание", "Schedule an extraordinary sitting"),
    { approval: round(state.approval + 4), publicTrust: round(state.publicTrust + 3) });
  if (state.rules && state.assemblyRole === "deputySpeaker") add("assembly.deputy.coordinate",
    t("Координирай заседание със заместване", "Coordinate a sitting in the Speaker's absence"),
    { support: round(state.support + 3), integrity: round(state.integrity + 3) });
  if (state.rules) legislativeActions(life, state, parliament, add, choice);
  else for (const issue of issues) if (!state.programs.includes(issue)) {
    choice("assembly.bill." + issue, label(t("Внеси законопроект · ", "Introduce a bill · "), issueTitles[issue]),
      () => deliverProject(life, state, issue, state.assemblyRole === "committee" ? 4 : 0));
  }
  if (group && state.rules) choice("assembly.leave-group", t("Напусни парламентарната група", "Leave the parliamentary group"), () => {
    const next = recordGroupDeparture(state, group, true);
    return { state: next, text: groupQualifies(parliament.seats[group] - 1)
      ? t("Запазваш депутатския мандат. Прекратяват се правата, зависещи от групата.", "You retain your seat. Group-dependent rights end.")
      : t("Групата падна под десет души и се разпусна. Депутатските мандати остават.", "The group fell below ten members and dissolved. Its members keep their seats.") };
  });
  else if (group) {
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
    for (const portfolio of issues) if (state.service >= 1 && invited) {
      if (state.rules) {
        choice("minister." + portfolio, label(t("Премини през избор за ресор · ", "Stand for a ministerial portfolio · "), issueTitles[portfolio]),
          () => {
            const coalition = formation.coalition ?? [];
            const present = 165 + Math.floor(pathRoll(life, "premium.politics.portfolio.attendance") * 76);
            const yes = Math.min(present, Math.round(coalition.reduce((sum, party) => sum + parliament.seats[party], 0)
              * .86 + state.integrity * .20));
            const vote = chamberVote(present, yes);
            return vote.passed ? { state: { ...state, ...appointmentPatch(life, state, "minister", parliament.until, portfolio, coalition) },
              text: t("НС избра министъра. Депутатските ти правомощия са прекъснати до края на назначението.",
                "Parliament elected the minister. Your parliamentary powers are suspended until the appointment ends.") }
              : { state, text: t("НС отхвърли кандидатурата за ресора. Продължаваш като депутат.",
                "Parliament rejected the portfolio nomination. You remain a deputy.") };
          }, electionEmploymentBlock(life, state) ?? candidacyBlock("deputy", civicEligibility(life, state.civic)));
        continue;
      }
      add("minister." + portfolio,
      label(t("Приеми ресор · ", "Accept portfolio · "), issueTitles[portfolio]),
      { assemblyRole: undefined, portfolio, programs: [], executive: { role: "minister", from: life.age, until: parliament.until } },
      t("НС избра кабинета. Депутатските ти правомощия са прекъснати за срока като министър.",
        "Parliament elected the cabinet. Your parliamentary powers are suspended while you serve as a minister."),
        !mayTakeOffice(life, state) ? t("Приключи несъвместимия договор.", "End the incompatible contract.") : undefined);
    }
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
      { ...(state.rules ? appointmentPatch(life, state, "premier", parliament.until, undefined, coalition)
        : { assemblyRole: undefined, portfolio: undefined, programs: [],
          executive: { role: "premier", from: life.age, until: parliament.until } }),
        parliament: { ...(state.rules ? suspendDeputy(life, state) : parliament), ...parliament,
          ...(state.rules && { replacement: suspendDeputy(life, state)?.replacement }),
          formation: { ...formation, complete: true, coalition } } },
      t("НС избра кабинета със " + coalitionSeats + " гласа по симулираната коалиционна програма.",
        "Parliament elected the cabinet with " + coalitionSeats + " votes on the coalition programme."),
       electionEmploymentBlock(life, state) ?? (state.rules ? candidacyBlock("deputy", civicEligibility(life, state.civic)) : undefined)
         ?? (coalitionSeats >= 121 ? undefined : t("Нужни са 121 гласа при пълна зала.", "You need 121 votes in the full chamber.")));
  }
  choice("cabinet.next." + formation.contender, active === group
    ? t("Върни проучвателния мандат", "Return the exploratory mandate")
    : label(t("Проследи мандата на · ", "Follow the mandate of · "), groupTitles[active]), () => {
    const otherCoalition: Parties[] = [active];
    if (state.rules && active !== group) for (const partner of partyIds) {
      if (partner === active || !groupQualifies(parliament.seats[partner]) || !groupQualifies(parliament.seats[active])) continue;
      if (otherCoalition.reduce((sum, party) => sum + parliament.seats[party], 0) >= 121) break;
      if (pathRoll(life, "premium.politics.other-cabinet." + active + "." + partner) > .51) otherCoalition.push(partner);
    }
    const otherCabinet = active !== group && (state.rules ? otherCoalition.reduce((sum, party) => sum + parliament.seats[party], 0) >= 121
      : parliament.seats[active] >= 121 || pathRoll(life, "premium.politics.other-cabinet." + active) > .64);
    if (otherCabinet) return {
      state: { ...state, ...update({ ...formation, complete: true, coalition: otherCoalition }) },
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

const deputyAlternates = {
  renewal: t("Лора Митрева", "Lora Mitreva"), civic: t("Йоан Велев", "Yoan Velev"),
  regions: t("Боряна Панева", "Boryana Paneva"), social: t("Светослав Нешев", "Svetoslav Neshev"),
};

function electionEmploymentBlock(life: GameState, state: PoliticsState, role?: Office) {
  return !mayTakeOffice(life, state, role) ? t("Приключи несъвместимия договор.", "End the incompatible contract.") : undefined;
}

function suspendDeputy(life: GameState, state: PoliticsState): Parliament | undefined {
  const parliament = state.parliament;
  if (!parliament || state.mandate?.role !== "deputy") return parliament;
  const group = parliament.electedList ?? parliament.group;
  return { ...parliament, replacement: { group, since: life.age, member: group === "independent"
    ? t("Незаето независимо място", "Vacant independent seat") : deputyAlternates[group] } };
}

function appointmentPatch(life: GameState, state: PoliticsState, role: "minister" | "premier", until: number,
  portfolio?: Portfolio, partners: Parties[] = []): PoliticsPatch {
  return { executive: { role, from: life.age, until }, portfolio, programs: [], assemblyRole: undefined, assemblySponsor: undefined,
    parliament: suspendDeputy(life, state), cabinetProposal: undefined,
    cabinetSupport: { seats: state.parliament ? partners.reduce((sum, party) => sum + (state.parliament?.seats[party] ?? 0), 0) : 131,
      partners, budget: "pending" } };
}

function finishCabinet(state: PoliticsState, entire: boolean): PoliticsPatch {
  if (!state.rules) return {};
  const parliament = state.parliament;
  return { cabinetSupport: undefined, parliament: parliament && { ...parliament, replacement: undefined,
    formation: entire && parliament.formation
      ? { ...parliament.formation, complete: false, contender: 0, coalition: undefined } : parliament.formation } };
}

function executiveActions(life: GameState, state: PoliticsState, office: Appointment, add: AddOption, choice: AddChoice) {
  add("executive.resign", t("Оттегли се от назначението", "Resign from the appointment"),
    { ...finishCabinet(state, office.role === "premier"), executive: undefined, portfolio: undefined, nomination: undefined, mission: undefined, programs: [],
      ...(state.rules && { household: undefined }),
      returned: office.role === "ambassador" ? life.age : state.returned, legacyOffice: undefined },
    office.role === "ambassador" ? t("Приключи дипломатическата мисия и се върна в България.", "You ended the diplomatic mission and returned to Bulgaria.")
      : t("След оставката приключва изпълнителната ти роля.", "Your executive role ends after resignation."),
    state.legacyOffice ? t("Използвай оставката от основния договор в меню „Работа“.", "Use resignation on the original contract in the Work menu.") : undefined);
  if (office.role === "ambassador") {
    const household = state.household;
    if (state.rules && household && !household.decision) {
      add("diplomacy.family.together", t("Подготви преместване на домакинството", "Arrange a household move"),
        { household: { ...household, decision: "together" } },
        t("Уреди жилище и училище. Семейството ще живее с теб по време на мисията.",
          "You arranged housing and schooling. Your household will live with you during the posting."),
        life.cash < 250_000 ? t("Преместването струва 2500 евро. Можеш да планираш посещения.", "The move costs €2,500. You can plan visits instead.") : undefined,
        -250_000);
      add("diplomacy.family.visits", t("Остави домакинството в България и уговори посещения", "Keep the household in Bulgaria and arrange visits"),
        { household: { ...household, decision: "visits" } },
        t("Училището и работата остават в България. Семейството ще пътува на посещения.",
          "Work and school stay in Bulgaria. The family will travel for visits."));
    }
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
  if (office.role === "premier" && state.rules) cabinetVotes(life, state, add, choice);
  else if (office.role === "premier") choice("executive.confidence", t("Поискай парламентарно доверие", "Request a vote of confidence"), () => {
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

function cabinetVotes(life: GameState, state: PoliticsState, add: AddOption, choice: AddChoice) {
  const support = state.cabinetSupport ?? { seats: 121, partners: [], budget: "pending" };
  const partySize = (party: Parties) => state.parliament?.seats[party] ?? 0;
  const governmentFalls = (outcome: Text): { state: PoliticsState; text: Text } => ({
    state: { ...state, ...finishCabinet(state, true), executive: undefined, portfolio: undefined, legacyOffice: undefined,
      opposition: true, approval: round(state.approval - 5) },
    text: outcome,
  });
  choice("executive.budget", t("Внеси държавния бюджет", "Submit the state budget"), () => {
    const present = 171 + Math.floor(pathRoll(life, "premium.politics.budget.present") * 70);
    const yes = Math.round(limit(support.seats * .74 + state.approval * .32
      + (pathRoll(life, "premium.politics.budget.vote") - .5) * 28, 0, present));
    const result = chamberVote(present, yes);
    const cabinetSupport = { ...support, seats: Math.round(limit(support.seats + (result.passed ? 4 : -18), 0, 240)),
      budget: result.passed ? "passed" as const : "rejected" as const };
    return { state: { ...state, cabinetSupport, approval: round(state.approval + (result.passed ? 4 : -7)) },
      text: result.passed ? t("Бюджетът мина с " + yes + " гласа. Коалицията укрепна.", "The budget passed with " + yes + " votes. The coalition gained support.")
        : t("Бюджетът беше отхвърлен с " + yes + " гласа „за“. Загуби подкрепа. Можеш да поискаш доверие или да подадеш оставка.",
          "The budget failed with " + yes + " votes in favour. You lost backing. Request confidence or resign.") };
  });
  for (const party of support.partners) {
    if (party === state.parliament?.group || partySize(party) === 0) continue;
    choice("executive.partner." + party, label(t("Отговори на условие от · ", "Decline a demand from · "), groupTitles[party]), () => {
      const remaining = Math.max(0, support.seats - partySize(party));
      return { state: { ...state, cabinetSupport: { ...support, seats: remaining, partners: support.partners.filter(id => id !== party) },
        approval: round(state.approval - 3) }, text: t("Партньорът напусна коалицията. Подкрепа в НС: " + remaining + " депутати.",
          "The partner left the coalition. Parliamentary backing: " + remaining + " members.") };
    });
  }
  if (support.budget === "rejected") add("executive.budget.compromise",
    t("Договори бюджетни поправки с партньорите", "Negotiate budget amendments with partners"),
    { cabinetSupport: { ...support, seats: Math.min(240, support.seats + 12), budget: "pending" }, integrity: round(state.integrity - 2) });
  choice("executive.confidence", t("Поискай парламентарно доверие", "Request a vote of confidence"), () => {
    const present = 170 + Math.floor(pathRoll(life, "premium.politics.confidence.present") * 71);
    const yes = Math.round(limit(support.seats * .76 + (state.approval - 44) * .58
      + (pathRoll(life, "premium.politics.confidence") - .5) * 26, 0, present));
    if (!chamberVote(present, yes).passed) return governmentFalls(t("НС отказа доверие с " + yes + " гласа „за“. Кабинетът подаде оставка.",
      "The government lost its confidence vote with " + yes + " votes in favour and resigned."));
    return { state: { ...state, approval: round(state.approval + 4) },
      text: t("Кабинетът получи доверие с " + yes + " от " + present + " присъстващи.", "The government won confidence with " + yes + " of " + present + " present.") };
  }, state.legacyOffice ? t("Този кабинет е започнат по старите правила.", "This government began under the previous rules.") : undefined);
  if (support.seats < 120) choice("executive.no-confidence", t("Премини през внесен вот на недоверие", "Face the opposition's no-confidence motion"), () => {
    const votes = Math.min(240, 240 - support.seats);
    if (chamberVote(240, votes, true).passed) return governmentFalls(t("Вотът на недоверие мина със " + votes + " гласа. Кабинетът подаде оставка.",
      "The no-confidence motion passed with " + votes + " votes. The government resigned."));
    return { state, text: t("Вотът на недоверие не събра нужното мнозинство.", "The no-confidence motion failed.") };
  });
}

function diplomatActions(life: GameState, state: PoliticsState, add: AddOption, choice: AddChoice) {
  if (state.rules) {
    diplomatActionsV2(life, state, add, choice);
    return;
  }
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

function householdMembers(life: GameState): PeopleId[] {
  const partner = life.lifeSystems.family.partner;
  const residents: PeopleId[] = partner && !life.deceased[partner] ? [partner] : [];
  if (hasLivingChildren(life)) life.lifeSystems.family.childProfiles.forEach((_, index) => {
    const id = "child-" + index as PeopleId;
    if (!life.deceased[id] && (personAge(life, id) ?? 18) < 18) residents.push(id);
  });
  return residents;
}

function diplomatActionsV2(life: GameState, state: PoliticsState, add: AddOption, choice: AddChoice) {
  const nationality = civicEligibility(life, state.civic).citizenship;
  const nationalityBlock = nationality !== "bulgarian-born" && nationality !== "bulgarian"
    ? t("Службата изисква българско гражданство без друго гражданство.", "The service requires Bulgarian citizenship with no other citizenship.") : undefined;
  const graduated = Boolean(life.path?.university.degrees.length);
  const academicBlock = !graduated
    ? t("Нужно е завършено висше образование.", "Complete a university degree first.") : undefined;
  const nomination = state.nomination;
  if (nomination) {
    choice("diplomacy.agrément", t("Провери отговора на приемащата държава", "Check the host country's response"), () => {
      const accepted = .35 + state.diplomaticRank * .07 + state.integrity * .0018
        + (state.diplomaticProject ? .07 : 0) > pathRoll(life, "premium.politics.agrement." + nomination.post);
      if (!accepted) return { state: { ...state, nomination: undefined, rejectedMission: nomination.post },
        text: t("Приемащата държава отказа агреман. Можеш да поискаш друга мисия или да поемеш проект в България.",
          "The host country declined agrément. Seek a different posting or take up a project in Bulgaria.") };
      const members = householdMembers(life);
      return { state: { ...state, executive: { role: "ambassador", from: life.age, until: life.age + 4 },
        mission: nomination.post, nomination: undefined, rejectedMission: undefined,
        household: members.length ? { age: life.age, members } : undefined },
        text: label(t("След агремана президентът подписа указ за мисията в ", "After agrément the president appointed you to "),
          posts[nomination.post]) };
    }, life.age <= nomination.age ? t("Отговорът пристига през следващата година.", "The response comes next year.")
      : nationalityBlock ?? electionEmploymentBlock(life, state));
    return;
  }
  if (state.diplomaticRank < 4) choice("diplomacy.prepare", state.diplomaticRank === 0
    ? t("Кандидатирай се в конкурс за дипломатическата служба", "Enter the diplomatic service competition")
    : t("Кандидатирай се за следващ дипломатически ранг", "Compete for the next diplomatic rank"), () => {
      const passed = life.stats.brains * .009 + (state.diplomaticProject ? .14 : 0)
        + pathRoll(life, "premium.politics.diplomacy") >= .78;
      return { state: { ...state, diplomaticRank: state.diplomaticRank + Number(passed) },
        text: passed ? t("Издържа етапа. Започваш следващия ранг в дипломатическата служба.", "You passed and advanced in the diplomatic service.")
          : t("Не премина конкурса. Опитай след нова подготовка.", "You did not pass. Try again after further preparation.") };
    }, life.age < 22 ? t("В игровия конкурс се влиза от 22 г.", "In this game the competition opens at 22.")
      : nationalityBlock ?? academicBlock);
  if (state.rejectedMission || state.diplomaticRank > 0) add("diplomacy.project",
    t("Поеми международен проект от България", "Lead an international project from Bulgaria"),
    { diplomaticProject: true, integrity: round(state.integrity + 3), publicTrust: round(state.publicTrust + 4),
      ...(state.rejectedMission && { results: state.results + 1 }) },
    t("Проектът дава нов опит за дипломатически конкурс или за друга мисия.", "The project builds experience for another posting or service competition."));
  const exception = state.diplomaticRank === 0 && state.integrity >= 82 && state.publicTrust >= 72 && state.results >= 2;
  if (state.diplomaticRank >= 4 || exception) for (const [post, name] of Object.entries(posts) as [keyof typeof posts, Text][]) {
    if (state.rejectedMission === post) continue;
    const spot = Math.floor(pathRoll(life, "premium.politics.diplomat-quota." + post) * 5) === 0;
    add("diplomacy.propose." + post, label(exception
      ? t("Предложение извън дипломатическата служба · ", "External nomination · ")
      : t("Предложение за дипломатическа мисия · ", "Nomination for a diplomatic posting · "), name),
      { nomination: { post, age: life.age } },
      t("Министерският съвет одобри предложението. Приемащата държава трябва да даде агреман.",
        "The Council of Ministers approved the nomination. The receiving country must grant agrément."),
      nationalityBlock ?? academicBlock ?? (exception && !spot
        ? t("Няма свободна позиция в квотата за външни кандидати.", "No slot is available within the limit for external appointees.") : undefined));
  }
  if (state.cabinetProposal) {
    const proposal = state.cabinetProposal;
    choice("expert.vote", t("Премини през гласуването в Народното събрание", "Proceed to Parliament's vote"), () => {
      const vote = chamberVote(proposal.present, proposal.votes);
      return vote.passed ? { state: { ...state, ...appointmentPatch(life, state, "minister", life.age + 3, proposal.portfolio) },
        text: t("НС одобри експертната ти кандидатура. Встъпваш като министър извън депутатска листа.",
          "Parliament approved your expert nomination. You become a minister without holding a parliamentary seat.") }
        : { state: { ...state, cabinetProposal: undefined }, text: t("НС отхвърли експертната кандидатура.",
          "Parliament rejected the expert nomination.") };
    }, electionEmploymentBlock(life, state) ?? candidacyBlock("deputy", civicEligibility(life, state.civic)));
  } else if (state.service >= 3 || (state.support >= 40 && state.integrity >= 79 && state.results >= 2)) {
    for (const portfolio of issues) {
      const present = 175 + Math.floor(pathRoll(life, "premium.politics.expert.present") * 66);
      const votes = Math.round(limit(66 + state.integrity * .48 + state.service * 3 + state.results * 3
        + (pathRoll(life, "premium.politics.expert." + portfolio) - .5) * 26, 0, present));
      add("expert.minister." + portfolio, label(t("Приеми номинация за експертен министър · ", "Accept an expert minister nomination · "), issueTitles[portfolio]),
        { cabinetProposal: { age: life.age, portfolio, present, votes } },
        t("Министър-председателят предложи кандидатурата ти. Решението е на Народното събрание.",
          "The Prime Minister proposed your nomination. Parliament makes the decision."),
        candidacyBlock("deputy", civicEligibility(life, state.civic)));
    }
  }
}

export function commerceRestricted(life: GameState, rules: 1 | 2 = 2): boolean {
  if (life.politicalOffice) return Boolean(politicalEmploymentBlock(life));
  const state = life.premium?.politics;
  const legacy = life.path?.work.job?.special;
  return (rules === 2 && state?.rules === 2 && state.mandate?.role === "mayor")
    || isPresidency(state?.mandate?.role) || state?.executive?.role === "minister"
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

export function politicsView(life: GameState, saved?: PoliticsState, rules: PremiumRules = 2): PremiumView {
  const state = withRules(life, saved, rules);
  const facts = [t("Подкрепа " + state.support + " · Почтеност " + state.integrity + " · Одобрение " + state.approval,
    "Support " + state.support + " · Integrity " + state.integrity + " · Approval " + state.approval),
    t("Години служба " + state.service + " · Резултати " + state.results,
      "Years in office " + state.service + " · Results " + state.results)];
  const media = politicalMediaSummary(life);
  if (media) facts.push(media);
  if (state.rules && life.age >= 16 && !life.finished) facts.push(politicalPreparation(life).detail);
  if (state.campaign) {
    const campaign = state.campaign;
    facts.push(t("Кампания за " + officeTitles[campaign.role].bg + " · Избори на " + campaign.election + " г. · " + issueTitles[campaign.issue].bg,
      "Campaign for " + officeTitles[campaign.role].en + " · Election at age " + campaign.election + " · " + issueTitles[campaign.issue].en));
    const partner = runningMateName(life, campaign);
    if (partner) facts.push(label(t("Кандидатска двойка с ", "Running mate: "), partner));
    if (state.rules) facts.push(campaign.registered
      ? t("Кандидатурата е регистрирана.", "The candidacy is registered.") : t("Предстои регистрация.", "Registration is pending."));
  }
  if (state.mandate) facts.push(label(t(state.executive ? "Прекъснат мандат · " : "Избран мандат · ",
    state.executive ? "Suspended mandate · " : "Elected office · "), officeTitles[state.mandate.role]));
  if (state.executive) facts.push(label(t("Назначение · ", "Appointment · "), officeTitles[state.executive.role]));
  const office = state.executive ?? state.mandate;
  if (office) {
    const priority = state.executive ? state.portfolio : state.agenda;
    if (priority) facts.push(label(t("Приоритет на мандата · ", "Term priority · "), issueTitles[priority]));
    const update = politicalOfficeUpdate(life, office.from);
    if (update) facts.push(t(`${update.label.bg} · ${update.value.bg}`, `${update.label.en} · ${update.value.en}`));
  }
  if (state.assemblyRole) facts.push(assemblyTitles[state.assemblyRole]);
  if (state.parliament && state.mandate?.role === "deputy") {
    const seats = state.parliament.seats;
    const breakdown = Object.entries(seats).filter(([, count]) => count > 0) as [Group, number][];
    facts.push(t(breakdown.map(([group, count]) => groupTitles[group].bg + " " + count).join(" · "),
      breakdown.map(([group, count]) => groupTitles[group].en + " " + count).join(" · ")));
  }
  if (state.challenge?.age === life.age) facts.push(challenges[state.challenge.id].detail);
  if (state.mission) facts.push(label(t("Дипломатическа мисия · ", "Diplomatic posting · "), posts[state.mission]));
  if (state.rules) {
    if (state.parliament?.replacement) facts.push(label(t("Временно заместване · ", "Temporary replacement · "), state.parliament.replacement.member));
    if (state.parliament?.bill) facts.push(label(state.parliament.bill.stage === "committee"
      ? t("Законопроект в комисия · ", "Bill in committee · ") : t("Законопроект в пленарна зала · ", "Bill on the floor · "),
    issueTitles[state.parliament.bill.issue]));
    if (state.cabinetSupport) facts.push(t("Парламентарна подкрепа за кабинета · " + state.cabinetSupport.seats,
      "Parliamentary support for the cabinet · " + state.cabinetSupport.seats));
    if (state.officeOffer) facts.push(label(t("Преди встъпване · ", "Before taking office · "), officeSettlementText(state.officeOffer.settlement)));
    if (state.household?.decision) facts.push(state.household.decision === "together"
      ? t("Домакинството е с теб на мисията.", "Your household is with you on the posting.")
      : t("Домакинството живее в България и пътува на посещения.", "Your household stays in Bulgaria and travels for visits."));
    if (state.civic?.privateAbroadSince !== undefined) facts.push(t("Адрес за изборите · частно пребиваване в чужбина",
      "Electoral address · private residence abroad"));
  }
  if (office) facts.push(t("Край на срока на " + office.until + " г.", "Term ends at age " + office.until + "."));
  return { facts, actions: options(life, state).map(({ run: _, ...action }) => action) };
}

export function applyPolitics(life: GameState, saved: PoliticsState | undefined, id: string, _input?: string, rules: PremiumRules = 2): PremiumUpdate<PoliticsState> | null {
  const state = withRules(life, saved, rules);
  const match = options(life, state).find(action => action.id === id);
  return match && !match.disabled ? stageOffice(life, state, match.run()) : null;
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
      mission: undefined, nomination: undefined, ...(state.rules && { ...finishCabinet(state, true), officeOffer: undefined,
        household: undefined, ticketContact: undefined, cabinetProposal: undefined }) }, events };
  }
  const hasLegacyJob = life.path?.work.job?.special?.kind === "politics" && state.legacyOffice !== undefined;
  const role = oldExecutive && life.age >= oldExecutive.from ? oldExecutive.role
    : oldMandate && life.age >= oldMandate.from ? oldMandate.role : undefined;
  let cashDelta = role && !hasLegacyJob ? pay[role] : 0;
  let statsDelta: PremiumYear<PoliticsState>["statsDelta"];
  const next: PoliticsState = { ...state, service: state.service + Number(role !== undefined), usedAge: nextAge, used: [], challenge: undefined };
  if (oldExecutive && (oldExecutive.until <= nextAge || state.legacyOffice && !hasLegacyJob)) {
    next.executive = undefined;
    next.portfolio = undefined;
    next.legacyOffice = undefined;
    if (state.rules) Object.assign(next, finishCabinet(state, oldExecutive.role === "premier"));
    if (oldExecutive.role === "ambassador") {
      next.mission = undefined;
      next.returned = nextAge;
      if (state.rules) next.household = undefined;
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
    if (state.rules) {
      next.assemblySponsor = undefined;
      next.nominatedRoles = undefined;
      next.ticketContact = undefined;
    }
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
    if (state.rules) next.lastLoss = state.campaign.role;
    events.push({ id: "missed-election", text: t("Кампанията приключи след пропуснат изборен ден.", "Your campaign ended after missing election day.") });
  }
  if (state.rules) {
    if (state.officeOffer) {
      next.officeOffer = undefined;
      if (state.officeOffer.role === "ambassador") next.nomination = undefined;
      events.push({ id: "office-offer-expired", text: t("Не встъпи в срока и предложението отпадна.",
        "You missed the deadline to take office and the offer expired.") });
    }
    if (state.cabinetProposal) {
      next.cabinetProposal = undefined;
      events.push({ id: "expert-offer-expired", text: t("НС не гласува кандидатурата ти преди края на сесията.",
        "Parliament did not vote on your nomination before the session ended.") });
    }
    const household = state.household;
    if (role === "ambassador" && household?.members.length && next.household) {
      const decision = household.decision ?? "visits";
      next.household = { ...household, decision };
      const cost = decision === "visits" ? Math.min(80_000, Math.max(0, life.cash)) : 0;
      cashDelta -= cost;
      statsDelta = { joy: decision === "together" ? 2 : cost < 80_000 ? -3 : -1 };
      events.push({ id: "mission-household", text: decision === "together"
        ? t("Домакинството се установи в приемащата страна. Децата и партньорът ти са с теб за срока на мисията.",
          "Your household settled in the host country and remains with you for the posting.")
        : t("Домакинството остана в България. Посещенията и разстоянието се отразиха на бюджета и настроението ти.",
          "Your household stayed in Bulgaria. Visits and time apart affected your budget and mood.") });
    }
    const ownGroup = currentGroup(next);
    if (next.mandate?.role === "deputy" && ownGroup && !next.executive
      && pathRoll(life, "premium.politics.group-resignation." + ownGroup) < .12) {
      Object.assign(next, recordGroupDeparture(next, ownGroup, false));
      const dissolved = !currentGroup(next);
      events.push({ id: "group-resignation", text: dissolved
        ? t("Колега напусна и групата падна под десет депутати. Тя се разпусна, а мандатите ви остават.",
          "A colleague left and the group fell below ten members. It dissolved and you retained your seat.")
        : t("Депутат напусна групата. Гласът му вече е независим.", "A deputy left the group and now sits as an independent.") });
    }
  }
  const tookOfficeAt = (oldExecutive ?? oldMandate)?.from;
  const hasPublicDuty = state.used.some(id => /^(local\.|assembly\.|cabinet\.|executive\.|diplomacy\.|president\.|vice\.|circle\.project\.)/.test(id));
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
  return { state: next, cashDelta, ...(statsDelta && { statsDelta }), events };
}

export function politicsAgenda(life: GameState, state: PoliticsState | undefined): PremiumAgendaEvent[] {
  if (!state?.rules || life.finished) return [];
  const events: PremiumAgendaEvent[] = [];
  function add(id: string, action: string, title: Text, detail: Text, cause: Text, dueAge: number,
    priority: PremiumAgendaEvent["priority"], participants: readonly PeopleId[] = [], resources: readonly string[] = []) {
    events.push({ id, pack: "politics", action, title, detail, cause, dueAge, priority,
      ...(participants.length && { participants }), ...(resources.length && { resources }) });
  }
  const campaign = state.campaign;
  if (campaign) {
    const action = campaign.runoff !== undefined ? "runoff.vote" : campaign.registered ? "vote" : "campaign.register";
    const title = campaign.runoff !== undefined ? t("Балотаж", "Election runoff") : campaign.registered
      ? t("Изборен ден", "Election day") : t("Регистрация за избори", "Election registration");
    add("politics.election." + campaign.role + "." + campaign.election + "." + action, action, title,
      label(t("Длъжност · ", "Office · "), officeTitles[campaign.role]), t("Предизборна кампания", "Electoral campaign"), campaign.election,
      "deadline", campaign.contact ? [campaign.contact] : [], ["public-schedule"]);
  }
  if (state.officeOffer) add("politics.office." + state.officeOffer.role + "." + state.officeOffer.age, "office.confirm",
    t("Встъпване в длъжност", "Taking office"), officeSettlementText(state.officeOffer.settlement),
    label(t("Предложена длъжност · ", "Offered office · "), officeTitles[state.officeOffer.role]), state.officeOffer.age, "immediate",
    [], ["public-schedule", "commercial-contracts"]);
  if (state.nomination && !state.officeOffer) add("politics.agrement." + state.nomination.post + "." + state.nomination.age,
    "diplomacy.agrément", t("Отговор за агреман", "Agrément response"), posts[state.nomination.post],
    t("Предложение на Министерския съвет", "Council of Ministers nomination"), state.nomination.age + 1, "deadline");
  if (state.household && !state.household.decision) add("politics.household." + state.household.age, "diplomacy.family.visits",
    t("Домакинството и мисията", "Household during the posting"),
    t("Избери преместване или посещения, преди да планираш първата година.", "Choose relocation or visits before planning the first year."),
    t("Задгранично назначение", "Overseas appointment"), life.age, "family", state.household.members, ["household", "public-schedule"]);
  if (state.presidentVacant && state.mandate?.role === "vicePresident") add("politics.succession." + state.mandate.from, "vice.succeed",
    t("Клетва за остатъка от мандата", "Oath for the rest of the term"), officeTitles.president,
    t("Предсрочно прекратяване на президентските пълномощия", "Early end to presidential powers"), life.age, "immediate",
    state.ticketContact ? [state.ticketContact] : [], ["public-schedule"]);
  if (state.cabinetProposal) add("politics.expert." + state.cabinetProposal.age, "expert.vote",
    t("Гласуване за експертен министър", "Vote for an expert minister"), issueTitles[state.cabinetProposal.portfolio],
    t("Номинация от министър-председателя", "Prime Minister nomination"), state.cabinetProposal.age, "deadline");
  return events;
}

export function settlePoliticsContactDeath(life: GameState, state: PoliticsState, id: PeopleId): PoliticsState {
  if (!state.rules) return state;
  let next = state;
  if (next.campaign?.contact === id) next = next.campaign.runoff !== undefined
    ? { ...next, lastLoss: next.campaign.role, campaign: undefined }
    : { ...next, campaign: { ...next.campaign, contact: undefined, registered: undefined } };
  if (next.ticketContact === id && next.mandate?.role === "vicePresident" && life.age < next.mandate.until)
    next = { ...next, presidentVacant: true, ticketContact: undefined };
  if (next.household?.members.includes(id)) {
    const members = next.household.members.filter(member => member !== id);
    next = { ...next, household: members.length ? { ...next.household, members } : undefined };
  }
  return next;
}
