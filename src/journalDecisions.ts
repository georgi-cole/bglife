import { cities, inCityBg } from "./cities.ts";
import { weddingInvitation } from "./contactLives.ts";
import { personName } from "./peopleIdentity.ts";
import { getLifeActivityDefinition, lifeActivityOption } from "./lifeActivities.ts";
import { separationOutcome } from "./separation.ts";
import { familyDramaPrompt } from "./familyDrama.ts";
import { weddingActivities } from "./peopleActivities.ts";
import { cityEventDate } from "./cityLife.ts";
import { cityWeatherLabels } from "./cityLifeModel.ts";
import { guestSceneLabel } from "./guestEvents.ts";
import { openChildhoodMoment } from "./childhoodEvents.ts";
import { hasCourtDecision, inCustody } from "./justiceState.ts";
import { politicalOfficeDecision } from "./politicalOffice.ts";
import { getSpecialDecision, type CareerDecision } from "./specialCareers.ts";
import { getWorkDecision } from "./workplace.ts";
import { getChoices, getCityOpportunity, getScene, hasPendingStoryDecision, type GameState, type Option, type Text } from "./engine.ts";
import { moduleText } from "./content/modules.ts";
import { progressionActivities, progressionPrompts } from "./lifeProgression.ts";

type DecisionOption = Pick<Option, "id" | "label" | "effect">;

export type JournalDecision = {
  id: string;
  key: string;
  kind: "story" | "city" | "wedding" | "family" | "childhood" | "work" | "content";
  title: Text;
  body: Text;
  date?: Text;
  context?: Text;
  options: { option: DecisionOption; blocked: boolean; blockedReason?: Text }[];
};

export function storyDecision(life: GameState): JournalDecision | null {
  if (!hasPendingStoryDecision(life) || life.lifeSystems.reproduction.naming) return null;
  const scene = getScene(life);
  return scene && {
    id: scene.id, key: [life.seed, life.age, scene.id].join("-"),
    kind: "story", title: moduleText("chapter-stories", `${scene.id}.title`, scene.title),
    body: moduleText("chapter-stories", `${scene.id}.body`, scene.body),
    options: getChoices(life).map(option => ({ blocked: false, option: {
      ...option, label: moduleText("chapter-stories", `${scene.id}.${option.id}.label`, option.label),
    } })),
  };
}

export function cityDecision(life: GameState): JournalDecision | null {
  const opportunity = getCityOpportunity(life);
  if (!opportunity) return null;
  const { entry, options } = opportunity;
  const roll = entry.cityEvent;
  const editorial = roll && roll.id !== "day-trip";
  const weather = roll?.id === "day-trip" && roll.weather !== "clear" ? cityWeatherLabels[roll.weather] : undefined;
  const copy = (key: string, fallback: Text) => moduleText("city-situations", `${entry.city}.${key}`,
    moduleText("shared-situations", key, fallback));
  return {
    id: entry.id, key: [life.seed, life.age, entry.id].join("-"),
    kind: entry.id.startsWith("remote-content.") ? "content" : "city",
    title: editorial ? copy(`${roll.id}.title`, entry.title) : entry.title,
    body: editorial ? copy(`${roll.id}.body`, entry.text) : entry.text,
    options: options.map(({ option, ...row }) => ({ ...row, option: editorial ? {
      ...option, label: copy(`${roll.id}.${option.id.slice(entry.id.length + 1)}.label`, option.label),
    } : option, ...(row.blocked && { blockedReason: {
      bg: "Нямаш достатъчно средства.", en: "You don’t have enough money.",
    } }) })),
    date: roll && cityEventDate(roll),
    context: roll?.id.startsWith("guest-") ? guestSceneLabel : weather,
  };
}

export function familyDecision(life: GameState): JournalDecision | null {
  const prompt = familyDramaPrompt(life);
  if (!prompt || life.skippedDecisions.includes(prompt.id)) return null;
  const options = prompt.ids.flatMap(id => {
    const definition = getLifeActivityDefinition(id);
    if (!definition || definition.visible?.(life) === false) return [];
    const action = lifeActivityOption(life, definition);
    return [{ option: { id, label: action.label, effect: { cash: action.cashDelta } },
      blocked: Boolean(action.blocked), blockedReason: action.blocked ?? undefined }];
  });
  return options.some(option => !option.blocked) ? {
    id: prompt.id, key: [life.seed, life.age, prompt.id].join("-"), kind: "family",
    title: prompt.title, body: prompt.ids.includes("family.divorce") ? separationOutcome(life, prompt.body, true) : prompt.body, options,
  } : null;
}

export function weddingDecision(life: GameState): JournalDecision | null {
  const wedding = weddingInvitation(life);
  if (!wedding) return null;
  const guestOf = personName(life, wedding.contact);
  const marriage = life.lifeSystems.contacts?.lives[wedding.contact]?.relationship;
  const spouse = marriage && personName(life, marriage.partner);
  const options = weddingActivities(wedding.contact).map(definition => {
    const action = lifeActivityOption(life, definition);
    return { option: { id: action.id, label: action.label, effect: {cash: action.cashDelta} },
      blocked: Boolean(action.blocked), blockedReason: action.blocked ?? undefined };
  });
  if (options.every(option => option.blocked)) return null;
  return {
    id: wedding.id, key: [life.seed, life.age, wedding.id].join("-"), kind: "wedding",
    context: cities[wedding.city].name,
    title: { bg: "Покана за сватба", en: "Wedding invitation" },
    body: { bg: "Покана за сватбата на " + guestOf.bg + (spouse ? " и " + spouse.bg : "") + " " + inCityBg(wedding.city) + ".",
      en: "You were invited to the wedding of " + guestOf.en + (spouse ? " and " + spouse.en : "") + " in " + cities[wedding.city].name.en + "." },
    options,
  };
}

export function childhoodDecision(life: GameState): JournalDecision | null {
  const scene = openChildhoodMoment(life);
  if (!scene) return null;
  const { entry, choices } = scene;
  return {
    id: entry.id, key: [life.seed, life.age, entry.id].join("-"), kind: "childhood",
    title: moduleText("childhood-decisions", `${entry.id}.title`, entry.title),
    body: moduleText("childhood-decisions", `${entry.id}.body`, entry.text), context: cities[entry.city].name,
    options: choices.map(option => ({ blocked: false, option: {
      ...option, label: moduleText("childhood-decisions", `${option.id}.label`, option.label),
    } })),
  };
}

const emptyPrompt = { workDecision: null, decision: null, explicit: false } as const;

export function journalPrompt(life: GameState, explicitKey: string | null = null): {
  workDecision: CareerDecision | null;
  decision: JournalDecision | null;
  explicit: boolean;
} {
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  if (life.finished || naming || notice || hasCourtDecision(life) || inCustody(life)) return emptyPrompt;

  const story = !pregnancy?.gestation ? storyDecision(life) : null;
  if (story) return { ...emptyPrompt, decision: story };
  const workDecision = politicalOfficeDecision(life) ?? getWorkDecision(life) ?? getSpecialDecision(life);
  if (workDecision) return { ...emptyPrompt, workDecision };

  const childhood = childhoodDecision(life);
  const family = pregnancy?.gestation ? null : familyDecision(life);
  const selected = explicitKey && [cityDecision(life), weddingDecision(life), childhood, family]
    .find(item => item?.key === explicitKey && !(childhood && item.kind === "content"));
  if (selected) return { ...emptyPrompt, decision: selected, explicit: true };
  if (childhood) return { ...emptyPrompt, decision: childhood };

  const alreadyResponded = family?.options.some(({ option }) => life.usedActions.includes(option.id));
  const birthdayFamilyEvent = family && life.history.some(entry =>
    entry.kind === "event" && entry.age === life.age && entry.id === family.id);
  const respondedToWork = birthdayFamilyEvent && life.commands.some(command =>
    command.age === life.age && command.kind === "path" && command.id.includes(".event."));
  const activeFamily = alreadyResponded || respondedToWork ? null : family;
  if (activeFamily || pregnancy?.gestation) return { ...emptyPrompt, decision: activeFamily };
  const prompt = progressionPrompts(life).find(row => !life.skippedDecisions.includes(row.id));
  if (!prompt) return emptyPrompt;
  const definitions = progressionActivities(life);
  const options = prompt.choices.flatMap(id => {
    const definition = definitions.find(row => row.id === id);
    if (!definition) return [];
    const action = lifeActivityOption(life, definition);
    return [{ option: { id, label: action.label, effect: { cash: action.cashDelta } },
      blocked: Boolean(action.blocked), blockedReason: action.blocked ?? undefined }];
  });
  return options.some(row => !row.blocked)
    ? { ...emptyPrompt, decision: { ...prompt, kind: "family", key: [life.seed, life.age, prompt.id].join("-"), options } }
    : emptyPrompt;
}

export function shownDecisionCash(option: DecisionOption, language: keyof Text): number {
  return option.label[language].includes("€") ? 0 : option.effect?.cash ?? 0;
}

export function careerJournalDecision(decision: CareerDecision): JournalDecision {
  return {
    id: decision.key, key: decision.key, kind: "work", title: decision.title, body: decision.situation,
    context: decision.employer, options: decision.choices.map(option => ({ option, blocked: false })),
  };
}
