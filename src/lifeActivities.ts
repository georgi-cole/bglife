import { capRepeatedStats, isRecurringActivity, recurringUses } from "./activityRhythm.ts";
import { cities, inCityBg, isCity } from "./cities.ts";
import type { City, GameState, PersonId, Text } from "./engine.ts";
import { designateHeirDefinition, splitInheritance } from "./inheritanceActivities.ts";
import type { InheritancePlan } from "./inheritance.ts";
import type { FamilyDrama } from "./familyDrama.ts";
import type { Pets } from "./companions.ts";
import type { HouseholdBudget } from "./householdBudget.ts";
import type { Parenting } from "./separation.ts";
import type { ContactWorld } from "./contactLives.ts";
import type { HealthCareCase, HealthCondition } from "./lifeHealth.ts";
import { isKin, type KinId } from "./birthFamily.ts";
import { talentBonus } from "./lifeProfile.ts";
import type { AvatarPresentation } from "./avatar.ts";
import { customPersonGiftDefinition, getPeopleActivityDefinitions, personVisitDefinition } from "./peopleActivities.ts";
import { isContactId, isMatchId, personName, type MatchId, type PeopleId, type PersonalContact } from "./peopleIdentity.ts";
import { lifeBank } from "./lifeEconomy.ts";
import { assetActivities, assetTransferDefinition, type LifeAssets } from "./lifeAssets.ts";
import { lifeFamily } from "./lifeFamily.ts";
import { lifeReproduction } from "./lifeReproduction.ts";
import { familyPlayEnabled, startingReproduction, type Reproduction } from "./reproduction.ts";
import type { RelationshipProgress } from "./relationships.ts";
import { lifeLeisure } from "./lifeLeisure.ts";
import { homeLeaseActivities, type HomeLease } from "./homeLease.ts";
import type { DatingProfile } from "./matchmaking.ts";
import { travelPlanDefinition } from "./travelPlanning.ts";
import { lifeSocial } from "./lifeSocial.ts";
import { hasPendingStoryDecision, personProfiles } from "./story.ts";
import { applyStats, statsChange, type StatDelta } from "./lifeStats.ts";
import { hasCourtDecision, justiceRestriction } from "./justiceState.ts";
import { moduleText } from "./content/modules.ts";

export { applyStats, boundStat, lifeStatKeys, startingStats, statsChange } from "./lifeStats.ts";

export type { LifeStat, LifeStats, StatDelta } from "./lifeStats.ts";

export type LifeActivityCategory = "hospital" | "fertility" | "adoption" | "gym" | "pets" | "holidays" | "family" | "bank"
  | "aesthetics" | "fun" | "night-out" | "social" | "legacy" | "assets";
export type Platform = "instagram" | "facebook" | "tiktok" | "youtube" | "vbox7" | "onlyfans";
export type Heir = "partner" | "children" | "rumi" | "friend";
export type EstateHeir = Heir | PeopleId;

export type PartnerId = PersonId | "appMatch" | "serviceMatch" | MatchId;

export type ChildProfile = {
  joinedAt: number; ageAtJoin: number; bond: number; gender: AvatarPresentation;
  name?: Text; origin?: "birth" | "adoption";
  otherParent?: PartnerId; parenting?: Parenting;
};

export type LifeSystems = {
  medicalIssue: "routine" | "urgent" | null;
  healthCondition?: HealthCondition | null;
  healthFollowUps?: HealthCareCase[];
  sexualHealth?: "test" | "treatment";
  kinBonds?: Partial<Record<KinId, number>>;
  contacts?: ContactWorld;
  familyDrama?: FamilyDrama;
  pets: Pets;
  householdBudget?: HouseholdBudget;
  homeLease?: HomeLease;
  family: {
    partner: PartnerId | null;
    individuals?: Partial<Record<MatchId, PersonalContact>>;
    partnerHomes?: Partial<Record<PartnerId, City>>;
    relocation?: { partner: PartnerId; at: number };
    formerPartners: { id: PartnerId; endedAt: number }[];
    childProfiles: ChildProfile[];
    stage: "single" | "dating" | "committed" | "engaged" | "married";
    bond: number;
    relationship: RelationshipProgress | null;
    children: number;
    expecting: boolean;
  };
  reproduction: Reproduction;
  bank: { accountOpen: boolean; balance: number; loan: number; mortgage: number; ownsHome: boolean; homeCity?: City };
  assets: LifeAssets;
  social: Partial<Record<Platform, { followers: number; posts: number }>>;
  legacy: { heirs: Heir[]; prepared: boolean; plan?: InheritancePlan };
};

export type ActivityBranch = { id: string; label: Text; description: Text };
export type ActivityResolution = { result: Text; stats?: StatDelta; trust?: Partial<Record<PersonId, number>>; lifeSystems?: LifeSystems };

export type LifeActivityDefinition = {
  id: string;
  category: LifeActivityCategory;
  label: Text;
  description: Text | ((s: GameState) => Text);
  result: Text;
  historyTitle?: Text;
  cost?: number;
  walletDelta?: (s: GameState, legacySettlement?: boolean) => number;
  stats?: StatDelta;
  minAge?: number;
  city?: City;
  beforeChoice?: boolean;
  confirm?: true;
  trust?: Partial<Record<PersonId, number>>;
  person?: PersonId;
  requires?: (s: GameState, legacy?: boolean) => Text | null;
  update?: (s: GameState) => LifeSystems;
  resolvesMedicalIssue?: boolean;
  medicalCare?: true;
  contact?: PeopleId;
  sameCity?: "always" | "new-actions";
  visible?: (s: GameState, replaying?: boolean) => boolean;
  branch?: ActivityBranch;
  datingProfile?: DatingProfile;
  exclusive?: string;
  repeatable?: boolean;
  replayOnly?: true;
  marriageSettlement?: true;
  resolve?: (s: GameState, encounter?: 1, legacySettlement?: boolean) => ActivityResolution;
};

export type LifeActivityOption = Pick<LifeActivityDefinition, "id" | "category" | "label" | "minAge" | "branch" | "confirm" | "datingProfile"> & {
  description: Text;
  group?: Text;
  repeatable?: boolean;
  cashDelta: number;
  statDelta: StatDelta;
  blocked: Text | null;
};

export function startingLifeSystems(): LifeSystems {
  return {
    medicalIssue: null,
    pets: { adopted: false, rescued: false, bond: 0 },
    family: { partner: null, formerPartners: [], childProfiles: [], stage: "single", bond: 0, relationship: null, children: 0, expecting: false },
    reproduction: startingReproduction(),
    bank: { accountOpen: false, balance: 0, loan: 0, mortgage: 0, ownsHome: false },
    assets: { goods: {}, funds: {} },
    social: {},
    legacy: { heirs: [], prepared: false },
  };
}

const platformNames = {
  instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok",
  youtube: "YouTube", vbox7: "Vbox7", onlyfans: "OnlyFans",
};
export const activityDefinitions: LifeActivityDefinition[] = [
  ...lifeLeisure, ...lifeFamily, splitInheritance, ...lifeBank, ...lifeSocial, ...lifeReproduction, ...assetActivities, ...homeLeaseActivities,
];

const byId = new Map(activityDefinitions.map(definition => [definition.id, definition]));
const categoryAge: Partial<Record<LifeActivityCategory, number>> = {
  gym: 12, pets: 7, holidays: 7, aesthetics: 12, fun: 7, social: 13,
};
export function getLifeActivityDefinition(id: string): LifeActivityDefinition | undefined {
  const standard = byId.get(id);
  if (standard) return standard;
  if (id.startsWith("legacy.designate.")) return designateHeirDefinition(id);
  if (id.startsWith("asset.transfer.")) return assetTransferDefinition(id);
  if (id.startsWith("holidays.plan.")) return travelPlanDefinition(id);
  const [scope, contact, action, destination, extra] = id.split(".");
  if (scope !== "people" || !contact || (!isContactId(contact) && !isKin(contact))) return undefined;
  if (action === "give-money" && extra === undefined && destination?.startsWith("custom-")) return customPersonGiftDefinition(contact, destination);
  if (action === "visit" && extra === undefined && isCity(destination)) return personVisitDefinition(contact, destination);
  return getPeopleActivityDefinitions(contact).find(option => option.id === id);
}

const repeatableOutings = new Set([
  "gym.walk", "gym.run", "gym.weights", "gym.hiit", "gym.crossfit",
  "fun.child-play", "fun.cinema", "fun.dinner", "fun.theatre", "fun.concert", "holidays.picnic",
]);

export function isRepeatedOuting(s: GameState, id: string) {
  return s.lifespanStart !== null && repeatableOutings.has(id) && s.usedActions.includes(id);
}

function canRepeatActivity(s: GameState, definition: LifeActivityDefinition, modern: boolean): boolean | undefined {
  if (modern && s.lifespanStart !== null && isRecurringActivity(definition.id)) return true;
  if (s.lifespanStart !== null && repeatableOutings.has(definition.id)) return true;
  return definition.repeatable && (definition.medicalCare === true || definition.category === "legacy" || definition.category === "pets" || familyPlayEnabled(s));
}

function blocked(s: GameState, definition: LifeActivityDefinition, cashDelta: number, replaying: boolean, modern: boolean): Text | null {
  if ((definition.contact && s.deceased[definition.contact]) || (definition.visible && !definition.visible(s, replaying))) return { bg: "Това действие не е достъпно за този човек.", en: "This action is not available for this person." };
  if (s.finished) return { bg: "Тази история е приключила.", en: "This story has ended." };
  if (s.lifeSystems.reproduction.naming) return { bg: "Първо запиши името на бебето.", en: "Name the new baby first." };
  if (s.lifeSystems.reproduction.notice) return { bg: "Първо виж съобщението за бременността.", en: "Read the pregnancy update first." };
  const restriction = justiceRestriction(s);
  if (restriction && (hasCourtDecision(s) || (definition.category !== "bank" && definition.category !== "hospital"))) return restriction;
  const earlyActivity = definition.id === "gym.walk" || definition.id === "fun.child-play" || definition.id.startsWith("pets.play.");
  const care = definition.medicalCare || definition.id === "hospital.clinic" || definition.id === "hospital.emergency";
  const specificAge = earlyActivity || (definition.contact && isKin(definition.contact)) ? 4
    : definition.contact || (definition.category === "hospital" && !care) ? 7
    : categoryAge[definition.category] ?? 0;
  const minAge = Math.max(definition.minAge ?? 0, s.lifespanStart !== null ? specificAge : 0);
  if (s.age < minAge) return {
    bg: `Достъпно от ${minAge} г.`,
    en: `Available from age ${minAge}.`,
  };
  if (definition.city && s.city !== definition.city) {
    const town = cities[definition.city].name;
    return { bg: "Достъпно " + inCityBg(definition.city) + ".", en: "Available in " + town.en + "." };
  }
  const requirement = definition.requires?.(s, !modern);
  if (requirement) return requirement;
  if (hasPendingStoryDecision(s) && !definition.beforeChoice) return { bg: "Първо вземи решението за тази година в „Живот“.", en: "Make this year’s decision in Life first." };
  const exclusive = definition.exclusive ?? definition.branch?.id;
  const alreadyUsed = s.usedActions.includes(definition.id) || (exclusive && s.usedActions.some(id => {
    const used = getLifeActivityDefinition(id);
    return used?.contact === definition.contact && (used?.exclusive ?? used?.branch?.id) === exclusive;
  }));
  if (alreadyUsed && !canRepeatActivity(s, definition, modern)) return {
    bg: "Вече е направено тази година.", en: "Already done this year.",
  };
  if (s.cash + cashDelta < 0 && definition.id !== "hospital.emergency") {
    return { bg: "Няма достатъчно пари в портфейла.", en: "There isn’t enough in the wallet." };
  }
  return null;
}

export function lifeActivityOption(s: GameState, definition: LifeActivityDefinition, replaying = false, modern = !replaying,
  legacySettlement = false): LifeActivityOption {
  const cashDelta = definition.walletDelta?.(s, legacySettlement) ?? (definition.cost ? -definition.cost : 0);
  const platform = definition.category === "social" ? platformNames[definition.id.split(".")[1] as Platform] : undefined;
  const moduleId = "actions-" + definition.category;
  const contentKey = definition.medicalCare ? `care.${definition.id}` : definition.id;
  const affectsStats = applyStats(applyStats(s.stats, definition.stats ?? {}), talentBonus(s.profile?.talent, definition.id));
  const stats = modern && s.lifespanStart !== null && recurringUses(s, definition.id) > 0
    ? capRepeatedStats(s.stats, affectsStats) : affectsStats;
  return {
    id: definition.id, category: definition.category, label: moduleText(moduleId, `${contentKey}.label`, definition.label),
    description: typeof definition.description === "function" ? definition.description(s)
      : moduleText(moduleId, `${contentKey}.description`, definition.description),
    confirm: definition.confirm,
    minAge: definition.minAge, branch: definition.branch, repeatable: canRepeatActivity(s, definition, modern),
    ...(definition.datingProfile && { datingProfile: definition.datingProfile }),
    group: platform ? { bg: platform, en: platform } : undefined,
    cashDelta,
    statDelta: isRepeatedOuting(s, definition.id) ? {}
      : statsChange(s.stats, stats),
    blocked: blocked(s, definition, cashDelta, replaying, modern),
  };
}

export function lifePartnerLabel(s: GameState, partner = s.lifeSystems.family.partner): Text | null {
  if (partner === null) return null;
  if (partner === "appMatch") return { bg: "Алекс", en: "Alex" };
  if (partner === "serviceMatch") return { bg: "Дани", en: "Dani" };
  if (isMatchId(partner)) return personName(s, partner);
  return personProfiles[partner].name;
}

export function lifeHeirLabel(s: GameState, heir: EstateHeir): Text {
  if (heir === "children") return { bg: "Децата", en: "Children" };
  if (heir === "partner") return lifePartnerLabel(s) ?? { bg: "Партньор", en: "Partner" };
  return personName(s, heir);
}
