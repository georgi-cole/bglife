import type { GameState, PersonId } from "./engine.ts";
import type { LifeActivityDefinition, LifeSystems, Platform } from "./lifeActivities.ts";
import { isKin } from "./birthFamily.ts";
import { childIndex, isChild, isMatchId, personRelationship } from "./peopleIdentity.ts";
import { lifeStatKeys, type LifeStats } from "./lifeStats.ts";

const everyday = new Set([
  "family.time-together", "gym.walk", "gym.run", "gym.weights", "gym.hiit", "gym.crossfit",
  "fun.child-play", "fun.cinema", "fun.dinner", "fun.theatre", "fun.concert", "fun.club",
  "fun.bar", "fun.escape-room", "fun.mall", "fun.practice-music", "fun.drawing",
  "fun.digital-project", "fun.language-exchange", "holidays.picnic", "holidays.weekend",
  "aesthetics.hair", "aesthetics.massage", "aesthetics.facial", "aesthetics.nails",
  "aesthetics.makeup", "aesthetics.barber", "hospital.gp", "hospital.therapy",
  "hospital.psychiatrist", "hospital.eyes",
]);

const recurringContacts = new Set([
  "bedtime", "park", "playground", "board-game", "outdoor-play", "skate", "voice-note", "coffee", "game",
  "gaming", "basketball", "meme", "cinema", "feedback", "advice", "video-call", "takeaway",
  "concert", "check-in", "remote-message", "remote-parcel", "visit", "walk", "fitness",
  "gift", "give-money", "compliment", "conversation", "family-time", "family-story",
  "family-advice", "family-help", "family-recipe", "family-album", "hold-hands",
  "kiss", "inside-joke", "sunday-ritual", "life-story", "catch-up", "meet-again",
]);

const relationshipSteps = new Set(["family.commit", "family.engage", "family.marry", "family.marry.dinner", "family.marry.horo"]);

function recurringGroup(id: string): string | undefined {
  if (everyday.has(id)) return id;
  if (id.startsWith("fun.local-culture.") || id.startsWith("gym.local-training.")) return id;
  if (/^night-out\.(bar|club|dinner|live)\.visit$/.test(id)) return id;
  const [scope, target, verb] = id.split(".");
  if (scope === "social" && target && verb && verb !== "register") return scope + "." + target;
  if (scope === "people" && target && verb && recurringContacts.has(verb)) return [scope, target, verb].join(".");
}

export function isRecurringActivity(id: string) {
  return recurringGroup(id) !== undefined;
}

export function usesActivityRhythm(id: string) {
  return isRecurringActivity(id) || relationshipSteps.has(id);
}

export function recurringUses(life: GameState, id: string): number {
  const group = recurringGroup(id);
  if (!group || !life.usedActions.length) return 0;
  return life.usedActions.filter(used => recurringGroup(used) === group).length;
}

export function activityOccurrences(life: GameState, id: string): number {
  return life.history.reduce((count, event) => count + Number(event.kind === "action" && event.id === id), 0);
}

// Repeated activities still take place and have their normal cost. Only first-time
// stat bonuses and diminishing relationship gains are available within the year.
export function capRepeatedStats(previous: LifeStats, next: LifeStats): LifeStats {
  const capped = { ...next };
  for (const key of lifeStatKeys) capped[key] = Math.min(previous[key], next[key]);
  return capped;
}

function dampenGain(before: number, after: number, uses: number) {
  if (after <= before) return after;
  return before + Math.round((after - before) * ([1, .6, .35, .2][uses] ?? 0));
}

export function recurringTrust(trust: Partial<Record<PersonId, number>> | undefined, uses: number) {
  if (!trust || !uses) return trust;
  const result = { ...trust };
  for (const id of Object.keys(result) as PersonId[]) result[id] = dampenGain(0, result[id] ?? 0, uses);
  return result;
}

export function recurringSystems(life: GameState, updated: LifeSystems, definition: LifeActivityDefinition, uses: number): LifeSystems {
  if (!uses || updated === life.lifeSystems) return updated;
  const { family, social } = life.lifeSystems;
  const contact = definition.contact;
  if (definition.category === "social") {
    const platform = definition.id.split(".")[1] as Platform;
    const before = social[platform];
    const after = updated.social[platform];
    if (before && after) return { ...updated, social: { ...updated.social, [platform]: {
      ...after, followers: dampenGain(before.followers, after.followers, uses),
    } } };
  }
  if (definition.id === "family.time-together" || (contact && contact === family.partner)) {
    return { ...updated, family: { ...updated.family, bond: dampenGain(family.bond, updated.family.bond, uses) } };
  }
  if (contact && isChild(contact)) {
    const index = childIndex(contact);
    const before = family.childProfiles[index];
    const after = updated.family.childProfiles[index];
    if (before && after) return { ...updated, family: { ...updated.family,
      childProfiles: updated.family.childProfiles.map((child, i) => i === index
        ? { ...child, bond: dampenGain(before.bond, after.bond, uses) } : child),
    } };
  }
  if (contact && isKin(contact)) {
    const before = personRelationship(life, contact);
    const after = updated.kinBonds?.[contact];
    if (before !== null && after !== undefined) return { ...updated, kinBonds: {
      ...updated.kinBonds, [contact]: dampenGain(before, after, uses),
    } };
  }
  if (contact && isMatchId(contact)) {
    const person = updated.family.individuals?.[contact];
    const before = family.individuals?.[contact]?.bond;
    if (person?.bond !== undefined && before !== undefined) return { ...updated, family: { ...updated.family,
      individuals: { ...updated.family.individuals, [contact]: { ...person, bond: dampenGain(before, person.bond, uses) } },
    } };
  }
  return updated;
}
