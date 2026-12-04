import type { Text } from "./engine.ts";
import { pathText as t } from "./pathCatalog.ts";

export type PoliticalLevel = "local" | "campaign" | "chamber" | "government";
export type PoliticalTopic = "education" | "economy" | "transport" | "culture";

type PoliticalCharacter = {
  id: string;
  name: Text;
  role: Text;
  level: PoliticalLevel;
  workplace?: Exclude<PoliticalLevel, "campaign">;
  topic: PoliticalTopic;
  introduction: Text;
  scene: { label: Text; outcome: Text };
};

export const politicalCast: readonly PoliticalCharacter[] = [
  {
    id: "yana", name: t("Яна Кварталова", "Yana Kvartalova"), role: t("Общинска съветничка", "Municipal councillor"),
    level: "local", workplace: "local", topic: "transport",
    introduction: t("Яна ми даде разписание на автобуса. На гърба беше написала истинското разписание.",
      "Yana handed me the bus timetable. She had written the actual schedule on the back."),
    scene: { label: t("Провери разписанието на място", "Check the timetable in person"),
      outcome: t("С Яна чакахме автобус четиридесет минути. За протокола това се води обществено обсъждане.",
        "Yana and I waited forty minutes for a bus. The minutes called it a public consultation.") },
  },
  {
    id: "kvadratov", name: t("Григор Квадратов", "Grigor Kvadratov"), role: t("Строителен предприемач", "Property developer"),
    level: "local", topic: "economy",
    introduction: t("Квадратов се появи след форума. Знаеше колко струва залата и харесваше думата „услуга“ в единствено число.",
      "Kvadratov turned up after the forum. He knew the price of the venue and liked the word 'favour' in the singular."),
    scene: { label: t("Поговори за квартала", "Talk about the neighbourhood"),
      outcome: t("Квадратов разгъна карта. За него „зелена площ“ беше терен, на който още няма разрешение.",
        "Kvadratov unfolded a map. To him, 'green space' meant land still awaiting planning permission.") },
  },
  {
    id: "nepokorova", name: t("Корнелия Непокорова", "Korneliya Nepokorova"), role: t("Лидерка на извънпарламентарно движение", "Leader of a movement outside parliament"),
    level: "campaign", topic: "economy",
    introduction: t("Корнелия ме покани на форум. На входа имаше две табели „Обединение“, сочещи в различни посоки.",
      "Korneliya invited me to a forum. Two signs at the entrance said 'Unity' and pointed in opposite directions."),
    scene: { label: t("Предложи общ форум", "Propose a joint forum"),
      outcome: t("С Корнелия се разбрахме за общ форум. Тя донесе собствен микрофон за точката „Единна позиция“.",
        "Korneliya and I agreed to a joint forum. She brought her own microphone for the 'United Position' item.") },
  },
  {
    id: "chetirifonov", name: t("Зулуслави Четирифонов", "Zuluslavi Chetirifonov"), role: t("Телевизионен водещ и партиен лидер", "TV host and party leader"),
    level: "campaign", topic: "culture",
    introduction: t("Зулуслави ми връчи сценарий за политически дебат. Въпросите на публиката бяха означени с „ако остане време“.",
      "Zuluslavi gave me the script for a political debate. Audience questions were marked 'if time permits'."),
    scene: { label: t("Влез в студио „Четири осми“", "Go on Four Eighths TV"),
      outcome: t("Зулуслави представи проектокабинет преди рекламите. След рекламите успях да попитам кой е гласувал за него.",
        "Zuluslavi unveiled a cabinet before the advert break. Afterwards I managed to ask who had voted for it.") },
  },
  {
    id: "asfaltov", name: t("Бойко Асфалтов", "Boyko Asfaltov"), role: t("Лидер на парламентарна група", "Parliamentary group leader"),
    level: "campaign", workplace: "chamber", topic: "transport",
    introduction: t("Бойко ми предложи кратко интервю. Докато включат камерата, вече бяхме на магистралата.",
      "Boyko offered me a quick interview. By the time the camera was live, we were on the motorway."),
    scene: { label: t("Качи се в джипката", "Ride along in the jeep"),
      outcome: t("Минахме през три обекта и едно живо включване. Когато попитах за срока, Бойко намали музиката и ускори.",
        "We passed three construction sites and did a livestream. When I asked about the deadline, Boyko turned down the music and sped up.") },
  },
  {
    id: "vasilev", name: t("Спасен Василев", "Spasen Vasilev"), role: t("Партиен лидер и бюджетен експерт", "Party leader and budget expert"),
    level: "chamber", workplace: "chamber", topic: "economy",
    introduction: t("Спасен подаде бюджет в Excel. Файлът се казваше „Бюджет_финален_последен_версия3“.",
      "Spasen handed me a spreadsheet called 'Budget_final_definitely_final_v3'."),
    scene: { label: t("Отвори скритата колона", "Unhide the column"),
      outcome: t("Намерихме откъде ще дойдат средствата. Спасен премести формулата два реда надолу и каза „Ето, има ги“.",
        "We found where the funds would come from. Spasen moved the formula down two rows and said, 'There they are.'") },
  },
  {
    id: "dopitanov", name: t("Костадин Допитанов", "Kostadin Dopitanov"), role: t("Лидер на парламентарна група", "Parliamentary group leader"),
    level: "chamber", workplace: "chamber", topic: "economy",
    introduction: t("Костадин пристигна с подписка за допитване и отделна подписка дали да има допитване.",
      "Kostadin arrived with a referendum petition and a separate petition on whether to hold a referendum."),
    scene: { label: t("Обсъди въпроса за референдума", "Discuss the referendum question"),
      outcome: t("Костадин предложи референдум за формулировката на референдума. Поне по този въпрос постигнахме съгласие.",
        "Kostadin proposed a referendum on the wording of the referendum. On that point, at least, we agreed.") },
  },
  {
    id: "seevski", name: t("Дебелян Сеевски", "Debelyan Seevski"), role: t("Лидер на парламентарна група", "Parliamentary group leader"),
    level: "chamber", workplace: "chamber", topic: "transport",
    introduction: t("Дебелян раздаде папки „Още по-ново начало“. Вътре беше програмата от миналата седмица с нова корица.",
      "Debelyan handed out folders called 'An Even Newer Beginning'. Inside was last week's platform with a new cover."),
    scene: { label: t("Поискай дата за новото начало", "Ask when the new beginning begins"),
      outcome: t("Сеевски каза, че началото започва веднага след следващото начало. Уговорихме да внесем предложение с дата.",
        "Seevski said the beginning would start just after the next beginning. We agreed to file a motion with a date.") },
  },
  {
    id: "popravkova", name: t("Надежда Поправкова", "Nadezhda Popravkova"), role: t("Ръководителка на парламентарна група", "Parliamentary group leader"),
    level: "chamber", workplace: "chamber", topic: "education",
    introduction: t("Надежда каза, че има една дребна редакция. Разпечатката пристигна с две телбодчета.",
      "Nadezhda said she had one minor amendment. The printout arrived with two staples."),
    scene: { label: t("Прочети бележките по законопроекта", "Read the notes on the bill"),
      outcome: t("С Надежда махнахме една запетая. Групата поиска два часа да обсъди какво сме искали да кажем.",
        "Nadezhda and I removed a comma. The group took two hours to discuss what we meant by that.") },
  },
  {
    id: "zvancheva", name: t("Михаела Звънчева", "Mihaela Zvancheva"), role: t("Председателка на Народното събрание", "Speaker of the National Assembly"),
    level: "chamber", workplace: "chamber", topic: "education",
    introduction: t("Михаела ме запозна с правилника. Звънецът го познаваше наизуст.",
      "Mihaela introduced me to the standing orders. Her bell knew them by heart."),
    scene: { label: t("Поискай думата по процедура", "Raise a point of order"),
      outcome: t("Имах три минути. Михаела остави звънеца на бюрото и ми подаде хронометър.",
        "I had three minutes. Mihaela put down the bell and handed me a stopwatch.") },
  },
  {
    id: "gadev", name: t("Гумен Гадев", "Gumen Gadev"), role: t("Министър-председател и бивш пилот", "Prime minister and former pilot"),
    level: "government", workplace: "government", topic: "transport",
    introduction: t("Гадев нарече коалиционните преговори „заход за кацане при страничен вятър“. Даде ми място до прозореца.",
      "Gadev called the coalition talks 'a crosswind approach'. He gave me the window seat."),
    scene: { label: t("Влез в кабинета за предполетен инструктаж", "Join the cabinet's pre-flight briefing"),
      outcome: t("С Гадев намалихме височината на обещанията, докато мерките се побраха на пистата.",
        "Gadev and I lowered the altitude of the promises until the proposals fitted on the runway.") },
  },
  {
    id: "yotoskopova", name: t("Илияна Йотоскопова", "Iliyana Yotoskopova"), role: t("Президентка и бивша телевизионна водеща", "President and former television presenter"),
    level: "government", workplace: "government", topic: "culture",
    introduction: t("Йотоскопова откри срещата, сякаш води вечерно предаване. Първият въпрос беше към мен.",
      "Yotoskopova opened the meeting as if she were presenting the evening news. I got the first question."),
    scene: { label: t("Поискай право на отговор", "Ask for a right of reply"),
      outcome: t("Илияна ми даде думата за две минути. За първи път в политиката успях да отговоря, преди да ме прекъснат.",
        "Iliyana gave me two minutes. For the first time in politics I finished an answer before anyone interrupted.") },
  },
];
