import { isKin } from "./birthFamily.ts";
import type { GameState, Text } from "./engine.ts";
import { heirsByLaw, inheritanceRelation, type InheritancePlan } from "./inheritance.ts";
import type { ActivityBranch, LifeActivityDefinition } from "./lifeActivities.ts";
import { isContactId, personName } from "./peopleIdentity.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const noHeirs = t("В момента нямаш живи наследници по закон.", "You have no living legal heirs at the moment.");
const will = t("Завещание", "Will");
export const heirPicker: ActivityBranch = {
  id: "legacy.designate",
  label: t("Посочи наследник", "Name an heir"),
  description: t("Избраният наследник получава свободната част от имуществото. Запазените дялове на близките остават.", "The chosen heir gets the portion you can freely leave. Protected shares stay with the other heirs."),
};

function savePlan(life: GameState, plan: InheritancePlan) {
  return { ...life.lifeSystems, legacy: { heirs: [], prepared: true, plan } };
}

export const splitInheritance: LifeActivityDefinition = {
  id: "legacy.equal", category: "legacy", minAge: 18, repeatable: true, beforeChoice: true, confirm: true,
  label: t("Раздели по равно", "Split equally"),
  description: t("Разпредели наследството по равно между законните наследници, доколкото позволяват запазените им дялове.",
    "Split the estate equally among your legal heirs, subject to their protected shares."),
  result: t("Записах в завещанието да разделят наследството по равно, като спазят запазените дялове.",
    "I recorded an equal split in my will, subject to protected shares."),
  historyTitle: will,
  requires: life => heirsByLaw(life).legal.length ? null : noHeirs,
  update: life => savePlan(life, { mode: "equal" }),
};

export function designateHeirDefinition(action: string, life?: GameState): LifeActivityDefinition | undefined {
  const match = /^legacy\.designate\.([a-z0-9-]+)$/iu.exec(action);
  const id = match?.[1];
  if (!id || (!isKin(id) && !isContactId(id))) return;
  return {
    id: action, category: "legacy", minAge: 18, repeatable: true, beforeChoice: true, branch: heirPicker,
    label: life ? personName(life, id) : heirPicker.label,
    description: state => inheritanceRelation(state, id),
    historyTitle: will,
    result: heirPicker.description,
    requires: state => heirsByLaw(state).legal.some(person => person.id === id)
      ? null : t("Този човек вече не е сред законните ти наследници.", "This person is no longer one of your legal heirs."),
    resolve: state => {
      const name = personName(state, id);
      return {
        result: t("Оставих свободната част от наследството на " + name.bg + ".", "I left the available portion of my estate to " + name.en + "."),
        lifeSystems: savePlan(state, { mode: "named", id }),
      };
    },
  };
}

export function heirPickerActivities(life: GameState): LifeActivityDefinition[] {
  const { legal } = heirsByLaw(life);
  if (!legal.length) return [{
    id: heirPicker.id, category: "legacy", minAge: 18, beforeChoice: true,
    label: heirPicker.label, description: heirPicker.description, result: noHeirs, requires: () => noHeirs,
  }];
  return legal.flatMap(({ id }) => designateHeirDefinition(heirPicker.id + "." + id, life) ?? []);
}

export function willStatus(life: GameState): Text {
  const { plan, prepared } = life.lifeSystems.legacy;
  if (plan?.mode === "named") {
    return heirsByLaw(life).legal.some(person => person.id === plan.id) ? personName(life, plan.id) : t("По закон", "By law");
  }
  if (plan?.mode === "equal") return t("По равно", "Equal split");
  return prepared ? t("Уредено", "Prepared") : t("По закон", "By law");
}
