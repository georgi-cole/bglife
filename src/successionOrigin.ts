import { parseAvatar, type AvatarTraits, type AvatarPresentation } from "./avatar.ts";
import type { BirthFamily, KinId, Relative } from "./birthFamily.ts";
import { isCity, type City } from "./cities.ts";
import type { GameState, Text } from "./engine.ts";
import { deathCauses, MAX_AGE, type Death } from "./mortality.ts";

type PersonAtSuccession = { name: Text; gender: AvatarPresentation; city: City; avatar: AvatarTraits; death?: Death };
export type SuccessionRelative = PersonAtSuccession & Pick<Relative, "id" | "role" | "ageAtBirth" | "household" | "bond" | "halfSibling">;
export type SuccessionChild = PersonAtSuccession & { age: number };

export type SuccessionOrigin = {
  age: number;
  city: City;
  amount: number;
  from: { key: string; name: Text; child: boolean };
  relatives: SuccessionRelative[];
  children: SuccessionChild[];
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

export function parseSuccessionOrigin(value: unknown): SuccessionOrigin | null {
  if (!record(value) || !integer(value.age, 0, MAX_AGE - 1) || !isCity(value.city)
    || !integer(value.amount, 0, Number.MAX_SAFE_INTEGER)
    || !record(value.from) || !copy(value.from.name) || typeof value.from.child !== "boolean"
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
    if (!entry || !integer(row.age, 0, value.age)) return null;
    children.push({ ...entry, age: row.age });
  }
  return { age: value.age, city: value.city, amount: value.amount,
    from: { key: value.from.key, name: value.from.name, child: value.from.child }, relatives, children };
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
  const childProfiles = origin.children.map(({ name, gender, age, city, death }, index) => {
    const id = `child-${index}` as const;
    lives[id] = { city };
    if (death) deceased[id] = death;
    return { name, gender, joinedAt: origin.age - age, ageAtJoin: 0, bond: 60 };
  });
  const caregiver = relatives.find(person => person.household && !deceased[person.id]);
  const upbringing: BirthFamily["upbringing"] = caregiver?.role === "mother" ? "mother"
    : caregiver?.role === "father" ? "father" : caregiver ? "relatives" : "foster";
  const { amount, age, city, from } = origin;
  return {
    ...life, succession: origin, age, city, cash: amount, deceased, storyRoute: false, sceneId: "",
    birthFamily: { upbringing, orphan: !relatives.some(person =>
      (person.role === "mother" || person.role === "father") && !deceased[person.id]), relatives },
    stats: { ...life.stats, brains: Math.min(60, 12 + age * 2) },
    lifeSystems: { ...life.lifeSystems,
      family: { ...life.lifeSystems.family, children: childProfiles.length, childProfiles },
      contacts: { relatives: [], lives },
    },
    history: [{
      age, city, id: "inheritance-received", kind: "event", witnesses: [], cashDelta: amount,
      title: t("Наследство", "Inheritance"),
      text: t("Получих своя дял от наследството на " + from.name.bg + ".",
        "I received my share of " + from.name.en + "’s estate."),
    }],
  };
}
