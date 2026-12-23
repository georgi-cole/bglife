import type { GameState, Text } from "./engine.ts";
import { familyRoll } from "./fertilityModel.ts";
import type { Parent } from "./reproduction.ts";

export type IntimacyChoice = "protected" | "unprotected" | "try";

const t = (bg: string, en: string): Text => ({ bg, en });

const casualStories = [
  t("Запознахте се на опашката за гардероба. Оказа се, че имате близо час да си поговорите. Палтата ви бяха единствените, които си тръгнаха поотделно.",
    "You met in the coat-check queue. It gave you a good hour to talk. Your coats were the only things that went home separately."),
  t("Излязохте от клуба преди последното парче. На сутринта и двамата се сетихте за якетата си. Диджеят ги беше прибрал под пулта.",
    "You left the club before the last song. In the morning you both remembered your jackets. The DJ had put them under the booth."),
  t("Запознахте се на караоке. Нито един от вас не улучи високата нота, но се разсмяхте по едно и също време. Това се оказа достатъчно.",
    "You met at karaoke. Neither of you hit the high note, but you both laughed at exactly the same time. That turned out to be enough."),
  t("Последният автобус мина точно когато решихте да си ходите. На сутринта маршрутът вече не ви изглеждаше чак толкова важен.",
    "The last bus went past just as you were about to leave. By morning the bus route seemed a lot less important."),
  t("Заговорихте се покрай един дюнер с всичко. На сутринта бяхте единодушни за вечерта, но още не се бяхте разбрали за чесновия сос.",
    "You started talking over a döner with everything on it. By morning you agreed about the night, but the garlic sauce was still up for debate."),
  t("На сутринта делихте една баничка. И двамата бяхте прекалено учтиви за последната хапка, докато гълъбът не взе решение вместо вас.",
    "You shared a banitsa in the morning. You were both too polite to take the last bite, until a pigeon decided for you."),
  t("Съседът почука да пита дали се мести мебел. На сутринта ви остави бележка с телефона на хамали.",
    "A neighbour knocked to ask if you were moving furniture. In the morning there was a note with a removals company's number."),
  t("Поръчахте едно такси за два адреса. Шофьорът чу как променихте втория и дискретно остави радиото да говори.",
    "You booked one taxi for two stops. The driver heard you change the second address and discreetly let the radio do the talking."),
  t("Прекарахте приятна вечер. На сутринта пихте кафе и се разделихте с усмивка.",
    "You enjoyed the evening. In the morning you had coffee and parted with a smile."),
  t("Харесахте се и останахте заедно до сутринта. И за двама ви срещата си остана еднократна.",
    "You liked each other and stayed together until morning. You were both happy to leave it at one night."),
];

const protectedStories = [
  t("Уговорихте се за предпазването още докато чакахте таксито. После прекарахте вечерта заедно.",
    "You agreed to use protection while waiting for the taxi, then spent the evening together."),
  t("Един от вас носеше презерватив, другият знаеше къде продават банички след полунощ. И двете се оказаха полезни.",
    "One of you had a condom and the other knew where to buy banitsa after midnight. Both came in handy."),
];

const partnerStories = [
  t("Поръчахте вечеря и изключихте телефоните. На сутринта имаше три пропуснати обаждания и половин пица. Претоплихте пицата първо.",
    "You ordered dinner and turned off your phones. In the morning you had three missed calls and half a pizza. You reheated the pizza first."),
  t("Пуснахте филм, който отдавна се канехте да гледате. На другия ден никой от вас не можа да каже как свършва.",
    "You put on a film you'd been meaning to watch for ages. The next day neither of you could say how it ended."),
  t("Прекарахте вечерта заедно и се разбрахте да оставите събота само за вас.",
    "You spent the evening together and agreed to keep Saturday free for just the two of you."),
  t("Приготвихте вечеря на свещи. Свещите бяха от запаса за спиране на тока, но оризът този път не загоря.",
    "You made dinner by candlelight. The candles came from the emergency blackout drawer, but this time the rice didn't burn."),
  t("Прекарахте спокойна вечер насаме. Точно от това и двамата имахте нужда.",
    "You had a quiet evening to yourselves. It was what you both needed."),
  t("Домофонът звънна в най-неподходящия момент. Съседката искаше да ѝ дадете един лимон. Оставихте ѝ два пред вратата.",
    "The intercom rang at the worst possible moment. Your neighbour wanted a lemon. You left two at her door."),
];

const tryingStories = [
  t("Решихте да опитате за бебе. Спряхте спора за имена, когато стигнахте до въпроса на кого ще се падне първата нощна смяна.",
    "You decided to try for a baby. The argument about names ended when you got to who would take the first night shift."),
  t("Опитахте за бебе и си обещахте да не отваряте календара през пет минути. Издържахте до края на вечерта.",
    "You tried for a baby and promised not to check the calendar every five minutes. You made it to the end of the evening."),
  t("Отделихте вечер само за вас и направихте опит за бебе.",
    "You set aside an evening for the two of you and tried for a baby."),
];

export function romanticEncounter(s: GameState, partner: Parent, mode: IntimacyChoice, count: number): Text {
  const casual = partner.id === "casual";
  const alias = partner.gender === "female" ? t("Мими", "Mimi") : t("Миро", "Miro");
  const claimedAge = partner.age === 25 ? 26 : 25;
  const introduction = t(
    `В клуба ти се представи като ${alias.bg}, на ${claimedAge} години. На сутринта ти каза истинското си име и призна, че възрастта била от профила отпреди няколко рождени дни.`,
    `At the club they introduced themselves as ${alias.en}, age ${claimedAge}. In the morning they gave you their real name and admitted the age came from an old profile.`,
  );
  const pool = mode === "try" ? tryingStories : casual
    ? [...casualStories, introduction, ...(mode === "protected" ? protectedStories : [])] : partnerStories;
  const offset = Math.floor(familyRoll(s.seed, s.age, partner.id + "." + mode + ".story") * pool.length);
  return pool[(offset + count) % pool.length];
}
