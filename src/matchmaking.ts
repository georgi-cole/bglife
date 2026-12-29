import { cities, cityIds, inCityBg } from "./cities.ts";
import { activityOccurrences } from "./activityRhythm.ts";
import { contactBackground, nextPersonalContact } from "./contactBackground.ts";
import { contactDetails, introduceContact } from "./contactLives.ts";
import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition, LifeActivityOption } from "./lifeActivities.ts";
import { generatedName, bilingualName } from "./lifeProfile.ts";
import { lifeDraw } from "./mortality.ts";
import { isMatchId, personAge, personCity, personName, type MatchId, type PersonalContact } from "./peopleIdentity.ts";
import type { LifePrompt } from "./companions.ts";
import { lifeRegion, regionalLife } from "./regionalLife.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const interests = [
  t("планински разходки", "hiking"), t("филми и кинофестивали", "films and festivals"),
  t("готвене с приятели", "cooking with friends"), t("книги и концерти", "books and gigs"),
  t("уикенди извън града", "weekends out of town"), t("доброволчество в квартала", "neighbourhood volunteering"),
];
const intentions = {
  slow: t("Предпочита нещата да се развиват бавно.", "Prefers to take things slowly."),
  committed: t("Търси сериозна връзка.", "Looking for a serious relationship."),
  independent: t("Държи всеки да има време за себе си.", "Values time and independence."),
};
export type DatingPace = keyof typeof intentions;
const paces: DatingPace[] = ["slow", "committed", "independent"];
const ageBands = [[18, 24], [25, 34], [35, 44], [45, 54], [55, 64], [65, 120]] as const;
export type DatingProfile = { gender: PersonalContact["gender"]; age: number; pace: DatingPace; local: boolean; parent: boolean };
type FilterKey = "gender" | "age" | "pace" | "local" | "parent";
export type DatingFilters = Partial<Record<FilterKey, string>>;
const values = (items: [string, string, string][]) => items.map(([value, bg, en]) => ({ value, label: t(bg, en) }));
export const datingFilterGroups = [
  { key: "gender", label: t("Покажи ми", "Show me"), options: values([["female", "Жени", "Women"], ["male", "Мъже", "Men"]]) },
  { key: "age", label: t("Възраст", "Age"), options: ageBands.map(([min, max], i) => ({
    value: String(i), label: t(max === 120 ? min + "+" : min + "–" + max, max === 120 ? min + "+" : min + "–" + max),
  })) },
  { key: "pace", label: t("Какво търси", "Looking for"), options: values([
    ["committed", "Сериозна връзка", "A serious relationship"], ["slow", "Бавно опознаване", "Taking it slowly"], ["independent", "Лично пространство", "Independence"],
  ]) },
  { key: "local", label: t("Местоположение", "Location"), options: values([["true", "В моя град", "My city"], ["false", "Друг град", "Another city"]]) },
  { key: "parent", label: t("Деца", "Children"), options: values([["true", "Има деца", "Has children"], ["false", "Няма деца", "No children"]]) },
] as const satisfies readonly { key: FilterKey; label: Text; options: { value: string; label: Text }[] }[];

export function filterDatingOptions(options: readonly LifeActivityOption[], filters: DatingFilters) {
  return options.filter(({ datingProfile }) => {
    if (!datingProfile) return true;
    const { gender, age, pace, local, parent } = datingProfile;
    const band = filters.age === undefined || filters.age === "" ? undefined : ageBands[Number(filters.age)];
    return (!filters.gender || gender === filters.gender) && (!band || (age >= band[0] && age <= band[1]))
      && (!filters.pace || pace === filters.pace) && (!filters.local || String(local) === filters.local)
      && (!filters.parent || String(parent) === filters.parent);
  });
}

function legacyDatingOptions(life: GameState) {
  const { individuals = {} } = life.lifeSystems.family;
  const previous = new Set([life.profile?.name, ...Object.values(individuals).map(person => person?.name.bg)]);
  const start = Object.keys(individuals).reduce((max, id) => Math.max(max, Number(id.slice(6))), 0) + 1;
  const city = cityIds.indexOf(life.city);
  return [0, 1, 2].map(slot => {
    const id = `match-${start + slot}` as MatchId;
    const seed = (life.seed ^ Math.imul(start + slot, 0x9e3779b1) ^ Math.imul(city + 1, 0x85ebca6b)) >>> 0;
    const other = life.avatar?.presentation === "male" ? "female" : "male";
    const gender = slot === 1 ? other === "male" ? "female" : "male" : other;
    let raw = generatedName(seed, gender);
    for (let attempt = 1; previous.has(raw) && attempt <= 20; attempt++) raw = generatedName((seed + Math.imul(attempt, 2654435761)) >>> 0, gender);
    previous.add(raw);
    const range = life.age < 23 ? 6 : 12;
    const age = Math.max(18, Math.min(120, life.age + Math.floor(lifeDraw(seed, life.age, 109) * range) - Math.floor(range / 2)));
    const pace = (["slow", "committed", "independent"] as const)[Math.floor(lifeDraw(seed, life.age, 53) * 3)];
    const interest = interests[Math.floor(lifeDraw(seed, life.age, 97) * interests.length)];
    const contact: PersonalContact = { name: bilingualName(raw), gender, city: life.city, ageOffset: age - life.age, pace };
    return { id, contact, interest, age, intro: slot === 2, pace };
  });
}

function legacyDatingActivities(life: GameState): LifeActivityDefinition[] {
  if (life.progressionFrom === undefined || life.age < 18 || life.lifeSystems.family.partner) return [];
  return legacyDatingOptions(life).map(({ id, contact, interest, age, intro, pace }) => {
    const { name } = contact;
    return {
      id: "family.meet." + id, category: "family", minAge: 18, cost: intro ? 1800 : 900,
      label: t(`${name.bg} · ${age} г.`, `${name.en} · ${age}`),
      description: t(`Харесва ${interest.bg}. ${intentions[pace].bg}`, `Enjoys ${interest.en}. ${intentions[pace].en}`),
      branch: intro
        ? { id: "dating-introduction", label: t("Запознай се чрез познати", "Meet someone through friends"),
          description: t("Запознай се с човек от града.", "Meet someone local.") }
        : { id: "dating-app", label: t("Разгледай профили в Tinder", "Browse Tinder profiles"),
          description: t("Избери с кого да се видиш.", "Choose someone to meet.") },
      result: t(`Запознах се с ${name.bg} ${inCityBg(life.city)}. Заговорихме се за ${interest.bg} и се уговорихме да се видим пак.`,
        `I met ${name.en} in ${cities[life.city].name.en}. We talked about ${interest.en} and made plans to meet again.`),
      stats: { joy: 4 },
      update: s => ({ ...s.lifeSystems, family: { ...s.lifeSystems.family, partner: id, stage: "dating",
        bond: intro ? 38 : pace === "committed" ? 34 : 29,
        individuals: { ...s.lifeSystems.family.individuals, [id]: contact } } }),
    };
  });
}

export function replayDatingActivity(life: GameState, id: string) {
  return id.startsWith("family.meet.match-") ? legacyDatingActivities(life).find(option => option.id === id) : undefined;
}

export function datingActivities(life: GameState): LifeActivityDefinition[] {
  if ((!life.path && life.progressionFrom === undefined) || life.age < 18 || life.lifeSystems.family.partner) return [];
  const start = nextPersonalContact(life);
  const usedNames = new Set([life.profile?.name, ...Object.values(life.lifeSystems.family.individuals ?? {}).map(person => person?.name.bg)]);
  const inRegion = cityIds.filter(city => city !== life.city && lifeRegion(city) === lifeRegion(life.city));
  const nearby = inRegion.length ? inRegion : cityIds.filter(city => city !== life.city);
  const offsets = [1, 0, -3, 5, -6, 8, 3, -9, 15, -12, 12, 22, -1, 4];
  return offsets.map((offset, slot): LifeActivityDefinition => {
    const id = `match-${start + slot}` as const;
    const seed = (life.seed ^ Math.imul(start + slot, 0x9e3779b1) ^ Math.imul(cityIds.indexOf(life.city) + 1, 0x85ebca6b)) >>> 0;
    const intro = slot >= 12;
    const opposite = life.avatar?.presentation === "male" ? "female" : "male";
    const gender = slot % 2 === 0 ? opposite : opposite === "male" ? "female" : "male";
    const city = !intro && slot % 3 === 2 ? nearby[Math.floor(lifeDraw(seed, life.age, 31) * nearby.length)] : life.city;
    const age = Math.max(18, Math.min(120, life.age + offset + Math.floor(lifeDraw(seed, life.age, 23) * 3) - 1));
    const pace = paces[(slot + Math.floor(lifeDraw(seed, life.age, 67) * paces.length)) % paces.length];
    const hobbies = [...interests, t(`местните концерти около ${regionalLife(city).places[0].bg}`,
      `concerts near ${regionalLife(city).places[0].en}`)];
    const interest = hobbies[Math.floor(lifeDraw(seed, life.age, 97) * hobbies.length)];
    let raw = generatedName(seed, gender);
    for (let attempt = 1; usedNames.has(raw) && attempt <= 20; attempt++) raw = generatedName((seed + Math.imul(attempt, 2654435761)) >>> 0, gender);
    usedNames.add(raw);
    const name = bilingualName(raw);
    const background = contactBackground(life, id, age, gender, city, interest);
    const parent = background.childAges.length > 0;
    const contact: PersonalContact = { name, gender, city, ageOffset: age - life.age, pace, source: "dating", background };
    const branch = intro ? { id: "dating-introduction", label: t("Запознай се чрез познати", "Meet someone through friends"),
      description: t("Виж кого биха ти представили приятелите ти.", "See who your friends could introduce you to.") }
      : { id: "dating-app", label: t("Разгледай профили в Tinder", "Browse Tinder profiles"),
        description: t("Избери с кого да се видиш.", "Choose someone to meet.") };
    return {
      id: "family.meet.profile." + id, category: "family", minAge: 18, cost: city !== life.city ? 3000 : intro ? 1800 : 900,
      label: t(`${name.bg} · ${age} г.`, `${name.en} · ${age}`), branch, confirm: true,
      datingProfile: { gender, age, pace, local: city === life.city, parent },
      description: t(`${cities[city].name.bg} · ${parent ? "Има деца" : "Няма деца"}. Харесва ${interest.bg}. ${intentions[pace].bg}`,
        `${cities[city].name.en} · ${parent ? "Has children" : "No children"}. Enjoys ${interest.en}. ${intentions[pace].en}`),
      result: t(`Запознах се ${/^[сз]/iu.test(name.bg) ? "със" : "с"} ${name.bg} ${inCityBg(city)}. Заговорихме се за ${interest.bg} и се уговорихме да се видим пак.`,
        `I met ${name.en} in ${cities[city].name.en}. We talked about ${interest.en} and made plans to meet again.`),
      stats: { joy: 4 },
      update: s => {
        const systems = introduceContact(s, id, contact);
        return { ...systems, family: { ...systems.family, partner: id, stage: "dating", bond: intro ? 38 : pace === "committed" ? 34 : 29 } };
      },
    };
  });
}

export function knownMatchActivities(id: MatchId): LifeActivityDefinition[] {
  const contact = (s: GameState) => s.lifeSystems.family.individuals?.[id];
  const prefix = "people." + id + ".";
  return [
    {
      id: prefix + "ask-out", category: "family", minAge: 18, contact: id, sameCity: "always", confirm: true,
      label: t("Покани на среща", "Ask on a date"),
      description: t("Предложи среща, ако интересът е взаимен.", "Suggest a date if there’s mutual interest."),
      visible: s => contact(s)?.source === "evening" && !s.lifeSystems.family.partner
        && !s.lifeSystems.family.formerPartners.some(person => person.id === id) && (personAge(s, id) ?? 0) >= 18,
      requires: s => {
        const relationship = s.lifeSystems.contacts?.lives[id]?.relationship;
        if (relationship && !s.deceased[relationship.partner]) return t("Този човек вече има партньор.", "This person already has a partner.");
        return (contact(s)?.bond ?? 0) < 38 ? t("Първо се опознайте малко повече.", "Get to know each other a little better first.") : null;
      },
      result: t("Поканата беше приета. Уговорихте си ден, в който и двамата сте свободни.",
        "They said yes. You picked a day when both of you are free."),
      cost: 1600, stats: { joy: 5 },
      update: s => ({ ...s.lifeSystems, family: {
        ...s.lifeSystems.family, partner: id, stage: "dating", bond: contact(s)!.bond ?? 38,
        partnerHomes: { ...s.lifeSystems.family.partnerHomes, [id]: personCity(s, id) },
      } }),
    },
    {
      id: prefix + "life-story", category: "family", contact: id, minAge: 16,
      label: t("Поговорете за семейството и работата", "Talk about family and work"),
      description: t("Поговорете за семейството, работата и общите ви планове.", "Talk about family, work and what you want for the future."),
      result: t("Разказахме си повече за живота си.", "We told each other more about our lives."),
      visible: s => Boolean(contact(s)?.background),
      stats: { joy: 3 },
      resolve: s => {
        const info = contactDetails(s, id);
        const children = info.children.map(child => child.name);
        const background = contact(s)!.background!;
        const topics = [background.family];
        if (info.work) topics.push(t(`Поговорихме за работата. Запомних с какво се занимава · ${info.work.bg}.`,
          `We talked about work. I remembered their line of work · ${info.work.en}.`));
        if (children.length) topics.push(t(`Поговорихме как да намерим време за срещи покрай ${children.map(child => child.bg.split(" ")[0]).join(" и ")}.`,
          "We talked about making time to see each other around the children’s schedules."));
        if (background.former) topics.push(t(`Разказа ми за ${background.former.name.bg} и за това как са си поделили ежедневните задачи след раздялата.`,
          `They told me about ${background.former.name.en} and how they divided their responsibilities after the split.`));
        return { result: topics[activityOccurrences(s, prefix + "life-story") % topics.length] };
      },
    },
  ];
}

export function relationshipPace(life: GameState, step: "commit" | "engage" | "marry", legacy: boolean): Text | null {
  const { partner, relationship, individuals, bond } = life.lifeSystems.family;
  if (!partner || !isMatchId(partner) || !relationship) return null;
  const pace = individuals?.[partner]?.pace;
  if (!legacy) {
    if (step === "commit" && bond < (pace === "slow" ? 55 : pace === "independent" ? 50 : 42)) {
      return t("Нужна е още близост. Уговорете си среща или поговорете за това какво искате.",
        "You need a closer bond. Go on another date or talk about what you both want.");
    }
    if (step === "engage" && bond < (pace === "slow" ? 73 : pace === "independent" ? 69 : 64)) {
      return t("Поговорете още за общите си планове, преди да предложиш брак.",
        "Talk more about your plans together before proposing.");
    }
    return null;
  }
  const years = life.age - relationship.startedAt;
  if (step === "commit" && years < (pace === "slow" ? 2 : 1)) return t("Дайте си още време да се опознаете.", "Give yourselves more time to get to know each other.");
  if (step === "engage" && years < (pace === "committed" ? 2 : 3)) return t("Преди годежа искате да преживеете още неща заедно.", "You want more shared history before getting engaged.");
  if (step === "marry" && life.age <= (relationship.engagedAt ?? relationship.startedAt)) return t("Планирайте сватбата за следващата година.", "Plan the wedding for next year.");
  return null;
}

const movePromptId = "family-relocation";
const join = "family.move-together";
const apart = "family.long-distance";

export function afterPartnerMove(previous: GameState, next: GameState): GameState {
  const { partner } = previous.lifeSystems.family;
  if (previous.progressionFrom === undefined || previous.city === next.city || !partner || previous.deceased[partner]) return next;
  const city = personCity(previous, partner);
  const { family } = next.lifeSystems;
  if (city === next.city) return { ...next, lifeSystems: { ...next.lifeSystems,
    family: { ...family, relocation: undefined, partnerHomes: { ...family.partnerHomes, [partner]: city } } } };
  const updated = { ...next, lifeSystems: { ...next.lifeSystems, family: {
    ...family, partnerHomes: { ...family.partnerHomes, [partner]: city }, relocation: { partner, at: next.age },
  } } };
  const prompt = partnerRelocation(updated)!;
  return { ...updated, history: [...updated.history, { id: prompt.id, age: next.age, city: next.city, kind: "event",
    title: prompt.title, text: prompt.body, witnesses: [], cashDelta: 0 }] };
}

export function partnerRelocation(life: GameState): LifePrompt | null {
  const { partner, relocation } = life.lifeSystems.family;
  if (!partner || life.deceased[partner] || partner !== relocation?.partner || personCity(life, partner) === life.city) return null;
  const name = personName(life, partner);
  const city = personCity(life, partner);
  return { id: movePromptId, title: t("Как ще живеем след преместването?", "How will we live after the move?"),
    body: t(`${name.bg} още живее ${inCityBg(city)}. Решете дали да потърсите общ дом или да запазите връзка от разстояние.`,
      `${name.en} still lives in ${cities[city].name.en}. Decide whether to share a home or stay together long-distance.`),
    choices: [join, apart] };
}

export function relocationActivities(life: GameState): LifeActivityDefinition[] {
  const { partner, bond, stage } = life.lifeSystems.family;
  if (!partner || life.deceased[partner] || life.progressionFrom === undefined || personCity(life, partner) === life.city) return [];
  const name = personName(life, partner);
  return [{
    id: join, category: "family", minAge: 18, label: t("Планирайте общ дом", "Plan a home together"),
    description: t("Уговорете кога да заживеете в един град.", "Agree on when to live in the same city."),
    requires: () => stage === "dating" || bond < 55
      ? t("Първо изградете доверие и сериозна връзка.", "Build trust and a committed relationship first.") : null,
    result: t(`${name.bg} уреди преместването. От тази година отново живеем в един град.`,
      `${name.en} arranged the move. We live in the same city again this year.`),
    update: s => ({ ...s.lifeSystems, family: { ...s.lifeSystems.family, relocation: undefined,
      partnerHomes: { ...s.lifeSystems.family.partnerHomes, [partner]: s.city } },
      ...(s.lifeSystems.contacts && { contacts: { ...s.lifeSystems.contacts, lives: { ...s.lifeSystems.contacts.lives,
        [partner]: { ...s.lifeSystems.contacts.lives[partner], city: s.city } } } }) }),
  }, ...(partnerRelocation(life) ? [{
    id: apart, category: "family" as const, minAge: 18, label: t("Опитайте от разстояние", "Try long-distance"),
    description: t("Засега запазете домовете си в двата града.", "Keep your homes in both cities for now."),
    result: t("Решихме да си ходим на гости и засега да запазим двата дома.", "We agreed to visit and keep both our homes for now."),
    update: (s: GameState) => ({ ...s.lifeSystems, family: { ...s.lifeSystems.family, relocation: undefined } }),
  }] : [])];
}
