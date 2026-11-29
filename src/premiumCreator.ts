import { cities } from "./cities.ts";
import type { GameState, Text } from "./engine.ts";
import { pathRoll } from "./pathActions.ts";
import { pathText as t } from "./pathCatalog.ts";
import {
  applyCreator as applyLegacy, beginCrisis, brands, closeCreator as closeLegacy, creatorRank, creatorReach,
  creatorRoster, creatorUnderBoycott, creatorView as viewLegacy, followBack, messages, normalise, offerDetails, publish,
  shrink, titleInput, topics, type CreatorState as LegacyState,
} from "./premiumCreatorLegacy.ts";
import type { PremiumAction, PremiumAgendaEvent, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { commerceRestricted } from "./premiumPolitics.ts";
import { independentPay, range } from "./specialCareerTypes.ts";

export { creatorRank, creatorReach, creatorRoster, creatorUnderBoycott };

type BrandId = keyof typeof brands;
type CreatorId = typeof creatorRoster[number]["id"];
type Message = keyof typeof messages | "sponsor" | "collab";
type Goal = "reach" | "loyalty";
type Cohort = keyof LegacyState["audience"];
type Mood = "enthusiastic" | "interested" | "divided" | "skeptical";
type Reaction = { cohort: Cohort; mood: Mood; followersGained: number; followersLost: number };
type Collaboration = {
  stage: "pending" | "offered" | "signed" | "declined" | "released";
  age: number;
  until: number;
};
type Claim = { age: number; original: boolean; views: number };
type Expansion = {
  goal: Goal;
  changedGoalAge?: number;
  memberships?: boolean;
  patterns: Record<string, { age: number; intensity: number }>;
  reactions?: readonly Reaction[];
  collaborations: Partial<Record<CreatorId, Collaboration>>;
  calendarAge?: number;
  meetAge?: number;
  remixAge?: number;
  claim?: Claim;
  officeSuspendedAt?: number;
  rejected: Partial<Record<BrandId, number>>;
  rankChange?: Text;
  localCampaign?: { age: number; brand: BrandId };
  campaignSignedAge?: number;
  sponsorCorrection?: { age: number; deal: LegacyState["deals"][number] };
  commissionedProjects?: readonly string[];
};
type ReleasePromotion = { projectId: string; age: number; views: number };
export type CreatorState = LegacyState & { expansion?: Expansion; releasePromotions?: ReleasePromotion[] };
type ActiveState = CreatorState & { expansion: Expansion };
type Entry = { action: PremiumAction; run: (input?: string) => PremiumUpdate<CreatorState> | null };
type Add = (id: string, label: Text, run: Entry["run"], detail?: Text, disabled?: Text, input?: Text) => void;

const textWith = (format: (language: keyof Text) => string) => t(format("bg"), format("en"));
const numerals = { bg: new Intl.NumberFormat("bg-BG"), en: new Intl.NumberFormat("en") };
const euro = { style: "currency", currency: "EUR" } as const;
const euros = { bg: new Intl.NumberFormat("bg-BG", euro), en: new Intl.NumberFormat("en", euro) };
const num = (value: number, language: keyof Text) => numerals[language].format(value);
const money = (cents: number, language: keyof Text) => euros[language].format(cents / 100);
const cohortLabels: Record<Cohort, Text> = {
  core: t("Лоялни", "Core"), casual: t("Редовни", "Regular"), new: t("Нови", "New"),
};
const categoryLabels = {
  lifestyle: t("Начин на живот", "Lifestyle"), media: t("Медии и култура", "Media and culture"),
  sports: t("Спорт", "Sports"),
};
const moods: Record<Mood, Record<Cohort, Text>> = {
  enthusiastic: {
    core: t("„Ето за това си тук от години.“", "“This is why I still follow you.”"),
    casual: t("„Пратих го на един приятел.“", "“I sent this to a friend.”"),
    new: t("„Тъкмо те открих и оставам.“", "“I just found you and I'm staying.”"),
  },
  interested: {
    core: t("„Иска ми се да видя продължение.“", "“I'd like to see a follow-up.”"),
    casual: t("„Запазвам си го.“", "“Saving this for later.”"),
    new: t("„Може да погледна и другите клипове.“", "“I'll check out some of your other posts.”"),
  },
  divided: {
    core: t("„Харесва ми идеята, макар да не съм съгласен с всичко.“", "“I like the idea, though I disagree with parts of it.”"),
    casual: t("„Коментарите са на два лагера.“", "“The comments are split in two.”"),
    new: t("„Още не знам какво да мисля за този канал.“", "“I don't know what to make of this channel yet.”"),
  },
  skeptical: {
    core: t("„Това вече го гледахме.“", "“We've seen this before.”"),
    casual: t("„Предишните ти публикации ми харесваха повече.“", "“I liked your earlier posts more.”"),
    new: t("„Този клип не е за мен.“", "“This clip isn't for me.”"),
  },
};
const localEvents = [
  { id: "market", topic: "fashion", title: t("Базар на местни творци", "Local makers’ market") },
  { id: "stage", topic: "everyday", title: t("Вечер на отворения микрофон", "Open mic evening") },
  { id: "library", topic: "culture", title: t("Фестивал на книгата", "Book festival") },
  { id: "walk", topic: "sport", title: t("Градски поход", "City walk") },
  { id: "museum", topic: "curiosities", title: t("Ден на отворените врати в музея", "Museum open day") },
] as const;
const brandIds = Object.keys(brands) as BrandId[];
const rankRules = [
  { rank: "nano", title: t("Нано инфлуенсър", "Nano creator"), audience: 1000, seasons: 0, trust: 0, engagement: 0 },
  { rank: "micro", title: t("Микро инфлуенсър", "Micro creator"), audience: 10_000, seasons: 2, trust: 0, engagement: 25 },
  { rank: "macro", title: t("Макро инфлуенсър", "Macro creator"), audience: 50_000, seasons: 3, trust: 48, engagement: 35 },
  { rank: "star", title: t("Звезда", "Star"), audience: 250_000, seasons: 5, trust: 55, engagement: 42 },
] as const;
const rankNames = { new: t("Начинаещ", "New creator"), nano: rankRules[0].title, micro: rankRules[1].title,
  macro: rankRules[2].title, star: rankRules[3].title };

function active(life: GameState, state: CreatorState): ActiveState {
  return { ...normalise(state, life.age), expansion: state.expansion ?? {
    goal: "reach", patterns: {}, collaborations: {}, rejected: {},
  } };
}

function calendar(life: GameState) {
  // A character's starting point is seeded and the schedule advances even after missed seasons.
  const offset = pathRoll({ ...life, age: 0 }, "creator-calendar." + life.city);
  const position = (size: number) => (Math.floor(offset * size) + life.age) % size;
  return {
    event: localEvents[position(localEvents.length)],
    brand: brandIds[position(brandIds.length)],
    guest: creatorRoster[position(creatorRoster.length)],
    city: cities[life.city].name,
  };
}

const coreShare = (state: CreatorState) => state.audience.core / Math.max(1, creatorReach(state));
function nicheReady(state: ActiveState) {
  return state.expansion.goal === "loyalty" && state.audience.core >= 240 && coreShare(state) >= .45 &&
    state.trust >= 66 && state.engagement >= 48 && state.publishedYears + Number(state.year.posts > 0) >= 2;
}

function rankNeeds(state: CreatorState, rule: typeof rankRules[number]) {
  const seasons = state.publishedYears + Number(state.year.posts > 0);
  const requirements: readonly [number, Text][] = [
    [rule.audience - creatorReach(state), t("последователи", "followers")],
    [rule.seasons - seasons, t("години с публикации", "years with posts")],
    [rule.trust - state.trust, t("точки доверие", "trust points")],
    [rule.engagement - state.engagement, t("точки активност", "engagement points")],
  ];
  return requirements.filter(([amount]) => amount > 0)
    .map(([amount, name]) => textWith(language => "+" + num(amount, language) + " " + name[language]));
}

function rankForecast(state: ActiveState): Text {
  const rank = creatorRank(state);
  if (state.expansion.goal === "loyalty") {
    if (nicheReady(state)) return t("Устойчива нишова общност. Можеш да издържаш канала с членство.", "Sustainable niche community. Paid membership can support your channel.");
    return t("За устойчива ниша ти трябват 240 лоялни (45% от публиката), 66 доверие, 48 активност и две активни години.",
      "A sustainable niche requires 240 core followers (45% of the audience), 66 trust, 48 engagement, and two active years.");
  }
  const target = rankRules[rankRules.findIndex(rule => rule.rank === rank) + 1];
  if (!target) return t("Имаш най-високото ниво. Доверието и активността помагат да го запазиш.",
    "You're at the highest tier. Trust and engagement help you retain it.");
  return textWith(language => (language === "bg" ? "Цел „" : "Next tier “") + target.title[language] +
    (language === "bg" ? "“. Остава: " : "”. Still needed: ") + rankNeeds(state, target).map(need => need[language]).join(", ") + ".");
}

function rankChange(before: CreatorState, after: CreatorState): Text | undefined {
  const prior = creatorRank(before);
  const current = creatorRank(after);
  if (prior === current) return undefined;
  const priorIndex = rankRules.findIndex(rule => rule.rank === prior);
  const currentIndex = rankRules.findIndex(rule => rule.rank === current);
  if (currentIndex > priorIndex) return textWith(language => (language === "bg" ? "Достигна ниво " : "Reached tier ") + rankNames[current][language] + ".");
  const unmet = rankNeeds(after, rankRules[priorIndex]);
  return textWith(language => (language === "bg" ? "Рангът спадна до " : "Rank fell to ") + rankNames[current][language] +
    (language === "bg" ? ". За предишния липсват: " : ". Requirement lost: ") + unmet.map(need => need[language]).join(", ") + ".");
}

function withRank(before: ActiveState, after: ActiveState): ActiveState {
  const change = rankChange(before, after);
  return change ? { ...after, expansion: { ...after.expansion, rankChange: change } } : after;
}

const dueThisYear = t("Достъпно до края на тази игрова година.", "Available until the end of this game year.");
const blockedOffice = t("Настоящата публична длъжност спира платените дейности.", "Your current public office pauses paid activity.");
const blockedBoycott = t("Партньорите отказват заради реакцията към канала.", "Partners are declining during the backlash.");
const adultPaid = t("Платените дейности започват на 18 г.", "Paid activity starts at age 18.");
const paidBlock = (life: GameState, state: CreatorState) => life.age < 18 ? adultPaid
  : commerceRestricted(life, 2) ? blockedOffice : creatorUnderBoycott(state) ? blockedBoycott : undefined;


type PostContext = {
  kind?: "event" | "remix" | "release";
  sponsor?: { disclosed: boolean; matches: boolean };
  guest?: typeof creatorRoster[number];
};

function expandedPost(life: GameState, state: ActiveState, message: Message, title: Text, context: PostContext = {}): PremiumUpdate<ActiveState> {
  const base = publish(life, state, message, title, context.guest);
  const priorPost = base.state.last!;
  const pattern = state.topic + "." + (context.kind ?? message);
  const same = state.expansion.patterns[pattern];
  const fatigue = Math.max(0, (same?.intensity ?? 0) - Math.max(0, (life.age - (same?.age ?? life.age) - 1)) * 2);
  const stale = fatigue >= 4;
  const niche = state.expansion.goal === "loyalty";
  const campaign = context.sponsor;
  const inDispute = state.expansion.claim !== undefined;
  const upset = base.state.trust < state.trust - 3 || campaign?.disclosed === false;
  const multiplier = (niche ? .68 : 1) * (1 - Math.min(.67, fatigue * .08)) * (inDispute ? .82 : 1);
  const views = Math.round(priorPost.views * multiplier);
  const moodsForPost: Record<Cohort, Mood> = stale ? { core: "skeptical", casual: "skeptical", new: "interested" }
    : upset ? { core: "divided", casual: "skeptical", new: "skeptical" }
    : campaign?.matches === false ? { core: "skeptical", casual: "divided", new: "interested" }
    : message === "critique" ? { core: "enthusiastic", casual: "divided", new: "skeptical" }
    : niche ? { core: "enthusiastic", casual: "interested", new: "interested" }
    : { core: "interested", casual: "enthusiastic", new: "enthusiastic" };
  const saturation = stale ? Math.min(.09, (fatigue - 3) * .013) : 0;
  const unreported = campaign?.disclosed === false ? .065 : 0;
  const audience = { ...state.audience };
  const reactions: Reaction[] = [];
  const losses = { core: .58, casual: 1, new: 1.4 };
  for (const cohort of Object.keys(audience) as Cohort[]) {
    const mood = moodsForPost[cohort];
    const loss = Math.min(audience[cohort], Math.round(audience[cohort] * (
      (priorPost.lost / Math.max(1, creatorReach(state)) + saturation + unreported) * losses[cohort] +
      (mood === "skeptical" ? .021 : mood === "divided" ? .006 : 0)
    )));
    audience[cohort] -= loss;
    reactions.push({ cohort, mood, followersGained: 0, followersLost: loss });
  }
  const remaining = creatorReach({ ...state, audience });
  const gained = Math.min(Math.max(0, 2_400_000 - remaining), Math.round(priorPost.gained * multiplier * (stale ? .68 : 1)));
  const loyal = niche ? .57 : state.format === "community" ? .44 : state.format === "long" ? .35 : .28;
  const core = Math.round(gained * (upset ? .15 : loyal));
  const fresh = Math.round(gained * (niche ? .19 : .37));
  const distribution = { core, casual: gained - core - fresh, new: fresh };
  for (const reaction of reactions) {
    reaction.followersGained = distribution[reaction.cohort];
    audience[reaction.cohort] += reaction.followersGained;
  }
  const lost = reactions.reduce((sum, reaction) => sum + reaction.followersLost, 0);
  const reason = stale ? t("Повтарящият се формат измори редовната публика.", "Your regular audience is tired of repeated content.")
    : campaign?.disclosed === false ? t("Зрители разпознаха неясно обозначената реклама.", "Viewers noticed that the sponsorship was poorly disclosed.")
    : campaign?.matches === false ? t("Марката раздели публиката.", "The sponsor divided your audience.")
    : priorPost.reaction;
  const trust = range(base.state.trust + (campaign?.disclosed === false ? -21 : campaign?.matches === false ? -8 : stale ? -3 : niche ? 3 : 0));
  const engagement = range(base.state.engagement + (stale ? -6 : niche ? 4 : 0));
  const crisis = campaign?.disclosed === false ? beginCrisis("advertising", life, state, 56)
    : campaign?.matches === false && pathRoll(life, "creator.v2.campaign-fit") > .60 ? beginCrisis("advertising", life, state, 33)
    : base.state.crisis;
  const next: ActiveState = { ...state, ...base.state, audience, crisis, trust, engagement, followers: state.followers,
    last: { ...priorPost, views, gained, lost, reaction: reason },
    year: { ...base.state.year, views: state.year.views + views },
    expansion: { ...state.expansion, reactions, patterns: {
      ...state.expansion.patterns, [pattern]: { age: life.age, intensity: Math.min(10, fatigue + 1) },
    } },
  };
  const response = followBack(life, next, state.topic, views);
  const newFan = response.npc;
  const summary = textWith(language => language === "bg"
    ? "„" + title.bg + "“ · " + num(views, language) + " гледания · +" + num(gained, language) +
      " нови и −" + num(lost, language) + " загубени последователи. " + reason.bg + (newFan ? " " + newFan.name + " те последва." : "")
    : "“" + title.en + "” · " + num(views, language) + " views · +" + num(gained, language) +
      " new and −" + num(lost, language) + " lost followers. " + reason.en + (newFan ? " " + newFan.en + " followed you." : ""));
  return { state: { ...next, followers: response.state.followers }, text: summary };
}

function appendText(first: Text, second: Text): Text {
  return t(first.bg + " " + second.bg, first.en + " " + second.en);
}

function addGoals(life: GameState, state: ActiveState, add: Add) {
  const { expansion } = state;
  const target = expansion.goal === "reach" ? "loyalty" : "reach";
  add("goal." + target, target === "loyalty" ? t("Развивай лоялна ниша", "Build a loyal niche")
    : t("Гони широк обхват", "Build mass reach"), () => ({
    state: { ...state, expansion: { ...expansion, goal: target, changedGoalAge: life.age,
      ...(target === "reach" && { memberships: false }) } },
    text: target === "loyalty" ? t("Заложи на по-малка и по-отдадена публика.", "You chose a smaller, more dedicated audience.")
      : t("Закри членството и насочи канала към широка публика.", "You closed memberships and aimed for a broader audience."),
  }), target === "loyalty" ? t("По-бавен растеж, по-висока лоялност и възможност за платено членство.",
    "Slower growth, more loyalty, and an optional membership program.") : undefined,
  expansion.changedGoalAge === life.age ? t("Вече избра посока тази година.", "You already chose a focus this year.") : undefined);
  if (expansion.goal === "loyalty" && !expansion.memberships) {
    add("membership.enable", t("Открий клуб за членове", "Launch a member club"), () => ({
      state: { ...state, expansion: { ...expansion, memberships: true } },
      text: t("Най-лоялните зрители вече могат да подкрепят канала всеки сезон.",
        "Your most loyal viewers can now support the channel every season."),
    }), rankForecast(state), paidBlock(life, state) ?? (nicheReady(state) ? undefined : rankForecast(state)));
  }
}

function addCollaborations(life: GameState, state: ActiveState, add: Add, postBlock?: Text) {
  for (const npc of creatorRoster) {
    const name = t(npc.name, npc.en);
    const current = state.expansion.collaborations[npc.id];
    const stage = current && current.until >= life.age ? current.stage : undefined;
    const regular = state.following.includes(npc.id) && state.followers.includes(npc.id) && (state.rapport[npc.id] ?? 0) >= 2;
    const refusal = creatorUnderBoycott(state) ? blockedBoycott : undefined;
    const update = (nextStage: Collaboration["stage"], text: Text): PremiumUpdate<CreatorState> => ({
      state: { ...state, expansion: { ...state.expansion, collaborations: { ...state.expansion.collaborations,
        [npc.id]: { stage: nextStage, age: stage ? current!.age : life.age, until: nextStage === "signed" ? life.age + 1 : life.age },
      } } }, text,
    });
    if (!stage) {
      if (!state.following.includes(npc.id) && !state.followers.includes(npc.id)) continue;
      add("collab." + npc.id, textWith(language => (language === "bg" ? "Покани " : "Invite ") + name[language]), () =>
        update("pending", textWith(language => language === "bg" ? name.bg + " получи поканата." : name.en + " received your invitation.")),
      dueThisYear, refusal ?? (regular ? undefined : t("Трябват взаимно следване и два разговора.",
        "Follow each other and interact twice before inviting them.")));
    }
    if (stage === "pending") {
      add("collab.answer." + npc.id, textWith(language => (language === "bg" ? "Провери отговора: " : "Check reply: ") + name[language]), () => {
        const accepts = regular && (state.topic === npc.topic || pathRoll(life, "creator.v2.collab." + npc.id) > .53);
        return update(accepts ? "offered" : "declined", accepts
          ? t("Получихте идея за снимки и срок. Можеш да я договориш.", "They proposed a shoot and a deadline. You can accept the terms.")
          : t("Този път не намерихте обща тема.", "They declined because the pitches did not line up."));
      }, undefined, refusal);
    }
    if (stage === "offered") {
      add("collab.sign." + npc.id, textWith(language => (language === "bg" ? "Договори общ клип с " : "Book a shoot with ") + name[language]),
        () => update("signed", t("Уговорихте един общ клип без такса до края на следващата година.",
          "You agreed to one shared video, with no fee, by the end of next year.")),
        t("Един клип без такса, достъпен до края на следващата година.", "One video with no fee, due by the end of next year."), refusal);
    }
    if (stage === "signed") {
      const used = state.year.collab ? t("Вече публикува общ клип тази година.", "You already released a shared video this year.") : undefined;
      add("collab.publish." + npc.id, textWith(language => (language === "bg" ? "Пусни общия клип с " : "Release the video with ") + name[language]),
        () => {
          const post = expandedPost(life, state, "collab", textWith(language => language === "bg"
            ? "Два канала, една история с " + name.bg : "Two channels, one story with " + name.en), { guest: npc });
          return { ...post, state: { ...post.state, year: { ...post.state.year, collab: true },
            expansion: { ...post.state.expansion, collaborations: { ...post.state.expansion.collaborations,
              [npc.id]: { ...current!, stage: "released" },
            } } } };
        }, undefined, refusal ?? postBlock ?? used);
    }
  }
}

function relatedReleases(life: GameState) {
  const recent = (age: number) => life.age - age >= 0 && life.age - age <= 1;
  const actor = life.premium?.actor;
  const credit = actor?.credits.filter(item => recent(item.year)).at(-1);
  const upcoming = actor?.contract?.due === life.age && !actor.contract.pauseReason ? actor.contract : undefined;
  const works = life.premium?.writer?.works ?? [];
  const book = works.filter(work => work.stage === "published" && work.releaseAge !== undefined && recent(work.releaseAge)).at(-1);
  const canCommission = (projectId: string) => works.some(work => work.licenses?.some(license =>
    license.age <= life.age && life.age <= license.until && license.format !== "translation" &&
    (license.projectId === projectId || work.id === projectId)));
  return [
    ...(credit ? [{ source: "actor", projectId: credit.projectId, title: credit.title, licensed: canCommission(credit.projectId) }] : []),
    ...(book ? [{ source: "writer", projectId: book.id, title: t(book.title, book.title), licensed: canCommission(book.id) }] : []),
    ...(upcoming ? [{ source: "preview", projectId: upcoming.id, title: upcoming.title, licensed: canCommission(upcoming.id) }] : []),
  ];
}

function addReleases(life: GameState, state: ActiveState, add: Add, postBlock?: Text) {
  const used = state.year.sharedRelease ? t("Вече представи творба тази година.", "You already shared a release this year.") : undefined;
  for (const release of relatedReleases(life)) {
    const modes = ["organic", "boost", "commission"] as const;
    for (const mode of modes) {
      if (release.source === "preview" && mode === "organic" || mode === "commission" && !release.licensed) continue;
      const expense = mode === "boost" ? 18_000 : 0;
      const fee = mode === "commission" ? independentPay(45_000) : undefined;
      const commissioned = state.expansion.commissionedProjects ?? [];
      const label = mode === "commission" ? t("Изпълни поръчка за промоция на ", "Run a commissioned promotion for ")
        : release.source === "preview" ? t("Промотирай преди премиерата ", "Promote before release: ")
        : mode === "boost" ? t("Промотирай с бюджет ", "Boost with a budget: ") : t("Представи ", "Share ");
      const suffix = mode === "boost" ? "promote." : mode === "commission" ? "commission." : "";
      add("post.release." + suffix + release.source, textWith(language => label[language] + release.title[language]), () => {
        const post = expandedPost(life, state, "story", mode !== "organic"
          ? textWith(language => (language === "bg" ? "Обозначена промоция: " : "Disclosed promotion: ") + release.title[language])
          : release.title, { kind: "release" });
        const organic = post.state.last!.views;
        const views = organic + (mode === "organic" ? 0 : Math.round(organic * .7 + 1500));
        const before = state.releasePromotions ?? [];
        const cashDelta = expense ? -expense : fee?.net;
        const financial = fee ? textWith(language => language === "bg" ? "Получено възнаграждение " + money(fee.net, language) + "."
          : "Received " + money(fee.net, language) + " for the promotion.") : undefined;
        const exposure = mode === "organic" ? post.text : appendText(post.text, textWith(language => language === "bg"
          ? "Обозначената промоция доведе общо " + num(views, language) + " гледания."
          : "The disclosed promotion brought the total to " + num(views, language) + " views."));
        return { ...post, ...(cashDelta && { cashDelta }), state: {
          ...post.state, last: { ...post.state.last!, views },
          year: { ...post.state.year, sharedRelease: true, views: post.state.year.views + views - organic },
          releasePromotions: [...before.filter(item => item.age >= life.age - 2), { projectId: release.projectId, age: life.age, views }],
          ...(fee && { earnings: [...post.state.earnings, { age: life.age, source: "project-commission",
            gross: fee.gross, paid: fee.net }],
            expansion: { ...post.state.expansion, commissionedProjects: [...commissioned, release.projectId] },
          }),
        }, text: financial ? appendText(exposure, financial) : exposure };
      }, mode === "boost" ? t("€180. Промоция с видимо обозначение и отчетен обхват.", "€180. Clearly marked promotion with measured reach.")
        : mode === "commission" ? t("Продуцентът финансира обозначена публикация с €450 бруто.", "The producer pays €450 gross for a disclosed promotion.") : undefined,
      postBlock ?? used ?? (mode !== "organic" ? paidBlock(life, state) ?? (expense > 0 && expense > life.cash
        ? t("Трябват €180 за обозначеното промотиране.", "You need €180 for the disclosed promotion.")
        : fee && commissioned.includes(release.projectId)
          ? t("Този продуцент вече плати за промоция на творбата.", "The producer already commissioned this title.") : undefined) : undefined));
    }
  }
}


function sponsorDetail(life: GameState, brandId: BrandId, gross: number, exclusivity: number, local = false) {
  const brand = brands[brandId];
  const category = categoryLabels[brand.category];
  const city = cities[life.city].name;
  return textWith(language => language === "bg"
    ? (local ? city.bg + " · " : "") + category.bg + " · " + money(gross, language) +
      " бруто за една обозначена публикация до края на годината на " + life.age + " г. " +
      (exclusivity ? "Ексклузивност до края на годината на " + (life.age + exclusivity) + " г." : "Без ексклузивност.")
    : (local ? city.en + " · " : "") + category.en + " · " + money(gross, language) +
      " gross for one disclosed post due by the end of age " + life.age + ". " +
      (exclusivity ? "Exclusivity through age " + (life.age + exclusivity) + "." : "Non-exclusive."));
}

function honorCampaign(life: GameState, post: PremiumUpdate<ActiveState>, deal: LegacyState["deals"][number],
  kind: "posted" | "corrected"): PremiumUpdate<CreatorState> {
  const { state } = post;
  const pay = independentPay(kind === "corrected" ? Math.round(deal.gross * .72) : deal.gross);
  return { ...post, cashDelta: pay.net,
    state: { ...state, deals: [], expansion: { ...state.expansion, sponsorCorrection: undefined,
      officeSuspendedAt: undefined, campaignSignedAge: undefined },
      exclusive: deal.exclusivity ? { ...state.exclusive, [deal.category]: { brand: deal.brand, until: life.age + deal.exclusivity } } : state.exclusive,
      earnings: [...state.earnings, { age: life.age, source: deal.brand, gross: pay.gross, paid: pay.net }] },
    text: appendText(post.text, textWith(language => language === "bg" ? "По договора получи " + money(pay.net, language) + "."
      : "You received " + money(pay.net, language) + " under the contract.")),
  };
}

function addSponsorship(life: GameState, state: ActiveState, add: Add, postBlock?: Text) {
  const { expansion, year } = state;
  const restriction = paidBlock(life, state);
  const featured = calendar(life).brand;
  for (const brandId of brandIds) {
    const brand = brands[brandId];
    const baseOffer = offerDetails(brandId, state);
    const lock = state.exclusive[brand.category];
    const activeLock = lock && lock.until >= life.age && lock.brand !== brandId ? lock : undefined;
    for (const local of (brandId === featured ? [false, true] : [false])) {
      const value = Math.round(baseOffer.gross * (local ? 1.22 : 1));
      const key = local ? "calendar.campaign" : "sponsor.sign." + brandId;
      const commercial = year.sponsored || state.deals.length || expansion.sponsorCorrection
        ? t("Вече имаш избрана кампания тази година.", "You already selected a campaign for this year.") : undefined;
      const conflict = activeLock ? textWith(language => language === "bg"
        ? "Категория „" + categoryLabels[brand.category].bg + "“ е запазена за „" + brands[activeLock.brand].name.bg +
          "“ до края на " + activeLock.until + " г. Пропусната оферта: " + money(value, language) + " бруто. Откажи тази оферта или избери друга категория."
        : "The " + categoryLabels[brand.category].en + " category belongs to " + brands[activeLock.brand].name.en +
          " through age " + activeLock.until + ". Forgone offer: " + money(value, language) + " gross. Decline or choose another category.") : undefined;
      const low = creatorReach(state) < brand.minimum || state.trust < 48 || state.engagement < 25
        ? textWith(language => language === "bg" ? "Трябват " + num(brand.minimum, language) + " последователи, 48 доверие и 25 активност."
          : "Requires " + num(brand.minimum, language) + " followers, 48 trust, and 25 engagement.") : undefined;
      const passed = expansion.rejected[brandId] === life.age
        ? t("Отказа тази оферта за текущата година.", "You declined this offer for the current year.") : undefined;
      add(key, textWith(language => (language === "bg" ? local ? "Местна кампания с " : "Договор с "
        : local ? "Local campaign with " : "Sign with ") + brand.name[language]), () => ({
        state: { ...state, deals: [{ brand: brandId, category: brand.category, gross: value, exclusivity: brand.exclusivity }],
          year: { ...year, sponsored: true }, expansion: { ...expansion, campaignSignedAge: life.age,
            ...(local && { localCampaign: { age: life.age, brand: brandId } }) } },
        text: t("Подписа договор. Възнаграждението се начислява след обозначената публикация.",
          "You signed the agreement. Payment follows the disclosed post."),
      }), sponsorDetail(life, brandId, value, brand.exclusivity, local), restriction ?? conflict ?? commercial ?? low ?? passed);
      if (activeLock && !passed && !local) {
        add("sponsor.decline." + brandId, textWith(language => (language === "bg" ? "Откажи офертата на " : "Decline the offer from ") +
          brand.name[language]), () => ({
          state: { ...state, expansion: { ...expansion, rejected: { ...expansion.rejected, [brandId]: life.age } } },
          text: t("Запази действащия договор и отказа застъпващата се оферта.", "You kept the existing agreement and declined the conflicting offer."),
        }), conflict);
      }
    }
  }
  const deal = state.deals[0];
  if (deal) {
    const info = sponsorDetail(life, deal.brand, deal.gross, deal.exclusivity, expansion.localCampaign?.age === life.age);
    const brand = brands[deal.brand];
    if (deal.exclusivity && !deal.negotiated) add("sponsor.negotiate", t("Поискай сделка без ексклузивност", "Ask for a non-exclusive deal"), () => {
      const accepted = state.trust >= 65 || pathRoll(life, "premium.creator.counter." + deal.brand) >= .45;
      return { state: { ...state, deals: [{ ...deal, negotiated: true, ...(accepted && { exclusivity: 0, gross: Math.round(deal.gross * .76) }) }] },
        text: accepted ? t("Марката прие по-ниска сума без ексклузивност.", "The brand accepted a lower fee without exclusivity.")
          : t("Марката настоя за първоначалните условия.", "The brand kept its original terms.") };
    }, info, restriction);
    for (const disclosed of [true, false]) {
      const title = textWith(language => (language === "bg" ? disclosed ? "Платено партньорство с " : "Моята находка от "
        : disclosed ? "Paid partnership with " : "My find from ") + brand.name[language]);
      const matches = deal.category === "sports" ? state.topic === "sport"
        : deal.category === "media" ? state.topic !== "sport" && state.topic !== "fashion" : state.topic !== "curiosities";
      add(disclosed ? "sponsor.publish" : "sponsor.publish.unclear", disclosed
        ? t("Публикувай с ясно обозначено партньорство", "Clearly disclose and publish")
        : t("Пусни без ясно обозначение", "Publish without clear disclosure"), () => {
        const post = expandedPost(life, state, "sponsor", title, { sponsor: { disclosed, matches } });
        if (disclosed) return honorCampaign(life, post, deal, "posted");
        return { ...post, state: { ...post.state, deals: [], expansion: { ...post.state.expansion,
          sponsorCorrection: { age: life.age, deal }, officeSuspendedAt: undefined } },
        text: appendText(post.text, t("Марката задържа плащането и поиска ясно обозначена корекция.",
          "The brand withheld payment and requested a properly disclosed correction.")) };
      }, disclosed ? info : t("Рискуваш доверие, отписвания и задържане на цялото възнаграждение.",
        "You risk losing trust, followers, and the entire payment."), restriction ?? postBlock);
    }
    add("sponsor.withdraw", t("Откажи активната кампания", "Withdraw from the active campaign"), () => ({
      state: { ...state, deals: [], year: { ...year, sponsored: false },
        expansion: { ...expansion, officeSuspendedAt: undefined, campaignSignedAge: undefined } },
      text: t("Кампанията отпадна без публикация и плащане.", "The campaign was dropped without a post or fee."),
    }), info);
  }
  const remedy = expansion.sponsorCorrection;
  if (remedy?.age === life.age) {
    const title = t("Корекция и ясно обозначение", "Correct and disclose the sponsorship");
    const paid = textWith(language => language === "bg"
      ? "След корекция се начисляват " + money(Math.round(remedy.deal.gross * .72), language) + " бруто."
      : "Successful correction pays " + money(Math.round(remedy.deal.gross * .72), language) + " gross.");
    add("sponsor.correct", title, () => {
      const pressure = Math.max(0, (state.crisis?.pressure ?? 0) - 35);
      const nextCrisis = state.crisis?.kind !== "advertising" ? state.crisis : pressure <= 16 ? undefined
        : { ...state.crisis, pressure, stage: pressure >= 82 ? "paused" as const : pressure >= 58 ? "boycott" as const : "backlash" as const };
      const next = { ...state, crisis: nextCrisis, trust: range(state.trust + 10), engagement: range(state.engagement + 3) };
      return honorCampaign(life, { state: next, text: t("Означи старата публикация и обясни промяната публично.",
        "You labeled the old post and explained the correction publicly.") }, remedy.deal, "corrected");
    }, paid, life.age < 18 ? adultPaid : commerceRestricted(life, 2) ? blockedOffice : undefined);
    add("sponsor.correction.withdraw", t("Прекрати спорната кампания", "End the disputed campaign"), () => ({
      state: { ...state, expansion: { ...expansion, sponsorCorrection: undefined, campaignSignedAge: undefined } },
      text: t("Прекрати кампанията. Марката запази възнаграждението.", "You ended the campaign. The brand kept its payment."),
    }), dueThisYear);
  }
  if (!state.ads) add("ads.enable", t("Включи реклами на канала", "Turn on channel advertising"), () => ({
    state: { ...state, ads: true }, text: t("Каналът започна да събира приходи от реклами.", "Your channel started earning ad revenue."),
  }), undefined, restriction ?? (creatorReach(state) < 1000 || state.trust < 45 || year.views < 2500
    ? t("Трябват 1 000 последователи, 45 доверие и 2 500 гледания тази година.",
      "Requires 1,000 followers, 45 trust and 2,500 views this year.") : undefined));
}

function addCalendar(life: GameState, state: ActiveState, add: Add, postBlock?: Text) {
  const { event, city, guest } = calendar(life);
  const { expansion } = state;
  const name = t(guest.name, guest.en);
  add("calendar.meet." + guest.id, textWith(language => (language === "bg" ? "Срещни " : "Meet ") + name[language]), () => ({
    state: { ...state, rapport: { ...state.rapport, [guest.id]: Math.min(4, (state.rapport[guest.id] ?? 0) + 2) },
      expansion: { ...expansion, meetAge: life.age } },
    text: textWith(language => language === "bg"
      ? "Обсъди идеи с " + name.bg + ". Срещата улеснява бъдеща покана за общ клип."
      : "You discussed ideas with " + name.en + ". The meeting makes a future invitation easier."),
  }), dueThisYear, creatorUnderBoycott(state) ? blockedBoycott : expansion.meetAge === life.age
    ? t("Вече разговаря с госта на сезона.", "You already met this season's guest.") : undefined);
  const eventTitle = textWith(language => event.title[language] + " · " + city[language]);
  add("calendar.event", textWith(language => (language === "bg" ? "Отрази " : "Cover: ") + event.title[language]), () => {
    const post = expandedPost(life, state, state.topic === event.topic ? "guide" : "story", eventTitle, { kind: "event" });
    return { ...post, state: { ...post.state, expansion: { ...post.state.expansion, calendarAge: life.age },
      trust: range(post.state.trust + (state.topic === event.topic ? 5 : 1)) } };
  }, dueThisYear, postBlock ?? (expansion.calendarAge === life.age
    ? t("Вече отрази събитието.", "You already covered the event.") : undefined));
  const ownTitle = t("Използвай свой запис с коментар", "Use your own footage with commentary");
  const riskyTitle = t("Пусни ремикс с непотвърдени права", "Publish a remix with unverified rights");
  for (const original of [true, false]) {
    const label = original ? ownTitle : riskyTitle;
    add(original ? "post.remix.own" : "post.remix.unverified", label, () => {
      const post = expandedPost(life, state, "comedy", label, { kind: "remix" });
      const notice = pathRoll(life, original ? "creator.v2.copyright.own" : "creator.v2.copyright.remix");
      const flagged = notice > (original ? .76 : .26);
      return { ...post, state: { ...post.state, expansion: { ...post.state.expansion, remixAge: life.age,
        claim: flagged ? { age: life.age, original, views: post.state.last!.views } : undefined } },
      text: flagged ? appendText(post.text, t("Получи авторска претенция. Имаш срок да отговориш.",
        "You received a copyright claim. You have until the deadline to respond.")) : post.text };
    }, original ? t("Пазиш следа за оригиналния материал, ако възникне спор.",
      "You have proof of ownership if footage is flagged.") : t("Претенция може да ограничи обхвата, докато я решиш.",
      "A claim can restrict reach until it is resolved."), postBlock ?? (expansion.claim || expansion.remixAge === life.age
      ? t("Реши текущата претенция или опитай ремикс догодина.", "Resolve the current claim or try another remix next year.") : undefined));
  }
  const claim = expansion.claim;
  if (!claim) return;
  function resolve(text: Text, charge = 0, fee = 0): PremiumUpdate<CreatorState> {
    return { state: { ...state, trust: range(state.trust + fee), expansion: { ...expansion, claim: undefined } }, text,
      ...(charge && { cashDelta: -charge }) };
  }
  add("copyright.replace", t("Замени спорния материал", "Replace the disputed material"), () =>
    resolve(t("Замени материала със собствен запис. Каналът освободи обхвата.", "You used your own footage and the reach restriction was lifted."), 0, 2));
  add("copyright.appeal", t("Обжалвай с оригиналния запис", "Appeal with the original recording"), () =>
    resolve(t("Записът потвърди, че правата са твои. Ограничаващата мярка отпадна.",
      "The recording established that you owned the rights. The restriction was lifted."), 0, 4),
  undefined, claim.original ? undefined : t("Няма приложен собствен запис за доказателство.", "There's no original recording attached as proof."));
  const charge = 14_000;
  if (!claim.original) add("copyright.license", t("Уговори лиценз за ремикса", "License the remix"), () =>
    resolve(t("Уреди лиценза и спорът приключи.", "You licensed the remix and resolved the claim."), charge, 3),
  t("Разход за лиценз €140.", "Licensing fee €140."), life.age < 18 ? adultPaid : life.cash < charge
    ? t("Недостатъчен бюджет за лиценз.", "Insufficient budget for the license.") : undefined);
}

export function creatorAgenda(life: GameState, raw?: CreatorState): readonly PremiumAgendaEvent[] {
  if (!raw || life.finished || life.age < 14) return [];
  const state = active(life, raw);
  const { event, city, guest, brand } = calendar(life);
  const { expansion } = state;
  const agenda: PremiumAgendaEvent[] = [];
  function note(id: string, action: string, title: Text, detail: Text, cause: Text,
    dueAge: number, priority: PremiumAgendaEvent["priority"], resources?: string[]) {
    agenda.push({ id: "creator." + id, pack: "creator", action, title, detail, cause, dueAge, priority, resources });
  }
  if (expansion.calendarAge !== life.age) note("event." + life.age + "." + life.city + "." + event.id, "calendar.event", event.title, city,
    t("Място в местния календар за публикация.", "A local calendar slot for your next post."), life.age, "optional", ["attention", "creator-publication"]);
  const offer = offerDetails(brand, state);
  if (life.age >= 18 && expansion.localCampaign?.age !== life.age) note("campaign." + life.age + "." + life.city + "." + brand,
    "calendar.campaign", brands[brand].name, sponsorDetail(life, brand, Math.round(offer.gross * 1.22), brands[brand].exclusivity, true),
    t("Новата местна оферта изтича в края на годината.", "The local offer expires at the end of the year."), life.age, "optional", ["work", "creator-campaign"]);
  if (expansion.meetAge !== life.age) note("guest." + life.age + "." + guest.id,
    "calendar.meet." + guest.id, t(guest.name, guest.en), topics[guest.topic],
    t("Гостът е в местния календар за сътрудничество.", "The guest is featured on this year's collaboration calendar."),
    life.age, "optional", ["attention", "creator-collaboration"]);
  const deal = state.deals[0];
  if (deal) {
    const due = expansion.officeSuspendedAt === undefined ? life.age : expansion.officeSuspendedAt + 1;
    const unavailable = paidBlock(life, state);
    note("signed." + deal.brand + "." + (expansion.campaignSignedAge ?? life.age), "sponsor.publish", brands[deal.brand].name,
      sponsorDetail({ ...life, age: due }, deal.brand, deal.gross, deal.exclusivity),
      unavailable ?? t("Подписаният договор изисква обозначена публикация.", "The signed agreement requires a disclosed post."),
      due, "deadline", unavailable ? undefined : ["work", "creator-publication", "creator-campaign"]);
  }
  for (const npc of creatorRoster) {
    const record = expansion.collaborations[npc.id];
    if (!record || record.until < life.age || record.stage === "released" || record.stage === "declined") continue;
    const command = record.stage === "pending" ? "answer" : record.stage === "signed" ? "publish" : "sign";
    note("collab." + npc.id + "." + record.age, "collab." + command + "." + npc.id, t(npc.name, npc.en),
      t("Виж условията за общия клип.", "Review the terms for the shared video."),
      t("Поканата или уговорката има краен срок.", "The invitation or agreement has a deadline."),
      record.until, "deadline", creatorUnderBoycott(state) ? undefined : ["work", "creator-publication", "creator-collaboration"]);
  }
  if (expansion.claim) note("copyright." + expansion.claim.age, "copyright.replace", t("Авторска претенция", "Copyright claim"),
    textWith(language => language === "bg" ? num(expansion.claim!.views, language) +
      " гледания. Замени записа, приложи доказателство или уреди лиценз."
      : num(expansion.claim!.views, language) + " views. Replace the footage, show proof, or license it."),
    t("Каналът има намален обхват, докато не решиш спора.", "The channel has reduced reach until you resolve it."),
    expansion.claim.age + 1, "deadline", ["attention", "creator-publication"]);
  if (expansion.sponsorCorrection) note("remedy." + life.age, "sponsor.correct", t("Проверка на реклама", "Sponsorship review"),
    t("Маркирай публикацията ясно, за да получиш част от възнаграждението.", "Disclose the post clearly to recover part of the fee."),
    t("Марката задържа плащането.", "The brand withheld payment."), life.age, "deadline", ["work", "creator-campaign"]);
  return agenda;
}


function entries(life: GameState, state: ActiveState, baseline: PremiumView): Entry[] {
  const result: Entry[] = [];
  if (life.finished || life.age < 14) return result;
  const add: Add = (id, label, run, detail, disabled, input) => {
    result.push({ action: { id, label, detail, disabled, input }, run });
  };
  for (const action of baseline.actions.filter(option =>
    /^(topic\.|follow\.|community\.|crisis\.)/.test(option.id))) {
    result.push({ action, run: input => applyLegacy(life, state, action.id, input) });
  }
  const limit = state.year.posts >= 4 ? t("Използва всички публикации за тази година.", "You used every post this year.") : undefined;
  for (const key of Object.keys(messages) as (keyof typeof messages)[]) {
    const message = messages[key];
    add("post." + key, message.title, input => expandedPost(life, state, key, titleInput(input, message.sample)),
      message.sample, limit, t("Заглавие на публикацията", "Post title"));
  }
  addGoals(life, state, add);
  addCollaborations(life, state, add, limit);
  addReleases(life, state, add, limit);
  addSponsorship(life, state, add, limit);
  addCalendar(life, state, add, limit);
  return result;
}

export function creatorView(life: GameState, raw?: CreatorState, rules: 1 | 2 = 2): PremiumView {
  const baseline = viewLegacy(life, raw);
  if (!raw || rules === 1) return baseline;
  const state = active(life, raw);
  const { expansion } = state;
  const extra: Text[] = [rankForecast(state)];
  if (expansion.rankChange) extra.push(expansion.rankChange);
  if (expansion.reactions?.length) {
    for (const reaction of expansion.reactions) {
      extra.push(textWith(language => cohortLabels[reaction.cohort][language] + " · +" + num(reaction.followersGained, language) +
        " / −" + num(reaction.followersLost, language) + " · " + moods[reaction.mood][reaction.cohort][language]));
    }
  }
  if (expansion.memberships) extra.push(t("Членски клуб е активен. Приходът зависи от лоялната публика, доверието и активния сезон.",
    "The member club is active. Income depends on loyalty, trust, and posting this season."));
  const latest = state.earnings.at(-1);
  if (latest && latest.age !== life.age) extra.push(textWith(language => language === "bg"
    ? "Последен разчет на " + latest.age + " г. · " + money(latest.paid, language) + " изплатени."
    : "Latest settlement at age " + latest.age + " · " + money(latest.paid, language) + " paid."));
  if (expansion.claim) extra.push(textWith(language => language === "bg"
    ? "Авторска претенция. Отговори до края на годината на " + (expansion.claim!.age + 1) + " г."
    : "Copyright claim. Respond by the end of age " + (expansion.claim!.age + 1) + "."));
  return { facts: [...baseline.facts, ...extra], actions: entries(life, state, baseline).map(entry => entry.action) };
}

export function applyCreator(life: GameState, raw: CreatorState | undefined, id: string, input?: string, rules: 1 | 2 = 2): PremiumUpdate<CreatorState> | null {
  if (rules === 1) return applyLegacy(life, raw, id, input);
  if (!raw) {
    const opened = applyLegacy(life, raw, id, input);
    return opened && { ...opened, state: active(life, opened.state) };
  }
  const state = active(life, raw);
  const entry = entries(life, state, viewLegacy(life, state)).find(candidate => candidate.action.id === id);
  if (!entry || entry.action.disabled) return null;
  const update = entry.run(input);
  return update && { ...update, state: withRank(state, active(life, update.state)) };
}

export function settleCreatorOffice(state: CreatorState, resolution: "cancel" | "suspend"): CreatorState {
  const expansion: Expansion = state.expansion ?? { goal: "reach", patterns: {}, collaborations: {}, rejected: {} };
  if (resolution === "suspend" && state.deals.length) return { ...state, expansion: { ...expansion, officeSuspendedAt: state.year.age } };
  return { ...state, deals: [], expansion: { ...expansion, officeSuspendedAt: undefined,
    sponsorCorrection: undefined, campaignSignedAge: undefined } };
}

export function closeCreator(life: GameState, raw: CreatorState, ended: boolean, rules: 1 | 2 = raw.expansion ? 2 : 1): PremiumYear<CreatorState> {
  if (rules === 1 || raw.lastSettledAge === life.age) return closeLegacy(life, raw, ended);
  const state = active(life, raw);
  const { expansion, year } = state;
  const hold = !ended && expansion.officeSuspendedAt === life.age;
  const base = closeLegacy(life, hold ? { ...state, deals: [] } : state, ended, 2);
  const events = [...base.events ?? []];
  const hasClaim = !ended && expansion.claim && life.age >= expansion.claim.age + 1;
  if (hasClaim) events.push({ id: "copyright-expired", text: t(
    "Пропусна срока. Спорната публикация беше свалена и част от зрителите си тръгна.",
    "You missed the deadline. The disputed post was removed and some viewers left.") });
  let collaborations = expansion.collaborations;
  for (const npc of creatorRoster) {
    const record = collaborations[npc.id];
    if (!record || record.until !== life.age || record.stage === "released" || record.stage === "declined" || ended) continue;
    events.push({ id: "missed-collab-" + npc.id, text: textWith(language => language === "bg"
      ? "Пропусна срока за общ клип с " + npc.name + "." : "You missed the collaboration deadline with " + npc.en + ".") });
    collaborations = { ...collaborations, [npc.id]: { ...record, stage: "declined" } };
  }
  const local = calendar(life);
  if (!ended && expansion.calendarAge !== life.age && local.event.topic === state.topic) events.push({
    id: "missed-event-" + local.event.id,
    text: textWith(language => language === "bg" ? "Пропусна местна среща със своята публика в " + local.city.bg + "."
      : "You missed a local opportunity to meet your audience in " + local.city.en + "."),
  });
  if (!ended && expansion.sponsorCorrection?.age === life.age) events.push({
    id: "missed-correction", text: t("Срокът за корекция на рекламата изтече без плащане.", "The disclosure correction expired without payment."),
  });
  const room = nicheReady(state) && state.audience.core > 1 ? Math.min(2000, Math.round(state.audience.core * .06)) : 0;
  const pay = !ended && life.age >= 18 && expansion.memberships && year.posts > 0 && !paidBlock(life, state)
    ? independentPay(room * 2400) : independentPay(0);
  if (pay.net) events.push({ id: "membership", text: textWith(language => language === "bg"
    ? "Членският клуб донесе " + money(pay.net, language) + " за годината."
    : "Your member club paid " + money(pay.net, language) + " for the year.") });
  const previous = base.state;
  const next: ActiveState = {
    ...raw, ...previous, deals: hold ? state.deals : previous.deals,
    audience: hasClaim ? shrink(previous.audience, .065) : previous.audience,
    trust: hasClaim ? range(previous.trust - 9) : previous.trust,
    expansion: { ...expansion, collaborations, claim: ended || hasClaim ? undefined : expansion.claim,
      sponsorCorrection: undefined, officeSuspendedAt: hold ? expansion.officeSuspendedAt : undefined,
      campaignSignedAge: hold ? expansion.campaignSignedAge : undefined },
    earnings: pay.net ? [...previous.earnings, { age: life.age, source: "membership", gross: pay.gross, paid: pay.net }] : previous.earnings,
  };
  const cashDelta = (base.cashDelta ?? 0) + pay.net;
  return { state: withRank(state, next), events, ...(cashDelta && { cashDelta }) };
}

