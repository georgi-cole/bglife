import { relativesOf } from "./birthFamily.ts";
import { cities, type City } from "./cities.ts";
import type { GameState, Text } from "./engine.ts";
import type { StatDelta } from "./lifeStats.ts";
import { lifeDraw, type Death } from "./mortality.ts";
import { isKnownPerson, personAge, personCity, personName, personRelationship, personSeed, storyPeople, type PeopleId } from "./peopleIdentity.ts";
import type { PremiumAction, PremiumAgendaEvent, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { nightEra, nightEras, nightHub, nightSupplyInterrupted, vampireMilestones, type NightEra, type NightSite } from "./premiumVampireLore.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const clamp = (value: number) => Math.max(0, Math.min(100, value));

type NightPath = "guardian" | "council" | "wanderer";
type NightGuest = {
  turnedAt: number; hunger: number; resolve: number; affinity: "loyal" | "independent";
  lastLetter?: number; awayUntil?: number; favour?: number;
};
type Encounter = { person: PeopleId; age: number; city: City; dueAge?: number };
type HunterStage = "inquiry" | "watch" | "clash";
type NightState = {
  dormant?: true;
  declined?: true;
  appearanceAge: number;
  sojourn?: "sozopol";
  refugeSite?: NightSite;
  visited: readonly NightSite[];
  introduced: readonly NightSite[];
  knownGifts: Readonly<Partial<Record<NightSite, number>>>;
  donorAt: Readonly<Partial<Record<PeopleId, number>>>;
  reportedHunter?: HunterStage;
  decade?: { age: number; era: NightEra };
  endings: readonly NightPath[];
  secrecy: number;
  witnesses: number;
};

export type VampireState = {
  rules?: 2;
  night?: NightState;
  awakenedAt: number;
  origin: "legacy" | "stranger";
  hunger: number;
  exposure: number;
  resolve: number;
  reserve: number;
  refuge: City | null;
  nights: readonly City[];
  usedAt: Readonly<Record<string, number>>;
  turned: Readonly<Partial<Record<PeopleId, NightGuest>>>;
  invitations: Readonly<Partial<Record<PeopleId, number>>>;
  ritual: Encounter | null;
  confrontation: Encounter | null;
  pursuit: { since: number; city: City; stage?: HunterStage; stageAt?: number } | null;
  path: NightPath | null;
  legacyWritten: boolean;
};

export function isAwakenedVampire(state: VampireState | undefined): state is VampireState & { night?: NightState & { dormant?: never } } {
  return !!state && !state.night?.dormant;
}

function currentSite(life: GameState, state: VampireState): NightSite {
  return life.city === "burgas" && state.night?.sojourn === "sozopol" ? "sozopol" : life.city;
}

function hasRefuge(life: GameState, state: VampireState): boolean {
  return state.refuge === life.city && (!state.night?.refugeSite || state.night.refugeSite === currentSite(life, state));
}

function patchNight(state: VampireState, values: Partial<NightState>): VampireState {
  return state.night ? { ...state, night: { ...state.night, ...values } } : state;
}

const thresholds = [
  [18, .0003], [120, .003], [180, .008], [210, .025],
  [225, .04], [240, .07], [250, .12], [275, .20], [330, .36],
] as const;

export function vampireAgeRisk(age: number): number {
  for (let index = 1; index < thresholds.length; index++) {
    const [upperAge, upperRisk] = thresholds[index];
    if (age > upperAge) continue;
    const [lowerAge, lowerRisk] = thresholds[index - 1];
    return lowerRisk + (upperRisk - lowerRisk) * Math.max(0, age - lowerAge) / (upperAge - lowerAge);
  }
  return thresholds.at(-1)![1];
}

export function vampireRisk(age: number, hunger: number, exposure: number, inPursuit: boolean, sheltered: boolean): number {
  const hungerRisk = Math.max(0, hunger - 60) / 180;
  const hunterRisk = inPursuit ? Math.max(0, exposure - 43) / (sheltered ? 300 : 140) : 0;
  return 1 - (1 - vampireAgeRisk(age)) * (1 - hungerRisk) * (1 - hunterRisk);
}

function willUseReserve(state: VampireState): boolean {
  return state.reserve > 0 && state.hunger >= 38;
}

function naturalHunger(state: VampireState): number {
  return clamp(state.hunger + 18 - (willUseReserve(state) ? 29 : 0));
}

export function vampireNightContext(life: GameState, state: VampireState) {
  const site = currentSite(life, state);
  const refuge = state.night?.refugeSite ?? state.refuge;
  return {
    site: siteName(site),
    refuge: refuge ? nightHub(refuge)?.refuge ?? siteName(refuge) : null,
    localRefuge: hasRefuge(life, state),
    interrupted: Boolean(state.night && nightSupplyInterrupted(site, life.age)),
    hungerNextYear: naturalHunger(state),
    consumesRation: willUseReserve(state),
  };
}

export function vampireYearImpact(life: GameState, state: VampireState): { stats: StatDelta; notes: Text[] } {
  const hunger = naturalHunger(state);
  const strained = hunger >= 64;
  const exposed = state.exposure >= 65 && state.usedAt["public.prepare"] !== life.age;
  const stats: StatDelta = {};
  const notes: Text[] = [];
  if (strained) {
    stats.health = hunger >= 82 ? -8 : -4;
    stats.joy = hunger >= 82 ? -5 : -2;
    notes.push(t("Кръвният глад ми отне сили и се отрази на здравето и настроението ми.",
      "Blood hunger drained me and affected my health and mood."));
  }
  if (exposed) {
    stats.influence = -3;
    notes.push(t("Слуховете за нощния ми живот стигнаха до хората, с които се виждам през деня. Влиянието ми спадна.",
      "Rumours about my nights reached the people I see during the day. My influence fell."));
  }
  return { stats, notes };
}

export function vampireDeath(life: GameState, state: VampireState): Death | null {
  if (!isAwakenedVampire(state)) return null;
  const sheltered = hasRefuge(life, state);
  const hunger = naturalHunger(state);
  const pursuit = state.pursuit !== null && (!state.night || state.pursuit.stage === "watch" || state.pursuit.stage === "clash");
  if (lifeDraw(life.seed, life.age, 0xc0ffee49) >= vampireRisk(life.age, hunger, state.exposure, pursuit, sheltered)) return null;
  return {
    age: life.age,
    cause: pursuit && state.exposure >= 76 ? "external" : hunger >= 77 ? "sudden" : "oldAge",
  };
}

export function vampireDeathText(death: Death): Text {
  if (death.cause === "external") return t("Ловците проследиха последната следа.", "The hunters followed the last trace.");
  if (death.cause === "sudden") return t("Кръвният глад надви нощния обет.", "Blood hunger overcame the night oath.");
  return t("С годините обетът отслабна. Една нощ следите просто свършиха.", "The oath weakened with age. One night the trail simply ended.");
}

export function isTurned(state: VampireState | undefined, id: PeopleId): boolean {
  return state?.turned[id] !== undefined;
}

export function turnedVampireDeath(life: GameState, state: VampireState, id: PeopleId): Death | null {
  const guest = state.turned[id];
  const age = personAge(life, id);
  if (!guest || age === null || life.age === guest.turnedAt) return null;
  const nearby = personCity(life, id) === life.city && (guest.awayUntil ?? -1) <= life.age;
  const exposure = nearby ? state.exposure * .65 : 0;
  return lifeDraw(personSeed(life.seed, id), age, 0x10d64388) < vampireRisk(age, guest.hunger, exposure, nearby && state.pursuit !== null, false)
    ? { age, cause: exposure > 60 ? "external" : guest.hunger >= 77 ? "sudden" : "oldAge" }
    : null;
}

export function vampireAppearanceAge(life: GameState, state: VampireState | undefined): number {
  return isAwakenedVampire(state) ? state.night?.appearanceAge
    ?? state.awakenedAt + Math.floor((life.age - state.awakenedAt) / 7) : life.age;
}

function start(life: GameState, origin: VampireState["origin"], rules: 1 | 2, dormant = false): VampireState {
  return {
    ...(rules === 2 && { rules, night: {
      ...(dormant && { dormant: true as const }), appearanceAge: life.age, visited: [life.city],
      introduced: [], knownGifts: {}, donorAt: {}, endings: [], secrecy: 0, witnesses: 0,
      ...(origin === "legacy" && !dormant && { refugeSite: life.city }),
    } }),
    awakenedAt: life.age, origin, hunger: origin === "legacy" ? 32 : 44,
    exposure: origin === "legacy" ? 4 : 14, resolve: origin === "legacy" ? 24 : 30,
    reserve: 1, refuge: origin === "legacy" ? life.city : null, nights: [life.city], usedAt: {},
    turned: {}, invitations: {}, ritual: null, confrontation: null, pursuit: null, path: null, legacyWritten: false,
  };
}

function withRules(life: GameState, state: VampireState | undefined, rules: 1 | 2): VampireState | undefined {
  if (!state || state.night || rules === 1) return state;
  const pursuit = state.pursuit && { ...state.pursuit, stage: "inquiry" as const, stageAt: life.age };
  return { ...state, rules: 2, pursuit, night: {
    appearanceAge: vampireAppearanceAge(life, state), visited: state.nights, introduced: state.nights, knownGifts: {},
    donorAt: {}, endings: state.legacyWritten && state.path ? [state.path] : [], secrecy: 0, witnesses: 0,
    ...(state.refuge && { refugeSite: state.refuge }),
  } };
}

const action = (id: string, label: Text, detail?: Text, disabled?: Text): PremiumAction => ({ id: "vampire." + id, label, detail, disabled });
const sameYear = t("Вече направи това през тази година.", "Already done this year.");
const noFunds = t("Парите в играта не стигат.", "You need more money in the game.");
const wrongPlace = t("Трябва да сте в едно и също населено място.", "You must be in the same town.");
const pendingNote = t("Първо приключи започнатата нощна среща.", "Finish the night encounter already underway.");

function people(life: GameState): PeopleId[] {
  const { family } = life.lifeSystems;
  return [...new Set<PeopleId>([
    ...storyPeople, ...relativesOf(life).map(relative => relative.id),
    ...family.formerPartners.map(partner => partner.id),
    ...family.childProfiles.map((_, index) => `child-${index}` as const),
    ...(family.partner ? [family.partner] : []),
  ])];
}

function adultContact(life: GameState, id: PeopleId): boolean {
  return isKnownPerson(life, id) && !life.deceased[id] && (personAge(life, id) ?? 0) >= 18;
}

function samePlace(life: GameState, encounter: Encounter): boolean {
  return (encounter.dueAge ?? encounter.age) === life.age && encounter.city === life.city && adultContact(life, encounter.person)
    && personCity(life, encounter.person) === life.city;
}

function canAwaken(life: GameState) {
  return !life.finished && life.age >= 18 && life.lifespanStart !== null;
}

function supplyPrice(city: NightSite): number {
  if (city === "sozopol" || city === "sofia" || cities[city].landscape === "coast") return 8_000;
  return cities[city].landscape === "mountain" ? 11_500 : 9_500;
}

function ritualChance(life: GameState, state: VampireState, person: PeopleId): number {
  const trust = personRelationship(life, person) ?? 0;
  const shelter = hasRefuge(life, state) ? (state.night && currentSite(life, state) === "tryavna" ? .21 : .13) : 0;
  return Math.max(.18, Math.min(.88, .18 + trust * .005 + state.resolve * .004
    + shelter - state.hunger * .003 - state.exposure * .002));
}

function ritualRisk(life: GameState, state: VampireState, encounter: Encounter): Text {
  const probability = ritualChance(life, state, encounter.person);
  const risk = probability >= .69 ? t("Нисък риск", "Low risk") : probability >= .46
    ? t("Среден риск", "Moderate risk") : t("Висок риск", "High risk");
  const trust = personRelationship(life, encounter.person) ?? 0;
  const conditions = [trust >= 65 ? t("силно доверие", "strong trust") : t("несигурно доверие", "uncertain trust"),
    hasRefuge(life, state) ? t("защитено убежище", "protected refuge") : t("без убежище тук", "no refuge here"),
    state.hunger >= 52 ? t("силен глад", "strong hunger") : t("овладян глад", "controlled hunger"),
    state.pursuit ? t("ловците могат да прекъснат Обета", "hunters can interrupt the oath")
      : state.exposure >= 53 ? t("много следи", "a visible trail") : t("малко следи", "a quiet trail")];
  return t(risk.bg + " · " + conditions.map(item => item.bg).join(", ") + ".", risk.en + " · " + conditions.map(item => item.en).join(", ") + ".");
}

function contactActions(life: GameState, state: VampireState, id: PeopleId): PremiumAction[] {
  if (life.finished || !adultContact(life, id)) return [];
  const label = personName(life, id);
  const location = personCity(life, id) !== life.city ? wrongPlace : undefined;
  const busy = state.ritual || state.confrontation ? pendingNote : undefined;
  const guest = state.turned[id];
  if (guest) {
    if (!state.night) return [action("counsel." + id, t("Нощен съюз · " + label.bg, "Night alliance · " + label.en),
      t("Обменете сведения за ловците и се погрижете за убежищата си.", "Share news about hunters and watch over each other’s refuges."),
      state.usedAt["counsel." + id] === life.age ? sameYear : undefined)];
    const away = !!location || (guest.awayUntil ?? -1) > life.age;
    const affinity = guest.affinity === "loyal" ? t("Пази вашия съюз.", "They value your alliance.")
      : t("Следва собствен път и може да откаже услуга.", "They follow their own path and may decline favours.");
    return [away
      ? action("letter." + id, t("Изпрати нощно писмо · " + label.bg, "Send a night letter · " + label.en),
        affinity, state.usedAt["counsel." + id] === life.age ? sameYear : undefined)
      : action("counsel." + id, t("Срещни сродника · " + label.bg, "Meet your night kin · " + label.en),
        affinity, state.usedAt["counsel." + id] === life.age ? sameYear : undefined)];
  }
  const invited = state.invitations[id] ?? -10;
  const donorTrust = (personRelationship(life, id) ?? 0) >= 55;
  const storyProtected = life.storyRoute && life.age < 26 && storyPeople.some(person => person === id);
  return [
    action("donor." + id, t("Помоли за дарение · " + label.bg, "Ask for a donation · " + label.en),
      state.night ? t("Дарението е доброволно. Доверието, предишните срещи и слуховете влияят на отговора.",
        "Donation is voluntary. Trust, past visits and rumours affect their answer.")
        : t("За доброволно дарение е нужно доверие. Срещата може да привлече внимание.", "A voluntary donation takes trust. The meeting may draw attention."),
      location ?? (!state.night && !donorTrust ? t("Доверието още е ниско.", "Trust is still low.") : undefined)
      ?? (state.usedAt.donor === life.age ? sameYear : undefined)),
    action("invite." + id, t("Предложи Обета · " + label.bg, "Offer the Oath · " + label.en),
      t("Другият може да откаже. Приетият Обет предстои и самият ритуал може да се провали.", "The other person may refuse. An accepted oath still has to be performed and can fail."),
      location ?? busy ?? (life.age - invited < 3 ? t("Темата е повдигана наскоро.", "You raised the subject recently.") : undefined)),
    action("confront." + id, t("Нощна конфронтация · " + label.bg, "Night confrontation · " + label.en),
      t("Отваря отделен избор. Фаталната развръзка е възможна в тази фантастична сцена.", "Opens a separate choice. This supernatural scene can have a fatal outcome."),
      location ?? busy ?? (storyProtected
        ? t("Първо трябва да приключи общата ви история.", "Your shared story needs to finish first.")
        : state.usedAt.attack === life.age ? sameYear : undefined)),
  ];
}

export function vampirePersonActions(life: GameState, state: VampireState | undefined, id: PeopleId, rules: 1 | 2 = 2): readonly PremiumAction[] {
  state = withRules(life, state, rules);
  return isAwakenedVampire(state) && people(life).includes(id) ? contactActions(life, state, id) : [];
}

const paths: Record<NightPath, Text> = {
  guardian: t("Пазител на обета", "Guardian of the Oath"),
  council: t("Глас на нощния съвет", "Voice of the Night Council"),
  wanderer: t("Нощен скиталец", "Night Wanderer"),
};

const huntLabels: Record<HunterStage, { name: Text; warning: Text }> = {
  inquiry: { name: t("Разпит", "Inquiry"), warning: t("Ловците задават въпроси на съседите ти. Ако оставиш още следи, ще останат да наблюдават.",
    "The hunters are questioning your neighbours. More clues will bring them back to watch.") },
  watch: { name: t("Наблюдение", "Surveillance"), warning: t("Ловците наблюдават подходите към убежището. Свържи се със сродник или прекъсни следата.",
    "The hunters are watching the approaches to your refuge. Contact kin or break the trail.") },
  clash: { name: t("Сблъсък", "Clash"), warning: t("Ловците вече са пред прага. Отстъпи, потърси примирие или срещни Стражата в сянката.",
    "The hunters are at the threshold. Retreat, seek a truce, or meet the watch in a supernatural clash.") },
};

const interruption = t("Редовната доставка е прекъсната. Използвай запас, нощна размяна или доброволен дарител.",
  "The usual delivery is interrupted. Use stock, ask for an emergency trade, or approach a willing donor.");

function siteName(site: NightSite): Text {
  return site === "sozopol" ? t("Созопол", "Sozopol") : cities[site].name;
}

function nightRank(state: VampireState): Text {
  if (state.resolve >= 75) return t("Старейшина", "Elder of the Night");
  if (state.resolve >= 45) return t("Нощен сродник", "Kin of the Night");
  return t("Пробуждане", "Awakening");
}

function generalActions(life: GameState, state: VampireState): PremiumAction[] {
  const once = (id: string): Text | undefined => state.usedAt[id] === life.age ? sameYear : undefined;
  const site = currentSite(life, state);
  const hub = state.night ? nightHub(site) : undefined;
  const price = supplyPrice(site);
  const sheltered = hasRefuge(life, state);
  const refugePrice = hub?.price ?? 18_000;
  const interrupted = !!state.night && nightSupplyInterrupted(site, life.age);
  const cashPrice = (cents: number): Text | undefined => { return life.cash < cents ? noFunds : undefined; };
  const actions = [
    action("buy", t("Купи синтетична дажба", "Buy a synthetic ration"),
      t(price / 100 + " € от бюджета. Запас до 3 дажби, с автоматичен прием при глад.", "€" + price / 100 + " from your budget. Store up to 3 rations, used automatically when hungry."),
      interrupted ? interruption : state.reserve >= 3 ? t("Запасът е пълен.", "Your reserve is full.") : once("buy") ?? cashPrice(price)),
    action("trade", t("Размени нощна услуга за дажба", "Trade a night favour for a ration"),
      t("Изразходваш част от силата си, когато парите са малко.", "Trade some of your strength when money is tight."),
      state.reserve >= 3 ? t("Запасът е пълен.", "Your reserve is full.") : once("trade")
        ?? (state.resolve < 10 ? t("Нужна ти е повече сила за размяната.", "You need more strength to make the trade.") : undefined)),
    action("drink", t("Използвай синтетичния запас", "Use a synthetic ration"),
      t("Намалява глада без среща с дарител или нови следи.", "Reduces hunger without meeting a donor or leaving a trace."),
      state.reserve < 1 ? t("Нямаш налични дажби.", "You have no rations.") : once("drink")),
    action("refuge", hub ? hub.refuge : t("Подготви местно убежище", "Set up a local refuge"),
      hub ? t(refugePrice / 100 + " € · " + hub.benefit.bg, "€" + refugePrice / 100 + " · " + hub.benefit.en)
        : t("180 € от бюджета. Подслонът помага да се откъснеш от следенето.", "€180 from your budget. Shelter helps you shake a pursuit."),
      sheltered ? t("Вече имаш убежище тук.", "You already have a refuge here.") : once("refuge") ?? cashPrice(refugePrice)),
    action("lay-low", t("Остани извън полезрението", "Keep a low profile"),
      t("Намалява следите. Ефектът е по-силен в твоето убежище.", "Reduces your trail. The effect is stronger at your refuge."), once("lay-low")),
    action("lore", t("Потърси местна легенда", "Follow a local legend"),
      t("Мястото и годината определят какво ще откриеш.", "The place and the year shape what you discover."), once("lore")),
  ];

  if (state.night) {
    if (state.exposure >= 47) actions.push(action("public.prepare", t("Приготви се за публична поява", "Prepare for a public appearance"),
      t("Използваш 7 сила. През тази година слуховете няма да намалят влиянието ти и ще оставиш по-малко следи при премиера или нашумяла публикация.",
        "Spend 7 strength. Rumours won’t reduce your influence this year, and you’ll leave fewer traces after a premiere or a breakout post."),
      once("public.prepare") ?? (state.resolve < 7 ? t("Нужни са 7 сила.", "You need 7 power.") : undefined)));
    if (life.city === "burgas") actions.push(site === "sozopol"
      ? action("travel.burgas", t("Върни се в Бургас", "Return to Burgas"), undefined, state.ritual || state.confrontation ? pendingNote : undefined)
      : action("travel.sozopol", t("Отиди до Созопол", "Travel to Sozopol"),
        t("Посети соления склад и местната му пазителка. Постоянният ти адрес остава в Бургас.",
          "Visit the salt warehouse and meet its keeper. Your permanent home stays in Burgas."), state.ritual || state.confrontation ? pendingNote : undefined));
    if (hub) actions.push(action("keeper", t("Потърси " + hub.keeper.bg, "Visit " + hub.keeper.en), hub.benefit,
      once("keeper")));
    if (state.night.decade?.age === life.age) {
      const { era } = state.night.decade;
      const details = nightEras[era];
      actions.push(action("decade.act", details.act, details.story, era === "supply" ? cashPrice(6_000) : undefined),
        action("decade.leave", details.leave, details.story));
    }
  }

  if (state.resolve >= 45) actions.push(action("veil", t("Постой зад булото", "Step behind the veil"),
    t("Използваш сила срещу следите, но огладняваш по-бързо.", "Spend power to conceal your trail at the cost of greater hunger."),
    once("veil") ?? (state.hunger >= 77 ? t("Гладът вече е твърде силен.", "You are already too hungry.") : undefined)));
  if (state.pursuit) {
    actions.push(
      action("hunter.hide", t("Прекъсни следата в убежището", "Break the trail from your refuge"),
        t("Спасяваш се, но временно губиш убежището.", "Escape the immediate pursuit at the cost of your refuge."),
        sheltered ? undefined : t("Подготви местно убежище.", "Set up a refuge here first.")),
      action("hunter.parley", t("Потърси примирие чрез съюзник", "Seek a truce through an ally"),
        t("Съюзникът печели време, а ти жертваш част от силата си.", "An ally buys you time and you give up some of your power."),
        state.resolve >= 25 && Object.keys(state.turned).some(id => adultContact(life, id as PeopleId))
          ? undefined : t("Нужен е жив нощен съюзник и 25 сила.", "You need a living night ally and 25 strength.")),
    );
    if (state.night && state.pursuit.stage) {
      const stage = state.pursuit.stage;
      const selected = stage === "inquiry" ? t("Говори със съседите", "Talk with the neighbours")
        : stage === "watch" ? t("Помоли сродник за предупреждение", "Ask kin to watch for trouble")
          : t("Срещни Стражата в сянката", "Meet the watch in the shadows");
      actions.push(action("hunter." + stage, selected, huntLabels[stage].warning, once("hunter.scene")));
    }
  }

  if (state.ritual) actions.push(
    action("ritual.perform", t("Изпълни Обета на двете сенки", "Perform the Oath of Two Shadows"),
      state.night ? ritualRisk(life, state, state.ritual)
        : t("Обетът изпитва доверието и силата ти. Резултатът е несигурен.", "The oath tests your trust and strength. The outcome is uncertain."),
      (state.ritual.dueAge ?? state.ritual.age) > life.age ? t("Обетът е уговорен за следващата година.", "The oath is scheduled for next year.")
        : !samePlace(life, state.ritual) ? t("Срещата вече е невъзможна. Освободи Обета.", "The meeting is no longer possible. Release the oath.")
        : state.resolve < 18 || state.hunger >= 72 ? t("Нужни са 18 сила и по-слаб глад.", "You need 18 strength and lower hunger.") : undefined),
    action("ritual.cancel", t("Освободи Обета", "Release the oath")),
  );
  if (state.night && state.ritual && state.ritual.dueAge === undefined) actions.push(action("ritual.defer",
    t("Отложи Обета с една година", "Defer the oath for one year"),
    t("Участникът трябва да е жив и в същия град и догодина. Обетът може да бъде отложен само веднъж.",
      "The participant must still be alive and nearby next year. The oath can be deferred once."),
    !samePlace(life, state.ritual) ? t("Уговорката вече е невъзможна.", "The meeting can no longer take place.") : undefined));
  if (state.confrontation) actions.push(
    action("confront.commit", t("Повикай нощната сянка", "Call the night shadow"),
      t("Потвърждаваш фантастична конфронтация с възможен фатален край. Последиците остават в живота.", "Confirm a supernatural confrontation with a possible fatal outcome. Its consequences persist."),
      !samePlace(life, state.confrontation) ? t("Срещата е пропусната. Оттегли се.", "The meeting has been missed. Withdraw.")
        : state.resolve < 12 ? t("Нужна ти е поне 12 сила.", "You need at least 12 strength.") : undefined),
    action("confront.cancel", t("Оттегли се", "Withdraw from the confrontation")),
  );

  if (!state.legacyWritten) {
    for (const [key, title] of Object.entries(paths) as [NightPath, Text][]) {
      const detail = key === "guardian"
        ? t("Поддържай жив съюз и опази убежище.", "Keep an ally alive and protect a refuge.")
        : key === "council"
          ? t("Заслужи място с влияние сред нощните си сродници.", "Earn a place of influence among your night kin.")
          : t("Свържи легендите от три града.", "Connect the legends of three cities.");
      actions.push(action("path." + key, title, detail, state.path === key ? t("Това е твоят път.", "This is your path.") : once("path")));
    }
    const living = Object.keys(state.turned).filter(id => adultContact(life, id as PeopleId)).length;
    const visited = state.night?.introduced.length ?? state.nights.length;
    const legacyReady = state.path === "guardian" ? state.refuge !== null && living >= 1 && state.exposure < 35 && state.resolve >= 55
      : state.path === "council" ? living >= 2 && state.resolve >= 80 && state.pursuit === null
      : state.path === "wanderer" && visited >= 3 && state.resolve >= 60;
    if (state.path) actions.push(action("legacy", t("Остави своята нощна история", "Leave your night legacy"),
      paths[state.path], legacyReady ? undefined : t("Развий избрания път и изпълни неговите условия.", "Build up your chosen path and meet its conditions.")));
  }
  return actions;
}

function initialActions(life: GameState, state: VampireState | undefined, rules: 1 | 2): PremiumAction[] {
  if (life.finished) return [];
  if (rules === 2 && !state && life.age === 0 && life.lifespanStart !== null) return [action("origin.legacy", t("Нощно наследство", "Night Inheritance"),
    t("Избери предистория за този живот. На 18 можеш да приемеш семейния Обет или да останеш човек.",
      "Choose a background for this life. At 18 you can accept the family oath or remain human."))];
  if (!canAwaken(life) || state?.night?.declined) return [];
  const actions = [
    action("awaken.legacy", t("Приеми семейния обет", "Accept the family oath"),
      t("„Ако искаш да поемеш по нашия път, ключът за убежището е в плика. Ако не искаш, просто прибери писмото.“ С приемането на обета започва животът ти като кръволак.",
        "“If you want to follow our path, the key to the refuge is in this envelope. If you don’t, simply put the letter away.” Accepting the oath begins your life as a Kravolak.")),
    action("awaken.stranger", t("Приеми нощната покана", "Accept the night invitation"),
      t("Чуждият обет носи повече начална сила и повече следи.", "A stranger’s oath brings more initial power and a longer trail.")),
  ];
  return state?.night?.dormant ? [actions[0], action("origin.decline", t("Остани човек", "Remain human"),
    t("Затвори семейното писмо. Това няма да промени човешкия ти живот.", "Put away the family letter and continue your human life."))] : actions;
}

export function vampireView(life: GameState, state?: VampireState, rules: 1 | 2 = 2): PremiumView {
  state = withRules(life, state, rules);
  if (!isAwakenedVampire(state)) return {
    facts: [state?.night?.declined ? t("Остана човек.", "You remained human.") : state?.night?.dormant ? canAwaken(life)
      ? t("Семейното писмо те чака. Ти решаваш дали да приемеш Нощното наследство.", "The family letter awaits. You decide whether to accept the Night Inheritance.")
      : t("Семейството ще ти предаде писмото на 18-ия рожден ден.", "Your family will give you the letter on your 18th birthday.")
      : canAwaken(life) ? t("Семейно писмо или покана след полунощ. Ще продължиш ли като кръволак?", "A family letter or an invitation after midnight. Will you continue as a Kravolak?")
        : t("Нощният обет е достъпен в пълнолетния живот.", "The night oath becomes available in adult life.")],
    actions: initialActions(life, state, state?.rules ?? rules),
  };
  const living = Object.keys(state.turned).filter(id => adultContact(life, id as PeopleId)).length;
  const facts = [
    nightRank(state),
    t("Кръвен глад: " + state.hunger + " / 100 · Следи: " + state.exposure + " / 100", "Blood hunger: " + state.hunger + " / 100 · Trail: " + state.exposure + " / 100"),
    t("Сила: " + state.resolve + " / 100 · Синтетични дажби: " + state.reserve, "Strength: " + state.resolve + " / 100 · Synthetic rations: " + state.reserve),
    t("Живи нощни сродници: " + living, "Living night kin: " + living),
  ];
  if (state.refuge) {
    const refuge = state.night?.refugeSite ?? state.refuge;
    const name = state.night ? nightHub(refuge)?.refuge ?? siteName(refuge) : siteName(refuge);
    facts.push(t("Убежище · " + name.bg, "Refuge · " + name.en));
  }
  if (state.night) {
    const site = currentSite(life, state);
    const hub = nightHub(site);
    if (hub) facts.push(t(siteName(site).bg + " · " + hub.keeper.bg, siteName(site).en + " · " + hub.keeper.en));
    facts.push(t("Календарна възраст: " + life.age + " г. · Видима възраст: " + state.night.appearanceAge + " г.",
      "Calendar age: " + life.age + " · Appearance age: " + state.night.appearanceAge));
    if (nightSupplyInterrupted(site, life.age)) facts.push(interruption);
    if (state.night.decade?.age === life.age) facts.push(nightEras[state.night.decade.era].story);
    if (state.night.witnesses > 0) facts.push(t("Свидетели на нощни следи: " + state.night.witnesses,
      "Witnesses to your night activity: " + state.night.witnesses));
  }
  if (state.ritual) {
    const name = personName(life, state.ritual.person);
    facts.push(t("Приет Обет · " + name.bg, "Oath accepted · " + name.en));
  }
  if (state.confrontation) {
    const name = personName(life, state.confrontation.person);
    facts.push(t("Предстояща конфронтация · " + name.bg, "Pending confrontation · " + name.en));
  }
  if (state.pursuit) facts.push(state.pursuit.stage ? huntLabels[state.pursuit.stage].warning
    : t("Ловците следват следата ти.", "The hunters are following your trail."));
  else if (state.exposure >= 53) facts.push(t("Съседите се питат кой оставя светната лампа до сутринта.", "The neighbours wonder who leaves a lamp burning until morning."));
  if (state.path) facts.push(paths[state.path]);
  if (state.legacyWritten) facts.push(t("Нощната ти история вече се разказва.", "Your night story is already being told."));
  if (life.finished) return { facts, actions: [] };
  const contacts = people(life).filter(id => adultContact(life, id))
    .sort((a, b) => Number(personCity(life, b) === life.city) - Number(personCity(life, a) === life.city)
      || (personRelationship(life, b) ?? 0) - (personRelationship(life, a) ?? 0));
  return { facts, actions: [...generalActions(life, state), ...contacts.flatMap(id => contactActions(life, state, id))] };
}

function trail(life: GameState, state: VampireState, change: number): VampireState {
  const exposure = clamp(state.exposure + change);
  if (state.night) {
    let pursuit = state.pursuit;
    const age = life.age;
    if (exposure < 40) pursuit = null;
    else if (!pursuit && exposure >= 62) pursuit = { city: life.city, since: age, stage: "inquiry", stageAt: age };
    else if (pursuit && (pursuit.stageAt ?? age) < age) {
      if (pursuit.stage === "inquiry" && exposure >= 74) pursuit = { ...pursuit, stage: "watch", stageAt: age };
      else if (pursuit.stage === "watch" && exposure >= 85) pursuit = { ...pursuit, stage: "clash", stageAt: age };
    }
    return { ...state, exposure, pursuit };
  }
  const pursuit = exposure < 40 ? null : state.pursuit ?? (exposure >= 78 ? { since: life.age, city: life.city } : null);
  return { ...state, exposure, pursuit };
}

function namedResult(name: Text, bg: string, en: string): Text {
  return t(name.bg + " " + bg, name.en + " " + en);
}

function performRitual(life: GameState, state: VampireState, encounter: Encounter): PremiumUpdate<VampireState> {
  const { person } = encounter;
  const name = personName(life, person);
  const seed = personSeed(life.seed, person);
  const success = ritualChance(life, state, person);
  const tested = trail(life, { ...state, ritual: null, resolve: clamp(state.resolve - 9), hunger: clamp(state.hunger + 13) }, 8);
  const draw = lifeDraw(seed, life.age, 0xe0f75aa7);
  if (draw < success) {
    const affinity = lifeDraw(seed, life.age, 0x8231d7b2) < .36 ? "independent" : "loyal";
    return {
      state: { ...tested, resolve: clamp(tested.resolve + 15), turned: {
        ...tested.turned, [person]: { turnedAt: life.age, hunger: 28, resolve: 23, affinity },
      } },
      text: namedResult(name, "прие новия нощен живот. Връзката, семейството и историята ви останаха.",
        "entered a new night life. Your relationship, family and shared history stayed intact."),
    };
  }
  if (state.pursuit || draw >= .87) {
    return {
      state: trail(life, tested, 18),
      text: t("Подозрително движение навън прекъсна Обета. И двамата се оттеглихте, но останаха следи.",
        "Suspicious activity outside interrupted the oath. You both got away, but left a trail."),
    };
  }
  return {
    state: tested,
    text: namedResult(name, "остана човек. Обетът не се задържа и на двама ви трябва време преди следващ опит.",
      "remained human. The oath did not hold and you both need time before trying again."),
  };
}

function commitConfrontation(life: GameState, state: VampireState, encounter: Encounter): PremiumUpdate<VampireState> {
  const { person } = encounter;
  const name = personName(life, person);
  const uncertainty = lifeDraw(personSeed(life.seed, person), life.age, 0x613caab8);
  const fatalRisk = Math.max(.18, Math.min(.64, .22 + state.resolve * .004 + state.hunger * .0015));
  const spent = { ...state, confrontation: null, resolve: clamp(state.resolve - 12), usedAt: { ...state.usedAt, attack: life.age } };
  if (uncertainty < fatalRisk) {
    return {
      state: trail(life, { ...spent, hunger: clamp(spent.hunger - 30) }, 44),
      deathOf: { id: person, cause: "external" },
      text: namedResult(name, "не оцеля след срещата със сянката. Загубата стана част от историята на близките му.",
        "did not survive the encounter with the shadow. Their loss became part of their loved ones’ story."),
    };
  }
  if (uncertainty >= .84) return {
    state: trail(life, spent, 34),
    text: t("Някой стана свидетел на сянката. Другият се измъкна и ловците получиха нова следа.",
      "Someone witnessed the shadow. The other person escaped and the hunters picked up a new trail."),
  };
  return { state: trail(life, spent, 18), text: namedResult(name, "успя да избяга. Опитът остави следи.", "escaped. The encounter left a trail.") };
}

function resolveContact(life: GameState, state: VampireState, verb: string, id: PeopleId): PremiumUpdate<VampireState> | null {
  const expected = "vampire." + verb + "." + id;
  const option = vampirePersonActions(life, state, id, state.rules ?? 1).find(row => row.id === expected);
  if (!option || option.disabled) return null;
  const name = personName(life, id);
  if (verb === "donor" && state.night) {
    const past = state.night.donorAt[id] ?? -10;
    const ownChoice = Math.max(.08, Math.min(.91, .21 + (personRelationship(life, id) ?? 0) * .008
      - state.exposure * .003 - (life.age - past <= 2 ? .25 : 0)));
    const recorded = patchNight({ ...state, usedAt: { ...state.usedAt, donor: life.age } },
      { donorAt: { ...state.night.donorAt, [id]: life.age } });
    const draw = lifeDraw(personSeed(life.seed, id), life.age, 0x07c4d40f);
    if (draw >= ownChoice) {
      const curious = state.exposure >= 55 && draw >= .82;
      return { state: curious ? trail(life, recorded, 6) : recorded, text: curious
        ? namedResult(name, "отказа и разказа за странната молба. Гладът ти остана, а слуховете се засилиха.",
          "declined and talked about the unusual request. You are still hungry, and rumours have spread.")
        : namedResult(name, life.age - past <= 2 ? "поиска повече време между срещите и отказа дарението." : "отказа дарението и ти пожела да намериш друг начин.",
          life.age - past <= 2 ? "asked for more time between visits and declined to donate." : "declined to donate and wished you luck finding another way.") };
    }
    return { state: trail(life, { ...recorded, hunger: clamp(state.hunger - 46), resolve: clamp(state.resolve + 5) }, 11),
      text: namedResult(name, "дари доброволно. Гладът ти отслабна, но срещата не остана скрита.",
        "donated willingly. Your hunger eased, but the meeting did not stay secret.") };
  }
  if (verb === "donor") return {
    state: trail(life, { ...state, hunger: clamp(state.hunger - 46), resolve: clamp(state.resolve + 5),
      usedAt: { ...state.usedAt, donor: life.age } }, 11),
    text: namedResult(name, "се съгласи да помогне. Гладът ти намаля, но срещата не остана напълно незабелязана.",
      "agreed to help. Your hunger eased, but the meeting did not go entirely unnoticed."),
  };
  if (verb === "invite") {
    const heard = { ...state, invitations: { ...state.invitations, [id]: life.age } };
    const trust = personRelationship(life, id) ?? 0;
    const probability = Math.max(.11, Math.min(.92, .07 + trust * .01 - state.exposure * .003));
    if (lifeDraw(personSeed(life.seed, id), life.age, 0xf9aa5745) >= probability) return {
      state: heard, text: namedResult(name, "отказа да участва. И двамата останахте със собствените си решения.",
        "declined the invitation. You both remained free to make your own decisions."),
    };
    return {
      state: { ...heard, ritual: { person: id, age: life.age, city: life.city } },
      text: namedResult(name, "прие поканата. Сега можете да направите Обета на двете сенки или да се откажете.",
        "accepted the invitation. You can now perform the Oath of Two Shadows or call it off."),
    };
  }
  if (verb === "confront") return {
    state: { ...state, confrontation: { person: id, age: life.age, city: life.city } },
    text: t("Настъпи мигът за решение. Можеш да се оттеглиш или да повикаш нощната сянка.",
      "The decision is yours. You can withdraw or call the night shadow."),
  };
  const guest = state.turned[id];
  if (!guest) return null;
  if (state.night) {
    const spent = { ...state, usedAt: { ...state.usedAt, ["counsel." + id]: life.age } };
    const roll = lifeDraw(personSeed(life.seed, id), life.age, 0x84fd4eb7);
    const updated = { ...guest, lastLetter: life.age, favour: Math.min(5, (guest.favour ?? 0) + 1) };
    if (guest.affinity === "independent" && roll >= .63) return { state: { ...spent,
      turned: { ...spent.turned, [id]: { ...guest, lastLetter: life.age } } },
      text: namedResult(name, verb === "letter" ? "отговори, че е поел по собствен път и засега няма вести." : "отказа помощ. Тази година има свои грижи.",
        verb === "letter" ? "writes back that they have their own plans and no news to share yet." : "declined to help. They have commitments of their own this year.") };
    const local = verb === "counsel";
    const growth = { ...updated, hunger: clamp(guest.hunger - (local ? 21 : 7)) };
    return { state: trail(life, { ...spent, resolve: clamp(state.resolve + (local ? 4 : 2)),
      turned: { ...spent.turned, [id]: growth } }, local ? -7 : -3),
      text: namedResult(name, local ? "дойде с вести, а ти помогна със запасите." : "отговори отдалеч с предупреждение за ловците.",
        local ? "came with news, and you helped them replenish their supplies." : "wrote from afar with a warning about the hunters.") };
  }
  return {
    state: trail(life, { ...state, turned: { ...state.turned, [id]: { ...guest, hunger: clamp(guest.hunger - 21) } },
      usedAt: { ...state.usedAt, ["counsel." + id]: life.age }, resolve: clamp(state.resolve + 4) }, -7),
    text: namedResult(name, "донесе вести от нощта. Помогнахте си взаимно.", "brought news of the night. You helped one another."),
  };
}

function loreResult(life: GameState): Text {
  const seed = lifeDraw(life.seed, life.age, 0x22319bd7);
  switch (cities[life.city].landscape) {
    case "danube": return seed < .5
      ? t("Край реката намери писмо от нощен сродник с различна версия на легендата.", "By the river you found a night kin’s letter with a different version of the legend.")
      : t("Фенерите на кея угаснаха един по един. Запомни кой потегли по тъмно.", "The quay lamps winked out one by one. You remembered which boat left in the dark.");
    case "mountain": return seed < .5
      ? t("В планината чу история за завръщането на тенец. Тя ти показа къде да търсиш следващата следа.", "In the mountains you heard a story of a revenant’s return. It pointed you to the next trail.")
      : t("Под стария часовник намери знак, познат от семейното писмо.", "Under an old clock you found a mark you knew from the family letter.");
    case "coast": return seed < .5
      ? t("Вятърът край морето разнесе предупреждение от старо нощно братство.", "The sea wind carried a warning from an old night fellowship.")
      : t("Някой смени историята за крайбрежния фар, когато разбра кой пита.", "Someone changed their story about the coastal lighthouse when they learned who was asking.");
    default: return seed < .5
      ? t("В градския архив намери една и съща подписка от различни десетилетия.", "The city archive held the same signature in several decades.")
      : t("По пътя към дома чу легенда, която завършваше с името на твоя град.", "On your way home you heard a legend that ended with your city’s name.");
  }
}

const routineScenes = {
  buy: [
    t("Куриерът позна знака от Обета. Остави охладената дажба до прозореца, преди да се съмне.", "The courier recognised the oath mark and left a chilled ration by the window before dawn."),
    t("Взе запечатана дажба от нощния доставчик и я прибра за следващия глад.", "You collected a sealed ration from the night supplier and put it away for your next spell of hunger."),
    t("След последния автобус доставчикът отвори задната врата. Цената не се беше променила. Дажбата вече е в запаса ти.", "After the last bus the supplier opened the back door. The price hadn’t changed. The ration is now in your reserve."),
  ],
  trade: [
    t("Нощният доставчик те помоли да разчетеш знак по кутия с писма. Това ти отне част от силата, но той спази уговорката за дажбата.", "The night supplier asked you to read a mark on a box of letters. It cost you some strength, but they kept their promise about the ration."),
    t("Задържа сянката край прага, докато доставчикът пренесе чуплива реликва. В замяна остави дажба, без да ти поиска пари.", "You held the shadow in place while the supplier carried a fragile relic across the threshold. In return they left a ration and asked for no money."),
    t("Доставчикът прие малко от твоята сила в замяна на синтетична дажба. Прибра я за по-тежка нощ.", "The supplier accepted some of your strength in exchange for a synthetic ration. You put it away for a harder night."),
  ],
  drink: [
    t("Отвори една от запечатаните дажби. Когато часовникът удари отново, гладът вече беше отстъпил.", "You opened one of the sealed rations. By the next strike of the clock, the hunger had eased."),
    t("Синтетичната дажба имаше вкус на студено желязо. След нея най-после можеше да мислиш за нещо различно от глад.", "The synthetic ration tasted of cold iron. Afterwards you could finally think about something other than hunger."),
    t("Използва една дажба от запаса. Гладът отслабна, без да се налага да търсиш дарител.", "You used a ration from your reserve. Your hunger eased without having to approach a donor."),
  ],
  "lay-low": [
    t("В квартала няколко вечери не чуха нищо необичайно. Свикнаха пак да говорят за теча от горния етаж.", "The neighbourhood heard nothing unusual for several evenings. People went back to talking about the upstairs leak."),
    t("Остави нощта да отмине тихо. На сутринта случката, която всички обсъждаха, беше нечия счупена антена.", "You let the night pass quietly. By morning the only story going round was about someone’s broken aerial."),
    t("За известно време около теб не се появиха нови слухове. Следата избледня.", "For a while, no new rumours spread about you. Your trail faded."),
  ],
} as const;

function nightRoutine(life: GameState, action: keyof typeof routineScenes): Text {
  const scenes = routineScenes[action];
  return scenes[(life.seed + life.age) % scenes.length];
}

export function applyVampire(life: GameState, state: VampireState | undefined, id: string, _input?: string,
  rules: 1 | 2 = 1): PremiumUpdate<VampireState> | null {
  if (life.finished || !id.startsWith("vampire.")) return null;
  state = withRules(life, state, rules);
  if (!isAwakenedVampire(state)) {
    if (!initialActions(life, state, state?.rules ?? rules).some(row => row.id === id)) return null;
    if (id === "vampire.origin.legacy") return { state: start(life, "legacy", 2, true),
      text: t("В семейството има запечатано писмо за осемнадесетия ти рожден ден.", "A sealed family letter is waiting for your eighteenth birthday.") };
    if (id === "vampire.origin.decline" && state) return { state: patchNight(state, { declined: true }),
      text: t("Прибра писмото и продължи човешкия си живот.", "You put away the letter and continued your human life.") };
    const origin = id.endsWith("legacy") ? "legacy" : "stranger";
    return { state: start(life, origin, state?.rules ?? rules), text: origin === "legacy"
      ? t("Отвори писмото и прие семейния обет. Старата къща стана твое убежище.", "You opened the letter and accepted the family oath. The old home became your refuge.")
      : t("Прие поканата след полунощ и се пробуди като кръволак. Сега трябва да се погрижиш за глада си.", "You accepted the midnight invitation and awoke as a Kravolak. Now you have hunger to manage.") };
  }

  const contact = /^vampire\.(donor|invite|confront|counsel|letter)\.(?!commit$|cancel$)(.+)$/u.exec(id);
  if (contact) return resolveContact(life, state, contact[1], contact[2] as PeopleId);
  const option = generalActions(life, state).find(row => row.id === id);
  if (!option || option.disabled) return null;
  const key = id.slice("vampire.".length);
  const used = (label: string): VampireState => ({ ...state, usedAt: { ...state.usedAt, [label]: life.age } });
  const site = currentSite(life, state);
  const hub = state.night ? nightHub(site) : undefined;

  switch (key) {
    case "buy": return { state: { ...used(key), reserve: state.reserve + 1 }, cashDelta: -supplyPrice(site),
      text: nightRoutine(life, key) };
    case "trade": return { state: { ...used(key), reserve: state.reserve + 1, resolve: state.resolve - 10 },
      text: nightRoutine(life, key) };
    case "drink": return { state: { ...used(key), reserve: state.reserve - 1, hunger: clamp(state.hunger - 38) },
      text: nightRoutine(life, key) };
    case "refuge": return { state: patchNight({ ...used(key), refuge: life.city }, { refugeSite: site }), cashDelta: -(hub?.price ?? 18_000),
      text: hub?.benefit ?? t("Подготви местно убежище. Там следите се губят по-лесно.", "You set up a local refuge. Your trail is easier to lose there.") };
    case "lay-low": return { state: trail(life, used(key), hasRefuge(life, state) ? (state.night && site === "vidin" ? -30 : -23) : -12),
      text: nightRoutine(life, key) };
    case "keeper":
    case "lore": {
      const visited = { ...used(key), resolve: clamp(state.resolve + 8),
        nights: state.nights.includes(life.city) ? state.nights : [...state.nights, life.city] };
      if (!state.night) return { state: visited, text: loreResult(life) };
      const introduced = state.night.introduced.includes(site);
      const gift = !!hub && state.night.knownGifts[site] !== life.age && (key === "keeper" || !introduced);
      const next = patchNight(visited, {
        visited: state.night.visited.includes(site) ? state.night.visited : [...state.night.visited, site],
        introduced: introduced ? state.night.introduced : [...state.night.introduced, site],
        knownGifts: gift ? { ...state.night.knownGifts, [site]: life.age } : state.night.knownGifts,
      });
      if (gift && site === "vidin") return { state: trail(life, next, -7), text: introduced ? hub!.visit : hub!.story };
      if (gift && site === "tryavna") return { state: { ...next, resolve: clamp(next.resolve + 5) }, text: introduced ? hub!.visit : hub!.story };
      if (gift && site === "sozopol") return { state: { ...next, reserve: Math.min(3, next.reserve + 1) }, text: introduced ? hub!.visit : hub!.story };
      return { state: next, text: loreResult(life) };
    }
    case "travel.sozopol": return { state: patchNight(state, { sojourn: "sozopol" }),
      text: t("Отиде до Созопол. Пътят край скалите води към соления склад на Неда.", "You reach Sozopol. The path by the rocks leads to Neda's salt warehouse.") };
    case "travel.burgas": return { state: patchNight(state, { sojourn: undefined }),
      text: t("Върна се в Бургас. Соленият склад остана зад носа.", "You return to Burgas, leaving the salt warehouse behind the headland.") };
    case "public.prepare": return { state: { ...used(key), resolve: state.resolve - 7 },
      text: t("Предупреди сродниците и затвори нощния архив. До рождения ден шансът някой да свърже името ти със следите е по-нисък.",
        "You alerted the kin and sealed the night archive. Until your birthday, a public appearance is less likely to link your name to the trail.") };
    case "veil": return { state: trail(life, { ...used(key), resolve: clamp(state.resolve - 6), hunger: clamp(state.hunger + 18) }, -22),
      text: t("Булото прикри следите ти. Сутринта гладът се върна по-силен.", "The veil hid your trail. By morning your hunger returned stronger.") };
    case "hunter.hide": return { state: patchNight({ ...trail(life, state, -47), pursuit: null, refuge: null }, { refugeSite: undefined }),
      text: t("Прекъсна преследването, но убежището вече не е сигурно.", "You broke the pursuit, but the refuge is no longer safe.") };
    case "hunter.parley": return { state: { ...trail(life, state, -32), pursuit: null, resolve: state.resolve - 25 },
      text: t("С посредничеството на нощен съюзник постигна временно примирие.", "Through a night ally you negotiated a temporary truce.") };
    case "hunter.inquiry": return { state: trail(life, used("hunter.scene"), state.exposure > 75 ? -19 : -26),
      text: t("Изслуша тревогите на съседите. Някои спряха да повтарят слуховете.", "You listened to your neighbours' concerns. Some stopped passing on the rumours.") };
    case "hunter.watch": return { state: trail(life, used("hunter.scene"), hasRefuge(life, state) ? -23 : -13),
      text: t("Получилите предупреждение сродници останаха настрана. Стражата чакаше напразно.", "The warned kin stayed away. The watch waited in vain.") };
    case "hunter.clash": {
      const wins = lifeDraw(life.seed, life.age, 0x7034f1a9) < Math.max(.2, .68 + state.resolve * .003 - state.hunger * .005);
      const tested = { ...used("hunter.scene"), resolve: clamp(state.resolve - 10), hunger: clamp(state.hunger + 22) };
      return wins ? { state: { ...trail(life, tested, -44), pursuit: null },
        text: t("Стражата отстъпи пред нощната сянка. Обетът ти струва сили, но съюзът оцеля.", "The watch fell back from the night shadow. The oath cost you strength, but the alliance survived.") }
        : { state: patchNight({ ...trail(life, tested, 8), refuge: null }, { refugeSite: undefined }),
          text: t("Стражата прекъсна сянката и изгуби следата ти за миг. Ти се измъкна, но убежището е разкрито.",
            "The watch broke the shadow and briefly lost you. You got away, but your refuge was uncovered.") };
    }
    case "decade.act":
    case "decade.leave": return state.night?.decade ? resolveDecade(life, state, key === "decade.act") : null;
    case "ritual.perform": return state.ritual ? performRitual(life, state, state.ritual) : null;
    case "ritual.defer": return state.ritual ? { state: { ...state, ritual: { ...state.ritual, dueAge: life.age + 1 } },
      text: t("Уговорихте се да изчакате до следващата година. Новите обстоятелства могат да променят риска.",
        "You agreed to wait until next year. New circumstances may change the risk.") } : null;
    case "ritual.cancel": return { state: { ...state, ritual: null },
      text: t("Освободи другия от Обета. Съдбата му остана негова.", "You released the other person from the oath. Their future remained theirs.") };
    case "confront.commit": return state.confrontation ? commitConfrontation(life, state, state.confrontation) : null;
    case "confront.cancel": return { state: { ...state, confrontation: null },
      text: t("Оттегли се и конфронтацията приключи без сблъсък.", "You withdrew and the confrontation ended without a clash.") };
    case "legacy": return {
      state: patchNight({ ...state, legacyWritten: true }, { endings: state.path ? [state.path] : [] }),
      text: state.path === "guardian"
        ? t("Сродниците запомниха годините, през които опази убежището им.", "Your kin remembered the years you kept their refuge safe.")
        : state.path === "council" ? t("Нощният съвет ти повери място сред гласовете си.", "The Night Council entrusted you with a place among its voices.")
        : t("Хората свързаха легендите от трите града и разказаха историята ти.", "People connected the legends from three cities and told your story."),
    };
    default: {
      const path = key.slice("path.".length) as NightPath;
      return { state: { ...used("path"), path },
        text: t("Поемаш по пътя „" + paths[path].bg + "“.", "You take the path of " + paths[path].en + ".") };
    }
  }
}

function resolveDecade(life: GameState, state: VampireState, accepted: boolean): PremiumUpdate<VampireState> | null {
  const era = state.night?.decade?.era;
  if (!era || !state.night) return null;
  let next = patchNight(state, { decade: undefined });
  if (era === "witness") next = trail(life, next, accepted ? -18 : 8);
  if (accepted && era === "supply") next = { ...next, reserve: Math.min(3, next.reserve + 2) };
  if (accepted && era === "kin") {
    const turned = { ...next.turned };
    for (const id of people(life)) {
      const guest = turned[id];
      if (guest && !life.deceased[id]) turned[id] = { ...guest, hunger: clamp(guest.hunger - 9), favour: Math.min(5, (guest.favour ?? 0) + 1) };
    }
    next = { ...next, turned, resolve: clamp(next.resolve + 8) };
  }
  if (accepted && era === "archives") next = patchNight({ ...next, resolve: clamp(next.resolve + 6) },
    { secrecy: Math.min(20, state.night.secrecy + 5) });
  return { state: next, ...(accepted && era === "supply" && { cashDelta: -6_000 }), text: nightEras[era][accepted ? "done" : "skipped"] };
}

export function vampireFamilyLetter(life: GameState, state = life.premium?.vampire) {
  if (!state?.night?.dormant || state.night.declined || !canAwaken(life)) return;
  return {
    id: "vampire-inheritance-18", pack: "vampire", action: "vampire.awaken.legacy",
    title: t("Семейното писмо", "The family letter"),
    button: t("Отвори семейното писмо", "Open the family letter"),
    detail: t("Писмото за пълнолетието ти е тук. Отвори го, за да решиш дали да приемеш Обета или да останеш човек.",
      "Your coming-of-age letter has arrived. Open it to decide whether to take the oath or remain human."),
    cause: t("Избра Нощно наследство за този живот.", "You chose the Night Inheritance for this life."),
    dueAge: life.age, priority: "optional",
  } as const;
}

export function vampireAgenda(life: GameState, state: VampireState | undefined): readonly PremiumAgendaEvent[] {
  if (!state?.night || life.finished) return [];
  if (state.night.dormant) {
    const letter = vampireFamilyLetter(life, state);
    return letter ? [letter] : [];
  }
  const agenda: PremiumAgendaEvent[] = [];
  if (state.ritual) agenda.push({ id: "vampire-oath-" + state.ritual.person + "-" + state.ritual.age, pack: "vampire",
    action: "vampire.ritual.perform", title: t("Обет на двете сенки", "Oath of Two Shadows"), detail: ritualRisk(life, state, state.ritual),
    cause: state.ritual.dueAge ? t("Отложихте срещата по взаимно съгласие.", "You both agreed to postpone the meeting.")
      : t("Другият участник прие поканата ти.", "The other participant accepted your invitation."), dueAge: state.ritual.dueAge ?? state.ritual.age,
    priority: "deadline", participants: [state.ritual.person], resources: ["night-encounter"] });
  if (state.confrontation) agenda.push({ id: "vampire-confront-" + state.confrontation.person + "-" + state.confrontation.age, pack: "vampire",
    action: "vampire.confront.commit", title: t("Нощна конфронтация", "Night confrontation"),
    detail: t("Още можеш да се оттеглиш. Сцената може да завърши фатално.", "You can still withdraw. The encounter can end in death."),
    cause: t("Нощната среща чака решението ти.", "The night encounter awaits your decision."), dueAge: state.confrontation.age,
    priority: "deadline", participants: [state.confrontation.person], resources: ["night-encounter"] });
  const { stage, stageAt } = state.pursuit ?? {};
  if (stage && state.usedAt["hunter.scene"] !== life.age) agenda.push({ id: "vampire-hunter-" + stage + "-" + (stageAt ?? life.age), pack: "vampire",
    action: "vampire.hunter." + stage, title: huntLabels[stage].name, detail: huntLabels[stage].warning,
    cause: t("Следите около теб привлякоха нощната стража.", "Your trail has drawn the attention of the watch."),
    dueAge: stageAt ?? life.age, priority: stage === "clash" ? "immediate" : "deadline", resources: ["refuge"] });
  if (state.night.decade && state.night.decade.age === life.age) {
    const { age, era } = state.night.decade;
    agenda.push({ id: "vampire-decade-" + age, pack: "vampire", action: "vampire.decade.act",
      title: t("Ново десетилетие", "A new decade"), detail: nightEras[era].story,
      cause: t("Новото десетилетие донесе промяна за нощните сродници.", "The next decade has brought change for the night kin."),
      dueAge: age, priority: "deadline" });
  }
  if (state.reserve === 0 && state.hunger >= 62) agenda.push({ id: "vampire-hunger-" + life.age, pack: "vampire",
    title: t("Кръвен глад", "Blood hunger"), detail: t("Нямаш запас. Потърси дажба или доброволен дарител преди рождения ден.",
      "You have no stock left. Find a ration or a willing donor before the birthday."),
    cause: t("Гладът вече застрашава живота ти.", "Blood hunger is now a threat to your life."), dueAge: life.age,
    priority: "immediate", resources: ["rations"] });
  return agenda;
}

export function vampireImportantEvent(id: string): boolean {
  const local = id.replace(/^premium-vampire-/u, "");
  return /^vampire\.(inheritance|hunter\.|milestone\.|decade\.|kin\.|shortage|hunger|oath-due)/u.test(local);
}

export function vampirePublicity(life: GameState, state: VampireState | undefined): VampireState | undefined {
  if (!isAwakenedVampire(state) || !state.night || state.exposure < 47) return state;
  const preparation = state.usedAt["public.prepare"] === life.age ? 8 : 0;
  const change = Math.max(0, 12 - state.night.secrecy - (hasRefuge(life, state) ? 5 : 0) - preparation);
  return change ? patchNight(trail(life, state, change), { witnesses: state.night.witnesses + (change >= 10 ? 2 : 1) }) : state;
}

export function closeVampire(life: GameState, state: VampireState, ended: boolean): PremiumYear<VampireState> {
  if (ended) return { state };
  const events: { id: string; text: Text }[] = [];
  if (state.night?.dormant) {
    if (life.age === 17 && !state.night.declined) events.push({ id: "vampire.inheritance",
      text: t("За пълнолетието ми подадоха запечатано семейно писмо. Мога да го отворя от Дневника и да реша дали да приема Обета.",
        "I was handed a sealed family letter on my eighteenth birthday. I can open it in the journal and decide whether to take the oath.") });
    return { state, events };
  }
  const ration = willUseReserve(state);
  const sheltered = hasRefuge(life, state);
  const moved = state.pursuit !== null && state.pursuit.city !== life.city;
  const nextAge = life.age + 1;
  const site = currentSite(life, state);
  const hunterClock = state.night ? { ...life, age: nextAge } : life;
  const exposureDrift = (state.hunger >= 73 ? 8 : 0) - (sheltered ? (state.night && site === "vidin" ? 11 : 7) : 2) - (moved ? 15 : 0);
  const deferredOath = state.night && state.ritual?.dueAge === nextAge ? state.ritual : null;
  let next = trail(hunterClock, {
    ...state, hunger: naturalHunger(state), reserve: state.reserve - Number(ration), ritual: deferredOath, confrontation: null,
    resolve: clamp(state.resolve + (state.hunger < 55 ? 3 : -2)),
  }, exposureDrift);

  const turned = { ...state.turned };
  for (const [key, guest] of Object.entries(state.turned)) {
    const id = key as PeopleId;
    if (!guest || !adultContact(life, id) || guest.turnedAt === life.age) continue;
    const roll = lifeDraw(personSeed(life.seed, id), life.age, 0xca93dd32);
    let evolved: NightGuest = { ...guest, resolve: clamp(guest.resolve + (roll < .72 ? 3 : -1)),
      hunger: clamp(guest.hunger + (roll < (guest.affinity === "loyal" ? .78 : .63) ? -7 : 13)) };
    if (state.night) {
      const distant = personCity(life, id) !== life.city;
      const independent = guest.affinity === "independent";
      const recent = nextAge - (guest.lastLetter ?? guest.turnedAt) <= 3;
      const decision = lifeDraw(personSeed(life.seed, id), nextAge, 0x519af31c);
      if (independent && nextAge % 7 === 0 && decision < .46 && (guest.awayUntil ?? -1) <= nextAge) {
        evolved = { ...evolved, awayUntil: nextAge + 2, hunger: clamp(evolved.hunger - 10) };
        events.push({ id: "vampire.kin.journey." + id, text: namedResult(personName(life, id),
          "предприе собствено пътуване. Засега можеш да пишеш, вместо да се срещнете.",
          "set off on a journey of their own. For now, you can write instead of meeting in person.") });
      } else if (!independent && recent && nextAge % 5 === 0 && decision < .6) {
        evolved = { ...evolved, lastLetter: nextAge, hunger: clamp(evolved.hunger - 5) };
        next = trail(hunterClock, next, distant ? -3 : -5);
        events.push({ id: "vampire.kin.warning." + id, text: namedResult(personName(life, id),
          distant ? "ти писа отдалеч за движение около убежището." : "те предупреди за непознати около убежището.",
          distant ? "wrote from afar about movement near the refuge." : "warned you about strangers near the refuge.") });
      }
    }
    turned[id] = evolved;
  }
  next = { ...next, turned };
  if (ration) events.push({ id: "vampire.reserve", text: t("Една синтетична дажба покри годишната нужда.", "One synthetic ration covered the growing hunger.") });
  if ((state.ritual && !deferredOath) || state.confrontation) events.push({ id: "vampire.missed",
    text: t("Нощната среща остана в миналата година.", "The night encounter expired with the old year.") });
  if (deferredOath) events.push({ id: "vampire.oath-due", text: t("Дойде годината на отложения Обет. Провери дали участникът още е наблизо.",
    "The year of the deferred oath has arrived. Check whether the participant is still nearby.") });
  if (!state.night && !state.pursuit && next.pursuit) events.push({ id: "vampire.hunters",
    text: t("Първо бяха слуховете. Сега ловците задават въпроси за теб.", "First came the rumours. Now the hunters are asking about you.") });
  if (state.pursuit && !next.pursuit) events.push({ id: "vampire.trail-lost",
    text: t("Тази година ловците изгубиха следата ти.", "This year the hunters lost your trail.") });
  if (next.hunger >= 64 && state.hunger < 64) events.push({ id: "vampire.hunger",
    text: t("Кръвният глад започва да те изтощава. Нужна ти е дажба или доверен дарител.", "Blood hunger is wearing you down. You need a ration or a trusted donor.") });
  if (!state.night && life.age >= 199 && nextAge % 25 === 0) events.push({ id: "vampire.long-life",
    text: t("Никой от нощните сродници не помни колко зими си видял. Обетът отдавна не е същият.",
      "None of the night kin remember how many winters you have seen. The oath has changed with the years.") });
  if (state.night) {
    const stage = next.pursuit?.stage;
    const decade = nextAge % 10 === 0 ? { age: nextAge, era: nightEra(nextAge, life.seed) } : undefined;
    next = patchNight(next, { appearanceAge: state.awakenedAt + Math.floor((nextAge - state.awakenedAt) / 7),
      witnesses: Math.max(0, state.night.witnesses - Number(next.exposure < 40)),
      sojourn: life.city === "burgas" ? state.night.sojourn : undefined, reportedHunter: stage, decade });
    if (stage && stage !== state.night.reportedHunter) events.push({ id: "vampire.hunter." + stage, text: huntLabels[stage].warning });
    if (nightSupplyInterrupted(site, nextAge)) {
      const substitute = sheltered && site === "sozopol" && next.reserve < 3;
      if (substitute) next = { ...next, reserve: next.reserve + 1 };
      events.push({ id: "vampire.shortage", text: substitute ? nightHub("sozopol")!.benefit : interruption });
    }
    if (decade) events.push({ id: "vampire.decade." + decade.era, text: nightEras[decade.era].story });
    const milestone = vampireMilestones[nextAge as keyof typeof vampireMilestones];
    if (milestone) events.push({ id: "vampire.milestone." + nextAge, text: milestone });
  }
  return { state: next, events };
}

