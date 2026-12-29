import { avatarStages, defaultAvatar, defaultMaleAvatar, getAvatarLook, type AvatarPresentation, type AvatarTraits } from "./avatar.ts";
import { gameName } from "./brand.ts";
import type { WardrobeSelection } from "./premiumWardrobe.ts";
import { moduleText } from "./content/modules.ts";

import type { GameplayPack, WardrobePack } from "./premiumModel.ts";

type Localized = { bg: string; en: string };
const t = (bg: string, en: string): Localized => ({ bg, en });

type StoreScene = {
  prompt: Localized;
  choices: readonly [{ label: Localized; outcome: Localized }, { label: Localized; outcome: Localized }];
};

type ProductDetails = {
  name: Localized;
  pitch: Localized;
  features: readonly Localized[];
  entrance: Localized;
  accent: string;
};

type Pack = ProductDetails & {
  category: "packs";
  id: GameplayPack;
  scene: StoreScene;
};

type Collection = ProductDetails & {
  category: "wardrobe";
  id: WardrobePack;
  presentation: AvatarPresentation;
};

export type StoreProduct = Pack | Collection;
export type StoreProductId = StoreProduct["id"];
export const featuredStoreProduct = "vampire";

export const storeSections = [
  { id: "packs", label: t("Разширения", "Expansions"), products: ["vip", "rentals", "aesthetics"] },
  { id: "careers", label: t("Кариери", "Careers"), products: ["creator", "actor", "politics", "writer"] },
  { id: "wardrobe", label: t("Гардероб", "Wardrobe"), products: ["after-eight-female", "after-eight-male"] },
] as const satisfies readonly { id: string; label: Localized; products: readonly StoreProductId[] }[];

export type StoreFilter = "all" | (typeof storeSections)[number]["id"];

export const storeFilters = [
  { id: "all", label: t("Всички", "All") },
  ...storeSections,
] as const;

export const storeCardCopy: Record<StoreProductId, Localized> = {
  vip: t("Три живота и втори шанс за важните решения.", "Three lives and a second chance at life’s big decisions."),
  rentals: t("Купувай имоти и управлявай наематели.", "Buy property and manage tenants."),
  vampire: t("Пробуди се в Трявна. Живей през вековете.", "Awaken in Tryavna. Live through the centuries."),
  creator: t("Изгради публика и сключвай сделки с марки.", "Build an audience and sign brand deals."),
  actor: t("От първи кастинг до голямата сцена.", "From your first audition to the big stage."),
  politics: t("Спечели избори и управлявай мандат.", "Win elections and serve a term."),
  writer: t("Напиши книга и намери своята публика.", "Write a book and find your audience."),
  aesthetics: t("Пробвай процедури върху аватара си.", "Preview treatments on your avatar."),
  "after-eight-female": t("Прически, грим и аксесоари за женска вечерна визия.", "Hairstyles, makeup, and accessories for a women’s evening look."),
  "after-eight-male": t("Прически, грим и аксесоари за мъжка вечерна визия.", "Hairstyles, makeup, and accessories for a men’s evening look."),
};

export function storeCardPitch(id: StoreProductId): Localized {
  return moduleText("premium-" + id, "card", storeCardCopy[id]);
}

export const storeCopy = {
  title: t("Магазин", "Store"),
  previewNote: t("Разгледай колекциите и пробвай сцените. Реалните покупки ще се появят след активиране в мобилния магазин.",
    "Explore the collections and try the scenes. Purchases will be available when the packs launch."),
  comingSoon: t("Покупките предстоят", "Purchases coming soon"),
  oneTime: t("Еднократно отключване", "One-time unlock"),
  included: t("Какво включва", "What’s included"),
  entry: t("Къде започваш", "Where to start"),
  scene: t("Пробна сцена", "Preview scene"),
  tryAgain: t("Друг избор", "Try another choice"),
  tryOn: t("Пробвай визия", "Try on a look"),
  age: t("Възраст на аватара", "Avatar age"),
  resetLook: t("Изчисти визията", "Clear look"),
  portrait: t("Пробна визия", "Preview portrait"),
} as const;

const wardrobeFeatures = [
  t("Къси, средни, дълги и прибрани прически, включително къдрици и дредове",
    "Short, medium, long, and tied styles, including curls and locs"),
  t("10 цветови ефекта, включително балеаж, кичури и двуцветно боядисване",
    "10 color options, including balayage, highlights, and split dye"),
  t("Гримове, 5 очни линии и 5 вида мигли за комбиниране", "Makeup looks, 5 eyeliners, and 5 lash styles to mix and match"),
  t("8 аксесоара, 2 тоалета и отделни форми за очи и устни", "8 accessories, 2 outfits, and independent eye and lip shapes"),
  t("Елементите могат да се носят от 13 г.", "Pieces can be worn from age 13"),
];
const wardrobeEntrance = t("Профил → Гардероб. Пробвай всеки елемент и съчетай няколко в една визия.",
  "Profile → Wardrobe. Try every piece and mix several in a single look.");

export const storeProducts: readonly StoreProduct[] = [
  {
    id: "vip", category: "packs", name: t(gameName.bg + " VIP", gameName.en + " VIP"), accent: "#DBB47D",
    pitch: t("Върни се на важен рожден ден и виж какво става, когато избереш друг път.",
      "Return to a turning-point birthday and see where a different choice takes you."),
    features: [
      t("Три активни живота с отделни дневници", "Three active lives with separate journals"),
      t("„Ами ако?“ разклонява живот до пет рождени дни назад", "What If? branches a life from one of the last five birthdays"),
      t("Три начални истории, тема за дневника и портретни рамки", "Three starting stories, a journal theme and portrait frames"),
    ],
    entrance: t("Начало → Животи. Избери отделен слот или разклони приключил рожден ден от дневника.",
      "Home → Lives. Choose a separate slot or branch from a completed birthday in the journal."),
    scene: {
      prompt: t("На 24 г. получаваш предложение за работа в София. Семейното ателие в Трявна също разчита на теб.",
        "At 24, you get a job offer in Sofia. The family workshop in Tryavna is counting on you too."),
      choices: [
        { label: t("Замини за София", "Move to Sofia"), outcome: t("Новата работа влиза в твоя втори слот. Животът в Трявна остава достъпен, за да проследиш и него.", "The new job goes into a second slot. Your life in Tryavna is still there to play.") },
        { label: t("Остани в ателието", "Stay at the workshop"), outcome: t("Вземаш първата си поръчка за собствен дизайн. И двата дневника започват от същия рожден ден.", "You get the first commission for your design. Both journals begin at the same birthday.") },
      ],
    },
  },
  {
    id: "rentals", category: "packs", name: t("Имоти и наеми", "Property & Rentals"), accent: "#9DD1B5",
    pitch: t("Купи жилище, избери наемател и виж дали ремонтът ще се изплати.",
      "Buy a home, choose a tenant and see whether the renovation pays off."),
    features: [
      t("До три инвестиционни имота в София, Пловдив, Варна и Трявна", "Up to three investment properties across Sofia, Plovdiv, Varna and Tryavna"),
      t("Обяви, договори, депозити и решения за ремонт", "Listings, leases, deposits and renovation decisions"),
      t("Годишен отчет за приходи, празни месеци, разходи и ипотека", "Annual reports on rent, vacancy, expenses and financing"),
    ],
    entrance: t("Пари → Жилище и имоти → Имоти и наеми. Първият договор е достъпен за пълнолетен герой с подходящ имот.",
      "Money → Home & property → Property & Rentals. An adult character with an eligible property can sign the first lease."),
    scene: {
      prompt: t("Двустаен апартамент във Варна е празен. Предлагат ти по-нисък наем за цялата година.",
        "A one-bedroom flat in Varna is empty. A tenant offers a lower rent for a full year."),
      choices: [
        { label: t("Подпиши за година", "Sign for a year"), outcome: t("Получаваш €540 месечно за 12 месеца. След €1 280 разходи остават €5 200 преди данък и ипотека.", "You receive €540 a month for 12 months. After €1,280 of costs, €5,200 is left before tax and mortgage payments.") },
        { label: t("Изчакай по-висок наем", "Wait for a higher rent"), outcome: t("Два месеца по-късно подписваш за €610. За годината остават €4 820 след същите разходи, преди данък и ипотека.", "Two months later you sign at €610. After the same costs, the year leaves €4,820 before tax and mortgage payments.") },
      ],
    },
  },
  {
    id: "creator", category: "packs", name: t("Инфлуенсър", "Influencer"), accent: "#F0AE90",
    pitch: t("Започни с един клип. Изгради аудитория, избирай с кого работиш и превърни канала си в професия.",
      "Start with one video. Build an audience, choose your partners and turn a channel into a career."),
    features: [
      t("Канали за кратко видео, дълги формати и общност", "Channels for short video, long-form content and community"),
      t("Съдържателен календар, колаборации и договори с марки", "Content calendar, collaborations and brand contracts"),
      t("Доходи, авторски претенции и решения при публична криза", "Income, copyright claims and public crisis decisions"),
    ],
    entrance: t("Кариера → Специални → Инфлуенсър. От 14 г. можеш да развиваш канал. Платените сделки в играта започват от 18 г.",
      "Career → Special → Influencer. Build a channel from age 14. In-game paid deals begin at 18."),
    scene: {
      prompt: t("След популярен клип местна марка предлага €800 за видео. Иска изключителност за три месеца.",
        "After a popular video, a local brand offers €800 for a post and asks for three months of exclusivity."),
      choices: [
        { label: t("Договори по-кратък срок", "Negotiate a shorter term"), outcome: t("Сделката пада на €620 с ясно обозначено партньорство. След месец можеш да приемеш предложение от друга марка.", "You agree to a disclosed €620 partnership. After one month, you can work with another brand.") },
        { label: t("Откажи сделката", "Turn down the deal"), outcome: t("Приходът отпада. Запазваш свобода за темата и използваш мястото в календара за съвместен клип.", "You give up the fee. You keep editorial control and use the calendar slot for a collaboration.") },
      ],
    },
  },
  {
    id: "vampire", category: "packs", name: t("Кръволак", "Kravolak · The Undying"), accent: "#E1A4B1",
    pitch: t("В Трявна някой пази писмо с твоето име. Отвори го и започни вампирски живот, който може да продължи векове.",
      "Someone in Tryavna has a letter with your name on it. Open it and begin a vampire life that could last centuries."),
    features: [
      t("Два произхода, три развръзки и шанс да надживееш 250 години", "Two origins, three endings and a chance to live beyond 250"),
      t("Кръвен глад, доброволни дарители и синтетична кръв", "Blood hunger, willing donors and synthetic blood"),
      t("Убежища, ловци, нощни обети и решения с последици за семейството", "Safehouses, hunters, midnight oaths and choices that affect your family"),
    ],
    entrance: t("Места → След полунощ или магазинът → Кръволак. Пробуждането е от 18 г. след твой избор.",
      "Places → After Midnight or Store → Kravolak. Choose to awaken at 18 or older."),
    scene: {
      prompt: t("Писмото на баба ти те отвежда в убежище в Трявна. Гладът расте, а ловец разпитва съседите.",
        "Your grandmother’s letter leads you to a safehouse in Tryavna. Your hunger is growing and a hunter is questioning the neighbours."),
      choices: [
        { label: t("Използвай синтетичния запас", "Use the synthetic supply"), outcome: t("Гладът намалява, без никой да идва в къщата. Остава ти една доза, а следващата доставка струва пари.", "Hunger falls without bringing anyone to the house. One ration remains, and the next delivery costs money.") },
        { label: t("Помоли доверен дарител", "Ask a trusted donor"), outcome: t("Дарителят се съгласява и гладът спада повече. Съсед разпознава госта. Ловецът получава нова следа.", "The donor agrees and hunger falls further. A neighbour recognizes your visitor, giving the hunter a new lead.") },
      ],
    },
  },
  {
    id: "actor", category: "packs", name: t("Актьор", "Actor"), accent: "#F1C2A0",
    pitch: t("От първи кастинг до роля, която хората помнят. Построй кариера на сцена, пред камера или зад микрофон.",
      "From your first audition to a role people remember. Build a career on stage, on screen or behind the mic."),
    features: [
      t("Театрални трупи, кино и сериали, дублаж", "Theatre companies, film and TV, and voice acting"),
      t("Кастинги, агенти, договаряне и подготовка за роля", "Auditions, agents, negotiation and role preparation"),
      t("Критика, фестивали, премиери, награди и повторно използване на записи", "Reviews, festivals, premieres, awards and reuse of recordings"),
    ],
    entrance: t("Кариера → Специални → Актьор. В „Работа“ репетираш и снимаш по подписания договор.",
      "Career → Special → Actor. Rehearse and shoot under your signed contract in Work."),
    scene: {
      prompt: t("Театърът ти предлага сезонен договор, но първите две репетиции съвпадат със снимки за независим филм.",
        "A theatre offers a season contract, but the first two rehearsals clash with your shoot for an independent film."),
      choices: [
        { label: t("Влез в трупата", "Join the company"), outcome: t("Отказваш снимките. Първата роля носи редовен доход и запознанство с режисьор, който те кани за следващ сезон.", "You turn down the shoot. Your first role brings steady income and a director who invites you back next season.") },
        { label: t("Избери филма", "Choose the film"), outcome: t("Договорът е по-кратък. Пилотната прожекция ти носи рецензия и нов материал за портфолиото.", "The contract is shorter. A test screening gets you a review and new material for your reel.") },
      ],
    },
  },
  {
    id: "politics", category: "packs", name: t("Политик", "Politician"), accent: "#ABC7E1",
    pitch: t("Спечели доверието на квартала. След изборите идва по-трудното — да изпълниш обещанията си.",
      "Earn your neighbourhood’s trust. After the election comes the harder part: keeping your promises."),
    features: [
      t("Местни и парламентарни избори, кабинет и президентска надпревара", "Local and parliamentary elections, cabinet formation and a presidential race"),
      t("Платформи, дебати, коалиции и отчет на кампанията", "Platforms, debates, coalitions and campaign accounts"),
      t("Мандати с бюджет, гласувания и последствия за следващите избори", "Terms with budgets, votes and consequences for your next election"),
    ],
    entrance: t("Кариера → Специални → Политик. Възрастта, адресът и условията за участие зависят от избора.",
      "Career → Special → Politician. Age, residence and eligibility depend on the office."),
    scene: {
      prompt: t("След победа в общината имаш бюджет или за по-чести автобуси, или за ремонт на покрива на училището.",
        "After winning locally, your budget can fund either more frequent buses or repairs to the school roof."),
      choices: [
        { label: t("Увеличи автобусите", "Add more buses"), outcome: t("Съветът приема мярката. Пътуването от кварталите се подобрява, но училището остава задача за догодина.", "The council approves. Commutes improve, but the school remains on next year’s agenda.") },
        { label: t("Ремонтирай училището", "Repair the school"), outcome: t("Учебната година започва по план. Следващото обществено обсъждане започва с въпрос за автобусите.", "The school year starts on time. At the next public meeting, the first question is about buses.") },
      ],
    },
  },
  {
    id: "writer", category: "packs", name: t("Писател", "Writer"), accent: "#DAC39B",
    pitch: t("Довърши ръкописа. Намери издател или издай сам. Виж коя история ще остави следа.",
      "Finish a manuscript and pitch a publisher or self-publish. Find out which work leaves a mark."),
    features: [
      t("Поезия, романи, книги и статии", "Poems, novels, books and articles"),
      t("Редакция, издателски предложения, рецензии и авторски права", "Editing, publishing offers, reviews and rights"),
      t("Тиражи, бестселъри и екранизации с актьорския пакет", "Sales, bestsellers and screen adaptations with the Actor pack"),
    ],
    entrance: t("Кариера → Специални → Писател.", "Career → Special → Writer."),
    scene: {
      prompt: t("Издател предлага аванс за първата ти книга, но иска права за екранизация.", "A publisher offers an advance on your first book and asks for screen rights."),
      choices: [
        { label: t("Запази правата", "Keep the rights"), outcome: t("Търсиш издател с по-тесен договор и запазваш възможността да преговаряш за екранизация.", "You seek a narrower publishing deal and keep the option to negotiate an adaptation.") },
        { label: t("Приеми аванса", "Accept the advance"), outcome: t("Книгата получава бюджет за печат. За евентуална екранизация решава издателят.", "The book gets a print budget. The publisher controls future screen deals.") },
      ],
    },
  },
  {
    id: "aesthetics", category: "packs", name: t("Естетика", "Aesthetics"), accent: "#F2BDD0",
    pitch: t("Изпробвай нова визия за героя си и я виж в дневника веднага след процедурата.",
      "Try a new look on your character and see it in the journal as soon as the treatment is done."),
    features: [
      t("Хиалурон, скули, ботокс, екстеншъни, мигли и вежди", "Lip filler, cheek contour, Botox, extensions, lashes and brows"),
      t("Визуализация на текущия аватар преди потвърждение", "Preview the treatment on your current avatar before confirming"),
      t("Ефект за една игрова година и повторение по избор", "Results last one game year and can be refreshed by choice"),
    ],
    entrance: t("Отвори „Визия и грижа“ в „Дейности“.", "Open Appearance and care in Activities."),
    scene: {
      prompt: t("Утре имаш премиера. Искаш промяна, която да се вижда и отблизо.", "Your premiere is tomorrow. You want a change that shows up in close-ups."),
      choices: [
        { label: t("Пробвай екстеншъни", "Preview extensions"), outcome: t("Косата пада свободно под раменете. Можеш да запазиш визията за една игрова година.", "Your hair falls below your shoulders. You can keep the look for one game year.") },
        { label: t("Пробвай мигли", "Preview lashes"), outcome: t("Очите получават акцент, който се вижда в портрета и дневника.", "Your eyes get a visible accent in the portrait and journal.") },
      ],
    },
  },
  {
    id: "after-eight-female", category: "wardrobe", presentation: "female", accent: "#F3C4B5",
    name: t("София след 8 · Женска", "Sofia After 8 · Women’s"),
    pitch: t("От френско каре до дълги пластове с балеаж. Довърши визията с очна линия, мигли и бижута.",
      "Go from a French bob to long balayage layers. Finish the look with liner, lashes, and jewelry."),
    features: wardrobeFeatures, entrance: wardrobeEntrance,
  },
  {
    id: "after-eight-male", category: "wardrobe", presentation: "male", accent: "#C8D9ED",
    name: t("София след 8 · Мъжка", "Sofia After 8 · Men’s"),
    pitch: t("Къс кроп, къдрици или дълги дредове. Добави цвят, опушен грим и аксесоари.",
      "Try a short crop, curls, or long locs. Add color, smoky makeup, and accessories."),
    features: wardrobeFeatures, entrance: wardrobeEntrance,
  },
];

export function findStoreProduct(id: StoreProductId | undefined) {
  const product = storeProducts.find(product => product.id === id);
  if (!product) return;
  const moduleId = "premium-" + product.id;
  const copy = {
    name: moduleText(moduleId, "name", product.name),
    pitch: moduleText(moduleId, "pitch", product.pitch),
    entrance: moduleText(moduleId, "entrance", product.entrance),
    features: product.features.map((feature, index) => moduleText(moduleId, `feature.${index + 1}`, feature)),
  };
  if (product.category === "wardrobe") return { ...product, ...copy };
  const { prompt, choices: [left, right] } = product.scene;
  const scene: StoreScene = { prompt: moduleText(moduleId, "scene.prompt", prompt), choices: [
    { label: moduleText(moduleId, "scene.first.label", left.label), outcome: moduleText(moduleId, "scene.first.outcome", left.outcome) },
    { label: moduleText(moduleId, "scene.second.label", right.label), outcome: moduleText(moduleId, "scene.second.outcome", right.outcome) },
  ] };
  return { ...product, ...copy, scene };
}

export const wardrobeStages = avatarStages.filter(stage => stage.tier >= 3);
export const wardrobeProductFor = (presentation: AvatarPresentation | undefined): WardrobePack =>
  presentation === "male" ? "after-eight-male" : "after-eight-female";

export function storePortrait(presentation: AvatarPresentation, traits: AvatarTraits | null, age: number, selection: WardrobeSelection) {
  const matches = traits && (traits.presentation ?? "female") === presentation;
  const base = matches ? traits : presentation === "male" ? defaultMaleAvatar : defaultAvatar;
  return getAvatarLook(base, age, [], selection);
}
