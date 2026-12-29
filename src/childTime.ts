import { activityOccurrences } from "./activityRhythm.ts";
import type { GameState, Text } from "./engine.ts";
import type { ActivityBranch, LifeActivityDefinition } from "./lifeActivities.ts";
import { childIndex, personAge } from "./peopleIdentity.ts";
import { regionalLife } from "./regionalLife.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

type Choice = {
  id: string; label: Text; moments: readonly Text[]; min?: number; max?: number;
  stats: NonNullable<LifeActivityDefinition["stats"]>;
};
const story: ActivityBranch = { id: "bedtime", label: t("Прочети приказка", "Read a bedtime story"),
  description: t("Изберете какво да прочетете тази вечер.", "Choose what to read together tonight.") };
const games: ActivityBranch = { id: "board-game", label: t("Играйте настолна игра", "Play a board game"),
  description: t("Изберете игра според възрастта и настроението.", "Pick a game that suits their age and mood.") };
const outdoors: ActivityBranch = { id: "outdoor-play", label: t("Измислете игра навън", "Play a game outdoors"),
  description: t("Излезте на двора или пред блока.", "Head to the courtyard or outside the block.") };

const choices: { branch: ActivityBranch; menu: readonly Choice[] }[] = [
  { branch: story, menu: [
    { id: "fox", label: t("Косе Босе", "Kose Bose"), max: 8, stats: { joy: 5, brains: 1 }, moments: [
      t("Прочетох „Косе Босе“. Пак трябваше да се върна на страницата, на която пристига лисицата.", "I read Kose Bose. We had to go back to the page where the fox arrives."),
      t("На „Косе Босе“ разменихме ролите. Най-смешен се оказа моят глас на лисица.", "We swapped parts in Kose Bose. My fox voice turned out to be the funniest."),
    ] },
    { id: "apple", label: t("Тримата братя и златната ябълка", "The Three Brothers and the Golden Apple"), min: 4, max: 10,
      stats: { joy: 4, brains: 2 }, moments: [
      t("Спрях при златната ябълка и попитах накъде да продължи най-малкият брат.", "I stopped at the golden apple and asked which way the youngest brother should go."),
      t("След приказката нарисувахме три пътеки и измислихме по едно изпитание за всяка.", "After the story, we drew three paths and made up a trial for each one."),
    ] },
    { id: "local", label: t("Измислете приказка за родния град", "Make up a story about your town"), min: 3, max: 11,
      stats: { joy: 5, brains: 2 }, moments: [
      t("Героят тръгна към {place} с изгубен ключ. Детето ми реши коя врата отключва.", "Our hero headed to {place} with a lost key. My child decided which door it opened."),
      t("В приказката цялата улица замириса на {food}. Оказа се, че съседите готвят за празник.", "In our story, the whole street smelled of {food}. The neighbours were cooking for a celebration."),
      t("Действието започна с шум край {place}. Оставихме загадката за утре.", "The story began with a noise near {place}. We saved the mystery for tomorrow."),
    ] },
    { id: "picture", label: t("Разгледайте книжка без думи", "Read a wordless picture book"), max: 6, stats: { joy: 5, brains: 1 }, moments: [
      t("На всяка страница детето ми намираше един и същ котарак. Аз го видях чак накрая.", "My child spotted the same cat on every page. I only noticed it at the end."),
      t("Разказвахме по картинките. На последната страница героят получи друго име.", "We made up the words for the pictures. On the last page the hero got a different name."),
    ] },
  ] },
  { branch: games, menu: [
    { id: "ludo", label: t("Не се сърди, човече", "Ludo"), min: 5, stats: { joy: 5 }, moments: [
      t("До финала оставаше едно поле, когато зарът върна най-бързото пулче в началото.", "One square from the finish, the dice sent the fastest piece back to the start."),
      t("На последния ход шестицата най-после излезе. Веднага поискахме реванш.", "A six finally came up on the last turn. We asked for a rematch straight away."),
    ] },
    { id: "domino", label: t("Домино", "Dominoes"), min: 5, stats: { joy: 3, brains: 2 }, moments: [
      t("Едно двойно блокира редицата. Накрая подредихме плочките за падане по цялата маса.", "A double blocked the line. Afterwards we set up the tiles to topple all the way across the table."),
      t("Извадихме домашното домино и измислихме знак с ръка за „пропускам“.", "We took out the old dominoes and made up a hand signal for passing a turn."),
    ] },
    { id: "chess", label: t("Шах", "Chess"), min: 8, stats: { joy: 3, brains: 4 }, moments: [
      t("Една пешка стигна отсреща за първи път. Сменихме фигурите и повторихме положението.", "A pawn made it across for the first time. We switched sides and played the position again."),
      t("Детето ми забеляза шах, който аз пропуснах. После ми показа и втори ход.", "My child spotted a check I had missed. Then they showed me a second move."),
    ] },
    { id: "cards", label: t("Сантасе", "Sixty-Six"), min: 10, stats: { joy: 4, brains: 2 }, moments: [
      t("Играхме сантасе. На последното раздаване детето ми вече броеше взятките наум.", "We played Sixty-Six. By the last deal my child was counting tricks in their head."),
      t("След първата ръка си разменихме местата. Уж за късмет, а после пак играхме до последната карта.", "We swapped seats after the first hand. It was meant to change our luck, but we still played to the last card."),
    ] },
  ] },
  { branch: outdoors, menu: [
    { id: "hopscotch", label: t("Начертайте дама с тебешир", "Draw a hopscotch grid"), min: 4, max: 12, stats: { health: 3, joy: 5 }, moments: [
      t("Начертахме дама на плочките. Съседско дете добави поле за „почивка“.", "We drew a hopscotch grid on the paving. A neighbour’s child added a square for resting."),
      t("Тебеширът се счупи, но остана точно колкото за последното квадратче.", "The chalk snapped, but there was just enough left for the last square."),
    ] },
    { id: "hunt", label: t("Търсете съкровища на разходка", "Go on a scavenger walk"), min: 3, max: 13,
      stats: { health: 2, joy: 4, brains: 1 }, moments: [
      t("Край {place} събрахме три неща с различна форма. Най-ценна се оказа една шишарка.", "Near {place} we found three things in different shapes. A pine cone turned out to be the best treasure."),
      t("Списъкът включваше кръгъл камък и лист с две петна. Детето ми добави собствена загадка за мен.", "The list included a round stone and a leaf with two marks. My child added a riddle for me."),
    ] },
  ] },
];

export function childTimeActivities(contact: `child-${number}`): LifeActivityDefinition[] {
  return choices.flatMap(({ branch, menu }) => menu.map(option => {
    const id = `people.${contact}.${branch.id}.${option.id}`;
    return {
      id, category: "family", contact, branch, label: option.label, description: branch.description,
      result: option.moments[0], stats: option.stats, sameCity: "always",
      visible: life => {
        const age = personAge(life, contact);
        return (life.path !== null || life.progressionFrom !== undefined)
          && age !== null && age >= (option.min ?? 0) && age <= (option.max ?? Infinity);
      },
      resolve: (life: GameState) => {
        const order = activityOccurrences(life, id);
        const moment = option.moments[order % option.moments.length];
        const local = regionalLife(life.city);
        const index = childIndex(contact);
        return { result: t(moment.bg.replace("{place}", local.places[order % 2].bg).replace("{food}", local.food.bg),
          moment.en.replace("{place}", local.places[order % 2].en).replace("{food}", local.food.en)),
          lifeSystems: { ...life.lifeSystems, family: { ...life.lifeSystems.family,
            childProfiles: life.lifeSystems.family.childProfiles.map((child, i) => i === index
              ? { ...child, bond: Math.min(100, child.bond + (branch.id === "outdoor-play" ? 7 : 8)) } : child),
          } },
        };
      },
    };
  }));
}
