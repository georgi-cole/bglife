import type { KinId } from "./birthFamily.ts";
import type { GameState, Text } from "./engine.ts";
import { familyRoll } from "./fertilityModel.ts";
import { changeKinBond } from "./kinActivities.ts";
import { markMarriage, type MarriageFinances, type PartnerFinances } from "./maritalFinances.ts";
import type { ExTrust } from "./reconciliation.ts";
import type { LifeActivityDefinition, LifeSystems, PartnerId } from "./lifeActivities.ts";
import { isKnownPerson, personAge, personName } from "./peopleIdentity.ts";
import { familyEvent } from "./reproduction.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

type Issue =
  | { kind: "relative"; relative: KinId; at: number; scene: number }
  | { kind: "distance" | "household" | "their-affair" | "your-affair"; partner: PartnerId;
      at: number; scene: number; secret?: true };

export type FamilyDrama = {
  from: number;
  lastAt?: number;
  issue?: Issue;
  settlementDue: number;
  settlementTo?: Partial<Record<PartnerId, number>>;
  supportArrears?: number;
  marriage?: MarriageFinances;
  marriagePlan?: Pick<MarriageFinances, "partner" | "regime">;
  partnerAccounts?: Partial<Record<PartnerId, PartnerFinances>>;
  exes?: Partial<Record<PartnerId, ExTrust>>;
};

const household = [
  t("В семейния чат вече са решили къде ще сте на Бъдни вечер. И двамата обещахте нещо различно.",
    "The family chat has already decided where you’ll spend Christmas Eve. You both promised different people."),
  t("След поредния ремонт близките ви още държат резервен ключ. Една неделя се отбиват без предупреждение и спорът избухва след като си тръгнат.",
    "After helping with the renovation, the family still has a spare key. They drop by unannounced one Sunday and the argument starts after they leave."),
  t("Ваш близък моли за пари до заплата. Отделили сте точно толкова за общите сметки.",
    "A relative asks for money until payday. You put aside exactly that much for the household bills."),
];
const relatives = [
  t("Отговори в семейния чат, че и тази неделя имаш свои планове. Телефонът звънна веднага.",
    "You said in the family chat that you already had plans this Sunday. The phone rang immediately."),
  t("Около масата някой каза, че вече е време да си намериш „истинска работа“. Роднина подхвана темата отново на четири очи.",
    "Someone at the table said it was time for you to find a ‘real job’. A relative brings it up again in private."),
  t("На семейна вечеря лична история, която беше споделил насаме, стана тема на разговор.",
    "At a family dinner, something you’d shared in confidence becomes the topic of conversation."),
];

export function startFamilyDrama(s: GameState): GameState {
  if (s.finished || s.lifeSystems.familyDrama) return s;
  const systems = { ...s.lifeSystems, familyDrama: { from: s.commands.length, settlementDue: 0 } };
  return { ...s, lifeSystems: s.succession?.partner?.married ? markMarriage(s, systems) : systems };
}

function withDrama(s: GameState, patch: Partial<FamilyDrama>): LifeSystems {
  return { ...s.lifeSystems, familyDrama: { ...s.lifeSystems.familyDrama!, ...patch } };
}

function availableIssue(s: GameState): Issue | undefined {
  const issue = s.lifeSystems.familyDrama?.issue;
  if (!issue || s.finished) return;
  if (issue.kind === "relative") return s.deceased[issue.relative] ? undefined : issue;
  return s.lifeSystems.family.partner === issue.partner && !s.deceased[issue.partner] ? issue : undefined;
}

export function familyDramaPrompt(s: GameState) {
  const issue = availableIssue(s);
  if (!issue || ("secret" in issue && issue.secret)) return null;
  const id = "family-drama-" + issue.kind + "-" + issue.at;
  const person = personName(s, issue.kind === "relative" ? issue.relative : issue.partner);
  const title = issue.kind === "relative" ? t("Напрежение в семейството", "Tension in the family")
    : issue.kind.endsWith("affair") ? t("Разклатено доверие", "Trust shaken")
      : t("Труден разговор", "A difficult conversation");
  const body = issue.kind === "relative" ? t(person.bg + " · " + relatives[issue.scene].bg, person.en + " · " + relatives[issue.scene].en)
    : issue.kind === "household" ? household[issue.scene]
      : issue.kind === "distance" ? t("Последният автобус свърши. Пропуснахте още един уикенд заедно и разговорите вече са само за графици.",
        "The last bus has gone. You’ve missed another weekend together, and every conversation seems to be about schedules.")
      : issue.kind === "their-affair" ? t(person.bg + " призна за тайни срещи с друг човек.",
        person.en + " admits they’ve been seeing someone else and kept it from you.")
        : t(person.bg + " научи за тайната среща. Иска да знае какво означава това за връзката ви.",
          person.en + " found out about the secret date and wants to know what it means for your relationship.");
  const ids = issue.kind === "relative" ? ["family.drama-compromise", "family.drama-boundary"]
    : ["family.drama-talk", "family.drama-counselling", s.lifeSystems.family.stage === "married" ? "family.divorce" : "family.separate"];
  return { id, title, body, ids };
}

function openIssue(s: GameState, issue: Issue, strain: number): GameState {
  const systems = withDrama(s, { issue, lastAt: s.age });
  const next = { ...s, lifeSystems: { ...systems, family: { ...systems.family, bond: Math.max(0, systems.family.bond - strain) } } };
  const prompt = familyDramaPrompt(next)!;
  return familyEvent(next, prompt.id, prompt.title, prompt.body, { joy: strain >= 15 ? -5 : -2 });
}

export function advanceFamilyDrama(s: GameState): GameState {
  const drama = s.lifeSystems.familyDrama;
  if (!drama || s.finished || s.age < 18) return s;
  const current = availableIssue(s);
  const { family } = s.lifeSystems;
  if (current?.kind === "your-affair" && current.secret) {
    if (familyRoll(s.seed, s.age, "drama-discover-" + current.at) >= .36) return s;
    return openIssue(s, { ...current, at: s.age, secret: undefined }, 28);
  }
  if (current && (current.kind.endsWith("affair") || s.age - current.at < 3)) return s;
  if (drama.issue) return { ...s, lifeSystems: withDrama(s, { issue: undefined, lastAt: s.age }) };
  if (drama.lastAt !== undefined && s.age - drama.lastAt < 3) return s;

  const roll = familyRoll(s.seed, s.age, "family-drama");
  const scene = Math.floor(familyRoll(s.seed, s.age, "family-drama-scene") * household.length);
  const partner = family.partner;
  if (partner && !s.deceased[partner] && family.relationship && s.age - family.relationship.startedAt >= 2) {
    const affairChance = family.stage === "dating" ? 0 : .012 + Math.max(0, 60 - family.bond) * .0004;
    if (roll < affairChance) return openIssue(s, { kind: "their-affair", partner, at: s.age, scene }, 25);
    const partnerCity = s.lifeSystems.contacts?.lives[partner]?.city;
    const distant = partnerCity !== undefined && partnerCity !== s.city;
    if (roll < affairChance + (distant ? .08 : .045) + Math.max(0, 56 - family.bond) * .001) {
      return openIssue(s, { kind: distant ? "distance" : "household", partner, at: s.age, scene }, 8);
    }
  }
  if (roll >= .094 || roll < .06) return s;
  const adultRelatives = (["kin-mother", "kin-father"] as const).filter(id =>
    !s.deceased[id] && isKnownPerson(s, id));
  const relative = adultRelatives[scene % adultRelatives.length];
  return relative ? openIssue(s, { kind: "relative", relative, at: s.age, scene }, 0) : s;
}

const committedPartner = (s: GameState) => {
  const { partner, stage } = s.lifeSystems.family;
  return s.lifeSystems.familyDrama && partner && stage !== "dating" && !s.deceased[partner]
    && (personAge(s, partner) ?? 0) >= 18 ? partner : null;
};

function repair(s: GameState, gain: number): LifeSystems {
  const drama = s.lifeSystems.familyDrama!;
  const family = s.lifeSystems.family;
  const bond = Math.min(100, family.bond + gain);
  const affair = drama.issue?.kind.endsWith("affair");
  return { ...s.lifeSystems, family: { ...family, bond },
    familyDrama: { ...drama, issue: affair && bond < 65 ? drama.issue : undefined, lastAt: s.age } };
}

const empty = t("", "");
export const familyDramaActivities: LifeActivityDefinition[] = [
  {
    id: "family.affair", category: "family", minAge: 18, confirm: true,
    label: t("Тайна среща", "Go on a secret date"),
    description: t("Уговори среща с друг пълнолетен човек зад гърба на партньора си.", "Arrange a date with another adult behind your partner’s back."),
    result: t("Срещнахте се далеч от квартала. В края на вечерта се целунахте.", "You met across town. At the end of the evening, you kissed."),
    visible: s => Boolean(committedPartner(s)),
    requires: s => availableIssue(s) ? t("Има недовършен разговор в семейството.", "There’s already an unresolved family issue.") : null,
    update: s => withDrama(s, { issue: { kind: "your-affair", partner: committedPartner(s)!,
      at: s.age, scene: 0, secret: true }, lastAt: s.age }),
  }, {
    id: "family.drama-confess", category: "family", minAge: 18, confirm: true,
    label: t("Признай за срещата", "Tell your partner about the date"),
    description: t("Разкажи какво се случи, преди да го научи от друг.", "Tell them what happened before they hear it from someone else."),
    result: t("Разказа за срещата. Разговорът още не е приключил.", "You told them about the date. There’s still more to talk through."),
    stats: { joy: -3 },
    visible: s => { const issue = availableIssue(s); return issue?.kind === "your-affair" && Boolean(issue.secret); },
    update: s => {
      const current = availableIssue(s);
      if (current?.kind !== "your-affair") return s.lifeSystems;
      const systems = withDrama(s, { issue: { ...current, at: s.age, secret: undefined }, lastAt: s.age });
      return { ...systems, family: { ...systems.family, bond: Math.max(0, systems.family.bond - 18) } };
    },
  },
  ...(["talk", "counselling"] as const).map((id): LifeActivityDefinition => ({
    id: "family.drama-" + id, category: "family", minAge: 18, beforeChoice: true, exclusive: "family-drama-response",
    label: id === "talk" ? t("Поговорете насаме", "Talk it through") : t("Потърсете семеен консултант", "See a relationship counsellor"),
    description: id === "talk" ? t("Изслушайте се и уговорете какво да се промени.", "Hear each other out and agree on a change you can both stick to.")
      : t("Уговорете среща със семеен консултант.", "Book a session with a relationship counsellor."),
    cost: id === "counselling" ? 6500 : 0, result: empty,
    visible: s => familyDramaPrompt(s)?.ids.includes("family.drama-" + id) === true,
    resolve: s => {
      const systems = repair(s, id === "talk" ? 8 : 18);
      return { lifeSystems: systems, result: systems.familyDrama?.issue
        ? t("Разговорът помогна. Ще ви трябва още време, за да си върнете доверието.", "The conversation helped. Rebuilding trust will take more time.")
        : t("Изслушахте се и си уговорихте една конкретна промяна. Напрежението намаля.", "You heard each other out and agreed on one concrete change. The tension eased."),
      stats: { joy: 3 } };
    },
  })),
  ...(["compromise", "boundary"] as const).map((id): LifeActivityDefinition => ({
    id: "family.drama-" + id, category: "family", minAge: 18, beforeChoice: true,
    label: id === "compromise" ? t("Намери компромис", "Find a compromise") : t("Постави граница", "Set a boundary"),
    description: id === "compromise" ? t("Предложи решение, удобно и за двама ви.", "Offer a compromise that makes room for both of you.")
      : t("Кажи спокойно какво искаш да се промени.", "Explain calmly what you need to change."),
    result: id === "compromise"
      ? t("Обещахте да се чуете през седмицата. Този път уговорката е удобна и за двама ви.", "You agreed to check in during the week. This time the arrangement suits both of you.")
      : t("Каза какво те е засегнало и даде на разговора време да отлежи.", "You explained what hurt and gave the conversation some space."),
    stats: id === "compromise" ? { joy: 2 } : { joy: 4 },
    visible: s => familyDramaPrompt(s)?.ids.includes("family.drama-" + id) === true,
    update: s => {
      const issue = availableIssue(s);
      const systems = withDrama(s, { issue: undefined, lastAt: s.age });
      return issue?.kind === "relative"
        ? { ...changeKinBond(s, issue.relative, id === "compromise" ? 6 : -2), familyDrama: systems.familyDrama }
        : systems;
    },
  })),
];
