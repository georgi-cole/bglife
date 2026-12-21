import type { BirthFamily } from "./birthFamily.ts";
import type { Text } from "./engine.ts";
import { lifeDraw } from "./mortality.ts";

type Story = readonly [bg: string, en: string];

const beforeBirth = {
  separated: [
    ["Родителите ми щели да се съберат след ремонта. Когато боядисали и последната стая, вече искали различни домове.", "My parents planned to move in after the renovations. By the time the last room was painted, they wanted different homes."],
    ["Разделили се, когато единият поискал да се върне в родния си град, а другият тъкмо бил намерил работа тук.", "They split when one wanted to go back to their hometown just as the other found work here."],
    ["Баба пази поканата за сватбата, която отменили. На гърба си е записала рецептата за питката.", "Gran kept the invitation to the wedding they called off. She wrote her bread recipe on the back."],
    ["Опитали да живеят заедно покрай студентските години. След дипломирането се оказало, че никой не иска живота на другия.", "They tried living together as students. After graduation, neither wanted the life the other had planned."],
    ["Разделили се, ала запазили една и съща педиатърка в телефона. За това поне били единодушни.", "They broke up but kept the same pediatrician in their phones. At least they agreed on that."],
    ["Когато дошло време да подновят наема, осъзнали, че плащат за общ дом, в който всеки живее сам.", "When the lease came up, they realized they were paying for a shared home where each lived alone."],
    ["Скарали се за спестяванията за жилище. После признали, че спорът е бил за това как изобщо си представят бъдещето.", "They argued over the money for a home. Later they admitted the argument was about what kind of future they wanted."],
    ["Пробвали да започнат начисто след едно преместване. Оказало се, че старите спорове са пристигнали преди мебелите.", "They tried a fresh start in a new place. The old arguments arrived before the furniture."],
    ["Разделили се още докато избирали името ми. Списъкът с предложения бил единственото, което дописали заедно.", "They split while choosing my name. The shortlist was the one thing they finished together."],
    ["Живели разделени почти цяла година. Когато се видели пак, си признали, че са свикнали така.", "They had lived apart for nearly a year. When they met again, they admitted they had grown used to it."],
    ["Единият искал голямо семейство, а другият се боял, че отново ще върши всичко сам. Останали родители, но се отказали да са двойка.", "One wanted a big family, and the other feared doing everything alone again. They stayed parents and stopped being a couple."],
    ["Върнали си ключовете още преди да се родя. После разменили ключ отново, този път само за да може да се взима количката.", "They returned each other's keys before I was born. Later they swapped a key again, just so either could pick up the pram."],
    ["Решили да се разделят след неуспешен опит да се грижат заедно за болен роднина. Години по-късно още си помагали за него.", "They split after a difficult spell caring for a sick relative together. Years later they still helped each other with the care."],
    ["Преместили се в различни градове и обещали да се чуват всяка вечер. Постепенно останали само разговорите за мен.", "They moved to different towns and promised to call every evening. In time the only calls left were about me."],
    ["Дълго отлагали раздялата, за да не разочароват родителите си. Накрая зарадвали всички, като поне престанали да се карат на масата.", "They put off splitting up to avoid disappointing their parents. In the end everyone was relieved they no longer argued over dinner."],
    ["Разделили се, след като различните им смени превърнали общия живот в бележки на хладилника.", "They split after working opposite shifts turned their life together into notes on the fridge."],
    ["Семействата им спорели в кой град да е сватбата. Докато решат, двамата вече били решили, че няма да има сватба.", "Their families argued about where to hold the wedding. By the time they agreed, my parents had called it off."],
    ["След няколко връщания един при друг решили, че е по-лесно да се разбират като родители от два адреса.", "After trying again several times they found it easier to get along as parents living at two addresses."],
    ["Искали различни неща от връзката си и го казали едва когато започнали да търсят по-голямо жилище.", "They wanted different things from the relationship and only said so when they began looking for a bigger flat."],
    ["Раздялата била тиха. Съседката разбрала чак когато вече нямало кой да връща чуждия чадър.", "The breakup was quiet. The neighbor only noticed when there was no one to return the borrowed umbrella."],
  ],
  apart: [
    ["Работата ги задържа в различни градове. Първият ни семеен календар е и разписание на влаковете.", "Work keeps them in different towns. Our first family calendar doubles as a train timetable."],
    ["Докато ремонтът свърши, единият живее при баба, а другият пази апартамента от майсторите.", "Until the renovation is done, one lives with Gran and the other guards the flat from the builders."],
    ["Единият е на сезонна работа и се прибира между смените. Събираме повече снимки, отколкото общи закуски.", "One works away for the season and visits between shifts. We collect more photos than breakfasts together."],
    ["Преместването се забави заради несвършен курс. Всяка почивка започва с търсене на билет.", "The move is on hold until a course is finished. Every holiday starts with a hunt for a ticket."],
    ["Докато се освободи квартирата, семейството ни има два комплекта ключове и една обща количка.", "Until the flat is ready, our family has two sets of keys and one shared pram."],
    ["Единият помага на болен роднина извън града. Другият знае в колко часа да държи телефона до леглото.", "One is caring for a sick relative out of town. The other knows when to keep the phone by the bed."],
    ["Единият работи на кораб. За пристиганията научаваме първо от календара, после от звънеца.", "One works at sea. We learn about visits first from the calendar and then from the doorbell."],
    ["В службата отложиха преместването. Куфарът отдавна стои до вратата, все едно това ще ги ускори.", "Work postponed the transfer. The suitcase has been by the door for ages, as if that might hurry them up."],
    ["Единият гледа стопанството извън града. Другият брои седмиците по бурканите, които пристигат.", "One looks after the farm out of town. The other counts the weeks by the jars that arrive."],
    ["Стаята за мен е готова на единия адрес. На другия още обсъждат къде да отиде библиотеката.", "My room is ready at one address. At the other they are still deciding where the bookcase goes."],
    ["В различни градове са заради практика. На телефона им има споделен списък с неща, които не бива да забравят за мен.", "A placement keeps them in separate towns. They share a list on their phones of things they must remember for me."],
    ["Зимата затвори пътя по-рано от очакваното. Започват да планират посещенията по прогнозата.", "Snow closed the road earlier than expected. They start planning visits around the forecast."],
    ["Докато работните смени са нощни, единият остава при роднини. Така поне някой спи по цяла нощ.", "One stays with relatives while working nights. That way at least somebody gets a full night's sleep."],
    ["След наводнението жилището още съхне. Първите ми дрешки са разпределени между две перални.", "The flat is still drying after the flood. My first clothes are divided between two washing machines."],
    ["Работят по общ план да се съберат, но чакат място в ясла. Междувременно превозват столчето от кола в кола.", "They plan to live together once a nursery place opens. Meanwhile my car seat moves between cars."],
    ["Единият е на дълъг строеж в друг град. Връща се с прах в обувките и нова приказка за багери.", "One is on a long construction job in another town and comes back with dust in their shoes and a new story about diggers."],
    ["Имат различни адреси и общ разговор всяка неделя. Започва с това колко съм пораснал и обикновено свършва с пазарски списък.", "They live at different addresses and call every Sunday. It starts with how much I've grown and usually ends with a grocery list."],
    ["Единият довършва договор зад граница. По пощата пристига картичка с дата вместо обещание.", "One is finishing a contract abroad. A postcard comes with a date instead of a promise."],
    ["Временните варианти станаха два адреса. Всеки има резервни пелени, за да не зависим от точността на автобуса.", "The temporary arrangements turned into two addresses. Both have spare nappies so we don't have to rely on the bus being on time."],
    ["Договорили се да живеят отделно по работни причини. Дори баба признава, че засега това е най-спокойната подредба.", "They agreed to live apart for work. Even Gran admits this is the calmest arrangement for now."],
  ],
  solo: [
    ["Отначало у дома има един родител и една съседка, която знае къде стоят резервните ключове.", "At first there's one parent at home and a neighbor who knows where the spare keys are."],
    ["За другия ми родител висят повече въпроси, отколкото отговори. Първите дни ги нареждат по-късно от бебешките ми дрехи.", "There are more questions than answers about my other parent. In the early days those can wait until after my clothes are sorted."],
    ["Планът за първата ми година е прост. У дома един възрастен държи всичко, а баба поема телефона.", "The plan for my first year is simple. One adult runs things at home and Gran takes the calls."],
    ["Другият ми родител не участва в първите приготовления. На снимката от изписването мястото до мен е заето от торбата с дрешките.", "My other parent isn't part of the preparations. In the hospital photo the bag of clothes occupies the space next to me."],
    ["У дома няма уговорен график с другия ми родител. Има календар с прегледите ми и номера на съседката.", "There is no visiting schedule with my other parent. There is a calendar of my checkups and the neighbor's number."],
    ["Семейството знае кой ще ме вземе от болницата и кой ще донесе супа. За останалото ще говорят, когато има какво да кажат.", "The family knows who will take me home and who will bring soup. They'll talk about the rest when there is something to tell."],
    ["В тефтера с адреси има една празна страница за другия ми родител. При мен са пъхнали листче с млякото, което трябва да купят.", "The address book has a blank page for my other parent. Mine has a note about the milk they need to buy."],
    ["Първоначално грижата е уговорена само с един родител. Роднините помагат, като се записват за пазаруване, а не за съвети.", "At first only one parent is responsible for my care. The relatives help by signing up for shopping rather than advice."],
    ["У дома просто са приели, че ще ме гледа един родител. В квартала още питат кой ще им дава по дежурство количката.", "At home everyone accepts that one parent will raise me. The neighborhood is still asking whose turn it is to help with the pram."],
    ["На родилната снимка няма втори родител. Има пълен термос и две ръце, които ме държат достатъчно здраво.", "There's no second parent in the hospital picture. There is a full flask and a pair of hands holding me quite securely."],
    ["Първите грижи поема родителят, с когото ще живея. Като стане трудно, се звъни на човека с най-близкия ключ, не с най-дългия съвет.", "The parent I'll live with handles the early care. When things get hard we call the person with the nearest key, not the longest advice."],
    ["За другия родител няма постоянен контакт. За мен вече има име на кутията за писма и някой, който проверява дали съм се отвил.", "There's no regular contact with my other parent. My name is already on the mailbox, and someone checks whether I've kicked off the blankets."],
    ["Сметките, посещенията и нощното хранене засега минават през един и същ човек. Семейството решава да помага с онова, което действително отнема време.", "Bills, appointments and night feeds all go through one person for now. The family decides to help with the things that actually take time."],
    ["Първите дни не чакат потвърждение от никого. Бебешката вана вече заема половината кухня.", "The first days wait for no one's confirmation. The baby bath already takes up half the kitchen."],
    ["Другият родител живее извън всекидневието ни. Това се усеща най-много, когато трябва едновременно да се носят торбите и количката.", "My other parent is absent from everyday life. It shows most when the shopping and the pram have to be carried at once."],
    ["У дома сме двама, а когато съседката донесе топла баница, за известно време ставаме трима.", "There are two of us at home, and for a little while three whenever the neighbor brings over a hot banitsa."],
    ["В началото няма съвместна грижа. Родителят ми намира старото кошче от тавана и пита приятели какво изобщо е нужно.", "Care isn't shared at the start. My parent finds the old carrycot in the attic and asks friends what we really need."],
    ["Има много обяснения, които ще разбера по-късно. В първия ден най-важното е кой ще стопли стаята.", "There are answers I'll understand later. On day one the main thing is who will warm the room."],
    ["Не е ясно дали ще се чуваме с другия родител. За първия ми празник все пак слагат телефон на високоговорител, ако някой се обади.", "No one knows whether my other parent will keep in touch. For my first celebration they keep a phone on speaker in case anyone calls."],
    ["Покрай мен един родител взима отпуск, а приятелите донасят обяд. От дума на дума си правят дежурства чак до пролетта.", "One parent takes leave to care for me and friends bring lunch. Before long they've made a rota that lasts until spring."],
  ],
} satisfies Record<string, readonly Story[]>;

const breakups: readonly Story[] = [
  ["Опитали да запазят връзката от разстояние, но накрая прекарвали повече време в път, отколкото заедно.", "They tried long distance, but ended up spending more time traveling than together."],
  ["При разговор за общо жилище станало ясно, че единият иска да остане, а другият вече планира да замине.", "When they discussed moving in, it became clear that one wanted to stay and the other was already planning to leave."],
  ["Грижите за близки ги държали на различни места. Спрели да си обещават, че следващият месец ще е по-лесно.", "Care for relatives kept them in different places. They stopped promising that next month would be easier."],
  ["Една скрита сметка се оказала по-голям проблем от самите пари. След нея доверието така и не се върнало.", "A hidden bill turned out to be a bigger problem than the money. Trust never quite came back."],
  ["Единият искал деца някой ден, другият не. За първи път го казали направо.", "One wanted children someday and the other didn't. For the first time, they said it plainly."],
  ["Най-после признали, че си говорят по-лесно като приятели. Решили да си дадат шанс точно за това.", "They admitted they talked more easily as friends and decided to give that a chance."],
  ["Връзката се държала на редки уикенди. Когато и те започнали да пропадат, двамата си казали истината.", "The relationship depended on rare weekends together. When those started to fall through as well, they were honest with each other."],
  ["Спорът за едно преместване извадил наяве колко често все един и същ човек прави компромиса.", "An argument over moving made it clear how often the same person was the one to compromise."],
  ["Направили последен опит с уговорка да говорят спокойно. Този път разговорът бил спокоен, но решението останало раздяла.", "They tried once more, agreeing to talk calmly. This time the conversation was calm, but they still decided to split."],
  ["Спрели да кроят общи планове много преди да върнат ключовете.", "They stopped making plans together long before returning the keys."],
  ["Когато един от тях поискал да прекара празниците отделно, другият усетил повече облекчение, отколкото изненада.", "When one wanted to spend the holidays apart, the other felt more relieved than surprised."],
  ["Различните смени помогнали да отлагат разговора, но не и да се разберат какво искат.", "Working different shifts helped them postpone the conversation, but not agree on what they wanted."],
  ["Всяко връщане един при друг започвало добре. Накрая решили да повярват и на това как завършва.", "Each reunion began well. In the end they decided to pay attention to how it ended, too."],
  ["Подготвяли голямо тържество и забелязали, че се радват повече на гостите, отколкото на общото бъдеще.", "While planning a big party they noticed they were more excited about the guests than their future together."],
  ["След години заедно двамата искали различен ритъм. Успели да се разберат поне кой взима грамофона.", "After years together they wanted a different pace of life. At least they could agree on who kept the record player."],
  ["Единият се връщал у дома само за да спи. Когато го попитали дали иска да промени нещо, отговорът вече бил ясен.", "One came home only to sleep. When asked whether they wanted things to change, the answer was already clear."],
  ["Първият свободен уикенд от месеци им показал, че и без работа и бързане предпочитат да са поотделно.", "Their first free weekend in months showed them they preferred being apart even without work getting in the way."],
  ["Решили да спрат с обещанията за след ваканцията. Още преди да върнат куфарите, вече имали отделни планове.", "They stopped making promises about after the holiday. By the time the suitcases were put away, they had separate plans."],
  ["В един момент попитали приятелите си за съвет. Най-трудно било да признаят, че и двамата вече знаят отговора.", "They asked their friends for advice. The hardest part was admitting they both already knew the answer."],
  ["До последно излизали на същото място, където се запознали. Един ден си поръчали отделни сметки и поговорили честно.", "They kept going to the place they first met. One day they asked for separate bills and spoke honestly."],
];

const divorces: readonly Story[] = [
  ["След години на отделни адреси решили да уредят документите. Делили мебелите по-лесно от първия път, когато ги купували.", "After years at separate addresses they decided to settle the paperwork. Dividing the furniture was easier than buying it had been."],
  ["Пробвали семейна консултация. Тя им помогнала да се разберат как да се разделят, макар да не ги събрала отново.", "They tried couples counseling. It helped them agree on how to separate, even though it didn't bring them back together."],
  ["Започнали с временно преместване след поредния спор за парите. Накрая и двамата поискали споразумение.", "They began with a temporary move after another argument over money. Eventually both asked for an agreement."],
  ["Единият искал да се върне в родния град. След дълги опити да живеят на две места решили да приключат брака.", "One wanted to return to their hometown. After trying to live in two places, they decided to end the marriage."],
  ["Обсъждали ремонта с месеци, преди да кажат на глас, че вече не искат да правят дом заедно.", "They discussed the renovation for months before saying aloud that they no longer wanted to make a home together."],
  ["Години си водили сметка кой какво е отстъпил. При развода си казали, че повече няма да броят.", "For years they kept score of who gave way. During the divorce they agreed to stop counting."],
  ["Една дълга командировка станала проба за отделен живот. Когато свършила, предпочели да запазят тази подредба.", "A long assignment away became a trial of separate lives. When it finished, they preferred to keep that arrangement."],
  ["Уредили общия заем първо. Оказало се, че подписите пред банката са по-спокойни от последните разговори вкъщи.", "They sorted out the joint loan first. Signing at the bank turned out to be calmer than their last conversations at home."],
  ["Дълго се опитвали да върнат онова, което помнели от началото. Накрая се споразумели за това, което имат сега.", "They tried for a long time to recover what they remembered from the beginning. In the end they made an agreement about what they had now."],
  ["Разделили домакинството за проба. Когато след половин година никой не предложил да се съберат, подали молба.", "They split their household on a trial basis. When neither suggested getting back together after six months, they filed."],
  ["Сприятелили се отново едва след като спрели да се опитват да останат съпрузи.", "They only became friends again after they stopped trying to stay married."],
  ["При едно гостуване роднините забелязали, че двамата разказват бъдещето си поотделно. Скоро и те го признали.", "During a visit the relatives noticed that each described a future without the other. Soon they admitted it themselves."],
  ["Не стигнали до общо решение за мястото, където искат да остареят. Все пак стигнали до общо решение за развода.", "They couldn't agree on where to grow old. They did manage to agree on a divorce."],
  ["Бележките за разходите останали на вратата, а разговорите се преместили при медиатор. Там стигнали до споразумение.", "The expense notes stayed on the door, but the conversations moved to a mediator. That's where they reached an agreement."],
  ["Спорът за доверие се повтарял всеки път, когато правели нов план. Накрая решили да престанат да чертаят общи планове.", "The same argument about trust returned whenever they made a new plan. In the end they stopped making plans together."],
  ["Вечеряли заедно от навик. След дни на отделни маси си признали, че така и двамата си отдъхват.", "They ate together out of habit. After days at separate tables they admitted both felt relieved."],
  ["Докато уреждали кой ще полива цветята, се оказало, че могат да си помагат и без да делят един адрес.", "While working out who would water the plants, they realized they could help each other without sharing an address."],
  ["И двамата отдавна криели колко са нещастни, за да пазят другия. Първият откровен разговор ги довел до раздяла по взаимно съгласие.", "Both had long hidden how unhappy they were to spare the other. Their first honest conversation led to a separation by mutual agreement."],
  ["Пак прегледали старите си уговорки за пари и време. Вместо ново обещание този път записали срок за изнасяне.", "They went over their old agreements about money and time. Instead of another promise, this time they wrote down a moving date."],
  ["Общият им живот отдавна се свеждал до административни задачи. Разводът бил последната, която довършили заедно.", "Their life together had long been reduced to paperwork. The divorce was the last task they completed together."],
];

function pick(pool: readonly Story[], seed: number, age: number, stream: number): Text {
  const [bg, en] = pool[Math.floor(lifeDraw(seed, age, stream) * pool.length)];
  return { bg, en };
}

export function birthHouseholdStory(family: BirthFamily, seed: number): Text | undefined {
  if (family.upbringing !== "mother" && family.upbringing !== "father") return;
  const bothKnown = ["mother", "father"].every(role => family.relatives.some(relative => relative.role === role));
  if (!bothKnown) return pick(beforeBirth.solo, seed, 0, 0xa57f2849);
  const draw = lifeDraw(seed, 0, 0x8bc4eaa7);
  if (family.upbringing === "mother" && draw < .045) return {
    bg: "Баща ми идва да ме вижда всеки четвъртък, когато законната му съпруга е на фризьор. Майка ми е престанала да се чуди какво правят, ако салонът е в отпуск.",
    en: "My father visits every Thursday, while his wife is at the hairdresser's. My mother has stopped wondering what happens when the salon is closed.",
  };
  return pick(draw < .7 ? beforeBirth.separated : beforeBirth.apart, seed, 0, 0x429e6f4a);
}

export function breakupStory(seed: number, age: number, married: boolean): Text {
  return pick(married ? divorces : breakups, seed, age, 0x4ab7f63b);
}
