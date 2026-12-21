import { isKin, relativeLabel, relativesOf, type Relative } from "./birthFamily.ts";
import { familyConnection } from "./contactLives.ts";
import type { GameState, Text } from "./engine.ts";
import { isChild, isKnownPerson, type PeopleId } from "./peopleIdentity.ts";

export type FamilyMember = { id: PeopleId; label: Text; adopted?: boolean; connection?: Text };

export function familyTree(life: GameState) {
  const { family } = life.lifeSystems;
  const relatives = relativesOf(life);
  const member = (relative: Relative): FamilyMember => ({
    id: relative.id, label: relativeLabel(relative), connection: familyConnection(life, relative),
  });
  const branches = (["maternal", "paternal"] as const).map(side => {
    const parent = relatives.find(relative => relative.role === (side === "maternal" ? "mother" : "father"));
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
  const partner: FamilyMember | null = family.partner
    ? { id: family.partner, label: { bg: "Партньор", en: "Partner" } }
    : null;
  const children: FamilyMember[] = family.childProfiles.map((child, index) => ({
    id: `child-${index}`, label: child.gender === "male" ? { bg: "Син", en: "Son" } : { bg: "Дъщеря", en: "Daughter" },
    adopted: child.origin === "adoption" || child.ageAtJoin > 0,
  }));
  const grandchildren = relatives.filter(relative => relative.role === "grandchild").map(member);
  return { branches, partner, children, grandchildren, extended };
}
