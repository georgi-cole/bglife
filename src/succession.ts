import { defaultAvatar, getAvatarName } from "./avatar.ts";
import { relativesOf, type KinId } from "./birthFamily.ts";
import { encodeSave, getEstate, newProfileLife, type GameState } from "./engine.ts";
import { inheritanceAmounts, inheritanceRelation } from "./inheritance.ts";
import { bilingualName, validName } from "./lifeProfile.ts";
import { MAX_AGE } from "./mortality.ts";
import { childIndex, isChild, personAge, personAvatarTraits, personCity, personGender, personName, type PeopleId } from "./peopleIdentity.ts";
import { createLifeInSlot } from "./premiumLives.ts";
import type { Session } from "./sessionCodec.ts";
import { applySuccessionOrigin, type SuccessionChild, type SuccessionOrigin, type SuccessionRelative } from "./successionOrigin.ts";
import { companionsAtHome, restoreCompanions } from "./companions.ts";
import { applySuccessionAward, homeFromEstate, previousParentId, restoreHeirSavings, startingHeirSavings } from "./successionEstate.ts";

export const livingSuccessionLabel = { bg: "Продължи с някое от децата си", en: "Switch to a child" };
export const childSuccessionLabel = { bg: "Продължи с това дете", en: "Switch to this child" };
export const livingSuccessionNotice = {
  bg: "Ще продължиш на сегашната възраст на детето. Този живот ще се запази в албума, а имуществото остава при сегашния герой.",
  en: "You'll play at the child's current age. This life goes into the album, and the current character keeps their estate.",
};

function childIds(life: GameState) {
  return life.lifeSystems.family.childProfiles.map((_, index) => `child-${index}` as const);
}

function successionCandidate(life: GameState, id: PeopleId, amount: number) {
  const age = personAge(life, id);
  const name = personName(life, id);
  if (life.deceased[id] || age === null || age < 0 || age >= MAX_AGE || validName(name.bg) !== name.bg) return [];
  return [{ id, amount, age, name, gender: personGender(life, id), relation: inheritanceRelation(life, id) }];
}

export function livingHeirs(life: GameState) {
  if (life.finished) return [];
  return childIds(life)
    .flatMap(id => successionCandidate(life, id, 0))
    .sort((a, b) => a.age - b.age);
}

export function heirsForSuccession(life: GameState) {
  if (!life.finished || !life.death) return [];
  return estateShares(life).flatMap(({ id, amount }) => successionCandidate(life, id, amount));
}

export function estateShares(life: GameState) {
  const { family } = life.lifeSystems;
  const estate = getEstate(life);
  const livingChildren = childIds(life).filter(id => !life.deceased[id]);

  const shares = !life.lifeSystems.legacy.plan && estate.shares.length ? estate.shares.flatMap(({ heir, amount }) => {
    if (heir === "children") return inheritanceAmounts(livingChildren.map(id => ({ id, fraction: 1 / livingChildren.length })), amount);
    const id = heir === "partner" ? family.partner : heir;
    return id && !life.deceased[id] ? [{ id, amount }] : [];
  }) : estate.beneficiaries;
  const amounts = new Map<PeopleId, number>();
  for (const { id, amount } of shares) amounts.set(id, (amounts.get(id) ?? 0) + amount);
  return [...amounts].map(([id, amount]) => ({ id, amount }));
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
    if ((life.succession?.from.living ? !past.finished : past.finished) && lineageKey(past) === key) return index;
  }
}

export function reconcileSuccession(session: Session): Session {
  const life = restoreHeirSavings(session.life);
  const updated = life === session.life ? session : { ...session, life };
  return settlePreviousParentEstate(updated);
}

function settlePreviousParentEstate(session: Session): Session {
  const { life } = session;
  const parentId = previousParentId(life);
  if (!parentId || !life.deceased[parentId] || life.finished
    || life.commands.some(command => command.kind === "succession-estate")) return session;
  const index = previousGeneration(life, session.album);
  if (index === undefined) return session;
  const parent = session.album[index];
  const siblings = new Set(life.succession?.relatives.filter(relative => relative.role === "sibling").map(relative => relative.id));
  const heirId = life.succession?.from.heir ?? childIds(parent).find(id => !siblings.has(`kin-sibling-${id}`)
    && personName(parent, id).bg === life.profile?.name
    && personAge(parent, id) === life.succession?.age);
  if (!heirId) return session;
  const deceased = { ...parent.deceased };
  for (const id of childIds(parent)) {
    const death = life.deceased[`kin-sibling-${id}`];
    if (death) deceased[id] = death;
  }
  const otherParentId = parent.lifeSystems.family.childProfiles[childIndex(heirId)]?.otherParent;
  const otherParent = life.succession?.relatives.find(relative => relative.id !== parentId
    && (relative.role === "mother" || relative.role === "father"));
  if (otherParentId && otherParent && life.deceased[otherParent.id]) deceased[otherParentId] = life.deceased[otherParent.id];
  const estate = { ...parent, deceased };
  const share = estateShares(estate).find(beneficiary => beneficiary.id === heirId)?.amount ?? 0;
  if (share <= 0) return session;
  const { homeValue } = getEstate(estate);
  const home = homeFromEstate(estate, life, share, homeValue);
  const next = applySuccessionAward(life, { cash: share - (home ? homeValue : 0), ...(home && { home }) });
  return next === life ? session : { ...session, life: next };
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
  const avatar = life.avatar ?? defaultAvatar;
  const gender = avatar.presentation ?? "female";
  const source = { name: from.name, gender, avatar: { ...avatar, presentation: gender }, city: life.city,
    ageAtBirth: life.age - age, ...(life.death && { death: life.death }) };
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
    const role = gender === "male" ? "father" : "mother";
    const side = gender === "male" ? "paternal" : "maternal";
    relatives.push({ ...source, id: `kin-${role}`, role, bond: child.bond,
      household: Boolean(from.living && age < 18 && personCity(life, id) === life.city) });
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
      relatives.push({ ...source, id: "kin-late-spouse", role: "contact-partner", household: false, bond: family.bond });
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
  return transferLife(session, id, false);
}

export function switchToHeir(session: Session, id: PeopleId): Session {
  return transferLife(session, id, true);
}

function transferLife(session: Session, id: PeopleId, living: boolean): Session {
  const old = session.life;
  const heir = (living ? livingHeirs(old) : heirsForSuccession(old)).find(candidate => candidate.id === id);
  if (!heir) return session;
  const from: SuccessionOrigin["from"] = { key: lineageKey(old), name: old.profile ? bilingualName(old.profile.name) : getAvatarName(old.avatar),
    child: isChild(id), ...(living && isChild(id) && { living: true as const, heir: id }) };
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
    const employment = contact.work === "retired" ? contact.retiredFrom : contact.work;
    const tenure = employment ? Math.max(0, Math.min(heir.age - 18, old.age - employment.since)) : 0;
    origin.career = { ...(contact.education && { education: contact.education }),
      ...(employment && "job" in employment && { job: employment.job }), tenure, retired,
      ...(contact.serviceYears !== undefined && { serviceYears: Math.max(tenure, contact.serviceYears) }) };
  }
  if (!living) {
    const companions = companionsAtHome(restoreCompanions(old));
    if (companions.length) origin.companions = companions;
  }
  const seed = (old.seed ^ Math.imul(parseInt(from.key.split("-")[1], 36), 0x9e3779b1)
    ^ Array.from(id).reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 31), 0)) >>> 0;
  const avatar = personAvatarTraits(old, id);
  const life = newProfileLife({
    seed, city: birth?.city ?? city, avatar, presentation: heir.gender,
    profile: { name: heir.name.bg, talent: "none", disposition: null, vip: false, wealthy: false },
  });
  origin.savings = startingHeirSavings({ ...life, avatar, succession: origin });
  return createLifeInSlot(session, applySuccessionOrigin({ ...life, avatar }, origin));
}
