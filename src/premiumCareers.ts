import type { GameState, Text } from "./engine.ts";
import { justiceRestriction } from "./justiceState.ts";
import { onMaternityLeave } from "./maternity.ts";
import { creatorReach } from "./premiumCreator.ts";
import { premiumAgenda, premiumDisplayView } from "./premiumGameplay.ts";
import { isAgendaUrgent } from "./premiumAgenda.ts";
import { activePoliticalOffice } from "./premiumPolitics.ts";
import type { PremiumAction, PremiumProduct } from "./premiumModel.ts";
import { politicalActionSections } from "./politicalConnections.ts";
import { hasPendingStoryDecision } from "./story.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export const premiumCareerIds = ["creator", "actor", "politics", "writer"] as const;
export type PremiumCareerId = typeof premiumCareerIds[number];
export type PremiumCareerAction = { pack: PremiumCareerId; id: string };
export function isPremiumCareer(id: unknown): id is PremiumCareerId {
  return premiumCareerIds.some(pack => pack === id);
}

export const premiumCareers = {
  creator: { title: t("Инфлуенсър", "Influencer"), workspace: t("Канал и партньорства", "Channel and partnerships"),
    intro: t("Публикации, публика и договори за съдържание.", "Posts, audiences and content deals."), accent: "#b1d6b2" },
  actor: { title: t("Актьор", "Actor"), workspace: t("Кастинги и продукции", "Casting and productions"),
    intro: t("Роли за сцена, екран и дублаж.", "Roles on stage, on screen and behind the mic."), accent: "#edba9e" },
  politics: { title: t("Политик", "Politician"), workspace: t("Кампания и мандат", "Campaign and public office"),
    intro: t("Избори, гласувания и работа по време на мандат.", "Elections, votes and work in public office."), accent: "#b4cbe9" },
  writer: { title: t("Писател", "Writer"), workspace: t("Ръкописи и издатели", "Manuscripts and publishers"),
    intro: t("Пиши, издавай и договаряй авторски права.", "Write, publish and negotiate literary rights."), accent: "#edcd91" },
} as const;

export function premiumWork(life: GameState, owned: readonly PremiumProduct[]) {
  if (life.finished || onMaternityLeave(life)) return [];
  const p = life.premium;
  const active = {
    creator: p?.creator,
    actor: p?.actor?.contract,
    politics: p?.politics?.mandate ?? p?.politics?.executive ?? p?.politics?.officeOffer,
    writer: p?.writer?.works.length,
  };
  return premiumCareerIds.filter(pack => owned.includes(pack) && Boolean(active[pack]));
}

function careerSummary(life: GameState, pack: PremiumCareerId): Text | undefined {
  const p = life.premium;
  switch (pack) {
    case "creator": {
      if (!p?.creator) return;
      const count = creatorReach(p.creator);
      return t(count.toLocaleString("bg-BG") + " последователи", count.toLocaleString("en-GB") + " followers");
    }
    case "actor": {
      const actor = p?.actor;
      if (actor?.contract) return actor.contract.title;
      if (actor?.offer) return actor.offer.project.title;
      return actor?.credits.at(-1)?.title;
    }
    case "politics": {
      const office = activePoliticalOffice(life);
      if (office) return office;
      const campaign = p?.politics?.campaign;
      if (campaign) return t("Избори на " + campaign.election + " г.", "Election at age " + campaign.election);
      return;
    }
    case "writer": {
      const works = p?.writer?.works;
      const work = works?.filter(item => item.stage !== "published").at(-1) ?? works?.at(-1);
      if (!work) return;
      return t(work.title, work.title);
    }
  }
}

export function premiumCareerJournal(life: GameState, owned: readonly PremiumProduct[]) {
  if (life.finished || !life.premium || !premiumCareerIds.some(pack => owned.includes(pack))) return [];
  const agenda = premiumAgenda(life);
  return premiumCareerIds.flatMap(pack => {
    if (!owned.includes(pack)) return [];
    const urgent = agenda.find(entry => entry.pack === pack && isAgendaUrgent(entry, life.age));
    const offer = pack === "actor" ? agenda.find(entry => entry.pack === pack && entry.id.startsWith("actor.offer.")) : undefined;
    const entry = urgent ?? offer;
    const title = entry?.title ?? careerSummary(life, pack);
    if (!title) return [];
    return [{
      pack,
      title,
      detail: entry?.heldTitle
        ? t("Първо приключи „" + entry.heldTitle.bg + "“.", "Resolve “" + entry.heldTitle.en + "” first.")
        : entry?.cause,
      action: entry?.action === "reschedule" || entry?.heldBy ? undefined : entry?.action,
      urgent: Boolean(urgent),
    }];
  });
}

type ActionGroup = { key: string; title: Text; actions: PremiumAction[] };
type GroupLabel = Pick<ActionGroup, "key" | "title">;
const preparation = { key: "prep", title: t("Подготовка", "Preparation") };
const production = { key: "production", title: t("Текуща продукция", "Current production") };
const contracts = { key: "contracts", title: t("Оферти и договори", "Offers and contracts") };
const auditions = { key: "auditions", title: t("Кастинги", "Auditions") };
const publishing = { key: "publishing", title: t("Канал и публикации", "Channel and posts") };
const creatorPeople = { key: "people", title: t("Публика и сътрудничества", "Audience and collaborations") };
const creatorDeals = { key: "deals", title: t("Партньорства и приходи", "Partnerships and income") };
const creatorProblems = { key: "problems", title: t("Претенции и отговори", "Claims and responses") };
const newManuscript = { key: "manuscript", title: t("Ново произведение", "New manuscript") };
const civic = { key: "civic", title: t("Гражданска дейност", "Civic activity") };
const campaign = { key: "campaign", title: t("Кандидатура и избори", "Standing for election") };
const publicWork = { key: "office", title: t("Работа по мандата", "Work in office") };
const diplomacy = { key: "diplomacy", title: t("Дипломация", "Diplomacy") };

function actionGroup(life: GameState, pack: PremiumCareerId, action: PremiumAction): GroupLabel {
  const { id } = action;
  switch (pack) {
    case "actor":
      if (/^(rehearse|notes|press|reschedule|negotiate-look|leave|queue\.release)$/u.test(id)) return production;
      if (/^(sign\.|decline|hold\.|permit)/u.test(id)) return contracts;
      if (/^(audition\.|invite\.)/u.test(id)) return auditions;
      return preparation;
    case "creator":
      if (/^(crisis\.|copyright\.|sponsor\.correct)/u.test(id)) return creatorProblems;
      if (/^(sponsor\.|calendar\.campaign|monetize|memberships?\.|ads)/u.test(id)) return creatorDeals;
      if (/^(collab\.|follow\.|community\.|calendar\.meet)/u.test(id)) return creatorPeople;
      return publishing;
    case "politics":
      if (action.section) return { key: action.section, title: politicalActionSections[action.section] };
      if (/^(candidate\.|campaign\.|issue\.|nominate\.|partner\.|runoff\.|canvass$|debate$|fund$|vote$)/u.test(id)) return campaign;
      if (/^diplomacy\./u.test(id)) return diplomacy;
      return life.premium?.politics?.mandate || life.premium?.politics?.executive || life.premium?.politics?.officeOffer ? publicWork : civic;
    case "writer": {
      const work = life.premium?.writer?.works.find(item => item.id === id.split(".")[1]);
      return work ? { key: work.id, title: t(work.title, work.title) } : newManuscript;
    }
  }
}

export function premiumCareerView(life: GameState, pack: PremiumCareerId, atWork = false) {
  const { facts, actions } = premiumDisplayView(life, pack);
  const groups = new Map<string, ActionGroup>();
  for (const action of actions) {
    const label = actionGroup(life, pack, action);
    const group = groups.get(label.key);
    if (group) group.actions.push(action);
    else groups.set(label.key, { ...label, actions: [action] });
  }
  const urgent = premiumCareerJournal(life, [pack]).find(entry => entry.urgent && entry.action);
  const active = urgent?.action && actions.find(action => action.id === urgent.action);
  const project = pack === "writer" ? life.premium?.writer?.works.filter(work => work.stage !== "published").at(-1)?.id : undefined;
  const order = [active ? actionGroup(life, pack, active).key : "", "production", "contracts", "problems", "office", "campaign", project];
  const sorted = [...groups.values()].filter(group => {
    if (!atWork) return true;
    if (pack === "actor") return group.key === "production" || group.key === "contracts";
    if (pack === "writer") return group.key !== "manuscript";
    if (pack === "politics") return group.key !== "campaign";
    return true;
  }).sort((a, b) => {
    const index = (group: ActionGroup) => order.includes(group.key) ? order.indexOf(group.key) : order.length;
    return index(a) - index(b);
  });
  return { facts, summary: careerSummary(life, pack), groups: sorted };
}

export function premiumCareerBlock(life: GameState) {
  if (life.finished) return t("Животът е приключил.", "This life has ended.");
  if (life.lifespanStart === null) return t("Достъпно в нов живот.", "Available in a new life.");
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  return justiceRestriction(life) ?? (hasPendingStoryDecision(life) || naming || notice || pregnancy?.gestation
    ? t("Първо довърши текущото събитие в Дневника.", "Finish the current event in your journal first.") : undefined);
}

export const premiumCareerUnavailable = t("Това действие вече не е достъпно.", "This action is no longer available.");
