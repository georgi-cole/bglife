import { companionDetail } from "./companions.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import type { LifeActivityCategory, LifeActivityOption, Platform } from "./lifeActivities.ts";
import { socialPlatformName } from "./lifeSocial.ts";

export const lifeNavigationCopy = {
  school: { bg: "Училище", en: "Education" },
  career: { bg: "Кариера", en: "Career" },
  people: { bg: "Хора", en: "People" },
  money: { bg: "Пари", en: "Money" },
  activities: { bg: "Дейности", en: "Activities" },
  backToActivities: { bg: "Назад към дейностите", en: "Back to activities" },
  dating: { bg: "Запознанства", en: "Dating" },
  family: { bg: "Любов и семейство", en: "Love and family" },
  legacy: { bg: "Наследство", en: "Legacy" },
  justice: { bg: "Правосъдие", en: "Justice" },
} as const;

export const activitySections = [
  { title: { bg: "Здраве и грижа", en: "Health and care" }, categories: ["hospital", "gym", "pets"] },
  { title: { bg: "Град и свободно време", en: "City and leisure" }, categories: ["fun", "night-out", "holidays", "social", "aesthetics"] },
] as const;

export const activityCategoryCopy = {
  hospital: { bg: "Болница", en: "Hospital" },
  gym: { bg: "Спорт", en: "Sports" },
  pets: { bg: "Домашни любимци", en: "Pets" },
  fun: { bg: "Забавления", en: "Leisure" },
  "night-out": { bg: "Нощен живот", en: "Nightlife" },
  holidays: { bg: "Почивки", en: "Holidays" },
  social: { bg: "Социални мрежи", en: "Social media" },
  aesthetics: { bg: "Визия и грижа", en: "Appearance and care" },
} as const;

export function datingProfiles(options: readonly LifeActivityOption[]) {
  return options.filter(option => option.branch?.id === "dating-app");
}

export function introducedPartner(life: GameState, entry: Memory) {
  const { partner } = life.lifeSystems.family;
  return partner && entry.id === "family.meet.profile." + partner ? partner : undefined;
}

export type ActivityDirectoryDetail = { kind: "platform"; id: Platform } | { kind: "pet"; id: number };
type DirectoryEntry = { target: ActivityDirectoryDetail; title: Text; subtitle: Text };

export function activityDetailTitle(life: GameState, target: ActivityDirectoryDetail): Text | undefined {
  if (target.kind === "pet") return life.lifeSystems.pets.companions?.find(pet => pet.id === target.id)?.name;
  const name = socialPlatformName(target.id);
  return name ? { bg: name, en: name } : undefined;
}

export function activitySubdirectories(life: GameState, category: LifeActivityCategory, options: readonly LifeActivityOption[]): DirectoryEntry[] {
  if (category === "pets") {
    const pets = life.lifeSystems.pets.companions ?? [];
    return [...pets.filter(pet => pet.journeyYears === undefined), ...pets.filter(pet => pet.journeyYears !== undefined)]
      .map(pet => ({ target: { kind: "pet", id: pet.id }, title: pet.name, subtitle: companionDetail(pet) }));
  }
  if (category !== "social") return [];
  const entries = new Map<Platform, DirectoryEntry>();
  for (const option of options) {
    if (option.category !== category || !option.group) continue;
    const id = option.id.split(".")[1] as Platform;
    if (entries.has(id)) continue;
    const profile = life.lifeSystems.social[id];
    const subtitle = profile ? {
      bg: `${profile.followers} ${profile.followers === 1 ? "последовател" : "последователи"} · ${profile.posts} ${profile.posts === 1 ? "публикация" : "публикации"}`,
      en: `${profile.followers} ${profile.followers === 1 ? "follower" : "followers"} · ${profile.posts} ${profile.posts === 1 ? "post" : "posts"}`,
    } : { bg: "Нямаш профил", en: "No account" };
    entries.set(id, { target: { kind: "platform", id }, title: option.group, subtitle });
  }
  return [...entries.values()];
}

const namedPetAction = /^pets\.(play|vet|enrol|wait)\.(\d+)$/;

export function optionsForActivityDirectory(
  category: LifeActivityCategory, options: readonly LifeActivityOption[], target?: ActivityDirectoryDetail,
): LifeActivityOption[] {
  return options.filter(option => {
    if (option.category !== category) return false;
    if (category === "social") return target?.kind === "platform" && option.id.startsWith(`social.${target.id}.`);
    if (category !== "pets") return true;
    const petId = namedPetAction.exec(option.id)?.[2];
    return target?.kind === "pet" ? petId === String(target.id) : petId === undefined;
  });
}

export function isAdoptionApplication(id: string) {
  return id === "adoption.apply" || id === "adoption.apply-resources";
}

export function adoptionOptions(options: readonly LifeActivityOption[]) {
  return options.filter(option => option.category === "adoption");
}

// These sections also show records, status or other tools.
const sectionsWithContext = new Set<LifeActivityCategory>([
  "hospital", "fertility", "family", "bank", "legacy", "social", "aesthetics", "pets", "assets", "holidays", "night-out",
]);

export function singleDirectoryAction(category: LifeActivityCategory, options: readonly LifeActivityOption[]) {
  if (sectionsWithContext.has(category)) return undefined;
  const rows = options.filter(option => option.category === category);
  return rows.length === 1 ? rows[0] : undefined;
}

export function canRunInline(option: LifeActivityOption) {
  return isAdoptionApplication(option.id) || (option.category !== "adoption" && !option.confirm && option.cashDelta >= 0);
}

export function groupActivityOptions(options: readonly LifeActivityOption[]) {
  const rows = new Map<string, LifeActivityOption[]>();
  for (const option of options) {
    const id = option.branch?.id ?? option.id;
    const row = rows.get(id);
    if (row) row.push(option);
    else rows.set(id, [option]);
  }
  return [...rows.values()];
}

export function showActivityInDirectory(life: GameState, option: LifeActivityOption) {
  if (option.category === "legacy") return option.id === "legacy.equal" || option.id.startsWith("legacy.designate");
  if (option.category === "holidays") return option.id === "holidays.picnic" || option.id.startsWith("holidays.local-day.");
  if (option.category === "fertility") return option.id.startsWith("fertility.contraception-") || option.id.startsWith("fertility.clinic.");
  if (option.category === "fun" && (life.path || life.progressionFrom !== undefined) && life.age >= 18
    && ["fun.bar", "fun.club", "fun.dinner"].includes(option.id)) return false;
  if (option.category !== "social") return true;
  const [, platform, action] = option.id.split(".");
  const account = life.lifeSystems.social[platform as keyof GameState["lifeSystems"]["social"]];
  return account ? action !== "register" : action === "register";
}
