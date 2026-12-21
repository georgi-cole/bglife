import type { GameState } from "./engine.ts";
import { t, type CityEvent } from "./cityLifeModel.ts";
import { findJob } from "./employment.ts";
import { findProgram } from "./university.ts";
import { workTrack, type TrackId } from "./workplaceContent.ts";
import { sportsGuests } from "./guestRosterSports.ts";
import { musicGuests } from "./guestRosterMusic.ts";
import { stageGuests } from "./guestRosterStage.ts";
import { cultureGuests } from "./guestRosterCulture.ts";
import type { Guest, GuestField } from "./guestRosterModel.ts";

export const guestSceneLabel = t("Измислена среща с гост", "Fictional guest encounter");

function worksIn(life: GameState, ...tracks: TrackId[]) {
  const contract = life.path?.work.job;
  const job = contract && findJob(contract.city, contract.job);
  return Boolean(job && tracks.includes(workTrack(job).id));
}

function studiesTechnology(life: GameState) {
  const student = life.path?.university.student;
  return student && !student.paused && findProgram(student.city, student.program)?.field === "tech";
}

// Sources identify the guests' public work. All scenes, invitations, and outcomes are original fiction.
const guests: CityEvent[] = [
  {
    id: "guest-berbatov", ages: [12, 45],
    source: "https://dberbatov.org/%D0%BC%D0%B8%D1%81%D0%B8%D1%8F/",
    title: t("Димитър Бербатов на тренировката", "Dimitar Berbatov at the youth clinic"),
    body: t("Димитър Бербатов гостува на тренировка за деца. Графикът дава десет минути за загрявка и двайсет за общата снимка. Треньорът те пита как да разпредели оставащото време.",
      "Dimitar Berbatov visits a youth football clinic. The schedule allows ten minutes for warm-ups and twenty for the group photo. The coach asks how to use the time left."),
    choices: [
      { id: "minutes", label: t("Дай игрово време на резервите", "Give the substitutes time on the pitch"),
        outcome: t("Две деца, които дотогава носеха конусите, за първи път започнаха мача. Треньорът запази схемата ти.",
          "Two kids who usually carried the cones started the match for the first time. The coach kept your lineup."), stats: { joy: 4, influence: 3 } },
      { id: "showcase", label: t("Обясни какво тренирате на публиката", "Explain the drills to the crowd"),
        outcome: t("Разказа какво учи всяко упражнение. След снимката двама родители попитаха кога могат да запишат децата си.",
          "You explained what each drill teaches. After the photo, two parents asked when they could sign their kids up."), stats: { influence: 5 } },
    ],
  },
  {
    id: "guest-berbatov-return", ages: [13, 70], after: { action: "guest-berbatov.minutes", years: 2 },
    title: t("Съставът на първия им мач", "The lineup from their first match"),
    body: t("От клуба пазят схемата от гостуването на Димитър Бербатов. Едно от децата вече помага на най-малките. Клубът предлага уикенд за начинаещи.",
      "The club kept your lineup from Dimitar Berbatov’s visit. One of those kids now helps coach the youngest group. The club is planning a beginners’ weekend."),
    choices: [
      { id: "coach", label: t("Остави младия треньор да води", "Let the young coach run the session"),
        outcome: t("Остана отстрани, докато подреди първото упражнение. Този път всички деца започнаха заедно.",
          "You stood back while they set up the first drill. This time every kid got to start together."), stats: { joy: 5, influence: 3 } },
      { id: "guide", label: t("Напиши план за следващия клуб", "Write a guide for the next club"),
        outcome: t("Описа тренировката на една страница. Указанието „без резерви в първите пет минути“ остана най-отгоре.",
          "You fitted the session on one page. ‘No substitutes in the first five minutes’ stayed at the top."), stats: { brains: 4, influence: 3 } },
    ],
  },
  {
    id: "guest-bakalova", ages: [16, 60],
    source: "https://www.oscars.org/sites/oscars/files/93rd_oscars_noms_factsheet.pdf#page=3",
    when: life => Boolean(life.path?.special?.actor.portfolio || life.path?.work.job?.special?.kind === "actor"),
    title: t("Етюд с Мария Бакалова", "A screen exercise with Maria Bakalova"),
    body: t("На актьорска работилница с Мария Бакалова имаш един дубъл. В сцената чиновник казва „още един подпис“. По сценарий е последният. По папката — не изглежда така.",
      "At an acting workshop with Maria Bakalova, you get one take. A clerk says ‘just one more signature.’ The script says it’s the last. The folder suggests otherwise."),
    choices: [
      { id: "reel", label: t("Изиграй го тихо и запази дубъла", "Play it quietly and keep the take"),
        outcome: t("Остави паузата да свърши работата. Организаторите поискаха разрешение да покажат дубъла и на следващата работилница.",
          "You let the pause do the work. The organisers asked to screen your take at their next workshop."), stats: { brains: 4, influence: 3 } },
      { id: "partner", label: t("Размени ролите с начинаещия", "Swap roles with the beginner"),
        outcome: t("Подаде репликата така, че партньорът ти да има какво да изиграе. Сцената стана по-смешна, когато никой не гонеше шегата.",
          "You gave your partner something to play against. The scene got funnier once nobody was reaching for the joke."), stats: { joy: 4, influence: 2 } },
    ],
  },
  {
    id: "guest-bakalova-return", ages: [18, 88], after: { action: "guest-bakalova.reel", years: 2 },
    title: t("Вторият живот на дубъла", "A second life for the take"),
    body: t("След работилницата с Мария Бакалова местно кино иска да покаже твоя дубъл преди късометражна прожекция. Предлагат ти хонорар или място за още един начинаещ актьор.",
      "After the workshop with Maria Bakalova, a local cinema wants to show your take before a short film. They can pay a fee or make room for a second emerging actor."),
    choices: [
      { id: "fee", label: t("Приеми хонорар от 120 €", "Accept the €120 screening fee"),
        outcome: t("Дубълът влезе в програмата с твоето име. След прожекцията някой поиска да види и останалата ти работа.",
          "Your take ran with your name in the programme. After the screening someone asked to see the rest of your work."), cash: 12000, stats: { influence: 3 } },
      { id: "invite", label: t("Покани втори актьор", "Make room for another actor"),
        outcome: t("Предложи второ име. След прожекцията зрителите останаха да обсъдят как една и съща реплика може да прозвучи по два начина.",
          "You suggested a second name. After the screening, the audience stayed to discuss how the same line could work two ways."), stats: { joy: 4, influence: 5 } },
    ],
  },
  {
    id: "guest-nakov", ages: [15, 48],
    source: "https://softuni.org/about/",
    when: life => worksIn(life, "qa", "software") || Boolean(studiesTechnology(life)),
    title: t("Светлин Наков и формулярът с „ъ“", "Svetlin Nakov and the missing ъ"),
    body: t("На практическа среща със Светлин Наков правите форма за записване в читалището. Тя приема пароли с емоджита, но отказва имената с „ъ“. Утре трябва да я ползват истински хора.",
      "At a hands-on session with Svetlin Nakov you build a registration form for the chitalishte. It takes emoji in passwords and rejects names with ъ. Real people are due to use it tomorrow."),
    choices: [
      { id: "regression", label: t("Поправи формата и добави тест", "Fix the form and add a test"),
        outcome: t("Тества формата с примерни български имена и запази чисто копие за CV. На сутринта първият човек с „ъ“ се записа без проблем.",
          "You tested the form with sample Bulgarian names and kept a clean copy for your QA CV. The first person with ъ signed up without trouble the next morning."), stats: { brains: 5 }, workSample: "qa" },
      { id: "desk", label: t("Помогни на хората да се запишат на място", "Help people register in person"),
        outcome: t("Запази гишето отворено и записа случаите за екипа. При теб дойдоха и хора, които изобщо нямаха имейл.",
          "You kept the desk open and logged cases for the team. You also met people who didn’t have an email address at all."), stats: { influence: 5, joy: 2 } },
    ],
  },
  {
    id: "guest-spassov", ages: [11, 28],
    source: "https://www.unesco.org/en/articles/director-general-names-bulgarian-musician-theodosii-spassov-unesco-artist-peace",
    title: t("Теодосий Спасов в читалището", "Theodosii Spassov at the chitalishte"),
    body: t("Теодосий Спасов гостува с кавала си. В програмата има три официални откривания и само един ред за музиката. Преди концерта остават няколко минути.",
      "Theodosii Spassov brings his kaval to a chitalishte. The programme lists three official openings and gives the music one line. There are a few minutes before the concert."),
    choices: [
      { id: "listen", label: t("Остани за звуковата проба", "Stay for the soundcheck"),
        outcome: t("Чу как една мелодия се променя според залата. На концерта позна кой пасаж бяха пробвали в празния салон.",
          "You heard how a melody changed with the room. At the concert you recognised the passage they had tried in the empty hall."), stats: { joy: 5, brains: 2 } },
      { id: "seats", label: t("Освободи места за детската група", "Find seats for the children’s group"),
        outcome: t("Събра свободните столове от първите два реда. Оттам децата видяха как се свири, още преди да знаят думата „кавал“.",
          "You gathered spare chairs from the first two rows. The kids could see how it was played before they even knew the word kaval."), stats: { joy: 3, influence: 4 } },
    ],
  },
  {
    id: "guest-gospodinov", ages: [14, 35],
    source: "https://georgigospodinov.com/bio/",
    title: t("Четене с Георги Господинов", "A reading with Georgi Gospodinov"),
    body: t("На четене с Георги Господинов библиотеката събира спомени за изчезнали места. В папката има четири снимки на новата дограма и нито една на киното, което помниш.",
      "At a reading with Georgi Gospodinov, the library is collecting memories of places that have disappeared. The folder has four photos of the new windows and none of the cinema you remember."),
    choices: [
      { id: "memory", label: t("Напиши какво помниш", "Write down what you remember"),
        outcome: t("Записа къде миришеше на мокри палта и кой късаше билетите. Библиотеката прибра листа при снимките.",
          "You wrote down where it smelled of wet coats and who tore the tickets. The library filed your page with the photos."), stats: { brains: 4, joy: 3 } },
      { id: "voices", label: t("Запиши два различни разказа", "Record two different accounts"),
        outcome: t("Двама души се разминаха за последната прожекция. Остави и двата разказа в архива.",
          "Two people disagreed about the last screening. You left both accounts in the archive."), stats: { influence: 4, brains: 2 } },
    ],
  },
  {
    id: "guest-salimova", ages: [9, 70],
    source: "https://womengrandprix.fide.com/profile/2024/nurgyulsalimova",
    title: t("Шахматен сеанс с Нургюл Салимова", "A chess exhibition with Nurgyul Salimova"),
    body: t("Нургюл Салимова играе едновременно срещу няколко души. Има едно свободно табло. Дете до теб знае как се движи конят, но не е играло партия с часовник.",
      "Nurgyul Salimova is playing several opponents at once. There’s an empty board. A kid next to you knows how the knight moves and has never played with a clock."),
    choices: [
      { id: "play", label: t("Седни на свободното табло", "Take the open board"),
        outcome: t("Издържа достатъчно дълго, за да запишеш едно добро положение. После го разигра отново с децата.",
          "You lasted long enough to note down a position worth studying. Later you played it through again with the kids."), stats: { brains: 5, joy: 1 } },
      { id: "invite", label: t("Покажи часовника и отстъпи мястото", "Show them the clock and offer the seat"),
        outcome: t("Детето седна и натисна часовника с две ръце. След партията поиска да дойде пак в клуба.",
          "The kid sat down and pressed the clock with both hands. After the game they asked to come back to the club."), stats: { joy: 4, influence: 3 } },
    ],
  },
  {
    id: "guest-lalova", ages: [14, 48],
    source: "https://worldathletics.org/athletes/_/14268643",
    when: life => Boolean(life.path?.special?.sport.sport) || life.profile?.talent === "sport",
    title: t("Тренировка с Ивет Лалова-Колио", "A training clinic with Ivet Lalova-Collio"),
    body: t("На открита тренировка с Ивет Лалова-Колио канят участниците на бърза демонстрация. Твоята група има хора, които още мерят първата си обиколка с телефона.",
      "At an open session with Ivet Lalova-Collio, participants are invited to run a quick demonstration. Some people in your group are still timing their first lap on a phone."),
    choices: [
      { id: "timed", label: t("Пробвай старт за време", "Try a timed start"),
        outcome: t("Сравни две тръгвания и разбра на кое губиш време. Записа резултатите за следващата тренировка.",
          "You compared two starts and found where you were losing time. You took the results to your next practice."), stats: { health: 4, brains: 2 } },
      { id: "group", label: t("Води загрявката за начинаещи", "Lead the beginner warm-up"),
        outcome: t("Събра групата по темпо, за да не остане никой сам на пистата. Накрая всички поискаха още една обиколка.",
          "You grouped people by pace so nobody was left alone on the track. At the end everyone asked for one more lap."), stats: { health: 2, influence: 4 } },
    ],
  },
  {
    id: "guest-ushev", ages: [16, 35],
    source: "https://blog.nfb.ca/blog/2023/10/28/theodore-ushev-more-than-two-decades-of-animation-innovation-curators-perspective/",
    when: life => worksIn(life, "culture", "craft") || Boolean(life.path?.special?.channel) || life.city === "kyustendil",
    title: t("Десет секунди с Теодор Ушев", "Ten seconds with Theodore Ushev"),
    body: t("На работилница с Теодор Ушев задачата е десет секунди анимация. Имате хартия, лампа и принтер, който иска да го изключите и включите. За принтера няма време.",
      "At a workshop with Theodore Ushev the assignment is ten seconds of animation. You have paper, a lamp, and a printer that wants a restart. There’s no time for the printer."),
    choices: [
      { id: "cutout", label: t("Направи кадрите с изрезки", "Make the frames with paper cutouts"),
        outcome: t("Десетте секунди влязоха в общата прожекция. Публиката се засмя точно когато лампата се виждаше в кадър.",
          "Your ten seconds made the screening. The audience laughed just as the lamp crept into frame."), stats: { brains: 4, joy: 3 } },
      { id: "sound", label: t("Запиши звука на стаята", "Record the sound of the room"),
        outcome: t("Ножицата и столовете станаха звукът на филма. На екрана се появи първият ти надпис за звуково оформление.",
          "The scissors and chairs became the film’s sound. You saw your first sound credit on screen."), stats: { influence: 4, joy: 3 } },
    ],
  },
  {
    id: "guest-zvezdev", ages: [16, 42],
    source: "https://zvezdev.com/%D0%B7%D0%B0-%D0%BC%D0%B5%D0%BD/%D0%B1%D0%B8%D0%BE%D0%B3%D1%80%D0%B0%D1%84%D0%B8%D1%8F",
    when: life => worksIn(life, "cafe", "hospitality"),
    title: t("Иван Звездев и баницата „на око“", "Ivan Zvezdev and a banitsa by eye"),
    body: t("На местно кулинарно събитие с Иван Звездев ви дават рецепта за баница. В графата за количеството пише „колкото поеме“. В счетоводството това не е мерна единица.",
      "At a local cooking event with Ivan Zvezdev, your team gets a banitsa recipe. The quantity reads ‘as much as it takes.’ The accounts department has no column for that."),
    choices: [
      { id: "recipe", label: t("Направи рецепта за цялата смяна", "Write a recipe the whole shift can use"),
        outcome: t("Претегли продуктите за една тава и запази листа за CV. На следващата смяна новият колега се справи и без телефон до баба си.",
          "You weighed out one tray and kept the sheet for your café CV. The next shift managed without having to phone anyone’s grandmother."), stats: { brains: 4, influence: 2 }, workSample: "cafe" },
      { id: "demo", label: t("Остави публиката да пробва", "Let the audience try it by eye"),
        outcome: t("Две семейства показаха различни сгъвки на корите. Поискаха да повторите демонстрацията на следващия празник.",
          "Two families showed different ways to fold the pastry. People asked for another demonstration at the next celebration."), stats: { joy: 4, influence: 4 } },
    ],
  },
];

const guestAges: Record<GuestField, CityEvent["ages"]> = {
  football: [10, 48], tennis: [10, 52], volleyball: [11, 51], sport: [10, 54], music: [10, 65],
  stage: [14, 58], screen: [15, 58], books: [13, 75], art: [13, 67], food: [16, 61], media: [15, 61], science: [13, 53],
};

function guestInterest(life: GameState, field: GuestField) {
  const special = life.path?.special;
  const talent = life.profile?.talent;
  switch (field) {
    case "football": case "tennis": case "volleyball": return special?.sport.sport === field || talent === "sport";
    case "sport": return Boolean(special?.sport.sport) || talent === "sport";
    case "stage": case "screen": return Boolean(special?.actor.portfolio || (field === "screen" && special?.channel)) || worksIn(life, "culture");
    case "music": return talent === "music" || worksIn(life, "culture") || special?.channel?.niche === "culture";
    case "books": return talent === "languages" || worksIn(life, "culture");
    case "art": return talent === "craft" || worksIn(life, "craft", "culture");
    case "food": return worksIn(life, "cafe", "hospitality", "retail");
    case "media": return Boolean(special?.channel || special?.actor.portfolio) || worksIn(life, "culture", "service");
    case "science": return talent === "technology" || worksIn(life, "qa", "software", "industry") || Boolean(studiesTechnology(life));
  }
}

const careerGuests = new Set(["finzi", "sano", "vergov", "manchev", "viktor-angelov", "grafa", "danailova", "kaziyski", "valchanov", "shopov"]);
function rosterEvent(appearance: Guest): CityEvent {
  const { id, name, field, scene, setup, source, choices } = appearance;
  const interested = (life: GameState) => guestInterest(life, field);
  return {
    id: "guest-" + id, ages: guestAges[field], source, choices, guest: true, nationwide: true,
    title: t(`${name.bg} · ${scene.bg}`, `${name.en} · ${scene.en}`), body: setup,
    guestInterest: interested, ...(careerGuests.has(id) && { when: interested }),
  };
}

export const guestEvents = [
  ...guests.map((event): CityEvent => ({ ...event, guest: true, nationwide: true, guestInterest: event.when })),
  ...[...sportsGuests, ...musicGuests, ...stageGuests, ...cultureGuests].map(rosterEvent),
];
