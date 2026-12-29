import type { GameState, Memory, Option, Text } from "./engine.ts";
import type { City } from "./cities.ts";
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
const localScenes: Partial<Record<City, ChildhoodScene>> = {
  sofia: {
    id: "courtyard-chalk", title: t("Рисунки пред блока", "Chalk outside the block"),
    body: t("Пред блока някой е нарисувал дълга улица с тебешир. Съседката носи кутия с още цветове и пита какво липсва.",
      "Someone has drawn a long chalk street outside your block. A neighbour brings out more colours and asks what is missing."),
    choices: [
      { id: "tram", label: t("Нарисувай трамвай", "Draw a tram"), result: t("Трамваят ти имаше релси чак до входа.", "Your tram tracks ran all the way to the front door."),
        stats: { brains: 3, joy: 1 }, nextYear: t("На разходка разпозна завоя на истинските релси и показа откъде минава трамваят.", "On a walk you recognized the curve of the real tracks and pointed out where the tram goes.") },
      { id: "playground", label: t("Покани децата да дорисуват площадка", "Invite the children to add a playground"),
        result: t("Всеки добави по нещо. Накрая площадката имаше три люлки.", "Everyone added something. The playground ended up with three swings."),
        stats: { influence: 3, joy: 1 }, nextYear: t("Децата пак донесоха тебешири и ти оставиха място до люлките.", "The children brought their chalk back and left you a spot by the swings.") },
    ],
  },
  tryavna: {
    id: "workshop-offcuts", title: t("Дървена птица", "A wooden bird"),
    body: t("В работилницата до реката майсторът е оставил гладки дървени парчета. Едното прилича на птица, когато го обърнеш.",
      "At the workshop by the river, a maker has set out some smooth offcuts. One looks like a bird when you turn it over."),
    choices: [
      { id: "pattern", label: t("Помоли майстора да ти покаже шарката", "Ask the maker to show you the grain"),
        result: t("Проследи с пръст линиите по дървото и намери крилото.", "You traced the lines in the wood with your finger and found the wing."),
        stats: { brains: 3, joy: 1 }, nextYear: t("Майсторът беше запазил птицата. Показа ти как една от линиите стига от крилото до опашката.", "The maker had kept the bird. He showed you how one line runs from wing to tail.") },
      { id: "story", label: t("Измисли къде лети птицата", "Make up where the bird is flying"),
        result: t("Разказа, че птицата търси реката, защото е забравила песента си.", "You said the bird was looking for the river because it had forgotten its song."),
        stats: { joy: 3, influence: 1 }, nextYear: t("Когато пак мина покрай работилницата, майсторът попита дали птицата е намерила песента си.", "When you passed the workshop again, the maker asked whether the bird had found its song.") },
    ],
  },
  varna: {
    id: "shells-by-the-sea", title: t("Две мидички", "Two shells"),
    body: t("До морето намираш две мидички. Едната е гладка, а другата оставя шарка в мокрия пясък.",
      "By the sea you find two shells. One feels smooth and the other leaves a pattern in the wet sand."),
    choices: [
      { id: "print", label: t("Направи още отпечатъци", "Make more prints"),
        result: t("Подреди отпечатъците като стъпки към водата.", "You lined up the prints like footprints leading to the water."),
        stats: { brains: 3, joy: 1 }, nextYear: t("Позна същата шарка в пясъка още преди да видиш мидичката.", "You recognized the same pattern in the sand before you even saw the shell.") },
      { id: "share", label: t("Дай едната мидичка на друго дете", "Give one shell to another child"),
        result: t("В замяна ти показаха къде вълните оставят най-малките миди.", "In return, you were shown where the waves leave the smallest shells."),
        stats: { influence: 3, joy: 1 }, nextYear: t("На същия плаж отново си разменихте по една мидичка.", "On the same beach, the two of you swapped shells again.") },
    ],
  },
};

const eventId = (scene: ChildhoodScene) => "childhood." + scene.id;
const choiceId = (scene: ChildhoodScene, choice: ChildhoodChoice) => eventId(scene) + "." + choice.id;

function event(life: GameState, id: string, title: Text, body: Text): Memory {
  return { id, age: life.age, city: life.city, kind: "event", title, text: body, cashDelta: 0, witnesses: [] };
}

export function childhoodMoment(life: GameState, version: 1 | 2): Memory | null {
  if (!life.profile || life.finished || life.age < 3 || life.age > 6) return null;
  const age = version === 1 ? introAge(life.seed) : 3;
  const local = version === 2 ? localScenes[life.birthCity] : undefined;
  const pool = local ? [local, ...scenes] : scenes;
  const scene = pool[Math.floor(lifeDraw(life.seed, age, 0x7331dce4) * pool.length)];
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
  const scene = [...scenes, ...Object.values(localScenes)].find(item => eventId(item) === entry.id);
  if (!scene) return null;
  return { entry, choices: scene.choices.map(choice => ({
    id: choiceId(scene, choice), label: choice.label, result: choice.result, effect: { stats: choice.stats },
  })) };
}
