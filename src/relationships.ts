import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition, LifeSystems } from "./lifeActivities.ts";
import { isChild, personAge, personName, type ContactId } from "./peopleIdentity.ts";
import { familyEvent, familyPlayEnabled } from "./reproduction.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export type RelationshipProgress = {
  startedAt: number;
  firstKissAt: number | null;
  marriedAt: number | null;
  usesCondom: boolean | null;
};

export function trackRelationship(s: GameState, systems: LifeSystems, action: string): LifeSystems {
  const { family } = systems;
  const previous = s.lifeSystems.family;
  if (!family.partner) return family.relationship ? { ...systems, family: { ...family, relationship: null } } : systems;
  let relationship = family.relationship;
  if (family.partner !== previous.partner || !relationship) {
    relationship = { startedAt: s.age, firstKissAt: null, marriedAt: null, usesCondom: null };
  }
  if (family.stage === "married" && previous.stage !== "married") relationship = { ...relationship, marriedAt: s.age };
  const prefix = "people." + family.partner + ".intimacy.";
  if (action.startsWith(prefix)) {
    relationship = { ...relationship, firstKissAt: relationship.firstKissAt ?? s.age, usesCondom: action === prefix + "protected" };
  }
  if (action === "people." + family.partner + ".first-kiss") {
    relationship = { ...relationship, firstKissAt: s.age };
  }
  return relationship === family.relationship ? systems : { ...systems, family: { ...family, relationship } };
}

export function endRelationship(s: GameState): LifeSystems {
  const { family, legacy } = s.lifeSystems;
  const { partner } = family;
  if (!partner) return s.lifeSystems;
  return {
    ...s.lifeSystems,
    family: {
      ...family, partner: null, stage: "single", bond: 0, relationship: null,
      formerPartners: [...family.formerPartners.filter(entry => entry.id !== partner), { id: partner, endedAt: s.age }],
    },
    legacy: legacy.heirs.includes("partner")
      ? { heirs: legacy.heirs.filter(heir => heir !== "partner"), prepared: false }
      : legacy,
  };
}

type RelationshipChange = Pick<LifeActivityDefinition, "id" | "label" | "description" | "result" | "stats" | "update"> & {
  stages: LifeSystems["family"]["stage"][];
};

const relationshipChanges: RelationshipChange[] = [
  {
    id: "call-off-engagement", stages: ["engaged"],
    label: t("Отмени годежа", "Call off the engagement"),
    description: t("Отменете сватбените планове и останете заедно като двойка.", "Cancel your wedding plans and stay together as a couple."),
    result: t("Отменихте годежа и решихте да останете заедно.", "You called off the engagement and decided to stay together."),
    stats: { joy: -4 },
    update: s => {
      const { family } = s.lifeSystems;
      return { ...s.lifeSystems, family: { ...family, stage: "committed", bond: Math.max(0, family.bond - 8) } };
    },
  },
  {
    id: "separate", stages: ["dating", "committed", "engaged"],
    label: t("Раздели се", "Break up"),
    description: t("Прекрати връзката си. Ако сте сгодени, годежът също приключва.", "End the relationship. If you’re engaged, the engagement ends too."),
    result: t("Разделихте се след разговор за това какво искате занапред.", "You broke up after talking about what you both want going forward."),
    stats: { joy: -7 }, update: endRelationship,
  },
  {
    id: "divorce", stages: ["married"],
    label: t("Разведи се", "Get divorced"),
    description: t("Прекрати брака и връзката си.", "End your marriage and relationship."),
    result: t("Разведохте се и всеки пое по своя път.", "You got divorced and went your separate ways."),
    stats: { joy: -10 }, update: endRelationship,
  },
];

export function relationshipChangeActivities(contact?: ContactId): LifeActivityDefinition[] {
  const prefix = contact ? "people." + contact : "family";
  return relationshipChanges.map(({ id, stages, ...change }) => ({
    ...change, id: prefix + "." + id, category: "family", contact, minAge: 18, confirm: true,
    visible: s => {
      const { partner, stage } = s.lifeSystems.family;
      return partner !== null && (!contact || partner === contact) && !s.deceased[partner] && stages.includes(stage);
    },
  }));
}

const significant = (years: number) => years > 0 && years % 5 === 0;

export function markAnniversaries(s: GameState): GameState {
  const { partner, relationship, stage } = s.lifeSystems.family;
  if (!partner || !relationship || s.deceased[partner]) return s;
  const name = personName(s, partner);
  const together = s.age - relationship.startedAt;
  const married = stage === "married" && relationship.marriedAt !== null ? s.age - relationship.marriedAt : 0;
  let life = s;
  if (significant(together)) {
    life = familyEvent(life, "relationship-anniversary", t(together + " години заедно", together + " years together"),
      t("С " + name.bg + " си припомнихте първата среща. Оказа се, че помните съвсем различни подробности.",
        "You and " + name.en + " remembered your first date. It turns out you each remember completely different details."));
  }
  if (significant(married)) {
    life = familyEvent(life, "wedding-anniversary", t(married + " години от сватбата", married + "-year wedding anniversary"),
      t("С " + name.bg + " отбелязахте годишнината. Сред старите снимки намерихте една, която никой не помнеше.",
        "You and " + name.en + " celebrated your wedding anniversary. You found a photo neither of you remembered."));
  }
  return life;
}

type Gesture = { id: string; bond: number; gain: number; label: Text; description: Text; result: Text; repeatable?: boolean };
const gestures: Gesture[] = [
  { id: "hold-hands", bond: 26, gain: 3, repeatable: true,
    label: t("Хванете се за ръце", "Hold hands"),
    description: t("Направете си кратка разходка заедно.", "Take a short walk together."),
    result: t("Хванахте се за ръце и продължихте да вървите, дори след като стигнахте.", "You held hands and kept walking even after you’d reached your destination.") },
  { id: "first-kiss", bond: 34, gain: 8,
    label: t("Първа целувка", "First kiss"),
    description: t("Ако и двамата го искате, приближете се.", "If you both want to, lean in."),
    result: t("Целунахте се за първи път. После никой не можа да си спомни за какво сте говорили преди това.",
      "You kissed for the first time. Afterwards, neither of you could remember what you’d been talking about.") },
  { id: "kiss", bond: 34, gain: 3, repeatable: true,
    label: t("Целунете се", "Share a kiss"),
    description: t("Откраднете си един тих момент.", "Find a quiet moment together."),
    result: t("За миг забравихте за всички останали планове.", "For a moment you forgot about all your other plans.") },
  { id: "inside-joke", bond: 49, gain: 5,
    label: t("Споделете си вашата шега", "Share your inside joke"),
    description: t("Подхвърли репликата, на която само вие двамата се смеете.", "Bring up the line only the two of you find funny."),
    result: t("Една реплика беше достатъчна. И двамата се разсмяхте още преди края ѝ.", "One line was enough. You were both laughing before you got to the end.") },
  { id: "sunday-ritual", bond: 61, gain: 6,
    label: t("Измислете си неделен ритуал", "Start a Sunday ritual"),
    description: t("Уговорете нещо малко, за което да си пазите време.", "Pick something small you’ll make time for together."),
    result: t("Палачинки, музика и телефони настрани. Решихте да повторите и другата неделя.",
      "Pancakes, music and phones put away. You decided to do it again next Sunday.") },
  { id: "future-together", bond: 72, gain: 6,
    label: t("Поговорете за общото бъдеще", "Talk about your future"),
    description: t("Споделете какво искате за следващите си години.", "Tell each other what you want from the next few years."),
    result: t("Сравнихте мечтите си и избрахте едно нещо, което да започнете още тази година.",
      "You compared your hopes and picked one thing you’d start this year.") },
];

export function relationshipActivities(contact: ContactId): LifeActivityDefinition[] {
  if (isChild(contact) || contact === "rumi" || contact === "niki") return [];
  return gestures.map(gesture => {
    const id = "people." + contact + "." + gesture.id;
    return {
      id, category: "family", contact, minAge: 18,
      label: gesture.label, description: gesture.description, result: gesture.result, repeatable: gesture.repeatable,
      visible: s => {
        const { partner, bond, relationship } = s.lifeSystems.family;
        if (!familyPlayEnabled(s) || s.age < 18 || partner !== contact || (personAge(s, contact) ?? 0) < 18 || bond < gesture.bond) return false;
        const kissed = relationship?.firstKissAt != null;
        return gesture.id === "first-kiss" ? !kissed : gesture.id !== "kiss" || kissed;
      },
      resolve: s => {
        const firstThisYear = !s.usedActions.includes(id);
        const { family } = s.lifeSystems;
        return {
          result: gesture.result, stats: firstThisYear ? { joy: 2 } : {},
          lifeSystems: { ...s.lifeSystems, family: firstThisYear ? { ...family, bond: Math.min(100, family.bond + gesture.gain) } : family },
        };
      },
    };
  });
}
