import type { GameState, Text } from "./engine.ts";
import { onMaternityLeave } from "./maternity.ts";
import { limit, pathRoll } from "./pathActions.ts";
import { isChild, type PeopleId } from "./peopleIdentity.ts";
import type { PremiumAction, PremiumAgendaEvent, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { actorStage, actorUsedNow, initialActor, rankRequires, roles, skillFor, stageNames, titles,
  type ActorState, type Contract, type Medium, type Project } from "./premiumActor.ts";
import { commerceRestricted } from "./premiumPolitics.ts";
import { adaptationOpportunities, adaptationStatus } from "./premiumWriterV2.ts";

const t = (bg: string, en: string): Text => ({ bg, en });
const fixedFees = [18_000, 47_000, 99_000, 180_000, 322_000];
type Route = NonNullable<Project["route"]>;
const routes: Record<Route, { label: Text; prepare: Text; second: Text; release: Text; years: number; fee: number }> = {
  community: {label:t("Местна трупа","Community troupe"),prepare:t("Репетирай мизансцена","Block the scene"),second:t("Изпробвай сцената пред трупата","Play the scene for the troupe"),release:t("Читалищно представление","Community hall performance"),years:1,fee:.55},
  ensemble: {label:t("Театрален сезон","Theatre season"),prepare:t("Репетирай с ансамбъла","Rehearse with the ensemble"),second:t("Направи генерална репетиция","Run the dress rehearsal"),release:t("Театрална премиера","Opening night"),years:1,fee:.9},
  independent: {label:t("Независимо кино","Independent film"),prepare:t("Изгради героя с малкия екип","Develop the character with the small crew"),second:t("Сними алтернативен дубъл","Film an alternative take"),release:t("Фестивална прожекция","Festival screening"),years:1,fee:.63},
  feature: {label:t("Игрално кино","Feature film"),prepare:t("Сними пробни кадри","Shoot test scenes"),second:t("Провери приемствеността между сцените","Review scene continuity"),release:t("Кинопремиера","Film premiere"),years:2,fee:1.34},
  series: {label:t("Телевизионен сезон","Television season"),prepare:t("Направи общ прочит на епизода","Join the episode table read"),second:t("Сними сцената по график","Shoot the scene on schedule"),release:t("Първи епизод","Season premiere"),years:1,fee:1.16},
  dubbing: {label:t("Дублаж","Dubbing"),prepare:t("Репетирай синхрон на репликите","Practise lip sync"),second:t("Презапиши трудната реплика","Record a pick-up line"),release:t("Излезе българският дублаж","Bulgarian dub released"),years:1,fee:.79},
  adaptation: {label:t("Екранизация или аудиокнига","Adaptation or audiobook"),prepare:t("Репетирай сцената с екипа","Rehearse the adaptation scene"),second:t("Свери изпълнението с текста","Check the performance against the text"),release:t("Премиера на адаптацията","Adaptation premiere"),years:1,fee:1.06},
};
const crews = {
  theatre: [
    ["kris",t("Кристина Дублева","Kristina Dubleva"),"teo",t("Теодора Сценова","Teodora Stsenova")],
    ["nen",t("Ненко Режисов","Nenko Rezhisov"),"yul",t("Юлиан Репликов","Yulian Replikov")],
  ],
  screen: [
    ["stef",t("Стефан Монтажев","Stefan Montazhev"),"mir",t("Мира Кадрова","Mira Kadrova")],
    ["kris",t("Кристина Дублева","Kristina Dubleva"),"zah",t("Захари Рязанов","Zahari Ryazanov")],
  ],
  television: [
    ["pet",t("Петър Сценаров","Petar Stsenarov"),"zah",t("Захари Рязанов","Zahari Ryazanov")],
    ["zara",t("Зара Епизодова","Zara Epizodova"),"yul",t("Юлиан Репликов","Yulian Replikov")],
  ],
  voice: [
    ["anel",t("Анелия Четева","Anelia Cheteva"),"iv",t("Иван Дублов","Ivan Dublov")],
    ["vel",t("Велико Микрофонов","Veliko Mikrofonov"),"nade",t("Надя Тихогласова","Nadya Tihoglasova")],
  ],
} as const;
const training = {
  "train.stage": ["theatre",t("Репетирай монолог и сценично движение","Practise a monologue and stage movement")],
  "train.camera": ["screen",t("Сними и анализирай пробен дубъл","Record and review a screen test")],
  "train.series": ["television",t("Чети и изиграй сцена с кратка подготовка","Cold-read and perform a television scene")],
  "train.voice": ["voice",t("Упражнявай дикция и синхрон","Practise diction and sync")],
} as const;
const scheduleText = t("Графикът ти за тази година е пълен.","Your schedule is full this year.");
const office = t("Уреди първо несъвместимата публична длъжност.","Resolve the incompatible public office first.");
const family = t("В момента имаш семеен ангажимент.","You have a family commitment right now.");
const timing = t("Датите се застъпват с настоящия ти ангажимент.","The dates overlap your current commitment.");
const money = (cents: number) => "€" + (cents / 100).toFixed(0);

function familyConflict(life: GameState) {
  const state = life.lifeSystems.reproduction;
  return Boolean(onMaternityLeave(life) || state.naming || state.notice || state.pregnancy?.gestation);
}

function blocker(life: GameState) {
  if (commerceRestricted(life)) return office;
  if (familyConflict(life)) return family;
  if (life.path?.work.job?.special?.kind === "actor") return timing;
}

function routeOf(project: Project): Route {
  return project.route ?? (project.medium === "theatre" ? "ensemble" : project.medium === "screen" ? "feature"
    : project.medium === "television" ? "series" : "dubbing");
}

function crewFor(life: GameState, state: ActorState, medium: Medium, id: string, named: boolean) {
  if (named) {
    const candidates = crews[medium].filter(([directorId, , partnerId]) =>
      pathRoll(life,"actor:availability:"+directorId) >= .2 && pathRoll(life,"actor:availability:"+partnerId) >= .18);
    const ranked = candidates.map(([directorId,director,partnerId,partner]) => ({
      director,directorId,partner,partnerId,
      chemistry:Math.round(limit(pathRoll(life,"actor:chemistry:"+id+":"+partnerId)*65+22+(state.rapport?.[partnerId]??0)*6,0,100)),
      fit:Math.round(pathRoll(life,"actor:fit:"+id+":"+directorId)*70+state.specialties[medium]*.75),
    }));
    const preferred = ranked.sort((a,b) => b.fit+b.chemistry-a.fit-a.chemistry)[0];
    if (preferred) return preferred;
  }
  return {director:t("Независим екип","Independent crew"),partner:t("Местен ансамбъл","Local ensemble"),chemistry:48,fit:46};
}

function projects(life: GameState, state: ActorState): Project[] {
  const rank = actorStage(life,state);
  const role = Math.max(0,Math.min(life.age<18 ? 1 : 4,rank-1));
  const recent = state.credits.slice(-7).map(item=>item.title.en);
  const make = (medium: Medium, route: Route, id: string, actualRole: number, title: Text, named: boolean): Project => ({
    id,title,medium,route,role:actualRole,...crewFor(life,state,medium,id,named),
    years:actualRole<2 && route==="feature" ? 1 : routes[route].years,
    fee:Math.round(fixedFees[actualRole]*routes[route].fee),
  });
  const entries: [Medium,Route][] = [["theatre","ensemble"],["screen","feature"],["television","series"],["voice","dubbing"]];
  const all = entries.map(([medium,route]) => {
    const fresh = titles[medium].filter(title=>!recent.includes(title.en));
    const pool = fresh.length ? fresh : titles[medium];
    return make(medium,route,medium+"-"+life.age,role,pool[Math.floor(pathRoll(life,"actor:slate:"+medium+life.city)*pool.length)],
      role>=2 || state.connections.includes(medium));
  });
  if (life.age>=18) {
    if (rank>=2 || state.comeback) {
      const title = titles.screen[Math.floor(pathRoll(life,"actor:indie")*titles.screen.length)];
      all.push(make("screen","independent","indie-"+life.age,Math.min(role,2),title,Boolean(state.comeback)));
    }
    if (state.comeback && rank>=3) {
      const title=t("Отново на сцената","Back on Stage");
      all.push(make("theatre","ensemble","return-"+life.age,1,title,true));
    }
    for (const item of adaptationOpportunities(life,life.premium?.writer)) {
      if (state.credits.some(credit=>credit.projectId===item.id)) continue;
      all.push({...make(item.medium,"adaptation",item.id,Math.min(3,rank),t(item.title,item.title),true),
        adaptationDue:item.due,adaptationDeadline:item.deadline});
    }
  }
  return all.filter(project=>life.age>=18 || project.medium==="theatre");
}

type Offer = NonNullable<ActorState["opportunities"]>[number];
function listing(life: GameState, state: ActorState): Offer[] {
  return (state.opportunities ?? (state.offer ? [state.offer] : [])).filter(offer =>
    life.age <= offer.at+Number(Boolean(offer.hold)) &&
    (offer.project.adaptationDeadline===undefined || life.age<=offer.project.adaptationDeadline) &&
    !adaptationStatus(life.premium?.writer,offer.project.id));
}

function describe(project: Project): Text {
  const route = routes[routeOf(project)].label;
  return t(route.bg+" · "+roles[project.role].bg+" · "+project.director.bg+" / "+project.partner.bg,
    route.en+" · "+roles[project.role].en+" · "+project.director.en+" / "+project.partner.en);
}

function startContract(life: GameState, state: ActorState, project: Project, started: number, rights: boolean): Contract {
  return {...project,started,due:Math.max(started+project.years-1,project.adaptationDue??0),
    fee:Math.round(project.fee*(rights ? .76 : 1)),rights,changedDates:false,press:0,
    quality:Math.round(limit(25+skillFor(life,state,project.medium)*.32+(project.chemistry??48)*.13,24,76))};
}

export function actorViewV2(life: GameState, state: ActorState = initialActor(life)): PremiumView {
  if (life.finished) return {facts:[t("Кариерата е в дневника на този живот.","The career remains in this life's journal.")],actions:[]};
  if (!life.path || life.age<12) return {facts:[t("Подготовката започва от 12 г.","Training starts at age 12.")],actions:[]};
  const stage = stageNames[actorStage(life,state)];
  const used = actorUsedNow(life,state);
  const block = blocker(life);
  const facts = [t("Кариера · "+stage.bg+" · умение "+state.skill+" · репутация "+state.reputation+" · награди "+state.awards,
    "Career · "+stage.en+" · skill "+state.skill+" · reputation "+state.reputation+" · awards "+state.awards)];
  const actions: PremiumAction[] = [];
  const add = (id: string, label: Text, disabled?: Text, detail?: Text) =>
    actions.push({id,label,disabled:used.length>=9 || used.includes(id) ? scheduleText : disabled,detail});
  for (const credit of state.credits.slice(-4)) {
    facts.push(t(credit.title.bg+" · критика "+credit.reviews+" · публика "+(credit.reach??0)+" · твой приход "+money(credit.receipts??0),
      credit.title.en+" · critics "+credit.reviews+" · audience "+(credit.reach??0)+" · your earnings "+money(credit.receipts??0)));
  }
  for (const [id,[,label]] of Object.entries(training)) add(id,label);
  if (!state.showreel) add("showreel",t("Подготви актьорско портфолио","Build an acting reel"),
    state.skill<14 ? t("Първо тренирай умението си.","Train your skill first.") : undefined);
  if (!state.represented && life.age>=18) add("agent",t("Наеми актьорски агент","Hire a talent agent"),
    state.showreel && actorStage(life,state)>0 ? undefined : t("Трябват портфолио и завършена роля.","Requires a reel and a completed role."));
  if (life.age>=13 && !state.troupe) add("join.troupe",t("Запиши се в читалищната трупа","Join the local community troupe"));
  if (state.troupe) {
    add("troupe.rehearse",t("Репетирай с местната трупа","Rehearse with the community troupe"));
    if (state.troupe.rehearsals>0) add("troupe.perform",t("Излез на читалищната сцена","Perform at the community hall"),
      state.contract ? timing : familyConflict(life) ? family : undefined);
  }
  const active=state.contract;
  if (active) {
    const route=routes[routeOf(active)];
    facts.push(t(active.title.bg+" · до "+active.due+" г. · готовност "+active.quality+" · "+describe(active).bg,
      active.title.en+" · due age "+active.due+" · readiness "+active.quality+" · "+describe(active).en));
    add("rehearse",route.prepare,block,active.partner);
    add("notes",route.second,block,active.director);
    add("press",t("Представи продукцията пред публика","Present the production to an audience"),block);
    add("reschedule",t("Предоговори датите","Renegotiate the dates"),
      active.changedDates || active.adaptationDeadline!==undefined && active.due>=active.adaptationDeadline
        ? t("Договорът не позволява ново отлагане.","The contract cannot be delayed again.") : undefined);
    if (active.medium==="screen" || active.medium==="television") add("negotiate-look",
      t("Договори смяна на визията между сцените","Arrange an appearance change between scenes"),block ??
        (active.allowAppearanceChange ? t("Промяната е одобрена.","The change is approved.") : undefined),
      t("Новите пробни кадри намаляват готовността.","Retaking screen tests reduces production readiness."));
    add("leave",t("Освободи ролята за заместник","Release the role to a substitute"));
  }
  if (state.queued) {
    facts.push(t("Следваща роля · "+state.queued.title.bg,"Upcoming role · "+state.queued.title.en));
    add("queue.release",t("Откажи следващата роля","Cancel your upcoming role"));
  }
  const offers=listing(life,state);
  for (const [index,item] of offers.entries()) {
    const {project}=item;
    const suffix=index===0 && !used.some(id=>id==="decline"||/^sign\.[^.]+$/.test(id)) ? "" : "."+project.id;
    const youth=life.age<18;
    const permitted=used.includes("permit") || life.commands.some(command=>command.age===life.age && command.kind==="path" && command.id.startsWith("special.actor.permit."));
    const need=block ?? (youth&&!permitted ? t("Нужно е разрешение от продукцията.","A youth permit is required.") : undefined);
    const flex=Boolean(life.path.work.job && project.years>=2);
    const detail=t(describe(project).bg+" · "+money(project.fee),describe(project).en+" · "+money(project.fee));
    if (youth&&!permitted&&index===0) add("permit",t("Уреди разрешението чрез продукцията","Arrange the youth permit through production"),
      life.stats.health<45 ? t("Първо се погрижи за здравето си.","Attend to your health first.") : undefined);
    if (!active) {
      add("sign.fixed"+suffix,t("Подпиши за "+project.title.bg,"Sign for "+project.title.en),need??(flex?timing:undefined),detail);
      if (flex&&!youth) add("sign.flex"+suffix,t("Договори график около работата","Sign with dates around your job"),need,detail);
      if (!flex&&!youth&&project.medium!=="theatre") add("sign.rights"+suffix,t("Подпиши с дял от разпространението","Sign with a distribution share"),need,detail);
    } else {
      const nextEnd=Math.max(active.due+1,life.age+1)+project.years-1;
      const canWait=project.adaptationDeadline===undefined || nextEnd<=project.adaptationDeadline;
      add("sign.queue"+suffix,t("Подпиши след края на първата роля","Sign for dates after the first role"),
        need??(state.queued||!canWait?timing:undefined),detail);
      add("sign.replace"+suffix,t("Дай старата роля на заместник и приеми тази","Recast your old role and accept this one"),need,detail);
    }
    if (!item.hold) add("hold."+project.id,t("Поискай срок за отговор","Ask for time to decide"),undefined,project.title);
    add("decline"+suffix,t("Откажи "+project.title.bg,"Decline "+project.title.en));
  }
  const jobs=projects(life,state);
  if (life.age>=16) for (const project of jobs) {
    if (offers.some(offer=>offer.project.id===project.id) || active?.id===project.id || state.queued?.id===project.id) continue;
    const gate=skillFor(life,state,project.medium)<rankRequires[project.role]-8
      ? t("Подготви умения за този тип роля.","Prepare the skills for this kind of role.") : undefined;
    add("audition."+project.id,t("Кастинг за "+project.title.bg,"Audition for "+project.title.en),
      block??(used.filter(value=>value.startsWith("audition.")).length>=3 ? scheduleText : gate),describe(project));
  }
  for (const invite of state.invitations??[]) {
    if (invite.age<life.age-1 || life.age<18) continue;
    const project=jobs.find(item=>item.medium===invite.medium && item.directorId && item.adaptationDue===undefined);
    if (project&&!offers.some(item=>item.project.id===project.id)&&active?.id!==project.id&&state.queued?.id!==project.id) {
      add("invite."+project.id,t(project.director.bg+" те кани на прочит",project.director.en+" invites you to a read"),block,describe(project));
    }
  }
  if (state.credits.length>=3 && (state.comeback||state.awards>0)) add("mentor",t("Стани наставник в актьорско ателие","Mentor a studio group"));
  return {facts,actions};
}

export function applyActorV2(life: GameState, previous: ActorState | undefined, id: string): PremiumUpdate<ActorState> | null {
  const state=previous??initialActor(life);
  const selected=actorViewV2(life,state).actions.find(action=>action.id===id);
  if (!selected || selected.disabled) return null;
  const used=[...actorUsedNow(life,state),id];
  const update=(patch: Partial<ActorState>, text: Text, cashDelta?: number): PremiumUpdate<ActorState> =>
    ({state:{...state,...patch,usedAge:life.age,used},text,cashDelta});
  if (Object.hasOwn(training,id)) {
    const [medium]=training[id as keyof typeof training];
    return update({skill:Math.min(100,state.skill+(medium==="theatre"?7:6)),
      specialties:{...state.specialties,[medium]:Math.min(40,state.specialties[medium]+6)}},selected.label);
  }
  if (id.startsWith("audition.") || id.startsWith("invite.")) {
    const project=projects(life,state).find(item=>item.id===id.split(".")[1]);
    if (!project) return null;
    const direct=id.startsWith("invite.");
    const artistic=skillFor(life,state,project.medium)+state.reliability*.14+(project.fit??45)*.15;
    const grade=artistic+(project.chemistry??48)*.11;
    const probability=limit(.59+(grade-rankRequires[project.role])*.007,.25,.97);
    if (direct || pathRoll(life,"actor:read:"+project.id)<probability) {
      const opportunities=[...listing(life,state),{project,at:life.age}];
      return update({opportunities,offer:opportunities[0],
        invitations:direct?state.invitations?.filter(invite=>invite.medium!==project.medium):state.invitations},
      t("Получи оферта за „"+project.title.bg+"“.","You received an offer for “"+project.title.en+"”."));
    }
    const feedback=artistic<rankRequires[project.role]+20 ? Object.values(training).find(([medium])=>medium===project.medium)![1]
      : (project.chemistry??48)<55 ? t("Репетирай отговорите към партньор преди пробния дубъл.","Rehearse responses to a partner before your next take.")
      : t("Поискаха друга интерпретация. Подготви две версии за следващия кастинг.","They wanted a different interpretation. Prepare two versions for the next casting.");
    return update({skill:Math.min(100,state.skill+2),specialties:{...state.specialties,[project.medium]:Math.min(40,state.specialties[project.medium]+2)}},
      t("Отказ за „"+project.title.bg+"“. "+feedback.bg,"Rejected for “"+project.title.en+"”. "+feedback.en));
  }
  const opportunities=listing(life,state);
  const [command,mode,option]=id.split(".");
  if (command==="sign" || command==="decline" || command==="hold") {
    const target=command==="sign"?option:mode;
    const offer=target?opportunities.find(item=>item.project.id===target):opportunities[0];
    if (!offer) return null;
    if (command==="hold") {
      const pending=opportunities.map(item=>item===offer?{...item,hold:true}:item);
      return update({opportunities:pending,offer:pending[0]},t("Оставиха офертата отворена до догодина.","The offer will remain open until next year."));
    }
    const remaining=opportunities.filter(item=>item!==offer);
    const patch={opportunities:remaining,offer:remaining[0]};
    if (command==="decline") return update(patch,t("Отказа ролята.","You turned down the role."));
    const starts=mode==="queue"?Math.max(life.age+1,(state.contract?.due??life.age)+1):life.age;
    let contract=startContract(life,state,offer.project,starts,mode==="rights");
    if (mode==="flex") contract={...contract,due:contract.due+1,changedDates:true,fee:Math.round(contract.fee*.93)};
    return update({...patch,...(mode==="queue"?{queued:contract}:{contract}),
      ...(mode==="replace"&&{reliability:Math.max(0,state.reliability-6),comeback:true})},
    mode==="replace"?t("Друг актьор поема старата ти роля. Подписа за новата.","A substitute took your old role. You signed the new role.")
      :mode==="queue"?t("Вторият договор започва след първия.","The second contract begins after the first one.")
      :t("Подписа за „"+contract.title.bg+"“.","You signed for “"+contract.title.en+"”."));
  }
  const active=state.contract;
  switch (id) {
    case "showreel": return update({showreel:true},selected.label);
    case "agent": return update({represented:true},selected.label);
    case "permit": return update({},t("Продукцията уреди разрешението и медицинската проверка.","The production arranged the permit and medical check."));
    case "join.troupe": return update({troupe:{rehearsals:0}},selected.label);
    case "troupe.rehearse": {
      const troupe=state.troupe!;
      return update({skill:Math.min(100,state.skill+4),troupe:{...troupe,rehearsals:Math.min(3,troupe.rehearsals+1)}},selected.label);
    }
    case "troupe.perform": {
      const title=t("Вечер в читалището","An Evening at the Community Hall");
      const credit={projectId:"troupe-"+life.age,title,year:life.age,medium:"theatre" as const,
        role:state.credits.length?1:0,popular:false,reviews:40+state.troupe!.rehearsals*9,reach:35};
      return update({troupe:{rehearsals:0,last:life.age},reputation:Math.min(100,state.reputation+3),credits:[...state.credits,credit].slice(-160)},
        t("Изигра сцената пред местната публика и добави ролята в портфолиото.","You performed for the local audience and added the role to your reel."));
    }
    case "mentor": return update({mentoring:(state.mentoring??0)+1,reliability:Math.min(100,state.reliability+9),
      reputation:Math.min(100,state.reputation+5),invitations:[...(state.invitations??[]),{medium:"theatre",age:life.age+1}]},
      t("Подготви начинаещи за премиера и получи покана за следващия сезон.","You helped newcomers prepare an opening and earned an invitation for next season."));
    case "leave": return update({...settleActorOffice(state,"withdraw"),queued:state.queued},
      t("Екипът освободи ролята за заместник.","The crew freed the role for a substitute."));
    case "queue.release": return update({queued:undefined},selected.label);
  }
  if (!active) return null;
  if (id==="reschedule") return update({contract:{...active,due:active.due+1,changedDates:true}},t("Продукцията премести датите с една година.","The production moved its dates by a year."));
  if (id==="negotiate-look") return update({contract:{...active,allowAppearanceChange:true,quality:Math.max(18,active.quality-7)}},
    t("Одобриха промяната на визията и насрочиха нови пробни кадри.","The crew approved the change and scheduled new screen tests."));
  if (id==="press") return update({contract:{...active,press:active.press+1}},selected.label);
  if (id==="notes" || id==="rehearse") {
    const rapport={...state.rapport};
    if (active.partnerId && id==="rehearse") rapport[active.partnerId]=Math.min(6,(rapport[active.partnerId]??0)+1);
    return update({contract:{...active,quality:Math.min(100,active.quality+(id==="rehearse"?14:10))},rapport},selected.label);
  }
  return null;
}

export function settleActorOffice(state: ActorState, resolution: "withdraw"|"defer"): ActorState {
  if (!state.contract && !state.queued) return state;
  if (resolution==="withdraw") return {...state,contract:undefined,queued:undefined,comeback:true,reliability:Math.max(0,state.reliability-7)};
  return state.contract?{...state,contract:{...state.contract,pauseReason:"office"}}:state;
}

export function closeActorV2(life: GameState, state: ActorState, ended: boolean): PremiumYear<ActorState> {
  if (state.settledAge===life.age) return {state};
  const events: NonNullable<PremiumYear<ActorState>["events"]>[number][]=[];
  const creator=life.premium?.creator;
  const adsBlocked=creator?.crisis?.stage==="boycott" || creator?.crisis?.stage==="paused";
  const projectViews=(projectId: string) => adsBlocked ? 0 : creator?.releasePromotions
    ?.filter(item=>item.projectId===projectId&&item.age===life.age).reduce((sum,item)=>sum+item.views,0)??0;
  let cashDelta=state.renewals.filter(item=>item.until>=life.age)
    .reduce((sum,item)=>sum+item.annual+Math.round(item.annual*Math.min(.2,Math.log10(1+projectViews(item.id))*.04)),0);
  let next: ActorState={...state,settledAge:life.age,renewals:state.renewals.filter(item=>item.until>life.age),
    opportunities:listing(life,state).filter(item=>item.hold&&item.at===life.age),invitations:(state.invitations??[]).filter(item=>item.age>=life.age)};
  next.offer=next.opportunities?.[0];
  const active=state.contract;
  if (ended) {
    next={...next,contract:undefined,queued:undefined,offer:undefined,opportunities:[]};
    if (active) events.push({id:"recast."+active.id,text:t("Екипът преразпредели ролята в „"+active.title.bg+"“.","The crew recast the role in “"+active.title.en+"”.")});
  } else if (active && active.due<=life.age) {
    const pauseReason=commerceRestricted(life)?"office":familyConflict(life)?"family":blocker(life)?"schedule":undefined;
    const expired=active.adaptationDeadline!==undefined &&
      (life.age>active.adaptationDeadline || life.age===active.adaptationDeadline&&Boolean(pauseReason));
    if (expired || adaptationStatus(life.premium?.writer,active.id)) {
      next={...next,contract:undefined,comeback:true};
      events.push({id:"recast."+active.id,text:t("Лицензът изисква завършване с резервния състав.","The license requires a release with the backup cast.")});
    } else if (pauseReason) {
      next.contract={...active,due:life.age+1,pauseReason};
      events.push({id:"delay."+active.id,text:t("Снимките за „"+active.title.bg+"“ се местят с една година.","Production on “"+active.title.en+"” moves by one year.")});
    } else {
      const quality=active.quality+(active.chemistry??48)*.14-7;
      const reviews=Math.round(limit(quality+(pathRoll(life,"actor:review:"+active.id)-.5)*54,0,100));
      const ads=projectViews(active.id);
      const reach=Math.max(0,Math.round(pathRoll(life,"actor:audience:"+active.id)*89+active.press*14+active.role*5
        +(ads?Math.min(20,Math.log10(1+ads)*5):0)-(adsBlocked?13:0)));
      const popular=reach>=69;
      const marketRevenue=Math.round(reach*reach*routes[routeOf(active)].fee*50);
      const receipts=active.fee+(active.rights&&popular?Math.round(active.fee*reach/250):0);
      const nomination=active.role>=2&&reviews>=75;
      const awarded=nomination&&pathRoll(life,"actor:prize:"+active.id)>=.56;
      const prepared=reviews>=60;
      const invite=(nomination||prepared&&active.quality>=70)&&Boolean(active.directorId);
      cashDelta+=receipts;
      next={...next,contract:undefined,
        credits:[...state.credits,{projectId:active.id,title:active.title,medium:active.medium,year:life.age,role:active.role,
          popular,reviews,reach,receipts,marketRevenue}].slice(-160),
        awards:state.awards+Number(awarded),reputation:Math.round(limit(state.reputation+(reviews>=72?15:reviews>=45?9:-5)+Number(awarded)*6,0,100)),
        reliability:Math.min(100,state.reliability+(active.changedDates?2:5)),comeback:reviews<46?true:prepared?false:state.comeback,
        connections:prepared&&!state.connections.includes(active.medium)?[...state.connections,active.medium]:state.connections,
        renewals:active.rights&&popular?[...next.renewals,{id:active.id,until:life.age+3,annual:Math.round(active.fee*.14)}]:next.renewals,
        invitations:invite?[...(next.invitations??[]).filter(row=>row.medium!==active.medium),{medium:active.medium,age:life.age+1}]:next.invitations};
      if (active.adaptationDeadline===undefined) {
        const release=routes[routeOf(active)].release;
        events.push({id:"release."+active.id,text:t(release.bg+" на „"+active.title.bg+"“ · критика "+reviews+" · публика "+reach+
          " · приход на продукцията "+money(marketRevenue)+" · твой приход "+money(receipts)+".",
          release.en+" of “"+active.title.en+"” · critics "+reviews+" · audience "+reach+
          " · production revenue "+money(marketRevenue)+" · your earnings "+money(receipts)+".")});
      } else events.push({id:"credit."+active.id,text:t("Ролята ти в „"+active.title.bg+"“ е завършена.","You completed your role in “"+active.title.en+"”.")});
      if (nomination) events.push({id:"nomination."+active.id,text:awarded?t("Спечели актьорска награда.","You won an acting award.")
        :t("Номинираха те за актьорска награда.","You received an acting award nomination.")});
    }
  }
  if (!ended&&!next.contract&&next.queued) {
    const queued=next.queued;
    const started=Math.max(life.age+1,queued.started??life.age+1);
    const due=Math.max(queued.due,started+queued.years-1);
    next.queued=undefined;
    if (queued.adaptationDeadline===undefined||due<=queued.adaptationDeadline) next.contract={...queued,started,due};
    else events.push({id:"queue-expired."+queued.id,text:t("Втората продукция избра заместник след изтичането на срока.","The second production recast the role when its deadline expired.")});
  }
  return {state:{...next,receipts:state.receipts+cashDelta},cashDelta,events};
}

export function actorAgenda(life: GameState, state?: ActorState): PremiumAgendaEvent[] {
  const deadlines: PremiumAgendaEvent[]=[];
  if (state?.contract) {
    const contract=state.contract;
    deadlines.push({id:"actor.contract."+contract.id,pack:"actor",action:"reschedule",title:contract.title,detail:describe(contract),
      cause:t("Подписан договор за продукция","Signed production contract"),dueAge:contract.due,priority:"deadline",
      resources:contract.medium==="voice"?["schedule"]:["schedule","appearance"]});
  }
  if (state) for (const offer of listing(life,state)) deadlines.push({id:"actor.offer."+offer.project.id,pack:"actor",
    title:offer.project.title,detail:describe(offer.project),cause:t("Получена оферта за роля","Casting offer"),
    dueAge:offer.at+Number(Boolean(offer.hold)),priority:"optional",resources:["schedule"]});
  return deadlines;
}

export function settleActorContactDeath(life: GameState, state: ActorState, person: PeopleId): ActorState {
  const active=state.contract;
  if (!active || active.due < life.age || (life.lifeSystems.family.partner !== person && !isChild(person))) return state;
  const due = active.due + 1;
  if (active.adaptationDeadline !== undefined && due > active.adaptationDeadline) return { ...state, contract: undefined };
  return { ...state, contract: { ...active, due, pauseReason: "family" } };
}
export {settleActorContactDeath as onActorContactDeath};
