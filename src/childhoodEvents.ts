import type { GameState, Memory, Option, Text } from "./engine.ts";
import type { StatDelta } from "./lifeStats.ts";
import { lifeDraw } from "./mortality.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

type ChildhoodChoice = {
  id: string;
  label: Text;
  result: Text;
  stats: StatDelta;
  nextYear: Text;
};

type ChildhoodScene = {
  id: string;
  title: Text;
  body: Text;
  choices: readonly ChildhoodChoice[];
};

const scenes: readonly ChildhoodScene[] = [
  {
    id: "puppet-show",
    title: t("Първа куклена пиеса", "Your first puppet show"),
    body: t("В читалището започва куклена пиеса. Кукловодката показва хартиени маски и пита кой иска да излезе на сцената.",
      "A puppet show is about to start at the community centre. The puppeteer holds up paper masks and asks for a volunteer."),
    choices: [
      {
        id: "volunteer",
        label: t("Избери маска и излез на сцената", "Pick a mask and go onstage"),
        result: t("Вдигна маската на лисицата. Когато тя кихна, цялата зала се разсмя.",
          "You held up the fox mask. When the fox sneezed, the whole room laughed."),
        stats: { influence: 3, joy: 2 },
        nextYear: t("В читалището те познаха по лисицата и ти предложиха пак да откриеш пиесата.",
          "The puppeteer remembered your fox and asked if you’d like to open the show again."),
      },
      {
        id: "watch",
        label: t("Остани в публиката", "Watch from your seat"),
        result: t("Проследи как куклите излизат иззад завесата. Вкъщи направи своя лисица от чорап.",
          "You watched how the puppets came out from behind the curtain. At home you made a fox out of a sock."),
        stats: { brains: 3, joy: 2 },
        nextYear: t("Подреди столовете вкъщи като в читалището и изигра куклена пиеса за семейството.",
          "You lined up the chairs like at the community centre and put on a puppet show for the family."),
      },
    ],
  },
  {
    id: "first-library-card",
    title: t("По една книжка", "One book to take home"),
    body: t("Библиотекарката ти дава да избереш една книжка за вкъщи. На масата има рисунки на животни и приказка с големи букви.",
      "The librarian lets you pick one book to take home. On the table are an animal picture book and a fairy tale in big letters."),
    choices: [
      {
        id: "animals",
        label: t("Вземи книжката с животните", "Take the animal book"),
        result: t("По пътя намери гълъб и куче. Вкъщи нарисува още две животни за книжката.",
          "You spotted a pigeon and a dog on the way home, then drew two more animals for the book."),
        stats: { brains: 3 },
        nextYear: t("Позна свраката в парка по черно-белите ѝ пера от книжката.",
          "You recognized a magpie in the park by the black-and-white feathers from your book."),
      },
      {
        id: "fairy-tale",
        label: t("Вземи приказката", "Take the fairy tale"),
        result: t("Вечерта прочетохте приказката заедно. Ти измисли какво става след последната страница.",
          "You read the story together that evening, then made up what happened after the last page."),
        stats: { joy: 3, brains: 1 },
        nextYear: t("Разказа своя край на приказката на библиотекарката. Тя ти показа къде стоят книгите с продължения.",
          "You told the librarian your ending. She showed you the shelf where the stories with sequels live."),
      },
    ],
  },
  {
    id: "spring-workshop",
    title: t("Червено и бяло", "Red and white"),
    body: t("На работилницата за Баба Марта ти подават червен и бял конец. До теб едно дете не успява да завърже възел.",
      "At the Baba Marta craft table, you get a red thread and a white one. The child next to you is having trouble tying a knot."),
    choices: [
      {
        id: "help",
        label: t("Направете мартеничката заедно", "Make a martenitsa together"),
        result: t("Ти държеше конеца, а другото дете го усука. Успяхте да направите по една мартеничка.",
          "You held the thread while the other child twisted it. You each got to make a martenitsa."),
        stats: { influence: 3, joy: 1 },
        nextYear: t("На следващата Баба Марта те чакаше мартеничка от детето, на което помогна.",
          "The next Baba Marta, the child you helped had made a martenitsa for you."),
      },
      {
        id: "learn",
        label: t("Помоли да ти покажат възела", "Ask someone to show you the knot"),
        result: t("На третия опит възелът задържа. Направи още един и го показа на съседа си.",
          "The knot held on your third try. You tied another one and showed the child next to you how."),
        stats: { brains: 3, joy: 1 },
        nextYear: t("Тази година върза конците без помощ и показа възела на новото дете на масата.",
          "This year you tied the threads yourself and showed the new child at the table how to make the knot."),
      },
    ],
  },
];

const introAge = (seed: number) => 3 + Math.floor(lifeDraw(seed, 0, 0xe3199255) * 3);
const eventId = (scene: ChildhoodScene) => "childhood." + scene.id;
const choiceId = (scene: ChildhoodScene, choice: ChildhoodChoice) => eventId(scene) + "." + choice.id;

function event(life: GameState, id: string, title: Text, body: Text): Memory {
  return { id, age: life.age, city: life.city, kind: "event", title, text: body, cashDelta: 0, witnesses: [] };
}

export function childhoodMoment(life: GameState): Memory | null {
  if (!life.profile || life.finished || life.age < 3 || life.age > 6) return null;
  const age = introAge(life.seed);
  const scene = scenes[Math.floor(lifeDraw(life.seed, age, 0x7331dce4) * scenes.length)];
  if (life.age === age) return event(life, eventId(scene), scene.title, scene.body);
  if (life.age !== age + 1) return null;

  const response = scene.choices.find(choice => life.history.some(entry =>
    entry.kind === "action" && entry.age === age && entry.id === choiceId(scene, choice)));
  return response
    ? event(life, "childhood-followup." + scene.id, t("Година по-късно", "A year later"), response.nextYear)
    : null;
}

export function openChildhoodMoment(life: GameState): { entry: Memory; choices: Option[] } | null {
  if (life.finished || life.lifeSystems.reproduction.naming || life.lifeSystems.reproduction.notice) return null;
  const entry = life.history.find(row => row.age === life.age && row.kind === "event" && row.id.startsWith("childhood."));
  if (!entry || life.skippedDecisions.includes(entry.id) || life.usedActions.some(id => id.startsWith(entry.id + "."))) return null;
  const scene = scenes.find(item => eventId(item) === entry.id);
  if (!scene) return null;
  return { entry, choices: scene.choices.map(choice => ({
    id: choiceId(scene, choice), label: choice.label, result: choice.result, effect: { stats: choice.stats },
  })) };
}
