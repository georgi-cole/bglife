import { cities, cityIds, inCityBg } from "./cities.ts";
import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { generatedName, bilingualName } from "./lifeProfile.ts";
import { lifeDraw } from "./mortality.ts";
import { isMatchId, personCity, personName, type MatchId, type PersonalContact } from "./peopleIdentity.ts";
import type { LifePrompt } from "./companions.ts";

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

function datingOptions(life: GameState) {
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

export function datingActivities(life: GameState): LifeActivityDefinition[] {
  if (life.progressionFrom === undefined || life.age < 18 || life.lifeSystems.family.partner) return [];
  return datingOptions(life).map(({ id, contact, interest, age, intro, pace }) => {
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
