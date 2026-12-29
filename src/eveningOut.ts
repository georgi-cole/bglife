import { cities, cityIds, inCityBg } from "./cities.ts";
import { contactBackground, nextPersonalContact } from "./contactBackground.ts";
import { introduceContact } from "./contactLives.ts";
import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition } from "./lifeActivities.ts";
import { recurringUses } from "./activityRhythm.ts";
import { bilingualName, generatedName } from "./lifeProfile.ts";
import { lifeDraw } from "./mortality.ts";
import { personSeed } from "./peopleIdentity.ts";
import { regionalLife } from "./regionalLife.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

const venues = [
  { id: "bar", label: t("Бар", "Bar"), visit: t("Седни на бара", "Take a seat at the bar"), cost: 1200,
    interest: t("киновечери и викторини", "film nights and quizzes"),
    moments: [
      t("Барманът остави въпроса от викторината за накрая. Половината маси спориха за отговора чак до затваряне.",
        "The bartender saved the quiz question for last. Half the tables argued about the answer until closing."),
      t("Седнахме на високите столове до прозореца. Една компания празнуваше имен ден и черпи и съседните маси.",
        "We took the stools by the window. A group celebrating a name day offered a drink to the neighbouring tables."),
    ] },
  { id: "club", label: t("Клуб или дискотека", "Club or disco"), visit: t("Отиди на танци", "Go dancing"), cost: 2500,
    interest: t("танци и клубни вечери", "dancing and club nights"),
    moments: [
      t("На първия сет дансингът беше празен. После пристигнаха хората от съседното заведение и вече нямаше къде да оставим якетата.",
        "The dance floor was empty for the first set. Then the crowd from next door appeared and there was nowhere to leave our jackets."),
      t("Диджеят пусна поздрав за рожден ден. На излизане още си тананикахме, докато чакахме таксито.",
        "The DJ gave someone a birthday shout-out. We were still humming as we waited for a taxi outside."),
    ] },
  { id: "dinner", label: t("Ресторант или механа", "Restaurant or tavern"), visit: t("Резервирай маса", "Book a table"), cost: 2700,
    interest: t("местна кухня и вечеря с приятели", "local cooking and dinner with friends"),
    moments: [
      t("Поръчахме по препоръка на сервитьора. От съседната маса ни попитаха какво са ни донесли.",
        "We took the server’s recommendation. The next table asked what we had ordered."),
      t("Менюто за деня беше написано на дъска. Разделихме последната порция и поискахме рецептата.",
        "The specials were written on a board. We shared the last portion and asked for the recipe."),
    ] },
  { id: "live", label: t("Музика на живо", "Live music"), visit: t("Вземи билет за вечерта", "Get a ticket for the evening"), cost: 3100,
    interest: t("музика на живо и малки сцени", "live music and small venues"),
    moments: [
      t("Подгряващата група свири по-добре, отколкото очаквахме. След концерта хората се задържаха да говорят с музикантите.",
        "The opening band played better than we expected. People stayed around to talk to the musicians after the show."),
      t("Отидохме рано и седнахме близо до сцената. Когато заваля, преместиха последната част от концерта под навеса.",
        "We arrived early and found seats near the stage. When it rained, they moved the last part of the show under cover."),
    ] },
] as const;

const publicRoles = [
  t("Популярен изпълнител от местната сцена", "Popular performer on the local music scene"),
  t("Разпознаваемо лице от театъра", "A recognisable face from the theatre"),
  t("Познато лице от спортните предавания", "A familiar face from sports broadcasts"),
  t("Водещ на музикални събития", "Music event host"),
];

export function eveningActivities(life: GameState): LifeActivityDefinition[] {
  if ((!life.path && life.progressionFrom === undefined) || life.age < 18) return [];
  const place = regionalLife(life.city);
  return venues.flatMap((venue, index) => {
    const root = "night-out." + venue.id;
    const branch = { id: root, label: venue.label, description: t(`Тази вечер ${inCityBg(life.city)}.`, `Tonight in ${cities[life.city].name.en}.`) };
    const guest = lifeDraw(life.seed, life.age, 0x3842d36e + index + cityIds.indexOf(life.city) * 4) < .24;
    const visit: LifeActivityDefinition = {
      id: root + ".visit", category: "night-out", minAge: 18, branch, cost: venue.cost, stats: { joy: 5 },
      label: venue.visit, description: t(`Излез ${inCityBg(life.city)} и отдели вечерта за себе си.`, `Go out in ${cities[life.city].name.en} and take the evening for yourself.`),
      result: venue.moments[0],
      resolve: s => {
        const rotation = (s.age + recurringUses(s, root + ".visit")) % 3;
        const local = venue.id === "dinner"
          ? t(`Предложиха ни ${place.food.bg}. Попитахме как го приготвят ${inCityBg(s.city)}.`, `They offered us ${place.food.en}. We asked how it’s made in ${cities[s.city].name.en}.`)
          : t(`Излязохме ${inCityBg(s.city)}. Преди да си тръгнем, заговорихме за ${place.district.bg}.`,
            `We went out in ${cities[s.city].name.en}. Before leaving, we got talking about ${place.district.en}.`);
        return { result: rotation === 2 ? local : venue.moments[rotation] };
      },
    };
    function meet(famous: boolean): LifeActivityDefinition {
      const id = root + (famous ? ".guest" : ".meet");
      return {
        id, category: "night-out", branch, minAge: 18, cost: venue.cost, confirm: true,
        label: famous ? t("Запознай се с известния гост", "Meet the featured guest")
          : t("Запознай се с нов човек", "Meet someone new"),
        description: famous ? t("Тази вечер в заведението има известен гост. Намери момент за разговор.",
          "A public figure is here tonight. Find a moment to say hello.")
          : t("Заговори някого. Ако разговорът потръгне, разменете си контакти.",
            "Start a conversation and swap contacts if it goes well."),
        result: t("Разменихме си контакти.", "We exchanged contact details."),
        stats: { joy: 4, influence: famous ? 4 : 2 },
        resolve: s => {
          const match = `match-${nextPersonalContact(s)}` as const;
          const seed = personSeed(s.seed ^ (index << 8), match);
          const gender = lifeDraw(seed, s.age, 32) < .5 ? "female" : "male";
          const age = Math.max(18, Math.min(95, famous ? 28 + Math.floor(lifeDraw(seed, s.age, 28) * 28)
            : s.age + Math.floor(lifeDraw(seed, s.age, 22) * 19) - 9));
          const knownNames = new Set([s.profile?.name, ...Object.values(s.lifeSystems.family.individuals ?? {}).map(person => person?.name.bg)]);
          let raw = generatedName(seed >>> 0, gender);
          for (let attempt = 1; knownNames.has(raw) && attempt <= 20; attempt++) raw = generatedName((seed + Math.imul(attempt, 2654435761)) >>> 0, gender);
          const name = bilingualName(raw);
          const background = contactBackground(s, match, age, gender, s.city, venue.interest);
          const publicRole = famous ? publicRoles[index] : undefined;
          return {
            lifeSystems: introduceContact(s, match, { name, gender, city: s.city, ageOffset: age - s.age,
              background, publicRole, source: "evening", bond: famous ? 18 : 25 }),
            result: publicRole
              ? t(`${name.bg} · ${publicRole.bg}. Поговорихме след участието и си разменихме контакти.`,
                `${name.en} · ${publicRole.en}. We spoke after the appearance and exchanged contacts.`)
              : t(`${name.bg} · Заговорихме се за ${venue.interest.bg} и се добавихме в контактите.`,
                `${name.en} · We talked about ${venue.interest.en} and added each other as contacts.`),
          };
        },
      };
    }
    return [visit, meet(false), ...(guest ? [meet(true)] : [])];
  });
}
