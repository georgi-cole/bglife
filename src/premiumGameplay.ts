import { applyStats, statsChange } from "./lifeActivities.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import { wardrobeCollections } from "./premiumWardrobe.ts";
import { applyActor, actorView, closeActor, type ActorState } from "./premiumActor.ts";
import { applyCreator, creatorView, closeCreator, type CreatorState } from "./premiumCreator.ts";
import { applyLooks, looksView, wardrobeBlock, wearWardrobe, type LooksState } from "./premiumLooks.ts";
import { applyPolitics, politicsView, closePolitics, commerceRestricted, type PoliticsState } from "./premiumPolitics.ts";
import { applyRentals, rentalsView, closeRentals, type RentalState } from "./premiumRentals.ts";
import { applyVampire, vampireView, closeVampire, type VampireState } from "./premiumVampire.ts";
import { applyWriter, writerView, closeWriter, type WriterState } from "./premiumWriter.ts";
import type { PremiumProduct, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";

const text = (bg: string, en: string): Text => ({ bg, en });
const restriction = text("Този публичен мандат ограничава новите търговски договори.", "This public office restricts new commercial contracts.");
const origins = {
  studio: text("Семейно ателие", "Family studio"),
  relocation: text("Семейство между два града", "Family between two cities"),
  sports: text("Спортно семейство", "Sporting family"),
};
type Origin = keyof typeof origins;
const familyChoices = {
  studio: [text("Приеми семейна поръчка", "Take a family commission"), text("Довърши учебния си проект", "Finish the school project")],
  relocation: [text("Отиди при роднините", "Visit your relatives"), text("Остани за училищния проект", "Stay for the school project")],
  sports: [text("Тренирай за състезанието", "Train for the competition"), text("Дай си почивка", "Take time off")],
} as const;
const vipLooks = [
  { id: "vip.theme", label: text("Тема на дневника", "Journal theme") },
  { id: "vip.frame", label: text("Портретна рамка", "Portrait frame") },
];
type VipState = { origin?: Origin; commitment?: "family" | "own"; theme?: boolean; frame?: boolean };
export type PremiumState = {
  vip?: VipState;
  rentals?: RentalState;
  creator?: CreatorState;
  vampire?: VampireState;
  actor?: ActorState;
  politics?: PoliticsState;
  writer?: WriterState;
  aesthetics?: LooksState;
};

export function premiumView(life: GameState, product: PremiumProduct): PremiumView {
  const state = life.premium;
  switch (product) {
    case "rentals": return rentalsView(life, state?.rentals, commerceRestricted(life) ? restriction : undefined);
    case "creator": return creatorView(life, state?.creator);
    case "vampire": return vampireView(life, state?.vampire);
    case "actor": return actorView(life, state?.actor);
    case "politics": return politicsView(life, state?.politics);
    case "writer": return writerView(life, state?.writer);
    case "aesthetics": return looksView(life, state?.aesthetics);
    case "vip": {
      const vip = state?.vip;
      const decisions = vip?.origin && !vip.commitment && life.age >= 15 && life.age <= 17 ? familyChoices[vip.origin] : null;
      return {
        facts: [vip?.origin ? origins[vip.origin] : text("Избери семейно начало до седмия рожден ден.", "Choose a family background before your seventh birthday.")],
        actions: [...(decisions ? [{ id: "family", label: decisions[0] }, { id: "own", label: decisions[1] }]
          : !vip?.origin && life.age < 7 ? Object.entries(origins).map(([id, label]) => ({ id, label })) : []),
          ...vipLooks.map(action => ({ ...action, detail: (action.id === "vip.theme" ? vip?.theme : vip?.frame)
            ? text("Включено · натисни, за да изключиш", "On · tap to turn off")
            : text("Изключено · натисни, за да включиш", "Off · tap to turn on") }))],
      };
    }
    case "after-eight-female": case "after-eight-male": {
      const presentation = product === "after-eight-female" ? "female" : "male";
      const fits = presentation === (life.avatar?.presentation ?? "female") && life.age >= 13;
      return {
        facts: fits ? [] : [text("Колекцията се носи от подходящия герой след 13 г.", "The collection fits its matching avatar from age 13.")],
        actions: wardrobeCollections[presentation].map(piece => ({
          id: piece.id, label: piece.name,
          ...(state?.aesthetics?.wardrobe[piece.slot] === piece.id && { detail: text("Носиш го · натисни, за да го свалиш", "Equipped · tap to remove") }),
          disabled: wardrobeBlock(life, state?.aesthetics, piece.id, presentation),
        })),
      };
    }
  }
}

function patch<K extends keyof PremiumState>(state: PremiumState, key: K, update: PremiumUpdate<NonNullable<PremiumState[K]>> | null): PremiumUpdate<PremiumState> | null {
  return update && { ...update, state: { ...state, [key]: update.state } };
}

export function applyPremium(life: GameState, product: PremiumProduct, id: string, input?: string): PremiumUpdate<PremiumState> | null {
  const state = life.premium ?? {};
  switch (product) {
    case "rentals": return patch(state, "rentals", applyRentals(life, state.rentals, id, input, commerceRestricted(life) ? restriction : undefined));
    case "creator": return patch(state, "creator", applyCreator(life, state.creator, id, input));
    case "vampire": return patch(state, "vampire", applyVampire(life, state.vampire, id, input));
    case "actor": return patch(state, "actor", applyActor(life, state.actor, id, input));
    case "politics": return patch(state, "politics", applyPolitics(life, state.politics, id, input));
    case "writer": return patch(state, "writer", applyWriter(life, state.writer, id, input));
    case "aesthetics": return patch(state, "aesthetics", applyLooks(life, state.aesthetics, id));
    case "vip": {
      if (id === "vip.theme" || id === "vip.frame") {
        const key = id === "vip.theme" ? "theme" : "frame";
        const enabled = !state.vip?.[key];
        return patch(state, "vip", { state: { ...state.vip, [key]: enabled },
          text: enabled ? text("Приложи новия стил.", "You applied the new style.") : text("Върна класическия стил.", "You restored the classic style.") });
      }
      if (state.vip?.origin && !state.vip.commitment && life.age >= 15 && life.age <= 17 && (id === "family" || id === "own")) {
        return patch(state, "vip", { state: { ...state.vip, commitment: id },
          text: id === "family"
            ? text("Избра да вложиш време в семейното занимание. При пълнолетие то ще ти даде умение и първи доход.",
              "You committed time to the family activity. It will build a skill and earn your first fee in adulthood.")
            : text("Запази времето за себе си. Изборът ще се отрази на увереността ти при пълнолетие.",
              "You kept that time for yourself. The choice will shape your confidence in adulthood.") });
      }
      return !state.vip?.origin && life.age < 7 && Object.hasOwn(origins, id)
        ? patch(state, "vip", { state: { ...state.vip, origin: id as Origin }, text: origins[id as Origin] }) : null;
    }
    case "after-eight-female": case "after-eight-male":
      return patch(state, "aesthetics", wearWardrobe(life, state.aesthetics, id, product === "after-eight-female" ? "female" : "male"));
  }
}

function closeVip(life: GameState, state: VipState, ended: boolean): PremiumYear<VipState> {
  if (!state.origin || ended || (life.age !== 7 && life.age !== 15 && life.age !== 18)) return { state };
  const trajectory = {
    studio: [
      text("Помогна в семейното ателие. Познаваш хората, които пазят занаята в града.", "You helped at the family studio and met the people who keep the local craft alive."),
      text("Получаваш първа семейна поръчка и трябва да намериш време между училището и ателието.", "Your first family commission makes you split time between school and the studio."),
      text("Запазваш връзката с ателието и получаваш хонорар за самостоятелен дизайн.", "You keep your connection to the studio and receive a fee for your own design."),
    ],
    relocation: [
      text("Семейството поддържа близки и в друг град.", "Your family keeps close ties in another town."),
      text("Пътуването до близките се застъпи с училищния график.", "A trip to see family collided with your school schedule."),
      text("Семейството ти помогна с първото самостоятелно пътуване.", "Your family helped with your first journey on your own."),
    ],
    sports: [
      text("Първата тренировка беше с близък, който ти показа основите.", "A relative showed you the basics at your first practice."),
      text("Семейството очаква да участваш в състезание. Тренировките искат постоянство.", "Your family expects you to compete and practice requires commitment."),
      text("Приключи първия си спортен сезон. Получаваш малка премия от клуба.", "You completed your first season and received a small club bonus."),
    ],
  };
  const chosen = state.commitment;
  const completed = life.age === 18 && chosen;
  const history = completed === "own"
    ? text("Запази своето занимание и стана по-самостоятелен човек.", "You pursued your own interests and grew more self-reliant.")
    : life.age === 18 && !chosen
      ? text("Семейната история остава част от детството ти. Продължаваш по свой път.", "Your family story remains part of your childhood. Now you choose your own way.")
      : trajectory[state.origin][life.age === 7 ? 0 : life.age === 15 ? 1 : 2];
  return {
    state, cashDelta: completed === "family" ? (state.origin === "studio" ? 24_000 : state.origin === "sports" ? 14_000 : 10_000) : 0,
    statsDelta: completed === "family" ? (state.origin === "studio" ? { brains: 5 } : state.origin === "sports" ? { health: 5 } : { influence: 5 })
      : completed === "own" ? { brains: 2, joy: 4 } : undefined,
    events: [{ id: state.origin + "-" + life.age, text: history }],
  };
}

export function settlePremiumYear(life: GameState, finished: boolean): GameState {
  if (!life.premium) return life;
  let next = life;
  function settle<K extends keyof PremiumState>(
    key: K, close: (life: GameState, state: NonNullable<PremiumState[K]>, ended: boolean) => PremiumYear<NonNullable<PremiumState[K]>>,
  ) {
    const state = next.premium?.[key];
    if (state === undefined) return;
    const result = close(next, state, finished);
    const stats = result.statsDelta ? applyStats(next.stats, result.statsDelta) : next.stats;
    const events: Memory[] = (result.events ?? []).map((event, i) => ({
      age: next.age, city: next.city, id: "premium-" + key + "-" + event.id,
      kind: "event", witnesses: [], title: premiumTitles[key], text: event.text, cashDelta: i === 0 ? result.cashDelta ?? 0 : 0,
      ...(i === 0 && result.statsDelta && { statsDelta: statsChange(next.stats, stats) }),
    }));
    if (!events.length && result.cashDelta) events.push({
      age: next.age, city: next.city, id: "premium-" + key + "-ledger", kind: "event", witnesses: [],
      title: premiumTitles[key], text: text("Годишен разчет", "Annual settlement"), cashDelta: result.cashDelta,
    });
    next = { ...next, stats, cash: next.cash + (result.cashDelta ?? 0),
      premium: { ...next.premium, [key]: result.state }, history: [...next.history, ...events] };
  }
  settle("politics", closePolitics);
  settle("actor", closeActor);
  settle("writer", closeWriter);
  settle("creator", closeCreator);
  settle("rentals", closeRentals);
  settle("vampire", closeVampire);
  settle("vip", closeVip);
  return next;
}

const premiumTitles: Record<keyof PremiumState, Text> = {
  politics: text("Политик", "Politician"), writer: text("Писател", "Writer"), actor: text("Актьор", "Actor"),
  creator: text("Инфлуенсър", "Influencer"), rentals: text("Имоти и наеми", "Property & Rentals"),
  vampire: text("Кръволак", "Kravolak"), vip: text("Животи", "Lives"), aesthetics: text("Визия и грижа", "Appearance and care"),
};
