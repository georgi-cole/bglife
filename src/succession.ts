import { defaultAvatar, getAvatarName } from "./avatar.ts";
import { getRelative, relativesOf, type KinId } from "./birthFamily.ts";
import { encodeSave, getEstate, newProfileLife, type GameState, type Text } from "./engine.ts";
import { bilingualName, validName } from "./lifeProfile.ts";
import { MAX_AGE } from "./mortality.ts";
import { childIndex, isChild, personAge, personAvatarTraits, personCity, personGender, personName, type PeopleId } from "./peopleIdentity.ts";
import { createLifeInSlot } from "./premiumLives.ts";
import type { Session } from "./sessionCodec.ts";
import { applySuccessionOrigin, type SuccessionChild, type SuccessionOrigin, type SuccessionRelative } from "./successionOrigin.ts";
import { companionsAtHome, restoreCompanions } from "./companions.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

function childIds(life: GameState) {
  return life.lifeSystems.family.childProfiles.map((_, index) => `child-${index}` as const);
}

export function heirsForSuccession(life: GameState) {
  if (!life.finished || !life.death) return [];
  const { family } = life.lifeSystems;
  const estate = getEstate(life);
  const livingChildren = childIds(life).filter(id => !life.deceased[id]);
  function living(ids: (PeopleId | null)[]): PeopleId[] {
    return ids.filter((id): id is PeopleId => id !== null && !life.deceased[id]);
  }

  function divide(ids: PeopleId[], amount: number) {
    if (!ids.length) return [];
    const cents = Math.floor(amount / ids.length);
    return ids.map((id, i) => ({ id, amount: cents + Number(i < amount % ids.length) }));
  }

  const shares = estate.shares.length ? estate.shares.flatMap(({ heir, amount }) =>
    divide(heir === "children" ? livingChildren : living([heir === "partner" ? family.partner : heir]), amount))
    : divide([...livingChildren, ...living([family.stage === "married" ? family.partner : null])], Math.max(estate.net, 0));
  const amounts = new Map<PeopleId, number>();
  for (const { id, amount } of shares) amounts.set(id, (amounts.get(id) ?? 0) + amount);
  return [...amounts].flatMap(([id, amount]) => {
    const age = personAge(life, id);
    const name = personName(life, id);
    if (age === null || age < 0 || age >= MAX_AGE || validName(name.bg) !== name.bg) return [];
    const gender = personGender(life, id);
    const relation = isChild(id) ? t(gender === "male" ? "Син" : "Дъщеря", gender === "male" ? "Son" : "Daughter")
      : id === family.partner ? t("Партньор", "Partner") : t("Посочен наследник", "Named heir");
    return [{ id, amount, age, name, gender, relation }];
  });
}

// Backups retain the previous life in the album. This key links the chart to that exact transcript.
export function lineageKey(life: GameState): string {
  let hash = 0x811c9dc5;
  for (const char of encodeSave(life)) hash = Math.imul(hash ^ char.charCodeAt(0), 0x1000193);
  return life.seed + "-" + (hash >>> 0).toString(36);
}

export function previousGeneration(life: GameState, album: readonly GameState[]): number | undefined {
  const key = life.succession?.from.key;
  if (!key) return;
  for (let index = album.length - 1; index >= 0; index--) {
    const past = album[index];
    if (past.finished && lineageKey(past) === key) return index;
  }
}

function relativeSnapshot(life: GameState, id: PeopleId) {
  return {
    name: personName(life, id), gender: personGender(life, id), city: personCity(life, id),
    avatar: personAvatarTraits(life, id), ...(life.deceased[id] && { death: life.deceased[id] }),
  };
}

function rebaseFamily(life: GameState, id: PeopleId, age: number, from: SuccessionOrigin["from"]) {
  const relatives: SuccessionRelative[] = [];
  const children: SuccessionChild[] = [];
  const { family } = life.lifeSystems;
  const contactRelationship = life.lifeSystems.contacts?.lives[id]?.relationship;
  const contactPartner = contactRelationship?.partner;
  const partnerAge = contactPartner && !life.deceased[contactPartner] ? personAge(life, contactPartner) : null;
  const partner = contactPartner && contactRelationship && partnerAge !== null && partnerAge >= 18 && partnerAge <= MAX_AGE
    ? { ...relativeSnapshot(life, contactPartner), age: partnerAge,
      yearsTogether: Math.max(0, Math.min(age - 18, life.age - contactRelationship.since)), married: Boolean(contactRelationship.married) } : undefined;
  function add(relative: PeopleId, key: KinId, role: SuccessionRelative["role"], household = false, halfSibling?: true) {
    const relativeAge = personAge(life, relative);
    if (relativeAge === null || relativeAge < 0) return;
    relatives.push({ ...relativeSnapshot(life, relative), id: key, role, ageAtBirth: relativeAge - age, household,
      bond: isChild(relative) ? family.childProfiles[childIndex(relative)]?.bond ?? 60 : 60,
      ...(halfSibling && { halfSibling }) });
  }
  function addChild(child: PeopleId, withPartner = false) {
    const childAge = personAge(life, child);
    if (childAge !== null && childAge >= 0 && childAge <= age) children.push({ ...relativeSnapshot(life, child), age: childAge,
      ...(withPartner && { withPartner: true }) });
  }
  if (isChild(id)) {
    const child = family.childProfiles[childIndex(id)];
    const avatar = life.avatar ?? defaultAvatar;
    const gender = avatar.presentation ?? "female";
    const role = gender === "male" ? "father" : "mother";
    const side = gender === "male" ? "paternal" : "maternal";
    relatives.push({ id: `kin-${role}`, role, gender, name: from.name, avatar: { ...avatar, presentation: gender },
      ageAtBirth: life.age - age, household: false, bond: child.bond, death: life.death!, city: life.city });
    if (child.otherParent) {
      const parentRole = personGender(life, child.otherParent) === "male" ? "father" : "mother";
      const otherKey = parentRole === role ? `kin-${role === "mother" ? "father" : "mother"}` as const : `kin-${parentRole}` as const;
      add(child.otherParent, otherKey, parentRole, age < 18 && !life.deceased[child.otherParent]);
    }
    for (const parent of relativesOf(life).filter(person => person.role === "mother" || person.role === "father")) {
      const grandmother = parent.gender === "female";
      add(parent.id, `kin-${side}-grand${grandmother ? "mother" : "father"}-${parent.id}`,
        grandmother ? "grandmother" : "grandfather");
    }
    for (const sibling of childIds(life)) {
      if (sibling === id) continue;
      const other = family.childProfiles[childIndex(sibling)].otherParent;
      add(sibling, `kin-sibling-${sibling}`, "sibling", false, other && child.otherParent && other !== child.otherParent ? true : undefined);
    }
  } else if (family.partner === id || family.formerPartners.some(person => person.id === id)) {
    for (const child of childIds(life)) if (family.childProfiles[childIndex(child)].otherParent === id) addChild(child);
    if (family.partner === id) {
      const avatar = life.avatar ?? defaultAvatar;
      const gender = avatar.presentation ?? "female";
      relatives.push({ id: "kin-late-spouse", role: "contact-partner", name: from.name, city: life.city,
        gender, avatar: { ...avatar, presentation: gender }, ageAtBirth: life.age - age, household: false,
        bond: family.bond, death: life.death! });
    }
  }
  for (const relative of relativesOf(life)) {
    if ((relative.role === "grandchild" || relative.role === "contact-child") && relative.parentIds?.includes(id)) {
      addChild(relative.id, Boolean(partner && contactPartner && relative.parentIds.includes(contactPartner)));
    }
  }
  if (contactPartner && life.deceased[contactPartner]) add(contactPartner, "kin-late-partner", "contact-partner");
  return { relatives, children, ...(partner && { partner }) };
}

export function continueAsHeir(session: Session, id: PeopleId): Session {
  const old = session.life;
  const heir = heirsForSuccession(old).find(candidate => candidate.id === id);
  if (!heir) return session;
  const from = { key: lineageKey(old), name: old.profile ? bilingualName(old.profile.name) : getAvatarName(old.avatar), child: isChild(id) };
  const city = personCity(old, id);
  const child = isChild(id) ? old.lifeSystems.family.childProfiles[childIndex(id)] : undefined;
  const birth = child && child.origin !== "adoption" && child.ageAtJoin === 0
    ? old.history.find(entry => entry.age === child.joinedAt && (entry.id === "birth-named" || entry.id === "child-birth"))
    : undefined;
  const origin: SuccessionOrigin = {
    from, age: heir.age, city, amount: heir.amount, ...rebaseFamily(old, id, heir.age, from),
  };
  const contact = old.lifeSystems.contacts?.lives[id];
  if (contact?.education || contact?.work) {
    const retired = contact.work === "retired";
    const employment = retired ? contact.retiredFrom : contact.work || undefined;
    origin.career = { ...(contact.education && { education: contact.education }),
      ...(employment && employment !== "retired" && { job: employment.job }),
      tenure: employment && employment !== "retired" ? Math.max(0, Math.min(heir.age - 18, old.age - employment.since)) : 0,
      retired };
  }
  const companions = companionsAtHome(restoreCompanions(old));
  if (companions.length) origin.companions = companions;
  const seed = (old.seed ^ Math.imul(parseInt(from.key.split("-")[1], 36), 0x9e3779b1)
    ^ Array.from(id).reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 31), 0)) >>> 0;
  const avatar = personAvatarTraits(old, id);
  const life = newProfileLife({
    seed, city: birth?.city ?? city, avatar, presentation: heir.gender,
    profile: { name: heir.name.bg, talent: "none", disposition: null, vip: false, wealthy: false },
  });
  return createLifeInSlot(session, applySuccessionOrigin({ ...life, avatar }, origin));
}
