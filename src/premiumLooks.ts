import { getAvatarLook, getAvatarStage, getAvatarTreatments, type AvatarPresentation, type AvatarProcedureLook, type AvatarTraits } from "./avatar.ts";
import type { GameState, Text } from "./engine.ts";
import type { PremiumAction, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { vampireAppearanceAge } from "./premiumVampire.ts";
import { justiceRestriction } from "./justiceState.ts";
import { fitWardrobe, isLegacyWardrobeAction, isWardrobePieceEquipped, legacyFrames, toggleWardrobePiece,
  wardrobePieceForAction, type WardrobeId, type WardrobeSelection } from "./premiumWardrobe.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

type Procedure = {
  label: Text;
  detail: Text;
  cost: number;
  minAge: number;
  clinic?: true;
};

export const looksProcedures = {
  "lip-filler": {
    label: t("Хиалуронов филър за устни", "Hyaluronic lip filler"),
    detail: t("Добавя дискретен обем. Формата и цветът на устните се запазват.", "Adds subtle volume and preserves the shape and color of the lips."),
    cost: 32_000, minAge: 18, clinic: true,
  },
  "cheek-contour": {
    label: t("Контур на скулите", "Cheek contour"),
    detail: t("Подчертава скулите отделно от устните и грима.", "Defines the cheeks independently of lip styling and makeup."),
    cost: 35_000, minAge: 18, clinic: true,
  },
  botox: {
    label: t("Ботокс", "Botox"),
    detail: t("Временно омекотява мимическите линии на портрета.", "Temporarily softens expression lines in the portrait."),
    cost: 28_000, minAge: 18, clinic: true,
  },
  extensions: {
    label: t("Екстеншъни", "Hair extensions"),
    detail: t("Добавя дължина към свободна прическа, като запазва естествения цвят.", "Adds length to loose hair while preserving its natural color."),
    cost: 16_000, minAge: 13,
  },
  lashes: {
    label: t("Мигли", "Lash styling"),
    detail: t("Очертани мигли, съчетани с подбраната форма на очите и грима.", "Defines the lashes and follows the selected eye shape and makeup."),
    cost: 5_500, minAge: 13,
  },
  brows: {
    label: t("Оформяне на вежди", "Brow shaping"),
    detail: t("Повдига и подчертава линията на веждите.", "Lifts and defines the brow line."),
    cost: 3_200, minAge: 13,
  },
} as const satisfies Record<string, Procedure>;

export type ProcedureId = keyof typeof looksProcedures;
type ExtensionStyle = {
  id: WardrobeId<"hair">;
  presentation: AvatarPresentation;
  label: Text;
};

const extensionStyles: readonly ExtensionStyle[] = [
  { id: "silk-wave", presentation: "female", label: t("Копринена вълна", "Silk Wave") },
  { id: "city-layers", presentation: "female", label: t("Градски пластове", "City Layers") },
  { id: "loose-curtains", presentation: "male", label: t("Свободни кичури", "Loose Curtains") },
  { id: "brushed-back", presentation: "male", label: t("Вълна назад", "Brushed Back") },
];

type ProcedureApplication = { age: number; intensity: 1 | 2; hair?: ExtensionStyle["id"] };
type LooksRules = 1 | 2;

export type LooksState = {
  wardrobe: WardrobeSelection;
  procedures: Partial<Record<ProcedureId, ProcedureApplication>>;
  upkeep?: Partial<Record<ProcedureId, true>>;
};

const emptyLooks: LooksState = { wardrobe: {}, procedures: {} };
const procedureIds = Object.keys(looksProcedures) as ProcedureId[];
const shortOrTiedHair = new Set([
  "crop", "buzz", "bun", "textured-crop", "low-knot", "polished-pixie", "tailored-buzz",
  "french-crop", "tapered-curls", "twin-braids", "low-ponytail", "side-sweep-crop", "braided-crown",
]);
const hairConflict = t("Избери свободна, съвместима прическа за екстеншъните.", "Choose a compatible loose hairstyle for extensions.");
const busySet = t("Снимачният договор пази текущата ти визия. Изчакай края на проекта.", "Your shooting contract preserves your current look. Wait until the project is finished.");
const castingApproval = t("Договорът пази текущата ти визия. Изчакай края на проекта или поискай разрешение от „Актьор“.",
  "Your contract preserves your current look. Wait until the project ends or request approval in Actor.");
const styledExtension = t("Салонът оформя косата заедно с екстеншъните. И двете промени са до следващия рожден ден.",
  "The salon styles your hair with the extensions. Both changes last until your next birthday.");
const applied = t("Ефектът е активен до следващия рожден ден.", "The effect is active until your next birthday.");
const legacyClinic = new Set(["aesthetics.filler", "aesthetics.botox"]);
const costBG = new Intl.NumberFormat("bg-BG", { maximumFractionDigits: 2 });
const costEN = new Intl.NumberFormat("en-IE", { maximumFractionDigits: 2 });

function amount(cost: number): Text {
  return t(costBG.format(cost / 100) + " €", "€" + costEN.format(cost / 100));
}

function getProcedure(id: string) {
  const style = id.startsWith("extensions.") ? extensionStyles.find(item => id === "extensions." + item.id) : undefined;
  const key = style ? "extensions" : id === "lip-filler-defined" ? "lip-filler" : id;
  if (!Object.hasOwn(looksProcedures, key)) return null;
  const procedure: Procedure = looksProcedures[key as ProcedureId];
  const intensity: 1 | 2 = id === "lip-filler-defined" ? 2 : 1;
  return {
    key: key as ProcedureId,
    procedure,
    intensity,
    style,
    label: style ? t(procedure.label.bg + " · " + style.label.bg, procedure.label.en + " · " + style.label.en)
      : intensity === 2 ? t("Хиалуронов филър · повече обем", "Hyaluronic lip filler · defined volume") : procedure.label,
    cost: intensity === 2 ? 39_000 : procedure.cost,
  };
}

export function looksPrice(id: string): number | undefined {
  return getProcedure(id)?.cost;
}

export function looksMinAge(id: string): number | undefined {
  return getProcedure(id)?.procedure.minAge;
}

function activeApplication(state: LooksState, key: ProcedureId, age: number): ProcedureApplication | undefined {
  const application = state.procedures[key];
  return application && application.age === age ? application : undefined;
}

function legacyTreatments(life: GameState) {
  return getAvatarTreatments(life.history, life.age);
}

function canShowExtensions(life: GameState, wardrobe: WardrobeSelection, visibleAge = vampireAppearanceAge(life, life.premium?.vampire), traits = life.avatar) {
  const avatar = getAvatarLook(traits, visibleAge, legacyTreatments(life), wardrobe);
  return !shortOrTiedHair.has(avatar.wardrobe?.hair ?? avatar.traits.hair);
}

export function looksNeedsAppearanceApproval(life: GameState): boolean {
  const contract = life.premium?.actor?.contract;
  return Boolean(contract && (contract.medium === "screen" || contract.medium === "television") && !contract.allowAppearanceChange);
}

function disabledReason(life: GameState, state: LooksState, selected: NonNullable<ReturnType<typeof getProcedure>>, rules: LooksRules, renewing = false): Text | undefined {
  const { key, procedure, cost, style } = selected;
  if (life.finished) return t("Животът е приключил.", "This life has ended.");
  if (life.age < procedure.minAge) {
    return t("Достъпно от " + procedure.minAge + " г.", "Available from age " + procedure.minAge + ".");
  }
  if (!renewing && activeApplication(state, key, life.age)) return applied;
  if (style && (rules === 1 || style.presentation !== (life.avatar?.presentation ?? "female") || (!renewing && canShowExtensions(life, state.wardrobe)))) return hairConflict;
  if (key === "extensions" && !style && !canShowExtensions(life, state.wardrobe)) return hairConflict;
  if (procedure.clinic &&
      (life.lifeSystems.medicalIssue || life.stats.health < 60 || life.lifeSystems.reproduction.pregnancy?.mother.id === "player")) {
    return t("Изчакай да приключи текущото здравно събитие.", "Wait for the current health event to end.");
  }
  const contract = life.premium?.actor?.contract;
  const legacyActor = life.path?.work.job?.special?.kind === "actor";
  if (rules === 1 && (legacyActor || (contract && contract.medium !== "voice"))) return busySet;
  if (rules === 2 && looksNeedsAppearanceApproval(life)) return castingApproval;
  if (rules === 2 && legacyActor) return busySet;
  if (life.cash < cost) return t("Нямаш достатъчно игрови средства.", "You don’t have enough in-game funds.");
  return undefined;
}

const upkeepPrefix = "upkeep.";

export function isLooksUpkeep(id: string): boolean {
  return id.startsWith(upkeepPrefix);
}

function upkeepProcedure(id: ProcedureId, application: ProcedureApplication) {
  const actionId = application.hair ? "extensions." + application.hair
    : id === "lip-filler" && application.intensity === 2 ? "lip-filler-defined" : id;
  const selected = getProcedure(actionId)!;
  return { ...selected, cost: Math.round(selected.cost * .55) };
}

function upkeepAction(state: LooksState, id: ProcedureId, application: ProcedureApplication): PremiumAction {
  const { label, cost } = upkeepProcedure(id, application);
  const price = amount(cost);
  return {
    id: upkeepPrefix + id,
    label: state.upkeep?.[id] ? t("Спри поддръжката · " + label.bg, "Cancel upkeep · " + label.en)
      : t("Включи поддръжка · " + label.bg, "Start upkeep · " + label.en),
    detail: state.upkeep?.[id]
      ? t("Включена · " + price.bg + " на рожден ден. При отказ ефектът остава до рождения ден.",
        "On · " + price.en + " per birthday. If you cancel, the effect lasts until your birthday.")
      : t(price.bg + " на рожден ден. Първото плащане е на следващия рожден ден. Можеш да спреш по всяко време.",
        price.en + " per birthday. The first charge is on your next birthday. Cancel at any time."),
  };
}

export function closeLooks(life: GameState, state: LooksState, finished: boolean, rules: LooksRules): PremiumYear<LooksState> {
  if (finished || rules !== 2 || !state.upkeep) return { state };
  const upkeep = { ...state.upkeep };
  const procedures = { ...state.procedures };
  const outcomes: Text[] = [];
  let cashDelta = 0;
  for (const id of procedureIds) {
    if (!upkeep[id]) continue;
    const application = activeApplication(state, id, life.age);
    if (!application) {
      delete upkeep[id];
      continue;
    }
    const selected = upkeepProcedure(id, application);
    const reason = justiceRestriction(life) ?? disabledReason({ ...life, cash: life.cash + cashDelta },
      state, selected, rules, true);
    if (reason) {
      delete upkeep[id];
      outcomes.push(t("Поддръжката за „" + selected.label.bg + "“ спря. " + reason.bg,
        "Upkeep for “" + selected.label.en + "” stopped. " + reason.en));
      continue;
    }
    procedures[id] = { ...application, age: life.age + 1 };
    cashDelta -= selected.cost;
    const price = amount(selected.cost);
    outcomes.push(t("Поднови „" + selected.label.bg + "“ за " + price.bg + ".",
      "You renewed “" + selected.label.en + "” for " + price.en + "."));
  }
  return {
    state: { ...state, procedures, upkeep },
    cashDelta,
    ...(outcomes.length > 0 && { events: [{ id: "salon-upkeep-" + life.age,
      text: t(outcomes.map(outcome => outcome.bg).join(" "), outcomes.map(outcome => outcome.en).join(" ")) }] }),
  };
}

export function looksView(life: GameState, state: LooksState = life.premium?.aesthetics ?? emptyLooks, rules: LooksRules = 2): PremiumView {
  const current = procedureIds.filter(id => activeApplication(state, id, life.age));
  const presentation = life.avatar?.presentation ?? "female";
  const compatible = rules === 2 && !canShowExtensions(life, state.wardrobe)
    ? extensionStyles.filter(style => style.presentation === presentation).map(style => "extensions." + style.id) : [];
  const ids = ["lip-filler", "lip-filler-defined", "cheek-contour", "botox", "extensions", ...compatible, "lashes", "brows"];
  return {
    facts: current.map(id => ({
      bg: looksProcedures[id].label.bg + " · " + applied.bg,
      en: looksProcedures[id].label.en + " · " + applied.en,
    })),
    actions: [...ids.map((id): PremiumAction => {
      const selected = getProcedure(id)!;
      const { label, procedure, cost, style } = selected;
      const price = amount(cost);
      const detail = style ? styledExtension : procedure.detail;
      return {
        id, label,
        detail: t(detail.bg + " · " + price.bg, detail.en + " · " + price.en),
        disabled: disabledReason(life, state, selected, rules),
      };
    }), ...(rules === 2 ? current.map(id => upkeepAction(state, id, state.procedures[id]!)) : [])],
  };
}

export function applyLooks(life: GameState, state: LooksState = emptyLooks, id: string, rules: LooksRules = 2): PremiumUpdate<LooksState> | null {
  if (rules === 2 && isLooksUpkeep(id)) {
    const key = id.slice(upkeepPrefix.length) as ProcedureId;
    const application = activeApplication(state, key, life.age);
    if (life.finished || !procedureIds.includes(key) || !application) return null;
    const upkeep = { ...state.upkeep };
    const enabled = !upkeep[key];
    if (enabled) upkeep[key] = true;
    else delete upkeep[key];
    const label = upkeepProcedure(key, application).label;
    return {
      state: { ...state, upkeep },
      text: enabled
        ? t("Включи годишна поддръжка за „" + label.bg + "“.", "You started annual upkeep for “" + label.en + "”.")
        : t("Спря годишната поддръжка за „" + label.bg + "“. " + applied.bg,
          "You canceled annual upkeep for “" + label.en + "”. " + applied.en),
    };
  }
  const selected = getProcedure(id);
  if (!selected || disabledReason(life, state, selected, rules)) return null;
  const { key, intensity, label, cost, style } = selected;
  return {
    state: { ...state, procedures: { ...state.procedures, [key]: { age: life.age, intensity, ...(style && { hair: style.id }) } } },
    cashDelta: -cost,
    text: t("Избра „" + label.bg + "“. " + applied.bg, "You chose " + label.en + ". " + applied.en),
  };
}

export function wardrobeBlock(life: GameState, state: LooksState = emptyLooks, id: string, presentation: AvatarPresentation, rules: LooksRules = 2): Text | undefined {
  if (life.finished) return t("Животът е приключил.", "This life has ended.");
  if (life.age < 13) return t("Достъпно от 13 г.", "Available from age 13.");
  if ((life.avatar?.presentation ?? "female") !== presentation) {
    return t("Тази колекция е за друг тип аватар.", "This collection fits a different avatar presentation.");
  }
  const piece = wardrobePieceForAction(presentation, id);
  const extensions = activeApplication(state, "extensions", life.age);
  if (piece?.slot === "hair" && extensions && (rules === 1 || !extensions.hair) &&
      !canShowExtensions(life, toggleWardrobePiece(state.wardrobe, piece))) return hairConflict;
  return undefined;
}

export function wearWardrobe(life: GameState, state: LooksState = emptyLooks, id: string, presentation: AvatarPresentation, rules: LooksRules = 2): PremiumUpdate<LooksState> | null {
  const piece = id === legacyFrames.id ? legacyFrames : wardrobePieceForAction(presentation, id);
  if (!piece || wardrobeBlock(life, state, id, presentation, rules)) return null;
  const legacy = isLegacyWardrobeAction(id);
  const wearing = legacy ? state.wardrobe.jewelry === piece.id : piece.id !== legacyFrames.id && isWardrobePieceEquipped(state.wardrobe, piece);
  const wardrobe = legacy && piece.slot === "jewelry"
    ? { ...state.wardrobe, jewelry: wearing ? undefined : piece.id }
    : piece.id === legacyFrames.id ? state.wardrobe : toggleWardrobePiece(state.wardrobe, piece);
  return {
    state: { ...state, wardrobe },
    text: wearing
      ? t("Свали „" + piece.name.bg + "“.", "You removed " + piece.name.en + ".")
      : t("Добави „" + piece.name.bg + "“ към визията си.", "You added " + piece.name.en + " to your look."),
  };
}

export function activeLooks(life: GameState, options: LifeAvatarOptions = {}) {
  const state = life.premium?.aesthetics ?? emptyLooks;
  const selected = options.previewProcedure ? getProcedure(options.previewProcedure) : null;
  const appearanceAge = options.appearanceAge ?? vampireAppearanceAge(life, life.premium?.vampire);
  const chosenWardrobe = options.wardrobe ?? state.wardrobe;
  const traits = options.traits === undefined ? life.avatar : options.traits;
  const extensionHair = selected?.key === "extensions" ? selected.style?.id : activeApplication(state, "extensions", life.age)?.hair;
  const wardrobe = appearanceAge >= looksProcedures.extensions.minAge && extensionHair
    ? { ...chosenWardrobe, hair: extensionHair } : chosenWardrobe;
  const app = (id: ProcedureId) => {
    if (appearanceAge < looksProcedures[id].minAge) return 0;
    if (selected?.key === id) return selected.intensity;
    return activeApplication(state, id, life.age)?.intensity ?? 0;
  };
  const effects: AvatarProcedureLook = {
    lips: app("lip-filler"),
    cheeks: Boolean(app("cheek-contour")),
    lines: Boolean(app("botox")),
    extensions: Boolean(app("extensions")) && canShowExtensions(life, wardrobe, appearanceAge, traits),
    lashes: Boolean(app("lashes")),
    brows: Boolean(app("brows")),
  };
  return { appearanceAge, wardrobe, effects };
}

type LifeAvatarOptions = {
  wardrobe?: WardrobeSelection;
  previewProcedure?: string;
  appearanceAge?: number;
  traits?: AvatarTraits | null;
};

export function getLifeAvatarLook(life: GameState, options: LifeAvatarOptions = {}) {
  const { appearanceAge, wardrobe, effects } = activeLooks(life, options);
  const traits = options.traits === undefined ? life.avatar : options.traits;
  return getAvatarLook(traits, appearanceAge, legacyTreatments(life), wardrobe, effects);
}

export function looksComparison(life: GameState, id: string) {
  const appearanceAge = vampireAppearanceAge(life, life.premium?.vampire);
  const previewAge = Math.max(appearanceAge, looksMinAge(id) ?? 0);
  const options = { appearanceAge: previewAge };
  return {
    appearanceAge, previewAge,
    before: getLifeAvatarLook(life, options),
    after: getLifeAvatarLook(life, { ...options, previewProcedure: id }),
  };
}

export function wardrobeComparison(life: GameState, presentation: AvatarPresentation, id: string) {
  const piece = wardrobePieceForAction(presentation, id);
  if (!piece) return null;
  const wardrobe = life.premium?.aesthetics?.wardrobe ?? emptyLooks.wardrobe;
  const appearanceAge = vampireAppearanceAge(life, life.premium?.vampire);
  const previewAge = Math.max(appearanceAge, 13);
  const options = { appearanceAge: previewAge };
  return {
    appearanceAge, previewAge, equipped: isWardrobePieceEquipped(wardrobe, piece),
    before: getLifeAvatarLook(life, options),
    after: getLifeAvatarLook(life, { ...options, wardrobe: toggleWardrobePiece(wardrobe, piece) }),
  };
}

export function currentWardrobe(life: GameState): WardrobeSelection {
  const stage = getAvatarStage(life.age);
  return fitWardrobe(life.premium?.aesthetics?.wardrobe, life.avatar?.presentation ?? "female", stage) ?? {};
}

export function isLegacyClinicActivity(id: string) {
  return legacyClinic.has(id);
}

