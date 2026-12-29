import { markMarriage } from "./maritalFinances.ts";
import { divorcePayout, separationOutcome, settleSeparation } from "./separation.ts";
import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition, LifeSystems } from "./lifeActivities.ts";
import { isChild, isMatchId, personAge, personCity, personName, type ContactId } from "./peopleIdentity.ts";
import { familyEvent, familyPlayEnabled } from "./reproduction.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export type RelationshipProgress = {
  startedAt: number;
  firstKissAt: number | null;
  engagedAt?: number;
  marriedAt: number | null;
  usesCondom: boolean | null;
};

export function relationshipDuration(s: GameState): Text | null {
  const { partner, relationship } = s.lifeSystems.family;
  if (!partner || !relationship || s.deceased[partner]) return null;
  const years = s.age - relationship.startedAt;
  if (years < 1) return t("Заедно отскоро", "Recently together");
  if (years === 1) return t("Заедно от 1 година", "Together for 1 year");
  return t("Заедно от " + years + " години", "Together for " + years + " years");
}

export function trackRelationship(s: GameState, systems: LifeSystems, action: string): LifeSystems {
  const { family } = systems;
  const previous = s.lifeSystems.family;
  if (!family.partner) return family.relationship ? { ...systems, family: { ...family, relationship: null } } : systems;
  let relationship = family.relationship;
  if (family.partner !== previous.partner || !relationship) {
    relationship = { startedAt: s.age, firstKissAt: null, marriedAt: null, usesCondom: null };
  }
  if (family.stage === "married" && previous.stage !== "married") {
    relationship = { ...relationship, marriedAt: s.age };
    systems = markMarriage(s, systems);
  }
  if (isMatchId(family.partner) && family.stage === "engaged" && previous.stage !== "engaged") {
    relationship = { ...relationship, engagedAt: s.age };
  }
  const prefix = "people." + family.partner + ".intimacy.";
  if (action.startsWith(prefix)) {
    relationship = { ...relationship, firstKissAt: relationship.firstKissAt ?? s.age, usesCondom: action === prefix + "protected" };
  }
  if (action === "people." + family.partner + ".first-kiss") {
    relationship = { ...relationship, firstKissAt: s.age };
  }
  return relationship === family.relationship ? systems : { ...systems, family: { ...family, relationship } };
}

export function endRelationship(s: GameState, friendly = false, legacySettlement = true): LifeSystems {
  const { family, legacy } = s.lifeSystems;
  const { partner } = family;
  if (!partner) return s.lifeSystems;
  return settleSeparation(s, {
    ...s.lifeSystems,
    family: {
      ...family, partner: null, stage: "single", bond: 0, relationship: null,
      formerPartners: [...family.formerPartners.filter(entry => entry.id !== partner), { id: partner, endedAt: s.age }],
    },
    legacy: legacy.heirs.includes("partner")
      ? { heirs: legacy.heirs.filter(heir => heir !== "partner"), prepared: false }
      : legacy,
  }, partner, friendly, legacySettlement);
}

type RelationshipChange = Pick<LifeActivityDefinition, "id" | "label" | "result" | "stats" | "update"> & {
  description: Text;
  stages: LifeSystems["family"]["stage"][];
  mutual?: true;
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
  }, {
    id: "separate-mutually", stages: ["dating", "committed", "engaged"], mutual: true,
    label: t("Разделете се приятелски", "Part as friends"),
    description: t("Обсъдете раздяла по взаимно съгласие.", "Agree together that it’s time to part."),
    result: t("Разделихте се с уважение и решихте да запазите добрия тон.", "You ended things respectfully and stayed on good terms."), stats: { joy: -3 },
  }, {
    id: "divorce-mutually", stages: ["married"], mutual: true,
    label: t("Развод по взаимно съгласие", "Divorce by mutual consent"),
    description: t("Подгответе споразумение и приключете брака по взаимно съгласие.", "Agree on the terms and end the marriage by mutual consent."),
    result: t("Уговорихте условията спокойно и приключихте брака по взаимно съгласие.", "You agreed on the terms and ended the marriage by mutual consent."), stats: { joy: -5 },
  },
];

export function relationshipChangeActivities(contact?: ContactId): LifeActivityDefinition[] {
  const prefix = contact ? "people." + contact : "family";
  return relationshipChanges.map(({ id, stages, mutual, ...change }) => ({
    ...change, id: prefix + "." + id, category: "family", contact, minAge: 18, confirm: true,
    ...(id.startsWith("divorce") && { marriageSettlement: true as const }),
    ...(id !== "call-off-engagement" && { resolve: (s: GameState, _encounter?: 1, legacySettlement = false) => ({
      result: separationOutcome(s, change.result, false, legacySettlement), lifeSystems: endRelationship(s, mutual, legacySettlement),
    }), walletDelta: divorcePayout, description: (s: GameState) => separationOutcome(s, change.description, true) }),
    ...(mutual && { requires: (s: GameState) => s.lifeSystems.family.bond < 62 || s.lifeSystems.familyDrama?.issue?.kind.endsWith("affair")
      ? t("За приятелска раздяла трябва и двамата да сте готови да се разберете.", "An amicable split needs enough trust to reach an agreement together.") : null }),
    visible: s => {
      const { partner, stage } = s.lifeSystems.family;
      return partner !== null && (!contact || partner === contact) && !s.deceased[partner] && stages.includes(stage)
        && (!mutual || Boolean(s.lifeSystems.familyDrama));
    },
  }));
}

const significant = (years: number) => years > 0 && years % 5 === 0;

const celebrations = [
  t("Върнахме се на място, което и двамата отдавна искахме да видим отново.", "We went back somewhere we had both wanted to see again."),
  t("Приготвихме ястието, което никога не успяваме да направим по една и съща рецепта.", "We made the meal we can never agree on a recipe for."),
  t("Написахме си по една бележка за нещо, което ценим един в друг.", "We each wrote a note about something we appreciate in the other person."),
  t("Запазихме деня заедно и оставихме обичайните задачи за утре.", "We set the day aside for each other and left the chores for tomorrow."),
  t("Всеки избра по една песен. Накрая се получи цял плейлист.", "We each picked a song and ended up with an entire playlist."),
  t("Поканихме близки да донесат по един спомен вместо подарък.", "We asked the people close to us to bring a memory instead of a gift."),
];
const reflections = [
  t("Сравнихме какво сме си представяли в началото с живота, който построихме.", "We compared what we imagined at the start with the life we built."),
  t("Оставихме една снимка за следващия път, когато някой попита как сме живели.", "We kept a photograph for the next person who asks what our life was like."),
  t("Оказа се, че за всеки от нас най-хубавият общ спомен е от различна година.", "It turned out our favourite memories together came from different years."),
  t("Всеки си избра нещо, което иска да направим през следващата година.", "We each picked something to do together over the next year."),
  t("Записахме кое от всекидневието си искаме да запазим и догодина.", "We wrote down which part of our everyday life we want to keep next year."),
];

function anniversaryStory(life: GameState, name: Text, years: number, wedding: boolean): Text {
  const index = years / 5 - 1 + Number(wedding) * 2;
  const partner = life.lifeSystems.family.partner!;
  const celebration = personCity(life, partner) !== life.city
    ? t("Срещнахме се между двата града и си оставихме целия ден.", "We met between the two cities and saved the whole day for each other.")
    : celebrations[index % celebrations.length];
  const reflection = reflections[Math.floor(index / celebrations.length) % reflections.length];
  return t(`Отбелязах ${years} години ${wedding ? "от сватбата" : "заедно"} с ${name.bg}. ${celebration.bg} ${reflection.bg}`,
    `I marked ${years} ${wedding ? "years of marriage" : "years together"} with ${name.en}. ${celebration.en} ${reflection.en}`);
}

export function markAnniversaries(s: GameState): GameState {
  const { partner, relationship, stage } = s.lifeSystems.family;
  if (!partner || !relationship || s.deceased[partner]) return s;
  const name = personName(s, partner);
  const together = s.age - relationship.startedAt;
  const married = stage === "married" && relationship.marriedAt !== null ? s.age - relationship.marriedAt : 0;
  let life = s;
  if (significant(together)) {
    life = familyEvent(life, "relationship-anniversary", t(together + " години заедно", together + " years together"),
      s.progressionFrom !== undefined ? anniversaryStory(s, name, together, false)
      : t("С " + name.bg + " си припомнихте първата среща. Оказа се, че помните съвсем различни подробности.",
        "You and " + name.en + " remembered your first date. It turns out you each remember completely different details."));
  }
  if (significant(married)) {
    life = familyEvent(life, "wedding-anniversary", t(married + " години от сватбата", married + "-year wedding anniversary"),
      s.progressionFrom !== undefined ? anniversaryStory(s, name, married, true)
      : t("С " + name.bg + " отбелязахте годишнината. Сред старите снимки намерихте една, която никой не помнеше.",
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
      visible: (s, replaying) => {
        const { partner, bond, relationship, stage } = s.lifeSystems.family;
        if (!familyPlayEnabled(s) || s.age < 18 || partner !== contact || (personAge(s, contact) ?? 0) < 18 || bond < gesture.bond) return false;
        const established = stage === "married"
          || (contact === "match-0" && s.succession?.partner !== undefined && relationship?.startedAt === s.succession.age - s.succession.partner.yearsTogether);
        const kissed = relationship?.firstKissAt != null || (established && (!replaying || gesture.id === "kiss"));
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
