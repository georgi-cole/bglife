import type { City } from "./cities.ts";
import type { Text } from "./engine.ts";

const line = (bg: string, en: string): Text => ({ bg, en });

export const nightHubs = {
  vidin: {
    refuge: line("Речната стража", "River Watch"), keeper: line("Рада Фенерджиева", "Rada Lanternkeeper"),
    story: line("Рада те чака при реката. Дава ти ключ за старата стражарница, ако обещаеш да пазиш имената от регистъра.",
      "Rada waits by the river. She offers the watchhouse key if you promise to keep the registry's names secret."),
    visit: line("Рада намери ново име в корабния регистър. Сподели предупреждение за хората, които следят пристанището.",
      "Rada found a new name in the shipping registry and warned you about people watching the harbour."),
    benefit: line("Рада предупреждава за движение около реката. Оттук следите се губят по-лесно.",
      "Rada warns you about movement by the river. Your trail fades faster from here."),
    price: 15_000,
  },
  tryavna: {
    refuge: line("Стаята зад часовника", "The Clocktower Room"), keeper: line("Дядо Димо Часовникаря", "Dimo the Clockmaker"),
    story: line("Димо спира часовника за един удар. Показва ти знака от Обета на гърба на старата му резба.",
      "Dimo stops the clock for one strike. He shows you the mark of the oath on the back of his oldest carving."),
    visit: line("Димо ти повери поправена резба. Знакът от Обета вече свързва вашите две истории.",
      "Dimo entrusts you with a restored carving. The oath mark now connects both of your stories."),
    benefit: line("Димо пази тишина при Обета. Ако го извършиш тук, шансът за успех е по-висок.",
      "Dimo keeps the room quiet during the oath. A ritual performed here has a greater chance of success."),
    price: 18_000,
  },
  sozopol: {
    refuge: line("Соленият склад", "The Salt Warehouse"), keeper: line("Неда Солената", "Neda of the Salt"),
    story: line("Неда те посреща пред соления склад. На вратата личат белези от три различни поколения нощни сродници.",
      "Neda meets you at the salt warehouse. Its door carries marks left by three generations of night kin."),
    visit: line("Неда освободи място в склада. Остави ти дажба за деня, когато редовният доставчик не пристигне.",
      "Neda cleared space in the warehouse and left you a ration in case the regular supplier cannot reach you."),
    benefit: line("Неда оставя резервна синтетична дажба при прекъсвания на доставката.",
      "Neda leaves an emergency synthetic ration when deliveries are interrupted."),
    price: 21_000,
  },
} as const;

export type NightSite = City | "sozopol";

export function nightHub(city: NightSite) {
  return Object.hasOwn(nightHubs, city) ? nightHubs[city as keyof typeof nightHubs] : undefined;
}

export function nightSupplyInterrupted(city: NightSite, age: number): boolean {
  const offset = [...city].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return (age + offset) % 17 === 0 || (age >= 100 && (age + offset) % 29 === 0);
}

export const vampireMilestones = {
  131: line("В семейния архив намери твой портрет без дата. Един млад сродник поиска да чуе кой си бил тогава.",
    "You find an undated portrait of yourself in the family archive. A young kin asks who you were when it was painted."),
  220: line("Сродник от първите ти години спря да отговаря. Отвори старата книга на Обета и реши кого още можеш да потърсиш.",
    "A kin from your early years stopped answering. You open the old oath book and decide whom you can still contact."),
  249: line("Нощният съвет поиска да оставиш ключ от убежището. Утре може още да си тук, но обещанията вече са за следващите.",
    "The Night Council asks you to leave a refuge key. You may still be here tomorrow, but your promises now belong to those who follow."),
  250: line("На двеста и петдесетия ти рожден ден старите светлини още горят. Обетът се променя, но никой не знае колко години му остават.",
    "The old lights are still burning on your 250th birthday. The oath changes, and nobody knows how long it has left."),
  251: line("Съветът прибра часовника, който отмерваше до 250. Тази година сама стана легенда.",
    "The Council puts away the clock that counted to 250. This year becomes a legend of its own."),
  300: line("Триста години след рождението ти сродниците донесоха три несъвпадащи разказа за теб. Остави им свой четвърти.",
    "Three hundred years after your birth, the kin bring three conflicting accounts of you. You leave them a fourth, in your own words."),
} as const;

export type NightEra = "witness" | "supply" | "kin" | "archives";

export const nightEras: Record<NightEra, { story: Text; act: Text; leave: Text; done: Text; skipped: Text }> = {
  witness: {
    story: line("Ново поколение съседи се зае да пита за теб. Доверието и тайната отново са под въпрос.",
      "A new generation of neighbours is asking about you. Trust and secrecy are at stake again."),
    act: line("Затвори нощния архив", "Seal the night archive"), leave: line("Остави архива отворен", "Leave the archive open"),
    done: line("Прибра имената от архива. Въпросите около теб утихнаха.", "You removed the names from the archive. Questions about you died down."),
    skipped: line("Запази архива отворен. Няколко листа бяха видени от непознати.", "You left the archive open. A few pages were seen by strangers."),
  },
  supply: {
    story: line("Превозвачът на дажбите се оттегля. Можеш да заделиш средства за резерв или да останеш с наличното.",
      "The ration courier is stepping down. Set aside money for an emergency reserve or keep what you have."),
    act: line("Поръчай резерв за 60 €", "Order emergency stock for €60"), leave: line("Запази парите си", "Keep your money"),
    done: line("Плати за резерв от двама доставчици. Две дажби бяха оставени на твое име.", "You pay for a reserve from two couriers. Two rations are held in your name."),
    skipped: line("Резервът остана за друг. Тази година ще разчиташ на обичайните си запаси.", "The reserve goes to someone else. Your usual stock will have to last this year."),
  },
  kin: {
    story: line("Младите сродници искат ново право на глас. Дали ще поемеш част от работата в новия им съвет?",
      "The younger kin want a voice. Will you take on some of the work in their new council?"),
    act: line("Помогни на младите сродници", "Help the younger kin"), leave: line("Остави ги да решат сами", "Let them find their own way"),
    done: line("Съветът прие помощта ти. Сродниците те потърсиха и разменихте вести.", "The council accepts your help. The kin reach out and exchange news."),
    skipped: line("Младите сродници взеха собствено решение. Част от тях потърсиха друг съвет.", "The younger kin make their own decision. Some look to a different council."),
  },
  archives: {
    story: line("Убежищата сменят стопаните си. Старите имена могат да изчезнат с тях или да останат в общия ви архив.",
      "The refuges are changing hands. Their old names could disappear or remain in your shared archive."),
    act: line("Събери историите на убежищата", "Collect the refuge stories"), leave: line("Запази тетрадката за себе си", "Keep the notebook to yourself"),
    done: line("Сродниците добавиха и свои истории. Архивът запази следите на вече изчезнали убежища.", "The kin add accounts of their own. The archive preserves the traces of refuges that no longer exist."),
    skipped: line("Запази тетрадката у себе си. Можеш да продължиш собствената си история, без да даваш имената на другите.", "You keep the notebook and can carry on your own story without sharing other people's names."),
  },
};

const eras: readonly NightEra[] = ["witness", "supply", "kin", "archives"];

export function nightEra(age: number, seed: number): NightEra {
  return eras[(Math.floor(age / 10) + (seed >>> 0)) % eras.length];
}
