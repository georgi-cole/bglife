import type {City,GameState,PersonId,Text} from "./engine.ts";
import type {ChildProfile,PartnerId} from "./lifeActivities.ts";
import {getRelative,isKin,type KinId} from "./birthFamily.ts";
import {bilingualName,genderedSurname} from "./lifeProfile.ts";
import {avatarPalettes,avatarPresets,type AvatarPresentation,type AvatarTraits} from "./avatar.ts";
import type { DatingPace } from "./matchmaking.ts";

export type ContactId = PartnerId | `child-${number}`;
export type PeopleId = ContactId | KinId;
export type MatchId = `match-${number}`;
export type ContactBackground = {
  origin: City; interest: Text; family: Text; home: "family" | "lease" | "owned" | "inherited";
  car: boolean; childAges: number[]; former?: { name: Text; married: boolean };
};
export type PersonalContact = {
  name: Text; gender: AvatarPresentation; city: City; ageOffset: number; avatar?: AvatarTraits; pace?: DatingPace;
  source?: "dating" | "evening" | "coworker"; bond?: number; background?: ContactBackground; publicRole?: Text;
};
export const storyPeople: readonly PersonId[] = ["rumi", "niki", "mentor", "friend"];

export function isMatchId(id: string): id is MatchId {
  return /^match-(?:0|[1-9]\d{0,7})$/u.test(id);
}

export function isKnownPerson(s: GameState, id: PeopleId): boolean {
  if (isKin(id)) return getRelative(s,id) !== undefined;
  if (isChild(id)) return s.lifeSystems.family.childProfiles[childIndex(id)] !== undefined;
  const { partner, formerPartners } = s.lifeSystems.family;
  if (partner === id || formerPartners.some(row => row.id === id)) return true;
  if (isMatchId(id)) return Boolean(s.lifeSystems.family.individuals?.[id]);
  if (id === "appMatch" || id === "serviceMatch") return false;
  if (s.lifespanStart === null) return true;
  if (s.profile && (id === "rumi" || id === "niki")) return s.birthCity === "tryavna" && s.age >= 16;
  if (id === "rumi") return true;
  if (id === "mentor") return s.birthCity === "tryavna" && s.age >= 16;
  return s.age >= 4;
}

export function hasLivingChildren(s: GameState): boolean {
  return s.lifeSystems.family.childProfiles.some((_, index) => !s.deceased[`child-${index}`]);
}

export function personCity(s: GameState, id: PeopleId): City {
  const established = !isKin(id) && !isChild(id) && s.lifeSystems.family.partnerHomes?.[id];
  if (established && s.lifeSystems.family.partner === id) return established;
  const individual = isMatchId(id) && s.lifeSystems.family.individuals?.[id];
  if (individual && (s.lifeSystems.family.partner === id || !s.lifeSystems.contacts?.lives[id]?.city)) return individual.city;
  if (s.lifeSystems.family.partner === id) return s.city;
  const independentCity = s.lifeSystems.contacts?.lives[id]?.city;
  if (independentCity) return independentCity;
  if (established) return established;
  const homeWith = isKin(id) ? getRelative(s, id)?.homeWith : undefined;
  if (homeWith) return personCity(s, homeWith);
  if (isChild(id)) {
    const child = s.lifeSystems.family.childProfiles[childIndex(id)];
    const plan = child?.parenting;
    if (plan?.home === "other" && !s.deceased[plan.other] && child.ageAtJoin + s.age - child.joinedAt < 18) {
      return personCity(s, plan.other);
    }
    return s.city;
  }
  if (id === "rumi" || id === "niki") return "sofia";
  return s.birthCity;
}

const identities: Record<Exclude<PartnerId, MatchId>, {name: Text; ageOffset: number; gender: AvatarPresentation}> = {
  rumi:{name:{bg:"Румяна Димитрова",en:"Rumyana Dimitrova"},ageOffset:23,gender:"female"},
  niki:{name:{bg:"Николай Димитров",en:"Nikolay Dimitrov"},ageOffset:-4,gender:"male"},
  mentor:{name:{bg:"Стефан Стоянов",en:"Stefan Stoyanov"},ageOffset:33,gender:"male"},
  friend:{name:{bg:"Елица Петрова",en:"Elitsa Petrova"},ageOffset:0,gender:"female"},
  appMatch:{name:{bg:"Александър Георгиев",en:"Aleksandar Georgiev"},ageOffset:1,gender:"male"},
  serviceMatch:{name:{bg:"Даниела Маринова",en:"Daniela Marinova"},ageOffset:2,gender:"female"},
};
const childNames = {
  female:[["Виктория","Viktoria"],["Александра","Aleksandra"],["София","Sofia"],["Ния","Niya"]],
  male:[["Мартин","Martin"],["Даниел","Daniel"],["Теодор","Teodor"],["Борис","Boris"]],
} as const;

const portraitPresets = {
  female: {
    face: ["round","oval","heart","long","diamond"],
    hair: ["bob","curls","ponytail","waves","bangs","bun"],
    brows: ["soft","full","angled","fine"],
    lips: ["soft","full","bow","wide"],
  },
  male: {
    face: ["round","oval","square","long","diamond"],
    hair: ["crop","part","slick","buzz"],
    brows: ["straight","full","angled"],
    lips: ["soft","wide","fine"],
  },
} as const satisfies Record<AvatarPresentation, {
  [Part in "face" | "hair" | "brows" | "lips"]: readonly AvatarTraits[Part][];
}>;

export function isContactId(id: string | undefined): id is ContactId {
  return !!id && (Object.hasOwn(identities, id) || isMatchId(id) || /^child-(?:0|[1-9]\d*)$/u.test(id));
}

export function isChild(id: PeopleId): id is `child-${number}` {
  return id.startsWith("child-");
}

export function childIndex(id: `child-${number}`) {
  return Number(id.slice(6));
}

export function personSeed(seed: number, id: PeopleId) {
  return Array.from(id).reduce((hash,char)=>Math.imul(hash^char.charCodeAt(0),16777619),seed^2166136261);
}

function childGender(seed: number, id: `child-${number}`): AvatarPresentation {
  return (personSeed(seed,id)&1)===1?"female":"male";
}

export function newChildProfile(s: GameState, joinedAt: number, ageAtJoin: number, bond: number): ChildProfile {
  const id = `child-${s.lifeSystems.family.childProfiles.length}` as const;
  // Keep the original seed rule so replaying old saves preserves the child's identity.
  return {joinedAt,ageAtJoin,bond,gender:childGender(s.seed,id)};
}

export function personGender(s: GameState, id: PeopleId): AvatarPresentation {
  if (isKin(id)) return getRelative(s,id)?.gender ?? "female";
  if (isMatchId(id)) return s.lifeSystems.family.individuals?.[id]?.gender ?? "female";
  if(!isChild(id))return identities[id].gender;
  return s.lifeSystems.family.childProfiles[childIndex(id)]?.gender ?? childGender(s.seed,id);
}

export function personName(s: GameState, id: PeopleId): Text {
  if (isKin(id)) return getRelative(s,id)?.name ?? { bg: "Роднина", en: "Relative" };
  if (isMatchId(id)) return s.lifeSystems.family.individuals?.[id]?.name ?? { bg: "Познат", en: "Contact" };
  if(!isChild(id))return identities[id].name;
  const savedName = s.lifeSystems.family.childProfiles[childIndex(id)]?.name;
  if (savedName) return savedName;
  const gender=personGender(s,id);
  const options=childNames[gender];
  const [bg,en]=options[((personSeed(s.seed,id)>>>9)+childIndex(id))%options.length];
  if(s.profile?.name.includes(" ")) {
    const last = s.profile.name.split(" ").at(-1)!;
    const familyName = bilingualName(genderedSurname(last,gender));
    return { bg:bg+" "+familyName.bg, en:en+" "+familyName.en };
  }
  return gender==="female"?{bg:bg+" Николова",en:en+" Nikolova"}:{bg:bg+" Николов",en:en+" Nikolov"};
}

export function personAvatarTraits(s: GameState, id: PeopleId): AvatarTraits {
  const individual = isMatchId(id) ? s.lifeSystems.family.individuals?.[id]?.avatar : undefined;
  if (individual) return individual;
  const inherited = isKin(id) ? s.succession?.relatives.find(person => person.id === id)?.avatar
    : isChild(id) ? s.succession?.children[childIndex(id)]?.avatar : undefined;
  if (inherited) return inherited;
  const gender=personGender(s,id);
  const presets=portraitPresets[gender];
  let number=personSeed(s.seed,id);
  function pick<T>(options: readonly T[]): T {
    number = Math.imul(number, 1664525) + 1013904223 | 0;
    return options[(number >>> 8) % options.length];
  }
  return {
    presentation:gender,face:pick(presets.face),hair:pick(presets.hair),eyes:pick(avatarPresets.eyes).id,
    brows:pick(presets.brows),lips:pick(presets.lips),skin:pick(avatarPalettes.skin).id,
    hairColor:pick(avatarPalettes.hairColor).id,eyeColor:pick(avatarPalettes.eyeColor).id,
  };
}

export function personRelationship(s: GameState,id: PeopleId): number | null {
  if (isKin(id)) return s.lifeSystems.kinBonds?.[id] ?? getRelative(s,id)?.bond ?? null;
  if(isChild(id))return s.lifeSystems.family.childProfiles[childIndex(id)]?.bond??null;
  if(s.lifeSystems.family.partner===id)return s.lifeSystems.family.bond;
  if (isMatchId(id)) return s.lifeSystems.family.individuals?.[id]?.bond ?? null;
  return id==="appMatch"||id==="serviceMatch"?null:s.trust[id];
}

export function personAge(s: GameState, id: PeopleId): number | null {
  const death = s.deceased[id];
  if (death) return death.age;
  if (isKin(id)) {
    const relative = getRelative(s,id);
    return relative ? relative.ageAtBirth + s.age : null;
  }
  if (isMatchId(id)) {
    const contact = s.lifeSystems.family.individuals?.[id];
    return contact ? s.age + contact.ageOffset : null;
  }
  if(!isChild(id))return s.age+identities[id].ageOffset;
  const child=s.lifeSystems.family.childProfiles[childIndex(id)];
  return child ? child.ageAtJoin+s.age-child.joinedAt : null;
}
