import type { GameState, Text } from "./engine.ts";
import { pathRoll } from "./pathActions.ts";
import { commerceRestricted } from "./premiumPolitics.ts";
import { pathText as t } from "./pathCatalog.ts";
import type { PremiumAction, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { independentPay, range } from "./specialCareerTypes.ts";

const formats = {
  short: t("Кратки видеа", "Short videos"),
  long: t("Дълги видеа", "Long videos"),
  community: t("Общност и публикации", "Community posts"),
};
const topics = {
  culture: t("Книги и култура", "Books and culture"),
  everyday: t("Хумор и ежедневие", "Comedy and everyday life"),
  fashion: t("Стил и визия", "Style and fashion"),
  curiosities: t("Наука и любопитни факти", "Science and curiosities"),
  sport: t("Спорт и движение", "Sport and fitness"),
};
const messages = {
  guide: { title: t("Дай полезен съвет", "Share a useful tip"), sample: t("Три неща, които ми се искаше да знам по-рано", "Three things I wish I had known earlier") },
  story: { title: t("Разкажи лична история", "Tell a personal story"), sample: t("Историята зад кадъра", "The story behind the scenes") },
  comedy: { title: t("Пусни скеч или сатира", "Post a sketch or satire"), sample: t("Когато кварталът разбере преди теб", "When the neighbourhood finds out before you do") },
  critique: { title: t("Изкажи остро мнение", "Give a sharp opinion"), sample: t("Непопулярното ми мнение за тази тенденция", "My unpopular opinion about this trend") },
};
type Format = keyof typeof formats;
type Topic = keyof typeof topics;
type Message = keyof typeof messages;
type SponsorCategory = "lifestyle" | "media" | "sports";

export const creatorRoster = [
  { id: "alex", name: "Алекс Напетканова", en: "Alex Napetkanova", topic: "fashion", min: 1250, traction: 1.3 },
  { id: "izi", name: "Изи Листова", en: "Izi Listova", topic: "culture", min: 800, traction: 1.15 },
  { id: "slavi", name: "Слави Класацията", en: "Slavi The Rankings", topic: "curiosities", min: 2200, traction: 1.45 },
  { id: "sketch", name: "Пепи и Ицо Скетча", en: "Pepi and Itso Sketch", topic: "everyday", min: 900, traction: 1.25 },
  { id: "kris", name: "Крис Кадъров", en: "Kris Kadurov", topic: "culture", min: 1200, traction: 1.18 },
  { id: "vreslava", name: "Вреслава", en: "Vreslava", topic: "fashion", min: 4500, traction: 1.55 },
  { id: "pripevska", name: "Цветелина Припевска", en: "Tsvetelina Chorus", topic: "everyday", min: 3000, traction: 1.35 },
] as const satisfies readonly { id: string; name: string; en: string; topic: Topic; min: number; traction: number }[];
type CreatorNpc = typeof creatorRoster[number];
type CreatorId = CreatorNpc["id"];

const brands = {
  local: { name: t("Локално Студио", "Local Studio"), category: "lifestyle", minimum: 800, gross: 22_000, exclusivity: 0 },
  review: { name: t("Буква и кадър", "Type and Frame"), category: "media", minimum: 5_000, gross: 110_000, exclusivity: 1 },
  festival: { name: t("Фестивал Кадър", "Frame Festival"), category: "media", minimum: 15_000, gross: 190_000, exclusivity: 0 },
  movement: { name: t("В движение", "In Motion"), category: "sports", minimum: 4_000, gross: 96_000, exclusivity: 1 },
} as const satisfies Record<string, { name: Text; category: SponsorCategory; minimum: number; gross: number; exclusivity: number }>;
type BrandId = keyof typeof brands;
type Cohorts = { core: number; casual: number; new: number };
type CrisisKind = "satire" | "claim" | "rumour" | "advertising";
type Crisis = { kind: CrisisKind; age: number; pressure: number; stage: "backlash" | "boycott" | "paused"; addressed?: boolean };
type Deal = { brand: BrandId; category: SponsorCategory; gross: number; exclusivity: number; negotiated?: boolean };
type Post = { age: number; title: Text; views: number; gained: number; lost: number; reaction: Text };
type Earnings = { age: number; source: "advertising" | "membership" | "project-commission" | BrandId; gross: number; paid: number };
type Year = { age: number; posts: number; views: number; interaction: boolean; rotatedTopic: boolean; sponsored: boolean; collab: boolean; corrected: boolean; sharedRelease: boolean };

export type CreatorState = {
  format: Format;
  topic: Topic;
  audience: Cohorts;
  trust: number;
  engagement: number;
  publishedYears: number;
  joinedAge: number;
  year: Year;
  lastSettledAge?: number;
  last?: Post;
  following: CreatorId[];
  followers: CreatorId[];
  rapport: Partial<Record<CreatorId, number>>;
  deals: Deal[];
  exclusive: Partial<Record<SponsorCategory, { brand: BrandId; until: number }>>;
  earnings: Earnings[];
  crisis?: Crisis;
  ads: boolean;
};

type Entry = { action: PremiumAction; run: (input?: string) => PremiumUpdate<CreatorState> };
const createYear = (age: number): Year => ({ age, posts: 0, views: 0, interaction: false, rotatedTopic: false,
  sponsored: false, collab: false, corrected: false, sharedRelease: false });
const total = ({ core, casual, new: fresh }: Cohorts) => core + casual + fresh;
const numerals = { bg: new Intl.NumberFormat("bg-BG"), en: new Intl.NumberFormat("en") };
const euro = { style: "currency", currency: "EUR" } as const;
const euros = { bg: new Intl.NumberFormat("bg-BG", euro), en: new Intl.NumberFormat("en", euro) };
const number = (value: number, language: keyof Text) => numerals[language].format(value);
const money = (value: number, language: keyof Text) => euros[language].format(value / 100);

const ranks = {
  new: t("Начинаещ", "New creator"),
  nano: t("Нано инфлуенсър", "Nano creator"),
  micro: t("Микро инфлуенсър", "Micro creator"),
  macro: t("Макро инфлуенсър", "Macro creator"),
  star: t("Звезда", "Star"),
};

export function creatorRank(state: CreatorState): keyof typeof ranks {
  const size = total(state.audience);
  const seasons = state.publishedYears + Number(state.year.posts > 0);
  if (size >= 250_000 && seasons >= 5 && state.trust >= 55 && state.engagement >= 42) return "star";
  if (size >= 50_000 && seasons >= 3 && state.trust >= 48 && state.engagement >= 35) return "macro";
  if (size >= 10_000 && seasons >= 2 && state.engagement >= 25) return "micro";
  return size >= 1000 ? "nano" : "new";
}

function open(life: GameState, format: Format): CreatorState {
  const current = life.path?.special?.channel;
  const count = current?.followers ?? 0;
  const core = Math.round(count * .3);
  const casual = Math.round(count * .45);
  return {
    format, topic: current?.niche ?? "everyday", audience: { core, casual, new: count - core - casual },
    trust: current?.trust ?? 55, engagement: 34, publishedYears: 0, joinedAge: life.age, year: createYear(life.age),
    following: [], followers: [], rapport: {}, deals: [], exclusive: {}, earnings: [], ads: false,
  };
}

const crisisLabels = {
  satire: t("Сатирата прозвуча като нападка", "The satire came across as a personal attack"),
  claim: t("Публика оспори твое твърдение", "Viewers challenged one of your claims"),
  rumour: t("Откъс без контекст обиколи каналите", "A clip taken out of context went around"),
  advertising: t("Публиката оспори избора на партньор", "Viewers questioned your choice of sponsor"),
};
const statusNames = {
  backlash: t("Обществен отпор", "Backlash"),
  boycott: t("Бойкот", "Boycott"),
  paused: t("Ограничен обхват", "Distribution restricted"),
};

function normalise(state: CreatorState, age: number): CreatorState {
  return state.year.age === age ? state : { ...state, year: createYear(age) };
}

function shrink(audience: Cohorts, fraction: number): Cohorts {
  return { core: Math.round(audience.core * (1 - fraction * .55)),
    casual: Math.round(audience.casual * (1 - fraction)), new: Math.round(audience.new * (1 - fraction * 1.35)) };
}

function followBack(life: GameState, state: CreatorState, topic: Topic, views: number) {
  if (creatorUnderBoycott(state)) return { state };
  const matching = creatorRoster.filter(npc => npc.topic === topic && !state.followers.includes(npc.id) &&
    (state.following.includes(npc.id) || views >= npc.min * 2) &&
    total(state.audience) >= npc.min && state.trust >= 45);
  const npc = matching.find(candidate => {
    const rapport = state.rapport[candidate.id] ?? 0;
    return rapport >= 2 || pathRoll(life, "premium.creator.followback." + candidate.id + "." + state.year.posts) > .68;
  });
  if (!npc) return { state };
  return { npc, state: { ...state, followers: [...state.followers, npc.id] } };
}

const favorite: Record<Topic, Message> = { culture: "story", everyday: "comedy", fashion: "guide", curiosities: "guide", sport: "guide" };
const formatEffects: Record<Format, { reach: number; loyalty: number }> = {
  short: { reach: 1.35, loyalty: .9 }, long: { reach: .91, loyalty: 1.28 }, community: { reach: .78, loyalty: 1.48 },
};
const audienceComments = {
  guide: t("„Запазвам си го за после.“", "“Saving this for later.”"),
  story: t("„Най-сетне някой го казва от опит.“", "“Finally, someone speaking from experience.”"),
  comedy: t("„Все едно си снимал пред нашия вход.“", "“You could have filmed this outside my own building.”"),
  critique: t("„Една и съща публика го гледа, а чува две различни неща.“", "“Same video, two very different readings.”"),
  sponsor: t("„Поне е ясно, че това е платено.“", "“At least it's clear that it's sponsored.”"),
  collab: t("„Кога ще снимате пак заедно?“", "“When are you two recording again?”"),
};

function beginCrisis(kind: CrisisKind, life: GameState, state: CreatorState, severity: number): Crisis {
  let pressure = range((state.crisis?.pressure ?? 0) * .65 + severity);
  if (state.crisis?.addressed) pressure = range(pressure - 8);
  return { kind, age: life.age, pressure,
    stage: pressure >= 82 ? "paused" : pressure >= 58 ? "boycott" : "backlash" };
}

function publish(
  life: GameState,
  state: CreatorState,
  message: Message | "sponsor" | "collab",
  title: Text,
  npc?: CreatorNpc,
): PremiumUpdate<CreatorState> {
  const key = "premium.creator.post." + state.topic + "." + message + "." + state.year.posts;
  const swing = pathRoll(life, key);
  const audience = total(state.audience);
  const fit = message === favorite[state.topic] || message === "collab" ? 1.25 : message === "critique" ? 1.14 : 1;
  const trend = pathRoll(life, "premium.creator.trend." + state.topic);
  const saturation = 1 - Math.min(.45, state.year.posts * .12);
  const crisisPenalty = state.crisis?.stage === "paused" ? .12 : state.crisis?.stage === "boycott" ? .43 : state.crisis ? .8 : 1;
  const source = state.topic === "everyday" ? life.stats.joy : state.topic === "sport" ? life.stats.health : state.topic === "fashion" ? life.stats.looks : life.stats.brains;

  const base = 150 + source * 6 + life.stats.influence * 10 + audience * .76 + state.publishedYears * 110;
  const reach = formatEffects[state.format].reach * fit * (.72 + swing * .62 + trend * .26) * saturation * crisisPenalty;
  const breakout = swing > .91 && message !== "sponsor";
  const views = Math.max(0, Math.round(base * reach * (npc?.traction ?? 1) * (breakout ? 3.1 : 1)));
  const potential = Math.round(views * (.071 + state.trust * .00078) * (message === "critique" ? .82 : 1));
  const surprise = pathRoll(life, key + ".reception");
  const unpopular = (message === "critique" && surprise >= .35) || (message === "comedy" && state.topic !== "everyday" && surprise > .79);
  const churn = unpopular ? .025 + surprise * .16 : message === "sponsor" ? .009 : message === "critique" ? .011 : .002;
  const retained = shrink(state.audience, churn);
  const lost = audience - total(retained);
  const gained = Math.min(potential, Math.max(0, 2_400_000 - total(retained)));
  const loyalty = formatEffects[state.format].loyalty;
  const core = Math.round(gained * (unpopular ? .12 : .34) * loyalty);
  const fresh = Math.round(gained * (breakout ? .44 : .29));
  const reaction = unpopular ? t("„Само аз ли усещам, че прекали?“", "“Am I the only one who thinks this went too far?”")
    : breakout ? t("„Този клип е навсякъде.“", "“This post is everywhere.”") : audienceComments[message];
  const next: CreatorState = {
    ...state, last: { age: life.age, title, views, gained, lost, reaction },
    audience: { core: retained.core + core, casual: retained.casual + gained - core - fresh, new: retained.new + fresh },
    trust: range(state.trust + (unpopular ? -12 : message === "sponsor" ? -1 : message === favorite[state.topic] ? 6 : 3)),
    engagement: range(state.engagement + (unpopular ? -5 : message === "sponsor" ? -2 : breakout ? 6 : 3) * loyalty),
    year: { ...state.year, posts: state.year.posts + 1, views: state.year.views + views },
  };
  if (unpopular) next.crisis = beginCrisis(message === "critique" ? "claim" : "satire", life, state, 26 + surprise * 33);
  const response = followBack(life, next, state.topic, views);
  const result = (language: "bg" | "en") => {
    const n = (value: number) => number(value, language);
    const detail = language === "bg" ? `${n(views)} гледания, +${n(gained)} нови и −${n(lost)} изгубени последователи.`
      : `${n(views)} views, +${n(gained)} new and −${n(lost)} lost followers.`;
    const reciprocation = response.npc
      ? language === "bg" ? ` ${response.npc.name} те последва.` : ` ${response.npc.en} followed you.` : "";
    return `„${title[language]}“: ${detail} ${reaction[language]}${reciprocation}`;
  };
  return { state: response.state, text: t(result("bg"), result("en")) };
}

function titleInput(input: string | undefined, fallback: Text): Text {
  const value = input?.trim().replace(/[\r\n\t]+/g, " ").slice(0, 90);
  return value ? t(value, value) : fallback;
}

function offerDetails(brandId: BrandId, state: CreatorState) {
  const brand = brands[brandId];
  const tier = creatorRank(state);
  const multiplier = tier === "star" ? 4 : tier === "macro" ? 2.4 : tier === "micro" ? 1.65 : 1;
  const gross = Math.round(brand.gross * multiplier);
  const detail = (language: "bg" | "en") => language === "bg"
    ? `${money(gross, language)} бруто за една публикация${brand.exclusivity ? " и изключителност в категорията през тази и следващата година" : " без изключителност"}.`
    : `${money(gross, language)} gross for a post${brand.exclusivity ? ", with category exclusivity this year and next" : ", without exclusivity"}.`;
  return { gross, detail: t(detail("bg"), detail("en")) };
}

export const creatorReach = (state?: CreatorState) => state ? total(state.audience) : 0;
export const creatorUnderBoycott = (state?: CreatorState) => state?.crisis?.stage === "boycott" || state?.crisis?.stage === "paused";

function creatorEntries(life: GameState, raw?: CreatorState): Entry[] {
  if (life.finished || life.age < 14) return [];
  const entries: Entry[] = [];
  function add(id: string, label: Text, run: Entry["run"], disabled?: Text, detail?: Text, input?: Text) {
    entries.push({ action: { id, label, detail, disabled, input }, run });
  }
  if (!raw) {
    for (const format of Object.keys(formats) as Format[]) {
      add("open." + format, formats[format], () => ({ state: open(life, format), text: t(
        `Отвори канал „${formats[format].bg}“. Съдържанието и публиката вече са твои решения.`,
        `You opened a ${formats[format].en.toLowerCase()} channel. You choose the content and the audience.`) }));
    }
    return entries;
  }

  const state = normalise(raw, life.age);
  const audience = total(state.audience);
  const postBlock = state.year.posts >= 4 ? t("Използва всички публикации за тази година.", "You used every post this year.") : undefined;
  const paidBlock = life.age < 18 ? t("Платените партньорства започват на 18 г.", "Paid partnerships start at 18.")
    : commerceRestricted(life, 1) ? t("Платените кампании са спрени, докато заемаш публична длъжност.", "Paid campaigns are paused while you hold public office.")
    : creatorUnderBoycott(state) ? t("Марките отказват нови кампании, докато трае бойкотът.", "Brands are turning down campaigns during the boycott.") : undefined;
  const year = state.year;
  const caption = t("Заглавие на публикацията", "Post title");

  for (const [message, details] of Object.entries(messages) as [Message, typeof messages[Message]][]) {
    add("post." + message, details.title, input =>
      publish(life, state, message, titleInput(input, details.sample)), postBlock, details.sample, caption);
  }
  for (const topic of Object.keys(topics) as Topic[]) {
    if (topic === state.topic) continue;
    add("topic." + topic, t("Смени темата: " + topics[topic].bg, "Choose topic: " + topics[topic].en), () => {
      const nextAudience = shrink(state.audience, .035);
      return { state: { ...state, topic, audience: nextAudience, year: { ...year, rotatedTopic: true } },
        text: t("Смени темата. Част от старата публика си тръгна, но отвори място за нова.",
          "You changed topics. Some of your old audience left, making room for a new one.") };
    }, year.rotatedTopic ? t("Вече смени посоката тази година.", "You already changed direction this year.") : undefined);
  }
  add("community.reply", t("Отговори на публиката", "Reply to your audience"), () => ({
    state: { ...state, trust: range(state.trust + 5), engagement: range(state.engagement + 6),
      year: { ...year, interaction: true }, rapport: Object.fromEntries(state.following.map(id =>
        [id, Math.min(4, (state.rapport[id] ?? 0) + 1)])) },
    text: t("Отговори на въпросите и се включи в разговорите на хората, които следваш.",
      "You answered questions and joined conversations with the people you follow."),

  }), year.interaction ? t("Вече разговаря с публиката тази година.", "You already talked to your audience this year.") : undefined);

  for (const npc of creatorRoster) {
    const name = t(npc.name, npc.en);
    const followed = state.following.includes(npc.id);
    add("follow." + npc.id, t("Последвай " + name.bg, "Follow " + name.en), () => ({
      state: { ...state, following: [...state.following, npc.id] },
      text: t("Последва " + name.bg + ". Каналът им вече е в твоя списък.",
        "You followed " + name.en + ". Their channel is now in your feed."),
    }), followed ? t("Вече следваш този канал.", "You already follow this channel.") : undefined, topics[npc.topic]);
    if (!followed && !state.followers.includes(npc.id)) continue;
    const mutualGate = !state.followers.includes(npc.id) || (state.rapport[npc.id] ?? 0) < 2
      ? t("Трябват взаимно внимание и поне два разговора.", "Build mutual attention and at least two conversations.") : undefined;
    add("collab." + npc.id, t("Покани за общо видео: " + name.bg, "Invite to collaborate: " + name.en), () => {
      const result = publish(life, state, "collab", t("Два канала, една история", "Two channels, one story"), npc);
      return { ...result, state: { ...result.state, year: { ...result.state.year, collab: true } } };
    }, postBlock ?? (year.collab ? t("Вече засне общо видео тази година.", "You already collaborated this year.")
      : creatorUnderBoycott(state) ? t("Поканата остава без отговор заради бойкота.", "The invitation goes unanswered during the boycott.") : mutualGate));
  }
  for (const release of relatedReleases(life)) {
    add("post.release." + release.id, t("Представи " + release.title.bg, "Share " + release.title.en), () => {
      const result = publish(life, state, "story", release.title);
      return { ...result, state: { ...result.state, year: { ...result.state.year, sharedRelease: true } } };
    }, postBlock ?? (year.sharedRelease ? t("Вече представи своя творба тази година.", "You already shared your own release this year.") : undefined));
  }
  addCommercialAndCrisis(life, state, add, paidBlock, postBlock, audience);
  return entries;
}

type Add = (id: string, label: Text, run: Entry["run"], disabled?: Text, detail?: Text) => void;

function addCommercialAndCrisis(
  life: GameState, state: CreatorState, add: Add, paidBlock: Text | undefined,
  postBlock: Text | undefined, audience: number,
) {
  const { year, crisis } = state;
  for (const brandId of Object.keys(brands) as BrandId[]) {
    const brand = brands[brandId];
    const exclusive = state.exclusive[brand.category];
    const offer = offerDetails(brandId, state);
    const blocked = paidBlock ?? (year.sponsored || state.deals.length ? t("Вече избра сделка за тази година.", "You already chose a deal this year.")
      : exclusive && exclusive.until >= life.age && exclusive.brand !== brandId
        ? t("Имаш договор за изключителност в тази категория.", "You have category exclusivity with another brand.")
        : audience < brand.minimum || state.trust < 48 || state.engagement < 25
          ? t(`Марката иска ${number(brand.minimum, "bg")} последователи, 48 доверие и 25 активност.`,
            `The brand requires ${number(brand.minimum, "en")} followers, 48 trust and 25 engagement.`) : undefined);
    add("sponsor.sign." + brandId, t("Договор с " + brand.name.bg, "Sign with " + brand.name.en), () => ({
      state: { ...state, deals: [{ brand: brandId, category: brand.category, gross: offer.gross,
        exclusivity: brand.exclusivity }], year: { ...year, sponsored: true } },
      text: t("Подписа с " + brand.name.bg + ". Плащането е след публикация.", "You signed with " + brand.name.en + ". Payment follows publication."),
    }), blocked, offer.detail);
  }
  const deal = state.deals[0];
  if (deal) {
    const brand = brands[deal.brand];
    const blocker = paidBlock ?? postBlock;
    if (deal.exclusivity && !deal.negotiated) add("sponsor.negotiate", t("Поискай сделка без изключителност", "Ask for a non-exclusive deal"), () => {
      const accepted = state.trust >= 65 || pathRoll(life, "premium.creator.counter." + deal.brand) >= .45;
      const agreed = { ...deal, negotiated: true, ...(accepted && { exclusivity: 0, gross: Math.round(deal.gross * .76) }) };
      return { state: { ...state, deals: [agreed] }, text: accepted ? t("Марката прие по-ниско заплащане без изключителност.",
        "The brand accepted a lower fee without exclusivity.") : t("Марката настоя за първоначалните условия.",
        "The brand kept its original terms.") };
    }, paidBlock);
    add("sponsor.publish", t("Публикувай като платено партньорство", "Publish as a paid partnership"), () => {
      const result = publish(life, state, "sponsor", t("Платено партньорство с " + brand.name.bg, "Paid partnership with " + brand.name.en));
      const pay = independentPay(deal.gross);
      const mismatch = deal.category === "sports" ? state.topic !== "sport"
        : deal.category === "media" ? state.topic === "sport" || state.topic === "fashion" : state.topic === "curiosities";
      const controversy = mismatch && pathRoll(life, "premium.creator.sponsor-fit." + deal.brand) >= .36;
      const reception = controversy ? t(" Част от публиката смята, че марката не пасва на канала.", " Some viewers felt the brand did not fit the channel.") : t("", "");
      return { ...result, cashDelta: pay.net, state: {
        ...result.state, deals: [],
        ...(controversy && { trust: range(result.state.trust - 10), audience: shrink(result.state.audience, .035),
          crisis: beginCrisis("advertising", life, result.state, 29) }),
        exclusive: deal.exclusivity ? { ...state.exclusive, [deal.category]: { brand: deal.brand, until: life.age + deal.exclusivity } } : state.exclusive,
        earnings: [...state.earnings, { age: life.age, source: deal.brand, gross: pay.gross, paid: pay.net }],
      }, text: t(result.text.bg + " По договора получи " + money(pay.net, "bg") + "." + reception.bg,
        result.text.en + " You received " + money(pay.net, "en") + " under the contract." + reception.en) };
    }, blocker);
    add("sponsor.withdraw", t("Откажи активната кампания", "Withdraw from the pending campaign"), () => ({
      state: { ...state, deals: [] }, text: t("Кампанията отпадна. Не получи плащане.", "The campaign was dropped. Nothing was paid."),
    }));
  }
  if (!state.ads) add("ads.enable", t("Включи реклами на канала", "Turn on channel advertising"), () => ({
    state: { ...state, ads: true }, text: t("Каналът започна да събира приходи от реклами.",
      "Your channel started earning ad revenue."),
  }), paidBlock ?? (audience < 1000 || state.trust < 45 || year.views < 2500
    ? t("Трябват 1 000 последователи, 45 доверие и 2 500 гледания тази година.",
      "Requires 1,000 followers, 45 trust and 2,500 views this year.") : undefined));

  if (crisis) {
    const recoveryBlock = year.corrected ? t("Вече реагира на кризата тази година.", "You already responded to the crisis this year.") : undefined;
    for (const response of ["correct", "explain", "appeal", "pause"] as const) {
      if (response === "appeal" && crisis.stage !== "paused") continue;
      const labels = {
        correct: t("Публикувай корекция с обяснение", "Publish a correction"),
        explain: t("Покажи пълния контекст", "Show the full context"),
        appeal: t("Обжалвай ограничението", "Appeal the restriction"),

        pause: t("Направи пауза и преработи канала", "Pause and rework your channel"),
      };
      add("crisis." + response, labels[response], () => {
        const supported = response === "correct" && crisis.kind !== "rumour" || response === "explain" && crisis.kind === "rumour";
        const won = response === "appeal" ? state.trust >= 48 && pathRoll(life, "premium.creator.appeal") >= .24 : supported;
        const improvement = response === "pause" ? 23 : won ? 35 : 10;
        const pressure = range(crisis.pressure - improvement);
        const stage = pressure >= 82 ? "paused" : pressure >= 58 ? "boycott" : "backlash";
        const remaining = pressure <= 16 ? undefined : { ...crisis, pressure, stage, addressed: true } satisfies Crisis;
        const outcome = !remaining ? t("Напрежението отшумя. Новите предложения са възможни, ако възстановиш доверието.",
          "The crisis settled. New offers can return as you rebuild trust.")
          : response === "appeal" && !won ? t("Обжалването не възстанови напълно обхвата.", "The appeal did not fully restore your reach.")
          : t("Част от публиката оцени реакцията. Още има хора, които искат да видят какво ще направиш.",
            "Some viewers welcomed the response. Others are waiting to see what you do next.");
        return { state: { ...state, crisis: remaining, trust: range(state.trust + (supported ? 13 : won ? 8 : 4)),
          engagement: range(state.engagement + (supported ? 5 : won ? 3 : 0)), year: { ...year, corrected: true }, ...(response === "pause" && { audience: shrink(state.audience, .015) }) }, text: outcome };
      }, recoveryBlock);
    }
  }
}

function relatedReleases(life: GameState) {
  const actors = life.premium?.actor?.credits ?? [];
  const works = life.premium?.writer?.works ?? [];
  const actor = actors.filter(credit => life.age - credit.year >= 0 && life.age - credit.year <= 1).at(-1);
  const work = works.filter(item =>
    item.stage === "published" && item.releaseAge !== undefined && life.age >= item.releaseAge && life.age - item.releaseAge <= 1).at(-1);
  const releases: { id: string; title: Text }[] = [];
  if (actor) releases.push({ id: "actor", title: actor.title });
  if (work) releases.push({ id: "writer", title: t(work.title, work.title) });
  return releases;
}

export function creatorView(life: GameState, raw?: CreatorState): PremiumView {
  const actions = creatorEntries(life, raw).map(entry => entry.action);
  if (!raw) return { facts: [life.age < 14
    ? t("Първият канал е достъпен от 14 г. Сделките с марки започват от 18 г.",
      "The first channel is available at 14. Brand deals start at 18.")
    : t("Избери формат и развивай своя публика.", "Choose a format and develop your own audience.")], actions };

  const state = normalise(raw, life.age);
  const rank = ranks[creatorRank(state)];
  const names = (ids: CreatorId[], language: "bg" | "en") => ids.map(id => {
    const npc = creatorRoster.find(candidate => candidate.id === id);
    return language === "bg" ? npc?.name : npc?.en;
  }).filter(Boolean).join(", ");
  const thisYear = state.earnings.filter(entry => entry.age === life.age).reduce((sum, entry) => sum + entry.paid, 0);
  const facts = [
    t(`${rank.bg} · ${formats[state.format].bg} · ${topics[state.topic].bg}`, `${rank.en} · ${formats[state.format].en} · ${topics[state.topic].en}`),
    t(`${number(total(state.audience), "bg")} последователи · доверие ${state.trust}% · активност ${state.engagement}%.`,
      `${number(total(state.audience), "en")} followers · trust ${state.trust}% · engagement ${state.engagement}%.`),
    t(`Ядро ${number(state.audience.core, "bg")} · редовни ${number(state.audience.casual, "bg")} · нови ${number(state.audience.new, "bg")}.`,
      `Core ${number(state.audience.core, "en")} · regular ${number(state.audience.casual, "en")} · new ${number(state.audience.new, "en")}.`),
    t(`${state.year.posts} от 4 публикации · ${number(state.year.views, "bg")} гледания · ${money(thisYear, "bg")} получени тази година.`,
      `${state.year.posts} of 4 posts · ${number(state.year.views, "en")} views · ${money(thisYear, "en")} received this year.`),
  ];
  if (state.following.length) facts.push(t("Следваш: " + names(state.following, "bg"), "Following: " + names(state.following, "en")));
  if (state.followers.length) facts.push(t("Сред твоите последователи: " + names(state.followers, "bg"), "Familiar followers: " + names(state.followers, "en")));
  if (state.last) facts.push(t(`Последно: „${state.last.title.bg}“ · ${state.last.reaction.bg}`,
    `Latest: “${state.last.title.en}” · ${state.last.reaction.en}`));
  if (state.crisis) facts.push(t(`${statusNames[state.crisis.stage].bg}: ${crisisLabels[state.crisis.kind].bg}.`,
    `${statusNames[state.crisis.stage].en}: ${crisisLabels[state.crisis.kind].en}.`));
  return { facts, actions };
}

export function applyCreator(life: GameState, state: CreatorState | undefined, id: string, input?: string): PremiumUpdate<CreatorState> | null {
  const entry = creatorEntries(life, state).find(candidate => candidate.action.id === id);
  return entry && !entry.action.disabled ? entry.run(input) : null;
}

export function closeCreator(life: GameState, raw: CreatorState, ended: boolean, rules: 1 | 2 = 1): PremiumYear<CreatorState> {
  if (raw.lastSettledAge === life.age) return { state: raw };
  const state = normalise(raw, life.age);
  const { year } = state;

  const events: { id: string; text: Text }[] = [];
  const prior = state.crisis;
  const gross = !ended && state.ads && !commerceRestricted(life, rules) && !creatorUnderBoycott(state)
    ? Math.round(year.views * (state.format === "long" ? .25 : .12)) : 0;
  const pay = independentPay(gross);
  const audience = !year.posts && !ended ? shrink(state.audience, .045) : state.audience;
  let crisis = prior;
  if (!ended && prior) {
    const pressure = range(prior.pressure + (year.corrected ? -13 : 8));
    crisis = pressure <= 16 ? undefined : { ...prior, pressure,
      stage: pressure >= 82 ? "paused" : pressure >= 58 ? "boycott" : "backlash" };
    if (crisis?.stage !== prior.stage) {
      events.push({ id: "crisis", text: crisis ? statusNames[crisis.stage]
        : t("Общественият отзвук отшумя.", "The wave of public criticism passed.") });
    }
  } else if (!ended && state.publishedYears >= 2 && year.views >= 12_000 && pathRoll(life, "premium.creator.rumour") > .93) {
    crisis = beginCrisis("rumour", life, state, 38);
    events.push({ id: "rumour", text: crisisLabels.rumour });
  }
  const escalation = crisis?.stage === "paused" || crisis?.stage === "boycott" && !creatorUnderBoycott(state);
  const departing = !ended && escalation && state.followers.length
    ? creatorRoster.find(npc => npc.id === state.followers[state.followers.length - 1]) : undefined;
  if (departing) events.push({ id: "unfollow", text: t(`${departing.name} спря да те следва заради отзвука около канала.`,
    `${departing.en} unfollowed during the backlash around your channel.`) });
  if (state.deals.length) events.push({ id: "deal-expired", text: t("Срокът на кампанията изтече без публикация и без плащане.",
    "The campaign expired without a post or payment.") });
  if (pay.net) events.push({ id: "ad-revenue", text: t(`Каналът получи ${money(pay.net, "bg")} от реклами.`,
    `Your channel received ${money(pay.net, "en")} in advertising revenue.`) });
  return {
    state: {
      ...state, audience, crisis, publishedYears: state.publishedYears + Number(year.posts > 0),
      lastSettledAge: life.age, year: createYear(life.age + 1), deals: [],
      followers: departing ? state.followers.filter(id => id !== departing.id) : state.followers,
      earnings: pay.net ? [...state.earnings, { age: life.age, source: "advertising", gross: pay.gross, paid: pay.net }] : state.earnings,
    },
    events, ...(pay.net && { cashDelta: pay.net }),
  };
}

export { beginCrisis, brands, createYear, followBack, formats, messages, normalise, offerDetails, publish, shrink, titleInput, topics };
