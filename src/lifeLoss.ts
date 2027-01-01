import { settlePremiumContactDeath } from "./premiumGameplay.ts";
import { familyConnection } from "./contactLives.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import { currentCaregiver, getRelative, isKin, relativeLabel, relativesOf } from "./birthFamily.ts";
import { applyStats, lifeActivityOption, statsChange, type LifeActivityDefinition } from "./lifeActivities.ts";
import { isChild, isKnownPerson, isMatchId, personAge, personCity, personGender, personName, personRelationship, personSeed, storyPeople, type PeopleId } from "./peopleIdentity.ts";
import { visitFare } from "./peopleActivities.ts";
import { deathCauses, rollDeath, type Death, type DeathCause } from "./mortality.ts";
import { isTurned, turnedVampireDeath } from "./premiumVampire.ts";

export type Bereavement = { person: PeopleId; name: Text; relationship: Text };
export type DeathNotice = Bereavement & { memorial: boolean; organizes: boolean };
type Loss = Memory & { deathNotice: DeathNotice };

const t = (bg: string, en: string): Text => ({ bg, en });

function lossDetails(s: GameState, id: PeopleId): { details: Bereavement; joy: number; health: number } | null {
  const relative = isKin(id) ? getRelative(s, id) : undefined;
  const { family } = s.lifeSystems;
  const male = personGender(s, id) === "male";
  const bond = personRelationship(s, id) ?? 0;
  let relationship: Text;
  let closeness: number;
  if (family.partner === id) {
    relationship = family.stage === "married"
      ? male ? t("Съпруг", "Husband") : t("Съпруга", "Wife")
      : male ? t("Партньор", "Partner") : t("Партньорка", "Partner");
    closeness = family.stage === "married" || bond >= 65 ? 3 : 2;
  } else if (isChild(id)) {
    relationship = male ? t("Син", "Son") : t("Дъщеря", "Daughter");
    closeness = 3;
  } else if (relative) {
    relationship = relativeLabel(relative);
    const parent = relative.role === "mother" || relative.role === "father";
    closeness = relative.household || parent ? bond >= 45 ? 3 : 2 : relative.role === "sibling" || bond >= 55 ? 2 : 1;
  } else if (bond >= 53 || id === "friend") {
    relationship = male ? t("Приятел", "Friend") : t("Приятелка", "Friend");
    closeness = bond >= 75 ? 2 : 1;
  } else {
    return null;
  }
  return { details: { person: id, name: personName(s, id), relationship },
    joy: [0, -12, -18, -25][closeness], health: [0, 0, -2, -4][closeness] };
}

export function recentContactLosses(life: GameState): Loss[] {
  if (life.finished) return [];
  const entries: Loss[] = [];
  for (let index = life.history.length - 1; index >= 0; index--) {
    const entry = life.history[index];
    if (entry.age < life.age && entry.kind === "year") break;
    if (entry.age >= life.age - 1 && entry.deathNotice) entries.push({ ...entry, deathNotice: entry.deathNotice });
  }
  return entries;
}

export function recentBereavements(life: GameState) {
  return recentContactLosses(life).filter(entry => entry.deathNotice.memorial && entry.bereavement)
    .map(entry => ({ ...entry, bereavement: entry.bereavement! }));
}

function deathNotice(s: GameState, id: PeopleId, details?: Bereavement): DeathNotice {
  const relative = isKin(id) ? getRelative(s, id) : undefined;
  const role = relative?.role;
  const partner = s.lifeSystems.family.partner === id;
  const organizes = partner || isChild(id) || Boolean(relative && (
    relative.household || role === "mother" || role === "father" || role === "sibling"));
  const closeFamily = ["grandmother", "grandfather", "grandchild", "aunt", "uncle", "maternal-uncle", "niece-nephew", "cousin"];
  const memorial = organizes || (role !== undefined && closeFamily.includes(role) && (personRelationship(s, id) ?? 0) >= 55)
    || ((id === "rumi" || id === "niki") && (personRelationship(s, id) ?? 0) >= 55);
  const male = personGender(s, id) === "male";
  let relationship: Text;
  if (relative) {
    const connection = role === "contact-partner" || role === "contact-child" ? familyConnection(s, relative) : undefined;
    relationship = connection ?? relativeLabel(relative);
  }
  else if (partner || isChild(id)) relationship = details!.relationship;
  else if (id === "rumi") relationship = t("Леля", "Aunt");
  else if (id === "niki") relationship = t("Братовчед", "Cousin");
  else if (s.lifeSystems.family.formerPartners.some(row => row.id === id)) {
    relationship = male ? t("Бивш партньор", "Former partner") : t("Бивша партньорка", "Former partner");
  } else if (id === "mentor") relationship = t("Наставник", "Mentor");
  else relationship = details?.relationship ?? (male ? t("Познат", "Acquaintance") : t("Позната", "Acquaintance"));
  return { person: id, name: personName(s, id), relationship, organizes, memorial };
}

const arrangements = [
  { id: "burial", label: t("Организирай погребение", "Arrange a burial"),
    result: t("Уговорих погребението и съобщих на близките кога ще се съберем.", "I arranged the burial and told the family when we would gather.") },
  { id: "cremation", label: t("Организирай кремация", "Arrange a cremation"),
    result: t("Избрах кремация и уговорихме прощаването с близките.", "I chose cremation and made plans for a farewell with the family.") },
  { id: "private", label: t("Уговори прощаване в тесен кръг", "Plan a private farewell"),
    result: t("Запазихме тихо прощаване за най-близките. Семейството пое останалата организация.",
      "We planned a quiet farewell for the people closest to us. The family took care of the other arrangements.") },
];

function farewellDefinitions(life: GameState, entry: Loss) {
  const { person, name, organizes } = entry.deathNotice;
  const prefix = "farewell." + person + ".";
  const common = { category: "family", beforeChoice: true } as const;
  const taken = (options: LifeActivityDefinition[]) => options.some(option => life.history.some(row => row.id === option.id));
  const burial = !organizes || life.history.some(row => row.id === prefix + "burial");
  const attendance: LifeActivityDefinition[] = [
    { ...common, id: prefix + "attend", exclusive: prefix + "attendance",
      label: burial ? t("Отиди на погребението", "Attend the funeral") : t("Отиди на прощаването", "Attend the farewell"),
      description: t("Събери се с близките и си вземете сбогом.", "Join the others to say goodbye."),
      result: t(`Отидох да се сбогувам. Споделихме спомени за ${name.bg}.`, `I went to say goodbye. We shared memories of ${name.en}.`),
      walletDelta: s => -visitFare(s.city, entry.city), stats: { joy: 2 } },
    { ...common, id: prefix + "skip", exclusive: prefix + "attendance",
      label: t("Пропусни прощаването", "Skip the farewell"),
      description: t("Можеш да си спомниш за този човек насаме.", "You can remember this person privately."),
      result: t(`Пропуснах прощаването и си спомних за ${name.bg} насаме.`, `I skipped the farewell and remembered ${name.en} in my own time.`) },
  ];
  const attended = taken(attendance);
  const plans: LifeActivityDefinition[] = organizes && !attended && life.age >= 18 ? arrangements.map(plan => ({
    ...common, ...plan, id: prefix + plan.id, exclusive: prefix + "arrangements", minAge: 18,
    description: t("Уговори начина на прощаване с най-близките.", "Agree on how to say goodbye with the family."),
  })) : [];
  return { plans: taken(plans) ? [] : plans, attendance: attended ? [] : attendance };
}

export function farewellOptions(life: GameState, loss: Loss) {
  const { plans, attendance } = farewellDefinitions(life, loss);
  return { plans: plans.map(option => lifeActivityOption(life, option)), attendance: attendance.map(option => lifeActivityOption(life, option)) };
}

export function farewellActivity(life: GameState, id: string): LifeActivityDefinition | undefined {
  if (!id.startsWith("farewell.")) return;
  const loss = recentContactLosses(life).find(row => id.startsWith("farewell." + row.deathNotice.person + "."));
  if (!loss) return;
  const { plans, attendance } = farewellDefinitions(life, loss);
  return [...plans, ...attendance].find(option => option.id === id);
}

export function settlePeople(s: GameState, griefRules?: 1): GameState {
  const family = s.lifeSystems.family;
  const people = new Set<PeopleId>(relativesOf(s).map(relative => relative.id));
  for (const person of storyPeople) {
    // Recurring characters in the authored Tryavna plot must be present for their scenes.
    if ((!s.storyRoute || s.age >= 26) && isKnownPerson(s, person)) people.add(person);
  }
  for (const { id } of family.formerPartners) if (!storyPeople.some(person => person === id)) people.add(id);
  if (family.partner && !storyPeople.some(person => person === family.partner)) people.add(family.partner);
  for (const id of Object.keys(family.individuals ?? {})) {
    if (!isMatchId(id)) continue;
    const source = family.individuals?.[id]?.source;
    if (source === "evening" || source === "coworker") people.add(id);
  }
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
    if (death) result = recordContactDeath(result, id, death, griefRules);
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

export function recordContactDeath(s: GameState, id: PeopleId, outcome: Death | DeathCause, griefRules?: 1): GameState {
  const age = personAge(s, id);
  if (s.deceased[id] || age === null || age < 0 || (s.storyRoute && s.age < 26 && storyPeople.some(person => person === id))) return s;
  const city = personCity(s, id);
  const death = typeof outcome === "string" ? { age, cause: outcome } : outcome;
  const name = personName(s, id);
  const cause = deathCauses[death.cause];
  const partner = s.lifeSystems.family.partner === id;
  const relative = isKin(id) ? getRelative(s,id) : undefined;
  const grief = lossDetails(s, id);
  const newAcquaintance = isMatchId(id) && s.lifeSystems.family.individuals?.[id]?.source === "evening";
  const oldJoy = partner || isChild(id) || relative?.household ? -17 : newAcquaintance ? -3 : -9;
  const stats = applyStats(s.stats, griefRules && grief ? { joy: grief.joy, health: grief.health } : { joy: oldJoy });
  const memory: Memory = {
    age: s.age, city, kind: "event", id: "loss-" + id, witnesses: [], cashDelta: 0,
    title: { bg: name.bg + " почина", en: name.en + " died" },
    text: { bg: death.age + " г. · " + cause.bg, en: "Age " + death.age + " · " + cause.en },
    statsDelta: statsChange(s.stats, stats),
    ...(grief && { bereavement: grief.details }),
    deathNotice: deathNotice(s, id, grief?.details),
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
