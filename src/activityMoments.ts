import { cityPlaces } from "./cityLife.ts";
import type { Memory, Text } from "./engine.ts";
import { getContentModule } from "./content/modules.ts";
import { regionalLife } from "./regionalLife.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

// These are possible in-game memories. Named works are not tied to an airing schedule.
const moments: Readonly<Record<string, readonly Text[]>> = {
  takeaway: [
    t("Поръчахме дюнери{with} и си пуснахме „Ергенът“. От дивана и двамата бяхме големи разбирачи.", "We ordered döners{with} and put on The Bachelor. From the couch, we were both experts."),
    t("Пуснахме си „Ергенът: Любов в рая“{with} и спорихме за двойките, докато вечерята изстина.", "We watched The Bachelor: Love in Paradise{with} and debated the couples until dinner went cold."),
    t("Вечеряхме{with} пред „Вяра, надежда, любов“. Обещахме си един епизод и пуснахме втори.", "We ate dinner{with} while watching Faith, Hope, Love. We said one episode and started a second."),
    t("Пуснахме си „Под прикритие“{with} и чакахме поръчката, без да станем от дивана.", "We put on Undercover{with} and waited for the takeaway without leaving the couch."),
    t("Гледах „Игри на волята“{with} над кутия пица. Лесно е да даваш тактически съвети от дивана.", "I watched Games of Will{with} over a box of pizza. Tactical advice comes easily from a sofa."),
  ],
  cinema: [
    t("Гледах „Гунди – Легенда за любовта“{with}. На излизане още говорехме за филма.", "I watched Gundi: Legend of Love{with}. We were still talking about the film on the way out."),
    t("Взех билет за български филм{with}. На финала залата остана тиха, докато тръгнаха надписите.", "I got a ticket to a Bulgarian film{with}. The room stayed quiet until the credits rolled."),
    t("Гледах прожекция на „Вчера“{with}. Историята за училището ни върна към наши случки.", "I saw a screening of Yesterday{with}. The school story brought back stories of our own."),
  ],
  theatre: [
    t("Гледах постановка по „Опит за летене“. После ми се прииска пак да чета Радичков.", "I saw a staging of An Attempt to Fly and wanted to read Radichkov again afterwards."),
    t("На „Балкански синдром“ се засмях малко по-силно, отколкото смятах.", "I laughed a bit louder than I meant to at Balkan Syndrome."),
  ],
  concert: [
    t("Слушах Любо Киров на живо{with}. Последния припев го довърши публиката.", "I heard Lyubo Kirov live{with}. The audience finished the last chorus."),
    t("Отидох на концерт на „Молец“{with}. На тръгване си запазих една песен за пътя.", "I went to a Molec concert{with} and saved a song for the ride home."),
    t("Слушах джаз на живо{with}. Останахме и за последното парче.", "I heard some live jazz{with}. We stayed for the last number."),
  ],
  "conversation.music": [
    t("Размених си препоръки{with}. Запазих си епизод на „Говори ѝнтернет“ за път.", "I swapped recommendations{with} and saved an episode of Govori Internet for the road."),
    t("Обсъдих епизод от Ratio Podcast{with}. Накрая си изпратихме още два линка.", "I discussed an episode of Ratio Podcast{with}. By the end we had sent each other two more links."),
    t("Поговорих{with} за „Игри на волята“. Никой от нас нямаше да избере същата стратегия.", "I talked about Games of Will{with}. Neither of us would have picked the same strategy."),
  ],
  gaming: [
    t("Играх онлайн белот{with}. До третата ръка всеки вече обясняваше как се играе правилно.", "I played Bulgarian belote online{with}. By the third hand everyone was explaining the proper way to play."),
    t("Пуснахме онлайн мач{with}. Някой от отбора поиска пауза за вечеря точно когато започнахме да печелим.", "I played an online match{with}. Someone asked for a dinner break just as we started winning."),
  ],
  coffee: [
    t("Пих кафе{with} и си взех топла баница със сирене. Поприказвахме и след като кафето изстина.", "I had coffee{with} and got a warm cheese banitsa. We kept talking after the coffee went cold."),
    t("Закусих{with} с баница и айрян. За следващата среща си харесахме друга пекарна.", "I had banitsa and ayran for breakfast{with}. We picked another bakery for next time."),
  ],
  "fun.dinner": [
    t("Поръчах бавно печено агнешко с булгур. Записах си какво сложиха към него, за да го пробвам у дома.", "I ordered slow-roasted lamb with bulgur and made a note of the side so I could try it at home."),
    t("Опитах ресторантска версия на пататник. Спорът дали е по-хубав с джоджен остана за друг път.", "I tried a restaurant take on patatnik, the potato dish. The debate about mint can wait for another day."),
    t("Взех си лозови сарми и домашно кисело мляко. Не остана нищо за опаковане.", "I ordered stuffed vine leaves and homemade yoghurt. There was nothing left to take home."),
  ],
  "fun.bar": [
    t("Взех си крафт бира от българска пивоварна. Обсъждахме етикета почти колкото вкуса.", "I tried a craft beer from a Bulgarian brewery. We discussed the label almost as much as the taste."),
    t("Поръчах лимонада с бъз. На съседната маса играеха табла и брояха кой черпи следващия път.", "I ordered an elderflower lemonade. At the next table, they played backgammon to decide who would treat everyone next time."),
  ],
  "fun.club": [
    t("Диджеят смеси хаус с български фолклорен семпъл. Реших да остана за още едно парче.", "The DJ mixed house with a Bulgarian folk sample. I decided to stay for one more track."),
    t("Попаднах на вечер с български поп хитове от 2000-те. Някои още ги знаех наизуст.", "I ended up at a night of Bulgarian pop from the 2000s. I still knew some of the songs by heart."),
  ],
  "holidays.picnic": [
    t("Взехме питка, лютеница и шарена сол за пикника. Първо изчезна питката.", "We brought bread, lyutenitsa and Bulgarian herb salt to the picnic. The bread disappeared first."),
    t("Напълних термоса с домашен айрян. На одеялото имаше и череши, които се оказаха най-добрата идея.", "I filled a flask with homemade ayran. The cherries on the picnic blanket turned out to be the best idea."),
  ],
  "holidays.weekend": [
    t("Намерих къща за гости с двор, а стопаните оставиха домашни мекици за закуска.", "I found a guesthouse with a courtyard. The hosts left homemade mekitsi for breakfast."),
    t("Сутринта в къщата за гости имаше топла питка и буркан сладко от смокини.", "There was warm bread and a jar of fig jam at the guesthouse in the morning."),
  ],
  "holidays.local": [
    t("Влязох в малък етнографски музей и на излизане си взех картичка от града.", "I stopped at a small ethnographic museum and took a town postcard home."),
    t("Спрях на пазара в града, в който се разхождах. Прибрах се с домашен мед и идея за следващия маршрут.", "I stopped at the market in the town I visited and came home with local honey and an idea for the next trip."),
  ],
  "holidays.abroad": [
    t("От пътуването донесох магнит за хладилника и снимка на менюто, в което открих нещо като нашата баница.", "I brought back a fridge magnet and a photo of the menu where I found something like Bulgarian banitsa."),
    t("Отворих снимките от пътуването още по пътя към вкъщи. Половината бяха на улични табели и пекарни.", "I opened my travel photos on the way home. Half were street signs and bakeries."),
  ],
  "gym.walk": [
    t("Разходих се в района около „{place}“. По обратния път минах през пекарната.", "I went for a walk near {place} and passed the bakery on the way home."),
    t("Излязох на обиколка край „{place}“. Хареса ми колко е спокойно сутринта.", "I took a loop near {place}. I liked how quiet it was in the morning."),
  ],
  "gym.run": [
    t("На бягането си пуснах Ratio Podcast. Епизодът свърши точно с последната обиколка.", "I put on Ratio Podcast for my run. The episode finished on my last lap."),
    t("Тичах в района около „{place}“. Накрая успях да не спирам на баира.", "I ran near {place}. This time I managed not to stop on the hill."),
  ],
  "gym.weights": [
    t("В кварталната зала си записах сериите в тефтер. Накрая ми показаха как да си наглася лежанката.", "I logged my sets in a notebook at the neighbourhood gym. Someone showed me how to set up the bench."),
    t("Направих последната серия на българския плейлист на залата. Записах си килограмите за следващия път.", "I finished my last set to the gym's Bulgarian playlist and wrote down the weights for next time."),
  ],
  "gym.hiit": [
    t("На интервалите треньорът все викаше „айде, още малко“. От последното „малко“ мина цяла минута.", "During intervals the coach kept calling 'come on, a little more.' The last little bit lasted a whole minute."),
    t("Съседът ми по постелка водеше със секунди. След тренировката сравнихме пулса, а не резултата.", "My neighbour on the mat was ahead by seconds. After the workout we compared our pulse, not our scores."),
  ],
  "gym.crossfit": [
    t("Тренирах с хора от квартала. След финала някой донесе айрян и най-после спряхме да броим повторения.", "I trained with people from the neighbourhood. Afterwards someone brought ayran and we finally stopped counting reps."),
    t("Последното предизвикателство беше със скачане на въже. За секунди се върнах в училищния двор.", "The last challenge was skipping rope. For a moment I was back in the schoolyard."),
  ],
  "fun.practice-music": [
    t("Опитах да изсвиря „Хубава си, моя горо“ без да гледам нотите. Втория път се получи.", "I tried playing Fair Is My Forest without looking at the notes. The second try went better."),
    t("Упражнявах ритъма на ръченица. Първо го плясках с ръце, после се върнах към инструмента.", "I practised a rachenitsa rhythm. I clapped it first, then went back to my instrument."),
  ],
  "fun.drawing": [
    t("Нарисувах покривите и улиците около „{place}“ по памет. Накрая добавих куче, което не беше там.", "I drew the roofs and streets around {place} from memory. At the end I added a dog that wasn't there."),
    t("Пробвах да измисля шарка като на стара българска престилка. Получи ми се само средната ивица.", "I tried designing a pattern like one on an old Bulgarian apron. I only got the middle stripe right."),
  ],
  "fun.child-play": [
    t("Играх на народна топка. Оказа се, че всички знаем различни правила.", "I played Bulgarian dodgeball. It turned out everyone knew different rules."),
    t("Чертахме дама с тебешир пред блока, докато не свърши и последното парче.", "We drew hopscotch outside the block until the last piece of chalk was gone."),
  ],
  "fun.digital-project": [
    t("Сглобих кратко видео със снимки от „{place}“. Най-много време ми отне да избера музиката.", "I made a short video with photos from {place}. The soundtrack took the longest."),
    t("Направих малка карта на квартала за проекта. Добавих пекарната, която всеки използва вместо ориентир.", "I made a little neighbourhood map for my project, including the bakery everyone uses as a landmark."),
  ],
  "fun.language-exchange": [
    t("Обясних какво е „айляк“. После опитахме да го преведем, без да използваме думата „релакс“.", "I explained the Bulgarian idea of aylyak. Then we tried to translate it without using the word 'relax'."),
    t("Показах как се произнася „чушка“. След третия опит вече си говорехме за рецепти.", "I showed how to pronounce the Bulgarian word for pepper. By the third attempt we were talking about recipes."),
  ],
  "fun.escape-room": [
    t("В една ескейп стая в София разчетохме последната подсказка по старо разписание на трамваите.", "In a Sofia escape room, we worked out the final clue from an old tram timetable."),
    t("Изходът се оказа скрит зад шкаф с буркани. От всичко в стаята точно там никой не погледна първо.", "The exit was hidden behind a cupboard of jars. It was the one place nobody thought to check first."),
  ],
  "fun.mall": [
    t("Отидох до мола за една блуза. Намерих я, чак след като се върнах в първия магазин.", "I went to the mall for one top. I finally found it when I went back to the first shop."),
    t("Харесах си дреха на българска марка. Накрая премерих два цвята и си тръгнах с първия.", "I found something from a Bulgarian label. I tried two colours and left with the first one."),
  ],
  bedtime: [
    t("Четох „Патиланско царство“{with}. Решихме сами какво ще стане на другата сутрин.", "I read Patilan Kingdom{with}. We made up what would happen the next morning."),
    t("Преди лягане прочетох „Ян Бибиян“{with}. Преместихме отметката чак на следващата глава.", "I read Yan Bibiyan{with} before bed. We moved the bookmark all the way to the next chapter."),
  ],
  "board-game": [
    t("Играх „Не се сърди, човече“{with}. Едно пулче се върна в началото точно преди финала.", "I played Ludo{with}. One piece went back to the start just before the finish."),
    t("Извадих таблата{with}. Вторият мач се оказа доста по-оспорван от първия.", "I got the backgammon board out{with}. The second game was much closer than the first."),
  ],
  park: [
    t("Минах{with} край {place}. Спряхме да гледаме как гълъбите си делят трохите.",
      "I passed {place}{with}. We stopped to watch the pigeons divide up the crumbs."),
    t("Носехме балончета{with}. Едно прелетя чак до съседната пейка и събра публика.",
      "We brought bubbles{with}. One flew all the way to the next bench and drew an audience."),
  ],
  skate: [
    t("Карахме{with} край {place}. На връщане само единият помнеше откъде минава прекият път.",
      "We rode near {place}{with}. On the way home, only one of us remembered the shortcut."),
    t("Спряхме{with} да вдигнем седалката на колелото. Остана и време за една последна обиколка.",
      "We stopped to raise the saddle{with}. There was still time for one last lap."),
  ],
  "family-recipe": [
    t("Записах рецептата{with} за {food}. Най-трудно беше да разбера колко точно значи „щипка“.",
      "I wrote down the recipe for {food}{with}. The hard part was finding out how much a pinch really is."),
    t("Отбелязах{with} от коя сергия да взема продуктите. Съседите правят същата рецепта с една подправка повече.",
      "We noted which stall to buy the ingredients from. The neighbours make the same recipe with one extra spice."),
  ],
  "family-album": [
    t("В албума{with} намерихме снимка от {festival}. На гърба пишеше коя година е, но никой не помнеше фотографа.",
      "We found a photograph from {festival}{with}. The year was on the back, but nobody remembered who took it."),
    t("Гледахме една снимка{with} и спорихме по витрините къде е била направена.",
      "We studied a photograph{with} and tried to place it by the shop windows."),
  ],
  "hospital.gp": [
    t("Чух се с личния лекар и си отбелязах кога е най-удобно да мина на преглед.",
      "I spoke with my GP and wrote down a good time to come in."),
    t("Добавих въпросите си в бележка, за да ги имам подръка на следващия преглед.",
      "I put my questions in a note so I would have them at the next appointment."),
  ],
  "hospital.therapy": [
    t("На срещата говорихме как си почивам след тежък ден. Записах какво вече ми помага.",
      "We talked about how I wind down after a hard day. I wrote down what already helps me."),
    t("Разказах за предстоящ разговор, който все отлагам. Упражнихме как мога да го започна.",
      "I brought up a conversation I keep putting off. We practised a way to start it."),
  ],
  "aesthetics.massage": [
    t("Избрах по-тиха стая и си оставих време за чай след сеанса.", "I chose a quieter room and left time for tea afterwards."),
    t("Излязох от студиото пеша и направих обиколка край {place}.", "I walked out of the studio and took a loop near {place}."),
  ],
  "aesthetics.barber": [
    t("Показах стара снимка, а бръснарят предложи по-къс вариант за лятото.", "I showed an old photograph, and the barber suggested a shorter version for summer."),
    t("Оставих малко повече дължина отгоре. Бръснарят ми показа как да я пригладя набързо.", "I left a little more length on top. The barber showed me how to tidy it quickly."),
  ],
  "gift.book": [
    t("Избрах книга от български автор{for}. Пъхнах картичка от книжарницата между страниците.", "I chose a book by a Bulgarian author{for} and tucked a card from the bookshop between the pages."),
    t("Намерих точното заглавие{for} при щанда с българска литература. Опаковаха го в крафт хартия.", "I found just the right title{for} at the Bulgarian fiction table. They wrapped it in kraft paper."),
  ],
  "family-time": [
    t("Прекарах време{with}. Извадихме стария албум и спорихме от коя година е една снимка от морето.", "I spent time{with}. We got out an old album and argued about the year of a seaside photo."),
    t("Поговорих{with} над домашна баница. Рецептата пак беше „на око“, както винаги.", "I talked over homemade banitsa{with}. The recipe was a little of this and a little of that, as usual."),
  ],
  "family.time-together": [
    t("Споделихме една порция мекици и си поговорихме на спокойствие. Последната я разделихме на око.", "We shared a plate of mekitsi and had a quiet talk. We split the last one by eye."),
    t("Спряхме за кафе близо до „{place}“. После останахме още малко само заради разговора.", "We stopped for coffee near {place} and stayed a little longer for the conversation."),
    t("Направихте си вечер за двама. Общият ви плейлист започна с нежна песен и завърши с три хора, защото и двамата „само добавихте едно парче“.",
      "You made an evening for two. Your shared playlist started out gentle and ended with three folk dances because you both “only added one track.”"),
    t("Разходихте се без план и завихте за сладолед. Стигнахте до вкъщи чак след като си намерихте причина да минете за още един.",
      "You went walking without a plan and stopped for ice cream. You didn't make it home until you'd found a reason to go back for a second one."),
    t("Уговорихте се да не говорите за работа по време на вечеря. След десет минути вече обсъждахте кой е пръв нарушил уговорката. Все пак останахте до десерта.",
      "You agreed not to talk shop over dinner. Within ten minutes you were debating who'd broken the agreement first. You stayed for dessert anyway."),
  ],
  playground: [
    t("Излязох на площадката{with}. Прекосихме целия пясъчник по мост от клечки.", "I went to the playground{with}. We crossed the whole sandbox on a bridge made of sticks."),
    t("Отидох до площадката пред блока{with}. Преди да си тръгнем, начертахме едно последно поле за дама.", "I visited the playground by the block{with}. Before leaving we drew one last hopscotch grid."),
  ],
  basketball: [
    t("Играх баскетбол{with} на площадката до блока. За последния кош всички искаха видеоповторение.", "I played basketball{with} on the court by the block. Everyone wanted a video replay of the last basket."),
    t("Събрахме се за баскетбол{with} в училищния двор. Играта свърши чак когато спря да се вижда таблото.", "We played basketball{with} in the schoolyard until it was too dark to see the backboard."),
  ],
  "aesthetics.hair": [
    t("Отидох при кварталния фризьор със снимка в телефона. Излязох с по-лек бретон и записан следващ час.", "I took a reference photo to the neighbourhood salon and left with a lighter fringe and another appointment."),
    t("Подстригах се в квартала. Докато чаках, салонът обсъждаше вчерашния епизод на „Игри на волята“.", "I got a haircut locally. While I waited, the salon was discussing the previous episode of Games of Will."),
  ],
  "aesthetics.nails": [
    t("Пробвах лак в цвета на розов локум. На дневна светлина се оказа по-нежен, отколкото в салона.", "I tried nail polish the colour of rose Turkish delight. In daylight it turned out softer than it looked at the salon."),
    t("Избрах тънка шарка, вдъхновена от шевица. После снимах ноктите на светло до прозореца.", "I picked a fine design inspired by Bulgarian embroidery and photographed my nails by the window."),
  ],
  "family.tinder": [
    t("В Tinder и двамата написахте „без драми“. След половин час спор за мястото на първата среща избрахте кафето по средата. Още там си уговорихте втора.",
      "You both put “no drama” in your Tinder bios. After half an hour of arguing over where to meet, you picked a café halfway between you. By the end you had a second date lined up."),
    t("Първото съобщение беше снимка на дюнер. Оказа се, че и двамата сте писали на едно и също място за доставка. Отидохте да ядете там на живо.",
      "The first message was a photo of a döner. It turned out you'd both been messaging the same takeaway. You went there to eat in person."),
    t("И двамата дойдохте с по пет минути закъснение и с оправдание за трафика. По-късно разбрахте, че и двамата сте дошли пеша. Уговорихте се да повторите, без оправдания.",
      "You both arrived five minutes late and blamed traffic. Later you found out you'd both walked. You made plans to meet again, without the excuses."),
    t("Срещнахте се за кафе и разговорът потръгна от първата минута. Решихте да се видите пак през уикенда.",
      "You met for coffee and the conversation flowed right away. You agreed to see each other again at the weekend."),
  ],
  "family.dating-service": [
    t("От агенцията обещаха човек с твоето чувство за хумор. И двамата отворихте менюто, погледнахте цените и поръчахте едно шопско за двама. После си записахте час за втора среща.",
      "The agency promised someone with your sense of humour. You both opened the menu, saw the prices and ordered one shopska salad to share. Then you set a time for a second date."),
    t("Агенцията ви събра заради обща любов към планината. На първата среща се оказа, че и двамата обичате най-много боба в хижата. Уговорихте се за поход, с обяд по средата.",
      "The agency paired you up over a shared love of hiking. On the first date you discovered you both liked the mountain hut's bean soup best. You planned a hike with lunch halfway."),
    t("Получихте по една картичка с три въпроса за срещата. Прескочихте и трите и си говорихте до затваряне.",
      "You each got a card with three questions for the date. You skipped all three and talked until closing."),
    t("Срещата мина приятно. Намерихте повече общи неща, отколкото очаквахте, и се разбрахте да се видите пак.",
      "The date went well. You found more in common than you'd expected and agreed to meet again."),
  ],
  "family.date-eli": [
    t("Ели каза, че ще дойде само за едно кафе. Поръчахте по второ и си уговорихте още една среща, преди да са изстинали и двете.",
      "Eli said she'd come for just one coffee. You each ordered a second and made plans to meet again before either had gone cold."),
    t("Ели донесе снимка от времето, когато се познавахте като деца. Още спорите кой е правил първата физиономия. За следващата среща тя обеща да донесе доказателството.",
      "Eli brought a childhood photo. You still disagree about who pulled a face first. She promised to bring the evidence on your next date."),
    t("На тръгване Ели те попита дали ще я поканиш пак, или този път тя трябва да го уреди. Разбрахте се за събота още на вратата.",
      "As you were leaving, Eli asked if you'd invite her out again or whether she had to arrange it herself. You booked Saturday in the doorway."),
  ],
  "family.commit": [
    t("Решихте, че сте двойка. Първият ви общ ангажимент беше да обясните на двама приятели, че не сте „просто да се видите набързо“ от три месеца.",
      "You decided you were a couple. Your first joint commitment was explaining to two friends that three months of “just a quick catch-up” had become something more."),
    t("Уговорихте се да сте заедно. Семейният чат разбра от една снимка на две четки за зъби. Някой вече пита за сватба, а вие още избирате чаша за четките.",
      "You made it official. The family group chat found out from a photo of two toothbrushes. Someone's already asking about a wedding and you're still picking a toothbrush holder."),
    t("Решихте, че вече сте двойка. Направихте общ календар, но първото събитие в него е „Не си правим никакви планове в неделя“.",
      "You decided to become a couple. You made a shared calendar and the first entry was “Absolutely no plans on Sunday.”"),
    t("Казахте си какво искате и решихте да продължите като двойка. Оставихте си вечерта само за вас.",
      "You talked about what you wanted and decided to make it official. You kept the evening for yourselves."),
  ],
  "family.engage": [
    t("Предложението мина чудесно, въпреки че кутията се отвори наопаки. И двамата първо казахте „Да“, после проверихте под масата за пръстена.",
      "The proposal went beautifully even though the box opened upside down. You both said yes, then checked under the table for the ring."),
    t("Сгодихте се на разходка. Първи ви честити човек от пейката, който много държеше да уточни, че е чул само края.",
      "You got engaged during a walk. The first congratulations came from someone on a bench who insisted they'd only heard the end."),
    t("Сгодихте се и решихте да кажете първо на най-близките. До вечерта леля вече проверяваше на кои дати е свободен ресторантът.",
      "You got engaged and decided to tell only the people closest to you. By evening your aunt was checking which dates the restaurant had free."),
    t("Предложението беше само между вас. Казахте си „Да“ и се прибрахте да празнувате на спокойствие.",
      "The proposal was just between you. You said yes and went home to celebrate quietly."),
  ],
  "family.marry": [
    t("Подписахте и си разменихте обещанията. Когато заигра първото хоро, всички забравиха къде трябва да седят. На снимките най-добре излезе човекът, който носеше тортата.",
      "You signed the papers and exchanged vows. At the first folk dance nobody remembered where they were meant to sit. The best photo was of the person carrying the cake."),
    t("Оженихте се пред най-близките си. Дъждът изчака точно до общата снимка и после събра цялата сватба под една тента. Там започна истинското веселие.",
      "You got married in front of the people closest to you. The rain held off until the group photo, then squeezed the whole wedding under one awning. That's where the real party started."),
    t("На сватбата някой поиска „Бяла роза“ за трети път. Този път и двамата играхте хорото, защото пак бяхте загубили баса кой пръв ще поиска песента.",
      "Someone asked for White Rose for the third time at your wedding. You both joined the dance, having lost the bet on who would request it first."),
    t("Подписахте в тесен кръг. После останахте на вечеря с близките, които ви бяха видели още на първата ви среща.",
      "You married in a small ceremony, then stayed for dinner with the people who'd known you as a couple since your first date."),
  ],
  "hold-hands": [
    t("Хванахме се за ръце{with} на пешеходната пътека. От другата страна никой не бързаше да пусне.",
      "We held hands{with} crossing the street. On the other side neither of us was in a hurry to let go."),
    t("Излязох{with} за пет минути. Върнахме се след час, защото и двамата предлагахме „само още една пряка“.",
      "I went out{with} for five minutes. We came back an hour later after both suggesting “just one more block.”"),
    t("Хванахме се за ръце{with}, когато заваля. За чадъра не остана свободна ръка, но и двамата се разсмяхме.",
      "We held hands{with} when it started raining. Neither of us had a spare hand for the umbrella, but we both laughed."),
  ],
  "first-kiss": [
    t("Първата ми целувка{with} беше на спирката. Качихме се на следващия автобус, защото този пред нас, естествено, го изпуснахме.",
      "My first kiss{with} was at the bus stop. We caught the next bus because we'd obviously let the one in front of us go."),
    t("Целунах се{with} накрая на вечерта. Дотогава два пъти си бяхме казали „Лека нощ“ и нито веднъж не си бяхме тръгнали.",
      "I kissed{with} at the end of the evening. We'd already said goodnight twice without either of us leaving."),
    t("Първата целувка{with} дойде в тишината след една несполучлива шега. Като се засмяхме после, шегата най-после си свърши работата.",
      "The first kiss{with} came in the silence after a bad joke. When we laughed afterwards, the joke finally did its job."),
  ],
  "kiss": [
    t("Спряхме в стълбището за една бърза целувка{with}. Лампата угасна. Съседът отгоре реши, че таймерът пак се е развалил.",
      "We stopped on the stairs for a quick kiss{with}. The light went out. The neighbour upstairs assumed the timer was broken again."),
    t("Целунах се{with} в кухнята, докато чакахме чайникът да кипне. Оттогава и двамата си измисляме повод за чай.",
      "I shared a kiss{with} in the kitchen while we waited for the kettle. Ever since, we've both been inventing reasons to make tea."),
    t("Откраднахме си една целувка{with}, преди да влезем при гостите. Наложи се да се върнем за втора, защото някой беше забравил подаръка.",
      "We stole a kiss{with} before joining the guests. We had to come back for another because someone had forgotten the gift."),
  ],
  "inside-joke": [
    t("Подхвърлих нашата шега{with} на най-официалната вечеря. Двамата се задавихме с вода, а всички останали ни подадоха салфетки.",
      "I brought up our inside joke{with} at a very formal dinner. We both choked on our water and everybody else handed us napkins."),
    t("Някой каза „само за минутка“ и се разсмяхме{with}. Никой друг на масата не знаеше какво ни се беше случило последния път.",
      "Somebody said “just for a minute” and I burst out laughing{with}. Nobody else at the table knew what had happened to us the last time."),
    t("Написах една-единствена дума на бележка{for}. Върна ми се същата бележка, обърната наопаки. Това беше цялата шега.",
      "I wrote just one word on a note{for}. The same note came back upside down. That was the whole joke."),
  ],
  "sunday-ritual": [
    t("Решихме{with} неделята да започва с мекици. Първото правило е телефоните да стоят прибрани. Второто е който направи първата мекица, да я изяде.",
      "We decided{with} that Sundays would begin with mekitsi. Rule one is phones away. Rule two is whoever makes the first one gets to eat it."),
    t("Уговорихме се{with} в неделя всеки да избира по една песен. Първата неделя слушахме цял албум, защото никой не искаше да определи кое парче остава извън списъка.",
      "We decided{with} to pick one song each on Sundays. The first Sunday we listened to a whole album because neither of us would say which track to leave out."),
    t("Започнахме неделна разходка{with}, без да гледаме часовника. Засега знаем само къде е първото кафе.",
      "I started a Sunday walk{with}, without watching the clock. So far the only fixed point is the first coffee."),
  ],
  "future-together": [
    t("Начертахме си план за бъдещето{with} на гърба на касова бележка. На първия ред сложихме „да не изгубим листчето“.",
      "We drew up our future plans{with} on the back of a receipt. The first item was “Don't lose this.”"),
    t("Поговорих за общ дом{with}. И двамата бяхме съгласни за светла кухня и никой не искаше да отстъпи за мястото на дивана.",
      "We talked about sharing a home{with}. We both wanted a light kitchen and neither would budge on where the sofa should go."),
    t("Избрахме{with} по една мечта за годината. Започнахме от тази, за която не трябва да чакаме отпуск.",
      "We chose{with} one dream each for the year. We started with the one that didn't require annual leave."),
  ],
  "call-off-engagement": [
    t("Отменихме годежа{with} и решихме да си останем двойка. На роднините им казахме след вечеря, за да не изстине баницата покрай въпросите.",
      "We called off the engagement{with} and decided to stay together. We told the family after dinner so the banitsa wouldn't go cold while they asked questions."),
    t("Прибрахме плановете за сватбата{with} и си освободихме една събота само за нас. За пръв път от седмици не трябваше да обсъждаме столове.",
      "We put the wedding plans away{with} and kept a Saturday just for us. For the first time in weeks there were no chairs to discuss."),
    t("Отложихме сватбените планове{with} и си обещахме първо да се погрижим за връзката.",
      "We put our wedding plans on hold{with} and promised to make the relationship our first priority."),
  ],
};

const aliases: Readonly<Record<string, string>> = {
  "family.call-off-engagement": "call-off-engagement",
  "fun.cinema": "cinema",
  "fun.theatre": "theatre",
  "fun.concert": "concert",
  game: "gaming",
};

function mixText(seed: number, value: string) {
  return Array.from(value).reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), seed) >>> 0;
}

export function activityMoment(event: Memory, seed: number, includeContact = true, contact?: Text): Text | undefined {
  if (event.kind !== "action") return;
  if (event.id === "family.time-together" && event.text.bg.includes(" · ")) return;
  const person = event.id.startsWith("people.");
  const action = person ? event.id.split(".").slice(2).join(".") : event.id;
  const key = aliases[action] ?? action;
  const catalogue = getContentModule("journal", "journal")?.activityMoments;
  const published = catalogue && Object.hasOwn(catalogue, key) ? catalogue[key] : [];
  const builtIn = Object.hasOwn(moments, key) ? moments[key] : [];
  const firstPool = published.length ? published : builtIn;
  if (!firstPool.length) return;
  // Keep the first published line, then rotate through the other scenes on repeat visits.
  const offset = mixText(seed, event.city + "/" + event.id);
  const first = firstPool[(offset + (event.activityTake?.firstAge ?? event.age)) % (firstPool.length + 1)];
  const repeats = event.activityTake?.occurrence ?? 0;
  let selected = first;
  if (repeats) {
    const variants = [...new Map([...published, ...builtIn].map(line => [line.bg, line])).values()];
    const previous = variants.findIndex(option => option.bg === first?.bg);
    selected = variants[(previous + repeats) % variants.length];
  }
  if (!selected) return;
  const places = cityPlaces(event.city);
  const place = places[mixText(offset, String(event.age + repeats)) % places.length];
  const { food, festival } = regionalLife(event.city);
  const name = (lang: keyof Text) => person && includeContact
    ? contact?.[lang] ?? (event.text[lang].includes(" · ") ? event.text[lang].split(" · ", 1)[0] : "") : "";
  const bg = name("bg");
  const en = name("en");
  const bgSlots = { place: place.bg, food: food.bg, festival: festival.bg,
    with: bg ? (/^[сз]/iu.test(bg) ? " със " : " с ") + bg : "", for: bg ? " за " + bg : "" };
  const enSlots = { place: place.en, food: food.en, festival: festival.en, with: en ? " with " + en : "", for: en ? " for " + en : "" };
  const render = (text: string, slots: typeof bgSlots) =>
    text.replace(/\{(place|food|festival|with|for)\}/g, (_match, slot: keyof typeof slots) => slots[slot]);
  return { bg: render(selected.bg, bgSlots), en: render(selected.en, enSlots) };
}
