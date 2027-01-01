import { currentCaregiver, isKin, getRelative, relativeLabel, relativesOf, type KinId, type KinRole, type Relative } from "./birthFamily.ts";
import { cities, cityIds, inCityBg, type City } from "./cities.ts";
import { cityPaths, jobTypes, type JobId } from "./cityPaths.ts";
import { backgroundHome, contactBackground } from "./contactBackground.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import { breakupStory } from "./familyStories.ts";
import { justiceRestriction } from "./justiceState.ts";
import { bilingualName, distinctFamilyGivenName, familySurnames, genderedSurname, localNames, modernSurname } from "./lifeProfile.ts";
import { lifeDraw } from "./mortality.ts";
import { familyMoney, partnerFinances } from "./maritalFinances.ts";
import {
  isChild, isKnownPerson, isMatchId, personAge, personCity, personGender, personName, personRelationship, personSeed, storyPeople,
  type MatchId, type PeopleId, type PersonalContact,
} from "./peopleIdentity.ts";

type ContactWork = { since: number } & (
  { job: JobId } | { contract: { id: string; title: Text; monthlyGross: number } }
);

function contactWorkTitle(work: ContactWork): Text {
  return "contract" in work ? work.contract.title : jobTypes[work.job].label;
}

export type ContactLife = {
  city?: City;
  education?: "school" | "secondary" | "university" | "higher";
  work?: ContactWork | "retired";
  retiredFrom?: ContactWork;
  serviceYears?: number;
  relationship?: { partner: KinId; since: number; married?: true };
};

export type ContactWorld = {
  lives: Partial<Record<PeopleId, ContactLife>>;
  relatives: Relative[];
  wedding?: { contact: PeopleId; age: number; city: City };
  familyHistory?: FamilyHistoryEvent[];
};

export type ContactRules = 1 | 2;
export type FamilyHistoryEvent = { id: string; age: number; title: Text; text: Text; people: PeopleId[] };

type NewsKind = "split" | "birth" | "wedding" | "move" | "work" | "retire" | "graduate" | "relationship" | "study";
type ContactNews = { entry: Memory; priority: number; wedding?: ContactWorld["wedding"] };

const t = (bg: string, en: string): Text => ({ bg, en });
const universities = cityIds.filter(city => cityPaths[city].schools.some(school => school.level === "higher"));
const importance: Record<NewsKind, number> = {split: 30, birth: 40, wedding: 35, move: 25, work: 15, retire: 15, graduate: 12, relationship: 8, study: 5};
const names: Record<NewsKind, Text> = {
  split: t("Край на връзка", "Relationship ended"),
  birth: t("Новородено", "New baby"), wedding: t("Сватба", "Wedding"), move: t("Преместване", "Moving"),
  work: t("Работа", "Work"), retire: t("Пенсиониране", "Retirement"), graduate: t("Дипломиране", "Graduation"),
  relationship: t("Нова връзка", "New relationship"), study: t("Следване", "University"),
};

function draw(s: GameState, id: PeopleId, stream: number, age = s.age): number {
  return lifeDraw(personSeed(s.seed, id), age, stream);
}

function siblingParents(s: GameState): [KinId, KinId] | null {
  if (s.birthFamily?.upbringing !== "two-parents" || s.deceased["kin-mother"] || s.deceased["kin-father"]) return null;
  return getRelative(s, "kin-mother") && getRelative(s, "kin-father") ? ["kin-mother", "kin-father"] : null;
}

function eligibility(s: GameState): PeopleId[] {
  const ids = new Set<PeopleId>(relativesOf(s).map(person => person.id));
  for (const id of storyPeople) {
    if ((!s.storyRoute || s.age >= 26) && isKnownPerson(s, id)) ids.add(id);
  }
  for (const [index] of s.lifeSystems.family.childProfiles.entries()) ids.add("child-" + index as PeopleId);
  const { partner, formerPartners } = s.lifeSystems.family;
  for (const former of formerPartners) {
    if (!s.storyRoute || s.age >= 26 || !storyPeople.some(id => id === former.id)) ids.add(former.id);
  }
  if (partner) ids.add(partner);
  for (const id of Object.keys(s.lifeSystems.family.individuals ?? {})) {
    if (!isMatchId(id)) continue;
    const source = s.lifeSystems.family.individuals?.[id]?.source;
    if (source === "evening" || source === "coworker") ids.add(id);
  }
  return [...ids].filter(id => !s.deceased[id]);
}

function contactName(s: GameState, id: PeopleId): Text {
  const name = personName(s, id);
  const first = name.bg.split(" ")[0];
  const duplicate = eligibility(s).some(other => other !== id && personName(s, other).bg.split(" ")[0] === first);
  return duplicate ? name : t(first, name.en.split(" ")[0]);
}

function namedRelative(s: GameState, owner: PeopleId, id: KinId, role: KinRole, age: number,
  rules: ContactRules, surnameParent = owner): Relative {
  const gender = role === "contact-partner" ? personGender(s, owner) === "female" ? "male" : "female"
    : draw(s, id, 0xb20ce138) < .5 ? "female" : "male";
  const firstNames = localNames[gender];
  const firstDraw = draw(s, id, 0x12083c54);
  const first = rules === 2 ? distinctFamilyGivenName(gender, firstDraw, new Set([
    ...relativesOf(s).map(person => person.name.bg), s.profile?.name ?? "",
    ...s.lifeSystems.family.childProfiles.map((_, index) => personName(s, `child-${index}`).bg),
  ].map(name => name.split(" ")[0].toLocaleLowerCase("bg")))) : firstNames[Math.floor(firstDraw * firstNames.length)];
  const surnames = rules === 2 ? familySurnames : ["Иванов", "Маринов", "Колев", "Стоянов"];
  const last = role === "contact-partner" ? surnames[Math.floor(draw(s, id, 0xa6cbe369) * surnames.length)]
    : personName(s, surnameParent).bg.split(" ").at(-1) ?? "Петров";
  return {
    id, role, gender, name: bilingualName(first + " " + (rules === 2 ? modernSurname : genderedSurname)(last, gender)),
    ageAtBirth: age - s.age, household: false, bond: role === "sibling" ? 67 : role === "grandchild" ? 62 : 49,
    homeWith: owner,
  };
}

function babyRole(s: GameState, id: PeopleId): KinRole {
  if (isChild(id)) return "grandchild";
  const role = isKin(id) ? getRelative(s, id)?.role : undefined;
  if (role === "mother" || role === "father") return "sibling";
  if (role === "sibling") return "niece-nephew";
  if (role === "aunt" || role === "uncle" || role === "maternal-uncle" || id === "rumi") return "cousin";
  return "contact-child";
}

function chanceOfBirth(s: GameState, first: PeopleId, second: PeopleId): number {
  const parents = [first, second];
  const mother = parents.find(id => personGender(s, id) === "female");
  if (!mother || personGender(s, first) === personGender(s, second)) return 0;
  const age = personAge(s, mother) ?? 0;
  const otherAge = personAge(s, mother === first ? second : first) ?? 0;
  if (age < 20 || age > 42 || otherAge < 18 || otherAge > 65) return 0;
  return age <= 35 ? .15 : age <= 39 ? .08 : .03;
}

function initialLife(s: GameState, id: PeopleId, age: number): ContactLife {
  if (age < 7) return {};
  if (age <= 18) return {education: "school"};
  const higher = draw(s, id, 0xfe90b188, 0) < .32;
  if (age <= 23) return { education: higher ? "university" : "secondary" };
  const education = higher ? "higher" : "secondary";
  if (age >= 67) return {education, work: "retired"};
  if (age < 29 || draw(s, id, 0x86ee585b, 0) < .16) return {education};
  const jobs = cityPaths[personCity(s, id)].jobs;
  const job = jobs[Math.floor(draw(s, id, 0x194ea638, 0) * jobs.length)];
  return { education, work: {job, since: s.age - 4} };
}

export function introduceContact(s: GameState, id: MatchId, contact: PersonalContact, work?: ContactWork): GameState["lifeSystems"] {
  const { family, contacts } = s.lifeSystems;
  const systems = { ...s.lifeSystems, family: { ...family, individuals: { ...family.individuals, [id]: contact } } };
  const view = { ...s, lifeSystems: systems };
  const age = personAge(view, id)!;
  let biography = initialLife(view, id, age);
  const jobs = cityPaths[contact.city].jobs;
  const job = jobs[Math.floor(draw(s, id, 0x194ea638, 0) * jobs.length)];
  if (work) biography = { ...biography, work };
  else if (biography.work === "retired") biography = { ...biography, retiredFrom: { job, since: Math.max(0, s.age - 7) } };
  else if (!biography.work && age >= 19 && biography.education !== "university" && !contact.publicRole && draw(s, id, 0x866feb12, 0) < .84) {
    biography = { ...biography, work: { job, since: Math.max(0, s.age - Math.min(3, age - 19)) } };
  }
  const relatives = [...(contacts?.relatives ?? [])];
  for (const [index, childAge] of (contact.background?.childAges ?? []).entries()) {
    const childId = `kin-born-${id}-${s.age}-${index}` as const;
    const child = namedRelative({ ...view, lifeSystems: { ...systems, contacts: { lives: contacts?.lives ?? {}, relatives } } },
      id, childId, "contact-child", childAge, 2);
    relatives.push({ ...child, parentIds: [id] });
  }
  return { ...systems, contacts: { ...contacts, lives: { ...contacts?.lives, [id]: biography }, relatives } };
}

export function advanceContactLives(s: GameState, rules: ContactRules = 1): GameState {
  const previous = s.lifeSystems.contacts;
  const world: ContactWorld = { lives: {...previous?.lives}, relatives: [...(previous?.relatives ?? [])] };
  const familyHistory = [...(previous?.familyHistory ?? [])];
  // Use last year's contacts as the simulation input so a newborn does not take an adult turn in its birth year.
  const updated = { ...s, lifeSystems: { ...s.lifeSystems, contacts: world } };
  const parents = siblingParents(s);
  const caregiver = s.age < 18 ? currentCaregiver(s)?.id : undefined;
  const news: ContactNews[] = [];
  const withName = (name: string) => (rules === 2 && /^[сз]/iu.test(name) ? " със " : " с ") + name;

  function isCloseFamily(id: PeopleId) {
    const relative = isKin(id) && getRelative(s, id);
    return isChild(id) || Boolean(relative && ["mother", "father", "sibling"].includes(relative.role));
  }

  function note(kind: NewsKind, id: PeopleId, city: City, text: Text, people?: PeopleId[], title = names[kind]) {
    const relative = isKin(id) && getRelative(s, id);
    const close = isChild(id) || id === "friend" || (relative && ["mother","father","sibling"].includes(relative.role));
    const wedding = kind === "wedding" && (close || (personRelationship(s, id) ?? 0) >= 60)
      && (s.age >= 16 || s.city === city) ? { contact: id, age: s.age, city } : undefined;
    news.push({
      entry: { id: "contact-" + kind + "-" + id, age: s.age, city, kind: "event", title, text, witnesses: [], cashDelta: 0 },
      priority: importance[kind] + (close ? 12 : 0), wedding,
    });
    if (rules === 2 && people?.some(isCloseFamily)) {
      familyHistory.push({ id: kind + "-" + id + "-" + s.age, age: s.age, title, text, people });
    }
  }

  function addBaby(owner: PeopleId, partner: PeopleId, foundingParents: boolean) {
    const city = personCity(updated, owner);
    if (city !== personCity(updated, partner) || draw(s, owner, 0x5e8cfc71, 0) < .24) return false;
    const children = world.relatives.filter(relative => relative.parentIds?.includes(owner) && relative.parentIds.includes(partner));
    if (children.length >= (foundingParents ? 1 : 2) || children.some(child => child.ageAtBirth + s.age < 3)) return false;
    if (draw(s, owner, 0x7c228923) >= chanceOfBirth(updated, owner, partner) * (foundingParents ? .34 : 1)) return false;
    const id = ("kin-born-" + owner + "-" + s.age) as KinId;
    const father = personGender(updated, owner) === "male" ? owner : partner;
    const child = namedRelative(updated, owner, id, babyRole(updated, owner), 0, rules, rules === 2 ? father : owner);
    const sibling = child.role === "sibling";
    if (sibling && !foundingParents) child.halfSibling = true;
    world.relatives.push({ ...child, parentIds: [owner, partner] });
    const name = contactName(s, owner);
    const acknowledged = rules === 2 && !foundingParents && !world.lives[owner]?.relationship?.married;
    const given = acknowledged ? child.name.bg : child.name.bg.split(" ")[0];
    const english = acknowledged ? child.name.en : child.name.en.split(" ")[0];
    const role = relativeLabel(child);
    const text = sibling
      ? t("Роди ми се " + role.bg.toLocaleLowerCase("bg") + ". Казва се " + given + ".",
        "My little " + role.en.toLowerCase() + " " + english + " was born.")
      : t(name.bg + " вече има " + (child.gender === "female" ? "дъщеря" : "син") + ". Бебето се казва " + given + ".",
        name.en + " welcomed a " + (child.gender === "female" ? "daughter" : "son") + " named " + english + ".");
    if (acknowledged && [owner, partner].some(isCloseFamily)) {
      const fatherName = contactName(updated, father);
      text.bg += " " + fatherName.bg + " припозна детето.";
      text.en += " " + fatherName.en + " acknowledged paternity.";
    }
    note("birth", owner, city, text, [owner, partner, child.id]);
    return true;
  }

  const youngerSibling = s.age >= 2 && parents && addBaby(parents[0], parents[1], true);
  for (const id of eligibility(s)) {
    const age = personAge(s, id);
    if (age === null || age < 7) continue;
    const relative = isKin(id) ? getRelative(s, id) : undefined;
    const before = world.lives[id];
    let life = before ?? initialLife(s, id, age);
    if (before?.work && before.work !== "retired" && age > 18) {
      life = { ...before, serviceYears: Math.min(age - 18,
        Math.max((before.serviceYears ?? 0) + 1, s.age - before.work.since)) };
    }
    world.lives[id] = life;
    if (youngerSibling && parents?.[0] === id) continue;

    const city = personCity(updated, id);
    const name = contactName(s, id);
    const activePartner = s.lifeSystems.family.partner === id;
    const linkedPartner = relative?.role === "contact-partner";
    const sameHousehold = activePartner || linkedPartner || id === caregiver || Boolean(relative?.household && s.age < 18) || Boolean(parents?.includes(id as KinId));
    const newCity = (candidates: readonly City[], stream: number) => {
      const destinations = candidates.filter(candidate => candidate !== city);
      return destinations[Math.floor(draw(s, id, stream) * destinations.length)] ?? city;
    };
    const universityTrack = draw(s, id, 0xfe90b188, 0) < .32;
    if (age === 19 && life.education === "school") {
      const destination = universityTrack && !sameHousehold && draw(s, id, 0x56be1297) < .42
        ? newCity(universities, 0x66d3dfff) : city;
      world.lives[id] = { ...life, education: universityTrack ? "university" : "secondary", ...(destination !== city && {city: destination}) };
      note(destination !== city ? "move" : universityTrack ? "study" : "graduate", id, destination,
        destination !== city ? t(name.bg + " се премести " + inCityBg(destination) + ", за да учи.",
          name.en + " moved to " + cities[destination].name.en + " for university.")
        : universityTrack ? t(name.bg + " започна да учи в университет.", name.en + " started university.")
          : t(name.bg + " завърши средно образование.", name.en + " finished secondary school."));
      continue;
    }
    if (age >= 23 && before?.education === "university") {
      world.lives[id] = {...life, education: "higher"};
      note("graduate", id, city, t(name.bg + " завърши университета.", name.en + " graduated from university."));
      continue;
    }
    if (age >= 64 && life.work && life.work !== "retired" && (age >= 69 || draw(s, id, 0x127d339b) < .23)) {
      world.lives[id] = {...life, work: "retired", ...(s.progressionFrom !== undefined && { retiredFrom: life.work })};
      note("retire", id, city, t(name.bg + " се пенсионира.", name.en + " retired."));
      continue;
    }

    // One milestone per person per year. Established relationships get a chance before career changes.
    if (age >= 20 && !activePartner && !linkedPartner && !parents?.includes(id as KinId)) {
      const relationship = life.relationship;
      const together = relationship && !s.deceased[relationship.partner];
      if (s.lifeSystems.familyDrama && together && s.age - relationship.since >= 2
        && draw(s, id, 0x645c2165) < (relationship.married ? .018 : .055)) {
        world.lives[id] = { ...life, relationship: undefined };
        const other = contactName(updated, relationship.partner);
        const text = relationship.married
          ? t(name.bg + " и " + other.bg + " се разведоха.", name.en + " and " + other.en + " got divorced.")
          : t(name.bg + " и " + other.bg + " се разделиха.", name.en + " and " + other.en + " broke up.");
        if (rules === 2 && isCloseFamily(id)) {
          const reason = breakupStory(personSeed(s.seed, id), s.age, Boolean(relationship.married));
          const years = s.age - relationship.since;
          text.bg += " Бяха заедно " + years + " години. " + reason.bg;
          text.en += " They had been together for " + years + " years. " + reason.en;
        }
        note("split", id, city, text, [id, relationship.partner],
          rules === 2 && relationship.married ? t("Развод", "Divorce") : names.split);
        continue;
      }
      if (together && !relationship.married && s.age > relationship.since && draw(s, id, 0xcbe84130) < .25) {
        world.lives[id] = {...life, relationship: {...relationship, married: true}};
        const other = contactName(updated, relationship.partner);
        note("wedding", id, city, t(name.bg + " сключи брак" + withName(other.bg) + ".",
          name.en + " married " + other.en + "."), [id, relationship.partner]);
        continue;
      }
      if (together && s.age > relationship.since && !["grandchild","niece-nephew","contact-child"].includes(relative?.role ?? "")
        && addBaby(id, relationship.partner, false)) continue;
      const prefersPartnership = draw(s, id, 0x16400552, 0) >= .18;
      if ((!relationship || !together) && age < 68 && prefersPartnership
        && draw(s, id, 0x0b94c8db) < (age <= 42 ? .17 : .07)) {
        const partnerId = ("kin-partner-" + id + "-" + s.age) as KinId;
        const partnerAge = Math.max(18, age + Math.floor(draw(s, id, 0x101597dd) * 9) - 4);
        const other = namedRelative(updated, id, partnerId, "contact-partner", partnerAge, rules);
        world.relatives.push(other);
        world.lives[id] = {...life, relationship: { partner: other.id, since: s.age }};
        note("relationship", id, city, t(name.bg + " започна връзка" + withName(other.name.bg.split(" ")[0]) + ".",
          name.en + " started seeing " + other.name.en.split(" ")[0] + "."), [id, other.id]);
        continue;
      }
    }

    if (isMatchId(id) && s.lifeSystems.family.individuals?.[id]?.publicRole) continue;
    const employed = life.work && life.work !== "retired" ? life.work : null;
    const looking = age >= 19 && age < 64 && life.work !== "retired" && life.education !== "university"
      && (!employed || s.age - employed.since >= 4);
    if (!looking || draw(s, id, 0xe723ef03) >= (employed ? .09 : .42)) continue;
    const destination = !sameHousehold && (!life.relationship || s.deceased[life.relationship.partner]) && age <= 48 && draw(s, id, 0xeb3a20d2) < (employed ? .20 : .30)
      ? newCity(cityIds, 0x545be789) : city;
    const options = cityPaths[destination].jobs.filter(job => !employed || !("job" in employed) || job !== employed.job);
    const job = options[Math.floor(draw(s, id, 0xf31e94a2) * options.length)];
    if (!job) continue;
    world.lives[id] = { ...life, work: {job, since: s.age}, ...(destination !== city && {city: destination}) };
    note(destination === city ? "work" : "move", id, destination, destination === city
      ? t(name.bg + (employed ? " смени работата си и вече работи като " : " започна работа като ") + jobTypes[job].label.bg.toLocaleLowerCase("bg") + ".",
        name.en + (employed ? " changed jobs: " : " started work as ") + jobTypes[job].label.en.toLowerCase() + ".")
      : t(name.bg + " се премести " + inCityBg(destination) + " за нова работа.",
        name.en + " moved to " + cities[destination].name.en + " for a new job."));
  }

  const headlines = news.sort((a, b) => b.priority - a.priority || a.entry.id.localeCompare(b.entry.id, "en")).slice(0, 2);
  world.wedding = headlines.find(item => item.wedding)?.wedding;
  if (familyHistory.length) world.familyHistory = familyHistory;
  return { ...updated, history: [...s.history, ...headlines.map(item => item.entry)] };
}

export function weddingInvitation(s: GameState) {
  const wedding = s.lifeSystems.contacts?.wedding;
  if (!wedding || s.finished || justiceRestriction(s) || wedding.age !== s.age || s.deceased[wedding.contact]) return null;
  const id = "contact-wedding-" + wedding.contact;
  if (s.skippedDecisions.includes(id) || s.usedActions.some(action => action.startsWith("people." + wedding.contact + ".wedding."))) return null;
  return { ...wedding, id };
}

export function contactDetails(s: GameState, id: PeopleId) {
  const life = s.lifeSystems.contacts?.lives[id];
  const relative = isKin(id) ? getRelative(s, id) : undefined;
  const owner = relative?.role === "contact-partner" ? relative.homeWith : undefined;
  const ownerRelationship = owner && s.lifeSystems.contacts?.lives[owner]?.relationship;
  const relationship = life?.relationship ?? (owner && ownerRelationship && ownerRelationship.partner === id
    ? { ...ownerRelationship, partner: owner } : undefined);
  const individual = isMatchId(id) ? s.lifeSystems.family.individuals?.[id] : undefined;
  const previousJob = life?.retiredFrom && contactWorkTitle(life.retiredFrom);
  const formerWork = previousJob && t("Преди пенсия · " + previousJob.bg, "Before retirement · " + previousJob.en);
  const work = individual?.publicRole ?? (life?.work === "retired"
    ? t("В пенсия", "Retired")
    : life?.work && contactWorkTitle(life.work));
  const education = life?.education && {
    school: t("Учи в училище", "At school"), secondary: t("Средно образование", "Secondary education"),
    university: t("Следва в университет", "At university"), higher: t("Висше образование", "Higher education"),
  }[life.education];
  const children = [
    ...(s.lifeSystems.contacts?.relatives.filter(person => person.parentIds?.includes(id)) ?? []),
    ...s.lifeSystems.family.childProfiles.flatMap((child, index) => child.otherParent === id
      ? [{ name: personName(s, `child-${index}`) }] : []),
  ];
  const { family } = s.lifeSystems;
  const established = family.partner === id || family.formerPartners.some(person => person.id === id);
  const background = individual?.background ?? (established && !isKin(id) && !isChild(id)
    ? contactBackground(s, id, Math.max(18, (personAge(s, id) ?? s.age) - (family.partner === id
      ? s.age - (family.relationship?.startedAt ?? s.age) : 0)), personGender(s, id), individual?.city ?? personCity(s, id),
      t("семейни разходки и срещи с приятели", "family outings and time with friends")) : undefined);
  if (!background || isKin(id) || isChild(id)) return { work, formerWork, education, relationship, children, biography: [] };
  const { savings, property } = partnerFinances(s, id);
  const biography = [
    t(`От ${cities[background.origin].name.bg} · Харесва ${background.interest.bg}`,
      `From ${cities[background.origin].name.en} · Enjoys ${background.interest.en}`),
    background.family,
    ...(background.former ? [t((background.former.married ? "Предишен брак с " : "Предишна връзка с ") + background.former.name.bg,
      (background.former.married ? "Previously married to " : "Previously dated ") + background.former.name.en)] : []),
    ...(individual?.background ? [t(backgroundHome[background.home].bg + (background.car ? " · Има автомобил" : ""),
      backgroundHome[background.home].en + (background.car ? " · Owns a car" : ""))] : []),
    t(`Спестявания ${familyMoney(savings, "bg")} · Имущество ${familyMoney(property, "bg")}`,
      `Savings ${familyMoney(savings, "en")} · Assets ${familyMoney(property, "en")}`),
  ];
  return { work: work ?? (life?.education !== "university"
    ? t("Между работни места", "Between jobs") : undefined), formerWork, education, relationship, children, biography };
}


export function familyConnection(s: GameState, relative: Relative): Text | undefined {
  if (relative.parentIds?.length) {
    const parents = relative.parentIds.map(id => contactName(s,id));
    return t("Дете на " + parents.map(name => name.bg).join(" и "),
      "Child of " + parents.map(name => name.en).join(" and "));
  }
  if (relative.role === "contact-partner" && relative.homeWith) {
    const name = contactName(s, relative.homeWith);
    const relationship = contactDetails(s, relative.id).relationship;
    if (!relationship && s.lifeSystems.familyDrama) return t("Бивша връзка на " + name.bg, "Former partner of " + name.en);
    const married = relationship?.married;
    const label = married ? relative.gender === "female" ? "Съпруга на " : "Съпруг на "
      : relative.gender === "female" ? "Партньорка на " : "Партньор на ";
    return t(label + name.bg, (married ? "Spouse of " : "Partner of ") + name.en);
  }
}
