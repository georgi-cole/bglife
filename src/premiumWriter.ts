import type { GameState, Text } from "./engine.ts";
import { onMaternityLeave } from "./maternity.ts";
import { limit, pathRoll } from "./pathActions.ts";
import type { PremiumAction, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { commerceRestricted } from "./premiumPolitics.ts";
import { writerViewV2, applyWriterV2, closeWriterV2 } from "./premiumWriterV2.ts";
export { writerAgenda, writerInheritedRights, onWriterContactDeath, settleWriterContactDeath } from "./premiumWriterV2.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const money = (cents: number) => (cents / 100).toFixed(2);
export const genres = {
  poetry: { name: t("Поезия", "Poetry"), draft: 2, margin: 180, advance: 16_000 },
  article: { name: t("Статия", "Article"), draft: 1, margin: 0, advance: 20_000 },
  novel: { name: t("Роман", "Novel"), draft: 4, margin: 320, advance: 72_000 },
  nonfiction: { name: t("Нехудожествена книга", "Nonfiction"), draft: 3, margin: 280, advance: 54_000 },
} as const;
export type Genre = keyof typeof genres;
type Stage = "draft" | "edited" | "offered" | "published";
export type Format = "screen" | "voice" | "translation";
export type License = {
  format: Format;
  until: number;
  age: number;
  territory?: "bg" | "europe" | "world";
  projectId?: string;
  premiereAt?: number;
  premiere?: { age: number; cast: "player" | "producer" };
  fee?: number;
};
export type PublishingTerms = { advance: number; royalty: number; adaptationRights: "author" | "publisher"; responded?: boolean };
export type LiteraryEstate = {
  workId: string;
  title: string;
  shares: { heir: import("./lifeActivities.ts").EstateHeir | "estate"; fraction: number }[];
  licenses: { format: Format; territory: "bg" | "europe" | "world"; until: number }[];
};
export type Work = {
  id: string;
  title: string;
  genre: Genre;
  stage: Stage;
  pages: number;
  research: number;
  polish: number;
  quality: number;
  pitches: number;
  nextPitchAge: number;
  channel?: "publisher" | "independent";
  releaseAge?: number;
  seasons: number;
  readers: number;
  editions: number;
  advanceDue: number;
  acclaim: number;
  publicity: number;
  licenses: License[];
  rightsDeals: Format[];
  opened?: number;
  deadline?: number;
  factCheck?: number;
  corrected?: number;
  correctionsDue?: boolean;
  trust?: number;
  terms?: PublishingTerms;
  media?: { age: number; kind: "reading" | "interview" | "review" | "correction"; result: number }[];
  beneficiary?: import("./lifeActivities.ts").EstateHeir;
  serial?: boolean;
};

export type WriterState = {
  works: Work[];
  craft: number;
  standing: number;
  earnings: number;
  nextId: number;
  estate?: LiteraryEstate[];
  trust?: number;
  settledAge?: number;
  usedAge: number;
  used: string[];
};

const titlePrompt = t("Заглавие на произведението", "Title of the work");
const unavailable = t("Проектът трябва да почака до следващата година.", "This project must wait until next year.");
const notEnough = t("Нямаш достатъчно пари.", "You do not have enough money.");
const officeConflict = t("Платената сделка е недостъпна по време на този мандат.", "This paid deal is unavailable while you hold this office.");
const formats: Record<Format, Text> = {
  screen: t("Екранизация", "Screen adaptation"), voice: t("Аудиокнига", "Audiobook"), translation: t("Превод", "Translation"),
};

export function initialWriter(): WriterState {
  return {works: [], craft: 0, standing: 0, earnings: 0, nextId: 1, usedAge: -1, used: []};
}

export function writerUsedNow(life: GameState, state: WriterState) {
  return state.usedAge === life.age ? state.used : [];
}

export function normalizeTitle(input?: string) {
  if (typeof input !== "string") return null;
  const title = input.normalize("NFKC").trim();
  return title.length >= 2 && title.length <= 70 && !/[\p{C}<>]/u.test(title) ? title : null;
}

function action(
  id: string, label: Text, disabled?: Text, detail?: Text, input?: Text,
): PremiumAction {
  return {id, label, ...(disabled && {disabled}), ...(detail && {detail}), ...(input && {input})};
}

function completed(work: Work) {
  const definition = genres[work.genre];
  return work.pages >= definition.draft && (work.genre !== "nonfiction" || work.research >= 2)
    && (work.genre !== "article" || work.research >= 1);
}

export function releaseQuality(state: WriterState, work: Work) {
  return Math.round(limit(28 + state.craft * .38 + work.polish * 11 + work.research * 7, 0, 100));
}

function releaseInvestment(work: Work) {
  return work.genre === "poetry" ? 9_000 : 34_000;
}

function tone(work: Work): Text {
  if (work.stage === "published") {
    const copies = work.genre === "article" ? t("прочитания", "reads") : t("продадени екземпляра", "copies sold");
    return t(work.title + " · " + work.readers + " " + copies.bg + " · критика " + work.acclaim,
      work.title + " · " + work.readers + " " + copies.en + " · acclaim " + work.acclaim);
  }
  if (work.stage === "offered") return t(work.title + " · оферта от издател", work.title + " · publisher offer");
  if (work.stage === "edited") return t(work.title + " · готов за изпращане", work.title + " · ready to submit");
  return t(work.title + " · чернова " + work.pages + "/" + genres[work.genre].draft,
    work.title + " · draft " + work.pages + "/" + genres[work.genre].draft);
}

export function writerViewV1(life: GameState, state: WriterState = initialWriter()): PremiumView {
  if (life.finished) return {facts: [t("Произведенията са в дневника на този живот.", "The work remains in this life's journal.")], actions: []};
  if (life.age < 14 || !life.path) {
    return {facts: [t("Можеш да подготвиш първи ръкопис от 14 г.", "You can start your first manuscript at 14.")], actions: []};
  }
  const used = writerUsedNow(life, state);
  const busy = used.length >= 7 ? unavailable : undefined;
  const managed = state.works.filter(work => work.stage !== "published").length;
  const contractBlocked = life.age < 18
    ? t("Издателският договор е достъпен от 18 г.", "Publishing contracts are available from age 18.")
    : commerceRestricted(life) ? officeConflict
    : onMaternityLeave(life) ? t("На издаването му трябва още време.", "The release will need to wait.") : undefined;
  const rank = state.standing >= 75 ? t("Утвърдено име", "Established author")
    : state.standing >= 42 ? t("Разпознаваем автор", "Recognised author")
    : state.works.some(work => work.stage === "published") ? t("Дебют", "Debut author")
    : t("Неизвестен", "Unknown");
  const facts = [
    t("Развитие: " + rank.bg + " · умение " + state.craft + " · приходи €" + money(state.earnings),
      "Progress: " + rank.en + " · craft " + state.craft + " · earnings €" + money(state.earnings)),
    ...state.works.slice(-8).map(tone),
  ];
  const actions: PremiumAction[] = Object.entries(genres).map(([genre, definition]) =>
    action("start." + genre, t("Започни: " + definition.name.bg, "Start: " + definition.name.en),
      busy || (managed >= 3 ? t("Завърши или остави един от трите активни ръкописа.", "Finish or abandon one of your three active manuscripts.")
        : state.works.length >= 60 ? t("Каталогът е пълен.", "Your catalogue is full.") : undefined), undefined, titlePrompt));
  const activeWriter = state.works.filter(work => work.stage !== "published");
  const catalogue = state.works.filter(work => work.stage === "published").slice(-8);
  for (const work of [...activeWriter, ...catalogue]) {
    const target = "." + work.id;
    const add = (id: string, bg: string, en: string, disabled?: Text, detail?: Text) =>
      actions.push(action(id + target, t(bg + " · " + work.title, en + " · " + work.title),
        busy || (used.includes(id + target) ? unavailable : disabled), detail));
    if (work.stage === "draft") {
      if (work.research < 3) add("research", "Проучи темата", "Research");
      if (work.pages < genres[work.genre].draft) add("draft", "Напредни с черновата", "Draft another section");
      add("edit", "Редактирай и завърши", "Edit and finish",
        completed(work) ? undefined : t("Завърши черновата и нужните проучвания.", "Finish the draft and required research."));
    }
    if (work.stage === "edited" || work.stage === "offered") {
      if (work.stage === "edited") {
        add("revise", "Пренапиши ключова част", "Revise a key section", work.polish >= 3 ? unavailable : undefined);
        add("pitch", work.genre === "article" ? "Предложи на редактор" : "Изпрати на издател", "Submit to an editor",
          contractBlocked || (work.nextPitchAge > life.age ? unavailable : undefined));
      }
      if (work.stage === "offered") {
        add("accept", "Приеми офертата", "Accept the offer", contractBlocked,
          t("Издателски аванс €" + money(genres[work.genre].advance) + (work.genre === "article" ? "." : ". Бъдещите авторски приходи първо го покриват."),
            "Publisher advance €" + money(genres[work.genre].advance) + (work.genre === "article" ? "." : ". Future royalties first earn it back.")));
        add("decline", "Върни се към ръкописа", "Decline and return to the manuscript");
      }
      if (work.genre !== "article") {
        const quote = releaseInvestment(work);
        add("publish", "Издай сам", "Self-publish", contractBlocked || (life.cash < quote ? notEnough : undefined),
          t("Разход €" + money(quote) + ". Запазваш правата.", "Cost €" + money(quote) + ". You keep the rights."));
      }
    }
    if (work.stage !== "published") add("drop", "Остави ръкописа", "Abandon the manuscript");
    if (work.stage === "published") {
      add("promote", work.genre === "poetry" ? "Организирай четене" : "Представи произведението",
        work.genre === "poetry" ? "Give a reading" : "Promote the work", undefined,
        work.genre !== "article" ? t("Дава видимост и нови читатели при следващия отчет.", "Builds awareness and readership for the next report.") : undefined);
      if (work.genre !== "article") {
        const nextEdition = work.editions * 120;
        add("reprint", "Ново издание", "New edition",
          contractBlocked || (work.readers < nextEdition ? t("Нужни са " + nextEdition + " читатели.", "Requires " + nextEdition + " readers.") : undefined)
            || (life.cash < 11_000 ? notEnough : undefined));
        for (const format of Object.keys(formats) as Format[]) {
          if (format === "screen" && work.genre === "poetry") continue;
          if (work.rightsDeals.includes(format)) continue;
          add("rights-" + format, formats[format].bg, formats[format].en,
            contractBlocked || (work.seasons < 1 || Math.max(work.acclaim, work.quality) < 56
              ? t("Нужни са първи отзиви и достатъчно силно произведение.", "Requires first reviews and a strong work.") : undefined));
        }
      }
    }
  }

  return {facts, actions};
}

export function applyWriterV1(life: GameState, previous: WriterState | undefined, id: string, input?: string): PremiumUpdate<WriterState> | null {
  const state = previous ?? initialWriter();
  const valid = writerViewV1(life, state).actions.find(candidate => candidate.id === id);
  if (!valid || valid.disabled) return null;
  const [cmd, target] = id.split(".");
  const used = [...writerUsedNow(life, state), id];
  const patch = {usedAge: life.age, used};
  const make = (newState: WriterState, text: Text, cashDelta = 0): PremiumUpdate<WriterState> => ({
    state: {...newState, ...patch, earnings: state.earnings + Math.max(0, cashDelta)}, text, cashDelta,
  });
  if (cmd === "start") {
    const title = normalizeTitle(input);
    if (!title || !Object.hasOwn(genres, target)) return null;
    const genre = target as Genre;
    const work: Work = {
      id: "w" + state.nextId, title, genre, stage: "draft", pages: 0, research: 0, polish: 0, quality: 0, pitches: 0,
      nextPitchAge: life.age, readers: 0, editions: 0, seasons: 0, advanceDue: 0, acclaim: 0, publicity: 0, licenses: [], rightsDeals: [],
    };
    return make({...state, works: [...state.works, work], nextId: state.nextId + 1},
      t("Започна „" + title + "“.", "You started “" + title + "”."));
  }
  const work = state.works.find(item => item.id === target);
  if (!work) return null;
  const update = (patchWork: Partial<Work>, text: Text, cashDelta = 0, patchState: Partial<WriterState> = {}) =>
    make({...state, ...patchState, works: state.works.map(item => item.id === work.id ? {...work, ...patchWork} : item)}, text, cashDelta);
  const learning = () => Math.min(100, state.craft + 3);
  switch (cmd) {
    case "research": return update({research: work.research + 1},
      t("Намери нов материал и провери източниците.", "You found new material and checked your sources."), 0, {craft: learning()});
    case "draft": return update({pages: work.pages + 1},
      t("Готова е още една част от черновата.", "Another section of the draft is ready."), 0, {craft: learning()});
    case "edit":
    case "revise": return update({stage: "edited", polish: work.polish + 1},
      t("Редакцията подобри ръкописа.", "Revision improved the manuscript."), 0, {craft: learning()});
    case "drop": return make({...state, works: state.works.filter(item => item.id !== work.id)},
      t("Остави ръкописа настрана.", "You set the manuscript aside."));
    case "pitch": {
      const quality = releaseQuality(state, work);
      const chance = limit(.19 + quality * .007 + state.standing * .0014, .22, .89);
      const offered = pathRoll(life, "premium-writer:submission:" + work.id + ":" + work.pitches) < chance;
      return update({stage: offered ? "offered" : "edited", pitches: work.pitches + 1, nextPitchAge: life.age + 1},
        offered ? t("Редакторът предлага договор за „" + work.title + "“.", "An editor offered a contract for “" + work.title + "”.")
          : t("Получаваш отказ. Можеш да доработиш ръкописа и да опиташ догодина.", "Your submission was declined. You can revise the work and try again next year."));
    }
    case "decline": return update({stage: "edited"}, t("Отхвърли предложените условия.", "You declined those terms."));
    case "publish":
    case "accept": {
      const publisher = cmd === "accept";
      const advance = publisher ? genres[work.genre].advance : 0;
      return update({stage: "published", quality: releaseQuality(state, work), channel: publisher ? "publisher" : "independent",
        releaseAge: life.age, editions: 1, advanceDue: work.genre === "article" ? 0 : advance},
        t("„" + work.title + "“ вече е публикувано.", "“" + work.title + "” is now published."),
        publisher ? advance : -releaseInvestment(work), {standing: Math.min(100, state.standing + 2)});
    }
    case "promote": return update({publicity: Math.min(3, work.publicity + 1)},
      t("Нови читатели чуха за „" + work.title + "“.", "New readers heard about “" + work.title + "”."));
    case "reprint": return update({editions: work.editions + 1, publicity: Math.min(3, work.publicity + 1)},
      t("Одобри новото издание.", "You approved a new edition."), -11_000);
    default: {
      const format = cmd.slice("rights-".length) as Format;
      if (!cmd.startsWith("rights-") || !Object.hasOwn(formats, format)) return null;
      const fee = (format === "screen" ? 54_000 : format === "voice" ? 24_000 : 31_000) + work.quality * 470;
      return update({licenses: [...work.licenses, {format, age: life.age, until: life.age + (format === "translation" ? 4 : 3)}],
        rightsDeals: [...work.rightsDeals, format]},
        t("Подписа лиценз за „" + work.title + "“: " + formats[format].bg + ".",
          "You licensed “" + work.title + "”: " + formats[format].en + "."), fee);
    }
  }
}

export function screenOffers(life: GameState, state?: WriterState) {
  const offers: {id: string; title: string; medium: "screen" | "voice"; due: number}[] = [];
  for (const work of state?.works ?? []) {
    for (const license of work.licenses) {
      if (license.format !== "translation" && life.age <= license.age + 2) {
        offers.push({id: "adapt-" + work.id + "-" + license.format, title: work.title, medium: license.format, due: license.age + 2});
      }
    }
  }
  return offers;
}

function closeWriterV1(life: GameState, state: WriterState, ended: boolean): PremiumYear<WriterState> {
  const events: {id: string; text: Text}[] = [];
  let cashDelta = 0;
  let standing = state.standing;
  const works = state.works.map(work => {
    if (work.stage !== "published") return work;
    const eventsHere = (suffix: string, message: Text) => events.push({id: work.id + "." + suffix, text: message});
    const firstSeason = work.seasons === 0;
    if (work.genre === "article" && !firstSeason) return work;
    const adaptationPopularity = work.licenses.filter(license => license.age < life.age && license.until >= life.age).length;
    const old = Math.pow(.67, Math.min(22, work.seasons));
    const markets = (work.genre === "poetry" ? 1.45 : work.genre === "article" ? 7.2 : 7.8)
      * (work.channel === "publisher" ? 1.22 : .93);
    const demand = pathRoll(life, "premium-writer:market:" + work.id);
    const creator = life.premium?.creator;
    const reachableReaders = creator && creator.crisis?.stage !== "boycott" && work.publicity > 0
      ? Math.min(45, Math.round(Math.log10(1 + creator.audience.core) * 7)) : 0;
    const spark = pathRoll(life, "premium-writer:late:" + work.id) > .974 && work.quality >= 55;
    const annualReaders = Math.max(0, Math.round((work.quality - 29) * markets * old * (.28 + demand * 1.4)
      + work.publicity * 28 + reachableReaders + adaptationPopularity * 31 + (spark ? 580 : 0)
      + (work.editions > 1 && work.publicity > 0 ? 38 : 0)));
    const acclaim = firstSeason
      ? Math.round(limit(work.quality + (pathRoll(life, "premium-writer:critics:" + work.id) - .5) * 42, 0, 100))
      : work.acclaim;
    const gross = annualReaders * genres[work.genre].margin;
    const earned = work.channel === "publisher" ? Math.max(0, gross - work.advanceDue) : gross;
    const readers = work.readers + annualReaders;
    const advanceDue = Math.max(0, work.advanceDue - gross);
    const releaseNote = firstSeason || work.publicity > 0 || spark || (work.readers < 1_000 && readers >= 1_000);
    if (releaseNote) {
      const headline = annualReaders >= 620 ? t("Бестселър", "Bestseller")
        : acclaim >= 78 ? t("Силни отзиви", "Strong reviews")
        : annualReaders < 35 ? t("Слаб отзвук", "Quiet reception") : t("Нови читатели", "New readers");
      eventsHere("reviews", t(headline.bg + " за „" + work.title + "“ · " + annualReaders
        + (work.genre === "article" ? " прочитания." : " екземпляра тази година."),
      headline.en + " for “" + work.title + "” · " + annualReaders + (work.genre === "article" ? " reads." : " copies this year.")));
      standing = Math.min(100, standing + (acclaim >= 78 ? 9 : annualReaders >= 620 ? 7 : 2));
    }
    if (firstSeason && acclaim >= 83 && pathRoll(life, "premium-writer:prize:" + work.id) > .54) {
      eventsHere("prize", t("„" + work.title + "“ взе литературно отличие.", "“" + work.title + "” earned a literary distinction."));
      standing = Math.min(100, standing + 9);
    }
    const partner = life.premium?.actor?.credits;
    for (const license of work.licenses) {
      if (license.format !== "translation" && license.age + 2 === life.age) {
        const cast = partner?.some(credit => credit.projectId === "adapt-" + work.id + "-" + license.format);
        eventsHere(license.format, t("Премиера на „" + work.title + "“" + (cast ? " с твое участие." : " с екипа на продуцента."),
          "“" + work.title + "” premiered" + (cast ? " with you in the cast." : " with the producer's cast.")));
      }
    }
    if (ended && (work.licenses.length || readers > 0)) {
      eventsHere("estate", t("Авторските права върху „" + work.title + "“ са отбелязани в наследството.",
        "The rights to “" + work.title + "” were recorded in the estate."));
    }
    cashDelta += earned;
    return {...work, readers, advanceDue, acclaim, seasons: work.seasons + 1, publicity: 0};
  });
  if (cashDelta) events.push({id: "royalties", text: t("Авторски приходи за годината: €" + money(cashDelta) + ".",
    "Royalties this year: €" + money(cashDelta) + ".")});
  return {state: {...state, works, standing, earnings: state.earnings + cashDelta}, events, cashDelta};
}

export function writerView(life: GameState, state?: WriterState, rules: 1 | 2 = 1): PremiumView {
  return rules === 2 ? writerViewV2(life, state) : writerViewV1(life, state);
}

export function applyWriter(life: GameState, state: WriterState | undefined, id: string, input?: string, rules: 1 | 2 = 1): PremiumUpdate<WriterState> | null {
  return rules === 2 ? applyWriterV2(life, state, id, input) : applyWriterV1(life, state, id, input);
}

export function closeWriter(life: GameState, state: WriterState, ended: boolean, rules: 1 | 2 = 1): PremiumYear<WriterState> {
  return rules === 2 ? closeWriterV2(life, state, ended) : closeWriterV1(life, state, ended);
}
