import { relativesOf } from "./birthFamily.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import type { LifeActivityDefinition, LifeSystems } from "./lifeActivities.ts";
import { isKnownPerson, personAge, personCity, personName, personRelationship, type PeopleId } from "./peopleIdentity.ts";

type Species = "dog" | "cat";
export const ANNUAL_PET_CARE = 24_000;
export const MAX_ACTIVE_COMPANIONS = 10;
type Program = "unoffered" | "offered" | "enrolled" | "extended";
export type Companion = { id: number; species: Species; name: Text; age: number; bond: number; program: Program; offeredAt?: number; journeyYears?: number };
export type Pets = { adopted: boolean; rescued: boolean; bond: number; companions?: Companion[] };
export type LifePrompt = { id: string; title: Text; body: Text; choices: string[] };

const t = (bg: string, en: string): Text => ({ bg, en });
const names = {
  dog: [t("Балкан", "Balkan"), t("Мечо", "Mecho"), t("Рая", "Raya"), t("Бари", "Bari"), t("Зара", "Zara")],
  cat: [t("Пухи", "Puhi"), t("Мара", "Mara"), t("Кестен", "Kesten"), t("Луна", "Luna"), t("Пипа", "Pipa")],
};
const additionalNames = {
  dog: [t("Рони", "Roni"), t("Зора", "Zora"), t("Лъки", "Lucky"), t("Макс", "Max"), t("Неро", "Nero")],
  cat: [t("Слива", "Sliva"), t("Зимка", "Zimka"), t("Топчо", "Topcho"), t("Мока", "Mocha"), t("Сажда", "Sazhda")],
};
const speciesName = { dog: t("куче", "dog"), cat: t("котка", "cat") };
const seniorAge = { dog: 10, cat: 12 };
const departureAge = 99;
const offerGraceYears = 3;

export function companionsAtHome(pets: Pets): Companion[] {
  return pets.companions?.filter(pet => pet.journeyYears === undefined) ?? [];
}

export function activeCompanionCount(pets: Pets): number {
  return pets.companions ? companionsAtHome(pets).length : Number(pets.adopted) + Number(pets.rescued);
}

export function companionSpace(life: GameState): Text | null {
  return activeCompanionCount(life.lifeSystems.pets) >= MAX_ACTIVE_COMPANIONS
    ? t("Вече се грижиш за 10 любимци у дома.", "Your home already has 10 pets.")
    : null;
}

export function companionState(companions: Companion[]): Pets {
  const home = companions.filter(pet => pet.journeyYears === undefined);
  return {
    adopted: home.some(pet => pet.species === "dog"), rescued: home.some(pet => pet.species === "cat"),
    bond: home.length ? Math.round(home.reduce((sum, pet) => sum + pet.bond, 0) / home.length) : 0, companions,
  };
}

function newCompanion(life: GameState, id: number, species: Species, age: number, bond: number): Companion {
  const candidates = names[species];
  const first = candidates[(life.seed + id) % candidates.length];
  const occupied = new Set(companionsAtHome(life.lifeSystems.pets).map(pet => pet.name.bg));
  const name = [first, ...candidates, ...additionalNames[species]].find(candidate => !occupied.has(candidate.bg)) ?? first;
  return { id, species, name, age, bond, program: "unoffered" };
}

export function nextCompanionName(life: GameState, species: Species): Text {
  const id = (life.lifeSystems.pets.companions?.at(-1)?.id ?? 0) + 1;
  return newCompanion(life, id, species, 1, 0).name;
}

export function restoreCompanions(life: GameState): Pets {
  const { pets } = life.lifeSystems;
  if (pets.companions) return pets;
  const companions: Companion[] = [];
  for (const [present, species, action] of [[pets.adopted, "dog", "pets.adopt"], [pets.rescued, "cat", "pets.rescue"]] as const) {
    if (!present) continue;
    const adopted = life.history.find(row => row.id === action);
    companions.push(newCompanion(life, companions.length + 1, species,
      Math.min(departureAge - 1, 1 + (adopted ? Math.max(0, life.age - adopted.age) : 0)), pets.bond));
  }
  return companionState(companions);
}

export function acquireCompanion(life: GameState, species: Species, bond: number): LifeSystems {
  const { pets } = life.lifeSystems;
  if (!pets.companions) return { ...life.lifeSystems, pets: { ...pets,
    [species === "dog" ? "adopted" : "rescued"]: true, bond: Math.min(100, pets.bond + bond) } };
  const id = (pets.companions.at(-1)?.id ?? 0) + 1;
  return { ...life.lifeSystems, pets: companionState([...pets.companions, newCompanion(life, id, species, 1, bond)]) };
}

export function companionDetail(pet: Companion): Text {
  const species = speciesName[pet.species];
  if (pet.journeyYears !== undefined) return t(`${species.bg} · На спасителна мисия`, `${species.en} · On a rescue mission`);
  const program = pet.program === "extended" ? t(" · Удължен живот", " · Extended life")
    : pet.program === "enrolled" ? t(" · В програмата", " · In the programme")
      : pet.program === "offered" ? t(" · Има предложение за програмата", " · Programme offer available") : t("", "");
  return t(`${species.bg} · ${pet.age} г. · Близост ${pet.bond}%${program.bg}`, `${species.en} · Age ${pet.age} · Bond ${pet.bond}%${program.en}`);
}

const postcards = [
  t("Донесох одеяло на изгубен турист в Алпите. После и двамата получихме топла вечеря.", "I brought a blanket to a lost hiker in the Alps. We both got a hot dinner afterward."),
  t("На брега в Португалия показах на екипа къде се крие семейство след бурята.", "On the coast of Portugal, I showed the team where a family was sheltering after the storm."),
  t("В Норвегия намерих пътя обратно до хижата, преди да се стъмни. Тази картичка мирише на бор.", "In Norway I found the way back to the cabin before dark. This card smells like pine."),
  t("Помогнах в приют на остров в Гърция. Когато свършихме, ме заведоха да видя морето.", "I helped at a shelter on a Greek island. They took me down to see the sea when we finished."),
  t("Децата в спасителната станция край Дунав ми нарисуваха значка. Пращам ти копие.", "The children at the rescue station by the Danube drew a badge for me. I’m sending you a copy."),
  t("В Пиренеите има цяла пътека с отпечатъци от лапи. Някои са мои.", "There is a whole trail of pawprints in the Pyrenees. Some of them are mine."),
];

function enrolmentHelper(life: GameState): PeopleId | undefined {
  const { family } = life.lifeSystems;
  const relatives: PeopleId[] = relativesOf(life)
    .filter(relative => relative.role !== "contact-partner" && relative.role !== "contact-child")
    .map(relative => relative.id);
  if (family.partner) relatives.unshift(family.partner);
  const children = family.childProfiles.map((_, index) => `child-${index}` as const);
  relatives.push(...children);
  const adults = relatives.filter(id => !life.deceased[id] && (personAge(life, id) ?? 0) >= 18);
  const familyHelper = adults.find(id => personCity(life, id) === life.city) ?? adults[0];
  const friendAvailable = isKnownPerson(life, "friend") && !life.deceased.friend
    && (personAge(life, "friend") ?? 0) >= 18 && (personRelationship(life, "friend") ?? 0) >= 50;
  return familyHelper ?? (friendAvailable ? "friend" : undefined);
}

export function advanceCompanions(life: GameState, previous: GameState, arrangeCare: boolean): GameState {
  const { pets } = life.lifeSystems;
  if (life.finished || !pets.companions?.length) return life;
  const entries: Memory[] = [];
  function record(pet: Companion, id: string, title: Text, body: Text) {
    entries.push({ id: `pets-${id}-${pet.id}`, age: life.age, city: life.city, kind: "event", title, text: body,
      witnesses: [], cashDelta: 0 });
  }
  const companions = pets.companions.map(pet => {
    if (pet.journeyYears !== undefined) {
      const journeyYears = pet.journeyYears + 1;
      if (journeyYears % 5 === 0) record(pet, "postcard", t(`Картичка от ${pet.name.bg}`, `Postcard from ${pet.name.en}`),
        postcards[(journeyYears / 5 + pet.id - 2) % postcards.length]);
      return { ...pet, journeyYears };
    }
    const age = pet.age + 1;
    const cared = previous.usedActions.some(id => id === `pets.play.${pet.id}` || id === `pets.vet.${pet.id}`
      || (pet.age === 1 && ((id === "pets.adopt" && pet.species === "dog") || (id === "pets.rescue" && pet.species === "cat"))));
    let updated = { ...pet, age, bond: Math.max(0, pet.bond - (cared ? 0 : 1)) };
    if (pet.program === "enrolled") {
      updated = { ...updated, program: "extended", bond: Math.min(100, updated.bond + 8) };
      record(pet, "extended", t(`${pet.name.bg} получи още години`, `${pet.name.en} has more years ahead`),
        t("Ветеринарният екип потвърди успеха на програмата. Пред вас има още много години заедно.",
          "The veterinary team confirmed the programme worked. You have many more years together."));
    } else if (arrangeCare && pet.program === "offered" && age >= (pet.offeredAt ?? seniorAge[pet.species]) + offerGraceYears) {
      const helper = enrolmentHelper(life);
      const who = helper ? personName(life, helper) : t("Съсед от квартала", "A neighbour");
      updated = { ...updated, program: "enrolled" };
      record(pet, "community-enrolment", t(`Грижа за ${pet.name.bg}`, `Care for ${pet.name.en}`),
        t(`${who.bg} уреди записването на ${pet.name.bg} в програмата за по-дълъг живот. Ветеринарят ще съобщи резултата догодина.`,
          `${who.en} arranged for ${pet.name.en} to join the longevity programme. The vet will share the result next year.`));
    } else if (pet.program === "unoffered" && age >= seniorAge[pet.species] && (arrangeCare || age < departureAge)) {
      updated = { ...updated, program: "offered", offeredAt: age };
      const offer = companionOffer(updated);
      record(pet, "offer", offer.title, offer.body);
    }
    if (age < departureAge || (arrangeCare && updated.program !== "extended")) return updated;
    record(pet, "departure", t(`${pet.name.bg} тръгна по света`, `${pet.name.en} set out into the world`),
      pet.species === "dog"
        ? t(`На ${age} г. усети призванието си. Със спасителна раница и бандана се присъедини към пътуващ отряд. Обеща да праща картички.`,
          `At ${age}, your dog felt the call. With a rescue pack and bandana, your companion joined a travelling team and promised to send postcards.`)
        : t(`На ${age} г. усети призванието си. Тръгна със спасителен отряд, който има нужда от някого за тесните проходи. Обеща да праща картички.`,
          `At ${age}, your cat felt the call and joined a rescue crew that needed someone for the tight spaces. Your companion promised to send postcards.`));
    return { ...updated, journeyYears: 0 };
  });
  return { ...life, lifeSystems: { ...life.lifeSystems, pets: companionState(companions) }, history: [...life.history, ...entries] };
}

function companionOffer(pet: Companion): LifePrompt {
  return {
    id: `pets-offer-${pet.id}`, title: t(`Още години с ${pet.name.bg}`, `More years with ${pet.name.en}`),
    body: t("Ветеринарят предлага място в експериментална програма за по-дълъг живот. Ако запишеш любимеца си сега, догодина ще научиш резултата. Ако оставиш предложението без отговор, след три години близък човек или съсед ще уреди записването.",
      "The vet offers a place in an experimental programme for a longer life. If you enrol now, you’ll hear the result next year. If you leave the offer open, someone close to you or a neighbour will arrange enrolment after three years."),
    choices: [`pets.enrol.${pet.id}`, `pets.wait.${pet.id}`],
  };
}

export function companionPrompts(life: GameState): LifePrompt[] {
  return companionsAtHome(life.lifeSystems.pets).filter(pet => pet.program === "offered"
    && life.history.some(row => row.age === life.age && row.id === `pets-offer-${pet.id}`)
    && !life.usedActions.includes(`pets.wait.${pet.id}`)).map(companionOffer);
}

export function companionActivities(life: GameState): LifeActivityDefinition[] {
  return companionsAtHome(life.lifeSystems.pets).flatMap(pet => {
    const { name, id } = pet;
    const quiet = pet.program !== "extended" && pet.age >= seniorAge[pet.species];
    const played = life.usedActions.includes(`pets.play.${id}`);
    const checked = life.usedActions.includes(`pets.vet.${id}`);
    function update(bond: number, program = pet.program): LifeSystems {
      const companions = life.lifeSystems.pets.companions!.map(item => item.id === id
        ? { ...pet, program, bond: Math.min(100, pet.bond + bond) } : item);
      return { ...life.lifeSystems, pets: companionState(companions) };
    }
    const options: LifeActivityDefinition[] = [
      { id: `pets.play.${id}`, category: "pets", label: t(`Поиграй с ${name.bg}`, `Play with ${name.en}`),
        description: quiet ? t("Намери спокойна игра за възрастния си любимец.", "Pick a gentle game for your older pet.")
          : t("Отдели време за игра и движение.", "Make time for play and exercise."),
        result: quiet ? t(`С ${name.bg} си намерихме спокойна игра и си починахме заедно.`, `${name.en} and I found a gentle game and rested together afterward.`)
          : t(`Поиграх с ${name.bg}. След това се прибрахме приятно уморени.`, `I played with ${name.en}. We came home pleasantly tired.`),
        repeatable: true, stats: played ? {} : quiet ? { joy: 5 } : { joy: 5, health: 2 }, update: () => update(played ? 0 : 13) },
      { id: `pets.vet.${id}`, category: "pets", label: t(`Преглед за ${name.bg}`, `Vet visit for ${name.en}`),
        description: t("Уговори профилактичен преглед.", "Book a routine checkup."),
        result: t(`Заведох ${name.bg} на преглед. На излизане получихме лакомство.`, `I took ${name.en} for a checkup. We got a treat on the way out.`),
        repeatable: true, cost: 5400, stats: checked ? {} : { joy: 3 }, update: () => update(checked ? 0 : 7) },
    ];
    if (pet.program === "offered") {
      options.push({ id: `pets.enrol.${id}`, category: "pets", label: t(`Запиши ${name.bg} в програмата`, `Enrol ${name.en} in the programme`),
        description: companionOffer(pet).body, result: t(`Записах ${name.bg}. Ще получим резултата догодина.`,
          `I enrolled ${name.en}. We’ll get the result next year.`), update: () => update(0, "enrolled") });
      if (companionPrompts(life).some(prompt => prompt.id === `pets-offer-${id}`)) {
        options.push({ id: `pets.wait.${id}`, category: "pets", label: t("Ще реша по-късно", "Decide later"),
          description: t("Предложението остава в „Домашни любимци“.", "The offer will stay in Pets."),
          result: t("Оставих предложението отворено.", "I left the offer open.") });
      }
    }
    return options;
  });
}

export function parseHomeCompanions(value: unknown): Companion[] | null {
  if (!Array.isArray(value) || value.length > MAX_ACTIVE_COMPANIONS) return null;
  const result: Companion[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) return null;
    const { id, species, name, age, bond, program, offeredAt } = entry as Record<string, unknown>;
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || (species !== "dog" && species !== "cat")
      || typeof name !== "object" || name === null || !("bg" in name) || !("en" in name)
      || ![...names[species], ...additionalNames[species]].some(item => item.bg === name.bg && item.en === name.en)
      || typeof age !== "number" || !Number.isInteger(age) || age < 1 || age > departureAge + offerGraceYears
      || (age >= departureAge && program !== "offered" && program !== "enrolled")
      || (offeredAt !== undefined && (typeof offeredAt !== "number" || !Number.isInteger(offeredAt)
        || offeredAt < seniorAge[species] || offeredAt > Math.min(age, departureAge) || program === "unoffered"))
      || typeof bond !== "number" || !Number.isInteger(bond) || bond < 0 || bond > 100
      || (program !== "unoffered" && program !== "offered" && program !== "enrolled" && program !== "extended")
      || result.some(item => item.id >= id)) return null;
    result.push({ id, species, name: name as Text, age, bond, program, ...(offeredAt !== undefined && { offeredAt }) });
  }
  return result;
}
