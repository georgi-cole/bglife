import { careAtBirth, isKin, relativeLabel, relativesOf, type Relative } from "./birthFamily.ts";
import { familyConnection, type FamilyHistoryEvent } from "./contactLives.ts";
import { contactNewsCopy } from "./contactNewsCopy.ts";
import type { GameState, Text } from "./engine.ts";
import { birthHouseholdStory } from "./familyStories.ts";
import { isChild, isKnownPerson, personName, type PeopleId } from "./peopleIdentity.ts";

export type FamilyChronicleEntry = Omit<FamilyHistoryEvent, "age"> & { age: number | null };

export type FamilyMember = { id: PeopleId; label: Text; adopted?: boolean; connection?: Text };

export function familyTree(life: GameState) {
  const { family } = life.lifeSystems;
  const relatives = relativesOf(life);
  const member = (relative: Relative): FamilyMember => ({
    id: relative.id, label: relativeLabel(relative), connection: familyConnection(life, relative),
  });
  const branches = (["maternal", "paternal"] as const).map(side => {
    const role = side === "maternal" ? "mother" : "father";
    const parent = relatives.find(relative => relative.id === "kin-" + role)
      ?? relatives.find(relative => relative.role === role && relative.id !== (side === "maternal" ? "kin-father" : "kin-mother"));
    return {
      side, parent: parent && member(parent),
      elders: relatives.filter(relative => relative.id.startsWith("kin-" + side + "-grand")).map(member),
    };
  }).filter(branch => branch.parent || branch.elders.length);
  const extended = relatives.filter(relative => {
    if (["aunt", "uncle", "maternal-uncle", "sibling", "cousin", "niece-nephew"].includes(relative.role)) return true;
    const owner = relative.homeWith;
    return relative.role === "contact-partner" && owner !== undefined
      && (isKin(owner) || isChild(owner) || owner === "rumi" || owner === "niki");
  }).map(member);
  if (!life.birthFamily) {
    const storyKin: FamilyMember[] = [
      { id: "rumi", label: { bg: "Леля", en: "Aunt" } },
      { id: "niki", label: { bg: "Братовчед", en: "Cousin" } },
    ];
    extended.push(...storyKin.filter(relative => isKnownPerson(life, relative.id)));
  }
  const recordedPartner = relatives.find(relative => relative.id === "kin-heir-partner");
  const partner: FamilyMember | null = family.partner
    ? { id: family.partner, label: { bg: "Партньор", en: "Partner" } }
    : recordedPartner ? member(recordedPartner) : null;
  const children: FamilyMember[] = family.childProfiles.map((child, index) => {
    const otherParent = child.otherParent && personName(life, child.otherParent);
    return {
      id: `child-${index}`, label: child.gender === "male" ? { bg: "Син", en: "Son" } : { bg: "Дъщеря", en: "Daughter" },
      adopted: child.origin === "adoption" || child.ageAtJoin > 0,
      connection: otherParent ? { bg: "Друг родител: " + otherParent.bg, en: "Other parent: " + otherParent.en } : undefined,
    };
  });
  const grandchildren = relatives.filter(relative => relative.role === "grandchild").map(member);
  const siblings = relatives.filter(relative => relative.role === "sibling").map(member);
  const descendantGroups = children.map(child => ({
    child, grandchildren: relatives.filter(relative => relative.role === "grandchild" && relative.parentIds?.includes(child.id)).map(member),
  }));
  const unlinkedGrandchildren = grandchildren.filter(grandchild =>
    !descendantGroups.some(group => group.grandchildren.some(person => person.id === grandchild.id)));
  return { branches, partner, siblings, children, grandchildren, descendantGroups, unlinkedGrandchildren, extended };
}

export function familyChronicle(life: GameState): FamilyChronicleEntry[] {
  const recorded = life.lifeSystems.contacts?.familyHistory ?? [];
  const entries: FamilyChronicleEntry[] = recorded.map(event => {
    const id = "contact-" + event.id.slice(0, -("-" + event.age).length);
    return { ...event, text: contactNewsCopy(life, { ...event, id }) ?? event.text };
  });
  const closeFamily = new Set<PeopleId>(relativesOf(life)
    .filter(relative => ["mother", "father", "sibling"].includes(relative.role)).map(person => person.id));
  for (const [index] of life.lifeSystems.family.childProfiles.entries()) closeFamily.add(`child-${index}` as const);
  const keys = new Set(recorded.map(event => event.id));
  for (const memory of life.history) {
    if (memory.id.startsWith("loss-")) {
      const owner = memory.id.slice("loss-".length) as PeopleId;
      if (closeFamily.has(owner) || (isKin(owner) && isKnownPerson(life, owner))) {
        entries.push({ id: memory.id, age: memory.age, title: memory.title, text: memory.text, people: [owner] });
      }
      continue;
    }
    const match = /^contact-(relationship|wedding|split|birth)-(.+)$/u.exec(memory.id);
    if (!match) continue;
    const owner = match[2] as PeopleId;
    if (!closeFamily.has(owner)) continue;
    const id = match[1] + "-" + owner + "-" + memory.age;
    if (!keys.has(id)) entries.push({
      id, age: memory.age, title: memory.title, text: contactNewsCopy(life, memory) ?? memory.text, people: [owner],
    });
  }
  const foundingFamily = life.birthFamily;
  if (life.succession) {
    const event = life.history.find(entry => entry.id === "inheritance-received");
    if (event) entries.push({ ...event, people: [] });
  } else if (foundingFamily) {
    const background = birthHouseholdStory(foundingFamily, life.seed);
    if (background) entries.push({
      id: "family-before-birth", age: null, title: { bg: "Как започна семейството", en: "How the family began" },
      text: background, people: foundingFamily.relatives.filter(person => person.role === "mother" || person.role === "father").map(person => person.id),
    });
    entries.push({
      id: "family-birth", age: 0, title: { bg: "Семейството при раждането", en: "Family at birth" },
      text: careAtBirth(foundingFamily), people: foundingFamily.relatives.filter(person => person.household).map(person => person.id),
    });
  }
  return entries.sort((a, b) => (a.age ?? -1) - (b.age ?? -1));
}
