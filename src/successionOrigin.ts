import { parseAvatar, type AvatarTraits, type AvatarPresentation } from "./avatar.ts";
import type { BirthFamily, KinId, Relative } from "./birthFamily.ts";
import { isCity, type City } from "./cities.ts";
import type { GameState, Text } from "./engine.ts";
import { deathCauses, MAX_AGE, type Death } from "./mortality.ts";
import { companionState, parseHomeCompanions, type Companion } from "./companions.ts";
import { jobTypes, type JobId } from "./cityPaths.ts";
import type { ContactLife } from "./contactLives.ts";
import { heirSavingsMemory } from "./successionEstate.ts";

type PersonAtSuccession = { name: Text; gender: AvatarPresentation; city: City; avatar: AvatarTraits; death?: Death };
export type SuccessionRelative = PersonAtSuccession & Pick<Relative, "id" | "role" | "ageAtBirth" | "household" | "bond" | "halfSibling">;
export type SuccessionChild = PersonAtSuccession & { age: number; withPartner?: true };
export type SuccessionCareer = {
  education?: ContactLife["education"]; job?: JobId; tenure: number; retired: boolean; serviceYears?: number;
};
type SuccessionPartner = SuccessionChild & { yearsTogether: number; married: boolean };

export type SuccessionOrigin = {
  age: number;
  city: City;
  amount: number;
  from: { key: string; name: Text; child: boolean; living?: true; heir?: `child-${number}` };
  savings?: number;
  relatives: SuccessionRelative[];
  children: SuccessionChild[];
  companions?: Companion[];
  career?: SuccessionCareer;
  partner?: SuccessionPartner;
};

const roles = ["mother", "father", "grandmother", "grandfather", "sibling", "aunt", "uncle", "contact-partner"] as const;
const t = (bg: string, en: string): Text => ({ bg, en });

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function copy(value: unknown): value is Text {
  return record(value) && typeof value.bg === "string" && value.bg.length > 0 && value.bg.length <= 160
    && typeof value.en === "string" && value.en.length > 0 && value.en.length <= 160;
}

function death(value: unknown): value is Death {
  return record(value) && integer(value.age, 0, Number.MAX_SAFE_INTEGER)
    && typeof value.cause === "string" && Object.hasOwn(deathCauses, value.cause);
}

function person(row: Record<string, unknown>): PersonAtSuccession | null {
  const avatar = parseAvatar(row.avatar);
  if (!avatar || !copy(row.name) || !isCity(row.city) || (row.gender !== "female" && row.gender !== "male")
    || avatar.presentation !== row.gender || ("death" in row && !death(row.death))) return null;
  return { name: row.name, gender: row.gender, city: row.city, avatar, ...(death(row.death) && { death: row.death }) };
}

function careerAtSuccession(value: unknown): SuccessionCareer | null {
  if (!record(value) || typeof value.retired !== "boolean" || !integer(value.tenure, 0, MAX_AGE)) return null;
  const { education, job, serviceYears } = value;
  if (serviceYears !== undefined && !integer(serviceYears, value.tenure, MAX_AGE)) return null;
  if (education !== undefined && education !== "school" && education !== "secondary"
    && education !== "university" && education !== "higher") return null;
  if (job !== undefined && (typeof job !== "string" || !Object.hasOwn(jobTypes, job))) return null;
  return { ...(education && { education }), ...(job && { job: job as JobId }), tenure: value.tenure, retired: value.retired,
    ...(serviceYears !== undefined && { serviceYears }) };
}

function partnerAtSuccession(value: unknown, age: number): SuccessionPartner | null {
  if (!record(value) || !integer(value.age, 18, MAX_AGE) || !integer(value.yearsTogether, 0, Math.max(0, age - 18))
    || typeof value.married !== "boolean") return null;
  const profile = person(value);
  return profile && !profile.death ? { ...profile, age: value.age, yearsTogether: value.yearsTogether, married: value.married } : null;
}

export function parseSuccessionOrigin(value: unknown): SuccessionOrigin | null {
  if (!record(value) || !integer(value.age, 0, MAX_AGE - 1) || !isCity(value.city)
    || !integer(value.amount, 0, Number.MAX_SAFE_INTEGER)
    || !record(value.from) || !copy(value.from.name) || typeof value.from.child !== "boolean"
    || ("savings" in value && !integer(value.savings, 0, Number.MAX_SAFE_INTEGER - value.amount))
    || ("heir" in value.from && (value.from.living !== true || !value.from.child
      || typeof value.from.heir !== "string" || !/^child-(0|[1-9]\d{0,2})$/.test(value.from.heir)))
    || ("living" in value.from && (value.from.living !== true || value.amount !== 0 || "companions" in value))
    || typeof value.from.key !== "string" || !/^\d{1,10}-[a-z0-9]{1,14}$/.test(value.from.key)
    || !Array.isArray(value.relatives) || value.relatives.length > 512
    || !Array.isArray(value.children) || value.children.length > 512) return null;
  const relatives: SuccessionRelative[] = [];
  const ids = new Set<KinId>();
  for (const row of value.relatives) {
    if (!record(row)) return null;
    const entry = person(row);
    const role = roles.find(role => role === row.role);
    if (!entry || !role || typeof row.id !== "string" || !/^kin-[a-z0-9-]{1,46}$/.test(row.id)
      || !integer(row.ageAtBirth, -MAX_AGE, Number.MAX_SAFE_INTEGER) || row.ageAtBirth + value.age < 0
      || typeof row.household !== "boolean" || !integer(row.bond, 0, 100)
      || ("halfSibling" in row && row.halfSibling !== true)) return null;
    const id = row.id as KinId;
    if (ids.has(id)) return null;
    ids.add(id);
    relatives.push({ ...entry, id, role, ageAtBirth: row.ageAtBirth, household: row.household, bond: row.bond,
      ...(row.halfSibling === true && { halfSibling: true as const }) });
  }
  const children: SuccessionChild[] = [];
  for (const row of value.children) {
    if (!record(row)) return null;
    const entry = person(row);
    if (!entry || !integer(row.age, 0, value.age) || ("withPartner" in row && row.withPartner !== true)) return null;
    children.push({ ...entry, age: row.age, ...(row.withPartner === true && { withPartner: true }) });
  }
  const companions = "companions" in value ? parseHomeCompanions(value.companions) : undefined;
  const career = "career" in value ? careerAtSuccession(value.career) : undefined;
  const partner = "partner" in value ? partnerAtSuccession(value.partner, value.age) : undefined;
  if (companions === null || career === null || partner === null || (!partner && children.some(child => child.withPartner))) return null;
  return { age: value.age, city: value.city, amount: value.amount,
    from: { key: value.from.key, name: value.from.name, child: value.from.child,
      ...(value.from.living === true && { living: true as const }),
      ...(typeof value.from.heir === "string" && { heir: value.from.heir as `child-${number}` }) }, relatives, children,
    ...(typeof value.savings === "number" && { savings: value.savings }),
    ...(companions && { companions }), ...(career && { career }), ...(partner && { partner }) };
}

export function applySuccessionOrigin(life: GameState, origin: SuccessionOrigin): GameState {
  const deceased: GameState["deceased"] = {};
  const relatives: Relative[] = [];
  const lives: NonNullable<GameState["lifeSystems"]["contacts"]>["lives"] = {};
  for (const { city, death, avatar: _avatar, ...relative } of origin.relatives) {
    relatives.push(relative);
    lives[relative.id] = { city };
    if (death) deceased[relative.id] = death;
  }
  const childProfiles = origin.children.map(({ name, gender, age, city, death, withPartner }, index) => {
    const id = `child-${index}` as const;
    lives[id] = { city };
    if (death) deceased[id] = death;
    return { name, gender, joinedAt: origin.age - age, ageAtJoin: 0, bond: 60,
      ...(withPartner && { otherParent: "match-0" as const }) };
  });
  const caregiver = relatives.find(person => person.household && !deceased[person.id]);
  const upbringing: BirthFamily["upbringing"] = caregiver?.role === "mother" ? "mother"
    : caregiver?.role === "father" ? "father" : caregiver ? "relatives" : "foster";
  const { amount, age, city, from, partner } = origin;
  const togetherAt = partner ? age - partner.yearsTogether : age;
  return {
    ...life, succession: origin, age, city, cash: amount + (origin.savings ?? 0), deceased, storyRoute: false, sceneId: "",
    birthFamily: { upbringing, orphan: !relatives.some(person =>
      (person.role === "mother" || person.role === "father") && !deceased[person.id]), relatives },
    stats: { ...life.stats, brains: Math.min(60, 12 + age * 2) },
    lifeSystems: { ...life.lifeSystems, familyDrama: undefined,
      ...(origin.companions && { pets: companionState(origin.companions) }),
      family: { ...life.lifeSystems.family, children: childProfiles.length, childProfiles,
        ...(partner && { partner: "match-0", stage: partner.married ? "married" : "committed", bond: 65,
          relationship: { startedAt: togetherAt, marriedAt: partner.married ? togetherAt : null, firstKissAt: null, usesCondom: null },
          individuals: { "match-0": { name: partner.name, gender: partner.gender, ageOffset: partner.age - age, city: partner.city, avatar: partner.avatar } },
          partnerHomes: { "match-0": partner.city } }) },
      contacts: { relatives: [], lives },
    },
    history: [{
      age, city, id: from.living ? "generation-handoff" : "inheritance-received", kind: "event", witnesses: [], cashDelta: amount,
      title: from.living ? t("Смяна на поколението", "Generation handoff") : t("Наследство", "Inheritance"),
      text: from.living ? t("Играта продължава с мен, докато " + from.name.bg + " е още сред семейството.",
        "Play passed to me while " + from.name.en + " was still alive.")
        : t("Получих своя дял от наследството на " + from.name.bg + ".",
          "I received my share of " + from.name.en + "'s estate."),
    }, ...(origin.savings ? [heirSavingsMemory(age, city, origin.savings)] : []), ...(origin.companions ?? []).map((pet): GameState["history"][number] => ({
      age, city, id: "pets-inherited-" + pet.id, kind: "event", witnesses: [], cashDelta: 0,
      title: t(`${pet.name.bg} остава в семейството`, `${pet.name.en} stays in the family`),
      text: t(`От днес аз се грижа за ${pet.name.bg}.`, `From today I’m taking care of ${pet.name.en}.`),
    }))],
  };
}
