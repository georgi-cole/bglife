import type { Text } from "./engine.ts";
import { type Charge, type Counsel, type Offence, type Ruling } from "./justiceState.ts";
import { pathMoney as euros, pathText as t } from "./pathCatalog.ts";

type OffenceRule = {
  title: Text;
  detail: Text;
  minAge: number;
  immediate: number;
  followUp: number;
  proceeds: number;
  fine: number;
  years: number;
};

export const offenceRules: Record<Offence, OffenceRule> = {
  shoplift: {
    title: t("Дребна кражба", "Shoplifting"),
    detail: t("Дребна стока от местен магазин. Собственикът може да подаде сигнал.", "A small item from a local shop. The owner might report it."),
    minAge: 14, immediate: .34, followUp: .30, proceeds: euros(40), fine: euros(200), years: 1,
  },
  theft: {
    title: t("Кражба", "Theft"),
    detail: t("Посегателство срещу чужда собственост. Рискът е по-сериозно дело.", "Steal someone’s property and risk a more serious case."),
    minAge: 14, immediate: .42, followUp: .46, proceeds: euros(450), fine: euros(650), years: 2,
  },
  fraud: {
    title: t("Измама", "Fraud"),
    detail: t("Нечестна сделка срещу пари. Оплакване може да доведе до разследване и обезщетение.", "A dishonest deal for money. A complaint could lead to investigation and restitution."),
    minAge: 16, immediate: .28, followUp: .62, proceeds: euros(1200), fine: euros(1500), years: 3,
  },
  murder: {
    title: t("Убийство", "Murder"),
    detail: t("Избери персонаж. Последиците могат да включват смърт, загуба на близък и дълга присъда.", "Choose a fictional character. The outcome can include a death, loss of a loved one and a long sentence."),
    minAge: 18, immediate: .52, followUp: .84, proceeds: 0, fine: 0, years: 11,
  },
  bribery: {
    title: t("Подкуп", "Bribery"),
    detail: t("Предложението за подкуп може да стане част от дело.", "A bribe offer can lead to criminal charges."),
    minAge: 18, immediate: 1, followUp: .85, proceeds: 0, fine: euros(850), years: 2,
  },
  "office-corruption": {
    title: t("Корупция при обществена поръчка", "Public procurement corruption"),
    detail: t("Разследване за нагласена обществена поръчка.", "An investigation into a rigged public contract."),
    minAge: 18, immediate: 1, followUp: .88, proceeds: 0, fine: euros(2200), years: 4,
  },
};

export const counselRules: Record<Counsel, { label: Text; detail: Text; cost: number; skill: number }> = {
  appointed: {
    label: t("Служебен защитник", "Appointed counsel"),
    detail: t("Съдът назначава защитник. В играта няма предварителен хонорар.", "The court appoints counsel. There is no upfront fee in the game."),
    cost: 0, skill: .03,
  },
  local: {
    label: t("Наеми адвокат", "Hire a lawyer"),
    detail: t("Адвокатът подготвя възражения по обвинението.", "The lawyer prepares challenges to the prosecution’s case."),
    cost: euros(450), skill: .12,
  },
  specialist: {
    label: t("Наеми наказателен адвокат", "Hire a criminal defense specialist"),
    detail: t("Опитен защитник с повече време за преглед на делото.", "Experienced counsel with more time to review the case."),
    cost: euros(1400), skill: .20,
  },
};

export function chargeTitle(charge: Pick<Charge, "offence" | "attempted" | "bribery">): Text {
  const title = charge.attempted ? t("Опит за убийство", "Attempted murder") : offenceRules[charge.offence].title;
  return charge.bribery ? t(title.bg + " и подкуп", title.en + " and bribery") : title;
}

export function yearsText(years: number): Text {
  return t(years + " г.", years === 1 ? "1 year" : years + " years");
}

export function sentenceText(ruling: Ruling, youth: boolean): Text {
  switch (ruling.kind) {
    case "acquittal": return t("Оправдателна присъда", "Acquittal");
    case "youth-measure": return t("Възпитателна мярка", "Juvenile diversion");
    case "fine": return t("Глоба", "Fine");
    case "probation": return t("Пробация · " + yearsText(ruling.years).bg, "Probation · " + yearsText(ruling.years).en);
    case "custody": return t(yearsText(ruling.years).bg + (youth ? " в поправителен дом" : " затвор"),
      yearsText(ruling.years).en + (youth ? " in juvenile detention" : " in prison"));
    case "suspended": return t("Условна присъда · " + yearsText(ruling.years).bg + ", изпитателен срок " + yearsText(ruling.term).bg,
      "Suspended sentence · " + yearsText(ruling.years).en + ", " + yearsText(ruling.term).en + " of supervision");
  }
}

export const sentenceFine = (ruling: Ruling) => "fine" in ruling ? ruling.fine : 0;
