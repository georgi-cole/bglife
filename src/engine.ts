import { applyContentYear, chooseRemoteContent, drawContentEvent, getRemoteOpportunity, parseResolvedContentEvent, skipRemoteContent, type ContentState, type ResolvedContentEvent } from "./content/runtime.ts";
import { advanceContactLives, weddingInvitation, type ContactRules } from "./contactLives.ts";
import { cleanFirstName } from "./babyNames.ts";
import { getPeopleActivityDefinitions, personVisitDefinition, remoteBranchLabels } from "./peopleActivities.ts";
import { applyNewbornNames, familyPlayEnabled, settleReproductionYear, updateReproduction, type SurnameSource } from "./reproduction.ts";
import { partnerAccountsYear, payPropertySettlement } from "./maritalFinances.ts";
import { advanceFamilyDrama, familyDramaPrompt, startFamilyDrama } from "./familyDrama.ts";
import { backgroundPregnancy, isIntimacyAction } from "./lifeReproduction.ts";
import { advancePregnancy, dismissPregnancyNotice, planPregnancyStage, resolvePregnancyCheck, startPregnancyPlay, terminatePregnancy } from "./pregnancyTimeline.ts";
import { markAnniversaries, trackRelationship } from "./relationships.ts";
import { markMaternityYear, maternityPay, onMaternityLeave, returnFromMaternity } from "./maternity.ts";
import { cities, inCityBg, isCity, type City } from "./cities.ts";
import { generateBirthFamily, isKin, type BirthFamily } from "./birthFamily.ts";
import { cityPaths, jobTypes, studyFields, type Enrollment, type JobId, type SchoolLevel } from "./cityPaths.ts";
import { kinActivities, kinActivityById } from "./kinActivities.ts";
import { automaticAppearance, dispositions, HEIR_CASH, parseLifeProfile, randomBirthCity, talentBonus, type LifeProfile, type NewLifeDraft } from "./lifeProfile.ts";
import { isKnownPerson, personCity, personName, storyPeople, type PeopleId } from "./peopleIdentity.ts";
import { cityChoices, cityEventMemory, getCityEvent, openCityEvent, parseCityEvent, rollCityEvent } from "./cityLife.ts";
import type { CityEventRoll } from "./cityLifeModel.ts";
import { birthEntry, retirementEligible, yearlyMoment } from "./lifeEvents.ts";
import { firstSchoolDay } from "./school.ts";
import { everydayEvents } from "./everydayEvents.ts";
import { childhoodMoment, openChildhoodMoment } from "./childhoodEvents.ts";
import { healthCareCase, mortalityCondition, treatHealth } from "./lifeHealth.ts";
import { heirPickerActivities } from "./inheritanceActivities.ts";
import { healthCareActivities, healthCareIds } from "./lifeCare.ts";
import { farewellActivity, recordContactDeath, settlePeople, type Bereavement, type DeathNotice } from "./lifeLoss.ts";
import { activityOccurrences, capRepeatedStats, recurringSystems, recurringTrust, recurringUses, usesActivityRhythm } from "./activityRhythm.ts";
import { applyPremium, premiumAgenda, premiumView, savedPremiumRules, settlePremiumYear, type PremiumState } from "./premiumGameplay.ts";
import { isPremiumProduct, type PremiumProduct, type PremiumRules } from "./premiumModel.ts";
import { advancePoliticalCircle, type PoliticalCircle } from "./politicalConnections.ts";
import { advancePoliticalOversight, choosePoliticalOfficeDecision, politicalOfficeDecision, startPoliticalOversight, type PoliticalOfficeState } from "./politicalOffice.ts";
import { isAwakenedVampire, vampireDeath, vampireDeathText, vampireYearImpact } from "./premiumVampire.ts";
import { deathCauses, MAX_AGE, rollDeath, type Death } from "./mortality.ts";
import { applySuccessionAward, parseSuccessionAward, restoreHeirSavings, type SuccessionAward } from "./successionEstate.ts";
import { applySuccessionOrigin, parseSuccessionOrigin, type SuccessionOrigin } from "./successionOrigin.ts";
import { actions, hasPendingStoryDecision, scenes } from "./story.ts";
import { canTakeSponsoredRest, sponsoredRest } from "./rewardedRest.ts";
import { parseAvatar, type AvatarTraits } from "./avatar.ts";
import {
  activityDefinitions, applyStats, getLifeActivityDefinition, isRepeatedOuting, lifeActivityOption, startingLifeSystems,
  startingStats, statsChange, type LifeActivityOption, type LifeStats, type LifeSystems, type StatDelta,
} from "./lifeActivities.ts";
import { billText, settleFinances } from "./lifeEconomy.ts";
import { settleAssets } from "./lifeAssets.ts";
import { settleWellbeing, storyStats } from "./lifeWellbeing.ts";
import { closePathYear, pathBudget, relocatePath, resolvePathAction, startPath, type LifePath } from "./lifePath.ts";
import { pathText } from "./pathCatalog.ts";
import { getSpecialDecision, openShortActingContract, openSpecialYear } from "./specialCareers.ts";
import { serviceMonths } from "./employment.ts";
import { drawShortContractEvent, drawWorkEvent, getWorkDecision, queueWorkEvent, type WorkImpact } from "./workplace.ts";
import { applyJusticeAction, reportOfficeCorruption, settleJusticeYear } from "./justice.ts";
import { hasCourtDecision, inCustody, justiceRestriction, type JusticeState } from "./justiceState.ts";
import { advanceCompanions, companionsAtHome } from "./companions.ts";
import { progressionActivities, progressionPrompts, startLifeProgression } from "./lifeProgression.ts";
import { closeHouseholdYear } from "./householdBudget.ts";
import type { HousingCost } from "./householdBudget.ts";
import { isHomeLeaseStart, legacyLeaseStart, settleHomeLease } from "./homeLease.ts";
import { afterPartnerMove, replayDatingActivity } from "./matchmaking.ts";

export { hasPendingStoryDecision } from "./story.ts";
export { lifeHeirLabel, lifePartnerLabel, lifeStatKeys } from "./lifeActivities.ts";
export type { Heir, LifeActivityCategory, LifeActivityOption, LifeStat, LifeStats, Platform } from "./lifeActivities.ts";
export { getEstate } from "./lifeEconomy.ts";

/** All amounts in state or story effects are integer euro cents. */
export type Text = { bg: string; en: string };
export type { City } from "./cities.ts";
export { MAX_AGE } from "./mortality.ts";
export type Housing = "home" | "rumi" | "shared";
export type Career = "student" | "woodcarver" | "qa" | "local-job";
export type PersonId = "rumi" | "niki" | "mentor" | "friend";
export type Condition = {
  city?: City;
  housing?: Housing;
  flags?: string[];
  without?: string[];
  minCash?: number;
};
export type Effect = {
  cash?: number;
  city?: City;
  housing?: Housing;
  career?: Career;
  flags?: string[];
  removeFlags?: string[];
  trust?: Partial<Record<PersonId, number>>;
  person?: PersonId;
  stats?: StatDelta;
};
export type Option = { id: string; label: Text; result: Text; effect?: Effect; when?: Condition };
export type Scene = {
  id: string;
  age: number;
  title: Text;
  body: Text;
  choices: Option[];
  when?: Condition;
  priority?: number;
  requiresWork?: boolean;
};
export type Action = Option & { minAge?: number; maxAge?: number; requiresWork?: boolean };

const pregnancyActions = {
  "pregnancy-test": resolvePregnancyCheck,
  "pregnancy-read": dismissPregnancyNotice,
  "pregnancy-turn": advancePregnancy,
  "pregnancy-end": terminatePregnancy,
  "pregnancy-plan-first": (life: GameState) => planPregnancyStage(life, 0),
  "pregnancy-plan-second": (life: GameState) => planPregnancyStage(life, 1),
};
export type PregnancyAction = keyof typeof pregnancyActions;
type LifeActionRules = { care?: 1; encounter?: 1; rhythm?: 1; marriageSettlement?: 1; leasePricing?: 1 };
export type Command =
  | { age: number; kind: "choice" | "skip-decision"; id: string }
  | ({ age: number; kind: "action"; id: string } & LifeActionRules)
  | { age: number; kind: "path"; id: string; criminalReview?: 1; workEvent?: string; specialEvent?: string }
  | { age: number; kind: "year"; cityEvent?: CityEventRoll | null; workEvent?: string; specialEvent?: string | null; contactLives?: ContactRules; childhood?: 1 | 2; contentEvent?: ResolvedContentEvent | null; care?: 1; nightLife?: 1; companionCare?: 1; grief?: 1; householdPrices?: 1 }
  | { age: number; kind: "end" | "maternity-return" | PregnancyAction }
  | { age: number; kind: "succession-estate"; award: SuccessionAward }
  | { age: number; kind: "handoff-savings" }
  | { age: number; kind: "premium"; rules: PremiumRules; pack: PremiumProduct; id: string; input?: string }
  | { age: number; kind: "name-children"; names: string[]; surname: SurnameSource }
  | { age: number; kind: "justice"; rules: 1; id: string };
export type Memory = {
  age: number;
  city: City;
  kind: "choice" | "action" | "year" | "end" | "event" | "path";
  id: string;
  title: Text;
  text: Text;
  person?: PersonId;
  witnesses: PersonId[];
  cashDelta: number;
  statsDelta?: StatDelta;
  movedTo?: City;
  startedCareer?: Career;
  cityEvent?: CityEventRoll;
  decision?: { choice: Text; situation: Text };
  workImpact?: WorkImpact;
  medicalCare?: true;
  bereavement?: Bereavement;
  deathNotice?: DeathNotice;
  activityTake?: { occurrence: number; firstAge: number };
  finances?: { pay: number; wages: number; essentials: number; housing: number; housingBreakdown?: HousingCost; tuition: number; health: number; obligations: number };
};

export type GameState = {
  seed: number;
  avatar: AvatarTraits | null;
  profile: LifeProfile | null;
  birthFamily: BirthFamily | null;
  birthFamilyVersion?: 1;
  succession?: SuccessionOrigin;
  progressionFrom?: number;
  enrollment: Enrollment | null;
  localJob: JobId | null;
  age: number;
  city: City;
  birthCity: City;
  origin: "birth" | "chapter";
  storyRoute: boolean;
  lifespanStart: number | null;
  careerFrom: number | null;
  path: LifePath | null;
  death: Death | null;
  deceased: Partial<Record<PeopleId, Death>>;
  serviceYears: number;
  retirement: { age: number; payment: number } | null;
  housing: Housing;
  career: Career;
  cash: number;
  deposit: number;
  trust: Record<PersonId, number>;
  flags: string[];
  history: Memory[];
  usedActions: string[];
  skippedDecisions: string[];
  sceneId: string;
  choiceId: string | null;
  commands: Command[];
  finished: boolean;
  endReason: "chapter" | "gaveUp" | "death" | null;
  stats: LifeStats;
  lifeSystems: LifeSystems;
  premium?: PremiumState;
  politicalCircle?: PoliticalCircle;
  politicalOffice?: PoliticalOfficeState;
  justice?: JusticeState;
  content?: ContentState;
};

export const FIRST_AGE = 0;
const CHAPTER_START = 16;
const CHAPTER_END = 26;
const SHARED_DEPOSIT = 40_000;
const MOVE_COST = 16_000;
const FORMAT = "bglife.chapter";
const ORIGINAL_CONTENT = "tryavna-sofia-1";
const LIFESPAN_CONTENT = "bulgarian-lifespan-1";
const FAMILY_CONTENT = "bulgarian-family-1";
const CAREER_CONTENT = "bulgarian-career-1";
const SUCCESSION_CONTENT = "bulgarian-succession-1";

function eligible(s: GameState, filter?: Condition): boolean {
  if (!filter) return true;
  return (!filter.city || filter.city === s.city)
    && (!filter.housing || filter.housing === s.housing)
    && (filter.minCash === undefined || s.cash >= filter.minCash)
    && (!filter.flags || filter.flags.every((flag) => s.flags.includes(flag)))
    && (!filter.without || filter.without.every((flag) => !s.flags.includes(flag)));
}

function sceneForYear(s: GameState): string {
  if (!s.storyRoute || s.age < CHAPTER_START || s.age > CHAPTER_END) return "";
  if (s.path && s.age === 18 && (s.path.school.grade !== 12 || s.path.school.left)) return "";
  const matches = scenes.filter((scene) => scene.age === s.age && eligible(s, scene.when));
  if (matches.length === 0) throw new Error("Missing eligible scene for age " + s.age);
  const eligibleScenes = onMaternityLeave(s) ? matches.filter(scene => !scene.requiresWork) : matches;
  if (!eligibleScenes.length) return "";
  const priority = Math.max(...eligibleScenes.map((scene) => scene.priority ?? 0));
  const pool = eligibleScenes.filter((scene) => (scene.priority ?? 0) === priority);
  // Keep a stable draw even when the player backgrounds or reopens a decision.
  const draw = Math.imul(s.seed ^ Math.imul(s.age, 0x85ebca6b), 0xc2b2ae35) >>> 0;
  return pool[draw % pool.length].id;
}

function randomSeed(): number {
  return globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? (Date.now() >>> 0);
}

function createLife(seed: number, avatar: AvatarTraits | null, birthCity: City, chapter: boolean, profile: LifeProfile | null = null, expandedFamily = false): GameState {
  const stats = startingStats();
  const s: GameState = {
    seed: seed >>> 0, avatar, profile, age: chapter ? CHAPTER_START : FIRST_AGE, city: birthCity,
    birthFamily: profile ? generateBirthFamily(seed >>> 0, birthCity, profile.name, expandedFamily) : null,
    ...(expandedFamily && { birthFamilyVersion: 1 }),
    enrollment: null, localJob: null,
    birthCity, origin: chapter ? "chapter" : "birth",
    storyRoute: birthCity === "tryavna", lifespanStart: chapter ? null : 0, careerFrom: null, path: null,
    death: null, deceased: {}, serviceYears: 0, retirement: null,
    housing: "home", career: "student", cash: chapter ? 70_000 : profile?.wealthy ? HEIR_CASH : 0, deposit: 0,
    trust: { rumi: 60, niki: 45, mentor: 45, friend: 55 },
    flags: [], history: [], usedActions: [], skippedDecisions: [], sceneId: "", choiceId: null, commands: [], finished: false,
    endReason: null, stats: chapter ? stats : applyStats({ ...stats, health: 88, brains: 12 },
      profile?.disposition ? dispositions[profile.disposition].stats : {}), lifeSystems: startingLifeSystems(),
  };
  s.sceneId = sceneForYear(s);
  if (!chapter) s.history.push(birthEntry(s));
  return chapter ? s : startPoliticalOversight(startFamilyDrama(startPregnancyPlay(s)));
}

export function newLife(seed = randomSeed(), avatar: AvatarTraits | null = null, city = randomBirthCity(seed)): GameState {
  return createLife(seed, avatar, city, false);
}

export function newProfileLife(draft: NewLifeDraft, expandedFamily = true): GameState {
  const profile = parseLifeProfile(draft.profile);
  if (!profile) throw new Error("Invalid new life profile");
  const avatar = profile.vip && (draft.avatar.presentation ?? "female") === draft.presentation ? parseAvatar(draft.avatar) : null;
  return createLife(draft.seed, avatar ?? automaticAppearance(draft.presentation, draft.seed), draft.city ?? randomBirthCity(draft.seed), false, profile, expandedFamily);
}

export function newChapterLife(seed = randomSeed(), avatar: AvatarTraits | null = null): GameState {
  return createLife(seed, avatar, "tryavna", true);
}

export function hasStartedLife(s: GameState): boolean {
  return s.avatar !== null || s.commands.length > 0;
}

/** Upgrade the active life at the exact end of its original transcript. */
export function continueLife(s: GameState): GameState {
  if (s.lifespanStart !== null || s.endReason === "gaveUp") return s;
  if (!hasStartedLife(s)) return newLife(s.seed, null, s.birthCity);
  const life = { ...s, lifespanStart: s.commands.length };
  if (s.endReason !== "chapter") return startPoliticalOversight(life);
  const next: GameState = { ...life, age: CHAPTER_END + 1, finished: false, endReason: null };
  const moment = yearlyMoment(next);
  return startPoliticalOversight(settleReproductionYear(moment ? { ...next, history: [...next.history, moment] } : next));
}

/** Attach Career after the previous rules have replayed to the saved checkpoint. */
export function startCareerLife(s: GameState): GameState {
  if (s.path || s.finished || s.lifespanStart === null) return s;
  const path = startPath(s);
  return { ...s, careerFrom: s.commands.length, path,
    ...(s.succession?.career && { serviceYears: Math.floor(serviceMonths(path.work) / 12) }) };
}

const relocationReplies: Record<string, Text> = {
  rumi: pathText("Ключът тежи в джоба ти. Обявите за стаж са в „Кариера“.",
    "The key is heavy in your pocket. Trainee vacancies are in Career."),
  shared: pathText("Остави депозит за стаята. Вече можеш да търсиш работа или следване в София.",
    "You paid the rental deposit. You can now look for work or study in Sofia."),
  stay: pathText("Стефан ти каза да минеш за разговор, ако искаш да кандидатстваш за чирак.",
    "Stefan asked you to drop by if you want to apply for the apprenticeship."),
};

export function getScene(s: GameState): Scene | null {
  const scene = s.finished ? null : scenes.find(item => item.id === s.sceneId) ?? null;
  if (!s.path || scene?.id !== "spare-key") return scene;
  return { ...scene, choices: scene.choices.map(option => {
    const { career: _career, ...effect } = option.effect ?? {};
    return { ...option, effect, result: relocationReplies[option.id] ?? option.result,
      label: option.id === "stay"
        ? s.city === "tryavna" ? pathText("Остани в Трявна", "Stay in Tryavna") : pathText("Върни се в Трявна", "Return to Tryavna")
        : option.label };
  }) };
}

function cashEffect(s: GameState, effect?: Effect): number {
  const leavingShared = effect?.housing !== undefined && effect.housing !== "shared" && s.housing === "shared";
  const leavingLease = effect?.city !== undefined && effect.city !== s.city;
  return (effect?.cash ?? 0) + (leavingShared ? s.deposit : 0) + (leavingLease ? s.lifeSystems.homeLease?.deposit ?? 0 : 0);
}

function available(s: GameState, option: Option): boolean {
  const changingCity = option.effect?.city && option.effect.city !== s.city;
  const student = s.path?.university.student;
  if (changingCity && (s.path?.work.job || (student && !student.paused))) return false;
  const cost = cashEffect(s, option.effect);
  return eligible(s, option.when) && ((s.path !== null && cost >= 0) || s.cash + cost >= 0);
}

export function getChoices(s: GameState): Option[] {
  if (s.finished || justiceRestriction(s) || !hasPendingStoryDecision(s) || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.notice) return [];
  return getScene(s)?.choices.filter((option) => available(s, option)) ?? [];
}

/** The Play button can take the displayed low-commitment choice on behalf of the player. */
export function defaultPlayChoice(s: GameState): Option | undefined {
  if (s.lifeSystems.reproduction.pregnancy?.gestation) return undefined;
  const choices = getChoices(s);
  if (s.sceneId === "spare-key") return choices.find((option) => option.id === "stay");
  return choices.find((option) => (option.effect?.cash ?? 0) >= 0
    && !(option.effect?.city && option.effect.city !== s.city)
    && !(option.effect?.housing && option.effect.housing !== s.housing)
    && !Object.values(option.effect?.trust ?? {}).some((change) => change < 0));
}

export function playYear(s: GameState, expectedAge = s.age): GameState {
  const { pregnancy, naming, notice } = s.lifeSystems.reproduction;
  if (s.age !== expectedAge || s.finished || naming || notice) return s;
  if (pregnancy?.gestation) return doPregnancyAction(s, "pregnancy-turn", expectedAge);
  if (s.lifespanStart !== null && healthCareCase(s)?.severity === "urgent") return s;
  if (!hasPendingStoryDecision(s)) return advance(s, expectedAge);
  const option = defaultPlayChoice(s);
  return option ? advance(choose(s, option.id, expectedAge), expectedAge) : s;
}

export function yearRecap(s: GameState, age: number) {
  const entries = s.history.filter((entry) => entry.age === age);
  const budget = entries.find((entry) => entry.kind === "year");
  if (!budget) return null;
  const cashDelta = entries.reduce((total, entry) => total + entry.cashDelta, 0);
  const laterDelta = s.history.reduce((total, entry) => entry.age > age ? total + entry.cashDelta : total, 0);
  return { age, entries, cashDelta, closingCash: s.cash - laterDelta };
}

const localWork: Action = {
  id: "life.work", label: { bg: "Започни работа", en: "Start a job" },
  result: { bg: "Прие предложение за работа в града и вече имаш постоянен доход.",
    en: "You accepted an offer from a local employer and now have a regular income." },
  effect: { career: "local-job" },
};

const retire: Action = {
  id: "life.retire", label: { bg: "Пенсионирай се", en: "Retire" },
  result: { bg: "Приключи последната си смяна. От тази година основният ти доход е пенсията.",
    en: "You finished your last shift. From this year, your pension is your main source of income." },
};

function studyActions(s: GameState): Action[] {
  let level: SchoolLevel;
  if (s.age >= 14 && s.age < 19) level = "secondary";
  else if (s.age >= 19 && s.age <= 24 && s.career === "student") level = "higher";
  else return [];
  const previous = s.enrollment && cityPaths[s.enrollment.city].schools[s.enrollment.index];
  if (previous?.level === level) return [];
  return cityPaths[s.city].schools.flatMap((school, index) => school.level !== level ? [] : [{
    id: `life.study.${index}.${school.field}`,
    label: { bg: school.name.bg + " · " + studyFields[school.field].bg, en: school.name.en + " · " + studyFields[school.field].en },
    result: { bg: "Записа се в " + school.name.bg + ".", en: "You enrolled at " + school.name.en + "." },
  }]);
}

function workActions(s: GameState): Action[] {
  if (s.sceneId || s.age < 19 || s.retirement || s.career !== "student" || s.localJob || onMaternityLeave(s)) return [];
  if (!s.profile) return [localWork];
  if (s.enrollment && s.enrollment.graduationAge > s.age) return [];
  return cityPaths[s.city].jobs.map(id => ({
    ...localWork, id: "life.work." + id, label: jobTypes[id].label,
    result: { bg: "Започна работа на позиция „" + jobTypes[id].label.bg + "“.",
      en: "You started a new job as " + jobTypes[id].label.en + "." },
  }));
}

export function getActions(s: GameState): Action[] {
  if (s.finished || justiceRestriction(s) || hasPendingStoryDecision(s) || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.notice) return [];
  const onLeave = onMaternityLeave(s);
  const availableActions = s.sceneId ? actions.filter((action) =>
    s.age >= (action.minAge ?? CHAPTER_START) && s.age <= (action.maxAge ?? CHAPTER_END)
    && (!onLeave || !action.requiresWork)
    && (!s.path || action.id !== "extra-shift" || s.path.work.job?.job.startsWith("sofia-qa"))
    && !s.usedActions.includes(action.id) && available(s, action),
  ) : [];
  if (s.lifespanStart !== null && !s.path) {
    if (s.profile) availableActions.push(...studyActions(s));
    availableActions.push(...workActions(s));
    if (s.retirement === null && retirementEligible(s)) availableActions.push(retire);
  }
  return availableActions;
}

export function movingCost(s: GameState): number {
  return Math.max(0, MOVE_COST - s.deposit - (s.lifeSystems.homeLease?.deposit ?? 0));
}

export function moveBlocker(s: GameState, city: City): Text | null {
  const restriction = justiceRestriction(s);
  if (restriction) return restriction;
  if (s.finished || s.lifespanStart === null || s.age < 18) return {
    bg: "Можеш да се преместиш самостоятелно от 18 години.",
    en: "You can move independently from age 18.",
  };
  if (s.lifeSystems.reproduction.naming) return { bg: "Първо запиши името на бебето.", en: "Name the new baby first." };
  if (s.lifeSystems.reproduction.notice) return { bg: "Първо виж съобщението за бременността.", en: "Read the pregnancy update first." };
  if (city === s.city) return { bg: "Вече живееш в този град.", en: "You already live in this city." };
  if (s.path) {
    if (s.sceneId === "spare-key" && hasPendingStoryDecision(s))
      return pathText("Първо реши къде да живееш в дневника.", "Resolve the move in your journal first.");
    if (s.path.work.job) return pathText("Първо приключи трудовия си договор.", "End your current employment contract first.");
    const student = s.path.university.student;
    if (student && !student.paused) return pathText("Първо прекъсни или завърши обучението си.", "Pause or finish your current studies first.");
  }
  if (s.usedActions.some(id => id.startsWith("move."))) {
    return { bg: "Можеш да се преместиш веднъж годишно.", en: "You can move once per year." };
  }
  if (s.cash < movingCost(s)) return { bg: "Парите за преместване не стигат.", en: "There is not enough cash to move." };
  return null;
}

function moveTo(s: GameState, city: City): GameState {
  if (moveBlocker(s, city)) return s;
  const town = cities[city].name;
  const leavingJob = !s.path && s.localJob !== null && s.retirement === null;
  const choice: Action = {
    id: "move." + city, label: { bg: "Преместване", en: "Moving home" },
    result: {
      bg: "Премести се " + inCityBg(city) + "." + (s.lifeSystems.homeLease ? " Приключи стария наем и получи депозита си." : ""),
      en: "You moved to " + town.en + "." + (s.lifeSystems.homeLease ? " You ended your old lease and got your deposit back." : ""),
    },
    effect: { city, housing: "home", cash: -MOVE_COST, ...(leavingJob && { career: "student" }),
      ...(s.path && { removeFlags: ["fridays", "ownRoom"] }) },
  };
  return { ...applyOption(s, "action", choice, choice.label), storyRoute: false, sceneId: "", choiceId: null,
    localJob: leavingJob ? null : s.localJob };
}

type BaseBudget = { pay: number; essentials: number; housing: number; net: number };

export function pocketMoney(s: GameState): number {
  return s.lifespanStart === null || s.age < 7 || s.age > 15 ? 0 : s.age < 13 ? 6_000 : 11_500;
}

function baseBudget(s: GameState): BaseBudget {
  const maternity = maternityPay(s);
  if (inCustody(s)) {
    const pay = (s.retirement?.payment ?? 0) + maternity;
    return { pay, essentials: 0, housing: 0, net: pay };
  }
  if (s.age < 19 || s.career === "student") {
    const pay = pocketMoney(s) + maternity;
    return { pay, essentials: 0, housing: 0, net: pay };
  }
  const payScale = s.localJob ? jobTypes[s.localJob].pay : s.city === "sofia" ? 1_380_000 : 1_110_000;
  const salary = { woodcarver: 840_000, qa: 1_080_000, "local-job": payScale }[s.career];
  const livingCosts = s.city === "sofia" ? 660_000 : 510_000;
  const homeCosts = { home: 150_000, rumi: 180_000, shared: 360_000 }[s.housing];
  const retired = s.retirement !== null;
  const pay = (s.retirement?.payment ?? (onMaternityLeave(s) ? 0 : salary)) + maternity;
  const essentials = retired ? Math.round(livingCosts * 0.78) : livingCosts;
  const housing = retired ? Math.round(homeCosts * 0.80) : homeCosts;
  return { pay, essentials, housing, net: pay - essentials - housing };
}

function annualFinances(s: GameState, localPrices = true) {
  const pathFinances = s.path && pathBudget(s, s.path, localPrices);
  const { pay, essentials, housing, net } = pathFinances ?? baseBudget(s);
  const finances = settleFinances(s, net);
  const justicePayment = Math.min(s.justice?.owed ?? 0, 240_000, Math.max(0, s.cash + net - finances.obligations));
  const obligations = finances.obligations + justicePayment;
  return {
    ...finances, pathFinances, justicePayment,
    budget: { pay, essentials, housing, net: net - obligations, obligations },
  };
}

export function annualBudget(s: GameState): { pay: number; essentials: number; housing: number; net: number; obligations: number } {
  return annualFinances(s).budget;
}

function applyEffect(s: GameState, effect?: Effect): GameState {
  if (!effect) return s;
  const newHousing = effect.housing ?? s.housing;
  const deposit = newHousing === "shared" ? (s.housing === "shared" ? s.deposit : SHARED_DEPOSIT) : 0;
  const flags = new Set(s.flags);
  for (const flag of effect.removeFlags ?? []) flags.delete(flag);
  for (const flag of effect.flags ?? []) flags.add(flag);
  const trust = { ...s.trust };
  for (const id of storyPeople) trust[id] = Math.max(0, Math.min(100, trust[id] + (effect.trust?.[id] ?? 0)));
  return {
    ...s, city: effect.city ?? s.city, housing: newHousing, career: effect.career ?? s.career,
    ...(s.lifeSystems.homeLease && effect.city && effect.city !== s.city
      && { lifeSystems: { ...s.lifeSystems, homeLease: undefined } }),
    path: s.path && effect.city && effect.city !== s.city ? relocatePath(s.path, effect.city) : s.path,
    cash: s.cash + cashEffect(s, effect), deposit, flags: [...flags], trust,
  };
}

function applyOption(s: GameState, kind: "choice" | "action", option: Option, title: Text, situation?: Text, rules: LifeActionRules = {}): GameState {
  const result = applyEffect(s, option.effect);
  const desired = applyStats(storyStats(s, result, option, kind), talentBonus(s.profile?.talent, option.id));
  const stats = kind === "action" && isRepeatedOuting(s, option.id) ? s.stats
    : rules.rhythm && recurringUses(s, option.id) > 0 ? capRepeatedStats(s.stats, desired) : desired;
  const witnesses = storyPeople.filter((id) => id === option.effect?.person || option.effect?.trust?.[id] !== undefined);
  const memory: Memory = {
    age: s.age, city: result.city, kind, id: option.id, title, text: option.result,
    person: option.effect?.person, witnesses, cashDelta: result.cash - s.cash, statsDelta: statsChange(s.stats, stats),
    ...(situation && { decision: { choice: option.label, situation } }),
    ...(rules.care && { medicalCare: true }),
    ...(rules.rhythm && { activityTake: {
      occurrence: activityOccurrences(s, option.id),
      firstAge: s.history.find(entry => entry.kind === "action" && entry.id === option.id)?.age ?? s.age,
    } }),
  };
  if (result.city !== s.city) memory.movedTo = result.city;
  if (result.career !== s.career && !option.id.startsWith("move.") && !option.id.startsWith("life.work.")) memory.startedCareer = result.career;
  return afterPartnerMove(s, {
    ...result, stats,
    choiceId: kind === "choice" ? option.id : s.choiceId,
    usedActions: kind === "action" ? [...s.usedActions, option.id] : s.usedActions,
    history: [...s.history, memory],
    commands: [...s.commands, { age: s.age, kind, id: option.id, ...rules }],
  });
}

export function choose(s: GameState, optionId: string, expectedAge = s.age): GameState {
  if (s.age !== expectedAge) return s;
  const scene = getScene(s);
  const option = getChoices(s).find((o) => o.id === optionId);
  return scene && option ? applyOption(s, "choice", option, scene.title) : s;
}

export function skipDecision(s: GameState, id: string, expectedAge = s.age): GameState {
  if (s.finished || s.age !== expectedAge || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.notice) return s;
  const pendingStory = id === s.sceneId && hasPendingStoryDecision(s);
  if (s.skippedDecisions.includes(id) || (!pendingStory && openCityEvent(s)?.entry.id !== id
    && weddingInvitation(s)?.id !== id && familyDramaPrompt(s)?.id !== id
    && openChildhoodMoment(s)?.entry.id !== id && getRemoteOpportunity(s)?.id !== id
    && !progressionPrompts(s).some(prompt => prompt.id === id))) return s;
  return { ...skipRemoteContent(s, id), skippedDecisions: [...s.skippedDecisions, id],
    commands: [...s.commands, { age: s.age, kind: "skip-decision", id }] };
}

export function getCityOpportunity(s: GameState) {
  if (justiceRestriction(s)) return null;
  const open = openCityEvent(s);
  if (!open) return getRemoteOpportunity(s);
  const friendHere = !s.deceased.friend && isKnownPerson(s, "friend") && personCity(s, "friend") === s.city;
  const options = cityChoices(open.event, open.roll).map(choice => {
    const friend = choice.withFriend && friendHere ? personName(s, "friend") : null;
    const effect: Effect = { stats: choice.stats, cash: choice.cash };
    if (friend) {
      effect.person = "friend";
      effect.trust = { friend: 4 };
    }
    const option: Option = {
      id: open.entry.id + "." + choice.id,
      label: choice.label,
      result: friend ? pathText(friend.bg + " · " + choice.outcome.bg, friend.en + " · " + choice.outcome.en) : choice.outcome,
      effect,
    };
    return { option, blocked: !available(s, option), ...(choice.workSample && { workSample: choice.workSample }) };
  });
  return { id: open.entry.id, entry: open.entry, options };
}

export function doAction(s: GameState, actionId: string, expectedAge = s.age): GameState {
  return applyAction(s, actionId, expectedAge);
}

function applyAction(s: GameState, actionId: string, expectedAge: number, replaying = false, rules: LifeActionRules = {}): GameState {
  if (s.age !== expectedAge || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.notice) return s;
  if (actionId === sponsoredRest.id) return canTakeSponsoredRest(s)
    ? applyOption(s, "action", sponsoredRest, sponsoredRest.label) : s;
  if (actionId.startsWith("remote-content.")) return chooseRemoteContent(s, actionId);
  if (actionId.startsWith("childhood.")) {
    const scene = openChildhoodMoment(s);
    const option = scene?.choices.find(choice => choice.id === actionId);
    return scene && option ? applyOption(s, "action", option, scene.entry.title, scene.entry.text) : s;
  }
  if (actionId.startsWith("city-life.")) {
    const opportunity = getCityOpportunity(s);
    const choice = opportunity?.options.find(row => row.option.id === actionId);
    if (!choice || choice.blocked || !opportunity) return s;
    const guest = opportunity.entry.cityEvent?.id.startsWith("guest-");
    const outcome = applyOption(s, "action", choice.option, guest ? opportunity.entry.title : choice.option.label,
      guest ? opportunity.entry.text : undefined);
    const path = outcome.path;
    return "workSample" in choice && choice.workSample && path
      ? { ...outcome, path: { ...path, work: { ...path.work, samples: { ...path.work.samples, [choice.workSample]: true } } } }
      : outcome;
  }
  if (actionId.startsWith("move.")) {
    const city = actionId.slice(5);
    return isCity(city) ? moveTo(s, city) : s;
  }
  const action = getActions(s).find((a) => a.id === actionId);
  if (!action) return applyLifeActivity(s, actionId, expectedAge, replaying, rules);
  const result = applyOption(s, "action", action, action.label);
  if (action.id === retire.id) return { ...result, retirement: { age: s.age, payment: Math.round(baseBudget(s).pay * 0.67) } };
  if (action.id.startsWith("life.work.")) return { ...result, localJob: action.id.slice(10) as JobId };
  if (action.id.startsWith("life.study.")) {
    const index = Number(action.id.split(".")[2]);
    const school = cityPaths[s.city].schools[index];
    const graduationAge = school.level === "higher" ? s.age + (school.field === "medicine" || school.field === "veterinary" ? 6 : 4) : 19;
    return { ...result, enrollment: { city: s.city, index, graduationAge } };
  }
  return result;
}

export function getLifeActivities(s: GameState): LifeActivityOption[] {
  const definitions = s.lifespanStart === null ? activityDefinitions
    : [...healthCareActivities(s), ...progressionActivities(s), ...activityDefinitions.filter(definition => !healthCareIds.has(definition.id))];
  const visible = definitions.filter(definition => !definition.contact && !definition.replayOnly && (definition.visible?.(s) ?? true));
  const resourceApplication = visible.some(definition => definition.id === "adoption.apply-resources");
  return [...heirPickerActivities(s), ...visible].filter(definition => definition.id !== "adoption.apply" || !resourceApplication)
    .filter(definition => !definition.id.startsWith("pets.wait.")
      && (!s.lifeSystems.pets.companions || !["pets.play", "pets.vet"].includes(definition.id))
      && ((!s.path && s.progressionFrom === undefined) || !["family.tinder", "family.dating-service"].includes(definition.id)))
    .map(definition => lifeActivityOption(s, definition));
}

export function getPersonActivities(s: GameState, contact: PeopleId): LifeActivityOption[] {
  if (!isKnownPerson(s, contact) || s.deceased[contact] || (isKin(contact) && s.age < 4)) return [];
  const city = personCity(s, contact);
  const remote = s.city !== city;
  const definitions = [
    ...(remote ? [personVisitDefinition(contact, city)] : []),
    ...(isKin(contact) ? kinActivities(s, contact) : []),
    ...getPeopleActivityDefinitions(contact),
  ];
  const childMenu = (s.path || s.progressionFrom !== undefined) && contact.startsWith("child-");
  return definitions.filter(definition => !definition.replayOnly
    && (!childMenu || (definition.id !== "people." + contact + ".bedtime" && definition.id !== "people." + contact + ".board-game"))
    && (!definition.visible || definition.visible(s))
    && (!definition.sameCity || !remote) && (!definition.city || definition.city === s.city))
    .map(definition => {
      const option = lifeActivityOption(s, definition);
      const label = remote && option.branch && remoteBranchLabels[option.branch.id];
      return label && option.branch ? { ...option, branch: { ...option.branch, label } } : option;
    });
}

export function doLifeActivity(s: GameState, id: string, expectedAge = s.age): GameState {
  return applyLifeActivity(s, id, expectedAge);
}

export function doJusticeAction(s: GameState, id: string, expectedAge = s.age): GameState {
  if (s.age !== expectedAge || id.length > 100) return s;
  const result = applyJusticeAction(s, id);
  if (result === s) return s;
  return { ...result, commands: [...s.commands, { age: s.age, kind: "justice", rules: 1, id }] };
}

function applyLifeActivity(s: GameState, id: string, expectedAge: number, replaying = false, rules: LifeActionRules = {}): GameState {
  if (s.age !== expectedAge) return s;
  const useCareRules = s.lifespanStart !== null && healthCareIds.has(id) && (!replaying || rules.care === 1);
  if (rules.care && !useCareRules) return s;
  const leasePricing = isHomeLeaseStart(id) && (!replaying || rules.leasePricing === 1) ? 1 : undefined;
  const definition = useCareRules ? healthCareActivities(s).find(action => action.id === id)
    : (replaying && !leasePricing ? legacyLeaseStart(id) : undefined) ?? getLifeActivityDefinition(id) ?? farewellActivity(s, id) ?? (replaying ? replayDatingActivity(s, id) : undefined)
      ?? progressionActivities(s).find(action => action.id === id) ?? kinActivityById(s, id);
  if (!definition || (definition.replayOnly && !replaying)) return s;
  if (s.lifeSystems.pets.companions && (id === "pets.play" || id === "pets.vet")) return s;
  // Old journals may contain meetings recorded before contact locations were enforced.
  if (definition.contact && (definition.sameCity === "always" || (definition.sameCity && !replaying))
    && personCity(s, definition.contact) !== s.city) return s;
  const rhythm = replaying ? rules.rhythm
    : s.lifespanStart !== null && usesActivityRhythm(id) ? 1 : undefined;
  const repeats = rhythm ? recurringUses(s, id) : 0;
  if (rules.marriageSettlement && !definition.marriageSettlement) return s;
  const marriageSettlement = definition.marriageSettlement && (!replaying || rules.marriageSettlement === 1) ? 1 : undefined;
  const legacySettlement = Boolean(definition.marriageSettlement && !marriageSettlement);
  const activity = lifeActivityOption(s, definition, replaying, Boolean(rhythm), legacySettlement);
  if (activity.blocked) return s;

  // Only new encounters can introduce new consequences into a recorded life.
  const encounter = replaying ? rules.encounter
    : isIntimacyAction(id) && s.lifespanStart !== null && familyPlayEnabled(s) ? 1 : undefined;
  const resolution=definition.resolve?.(s, encounter, legacySettlement);
  const label=definition.historyTitle ?? (definition.branch ? {
    bg: definition.branch.label.bg+" · "+definition.label.bg,
    en: definition.branch.label.en+" · "+definition.label.en,
  } : definition.label);
  const narrative=resolution?.result ?? definition.result;
  const contact=definition.contact ? personName(s,definition.contact) : null;
  const option: Option = {
    id: definition.id, label,
    result: contact ? {bg: contact.bg+" · "+narrative.bg, en: contact.en+" · "+narrative.en} : narrative,
    effect: {
      cash: activity.cashDelta, stats: resolution?.stats ?? definition.stats ?? {},
      trust: recurringTrust(resolution?.trust ?? definition.trust, repeats), person: definition.person,
    },
  };
  const result = applyOption(s, "action", option, label, undefined,
    { ...(definition.medicalCare && { care: 1 }), ...(encounter && { encounter }), ...(rhythm && { rhythm }),
      ...(marriageSettlement && { marriageSettlement }), ...(leasePricing && { leasePricing }) });
  const changedSystems = recurringSystems(s, resolution?.lifeSystems ?? definition.update?.(s) ?? s.lifeSystems,
    definition, repeats);
  const lifeSystems = trackRelationship(s, changedSystems, id);
  return { ...result, lifeSystems: definition.resolvesMedicalIssue ? treatHealth(lifeSystems, s.age) : lifeSystems,
    ...(isHomeLeaseStart(id) && { housing: "home", deposit: 0 }) };
}

export function doPathAction(s: GameState, id: string, expectedAge = s.age): GameState {
  return applyPathAction(s, id, expectedAge, true);
}

function applyPathAction(s: GameState, id: string, expectedAge: number, criminalReview: boolean,
  replay?: { workEvent?: string; specialEvent?: string }): GameState {
  if (s.finished || s.age !== expectedAge || justiceRestriction(s) || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.notice) return s;
  if (id.startsWith("public-office.")) return choosePoliticalOfficeDecision(s, id, criminalReview);
  if (!s.path) return s;
  let result = resolvePathAction(s, id, Boolean(replay));
  if (!result) return s;
  let base = s;
  if (result.moveTo) {
    // Enrolling away from home uses the same move, cost and time as Places.
    base = moveTo(s, result.moveTo);
    if (base === s) return s;
    result = resolvePathAction(base, id, Boolean(replay));
    if (!result) return s;
  }
  const path = { ...result.state, used: [...result.state.used, id] };
  const command: Extract<Command, { kind: "path" }> = { age: base.age, kind: "path", id };
  const commands: Command[] = [...base.commands, command];
  if (result.silent) return { ...base, path, commands };

  const stats = applyStats(applyStats(base.stats, result.stats ?? {}), talentBonus(base.profile?.talent, id));
  const cashDelta = result.cash ?? 0;
  const memory: Memory = { age: base.age, city: base.city, kind: "path", id, title: result.decision?.title ?? result.label, text: result.note,
    witnesses: [], cashDelta, statsDelta: statsChange(base.stats, stats),
    ...(result.decision && { decision: { choice: result.label, situation: result.decision.situation } }),
    ...(result.workImpact && { workImpact: result.workImpact }) };
  const firstDay: Memory[] = id.startsWith("school.enroll.") ? firstSchoolDay(base, path.school).map(event => ({
    ...memory, id: event.id, title: event.title, text: event.note,
  })) : [];
  const next = { ...base, path, cash: base.cash + cashDelta, stats, history: [...base.history, memory, ...firstDay], commands,
    ...(result.lifeSystems && { lifeSystems: result.lifeSystems }),
    ...(result.politicalCircle && { politicalCircle: result.politicalCircle }) };
  if (id.startsWith("special.actor.sign.")) {
    const scenario = replay ? replay.specialEvent : "draw";
    if (!scenario) return next;
    const opened = openShortActingContract(next, scenario);
    if (opened === next) return replay ? s : next;
    command.specialEvent = opened.path?.special?.decision?.scenario;
    return opened;
  }
  if (!/^work\.(accept|switch)\./.test(id)) return next;
  const opening = replay ? replay.workEvent : drawShortContractEvent(next);
  if (!opening) return next;
  const queued = queueWorkEvent(next, opening, true);
  if (queued === next) return s;
  command.workEvent = opening;
  return queued;
}

export function nameNewborns(s: GameState, names: string[], surname: SurnameSource, expectedAge = s.age): GameState {
  const naming = s.lifeSystems.reproduction.naming;
  if (s.finished || s.age !== expectedAge || !naming || names.length !== naming.newborns.length) return s;
  const clean = names.map(cleanFirstName).filter((name): name is string => name !== null);
  if (clean.length !== names.length) return s;
  const next = applyNewbornNames(s, clean, surname);
  return next === s ? s : { ...next, commands: [...s.commands, { age: s.age, kind: "name-children", names: clean, surname }] };
}

export function doPregnancyAction(s: GameState, kind: PregnancyAction, expectedAge = s.age): GameState {
  if (s.finished || s.age !== expectedAge || !familyPlayEnabled(s)) return s;
  const next = pregnancyActions[kind](s);
  return next === s ? s : { ...next, commands: [...s.commands, { age: s.age, kind }] };
}

export function doMaternityReturn(s: GameState, expectedAge = s.age): GameState {
  if (s.age !== expectedAge || justiceRestriction(s)) return s;
  const next = returnFromMaternity(s);
  return next === s ? s : { ...next, commands: [...s.commands, { age: s.age, kind: "maternity-return" }] };
}

export function doPremiumAction(s: GameState, pack: PremiumProduct, id: string, owned: readonly PremiumProduct[],
  input?: string, expectedAge = s.age): GameState {
  if (!owned.includes(pack) || expectedAge !== s.age) return s;
  return replayPremiumAction(s, pack, id, input?.trim(), 2);
}

function replayPremiumAction(s: GameState, pack: PremiumProduct, id: string, input: string | undefined, rules: PremiumRules): GameState {
  const { pregnancy, naming, notice } = s.lifeSystems.reproduction;
  if (rules === 1 && savedPremiumRules(s, pack) === 2) return s;
  if (s.finished || s.lifespanStart === null || justiceRestriction(s) || hasPendingStoryDecision(s) || naming || notice || pregnancy?.gestation) return s;
  const action = premiumView(s, pack, rules).actions.find(option => option.id === id);
  if (rules === 2 && premiumAgenda(s).some(event => event.pack === pack && event.action === id && event.heldBy)) return s;
  if (!action || action.disabled || Boolean(action.input) !== Boolean(input)) return s;
  if (input !== undefined && (input.length > 100 || input !== input.trim() || /[\u0000-\u001f\u007f]/u.test(input))) return s;
  const update = applyPremium(s, pack, id, input, rules);
  if (!update) return s;
  const cashDelta = update.cashDelta ?? 0;
  if (!Number.isSafeInteger(cashDelta) || !Number.isSafeInteger(s.cash + cashDelta)) return s;
  const command: Command = { age: s.age, kind: "premium", rules, pack, id, ...(input !== undefined && { input }) };
  const memory: Memory = {
    age: s.age, city: s.city, kind: "action", id: "premium-" + pack + "-" + id,
    witnesses: [], title: action.label, text: update.text, cashDelta,
  };
  const stats = update.statsDelta ? applyStats(s.stats, update.statsDelta) : s.stats;
  if (update.statsDelta) memory.statsDelta = statsChange(s.stats, stats);
  const next = { ...s, stats, cash: s.cash + cashDelta, premium: update.state,
    ...(update.politicalCircle && { politicalCircle: update.politicalCircle }),
    history: [...s.history, memory], commands: [...s.commands, command] };
  return update.deathOf ? recordContactDeath(next, update.deathOf.id, update.deathOf.cause) : next;
}

export function giveUp(s: GameState, expectedAge = s.age): GameState {
  if (s.finished || s.age !== expectedAge || s.lifeSystems.reproduction.naming || s.lifeSystems.reproduction.notice) return s;
  const memory: Memory = {
    age: s.age, city: s.city, kind: "end", id: "end-" + s.age, witnesses: [], cashDelta: 0,
    title: { bg: "Край на историята", en: "End of the story" },
    text: s.profile ? { bg: "Историята приключи. Дневникът остава в албума.", en: "This life has ended. Its journal stays in the album." }
      : s.avatar?.presentation === "male"
      ? { bg: "Приключи историята на Милен. Дневникът му остава в албума.", en: "You ended Milen’s story. His journal stays in the album." }
      : { bg: "Приключи тази история на Мила. Дневникът ѝ остава в албума.", en: "You ended this story for Mila. Her journal stays in the album." },
  };
  const settled = settleHomeLease(s, 0, true);
  return settlePremiumYear({
    ...settled, finished: true, endReason: "gaveUp", sceneId: "", choiceId: null,
    lifeSystems: updateReproduction(settled, { pregnancy: null, adoption: null, notice: null }),
    history: [...settled.history, memory], commands: [...s.commands, { age: s.age, kind: "end" }],
  }, true);
}

const euroFormat = { style: "currency", currency: "EUR", maximumFractionDigits: 0, minimumFractionDigits: 0 } as const;
const formatters = { "bg-BG": new Intl.NumberFormat("bg-BG", euroFormat), "en-IE": new Intl.NumberFormat("en-IE", euroFormat) };
function currency(amount: number, locale: keyof typeof formatters): string {
  return formatters[locale].format(amount / 100);
}

export function advance(s: GameState, expectedAge = s.age): GameState {
  if (s.lifespanStart !== null && healthCareCase(s)?.severity === "urgent") return s;
  const current = startLifeProgression(s);
  // Keep the original schedule for lives that had already reached this age before the change.
  const childhood = s.age < 3 || (s.age <= 6 && s.commands.some(command => command.kind === "year" && command.childhood === 2)) ? 2 : 1;
  const next = advanceYear(current, expectedAge, s.path ? "draw" : undefined, s.path ? "draw" : undefined,
    s.lifespanStart !== null ? 2 : undefined, { childhood, care: s.lifespanStart !== null ? 1 : undefined,
      contentEvent: s.lifespanStart !== null ? "draw" : undefined, specialEvent: s.path ? "draw" : undefined,
      nightLife: isAwakenedVampire(s.premium?.vampire) ? 1 : undefined,
      householdPrices: current.path && s.age >= 18 ? 1 : undefined,
      companionCare: companionsAtHome(current.lifeSystems.pets).length ? 1 : undefined, grief: s.lifespanStart !== null ? 1 : undefined });
  return next === current ? s : next;
}

type YearFeatures = { childhood?: 1 | 2; contentEvent?: ResolvedContentEvent | null | "draw"; care?: 1; nightLife?: 1; companionCare?: 1; specialEvent?: string | null; grief?: 1; householdPrices?: 1 };

function advanceYear(s: GameState, expectedAge: number, cityResult: CityEventRoll | null | "draw" | undefined,
  workResult?: string, contactLives?: ContactRules,
  features: YearFeatures = {}): GameState {
  const { contentEvent: contentResult } = features;
  const next = advanceYearCore(s, expectedAge, cityResult, workResult, contactLives, features);
  if (next === s || contentResult === undefined) return next;
  const command = next.commands.at(-1);
  if (command?.kind !== "year" || next.commands.length !== s.commands.length + 1) return s;
  let snapshot = contentResult === "draw" ? null : contentResult;
  if (contentResult === "draw" && !next.finished && !justiceRestriction(next)) {
    const reproduction = next.lifeSystems.reproduction;
    const allowDecision = !hasPendingStoryDecision(next) && !openCityEvent(next) && !familyDramaPrompt(next)
      && !openChildhoodMoment(next) && !weddingInvitation(next) && !getWorkDecision(next) && !getSpecialDecision(next)
      && !progressionPrompts(next).length
      && !reproduction.naming && !reproduction.notice && !reproduction.pregnancy?.gestation;
    const opening = next.history.slice(s.history.length).filter(entry => entry.age === next.age && entry.kind === "event");
    // Replace a routine memory, or use one remaining slot. Busy years retain their existing stories.
    if (opening.some(entry => entry.id.startsWith("diary-") && entry.id !== "diary-remembrance") || opening.length < 2) {
      snapshot = drawContentEvent(next, allowDecision);
    }
  }
  if (snapshot && (next.finished || snapshot.age !== next.age || snapshot.city !== next.city)) return s;
  const result = snapshot ? applyContentYear(next, snapshot) : next;
  return { ...result, commands: [...result.commands.slice(0, -1), { ...command, contentEvent: snapshot }] };
}

function advanceYearCore(s: GameState, expectedAge: number, cityResult: CityEventRoll | null | "draw" | undefined,
  workResult: string | undefined, contactLives: ContactRules | undefined,
  { childhood: withChildhood, care, nightLife, companionCare, specialEvent: specialResult, grief, householdPrices }: YearFeatures): GameState {
  const { pregnancy, naming, notice } = s.lifeSystems.reproduction;
  if (s.finished || s.age !== expectedAge || hasCourtDecision(s) || hasPendingStoryDecision(s)
    || naming || notice || pregnancy?.gestation || politicalOfficeDecision(s)) return s;
  const full = s.lifespanStart !== null;
  const vampire = s.premium?.vampire;
  const death = isAwakenedVampire(vampire) ? vampireDeath(s, vampire) : full ? rollDeath({
    age: s.age, sex: s.avatar?.presentation ?? "female", city: s.city, player: true,
    health: s.stats.health, condition: mortalityCondition(s),
  }, s.seed) : null;
  const finished = death !== null || (!full && s.age === CHAPTER_END);
  const finances = annualFinances(s, householdPrices === 1);
  const { budget, bank, unpaidCare, unpaidDebt, pathFinances, justicePayment } = finances;
  const confined = inCustody(s);
  const pathYear = s.path && pathFinances ? closePathYear(s, s.path, pathFinances, finished) : null;
  const wellbeing = settleWellbeing(s, bank, unpaidCare, unpaidDebt, finished, care);
  const { lifeSystems, notes, healthNote } = wellbeing;
  const assetsYear = settleAssets(s, lifeSystems, finished);
  assetsYear.lifeSystems = payPropertySettlement(partnerAccountsYear(s, assetsYear.lifeSystems), finances.settlementPaid);
  const drama = assetsYear.lifeSystems.familyDrama;
  if (drama) assetsYear.lifeSystems = { ...assetsYear.lifeSystems,
    familyDrama: { ...drama, settlementDue: finances.settlementDue,
      ...(finances.supportArrears || drama.supportArrears ? { supportArrears: finances.supportArrears } : {}) } };
  const daytimeStats = pathFinances?.shortfall ? applyStats(wellbeing.stats, { joy: -3 }) : wellbeing.stats;
  const nightImpact = nightLife && !finished && isAwakenedVampire(vampire) ? vampireYearImpact(s, vampire) : null;
  const stats = nightImpact ? applyStats(daytimeStats, nightImpact.stats) : daytimeStats;
  if (nightImpact) notes.push(...nightImpact.notes);
  if (budget.obligations > 0) notes.unshift(billText(budget.obligations));
  const summary: Text = !confined && s.age < 19 && (!householdPrices || (!budget.housing && !budget.essentials))
    && (!pathFinances || pathFinances.pay === pathFinances.pocket)
    ? budget.pay === 0
      ? { bg: "Джобните са у теб. Домашните разходи са поети от семейството.", en: "Your pocket money stays yours. The family covered the household bills." }
      : { bg: `Джобни за годината ${currency(budget.pay, "bg-BG")}. Семейството пое домашните разходи.`,
        en: `Pocket money for the year ${currency(budget.pay, "en-IE")}. Your family covered household expenses.` }
    : {
      bg: `Доход ${currency(budget.pay, "bg-BG")} · Издръжка ${currency(budget.essentials, "bg-BG")} · Дом ${currency(budget.housing, "bg-BG")}.`,
      en: `Income ${currency(budget.pay, "en-IE")} · Everyday costs ${currency(budget.essentials, "en-IE")} · Housing ${currency(budget.housing, "en-IE")}.`,
    };
  const maternity = pathFinances?.maternity ?? maternityPay(s);
  if (s.progressionFrom !== undefined && pathFinances?.shortfall) {
    notes.unshift(pathText(`Непокрити основни разходи ${currency(pathFinances.shortfall, "bg-BG")}.`,
      `Uncovered basic expenses ${currency(pathFinances.shortfall, "en-IE")}.`));
  }
  if (maternity) notes.push(pathText("Обезщетение за майчинство " + currency(maternity, "bg-BG") + ".",
    "Maternity benefit " + currency(maternity, "en-IE") + "."));
  for (const [amount, bg, en] of [
    [finances.supportPaid, "Платена издръжка", "Child support paid"],
    [finances.supportArrears, "Неплатена издръжка", "Child support owed"],
    [finances.contribution, "Участие на другия родител", "Other parent's contribution"],
    [finances.settlementPaid, "Вноска по подялбата", "Property settlement installment"],
    [justicePayment, "Платено по съдебни задължения", "Court payments"],
  ] as const) if (amount) notes.push(pathText(bg + " " + currency(amount, "bg-BG") + ".", en + " " + currency(amount, "en-IE") + "."));
  if (pathFinances?.tuition) notes.push(pathText("Такса за обучение " + currency(pathFinances.tuition, "bg-BG") + ".",
    "Tuition " + currency(pathFinances.tuition, "en-IE") + "."));
  if (pathFinances?.health) notes.push(pathText("Лични здравни вноски " + currency(pathFinances.health, "bg-BG") + ".",
    "Personal health contributions " + currency(pathFinances.health, "en-IE") + "."));
  const independent = pathFinances?.special?.independent.net;
  if (independent) notes.push(pathText("Хонорари и отчисления " + currency(independent, "bg-BG") + ".",
    "Independent fees and royalties " + currency(independent, "en-IE") + "."));
  const prize = pathFinances?.special?.prize;
  if (prize) notes.push(pathText("Спортна премия " + currency(prize, "bg-BG") + ".",
    "Sports prize " + currency(prize, "en-IE") + "."));
  const pathMemories: Memory[] = (pathYear?.events ?? []).map(event => ({
    age: s.age, city: s.city, kind: "path", id: event.id, title: event.title, text: event.note, witnesses: [], cashDelta: 0,
  }));
  const memory: Memory = {
    age: s.age, city: s.city, kind: "year", id: "year-" + s.age, witnesses: [],
    title: { bg: "Годишна равносметка", en: "The year in numbers" },
    text: {
      bg: [summary.bg, ...notes.map(note => note.bg)].join(" "),
      en: [summary.en, ...notes.map(note => note.en)].join(" "),
    },
    cashDelta: budget.net, statsDelta: statsChange(s.stats, stats),
    finances: { pay: budget.pay, wages: pathFinances?.wage ?? (s.localJob && !s.retirement && !confined ? budget.pay : 0),
      essentials: budget.essentials, housing: budget.housing, housingBreakdown: pathFinances?.housingBreakdown,
      tuition: pathFinances?.tuition ?? 0, health: pathFinances?.health ?? 0, obligations: budget.obligations },
  };
  const yearCommand: Extract<Command, { kind: "year" }> = { age: s.age, kind: "year", ...(care && { care }),
    ...(nightLife && { nightLife }), ...(companionCare && { companionCare }), ...(householdPrices && { householdPrices }) };
  let closed: GameState = {
    ...s, cash: s.cash + budget.net, stats, lifeSystems: assetsYear.lifeSystems, death, finished,
    serviceYears: pathYear ? Math.floor(serviceMonths(pathYear.path.work) / 12)
      : s.serviceYears + Number(!confined && s.age >= 19 && s.career !== "student" && s.retirement === null),
    path: pathYear?.path ?? null,
    history: [...s.history, ...pathMemories, memory], commands: [...s.commands, yearCommand],
    endReason: death ? "death" : finished ? "chapter" : null,
  };
  if (pathFinances) closed = settleHomeLease(closed, pathFinances.unpaidRent);
  closed = settlePremiumYear(closed, finished);
  if (death) {
    closed.lifeSystems = updateReproduction(closed, { pregnancy: null, adoption: null });
    const cause = isAwakenedVampire(vampire) ? vampireDeathText(death) : deathCauses[death.cause];
    closed.history.push({
      age: death.age, city: s.city, kind: "end", id: "death", witnesses: [], cashDelta: 0,
      title: { bg: "Край на живота", en: "End of life" }, text: cause,
    });
  } else if (full) {
    const settled = settlePeople(closed, grief);
    if (grief && settled.history.slice(closed.history.length).some(entry => entry.bereavement)) yearCommand.grief = grief;
    closed = settled;
  }

  let next = settleJusticeYear({ ...closed, age: finished ? s.age : s.age + 1,
    sceneId: "", choiceId: null, usedActions: [], skippedDecisions: [] },
    justicePayment, confined && s.history.some(entry => entry.age === s.age && entry.id === "justice-visit"));
  const openingStart = next.history.length;
  if (pathFinances) next = closeHouseholdYear(next, s, pathFinances.shortfall);
  next = advanceCompanions(next, s, companionCare === 1);
  next.history.push(...assetsYear.events);
  if (lifeSystems.family.children > s.lifeSystems.family.children) {
    next.history.push({
      age: next.age, city: next.city, kind: "event", id: "child-birth", witnesses: [], cashDelta: 0,
      title: pathText("Раждане на дете", "Birth of a child"),
      text: pathText("Посрещнахме бебе в семейството.", "We welcomed a baby into the family."),
    });
  }
  if (!finished) {
    if (!justiceRestriction(next)) {
      next.sceneId = sceneForYear(next);
      const moment = withChildhood && childhoodMoment(next, withChildhood);
      if (moment) {
        yearCommand.childhood = withChildhood;
        next.history.push(moment);
      }
    }
    if (!next.path && next.profile && next.age === 7) next.enrollment = { city: next.city, index: 0, graduationAge: 14 };
    if (full) {
      if (healthNote) next.history.push({
        age: next.age, city: next.city, kind: "event", id: "health-" + next.age, witnesses: [], cashDelta: 0,
        title: { bg: "Здраве", en: "Health" }, text: healthNote,
      });
      if (confined || justiceRestriction(next)) {
        if (cityResult !== undefined) yearCommand.cityEvent = null;
      } else {
        const roll = cityResult === "draw" ? rollCityEvent(next) : cityResult;
        const local = roll ? cityEventMemory(next, roll) : roll;
        const event = roll && getCityEvent(next.city, roll.id);
        const replacesMilestone = event && (event.milestone || event.guest);
        const moment = local && (cityResult !== "draw" || replacesMilestone) ? local : yearlyMoment(next, local);
        if (roll !== undefined) yearCommand.cityEvent = moment?.cityEvent ?? null;
        if (moment) next.history.push(moment);
      }
    }
  }
  if (finished) return workResult && workResult !== "draw" ? s : next;
  const withFamily = settleReproductionYear(next);
  if (!full) return familyPlayEnabled(s) ? backgroundPregnancy(markAnniversaries(markMaternityYear(withFamily, true))) : withFamily;
  const opening = withFamily.history.slice(openingStart);
  // Optional family conversations must not change the everyday memories when an older transcript is replayed.
  const everyday = confined || justiceRestriction(withFamily) ? []
    : everydayEvents(withFamily, opening.filter(event => event.id !== "family-questions"));
  const yearWithMemories = everyday.length ? { ...withFamily, history: [...withFamily.history.slice(0, openingStart), ...everyday, ...opening] } : withFamily;
  const marked = familyPlayEnabled(s) ? markAnniversaries(markMaternityYear(yearWithMemories, true)) : yearWithMemories;
  const familyYear = familyPlayEnabled(s) && !confined && !justiceRestriction(marked) ? backgroundPregnancy(marked) : marked;
  // Follow the version on the recorded annual command. Old journals did not simulate contact milestones.
  if (contactLives) yearCommand.contactLives = contactLives;
  const contactYear = contactLives ? advanceContactLives(familyYear, contactLives) : familyYear;
  if (confined || justiceRestriction(contactYear)) return workResult && workResult !== "draw" ? s : contactYear;
  const oversight = advancePoliticalOversight(s, advancePoliticalCircle(advanceFamilyDrama(contactYear)));
  const year = oversight.report ? reportOfficeCorruption(oversight.life, oversight.report) : oversight.life;
  const workId = workResult === "draw" ? drawWorkEvent(year) : workResult;
  if (!workId && !year.path?.special) return year;
  const otherDecision = year.sceneId || year.lifeSystems.reproduction.naming || year.lifeSystems.reproduction.notice || getCityOpportunity(year);
  if (!workId) {
    if (otherDecision) return year;
    if (specialResult === null) {
      yearCommand.specialEvent = null;
      return year;
    }
    const prompted = openSpecialYear(year, specialResult);
    if (specialResult !== undefined) {
      const shown = prompted !== year ? prompted.path?.special?.decision?.scenario : undefined;
      if (shown) yearCommand.specialEvent = shown;
      else if (specialResult === "draw" && openSpecialYear(year) !== year) yearCommand.specialEvent = null;
    }
    return prompted;
  }
  if (otherDecision) return workResult === "draw" ? year : s;
  const queued = queueWorkEvent(year, workId);
  if (queued === year) return s;
  yearCommand.workEvent = workId;
  return queued;
}

/** Store the portrait's starting traits and replay the commands that shaped the life. */
export function encodeSave(s: GameState): string {
  const { familyEventsFrom, familyPlayFrom } = s.lifeSystems.reproduction;
  const drama = s.lifeSystems.familyDrama;
  const base = {
    format: FORMAT, seed: s.seed, ...(s.avatar && { avatar: s.avatar }),
    ...(familyEventsFrom !== null && { familyEventsFrom }), ...(familyPlayFrom !== null && { familyPlayFrom }),
    ...(drama && { familyDramaFrom: drama.from }),
    ...(s.politicalOffice && { politicalOfficeFrom: s.politicalOffice.from }),
    ...(s.progressionFrom !== undefined && { progressionFrom: s.progressionFrom }),
    ...(s.careerFrom !== null && { careerFrom: s.careerFrom }), commands: s.commands,
  };
  if (s.lifespanStart === null) return JSON.stringify({ ...base, version: 1, content: ORIGINAL_CONTENT });
  const edition = s.succession ? { version: 5, content: SUCCESSION_CONTENT }
    : s.careerFrom !== null ? { version: 4, content: CAREER_CONTENT }
    : s.profile ? { version: 3, content: FAMILY_CONTENT } : { version: 2, content: LIFESPAN_CONTENT };
  return JSON.stringify({
    ...base, ...edition,
    ...(s.birthFamilyVersion && { birthFamilyVersion: s.birthFamilyVersion }),
    ...(s.succession && { succession: s.succession }),
    ...(s.origin === "birth" ? { birthCity: s.birthCity, ...(s.profile && { profile: s.profile }) } : { upgradeAt: s.lifespanStart }),
  });
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function decodeSave(raw: string): GameState | null {
  if (typeof raw !== "string" || raw.length > 2_000_000) return null;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!object(saved) || saved.format !== FORMAT || "opening" in saved) return null;
    const legacy = saved.content === ORIGINAL_CONTENT && (saved.version === undefined || saved.version === 1);
    const full = saved.content === LIFESPAN_CONTENT && saved.version === 2;
    const family = saved.content === FAMILY_CONTENT && saved.version === 3;
    const inherited = saved.content === SUCCESSION_CONTENT && saved.version === 5;
    const career = inherited || (saved.content === CAREER_CONTENT && saved.version === 4);
    if (!legacy && !full && !family && !career) return null;
    if (inherited !== ("succession" in saved)) return null;
    const profiled = family || (career && "profile" in saved);
    if ("birthFamilyVersion" in saved && (!profiled || saved.birthFamilyVersion !== 1)) return null;
    if (typeof saved.seed !== "number" || !Number.isSafeInteger(saved.seed) || saved.seed < 0 || saved.seed > 0xffffffff) return null;
    const careerFrom = saved.careerFrom ?? null;
    if (!Array.isArray(saved.commands)) return null;
    const progressionFrom = saved.progressionFrom;
    if (progressionFrom !== undefined && (legacy || typeof progressionFrom !== "number"
      || !Number.isInteger(progressionFrom) || progressionFrom < 0 || progressionFrom > saved.commands.length
      || (typeof saved.upgradeAt === "number" && progressionFrom < saved.upgradeAt))) return null;
    if (career ? typeof careerFrom !== "number" || !Number.isInteger(careerFrom) || careerFrom < 0
      || careerFrom > saved.commands.length : careerFrom !== null) return null;
    const familyEventsFrom = saved.familyEventsFrom ?? null;
    if (familyEventsFrom !== null && (typeof familyEventsFrom !== "number" || !Number.isInteger(familyEventsFrom)
      || familyEventsFrom < 0 || familyEventsFrom > saved.commands.length)) return null;
    const familyPlayFrom = saved.familyPlayFrom ?? null;
    if (familyPlayFrom !== null && (typeof familyPlayFrom !== "number" || !Number.isInteger(familyPlayFrom)
      || familyPlayFrom < 0 || familyPlayFrom > saved.commands.length)) return null;
    const dramaFrom = saved.familyDramaFrom ?? null;
    if (dramaFrom !== null && (typeof dramaFrom !== "number" || !Number.isInteger(dramaFrom)
      || dramaFrom < 0 || dramaFrom > saved.commands.length)) return null;
    const politicalOfficeFrom = saved.politicalOfficeFrom ?? null;
    if (politicalOfficeFrom !== null && (typeof politicalOfficeFrom !== "number" || !Number.isInteger(politicalOfficeFrom)
      || politicalOfficeFrom < 0 || politicalOfficeFrom > saved.commands.length || legacy)) return null;
    const avatar = "avatar" in saved ? parseAvatar(saved.avatar) : null;
    if ("avatar" in saved && !avatar) return null;
    const upgradeAt = (full || (career && !profiled)) && "upgradeAt" in saved ? saved.upgradeAt : null;
    if (upgradeAt !== null && (typeof upgradeAt !== "number" || !Number.isInteger(upgradeAt)
      || upgradeAt < 0 || upgradeAt > saved.commands.length || "birthCity" in saved)) return null;
    if (typeof careerFrom === "number" && typeof upgradeAt === "number" && careerFrom < upgradeAt) return null;
    if (!legacy && upgradeAt === null && !isCity(saved.birthCity)) return null;
    const profile = profiled ? parseLifeProfile(saved.profile) : null;
    if (profiled && (!profile || !avatar || "upgradeAt" in saved)) return null;
    let s = legacy || upgradeAt !== null ? newChapterLife(saved.seed, avatar) : profile && avatar
      ? newProfileLife({ seed: saved.seed, city: saved.birthCity as City, presentation: avatar.presentation ?? "female", avatar, profile }, saved.birthFamilyVersion === 1)
      : newLife(saved.seed, avatar, saved.birthCity as City);
    if ("succession" in saved) {
      const succession = parseSuccessionOrigin(saved.succession);
      if (!profile || !avatar || !succession || upgradeAt !== null || legacy) return null;
      s = applySuccessionOrigin({ ...s, avatar }, succession);
    }
    s = { ...s, lifeSystems: updateReproduction(s, { familyEventsFrom, familyPlayFrom: null }) };
    delete s.lifeSystems.familyDrama;
    delete s.politicalOffice;
    function checkpoints(index: number): boolean {
      if (index === upgradeAt) {
        s = continueLife(s);
        if (s.lifespanStart !== index) return false;
        if (politicalOfficeFrom !== index) delete s.politicalOffice;
      }
      if (index === careerFrom) {
        s = startCareerLife(s);
        if (s.careerFrom !== index) return false;
      }
      if (index === familyPlayFrom) {
        s = startPregnancyPlay(s);
        if (s.lifeSystems.reproduction.familyPlayFrom !== index) return false;
      }
      if (index === dramaFrom) {
        s = startFamilyDrama(s);
        if (s.lifeSystems.familyDrama?.from !== index) return false;
      }
      if (index === politicalOfficeFrom) {
        s = startPoliticalOversight(s);
        if (s.politicalOffice?.from !== index) return false;
      }
      if (index === progressionFrom) {
        s = startLifeProgression(s);
        if (s.progressionFrom !== index) return false;
      }
      return true;
    }
    for (const [index, c] of saved.commands.entries()) {
      if (!checkpoints(index) || !object(c) || c.age !== s.age || s.finished) return null;
      if ("care" in c && (c.care !== 1 || s.lifespanStart === null || (c.kind !== "year" && (c.kind !== "action" || typeof c.id !== "string" || !healthCareIds.has(c.id))))) return null;
      if ("encounter" in c && (c.encounter !== 1 || c.kind !== "action" || typeof c.id !== "string" || !isIntimacyAction(c.id)
        || s.lifespanStart === null || !familyPlayEnabled(s))) return null;
      if ("nightLife" in c && (c.nightLife !== 1 || c.kind !== "year" || !isAwakenedVampire(s.premium?.vampire))) return null;
      if ("companionCare" in c && (c.companionCare !== 1 || c.kind !== "year" || !companionsAtHome(s.lifeSystems.pets).length)) return null;
      if ("rhythm" in c && (c.rhythm !== 1 || c.kind !== "action" || typeof c.id !== "string"
        || !usesActivityRhythm(c.id) || s.lifespanStart === null)) return null;
      if ("grief" in c && (c.grief !== 1 || c.kind !== "year" || s.lifespanStart === null)) return null;
      if ("householdPrices" in c && (c.householdPrices !== 1 || c.kind !== "year" || !s.path || s.age < 18)) return null;
      if ("leasePricing" in c && (c.leasePricing !== 1 || c.kind !== "action" || typeof c.id !== "string" || !isHomeLeaseStart(c.id))) return null;
      const care = c.care === 1 ? 1 : undefined;
      let next: GameState;
      if (c.kind === "year") {
        if ("id" in c) return null;
        let cityResult: CityEventRoll | null | undefined;
        if ("cityEvent" in c) {
          if (!s.path) return null;
          cityResult = c.cityEvent === null ? null : parseCityEvent(c.cityEvent, s.city);
          if (cityResult === null && c.cityEvent !== null) return null;
        }
        if ("workEvent" in c && (!s.path || typeof c.workEvent !== "string" || !/^[a-z-]{3,40}$/.test(c.workEvent) || c.workEvent === "draw")) return null;
        if ("specialEvent" in c && (!s.path || "workEvent" in c || (c.specialEvent !== null
          && (typeof c.specialEvent !== "string" || !/^[a-z-]{3,40}$/.test(c.specialEvent) || c.specialEvent === "draw")))) return null;
        const contactRules = c.contactLives === 1 || c.contactLives === 2 ? c.contactLives : undefined;
        if ("contactLives" in c && (!contactRules || s.lifespanStart === null)) return null;
        const childhood = c.childhood === 1 || c.childhood === 2 ? c.childhood : undefined;
        if ("childhood" in c && !childhood) return null;
        let contentResult: ResolvedContentEvent | null | undefined;
        if ("contentEvent" in c) {
          if (s.lifespanStart === null) return null;
          contentResult = c.contentEvent === null ? null : parseResolvedContentEvent(c.contentEvent);
          if (contentResult === null && c.contentEvent !== null) return null;
        }
        // Replay only recorded features so older decisions remain valid.
        next = advanceYear(s, s.age, cityResult, typeof c.workEvent === "string" ? c.workEvent : undefined,
          contactRules, { childhood, contentEvent: contentResult, care, householdPrices: c.householdPrices === 1 ? 1 : undefined, nightLife: c.nightLife === 1 ? 1 : undefined,
            companionCare: c.companionCare === 1 ? 1 : undefined, grief: c.grief === 1 ? 1 : undefined,
            specialEvent: c.specialEvent === null || typeof c.specialEvent === "string" ? c.specialEvent : undefined });
        const recorded = next.commands.at(-1);
        if (recorded?.kind !== "year" || (contactRules && recorded.contactLives !== contactRules)
          || recorded.childhood !== childhood || recorded.specialEvent !== c.specialEvent || recorded.grief !== c.grief) return null;
      } else if (c.kind === "justice") {
        if (c.rules !== 1 || typeof c.id !== "string") return null;
        next = doJusticeAction(s, c.id, s.age);
      } else if (c.kind === "premium") {
        if ((c.rules !== 1 && c.rules !== 2) || !isPremiumProduct(c.pack) || typeof c.id !== "string" || c.id.length > 100
          || ("input" in c && typeof c.input !== "string")) return null;
        next = replayPremiumAction(s, c.pack, c.id, typeof c.input === "string" ? c.input : undefined, c.rules);
      } else if (c.kind === "end") {
        if ("id" in c || "cityEvent" in c || "workEvent" in c) return null;
        next = giveUp(s, s.age);
      } else if (c.kind === "maternity-return") {
        if ("id" in c || "cityEvent" in c) return null;
        next = doMaternityReturn(s, s.age);
      } else if (typeof c.kind === "string" && Object.hasOwn(pregnancyActions, c.kind)) {
        if ("id" in c || "cityEvent" in c) return null;
        next = doPregnancyAction(s, c.kind as PregnancyAction, s.age);
      } else if (c.kind === "handoff-savings") {
        next = restoreHeirSavings(s);
      } else if (c.kind === "succession-estate") {
        const award = parseSuccessionAward(c.award, s.age);
        if (!award) return null;
        next = applySuccessionAward(s, award);
      } else if (c.kind === "name-children") {
        if (!Array.isArray(c.names) || !c.names.every(name => typeof name === "string")
          || (c.surname !== "mother" && c.surname !== "father")) return null;
        next = nameNewborns(s, c.names, c.surname, s.age);
      } else {
        if (typeof c.id !== "string" || c.id.length > 100) return null;
        if (c.kind === "choice") next = choose(s, c.id, s.age);
        else if (c.kind === "skip-decision") next = skipDecision(s, c.id, s.age);
        else if (c.kind === "action") {
          if ("marriageSettlement" in c && (c.marriageSettlement !== 1 || !/^(?:family|people\.[^.]+)\.divorce(?:-mutually)?$/.test(c.id))) return null;
          next = applyAction(s, c.id, s.age, true, {
            ...(care && { care }), ...(c.encounter === 1 && { encounter: 1 }), ...(c.rhythm === 1 && { rhythm: 1 }),
            ...(c.marriageSettlement === 1 && { marriageSettlement: 1 }), ...(c.leasePricing === 1 && { leasePricing: 1 }),
          });
        }
        else if (c.kind === "path") {
          if ("criminalReview" in c && (c.criminalReview !== 1 || !/^public-office\.(bribe|procurement)\.accept$/.test(c.id))) return null;
          if ("workEvent" in c && (typeof c.workEvent !== "string" || !/^[a-z-]{3,40}$/.test(c.workEvent)
            || !/^work\.(accept|switch)\./.test(c.id))) return null;
          if ("specialEvent" in c && (typeof c.specialEvent !== "string" || !/^actor-[a-z-]{1,34}$/.test(c.specialEvent)
            || !c.id.startsWith("special.actor.sign."))) return null;
          next = applyPathAction(s, c.id, s.age, c.criminalReview === 1, {
            workEvent: typeof c.workEvent === "string" ? c.workEvent : undefined,
            specialEvent: typeof c.specialEvent === "string" ? c.specialEvent : undefined,
          });
        }
        else return null;
      }
      if (next === s || next.commands.length !== index + 1) return null;
      s = next;
    }
    return checkpoints(saved.commands.length) ? s : null;
  } catch {
    return null;
  }
}
