import { getRelative, isKin, relativeLabel, relativesOf } from "./birthFamily.ts";
import type { GameState, Text } from "./engine.ts";
import { isChild, personAge, personGender, type PeopleId } from "./peopleIdentity.ts";

export type InheritancePlan = { mode: "equal" } | { mode: "named"; id: PeopleId };
type Portion = { id: PeopleId; fraction: number };
const t = (bg: string, en: string): Text => ({ bg, en });

function divide(portions: Portion[], fraction: number): Portion[] {
  return portions.map(portion => ({ id: portion.id, fraction: portion.fraction * fraction }));
}

function straightShares(ids: PeopleId[], fraction = 1): Portion[] {
  return ids.map(id => ({ id, fraction: fraction / ids.length }));
}

function mergePortions(portions: Portion[]): Portion[] {
  const sums = new Map<PeopleId, number>();
  for (const { id, fraction } of portions) sums.set(id, (sums.get(id) ?? 0) + fraction);
  return [...sums].map(([id, fraction]) => ({ id, fraction }));
}

export function heirsByLaw(life: GameState) {
  const relatives = relativesOf(life);
  const { family } = life.lifeSystems;
  const living = (id: PeopleId) => !life.deceased[id] && (personAge(life, id) ?? -1) >= 0;
  const spouse = family.stage === "married" && family.partner && living(family.partner) ? family.partner : null;
  const parents = relatives.filter(person => (person.role === "mother" || person.role === "father") && living(person.id)).map(person => person.id);

  function descendantsOf(id: PeopleId, depth: number): Portion[] {
    if (living(id)) return [{ id, fraction: 1 }];
    if (!life.deceased[id] || depth === 0) return [];
    const descendants = relatives.filter(person => person.role !== "contact-partner" && person.parentIds?.includes(id));
    const branches = descendants.map(person => descendantsOf(person.id, depth - 1)).filter(branch => branch.length);
    return branches.flatMap(branch => divide(branch, 1 / branches.length));
  }

  const children = family.childProfiles.map((_, index) => descendantsOf(`child-${index}`, relatives.length)).filter(branch => branch.length);
  const reserved: Portion[] = [];
  if (children.length) {
    const count = children.length + Number(!!spouse);
    const available = spouse
      ? children.length === 1 ? 1 / 3 : children.length === 2 ? 1 / 4 : 1 / 6
      : children.length === 1 ? 1 / 2 : 1 / 3;
    const legal = mergePortions([...children.flatMap(branch => divide(branch, 1 / count)), ...straightShares(spouse ? [spouse] : [], 1 / count)]);
    return { legal, reserved: divide(legal, 1 - available) };
  }

  if (parents.length) reserved.push(...straightShares(parents, 1 / 3));
  if (spouse) reserved.push({ id: spouse, fraction: parents.length ? 1 / 3 : 1 / 2 });

  const elders = relatives.filter(person => (person.role === "grandmother" || person.role === "grandfather") && living(person.id)).map(person => person.id);
  const siblings = relatives.filter(person => person.role === "sibling").map(person => ({
    branch: descendantsOf(person.id, 2), weight: person.halfSibling ? 1 : 2,
  })).filter(person => person.branch.length);
  const siblingWeight = siblings.reduce((sum, person) => sum + person.weight, 0);
  const elderShare = siblings.length ? 1 / 3 : 1;
  const siblingShare = elders.length ? 2 / 3 : 1;
  let familyShares = parents.length ? straightShares(parents) : mergePortions([
    ...straightShares(elders, elderShare),
    ...siblings.flatMap(({ branch, weight }) => divide(branch, siblingShare * weight / siblingWeight)),
  ]);
  if (!familyShares.length && !spouse) {
    const unclesAndAunts = relatives.filter(person => ["aunt", "uncle", "maternal-uncle"].includes(person.role));
    const closest = unclesAndAunts.filter(person => living(person.id)).map(person => person.id);
    const cousins = relatives.filter(person => person.role === "cousin" && living(person.id)
      && person.parentIds?.some(id => unclesAndAunts.some(relative => relative.id === id))).map(person => person.id);
    familyShares = straightShares(closest.length ? closest : cousins);
  }
  if (!spouse) return { legal: familyShares, reserved };
  if (!familyShares.length) return { legal: [{ id: spouse, fraction: 1 }], reserved };

  const longMarriage = life.age - (family.relationship?.marriedAt ?? life.age) >= 10;
  const bothGroups = !parents.length && elders.length > 0 && siblings.length > 0;
  const spouseShare = bothGroups ? (longMarriage ? 1 / 2 : 1 / 3) : (longMarriage ? 2 / 3 : 1 / 2);
  return { legal: [{ id: spouse, fraction: spouseShare }, ...divide(familyShares, 1 - spouseShare)], reserved };
}

export function inheritanceRelation(life: GameState, id: PeopleId): Text {
  const male = personGender(life, id) === "male";
  if (isChild(id)) return male ? t("Син", "Son") : t("Дъщеря", "Daughter");
  if (id === life.lifeSystems.family.partner) {
    if (life.lifeSystems.family.stage === "married") return male ? t("Съпруг", "Husband") : t("Съпруга", "Wife");
    return t("Партньор", "Partner");
  }
  const relative = isKin(id) ? getRelative(life, id) : undefined;
  return relative ? relativeLabel(relative) : t("Посочен наследник", "Named heir");
}

function equalWithReserves(legal: Portion[], reserved: Portion[]): Portion[] {
  const candidates = new Set(legal.map(person => person.id));
  const protectedPortions: Portion[] = [];
  let remaining = 1;
  for (const portion of [...reserved].sort((a, b) => b.fraction - a.fraction)) {
    if (portion.fraction <= remaining / candidates.size) break;
    protectedPortions.push(portion);
    candidates.delete(portion.id);
    remaining -= portion.fraction;
  }
  return [...protectedPortions, ...straightShares([...candidates], remaining)];
}

export function plannedInheritance(life: GameState) {
  const { legal, reserved } = heirsByLaw(life);
  const plan = life.lifeSystems.legacy.plan;
  if (plan?.mode === "equal") return equalWithReserves(legal, reserved);
  if (plan?.mode === "named" && legal.some(person => person.id === plan.id)) {
    const freeShare = 1 - reserved.reduce((sum, person) => sum + person.fraction, 0);
    return mergePortions([...reserved, { id: plan.id, fraction: freeShare }]);
  }
  return legal;
}

export function inheritanceAmounts(portions: Portion[], total: number) {
  const shares = portions.map(({ id, fraction }) => {
    const exact = fraction * total;
    const amount = Math.floor(exact);
    return { id, amount, remainder: exact - amount };
  });
  const unassigned = total - shares.reduce((sum, share) => sum + share.amount, 0);
  const ranked = [...shares].sort((a, b) => b.remainder - a.remainder);
  for (const share of ranked.slice(0, unassigned)) share.amount++;
  return shares.map(({ id, amount }) => ({ id, amount }));
}
