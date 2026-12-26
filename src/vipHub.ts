import type { GameState, Text } from "./engine.ts";
import { justiceRestriction } from "./justiceState.ts";
import { familyOriginEvents } from "./premiumEventCatalog.ts";
import { premiumDisplayView } from "./premiumGameplay.ts";
import { forkLifeAtBirthday, forkLifeAtCheckpoint, type VipDecisionCheckpoint, type VipSlot } from "./premiumLives.ts";
import type { Session } from "./sessionCodec.ts";
import { hasPendingStoryDecision } from "./story.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export const vipSections = {
  lives: t("Животи", "Lives"), family: t("Семейство", "Family"), style: t("Оформление", "Style"),
};
export type VipSection = keyof typeof vipSections;
export const vipSectionIds = ["lives", "family", "style"] as const;

export const vipOrigins = {
  studio: t("Растеш сред майстори. По-късно решаваш дали да поемеш поръчка в ателието.",
    "Grow up around craftspeople. Later, choose whether to take a commission at the studio."),
  relocation: t("Редуваш два града и решаваш колко време да отделяш за близките си.",
    "Grow up between two towns and decide how much time to spend with family."),
  sports: t("Тренираш с близките си и избираш дали да се състезаваш с местния клуб.",
    "Train with your family and decide whether to compete with your local club."),
};
export type VipOrigin = keyof typeof vipOrigins;
export function isVipOrigin(id: string): id is VipOrigin { return Object.hasOwn(vipOrigins, id); }

export const vipStyle = {
  "vip.theme": { key: "theme", detail: t("Тъмнолилава тема за Дневника.", "A dark violet palette for the journal.") },
  "vip.frame": { key: "frame", detail: t("Златист кант около портрета ти.", "A gold edge around your portrait.") },
} as const;
export type VipStyle = keyof typeof vipStyle;
export function isVipStyle(id: string): id is VipStyle { return Object.hasOwn(vipStyle, id); }

export const checkpointLabel: Record<VipDecisionCheckpoint["kind"], Text> = {
  ritual: t("Нощен обет", "Midnight oath"), runoff: t("Балотаж", "Election runoff"),
  contract: t("Снимачна оферта", "Casting offer"), "spare-key": t("Резервният ключ", "The spare key"),
};

export type VipBranch = { birthday: number } | { checkpoint: VipDecisionCheckpoint };
export function createVipBranch(session: Session, branch: VipBranch, slot: VipSlot) {
  return "birthday" in branch ? forkLifeAtBirthday(session, branch.birthday, slot)
    : forkLifeAtCheckpoint(session, branch.checkpoint.index, slot);
}

export const vipCopy = {
  headline: t("Три отделни живота. Върни се към важен избор и виж какво би станало.",
    "Three separate lives. Revisit a turning point and see what might have happened."),
  newLife: t("Започни живот", "Start a life"),
  current: t("Текущ живот", "Current life"),
  empty: t("Свободно място", "Empty slot"),
  ended: t("Приключил живот", "Finished life"),
  continue: t("Към дневника", "Open journal"),
  epilogue: t("Към епилога", "Open epilogue"),
  archive: t("В албума", "Move to album"),
  archiveDetail: t("Дневникът ще остане в албума и мястото ще се освободи.", "The journal will stay in your album and the slot will become available."),
  archived: t("Дневникът е преместен в албума.", "The journal moved to the album."),
  branch: t("Ами ако?", "What if?"),
  branchDetail: t("Избери минал рожден ден или решение и продължи в нов запис.",
    "Choose a past birthday or decision and continue in a new save."),
  branchFull: t("Освободи място, като преместиш запис в албума.", "Move a journal to the album to free a slot."),
  branchTooEarly: t("Първият рожден ден ще отвори възможност за разклонение.", "A branch becomes available after the first birthday."),
  branchCopy: t("Ще продължиш от избрания момент в нов запис. Текущият ти живот остава достъпен.",
    "You’ll continue from the chosen moment in a new slot. Your current life will still be available."),
  branchSave: t("Създай разклонение", "Create branch"),
  branchSlot: t("Място за новия запис", "Slot for the new journal"),
  earlierBirthdays: t("Предишни рождени дни", "Previous birthdays"),
  earlierDecisions: t("Важни решения", "Turning points"),
  family: t("Семейно начало", "Family background"),
  familyIntro: t("Избери до седмия рожден ден. Историята ще се развива заедно с героя ти.",
    "Choose before the seventh birthday. The story will develop as your character grows."),
  familyLate: t("Семейно начало се избира преди седмия рожден ден.", "A family background is chosen before the seventh birthday."),
  familyDecision: t("Семеен избор", "Family decision"),
  style: t("Дневник и портрет", "Journal and portrait"),
  changed: t("Настройката е приложена.", "Appearance updated."),
  unavailable: t("Действието вече не е достъпно.", "This action is no longer available."),
};

export function vipOptions(life: GameState) {
  const { actions, facts } = premiumDisplayView(life, "vip");
  const origin = life.premium?.vip?.origin;
  const family = actions.filter(action => !isVipStyle(action.id));
  const event = origin && family.some(action => action.id.startsWith(familyOriginEvents[origin].id + "."))
    ? familyOriginEvents[origin] : undefined;
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  const blocked = life.finished ? vipCopy.ended : life.lifespanStart === null ? t("Достъпно в нов живот.", "Available in a new life.")
    : justiceRestriction(life) ?? (hasPendingStoryDecision(life) || naming || notice || pregnancy?.gestation
      ? t("Първо довърши текущото събитие в Дневника.", "Finish the current journal event first.") : undefined);
  return { family, event, origin, originLabel: origin ? facts[0] : undefined, blocked,
    style: actions.filter(action => isVipStyle(action.id)) };
}
