import type { GameState, Text } from "./engine.ts";
import { onMaternityLeave } from "./maternity.ts";
import { limit, pathRoll } from "./pathActions.ts";
import type { PremiumAction, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { screenOffers } from "./premiumWriter.ts";
import { commerceRestricted } from "./premiumPolitics.ts";
import { actorViewV2, applyActorV2, closeActorV2 } from "./premiumActorV2.ts";
export { actorAgenda, onActorContactDeath, settleActorContactDeath, settleActorOffice } from "./premiumActorV2.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
export const media = {
  theatre: t("Театър", "Theatre"),
  screen: t("Кино", "Film"),
  television: t("Телевизия", "Television"),
  voice: t("Дублаж", "Voice acting"),
};
export type Medium = keyof typeof media;

export const roles = [
  t("Статист", "Extra"), t("Малка говореща роля", "Small speaking role"),
  t("Поддържаща роля", "Supporting role"), t("Главна роля", "Lead"),
  t("А-листа", "A-list"),
] as const;

export const stageNames = [
  t("Неизвестен", "Unknown"), t("Статист", "Extra"), t("Говорещи роли", "Speaking roles"),
  t("Поддържащи роли", "Supporting roles"), t("Главни роли", "Leading roles"), t("А-листа", "A-list"),
];

const casting = {
  screen: { director: "Стефан Монтажев", directorEn: "Stefan Montazhev", partner: "Мира Кадрова", partnerEn: "Mira Kadrova" },
  theatre: { director: "Кристина Дублева", directorEn: "Kristina Dubleva", partner: "Теодора Сценова", partnerEn: "Teodora Stsenova" },
  television: { director: "Петър Сценаров", directorEn: "Petar Stsenarov", partner: "Захари Рязанов", partnerEn: "Zahari Ryazanov" },
  voice: { director: "Анелия Четева", directorEn: "Anelia Cheteva", partner: "Иван Дублов", partnerEn: "Ivan Dublov" },
} as const;

export const titles: Record<Medium, Text[]> = {
  theatre: [t("Вратите на читалището", "The Community Hall Doors"), t("Две спирки до вкъщи", "Two Stops from Home"), t("Стаята след премиерата", "The Room After Opening"), t("Тиха улица", "Quiet Street")],
  screen: [t("Кадър на разсъмване", "A Frame at Dawn"), t("Мрежата на лодкаря", "The Boatman's Net"), t("Преди да падне снегът", "Before Snow Falls"), t("След края на лятото", "After the End of Summer")],
  television: [t("Съседите от третия етаж", "The Third Floor Neighbours"), t("Репетиция за неделя", "Sunday Rehearsal"), t("Малкият град", "The Small Town"), t("Северният маршрут", "The Northern Route")],
  voice: [t("Светулки в мазето", "Fireflies Downstairs"), t("Корабът от хартия", "The Paper Ship"), t("Нощни прозорци", "Night Windows"), t("Влакът под облаците", "The Train Beneath Clouds")],
};

export type Project = {
  id: string;
  title: Text;
  medium: Medium;
  role: number;
  director: Text;
  partner: Text;
  years: number;
  fee: number;
  adaptationDue?: number;
  adaptationDeadline?: number;
  route?: "community" | "ensemble" | "independent" | "feature" | "series" | "dubbing" | "adaptation";
  fit?: number;
  chemistry?: number;
  directorId?: string;
  partnerId?: string;
};
export type Contract = Project & {
  due: number;
  quality: number;
  press: number;
  rights: boolean;
  changedDates: boolean;
  started?: number;
  allowAppearanceChange?: boolean;
  pauseReason?: "office" | "family" | "schedule";
};
export type Credit = {
  projectId: string;
  title: Text;
  year: number;
  medium: Medium;
  role: number;
  popular: boolean;
  reviews: number;
  reach?: number;
  receipts?: number;
  marketRevenue?: number;
};
export type ActorState = {
  skill: number;
  reliability: number;
  reputation: number;
  specialties: Record<Medium, number>;
  credits: Credit[];
  awards: number;
  receipts: number;
  connections: Medium[];
  showreel: boolean;
  represented: boolean;
  offer?: { project: Project; at: number; hold?: boolean };
  contract?: Contract;
  renewals: {id: string; until: number; annual: number}[];
  troupe?: { rehearsals: number; last?: number };
  opportunities?: { project: Project; at: number; hold?: boolean }[];
  queued?: Contract;
  comeback?: boolean;
  mentoring?: number;
  invitations?: { medium: Medium; age: number }[];
  rapport?: Record<string, number>;
  settledAge?: number;
  usedAge: number;
  used: string[];
};

const typicalCash = [19_000, 49_000, 95_000, 178_000, 339_000];
export const rankRequires = [0, 18, 36, 56, 73];
const notEnough = t("Графикът ти за тази година е пълен.", "Your schedule is full this year.");
const duties = t("Нужно е първо да уредиш несъвместимата длъжност.", "Resolve the incompatible office first.");

export function initialActor(life: GameState): ActorState {
  const base = life.path?.special;
  return {
    skill: base?.actor.skill ?? 0, reliability: 48, reputation: Math.min(38, (base?.actor.credits ?? 0) * 6),
    specialties: { theatre: 0, screen: 0, television: 0, voice: 0 }, credits: [],
    awards: base?.actor.awards ?? 0, receipts: 0, connections: [], showreel: base?.actor.portfolio ?? false,
    represented: base?.actor.agent ?? false, renewals: [], usedAge: -1, used: [],
  };
}

function creditCount(life: GameState, state: ActorState) {
  return state.credits.length + (life.path?.special?.actor.credits ?? 0);
}

export function actorStage(life: GameState, state: ActorState) {
  const number = creditCount(life, state);
  if (number === 0) return 0;
  if (number >= 6 && state.reputation >= 56 && state.credits.some(credit => credit.role >= 3)) return 5;
  if (number >= 4 && state.reputation >= 30 && state.credits.some(credit => credit.role >= 2)) return 4;
  if (number >= 3 && state.reputation >= 19) return 3;
  if (number >= 2) return 2;
  return 1;
}
function trained(life: GameState) {
  return Boolean(life.path?.university.degrees.some(degree => degree.program === "natfiz-acting"));
}
export function actorUsedNow(life: GameState, state: ActorState) {
  return state.usedAge === life.age ? state.used : [];
}

function slate(life: GameState, state: ActorState): Project[] {
  const rank = actorStage(life, state);
  const choices = Object.keys(media) as Medium[];
  const lastTitles = state.credits.slice(-4).map(credit => credit.title.en);
  const venues: Project[] = choices.map((medium, index) => {
    const localMonths = life.city === "sofia" || life.city === "plovdiv" || life.city === "varna";
    const pilot = Math.round(pathRoll(life, "premium-actor:project:" + medium + ":" + life.city) * 13);
    const role = life.age < 18 || rank < 2 || index === 3 ? Math.max(0, Math.min(1, rank - 1)) : Math.min(4, rank - 1);
    const director = casting[medium];
    const fresh = titles[medium].filter(title => !lastTitles.includes(title.en));
    const pool = fresh.length ? fresh : titles[medium];
    const title = pool[(pilot + index + Number(localMonths)) % pool.length];
    const recognized = role >= 2 || (state.connections.includes(medium) && role >= 1);
    return {
      id: medium + "-" + life.age, title, medium, role,
      director: recognized ? t(director.director, director.directorEn) : t("Независим екип", "Independent crew"),
      partner: recognized ? t(director.partner, director.partnerEn) : t("Местен ансамбъл", "Local ensemble"),
      years: role >= 3 && medium === "screen" ? 2 : 1,
      fee: Math.round(typicalCash[role] * (medium === "screen" ? 1.2 : 1)),
    };
  });
  if (life.age >= 18) {
    for (const adaptation of screenOffers(life, life.premium?.writer)) {
      const cast = casting[adaptation.medium];
      if (state.credits.some(credit => credit.projectId === adaptation.id)) continue;
      venues.push({
        id: adaptation.id, title: t(adaptation.title, adaptation.title), medium: adaptation.medium, role: Math.min(3, rank),
        director: t(cast.director, cast.directorEn), partner: t(cast.partner, cast.partnerEn), years: 1,
        fee: 24_000 + Math.min(3, rank) * 23_000, adaptationDue: adaptation.due,
      });
    }
  }
  return venues;
}

function schedule(life: GameState) {
  return life.lifeSystems.reproduction.naming || life.lifeSystems.reproduction.notice || life.lifeSystems.reproduction.pregnancy?.gestation;
}

function officeBusy(life: GameState) {
  return commerceRestricted(life);
}
function projectText(project: Project): Text {
  return t(media[project.medium].bg + " · " + roles[project.role].bg + " · " + project.director.bg + " · " + project.partner.bg,
    media[project.medium].en + " · " + roles[project.role].en + " · " + project.director.en + " · " + project.partner.en);
}

export function skillFor(life: GameState, state: ActorState, medium: Medium) {
  return Math.max(state.skill, life.path?.special?.actor.skill ?? 0) + state.specialties[medium] * .43
    + Number(state.showreel) * 6 + Number(state.represented) * 5 + Number(trained(life)) * 9
    + Math.min(8, state.reputation * .12);
}

function actorViewV1(life: GameState, state: ActorState = initialActor(life)): PremiumView {
  if (life.finished) return {facts: [t("Кариерата е в дневника на този живот.", "The career remains in this life's journal.")], actions: []};
  if (!life.path || life.age < 12) return {facts: [t("Подготовката започва от 12 г.", "Training starts at age 12.")], actions: []};
  const marked = actorUsedNow(life, state);
  const busy = marked.length >= 6 ? notEnough : undefined;
  const facts: Text[] = [];
  const actions: PremiumAction[] = [];
  const stage = stageNames[actorStage(life, state)];
  facts.push(t("Кариера: " + stage.bg + " · умение " + state.skill + " · репутация " + state.reputation + " · награди " + state.awards,
    "Career: " + stage.en + " · skill " + state.skill + " · reputation " + state.reputation + " · awards " + state.awards));
  for (const credit of state.credits.slice(-4)) {
    facts.push(t(credit.title.bg + " · критика " + credit.reviews + " · " + (credit.popular ? "популярна продукция" : "нишова публика"),
      credit.title.en + " · reviews " + credit.reviews + " · " + (credit.popular ? "popular production" : "niche audience")));
  }
  const add = (id: string, label: Text, reason?: Text, detail?: Text) => {
    const disabled = busy || (marked.includes(id) ? notEnough : reason);
    actions.push({id, label, ...(disabled && {disabled}), ...(detail && {detail})});
  };
  add("train.stage", t("Репетирай монолог и сценично движение", "Practise a monologue and stage movement"));
  add("train.camera", t("Работи пред камера или микрофон", "Train for camera or microphone"));
  if (!state.showreel) add("showreel", t("Подготви актьорско портфолио", "Build an acting reel"),
    state.skill < 18 ? t("Първо тренирай умението си.", "Train your skill first.") : undefined);
  if (!state.represented && life.age >= 18) add("agent", t("Сключи договор с агент", "Hire an agent"),
    state.showreel && creditCount(life, state) > 0 ? undefined : t("Нужни са портфолио и завършена роля.", "Requires a reel and a completed role."));

  const job = life.path.work.job;
  const regularConflict = job?.special?.kind === "actor" ? t("Вече участваш в друга продукция.", "You already have another production.") : undefined;
  const blocked = officeBusy(life) ? duties : regularConflict || (schedule(life) || onMaternityLeave(life)
    ? t("Премести снимките след семейния ангажимент.", "Move production after the family commitment.") : undefined);
  const contract = state.contract;
  if (contract) {
    facts.push(t("Договор: " + contract.title.bg + " · " + projectText(contract).bg + " · готовност " + contract.quality,
      "Contract: " + contract.title.en + " · " + projectText(contract).en + " · readiness " + contract.quality));
    add("rehearse", t("Репетирай с " + contract.partner.bg, "Rehearse with " + contract.partner.en), blocked);
    add("notes", t("Работи по бележките на режисьора", "Work through the director's notes"), blocked);
    add("press", t("Представи продукцията пред публика", "Present the production to an audience"));
    add("reschedule", t("Предоговори датите", "Renegotiate the dates"),
      contract.changedDates ? t("Датите вече са променяни.", "Dates have already changed.") : undefined);
    add("leave", t("Освободи ролята за друг актьор", "Withdraw and release the role"));
    return {facts, actions};
  }
  const offer = state.offer;
  if (offer?.at === life.age) {
    const fee = offer.project.fee;
    const adult = life.age < 18;
    const contractConflict = blocked || (adult && !life.commands.some(command => command.age === life.age && command.kind === "path"
      && command.id.startsWith("special.actor.permit.")) && !marked.includes("permit")
      ? t("Нужни са разрешение и медицинско за непълнолетния.", "A youth permit and medical check are required.")
      : undefined);
    if (adult && !marked.includes("permit")) add("permit", t("Уреди разрешението чрез продукцията", "Arrange the youth permit through production"),
      life.stats.health < 45 ? t("Първо се погрижи за здравето си.", "Attend to your health first.") : undefined);
    facts.push(t("Оферта: " + offer.project.title.bg + " · " + projectText(offer.project).bg,
      "Offer: " + offer.project.title.en + " · " + projectText(offer.project).en));
    if (job && offer.project.years > 1 && !adult) {
      add("sign.flex", t("Договори график около работата", "Sign with dates around your job"), contractConflict,
        t("Снимките отнемат още година. Хонорар €" + Math.floor(fee * .94 / 100) + ".", "Production takes another year. Fee €" + Math.floor(fee * .94 / 100) + "."));
      add("sign.fixed", t("Подпиши пълния график", "Sign the full schedule"),
        contractConflict || t("Работното ти време се застъпва със снимките.", "Your working hours overlap the shoot."));
    } else {
      add("sign.fixed", t("Подпиши за фиксиран хонорар", "Sign for a fixed fee"), contractConflict,
        t("Хонорар при завършване €" + Math.round(fee / 100) + ".", "Fee on completion €" + Math.round(fee / 100) + "."));
      if (offer.project.medium !== "theatre" && !adult) add("sign.rights", t("Приеми хонорар с права за преизлъчване", "Sign with reuse royalties"), contractConflict);
    }
    add("decline", t("Откажи предложението", "Decline the offer"));
    return {facts, actions};
  }
  if (life.age >= 16) {
    for (const project of slate(life, state)) {
      if (life.age < 18 && project.medium !== "theatre") continue;
      add("audition." + project.id, t("Кастинг: " + project.title.bg, "Audition: " + project.title.en),
        blocked || (marked.filter(value => value.startsWith("audition.")).length >= 3 ? notEnough : undefined)
          || (skillFor(life, state, project.medium) < rankRequires[project.role] - 6
            ? t("Подготви умението и портфолиото си.", "Build your skill and reel first.") : undefined), projectText(project));
    }
  }
  return {facts, actions};
}

function applyActorV1(life: GameState, previous: ActorState | undefined, id: string, _input?: string): PremiumUpdate<ActorState> | null {
  const state = previous ?? initialActor(life);
  const valid = actorViewV1(life, state).actions.find(candidate => candidate.id === id);
  if (!valid || valid.disabled) return null;
  const set = (patch: Partial<ActorState>, text: Text): PremiumUpdate<ActorState> =>
    ({state: {...state, ...patch, usedAge: life.age, used: [...actorUsedNow(life, state), id]}, text});

  if (id.startsWith("audition.")) {
    const project = slate(life, state).find(candidate => candidate.id === id.slice("audition.".length));
    if (!project) return null;
    const skill = skillFor(life, state, project.medium);
    const competition = pathRoll(life, "premium-actor:competition:" + project.id);
    const opportunities = pathRoll(life, "premium-actor:casting:" + project.id);
    const quality = skill + state.reliability * .18 + Number(state.connections.includes(project.medium)) * 4;
    const offered = opportunities < limit(.74 + (quality - rankRequires[project.role]) * .007 - competition * .22, .21, .96);
    return offered ? set({offer: {project, at: life.age}},
      t("Получи оферта за „" + project.title.bg + "“.", "You received an offer for “" + project.title.en + "”."))
      : set({skill: Math.min(100, state.skill + 2)}, t("Ролята отиде при друг актьор. Получи конкретна бележка за следващия кастинг.",
        "The role went to another actor. You received feedback for the next audition."));
  }

  if (id.startsWith("sign.")) {
    const project = state.offer?.project;
    if (!project) return null;
    const rights = id === "sign.rights";
    const flex = id === "sign.flex";
    const fee = Math.floor(project.fee * (rights ? .85 : flex ? .94 : 1));
    return set({offer: undefined, contract: {...project, fee, rights, due: Math.max(life.age + project.years - 1 + Number(flex), project.adaptationDue ?? 0),
      quality: Math.min(64, 28 + Math.round(skillFor(life, state, project.medium) * .41)), press: 0, changedDates: flex}},
      t("Подписа за „" + project.title.bg + "“.", "You signed for “" + project.title.en + "”."));
  }

  switch (id) {
    case "train.stage": return set({skill: Math.min(100, state.skill + 7),
      specialties: {...state.specialties, theatre: Math.min(40, state.specialties.theatre + 5)}},
      t("Репетира монолог и изпробва ново сценично движение.", "You rehearsed a monologue and tried new stage movement."));
    case "train.camera": return set({skill: Math.min(100, state.skill + 6), specialties: {
      ...state.specialties, screen: Math.min(40, state.specialties.screen + 4),
      television: Math.min(40, state.specialties.television + 4), voice: Math.min(40, state.specialties.voice + 4),
    }}, t("Подготви запис и чу разликите между вариантите.", "You recorded a take and reviewed the differences."));
    case "showreel": return set({showreel: true}, t("Подреди актьорско портфолио.", "You prepared an acting reel."));
    case "agent": return set({represented: true}, t("Агент те представлява за следващите кастинги.", "An agent now represents you for auditions."));
    case "permit": return set({}, t("Продукцията уреди разрешението и медицинската проверка.", "The production arranged the permit and medical check."));
    case "decline": return set({offer: undefined}, t("Отказа предложената роля.", "You turned down the role."));
    case "leave": return set({contract: undefined, reliability: Math.max(0, state.reliability - 8)},
      t("Екипът потърси заместник за ролята ти.", "The crew looked for a replacement for your role."));
    default: {
      const contract = state.contract;
      if (!contract) return null;
      if (id === "rehearse" || id === "notes") return set({contract: {...contract, quality: Math.min(100, contract.quality + (id === "rehearse" ? 13 : 9))},
        skill: Math.min(100, state.skill + 2)}, t("Подготви сцената и повиши качеството на изпълнението.",
        "You prepared the scene and improved the performance."));
      if (id === "reschedule") return set({contract: {...contract, due: contract.due + 1, changedDates: true}},
        t("Продукцията премести датите с една година.", "The production moved its dates by a year."));
      if (id === "press") return set({contract: {...contract, press: contract.press + 1}},
        t("Представи продукцията пред нова публика.", "You presented the production to a new audience."));
      return null;
    }
  }
}

function closeActorV1(life: GameState, state: ActorState, ended: boolean): PremiumYear<ActorState> {
  const events: {id: string; text: Text}[] = [];
  let cashDelta = state.renewals.filter(item => item.until >= life.age).reduce((sum, item) => sum + item.annual, 0);
  let next: ActorState = {...state, offer: undefined, renewals: state.renewals.filter(item => item.until > life.age)};
  const jobConflicts = life.path?.work.job?.special?.kind === "actor";
  const contract = state.contract;
  if (contract && ended) {
    next.contract = undefined;
    events.push({id: "production-end." + contract.id, text: t("Ролята в „" + contract.title.bg + "“ ще бъде преразпределена от екипа.",
      "The crew will recast the role in “" + contract.title.en + "”.")});
  } else if (contract && contract.due <= life.age) {
    if (schedule(life) || onMaternityLeave(life) || jobConflicts || officeBusy(life)) {
      next.contract = {...contract, due: life.age + 1};
      events.push({id: "production-delay." + contract.id, text: t("Работата по „" + contract.title.bg + "“ е отложена заради друг ангажимент.",
        "Work on “" + contract.title.en + "” was delayed by another commitment.")});
    } else {
      const reviews = Math.round(limit(contract.quality + (pathRoll(life, "premium-actor:reviews:" + contract.id) - .5) * 48, 0, 100));
      const demand = pathRoll(life, "premium-actor:reviews-demand:" + contract.id);
      const creator = life.premium?.creator;
      const boycott = creator?.crisis?.stage === "boycott";
      const reachedAudience = creator && !boycott ? Math.min(10, Math.log10(1 + creator.audience.core) * 2) : 0;
      const popular = demand * 63 + contract.press * 9 + contract.role * 5 + reachedAudience - (boycott ? 6 : 0) >= 56;
      const award = contract.role >= 2 && reviews >= 76 && pathRoll(life, "premium-actor:award:" + contract.id) > .41;
      const earned = contract.fee;
      cashDelta += earned;
      next = {
        ...next, contract: undefined,
        credits: [...next.credits, {projectId: contract.id, title: contract.title, medium: contract.medium,
          year: life.age, role: contract.role, reviews, popular}].slice(-160),
        awards: next.awards + Number(award),
        reputation: Math.round(limit(next.reputation + (reviews >= 72 ? 14 : reviews >= 45 ? 10 : 4) + Number(award) * 6, 0, 100)),
        reliability: Math.min(100, next.reliability + (contract.changedDates ? 2 : 5)),
        connections: reviews >= 65 && !next.connections.includes(contract.medium) ? [...next.connections, contract.medium] : next.connections,
        renewals: contract.rights && popular ? [...next.renewals, {id: contract.id, until: life.age + 3, annual: Math.floor(contract.fee * .17)}] : next.renewals,
      };
      const response = popular ? t("Публиката хареса продукцията.", "The audience liked the production.")
        : t("Премиерата привлече нишова публика.", "The premiere drew a niche audience.");
      events.push({id: "release." + contract.id, text: t("Премиера на „" + contract.title.bg + "“. Критика " + reviews + ". " + response.bg,
        "Premiere of “" + contract.title.en + "”. Reviews " + reviews + ". " + response.en)});
      if (award) events.push({id: "award." + contract.id, text: t("„" + contract.title.bg + "“ ти донесе актьорско отличие.",
        "“" + contract.title.en + "” earned you an acting distinction.")});
    }
  }
  return {state: {...next, receipts: state.receipts + cashDelta}, cashDelta, events};
}

export function actorView(life: GameState, state?: ActorState, rules: 1 | 2 = 1): PremiumView {
  return rules === 2 ? actorViewV2(life, state) : actorViewV1(life, state);
}

export function applyActor(life: GameState, state: ActorState | undefined, id: string, input?: string, rules: 1 | 2 = 1): PremiumUpdate<ActorState> | null {
  return rules === 2 ? applyActorV2(life, state, id) : applyActorV1(life, state, id, input);
}

export function closeActor(life: GameState, state: ActorState, ended: boolean, rules: 1 | 2 = 1): PremiumYear<ActorState> {
  return rules === 2 ? closeActorV2(life, state, ended) : closeActorV1(life, state, ended);
}
