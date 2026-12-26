import { cityLifeData } from "./cityLifeData/index.ts";
import { t, type CityChoice, type CityEventRoll } from "./cityLifeModel.ts";
import type { GameState, Text } from "./engine.ts";
import { lifeDraw } from "./mortality.ts";
import { personCity } from "./peopleIdentity.ts";

type Outing = { ages: [number, number]; title: Text; setup: Text; first: CityChoice; second: CityChoice; child?: true };
function choice(id: string, label: Text, outcome: Text, stats: CityChoice["stats"]): CityChoice {
  return { id, label, outcome, stats };
}
const outings: Outing[] = [
  { ages: [8, 17], title: t("Място за училищна изложба", "A place for the school exhibition"),
    setup: t("Класът подготвя изложба. Учителката иска да покажете нещо, което посетителите няма да видят в учебника.",
      "Your class is making an exhibition. Your teacher asks for something visitors won’t find in a textbook."),
    first: choice("walk", t("Нарисувай мястото", "Draw the spot"), t("Нарисувах детайл, който съучениците разпознаха веднага.", "I drew a detail my classmates recognised immediately."), { brains: 3 }),
    second: choice("meet", t("Разпитай някого от квартала", "Ask someone from the neighbourhood"),
      t("Записах как мястото е изглеждало, когато съседите са били на моята възраст.", "I wrote down what the spot looked like when the neighbours were my age."), { influence: 3 }) },
  { ages: [10, 18], title: t("Последен свободен следобед", "An afternoon after class"),
    setup: t("След занятия имате малко време заедно. Един от вас скоро ще учи в друг град.",
      "You have a little time together after class. One of you will soon be studying in another town."),
    first: choice("walk", t("Покажи любимия си маршрут", "Share your favourite route"), t("Направихме си снимка на мястото, където най-често спирахме.", "We took a photo at the place we used to stop most often."), { joy: 4 }),
    second: choice("meet", t("Направете план за гостуване", "Plan a visit"), t("Разменихме си адресите и набелязахме уикенд за среща.", "We exchanged addresses and picked a weekend to meet up."), { joy: 2, influence: 2 }) },
  { ages: [18, 38], title: t("На гости в моя град", "A visitor in my town"),
    setup: t("Гост в града те пита къде хората действително прекарват свободния си ден.",
      "A visitor asks where people actually spend their day off."),
    first: choice("walk", t("Заведи госта по местния маршрут", "Take your guest along the local route"),
      t("Гостът запомни една малка отбивка, която и ти отдавна подминаваше.", "Your guest remembered a little detour you had walked past for years."), { joy: 3, influence: 2 }),
    second: choice("meet", t("Покани го на местната трапеза", "Share a local meal"), t("Разказахме си какво приготвят семействата ни за празник.", "We compared what our families cook for celebrations."), { joy: 4 }) },
  { ages: [25, 62], child: true, title: t("С детето на познато място", "Showing my child a familiar place"),
    setup: t("Детето ти иска да види къде си обичал да ходиш на неговата възраст.",
      "Your child wants to see where you liked to go at their age."),
    first: choice("walk", t("Остави детето да води", "Let your child lead"), t("Този път маршрутът се получи съвсем различен и аз научих едно ново място.", "This time we took a completely different route and I discovered a new spot."), { joy: 6 }),
    second: choice("meet", t("Разкажи история от детството", "Tell a story from childhood"),
      t("Вкъщи историята вече се разказваше с още един герой.", "Back home there was already an extra character in the retelling."), { joy: 4, brains: 2 }) },
  { ages: [30, 67], title: t("Изгубената пейка", "The missing bench"),
    setup: t("От обичайния маршрут липсва пейката. Хората от квартала събират идеи как да направят мястото отново удобно за срещи.",
      "The bench on the usual route has disappeared. Neighbours are gathering ideas to make it a good meeting spot again."),
    first: choice("walk", t("Провери къде има сянка", "Look for a shady spot"), t("Посочих място, което е удобно и за хора с по-бавна крачка.", "I found a spot that also works for people who walk more slowly."), { influence: 4 }),
    second: choice("meet", t("Попитай хората, които минават всеки ден", "Ask the people who pass every day"),
      t("Двама души се съгласиха да представим предложението заедно.", "Two people agreed to present the idea with me."), { influence: 3, brains: 2 }) },
  { ages: [55, 131], title: t("Маршрутът на другото поколение", "Another generation’s route"),
    setup: t("Млад човек събира истории за града. Иска някой да го разведе по маршрут, по който сам не би тръгнал.",
      "A young person is collecting stories about the town and wants to walk a route they wouldn’t normally take."),
    first: choice("walk", t("Покажи му един обичаен ден", "Show them an ordinary day"),
      t("Показах кои места са се сменили и къде хората продължават да се срещат.", "I showed what has changed and where people still meet."), { joy: 4, influence: 3 }),
    second: choice("meet", t("Остави следа в градския архив", "Leave a record in the local archive"),
      t("Записахме стари имена на места, които ги няма на новите табели.", "We recorded older place names that are gone from the new signs."), { brains: 4, joy: 2 }) },
  { ages: [70, 131], title: t("Градът от стара картичка", "The town on an old postcard"),
    setup: t("От пощенска картичка познаваш място в града, но снимката е отпреди години. Замисляш се какво би показал на човек, който се връща сега.",
      "You recognise a spot in town on an old postcard. You wonder what you would show someone coming back today."),
    first: choice("walk", t("Намери гледката от картичката", "Find the view on the postcard"),
      t("Сравних стария кадър с новия. Видях промени, които дотогава бях пропускал.", "I compared the old view with the new one and noticed changes I had been missing."), { joy: 5 }),
    second: choice("meet", t("Изпрати картичка на стар познат", "Mail a card to an old acquaintance"),
      t("Написах къде бихме се видели, ако отново сме в града по едно и също време.", "I wrote where we should meet if we are ever in town at the same time again."), { joy: 3, influence: 2 }) },
];

export function outingVariation(life: GameState) {
  const seen = new Set(life.history.filter(row => row.city === life.city && row.cityEvent?.id === "day-trip").map(row => row.cityEvent?.outing));
  const hasChild = life.lifeSystems.family.childProfiles.some((child, i) => !life.deceased[`child-${i}`]
    && personCity(life, `child-${i}`) === life.city
    && child.ageAtJoin + life.age - child.joinedAt >= 4 && child.ageAtJoin + life.age - child.joinedAt < 16);
  const eligible = outings.flatMap(({ ages, child }, i) => life.age >= ages[0] && life.age <= ages[1]
    && (!child || hasChild) && !seen.has(i) ? [i] : []);
  return eligible[Math.floor(lifeDraw(life.seed, life.age, 321) * eligible.length)];
}

export function validOuting(index: unknown): index is number {
  return typeof index === "number" && Number.isInteger(index) && index >= 0 && index < outings.length;
}

export function outingCopy(life: GameState, roll: CityEventRoll) {
  if (roll.outing === undefined) return null;
  const outing = outings[roll.outing];
  const places = cityLifeData[life.city].places;
  const place = places[(roll.outing + Math.floor(lifeDraw(life.seed, life.age, 263) * places.length)) % places.length];
  const weather = roll.weather === "rain" || roll.weather === "snow"
    ? t("Времето ви кара да оставите част от плана за друг ден.", "The weather means leaving part of the plan for another day.") : null;
  return { title: outing.title, text: t(`${outing.setup.bg} Мястото е ${place.bg}.${weather ? " " + weather.bg : ""}`,
    `${outing.setup.en} The place is ${place.en}.${weather ? " " + weather.en : ""}`) };
}

export function outingChoices(roll: CityEventRoll) {
  if (roll.outing === undefined) return null;
  const { first, second } = outings[roll.outing];
  return roll.weather === "rain" || roll.weather === "snow" ? [
    { ...first, stats: { ...first.stats, joy: (first.stats.joy ?? 0) - 1 } }, second,
  ] : [first, second];
}
