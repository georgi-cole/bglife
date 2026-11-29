import type { AvatarPresentation, AvatarStage } from "./avatar.ts";

export const wardrobeSlots = {
  hair: { bg: "Прически", en: "Hair" },
  eyes: { bg: "Очи", en: "Eyes" },
  lips: { bg: "Устни", en: "Lips" },
  makeup: { bg: "Грим", en: "Makeup" },
  outfit: { bg: "Облекло", en: "Clothing" },
} as const;

export type WardrobeSlot = keyof typeof wardrobeSlots;

const item = <const Id extends string, const Slot extends WardrobeSlot>(
  id: Id, slot: Slot, bg: string, en: string,
): { id: Id; slot: Slot; name: { bg: string; en: string } } =>
  ({ id, slot, name: { bg, en } });

export const wardrobeCollections = {
  female: [
    item("silk-wave", "hair", "Копринена вълна", "Silk Wave"),
    item("velvet-bob", "hair", "Кадифено каре", "Velvet Bob"),
    item("city-layers", "hair", "Градски пластове", "City Layers"),
    item("low-knot", "hair", "Нисък кок", "Low Knot"),
    item("soft-almond", "eyes", "Мек бадем", "Soft Almond"),
    item("open-round", "eyes", "Отворен поглед", "Open Round"),
    item("defined-bow", "lips", "Ясна извивка", "Defined Bow"),
    item("sculpted-full", "lips", "Мек обем", "Sculpted Full"),
    item("rose-glow", "makeup", "Розов отблясък", "Rose Glow"),
    item("plum-line", "makeup", "Сливов акцент", "Plum Line"),
    item("gallery-night", "outfit", "Вечер в галерията", "Gallery Night"),
    item("green-velvet", "outfit", "Зелено кадифе", "Green Velvet"),
  ],
  male: [
    item("textured-crop", "hair", "Текстурирано късо", "Textured Crop"),
    item("clean-side-part", "hair", "Класически път", "Clean Side Part"),
    item("loose-curtains", "hair", "Свободни кичури", "Loose Curtains"),
    item("brushed-back", "hair", "Вълна назад", "Brushed Back"),
    item("level-gaze", "eyes", "Ясен поглед", "Level Gaze"),
    item("deep-set", "eyes", "Дълбок поглед", "Deep Set"),
    item("relaxed-line", "lips", "Спокойна линия", "Relaxed Line"),
    item("rounded-edge", "lips", "Заоблен контур", "Rounded Edge"),
    item("matte-finish", "makeup", "Сатенен тен", "Satin Finish"),
    item("smoked-line", "makeup", "Опушен акцент", "Smoked Line"),
    item("night-blazer", "outfit", "Вечерно сако", "Night Blazer"),
    item("city-coat", "outfit", "Градско палто", "City Coat"),
  ],
} as const;

type WardrobePiece = typeof wardrobeCollections[AvatarPresentation][number];
export type WardrobeId<Slot extends WardrobeSlot> = Extract<WardrobePiece, { slot: Slot }>["id"];
export type WardrobeSelection = Partial<{ [Slot in WardrobeSlot]: WardrobeId<Slot> }>;

export function toggleWardrobePiece(selection: WardrobeSelection, piece: WardrobePiece): WardrobeSelection {
  return { ...selection, [piece.slot]: selection[piece.slot] === piece.id ? undefined : piece.id };
}

export const wardrobeOpeningLook = {
  female: { hair: "silk-wave", eyes: "soft-almond", lips: "defined-bow", makeup: "rose-glow", outfit: "gallery-night" },
  male: { hair: "brushed-back", eyes: "deep-set", lips: "relaxed-line", makeup: "matte-finish", outfit: "night-blazer" },
} as const satisfies Record<AvatarPresentation, WardrobeSelection>;

export function fitWardrobe(selection: WardrobeSelection | undefined, presentation: AvatarPresentation, stage: AvatarStage) {
  if (!selection || stage.tier < 3) return undefined;

  const allowed = wardrobeCollections[presentation];
  const matches = <Slot extends WardrobeSlot>(slot: Slot): WardrobeSelection[Slot] => {
    const id = selection[slot];
    return allowed.some(piece => piece.slot === slot && piece.id === id) ? id : undefined;
  };

  return {
    hair: matches("hair"), eyes: matches("eyes"), lips: matches("lips"),
    makeup: matches("makeup"), outfit: matches("outfit"),
  };
}
