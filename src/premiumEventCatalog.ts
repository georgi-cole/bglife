import type { GameState, Text } from "./engine.ts";
import type { StatDelta } from "./lifeStats.ts";
import { gameplayPacks, type GameplayPack } from "./premiumModel.ts";
import { agendaText as t } from "./premiumAgenda.ts";

type ChoiceEffect = { cashDelta?: number; statsDelta?: StatDelta; outcome: Text };
export type AuthoredEvent = {
  id: string;
  pack: GameplayPack;
  title: Text;
  cause: Text;
  detail: Text;
  opensAt: number;
  closesAt: number;
  repeatGroup: string;
  repeatAfter: number;
  requires?: readonly GameplayPack[];
  fallback: Text;
  choices: readonly { id: string; label: Text; effects: ChoiceEffect }[];
};

export const familyOriginEvents = {
  studio: {
    id: "vip.studio.first-order", pack: "vip", title: t("Поръчка от ателието", "A studio commission"),
    cause: t("Работил си в ателието като тийнейджър.", "You helped the studio as a teenager."),
    detail: t("Платена поръчка съвпада с възможност за обучение.", "A paid commission clashes with a training opportunity."),
    opensAt: 19, closesAt: 21, repeatGroup: "vip-origin", repeatAfter: 5,
    fallback: t("Поръчката отиде при друг майстор.", "The commission went to another craftsperson."),
    choices: [
      { id: "accept", label: t("Приеми поръчката", "Accept the commission"), effects: { cashDelta: 36_000, statsDelta: { joy: -2 },
        outcome: t("Предаде поръчката навреме и спечели клиент за ателието.", "You delivered on time and earned a client for the studio.") } },
      { id: "decline", label: t("Избери обучението", "Choose the training"), effects: { statsDelta: { brains: 4 },
        outcome: t("Използва свободното време да завършиш обучението.", "You used the time to finish your training.") } },
    ],
  },
  relocation: {
    id: "vip.relocation.visit", pack: "vip", title: t("Място при роднините", "A place with relatives"),
    cause: t("Запази връзка с роднините в другия град.", "You kept in touch with relatives in another town."),
    detail: t("Канят те на гости, ако помогнеш с преместване.", "Relatives invite you to visit if you help them move."),
    opensAt: 19, closesAt: 21, repeatGroup: "vip-origin", repeatAfter: 5,
    fallback: t("Роднините намериха помощ другаде.", "Your relatives found help elsewhere."),
    choices: [
      { id: "accept", label: t("Помогни на място", "Go and help"), effects: { cashDelta: -4_500, statsDelta: { joy: 6, influence: 2 },
        outcome: t("Пътуването струва пари и ви сближи.", "The trip cost money and brought you closer to your relatives.") } },
      { id: "decline", label: t("Организирай помощ от разстояние", "Arrange help remotely"), effects: { statsDelta: { influence: 3 },
        outcome: t("Намери кой да помогне и запази времето си за работа.", "You found someone to help and kept your time for work.") } },
    ],
  },
  sports: {
    id: "vip.sports.mentor", pack: "vip", title: t("Място в местния клуб", "A place at your local club"),
    cause: t("Клубът те помни от семейните тренировки.", "The club remembers your family training sessions."),
    detail: t("Канят те да водиш младежка група. Съботите ще са заети.", "They ask you to coach a youth group on Saturdays."),
    opensAt: 19, closesAt: 21, repeatGroup: "vip-origin", repeatAfter: 5,
    fallback: t("Клубът намери друг помощник.", "The club found another coach."),
    choices: [
      { id: "accept", label: t("Стани помощник-треньор", "Become an assistant coach"), effects: { cashDelta: 18_000, statsDelta: { health: 4 },
        outcome: t("Подготви първата си група и получи клубен хонорар.", "You trained your first group and received a club fee.") } },
      { id: "decline", label: t("Остани доброволец", "Stay a volunteer"), effects: { statsDelta: { joy: 4 },
        outcome: t("Запази връзката с отбора и тренираш по свое време.", "You stayed with the team and train on your own schedule.") } },
    ],
  },
} as const satisfies Record<string, AuthoredEvent>;

const validText = (line: Text) => typeof line?.bg === "string" && line.bg.trim() && typeof line?.en === "string" && line.en.trim();
const validId = (id: string) => /^[a-z0-9][a-z0-9.-]{0,79}$/u.test(id);

export function validateEventCatalog(catalog: readonly AuthoredEvent[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const item of catalog) {
    if (!validId(item.id) || ids.has(item.id)) errors.push(item.id + ": invalid or duplicate event ID");
    ids.add(item.id);
    if (![item.title, item.cause, item.detail, item.fallback].every(validText)) errors.push(item.id + ": missing translation");
    if (!Number.isInteger(item.opensAt) || !Number.isInteger(item.closesAt) || item.opensAt < 0 || item.closesAt < item.opensAt)
      errors.push(item.id + ": unreachable age range");
    if (!validId(item.repeatGroup) || !Number.isInteger(item.repeatAfter) || item.repeatAfter < 1)
      errors.push(item.id + ": missing repeat cooldown");
    if (item.requires?.some(pack => pack === item.pack || !gameplayPacks.includes(pack)))
      errors.push(item.id + ": invalid dependency");
    if (item.choices.length < 2 || new Set(item.choices.map(choice => choice.id)).size !== item.choices.length)
      errors.push(item.id + ": missing or duplicate branch");
    for (const choice of item.choices) {
      if (!validId(choice.id) || !validText(choice.label) || !validText(choice.effects.outcome))
        errors.push(item.id + "." + choice.id + ": invalid ID or missing translation");
      if (!choice.effects.cashDelta && !Object.values(choice.effects.statsDelta ?? {}).some(Boolean))
        errors.push(item.id + "." + choice.id + ": branch has no state consequence");
    }
  }
  return errors;
}

export function canEnterAuthoredEvent(life: GameState, event: AuthoredEvent, accepted: boolean): boolean {
  return !life.finished && !accepted && life.age >= event.opensAt && life.age <= event.closesAt;
}
