import { settlePremiumContactDeath } from "./premiumGameplay.ts";
import type { GameState, Memory } from "./engine.ts";
import { currentCaregiver, getRelative, isKin, relativesOf } from "./birthFamily.ts";
import { applyStats, statsChange } from "./lifeActivities.ts";
import { isChild, isKnownPerson, personAge, personCity, personGender, personName, personSeed, storyPeople, type PeopleId } from "./peopleIdentity.ts";
import { deathCauses, rollDeath, type Death, type DeathCause } from "./mortality.ts";
import { isTurned, turnedVampireDeath } from "./premiumVampire.ts";

export function settlePeople(s: GameState): GameState {
  const family = s.lifeSystems.family;
  const people = new Set<PeopleId>(relativesOf(s).map(relative => relative.id));
  for (const person of storyPeople) {
    // Recurring characters in the authored Tryavna plot must be present for their scenes.
    if ((!s.storyRoute || s.age >= 26) && isKnownPerson(s, person)) people.add(person);
  }
  for (const { id } of family.formerPartners) if (!storyPeople.some(person => person === id)) people.add(id);
  if (family.partner && !storyPeople.some(person => person === family.partner)) people.add(family.partner);
  for (const [index] of family.childProfiles.entries()) people.add(`child-${index}`);

  let result = s;
  for (const id of people) {
    if (result.deceased[id]) continue;
    const age = personAge(s, id);
    if (age === null || age < 0) continue;
    const vampire = s.premium?.vampire;
    const death = vampire && isTurned(vampire, id)
      ? turnedVampireDeath(s, vampire, id)
      : rollDeath({ age, sex: personGender(s, id), city: personCity(s, id) }, personSeed(s.seed, id));
    if (death) result = recordContactDeath(result, id, death);
  }
  if (s.age < 18 && s.birthFamily) {
    const before = currentCaregiver(s);
    const after = currentCaregiver(result);
    if (before && before.id !== after?.id) result.history.push({
      age: s.age, city: s.city, kind: "event", id: "caregiver-" + s.age, witnesses: [], cashDelta: 0,
      title: { bg: "Грижа у дома", en: "Care at home" },
      text: after
        ? { bg: after.name.bg + " пое грижата за теб.", en: after.name.en + " took over your care." }
        : { bg: "Приемно семейство пое грижата за теб.", en: "A foster family took over your care." },
    });
  }
  return result;
}

export function recordContactDeath(s: GameState, id: PeopleId, outcome: Death | DeathCause): GameState {
  const age = personAge(s, id);
  if (s.deceased[id] || age === null || age < 0 || (s.storyRoute && s.age < 26 && storyPeople.some(person => person === id))) return s;
  const city = personCity(s, id);
  const death = typeof outcome === "string" ? { age, cause: outcome } : outcome;
  const name = personName(s, id);
  const cause = deathCauses[death.cause];
  const partner = s.lifeSystems.family.partner === id;
  const relative = isKin(id) ? getRelative(s,id) : undefined;
  const grief = partner || isChild(id) || relative?.household ? -17 : -9;
  const stats = applyStats(s.stats, { joy: grief });
  const memory: Memory = {
    age: s.age, city, kind: "event", id: "loss-" + id, witnesses: [], cashDelta: 0,
    title: { bg: name.bg + " почина", en: name.en + " died" },
    text: { bg: death.age + " г. · " + cause.bg, en: "Age " + death.age + " · " + cause.en },
    statsDelta: statsChange(s.stats, stats),
  };
  const systems = s.lifeSystems;
  const jointShare = partner ? systems.familyDrama?.marriage?.joint?.player ?? 0 : 0;
  memory.cashDelta = jointShare;
  const keptHeirs = systems.legacy.heirs.filter(heir =>
    !(heir === "partner" && partner) && heir !== id);
  if (keptHeirs.includes("children") && !systems.family.childProfiles.some((_, index) => {
    const child = `child-${index}` as const;
    return child !== id && !s.deceased[child];
  })) keptHeirs.splice(keptHeirs.indexOf("children"), 1);
  return settlePremiumContactDeath({
    ...s, cash: s.cash + jointShare, stats, history: [...s.history, memory], deceased: { ...s.deceased, [id]: death },
    housing: id === "rumi" && s.housing === "rumi" ? "home" : s.housing,
    lifeSystems: {
      ...systems,
      family: partner ? { ...systems.family, partner: null, bond: 0, stage: "single", relationship: null } : systems.family,
      ...(partner && systems.familyDrama && { familyDrama: { ...systems.familyDrama, marriage: undefined, marriagePlan: undefined } }),
      legacy: { ...systems.legacy, heirs: keptHeirs, prepared: systems.legacy.prepared && (keptHeirs.length > 0 || !!systems.legacy.plan) },
    },
  }, id, s);
}
