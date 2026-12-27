import { applyStats, statsChange } from "./lifeActivities.ts";
import { inCustody, justiceRestriction } from "./justiceState.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import { isLegacyWardrobeAction, isWardrobePieceEquipped, legacyFrames, wardrobeActionId, wardrobeCollections } from "./premiumWardrobe.ts";
import { applyActor, actorAgenda, actorView, closeActor, settleActorContactDeath, settleActorOffice, type ActorState } from "./premiumActor.ts";
import { applyCreator, creatorAgenda, creatorReach, creatorView, closeCreator, settleCreatorOffice, type CreatorState } from "./premiumCreator.ts";
import { applyLooks, closeLooks, looksView, wardrobeBlock, wearWardrobe, type LooksState } from "./premiumLooks.ts";
import { applyPolitics, politicsAgenda, politicsView, closePolitics, settlePoliticsContactDeath, commerceRestricted, type PoliticsState } from "./premiumPolitics.ts";
import { applyRentals, rentalsAgenda, rentalsView, closeRentals, onRentalContactDeath, settleRentalsOffice, type RentalState } from "./premiumRentals.ts";
import { applyVampire, vampireAgenda, vampireImportantEvent, vampirePublicity, vampireView, closeVampire, type VampireState } from "./premiumVampire.ts";
import { applyWriter, writerAgenda, writerView, closeWriter, settleWriterContactDeath, type WriterState } from "./premiumWriter.ts";
import type { GameplayPack, PremiumAgendaEvent, PremiumRules, PremiumProduct, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";

import type { PeopleId } from "./peopleIdentity.ts";
import { agendaExpiries, ordinaryAgenda, orderAgenda } from "./premiumAgenda.ts";
import { canEnterAuthoredEvent, familyOriginEvents } from "./premiumEventCatalog.ts";
import { getContentModule, moduleText } from "./content/modules.ts";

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
type VipState = { origin?: Origin; commitment?: "family" | "own"; theme?: boolean; frame?: boolean; originScene?: string };
export type PremiumState = {
  vip?: VipState;
  rentals?: RentalState;
  creator?: CreatorState;
  vampire?: VampireState;
  actor?: ActorState;
  politics?: PoliticsState;
  writer?: WriterState;
  aesthetics?: LooksState;
  rules?: Partial<Record<GameplayPack, PremiumRules>>;
};
type PremiumTrack = Exclude<keyof PremiumState, "rules">;

function ruleKey(product: PremiumProduct): GameplayPack {
  return product === "after-eight-male" || product === "after-eight-female" ? "aesthetics" : product;
}

export function savedPremiumRules(life: GameState, product: PremiumProduct): PremiumRules {
  return life.premium?.rules?.[ruleKey(product)] ?? 1;
}

export function premiumView(life: GameState, product: PremiumProduct, rules: PremiumRules = 2): PremiumView {
  const view = routePremiumView(life, product, rules);
  const legalBlock = justiceRestriction(life);
  if (legalBlock) return { ...view, actions: view.actions.map(action => ({ ...action, disabled: legalBlock })) };
  if (rules === 1) return view;
  const held = premiumAgenda(life).filter(event => event.pack === product && event.action && event.heldTitle);
  if (!held.length) return view;
  return { ...view, actions: view.actions.map(action => {
    const cause = held.find(event => event.action === action.id)?.heldTitle;
    return !cause ? action : { ...action, disabled: text("Първо приключи „" + cause.bg + "“.", "Resolve “" + cause.en + "” first.") };
  }) };
}

export function premiumDisplayView(life: GameState, product: PremiumProduct): PremiumView {
  const base = premiumView(life, product);
  const view = product === "after-eight-female" || product === "after-eight-male"
    ? { ...base, actions: base.actions.filter(action => !isLegacyWardrobeAction(action.id)) }
    : base;
  const moduleId = "premium-" + product;
  if (!getContentModule(moduleId, "copy")) return view;
  return { ...view, actions: view.actions.map(action => ({
    ...action,
    label: moduleText(moduleId, `action.${action.id}.label`, action.label),
  })) };
}

function routePremiumView(life: GameState, product: PremiumProduct, rules: PremiumRules): PremiumView {
  const state = life.premium;
  switch (product) {
    case "rentals": return rentalsView(life, state?.rentals, commerceRestricted(life) ? restriction : undefined, rules);
    case "creator": return creatorView(life, state?.creator, rules);
    case "vampire": return vampireView(life, state?.vampire, rules);
    case "actor": return actorView(life, state?.actor, rules);
    case "politics": return politicsView(life, state?.politics, rules);
    case "writer": return writerView(life, state?.writer, rules);
    case "aesthetics": return looksView(life, state?.aesthetics, rules);
    case "vip": {
      const vip = state?.vip;
      const decisions = vip?.origin && !vip.commitment && life.age >= 15 && life.age <= 17 ? familyChoices[vip.origin] : null;
      const event = rules === 2 && vip?.origin && vip.commitment === "family" ? familyOriginEvents[vip.origin] : null;
      const adult = event && canEnterAuthoredEvent(life, event, Boolean(vip?.originScene))
        ? event.choices.map(choice => ({ id: event.id + "." + choice.id, label: choice.label, detail: event.detail,
          ...("cashDelta" in choice.effects && choice.effects.cashDelta < 0 && life.cash + choice.effects.cashDelta < 0
            ? { disabled: text("Нужни са пари за пътуването.", "You need to cover the travel cost.") } : {}) })) : [];
      return {
        facts: [vip?.origin ? origins[vip.origin] : text("Избери семейно начало до седмия рожден ден.", "Choose a family background before your seventh birthday.")],
        actions: [...(decisions ? [{ id: "family", label: decisions[0] }, { id: "own", label: decisions[1] }]
          : !vip?.origin && life.age < 7 ? Object.entries(origins).map(([id, label]) => ({ id, label })) : []),
          ...adult, ...vipLooks.map(action => ({ ...action, detail: (action.id === "vip.theme" ? vip?.theme : vip?.frame)
            ? text("Включено · натисни, за да изключиш", "On · tap to turn off")
            : text("Изключено · натисни, за да включиш", "Off · tap to turn on") }))],
      };
    }
    case "after-eight-female": case "after-eight-male": {
      const presentation = product === "after-eight-female" ? "female" : "male";
      const fits = presentation === (life.avatar?.presentation ?? "female") && life.age >= 13;
      return {
        facts: fits ? [] : [text("Колекцията се носи от подходящия герой след 13 г.", "The collection fits its matching avatar from age 13.")],
        actions: [
          ...wardrobeCollections[presentation].map(piece => {
            const id = wardrobeActionId(piece);
            return {
              id, label: piece.name,
              ...(isWardrobePieceEquipped(state?.aesthetics?.wardrobe, piece) && { detail: text("Носиш го · натисни, за да го свалиш", "Equipped · tap to remove") }),
              disabled: wardrobeBlock(life, state?.aesthetics, id, presentation, rules),
            };
          }),
          ...[...wardrobeCollections[presentation].filter(piece => isLegacyWardrobeAction(piece.id)), legacyFrames].map(piece => ({
            id: piece.id, label: piece.name, disabled: wardrobeBlock(life, state?.aesthetics, piece.id, presentation, rules),
          })),
        ],
      };
    }
  }
}

function patch<K extends PremiumTrack>(state: PremiumState, key: K, update: PremiumUpdate<NonNullable<PremiumState[K]>> | null): PremiumUpdate<PremiumState> | null {
  return update && { ...update, state: { ...state, [key]: update.state } };
}

export function applyPremium(life: GameState, product: PremiumProduct, id: string, input?: string, rules: PremiumRules = 2): PremiumUpdate<PremiumState> | null {
  const update = resolvePremium(life, product, id, input, rules);
  if (!update || rules === 1) return update;
  const settlement = update.officeSettlement;
  const state = update.state;
  if (settlement?.creator && state.creator) state.creator = settleCreatorOffice(state.creator, settlement.creator);
  if (settlement?.actor && state.actor) state.actor = settleActorOffice(state.actor, settlement.actor);
  if (settlement?.rentals && state.rentals) state.rentals = settleRentalsOffice(state.rentals, settlement.rentals);
  if (product === "creator" && id.startsWith("post.") && state.rules?.vampire === 2) {
    const before = creatorReach(life.premium?.creator);
    if (creatorReach(state.creator) - before >= Math.max(120, Math.floor(before * .12))) {
      const next = vampirePublicity(life, state.vampire);
      if (next && next !== state.vampire) {
        state.vampire = next;
        update.text = text(update.text.bg + " Повече хора забелязаха нощната ти следа.",
          update.text.en + " More people noticed your night trail.");
      }
    }
  }
  return { ...update, state: { ...state, rules: { ...update.state.rules, [ruleKey(product)]: rules } } };
}

function resolvePremium(life: GameState, product: PremiumProduct, id: string, input: string | undefined, rules: PremiumRules): PremiumUpdate<PremiumState> | null {
  const state = life.premium ?? {};
  switch (product) {
    case "rentals": return patch(state, "rentals", applyRentals(life, state.rentals, id, input, commerceRestricted(life) ? restriction : undefined, rules));
    case "creator": return patch(state, "creator", applyCreator(life, state.creator, id, input, rules));
    case "vampire": return patch(state, "vampire", applyVampire(life, state.vampire, id, input, rules));
    case "actor": return patch(state, "actor", applyActor(life, state.actor, id, input, rules));
    case "politics": return patch(state, "politics", applyPolitics(life, state.politics, id, input, rules));
    case "writer": return patch(state, "writer", applyWriter(life, state.writer, id, input, rules));
    case "aesthetics": return patch(state, "aesthetics", applyLooks(life, state.aesthetics, id, rules));
    case "vip": {
      if (rules === 2 && state.vip?.origin && state.vip.commitment === "family") {
        const event = familyOriginEvents[state.vip.origin];
        const choice = event.choices.find(choice => id === event.id + "." + choice.id);
        if (choice && canEnterAuthoredEvent(life, event, Boolean(state.vip.originScene))) {
          const { outcome, ...impact } = choice.effects;
          return patch(state, "vip", { state: { ...state.vip, originScene: id }, text: outcome, ...impact });
        }
      }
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
      return patch(state, "aesthetics", wearWardrobe(life, state.aesthetics, id, product === "after-eight-female" ? "female" : "male", rules));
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

function vipAgenda(life: GameState): PremiumAgendaEvent[] {
  const vip = life.premium?.vip;
  const event = life.premium?.rules?.vip === 2 && vip?.origin && vip.commitment === "family" ? familyOriginEvents[vip.origin] : null;
  return event && canEnterAuthoredEvent(life, event, Boolean(vip?.originScene))
    ? [{ id: event.id, pack: "vip", title: event.title, detail: event.detail, cause: event.cause,
      dueAge: event.closesAt, priority: "deadline", resources: ["attention", "work"] }]
    : [];
}

function trackedAgenda(life: GameState): PremiumAgendaEvent[] {
  const p = life.premium;
  if (!p?.rules) return ordinaryAgenda(life);
  return [...ordinaryAgenda(life), ...vipAgenda(life),
    ...(p.rules.vampire === 2 ? vampireAgenda(life, p.vampire) : []),
    ...(p.rules.actor === 2 ? actorAgenda(life, p.actor) : []),
    ...(p.rules.creator === 2 ? creatorAgenda(life, p.creator) : []),
    ...(p.rules.politics === 2 && p.politics ? politicsAgenda(life, p.politics) : []),
    ...(p.rules.rentals === 2 && p.rentals ? rentalsAgenda(life, p.rentals) : []),
    ...(p.rules.writer === 2 ? writerAgenda(life, p.writer) : []),
  ];
}

export function premiumAgenda(life: GameState) {
  return life.finished ? [] : orderAgenda(trackedAgenda(life), life.age);
}

export function settlePremiumContactDeath(life: GameState, person: PeopleId, before: GameState): GameState {
  const p = life.premium;
  if (!p?.rules) return life;
  const changes: Partial<PremiumState> = {};
  const affected: Text[] = [];
  if (p.rules.politics === 2 && p.politics) {
    const next = settlePoliticsContactDeath(life, p.politics, person);
    if (next !== p.politics) { changes.politics = next; affected.push(premiumTitles.politics); }
  }
  if (p.rules.actor === 2 && p.actor) {
    const next = settleActorContactDeath(before, p.actor, person);
    if (next !== p.actor) { changes.actor = next; affected.push(premiumTitles.actor); }
  }
  if (p.rules.writer === 2 && p.writer) {
    const next = settleWriterContactDeath(life, p.writer, person);
    if (next !== p.writer) { changes.writer = next; affected.push(premiumTitles.writer); }
  }
  if (p.rules.rentals === 2 && p.rentals) {
    const next = onRentalContactDeath(life, p.rentals, person);
    if (next !== p.rentals) { changes.rentals = next; affected.push(premiumTitles.rentals); }
  }
  if (!affected.length) return life;
  const memory: Memory = {
    id: "agenda-settle-loss-" + person, age: life.age, city: life.city, kind: "event", witnesses: [], cashDelta: 0,
    title: text("Уреждане на ангажименти", "Commitments after a loss"),
    text: text("Засегнати ангажименти: " + affected.map(item => item.bg).join(", ") + ".",
      "Affected commitments: " + affected.map(item => item.en).join(", ") + "."),
  };
  return { ...life, premium: { ...p, ...changes }, history: [...life.history, memory] };
}

export function settlePremiumYear(life: GameState, finished: boolean): GameState {
  if (!life.premium) return life;
  let next = life;
  let publicRelease = false;
  const expiry = !finished && life.premium.rules ? agendaExpiries(life, trackedAgenda(life)) : [];
  function settle<K extends PremiumTrack>(
    key: K, close: (life: GameState, state: NonNullable<PremiumState[K]>, ended: boolean, rules: PremiumRules) => PremiumYear<NonNullable<PremiumState[K]>>,
  ) {
    const state = next.premium?.[key];
    if (state === undefined) return;
    const result = close(next, state, finished, next.premium?.rules?.[key] ?? 1);
    const vip = key === "vip" && next.premium?.rules?.vip === 2 ? next.premium.vip : undefined;
    const authored = vip?.origin && vip.commitment === "family" && !vip.originScene ? familyOriginEvents[vip.origin] : null;
    const fallback = authored?.closesAt === next.age ? [{ id: authored.id + ".fallback", text: authored.fallback }] : [];
    const yearlyEvents = [...(result.events ?? []), ...fallback];
    const stats = result.statsDelta ? applyStats(next.stats, result.statsDelta) : next.stats;
    if ((key === "actor" || key === "writer") && result.events?.some(event => /^(release|premiere)\./u.test(event.id))) publicRelease = true;
    const events: Memory[] = yearlyEvents.map((event, i) => ({
      age: next.age + Number(key === "vampire" && next.premium?.rules?.vampire === 2 && vampireImportantEvent(event.id)), city: next.city, id: "premium-" + key + "-" + event.id,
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
  if (!inCustody(life) || finished) {
    settle("actor", closeActor);
    settle("writer", closeWriter);
    settle("creator", closeCreator);
  }
  settle("rentals", closeRentals);
  if (publicRelease && next.premium?.rules?.vampire === 2) {
    const vampire = vampirePublicity(next, next.premium.vampire);
    if (vampire && vampire !== next.premium.vampire) next = { ...next,
      premium: { ...next.premium, vampire },
      history: [...next.history, { id: "premium-vampire-premiere-witness-" + next.age, kind: "event",
        age: next.age, city: next.city, witnesses: [], cashDelta: 0, title: premiumTitles.vampire,
        text: text("Премиерата привлече внимание към нощната ти следа.", "The premiere drew attention to your night trail.") }],
    };
  }
  settle("vampire", closeVampire);
  settle("vip", closeVip);
  if (next.premium?.aesthetics?.upkeep) settle("aesthetics", closeLooks);
  return expiry.length ? { ...next, history: [...next.history, ...expiry] } : next;
}

const premiumTitles: Record<PremiumTrack, Text> = {
  politics: text("Политик", "Politician"), writer: text("Писател", "Writer"), actor: text("Актьор", "Actor"),
  creator: text("Инфлуенсър", "Influencer"), rentals: text("Имоти и наеми", "Property & Rentals"),
  vampire: text("Кръволак", "Kravolak"), vip: text("Животи", "Lives"), aesthetics: text("Визия и грижа", "Appearance and care"),
};
