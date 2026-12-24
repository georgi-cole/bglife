import type { Contract, EmploymentState } from "./employment.ts";
import type { Text } from "./engine.ts";
import { pathText as t, type Job } from "./pathCatalog.ts";
import { workTrack, type TrackId } from "./workplaceContent.ts";

export type WorkGrowth = { route: "specialist" | "mentor"; level: 1 | 2; startedAt: number };

type GrowthTrack = { sample: Text; specialist: Text; advanced: Text; mentor: Text; lead: Text };
const growthTracks = {
  qa: {
    sample: t("доклад за дефект без фирмени данни", "a bug report using sample data"),
    specialist: t("Поеми проверките преди пускане", "Own the release checks"),
    advanced: t("Поеми решението за спиране на версия", "Own the release sign-off"),
    mentor: t("Въведи новите тестери в екипа", "Onboard new testers"),
    lead: t("Води прегледа на тестовете с екипа", "Lead the team’s test reviews"),
  },
  software: {
    sample: t("малка демонстрация с публични данни", "a small demo using public data"),
    specialist: t("Поеми поддръжката на собствен модул", "Take responsibility for a module"),
    advanced: t("Ръководи прехвърлянето към новата версия", "Lead a migration to the new version"),
    mentor: t("Води прегледите на кода с младшите колеги", "Run code reviews with junior colleagues"),
    lead: t("Поеми обучението на новия екип", "Take charge of training the new team"),
  },
  health: {
    sample: t("шаблон за предаване на смяна без пациентски данни", "a handover template with no patient information"),
    specialist: t("Поеми проверката при предаване на смяна", "Take charge of shift handover checks"),
    advanced: t("Обнови правилата за предаване между звената", "Coordinate handovers between units"),
    mentor: t("Помогни на новите колеги да влязат в графика", "Introduce new staff to the rotation"),
    lead: t("Организирай обучението за смени между звената", "Organise cross-unit shift training"),
  },
  retail: {
    sample: t("примерен план за наличностите", "a sample stock plan"),
    specialist: t("Поеми зареждането преди празниците", "Plan stock for the holidays"),
    advanced: t("Договори резервни доставки за натоварените дни", "Arrange backup deliveries for peak days"),
    mentor: t("Обучи новите колеги за натоварената смяна", "Train newcomers for the busiest shift"),
    lead: t("Обучи бригадирите да разпределят опашката", "Coach shift leads on managing the queue"),
  },
  hospitality: {
    sample: t("примерен план за групова резервация", "a sample group booking plan"),
    specialist: t("Поеми резервациите за голямата група", "Handle bookings for a large group"),
    advanced: t("Съгласувай груповите резервации с друг хотел", "Coordinate group bookings with another hotel"),
    mentor: t("Покажи на новите колеги как да посрещат групи", "Show newcomers how to welcome groups"),
    lead: t("Води обучението преди натоварения сезон", "Lead training before the busy season"),
  },
  cafe: {
    sample: t("примерна подготовка за сутрешната смяна", "a sample morning prep sheet"),
    specialist: t("Поеми подготовката за сутрешния наплив", "Own prep for the morning rush"),
    advanced: t("Съгласувай поръчките за празничната седмица", "Coordinate orders for the holiday week"),
    mentor: t("Обучи нов колега за работа на бара", "Train a newcomer behind the counter"),
    lead: t("Води подготовката на целия екип за сезона", "Train the whole team for the new season"),
  },
  service: {
    sample: t("пример за решен клиентски казус без лични данни", "an anonymised example of a resolved support case"),
    specialist: t("Поеми сложните клиентски случаи", "Own difficult customer cases"),
    advanced: t("Поеми връзката с екипа, който отстранява повтарящите се проблеми", "Coordinate fixes for recurring problems"),
    mentor: t("Обучи новите колеги как да приемат сигнал", "Coach new staff on taking support requests"),
    lead: t("Води разборите на трудни случаи", "Lead reviews of difficult support cases"),
  },
  logistics: {
    sample: t("примерен план за товарене", "a sample loading plan"),
    specialist: t("Поеми графика за товарене", "Take charge of the loading schedule"),
    advanced: t("Подготви резервен маршрут при закъснение", "Own the backup route for delays"),
    mentor: t("Покажи на новия екип как се проверява товар", "Train the new crew on load checks"),
    lead: t("Води обученията за предаване на товари", "Lead training on freight handovers"),
  },
  craft: {
    sample: t("снимки на изработка с разрешение на клиента", "photos of a piece with the client’s permission"),
    specialist: t("Подпиши първата самостоятелна поръчка", "Put your name on an independent commission"),
    advanced: t("Поеми голямата частна поръчка", "Take the large private commission"),
    mentor: t("Вземи чирак и разделете поръчката", "Take on an apprentice and share the order"),
    lead: t("Възстанови вещ от читалището с чираците", "Restore a chitalishte piece with the apprentices"),
  },
  industry: {
    sample: t("примерен протокол за проверка на партида", "a sample batch inspection sheet"),
    specialist: t("Поеми проверката на първата партида", "Own the first batch inspection"),
    advanced: t("Съгласувай проверките между смените", "Coordinate inspections across shifts"),
    mentor: t("Покажи на новите колеги как се сверява партида", "Train newcomers on checking a batch"),
    lead: t("Води практическите проверки с новите бригади", "Lead hands-on checks with new crews"),
  },
  culture: {
    sample: t("публичен откъс от програма за посетители", "a public excerpt from a visitor programme"),
    specialist: t("Поеми изготвянето на местната програма", "Put together the local programme"),
    advanced: t("Уговори гостуваща програма в друг град", "Arrange a touring programme"),
    mentor: t("Въведи доброволци в работата с посетители", "Train volunteers to welcome visitors"),
    lead: t("Подготви доброволците да водят собствени събития", "Coach volunteers to run their own events"),
  },
  office: {
    sample: t("примерен отчет с измислени данни", "a practice report using fictional data"),
    specialist: t("Поеми проверката на месечния отчет", "Own the monthly report review"),
    advanced: t("Обедини отчетите на два отдела", "Coordinate reporting across two departments"),
    mentor: t("Помогни на новите колеги с първия им отчет", "Guide newcomers through their first report"),
    lead: t("Води въвеждането по новите правила", "Lead training on the new procedures"),
  },
} satisfies Record<TrackId, GrowthTrack>;

export const workGrowthFor = (track: TrackId): GrowthTrack => growthTracks[track];

export function workGrowthTitle(growth: WorkGrowth): Text {
  if (growth.route === "mentor") return growth.level === 1 ? t("Наставничество", "Mentoring") : t("Ръководство на обучението", "Training lead");
  return growth.level === 1 ? t("Самостоятелна работа", "Independent assignments") : t("Водеща специализация", "Lead specialist");
}

const promotedTitles: Partial<Record<string, Text>> = {
  "tryavna-workshop": t("Дърворезба при Стефан", "Woodcarving at Stefan’s workshop"),
  "sofia-qa": t("Софтуерно тестване", "Software testing"),
  "sofia-developer": t("Разработка на софтуер", "Software development"),
  "sofia-finance": t("Финансов анализ", "Financial analysis"),
};

export function workplaceTitle(job: Job, contract: Contract): Text {
  const growth = contract.workplace?.growth;
  const longRole = contract.workplace?.longRole;
  if (!growth && !longRole) return contract.inheritedTitle ?? job.title;
  const base = promotedTitles[job.id] ?? contract.inheritedTitle ?? job.title;
  const level = longRole === "lead" ? t("Координация на екипа", "Team coordination")
    : longRole === "mentor" ? t("Обучение на екипа", "Team training") : workGrowthTitle(growth!);
  return t(base.bg + " · " + level.bg, base.en + " · " + level.en);
}

export function hasWorkSample(work: EmploymentState, job: Job): boolean {
  return Boolean(work.samples?.[workTrack(job).id]);
}
