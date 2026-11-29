import { relativesOf } from "./birthFamily.ts";
import { cities, type City } from "./cities.ts";
import type { GameState, Text } from "./engine.ts";
import { lifeDraw, type Death } from "./mortality.ts";
import { isKnownPerson, personAge, personCity, personName, personRelationship, personSeed, storyPeople, type PeopleId } from "./peopleIdentity.ts";
import type { PremiumAction, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const clamp = (value: number) => Math.max(0, Math.min(100, value));

type NightPath = "guardian" | "council" | "wanderer";
type NightGuest = { turnedAt: number; hunger: number; resolve: number; affinity: "loyal" | "independent" };
type Encounter = { person: PeopleId; age: number; city: City };

export type VampireState = {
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
  pursuit: { since: number; city: City } | null;
  path: NightPath | null;
  legacyWritten: boolean;
};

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

export function vampireDeath(life: GameState, state: VampireState): Death | null {
  const sheltered = state.refuge === life.city;
  const hunger = naturalHunger(state);
  const pursuit = state.pursuit !== null;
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
  const nearby = personCity(life, id) === life.city;
  const exposure = nearby ? state.exposure * .65 : 0;
  return lifeDraw(personSeed(life.seed, id), age, 0x10d64388) < vampireRisk(age, guest.hunger, exposure, nearby && state.pursuit !== null, false)
    ? { age, cause: exposure > 60 ? "external" : guest.hunger >= 77 ? "sudden" : "oldAge" }
    : null;
}

export function vampireAppearanceAge(life: GameState, state: VampireState | undefined): number {
  return state ? state.awakenedAt + Math.floor((life.age - state.awakenedAt) / 7) : life.age;
}

function start(life: GameState, origin: VampireState["origin"]): VampireState {
  return {
    awakenedAt: life.age, origin, hunger: origin === "legacy" ? 32 : 44,
    exposure: origin === "legacy" ? 4 : 14, resolve: origin === "legacy" ? 24 : 30,
    reserve: 1, refuge: origin === "legacy" ? life.city : null, nights: [life.city], usedAt: {},
    turned: {}, invitations: {}, ritual: null, confrontation: null, pursuit: null, path: null, legacyWritten: false,
  };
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
  return encounter.age === life.age && encounter.city === life.city && adultContact(life, encounter.person)
    && personCity(life, encounter.person) === life.city;
}

function canAwaken(life: GameState) {
  return !life.finished && life.age >= 18 && life.lifespanStart !== null;
}

function supplyPrice(city: City): number {
  if (city === "sofia" || cities[city].landscape === "coast") return 8_000;
  return cities[city].landscape === "mountain" ? 11_500 : 9_500;
}

function contactActions(life: GameState, state: VampireState, id: PeopleId): PremiumAction[] {
  if (life.finished || !adultContact(life, id)) return [];
  const label = personName(life, id);
  const location = personCity(life, id) !== life.city ? wrongPlace : undefined;
  const busy = state.ritual || state.confrontation ? pendingNote : undefined;
  if (isTurned(state, id)) return [action("counsel." + id, t("Нощен съюз · " + label.bg, "Night alliance · " + label.en),
    t("Обменете сведения за ловците и се погрижете за убежищата си.", "Share news about hunters and watch over each other’s refuges."),
    state.usedAt["counsel." + id] === life.age ? sameYear : undefined)];
  const invited = state.invitations[id] ?? -10;
  const donorTrust = (personRelationship(life, id) ?? 0) >= 55;
  const storyProtected = life.storyRoute && life.age < 26 && storyPeople.some(person => person === id);
  return [
    action("donor." + id, t("Помоли за дарение · " + label.bg, "Ask for a donation · " + label.en),
      t("За доброволно дарение е нужно доверие. Срещата може да привлече внимание.", "A voluntary donation takes trust. The meeting may draw attention."),
      location ?? (!donorTrust ? t("Доверието още е ниско.", "Trust is still low.") : undefined)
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

export function vampirePersonActions(life: GameState, state: VampireState | undefined, id: PeopleId): readonly PremiumAction[] {
  return state && people(life).includes(id) ? contactActions(life, state, id) : [];
}

const paths: Record<NightPath, Text> = {
  guardian: t("Пазител на обета", "Guardian of the Oath"),
  council: t("Глас на нощния съвет", "Voice of the Night Council"),
  wanderer: t("Нощен скиталец", "Night Wanderer"),
};

function nightRank(state: VampireState): Text {
  if (state.resolve >= 75) return t("Старейшина", "Elder of the Night");
  if (state.resolve >= 45) return t("Нощен сродник", "Kin of the Night");
  return t("Пробуждане", "Awakening");
}

function generalActions(life: GameState, state: VampireState): PremiumAction[] {
  const once = (id: string): Text | undefined => state.usedAt[id] === life.age ? sameYear : undefined;
  const price = supplyPrice(life.city);
  const sheltered = state.refuge === life.city;
  const cashPrice = (cents: number): Text | undefined => { return life.cash < cents ? noFunds : undefined; };
  const actions = [
    action("buy", t("Купи синтетична дажба", "Buy a synthetic ration"),
      t(price / 100 + " € от бюджета. Запас до 3 дажби, с автоматичен прием при глад.", "€" + price / 100 + " from your budget. Store up to 3 rations, used automatically when hungry."),
      state.reserve >= 3 ? t("Запасът е пълен.", "Your reserve is full.") : once("buy") ?? cashPrice(price)),
    action("trade", t("Размени нощна услуга за дажба", "Trade a night favour for a ration"),
      t("Изразходваш част от силата си, когато парите са малко.", "Trade some of your strength when money is tight."),
      state.reserve >= 3 ? t("Запасът е пълен.", "Your reserve is full.") : once("trade")
        ?? (state.resolve < 10 ? t("Нужна ти е повече сила за размяната.", "You need more strength to make the trade.") : undefined)),
    action("drink", t("Използвай синтетичния запас", "Use a synthetic ration"),
      t("Намалява глада без среща с дарител или нови следи.", "Reduces hunger without meeting a donor or leaving a trace."),
      state.reserve < 1 ? t("Нямаш налични дажби.", "You have no rations.") : once("drink")),
    action("refuge", t("Подготви местно убежище", "Set up a local refuge"),
      t("180 € от бюджета. Подслонът помага да се откъснеш от следенето.", "€180 from your budget. Shelter helps you shake a pursuit."),
      sheltered ? t("Вече имаш убежище тук.", "You already have a refuge here.") : once("refuge") ?? cashPrice(18_000)),
    action("lay-low", t("Остани извън полезрението", "Keep a low profile"),
      t("Намалява следите. Ефектът е по-силен в твоето убежище.", "Reduces your trail. The effect is stronger at your refuge."), once("lay-low")),
    action("lore", t("Потърси местна легенда", "Follow a local legend"),
      t("Мястото и годината определят какво ще откриеш.", "The place and the year shape what you discover."), once("lore")),
  ];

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
  }

  if (state.ritual) actions.push(
    action("ritual.perform", t("Изпълни Обета на двете сенки", "Perform the Oath of Two Shadows"),
      t("Обетът изпитва доверието и силата ти. Резултатът е несигурен.", "The oath tests your trust and strength. The outcome is uncertain."),
      !samePlace(life, state.ritual) ? t("Срещата вече е невъзможна. Освободи Обета.", "The meeting is no longer possible. Release the oath.")
        : state.resolve < 18 || state.hunger >= 72 ? t("Нужни са 18 сила и по-слаб глад.", "You need 18 strength and lower hunger.") : undefined),
    action("ritual.cancel", t("Освободи Обета", "Release the oath")),
  );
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
    const legacyReady = state.path === "guardian" ? state.refuge !== null && living >= 1 && state.exposure < 35 && state.resolve >= 55
      : state.path === "council" ? living >= 2 && state.resolve >= 80 && state.pursuit === null
      : state.path === "wanderer" && state.nights.length >= 3 && state.resolve >= 60;
    if (state.path) actions.push(action("legacy", t("Остави своята нощна история", "Leave your night legacy"),
      paths[state.path], legacyReady ? undefined : t("Развий избрания път и изпълни неговите условия.", "Build up your chosen path and meet its conditions.")));
  }
  return actions;
}

function initialActions(life: GameState): PremiumAction[] {
  if (!canAwaken(life)) return [];
  return [
    action("awaken.legacy", t("Отвори семейното писмо", "Open the family letter"),
      t("Нощният обет ти дава убежище. Започва живот на кръволак.", "The night oath brings a refuge. Your life as a Kravolak begins.")),
    action("awaken.stranger", t("Приеми нощната покана", "Accept the night invitation"),
      t("Чуждият обет носи повече начална сила и повече следи.", "A stranger’s oath brings more initial power and a longer trail.")),
  ];
}

export function vampireView(life: GameState, state?: VampireState): PremiumView {
  if (!state) return {
    facts: [canAwaken(life)
      ? t("Семейно писмо или покана след полунощ. Ще продължиш ли като кръволак?", "A family letter or an invitation after midnight. Will you continue as a Kravolak?")
      : t("Нощният обет е достъпен в пълнолетния живот.", "The night oath becomes available in adult life.")],
    actions: initialActions(life),
  };
  const living = Object.keys(state.turned).filter(id => adultContact(life, id as PeopleId)).length;
  const facts = [
    nightRank(state),
    t("Кръвен глад: " + state.hunger + " / 100 · Следи: " + state.exposure + " / 100", "Blood hunger: " + state.hunger + " / 100 · Trail: " + state.exposure + " / 100"),
    t("Сила: " + state.resolve + " / 100 · Синтетични дажби: " + state.reserve, "Strength: " + state.resolve + " / 100 · Synthetic rations: " + state.reserve),
    t("Живи нощни сродници: " + living, "Living night kin: " + living),
  ];
  if (state.refuge) facts.push(t("Убежище · " + cities[state.refuge].name.bg, "Refuge · " + cities[state.refuge].name.en));
  if (state.ritual) {
    const name = personName(life, state.ritual.person);
    facts.push(t("Приет Обет · " + name.bg, "Oath accepted · " + name.en));
  }
  if (state.confrontation) {
    const name = personName(life, state.confrontation.person);
    facts.push(t("Предстояща конфронтация · " + name.bg, "Pending confrontation · " + name.en));
  }
  if (state.pursuit) facts.push(t("Ловците следват следата ти.", "The hunters are following your trail."));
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
  const trust = personRelationship(life, person) ?? 0;
  const success = Math.max(.18, Math.min(.88, .18 + trust * .005 + state.resolve * .004
    + (state.refuge === life.city ? .13 : 0) - state.hunger * .003 - state.exposure * .002));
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
  const option = vampirePersonActions(life, state, id).find(row => row.id === expected);
  if (!option || option.disabled) return null;
  const name = personName(life, id);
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

export function applyVampire(life: GameState, state: VampireState | undefined, id: string, _input?: string): PremiumUpdate<VampireState> | null {
  if (life.finished || !id.startsWith("vampire.")) return null;
  if (!state) {
    if (!initialActions(life).some(row => row.id === id)) return null;
    const origin = id.endsWith("legacy") ? "legacy" : "stranger";
    return { state: start(life, origin), text: origin === "legacy"
      ? t("Отвори писмото и прие семейния обет. Старата къща стана твое убежище.", "You opened the letter and accepted the family oath. The old home became your refuge.")
      : t("Прие поканата след полунощ и се пробуди като кръволак. Сега трябва да се погрижиш за глада си.", "You accepted the midnight invitation and awoke as a Kravolak. Now you have hunger to manage.") };
  }

  const contact = /^vampire\.(donor|invite|confront|counsel)\.(?!commit$|cancel$)(.+)$/u.exec(id);
  if (contact) return resolveContact(life, state, contact[1], contact[2] as PeopleId);
  const option = generalActions(life, state).find(row => row.id === id);
  if (!option || option.disabled) return null;
  const key = id.slice("vampire.".length);
  const used = (label: string): VampireState => ({ ...state, usedAt: { ...state.usedAt, [label]: life.age } });

  switch (key) {
    case "buy": return { state: { ...used(key), reserve: state.reserve + 1 }, cashDelta: -supplyPrice(life.city),
      text: t("Синтетична дажба влезе в запаса ти.", "A synthetic ration went into your reserve.") };
    case "trade": return { state: { ...used(key), reserve: state.reserve + 1, resolve: state.resolve - 10 },
      text: t("Изпълни услуга за нощен доставчик и получи синтетична дажба.", "You did a favour for a night supplier and received a synthetic ration.") };
    case "drink": return { state: { ...used(key), reserve: state.reserve - 1, hunger: clamp(state.hunger - 38) },
      text: t("Използва синтетична дажба и гладът отстъпи.", "You used a synthetic ration and the hunger eased.") };
    case "refuge": return { state: { ...used(key), refuge: life.city }, cashDelta: -18_000,
      text: t("Подготви местно убежище. Там следите се губят по-лесно.", "You set up a local refuge. Your trail is easier to lose there.") };
    case "lay-low": return { state: trail(life, used(key), state.refuge === life.city ? -23 : -12),
      text: t("За известно време около теб не се появиха нови слухове.", "For a while, no new rumours spread about you.") };
    case "lore": return { state: { ...used(key), resolve: clamp(state.resolve + 8),
      nights: state.nights.includes(life.city) ? state.nights : [...state.nights, life.city] }, text: loreResult(life) };
    case "veil": return { state: trail(life, { ...used(key), resolve: clamp(state.resolve - 6), hunger: clamp(state.hunger + 18) }, -22),
      text: t("Булото прикри следите ти. Сутринта гладът се върна по-силен.", "The veil hid your trail. By morning your hunger returned stronger.") };
    case "hunter.hide": return { state: { ...trail(life, state, -47), pursuit: null, refuge: null },
      text: t("Прекъсна преследването, но убежището вече не е сигурно.", "You broke the pursuit, but the refuge is no longer safe.") };
    case "hunter.parley": return { state: { ...trail(life, state, -32), pursuit: null, resolve: state.resolve - 25 },
      text: t("С посредничеството на нощен съюзник постигна временно примирие.", "Through a night ally you negotiated a temporary truce.") };
    case "ritual.perform": return state.ritual ? performRitual(life, state, state.ritual) : null;
    case "ritual.cancel": return { state: { ...state, ritual: null },
      text: t("Освободи другия от Обета. Съдбата му остана негова.", "You released the other person from the oath. Their future remained theirs.") };
    case "confront.commit": return state.confrontation ? commitConfrontation(life, state, state.confrontation) : null;
    case "confront.cancel": return { state: { ...state, confrontation: null },
      text: t("Оттегли се и конфронтацията приключи без сблъсък.", "You withdrew and the confrontation ended without a clash.") };
    case "legacy": return {
      state: { ...state, legacyWritten: true },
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

export function closeVampire(life: GameState, state: VampireState, ended: boolean): PremiumYear<VampireState> {
  if (ended) return { state };
  const events: { id: string; text: Text }[] = [];
  const ration = willUseReserve(state);
  const sheltered = state.refuge === life.city;
  const moved = state.pursuit !== null && state.pursuit.city !== life.city;
  let next = trail(life, {
    ...state, hunger: naturalHunger(state), reserve: state.reserve - Number(ration), ritual: null, confrontation: null,
    resolve: clamp(state.resolve + (state.hunger < 55 ? 3 : -2)),
  }, (state.hunger >= 73 ? 8 : 0) - (sheltered ? 7 : 2) - (moved ? 15 : 0));

  const turned = { ...state.turned };
  for (const [key, guest] of Object.entries(state.turned)) {
    const id = key as PeopleId;
    if (!guest || !adultContact(life, id) || guest.turnedAt === life.age) continue;
    const roll = lifeDraw(personSeed(life.seed, id), life.age, 0xca93dd32);
    turned[id] = { ...guest, resolve: clamp(guest.resolve + (roll < .72 ? 3 : -1)),
      hunger: clamp(guest.hunger + (roll < (guest.affinity === "loyal" ? .78 : .63) ? -7 : 13)) };
  }
  next = { ...next, turned };
  if (ration) events.push({ id: "vampire.reserve", text: t("Една синтетична дажба покри годишната нужда.", "One synthetic ration covered the growing hunger.") });
  if ((state.ritual || state.confrontation)) events.push({ id: "vampire.missed",
    text: t("Нощната среща остана в миналата година.", "The night encounter expired with the old year.") });
  if (!state.pursuit && next.pursuit) events.push({ id: "vampire.hunters",
    text: t("Първо бяха слуховете. Сега ловците задават въпроси за теб.", "First came the rumours. Now the hunters are asking about you.") });
  if (state.pursuit && !next.pursuit) events.push({ id: "vampire.trail-lost",
    text: t("Тази година ловците изгубиха следата ти.", "This year the hunters lost your trail.") });
  if (next.hunger >= 64 && state.hunger < 64) events.push({ id: "vampire.hunger",
    text: t("Кръвният глад започва да те изтощава. Нужна ти е дажба или доверен дарител.", "Blood hunger is wearing you down. You need a ration or a trusted donor.") });
  if (life.age >= 199 && (life.age + 1) % 25 === 0) events.push({ id: "vampire.long-life",
    text: t("Никой от нощните сродници не помни колко зими си видял. Обетът отдавна не е същият.",
      "None of the night kin remember how many winters you have seen. The oath has changed with the years.") });
  return { state: next, events };
}

