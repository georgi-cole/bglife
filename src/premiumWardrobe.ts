import type { AvatarPresentation, AvatarStage } from "./avatar.ts";

export const wardrobeSlots = {
  hair: { bg: "Прически", en: "Haircuts" },
  hairColor: { bg: "Цвят и кичури", en: "Color & highlights" },
  eyes: { bg: "Очи", en: "Eyes" },
  lips: { bg: "Устни", en: "Lips" },
  makeup: { bg: "Грим", en: "Makeup" },
  liner: { bg: "Очна линия", en: "Eyeliner" },
  lashes: { bg: "Мигли", en: "Lashes" },
  hairAccessory: { bg: "За коса", en: "Hair accessories" },
  jewelry: { bg: "Бижута и очила", en: "Jewelry & glasses" },
  outfit: { bg: "Облекло", en: "Clothing" },
} as const;

export type WardrobeSlot = keyof typeof wardrobeSlots;

export const wardrobeSections = [
  { id: "hair", label: { bg: "Коса", en: "Hair" }, slots: ["hair", "hairColor"] },
  { id: "face", label: { bg: "Лице", en: "Face" }, slots: ["makeup", "liner", "lashes", "eyes", "lips"] },
  { id: "accessories", label: { bg: "Аксесоари", en: "Accessories" }, slots: ["hairAccessory", "jewelry"] },
  { id: "outfit", label: { bg: "Облекло", en: "Clothing" }, slots: ["outfit"] },
] as const satisfies readonly { id: string; label: { bg: string; en: string }; slots: readonly [WardrobeSlot, ...WardrobeSlot[]] }[];

export function wardrobeSectionFor(slot: WardrobeSlot) {
  return wardrobeSections.find(section => section.slots.some(member => member === slot))!;
}

const item = <const Id extends string, const Slot extends WardrobeSlot>(
  id: Id, slot: Slot, bg: string, en: string,
): { id: Id; slot: Slot; name: { bg: string; en: string } } =>
  ({ id, slot, name: { bg, en } });

const sharedHair = [
  item("curly-wolf", "hair", "Къдрави етажи", "Curly Wolf Cut"),
  item("coily-halo", "hair", "Обемни спираловидни къдрици", "Coily Halo"),
  item("shoulder-locs", "hair", "Дредове до раменете", "Shoulder-Length Locs"),
] as const;

const beauty = [
  item("mocha-balayage", "hairColor", "Мока балеаж", "Mocha Balayage"),
  item("caramel-ribbons", "hairColor", "Карамелени кичури", "Caramel Ribbon Highlights"),
  item("beige-babylights", "hairColor", "Фини бежови кичури", "Beige Babylights"),
  item("rooted-ice", "hairColor", "Ледено русо с тъмни корени", "Rooted Icy Blonde"),
  item("apricot-copper", "hairColor", "Кайсиева мед", "Apricot Copper"),
  item("cherry-cola", "hairColor", "Черешова кола", "Cherry Cola"),
  item("black-plum", "hairColor", "Тъмна слива", "Black Plum"),
  item("lavender-dip", "hairColor", "Лавандулови връхчета", "Lavender Dip Dye"),
  item("teal-split", "hairColor", "Тюркоазено и черно", "Black & Teal Split Dye"),
  item("blue-black", "hairColor", "Синьо-черно", "Blue-Black Gloss"),
  item("frosted-blue", "makeup", "Ледени сини сенки", "Frosted Blue Shadow"),
  item("berry-flush", "makeup", "Малинов руж и гланц", "Berry Blush & Gloss"),
  item("espresso-smoke", "makeup", "Опушени сенки еспресо", "Espresso Smoky Eye"),
  item("micro-wing", "liner", "Фина черна очна линия", "Black Micro-Wing"),
  item("brown-kohl", "liner", "Мек кафяв молив", "Smudged Brown Kohl"),
  item("cobalt-wing", "liner", "Кобалтова котешка линия", "Cobalt Cat-Eye"),
  item("emerald-cut", "liner", "Графична изумрудена линия", "Emerald Graphic Liner"),
  item("silver-double", "liner", "Двойна сребриста линия", "Silver Double Wing"),
  item("brown-mascara", "lashes", "Кафява спирала", "Brown Mascara"),
  item("wispy-half", "lashes", "Фини половинки мигли", "Wispy Half Lashes"),
  item("cat-eye-clusters", "lashes", "Снопчета за котешки поглед", "Cat-Eye Lash Clusters"),
  item("sculpted-spikes", "lashes", "Изразителни мигли на снопчета", "Sculpted Spike Lashes"),
  item("full-strip", "lashes", "Цяла лента мигли", "Full Strip Lashes"),
  item("satin-ribbon", "hairAccessory", "Бордова сатенена панделка", "Burgundy Satin Bow"),
  item("pearl-barrette", "hairAccessory", "Перлена шнола", "Pearl Barrette"),
  item("zigzag-band", "hairAccessory", "Зигзагообразна диадема", "Zigzag Headband"),
  item("crystal-pins", "hairAccessory", "Фиби с кристали", "Crystal Hairpins"),
  item("gold-hoops", "jewelry", "Златни халки", "Gold Hoops"),
  item("silver-cuffs", "jewelry", "Сребърни кафи за уши", "Silver Ear Cuffs"),
  item("pearl-drops", "jewelry", "Висящи перли", "Pearl Drop Earrings"),
  item("tortoise-frames", "jewelry", "Очила с кехлибарени рамки", "Tortoiseshell Glasses"),
] as const;

export const wardrobeCollections = {
  female: [
    item("silk-wave", "hair", "Копринена вълна", "Silk Wave"),
    item("velvet-bob", "hair", "Кадифено каре", "Velvet Bob"),
    item("city-layers", "hair", "Градски пластове", "City Layers"),
    item("low-knot", "hair", "Нисък кок", "Low Knot"),
    item("polished-pixie", "hair", "Гладка пикси прическа", "Polished Pixie"),
    item("french-bob", "hair", "Френско каре с бретон", "French Bob"),
    item("collarbone-lob", "hair", "Каре до ключиците", "Collarbone Lob"),
    item("midi-blowout", "hair", "Обем до раменете", "Midi Blowout"),
    item("butterfly-layers", "hair", "Дълги пластове тип пеперуда", "Butterfly Layers"),
    item("xxl-waves", "hair", "Екстра дълги вълни", "XXL Waves"),
    item("twin-braids", "hair", "Две дълги плитки", "Long Twin Braids"),
    ...sharedHair,
    item("soft-almond", "eyes", "Мек бадем", "Soft Almond"),
    item("open-round", "eyes", "Отворен поглед", "Open Round"),
    item("defined-bow", "lips", "Ясна извивка", "Defined Bow"),
    item("sculpted-full", "lips", "Мек обем", "Sculpted Full"),
    item("rose-glow", "makeup", "Розов отблясък", "Rose Glow"),
    item("plum-line", "makeup", "Сливов акцент", "Plum Line"),
    item("gallery-night", "outfit", "Вечер в галерията", "Gallery Night"),
    item("green-velvet", "outfit", "Зелено кадифе", "Green Velvet"),
    ...beauty,
  ],
  male: [
    item("textured-crop", "hair", "Текстурирано късо", "Textured Crop"),
    item("clean-side-part", "hair", "Класически път", "Clean Side Part"),
    item("loose-curtains", "hair", "Свободни кичури", "Loose Curtains"),
    item("brushed-back", "hair", "Вълна назад", "Brushed Back"),
    item("tailored-buzz", "hair", "Къса подстрижка с преливане", "Tailored Buzz"),
    item("french-crop", "hair", "Френски кроп", "French Crop"),
    item("tapered-curls", "hair", "Къдрици с къси страни", "Tapered Curls"),
    item("mid-flow", "hair", "Среднодълга коса назад", "Mid-Length Flow"),
    item("low-ponytail", "hair", "Ниска опашка", "Low Ponytail"),
    ...sharedHair,
    item("level-gaze", "eyes", "Ясен поглед", "Level Gaze"),
    item("deep-set", "eyes", "Дълбок поглед", "Deep Set"),
    item("relaxed-line", "lips", "Спокойна линия", "Relaxed Line"),
    item("rounded-edge", "lips", "Заоблен контур", "Rounded Edge"),
    item("matte-finish", "makeup", "Сатенен тен", "Satin Finish"),
    item("smoked-line", "makeup", "Опушен акцент", "Smoked Line"),
    item("night-blazer", "outfit", "Вечерно сако", "Night Blazer"),
    item("city-coat", "outfit", "Градско палто", "City Coat"),
    ...beauty,
  ],
} as const;

type WardrobePiece = typeof wardrobeCollections[AvatarPresentation][number];
export type WardrobeId<Slot extends WardrobeSlot> = Extract<WardrobePiece, { slot: Slot }>["id"];
export type WardrobeSelection = Partial<{ [Slot in WardrobeSlot]: WardrobeId<Slot> }>;

export function toggleWardrobePiece(selection: WardrobeSelection, piece: WardrobePiece): WardrobeSelection {
  return { ...selection, [piece.slot]: selection[piece.slot] === piece.id ? undefined : piece.id };
}

export const wardrobeOpeningLook = {
  female: { hair: "french-bob", hairColor: "mocha-balayage", eyes: "soft-almond", lips: "defined-bow",
    makeup: "berry-flush", liner: "cobalt-wing", lashes: "wispy-half", hairAccessory: "pearl-barrette", outfit: "gallery-night" },
  male: { hair: "tapered-curls", hairColor: "black-plum", eyes: "deep-set", lips: "relaxed-line",
    makeup: "espresso-smoke", jewelry: "silver-cuffs", outfit: "night-blazer" },
} as const satisfies Record<AvatarPresentation, WardrobeSelection>;

export function fitWardrobe(selection: WardrobeSelection | undefined, presentation: AvatarPresentation, stage: AvatarStage) {
  if (!selection || stage.tier < 3) return undefined;

  const allowed = wardrobeCollections[presentation];
  const matches = <Slot extends WardrobeSlot>(slot: Slot): WardrobeSelection[Slot] => {
    const id = selection[slot];
    return allowed.some(piece => piece.slot === slot && piece.id === id) ? id : undefined;
  };

  return {
    hair: matches("hair"), hairColor: matches("hairColor"), eyes: matches("eyes"), lips: matches("lips"),
    makeup: matches("makeup"), liner: matches("liner"), lashes: matches("lashes"),
    hairAccessory: matches("hairAccessory"), jewelry: matches("jewelry"), outfit: matches("outfit"),
  };
}

export function wardrobeItemsFor(presentation: AvatarPresentation, slot: WardrobeSlot, length: HairLengthFilter = "all") {
  return wardrobeCollections[presentation].filter(piece => piece.slot === slot &&
    (piece.slot !== "hair" || length === "all" || wardrobeHairLength[piece.id] === length));
}

export const wardrobeHairLengths = {
  all: { bg: "Всички", en: "All" },
  short: { bg: "Къси", en: "Short" },
  medium: { bg: "Средни", en: "Medium" },
  long: { bg: "Дълги", en: "Long" },
  tied: { bg: "Прибрани", en: "Tied & braided" },
} as const;

export type HairLengthFilter = keyof typeof wardrobeHairLengths;

const wardrobeHairLength: Record<WardrobeId<"hair">, Exclude<HairLengthFilter, "all">> = {
  "silk-wave": "long", "velvet-bob": "short", "city-layers": "medium", "low-knot": "tied",
  "polished-pixie": "short", "french-bob": "short", "collarbone-lob": "medium", "midi-blowout": "medium",
  "butterfly-layers": "long", "xxl-waves": "long", "twin-braids": "tied",
  "textured-crop": "short", "clean-side-part": "short", "loose-curtains": "medium", "brushed-back": "short",
  "tailored-buzz": "short", "french-crop": "short", "tapered-curls": "short", "mid-flow": "medium",
  "low-ponytail": "tied", "curly-wolf": "medium", "coily-halo": "medium", "shoulder-locs": "long",
};
