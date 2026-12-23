import type { GameState, Text } from "./engine.ts";
import { lifeHeirLabel, type EstateHeir } from "./lifeActivities.ts";
import { getEstate } from "./lifeEconomy.ts";
import { onMaternityLeave } from "./maternity.ts";
import { limit, pathRoll } from "./pathActions.ts";
import { isChild, type PeopleId } from "./peopleIdentity.ts";
import type { PremiumAction, PremiumAgendaEvent, PremiumUpdate, PremiumView, PremiumYear } from "./premiumModel.ts";
import { commerceRestricted } from "./premiumPolitics.ts";
import { applyWriterV1, genres, initialWriter, releaseQuality, writerUsedNow, writerViewV1,
  type Format, type Genre, type License, type LiteraryEstate, type PublishingTerms, type Work, type WriterState } from "./premiumWriter.ts";

const t = (bg: string, en: string): Text => ({bg,en});
const money = (cents: number) => "€"+(cents/100).toFixed(2);
const plans: Record<Genre,{years:number;cost:number;commercial:number;literary:number;standard:number;label:Text}> = {
  poetry:{years:2,cost:9_000,commercial:190,literary:78,standard:0,label:t("Сборник или списание","Collection or literary journal")},
  article:{years:1,cost:0,commercial:480,literary:71,standard:2,label:t("Редакционна публикация","Editorial publication")},
  novel:{years:5,cost:34_000,commercial:620,literary:81,standard:0,label:t("Роман","Novel")},
  nonfiction:{years:4,cost:27_000,commercial:490,literary:76,standard:1,label:t("Нехудожествена книга","Nonfiction book")},
};
const formats: Record<Format,Text> = {
  screen:t("Екранизация","Screen adaptation"),voice:t("Аудиокнига","Audiobook"),translation:t("Превод","Translation"),
};
const territories = {bg:t("България","Bulgaria"),europe:t("Останалата част на Европа","Rest of Europe"),
  world:t("Извън Европа","Outside Europe")};
type Territory = keyof typeof territories;
const horizon: Record<Territory,number> = {bg:3,europe:4,world:5};
const options = Object.keys(territories) as Territory[];
const paidOffice = t("Платената сделка е недостъпна по време на този мандат.","This paid deal is unavailable while you hold this office.");
const yearFull = t("Нужна е следващата година.","This requires another year.");
const begun = t("Необходими са първи отзиви и по-завършено произведение.","Requires first reviews and a stronger work.");
const heirs: Partial<Record<EstateHeir,Text>> = {partner:t("Партньор","Partner"),children:t("Деца","Children"),
  rumi:t("Руми","Rumi"),friend:t("Приятел","Friend")};
const defaultTerms = (genre: Genre): PublishingTerms =>
  ({advance:genres[genre].advance,royalty:genre==="article"?0:10,adaptationRights:"author"});

function contractBlock(life: GameState) {
  if (life.age<18) return t("Подписваш издателски договор от 18 г.","You can sign a publishing contract from age 18.");
  if (commerceRestricted(life)) return paidOffice;
  if (onMaternityLeave(life)) return t("Договорът изчаква след семейния ангажимент.","The contract waits until after the family commitment.");
}

function deadlinePassed(life: GameState, work: Work) {
  return work.deadline!==undefined && life.age>work.deadline;
}

function activeLicense(work: Work, format: Format, territory: Territory, age: number) {
  return work.licenses.some(item=>item.format===format && (item.territory??"bg")===territory && item.until>=age);
}

function termsText(terms: PublishingTerms): Text {
  return t("Аванс "+money(terms.advance)+" · авторски процент "+terms.royalty+"% · лицензите за "+(terms.adaptationRights==="author"?"автора":"издателя"),
    "Advance "+money(terms.advance)+" · royalty "+terms.royalty+"% · licenses held by the "+terms.adaptationRights);
}

function archiveHeirs(life: GameState) {
  const eligible=getEstate(life).shares;
  return eligible.map(share=>share.heir);
}

function availableHeirs(life: GameState) {
  return archiveHeirs(life).filter(owner=>owner!=="children" || life.lifeSystems.family.childProfiles.length>0);
}

function loadedWriter(life: GameState, state: WriterState): WriterState {
  if (!state.works.some(work=>work.opened===undefined || work.licenses.some(license=>!license.projectId))) return state;
  return {...state,works:state.works.map(work=>({
    ...work,opened:work.opened??life.age,deadline:work.deadline??(work.stage==="published"?undefined:life.age+plans[work.genre].years),
    licenses:work.licenses.map(license=>{
      if (license.projectId) return license;
      const projectId="adapt-"+work.id+"-"+license.format;
      const premiereAt=license.age+2;
      const player=life.premium?.actor?.credits.some(credit=>credit.projectId===projectId && credit.year===premiereAt);
      return {...license,projectId,territory:"bg",premiereAt,
        ...(license.format!=="translation"&&premiereAt<life.age&&{premiere:{age:premiereAt,cast:player?"player":"producer"}})};
    }),
  }))};
}

export function writerViewV2(life: GameState, previous: WriterState = initialWriter()): PremiumView {
  const state=loadedWriter(life,previous);
  const base=writerViewV1(life,state);
  if (life.finished || life.age<14) return life.finished && state.estate?.length
    ? {...base,facts:[...base.facts,...state.estate.map(item=>t("Наследени авторски права · "+item.title,"Inherited copyright · "+item.title))]} : base;
  const used=writerUsedNow(life,state);
  const paid=contractBlock(life);
  const facts=[...base.facts,t("Доверие на читателите · "+(state.trust??55),"Reader trust · "+(state.trust??55))];
  const actions: PremiumAction[]=base.actions.filter(action=>!/^(accept|decline|publish|promote|rights-)/.test(action.id))
    .map(action=>{
      const [kind,target]=action.id.split(".");
      const work=state.works.find(item=>item.id===target);
      if (!work) {
        const plan=plans[target as Genre];
        return plan?{...action,detail:t(plan.label.bg+" · "+plan.years+" г. за първи ръкопис",plan.label.en+" · "+plan.years+" years for the first manuscript")}:action;
      }
      const late=deadlinePassed(life,work);
      const blocked=late && ["draft","edit","research","pitch"].includes(kind) ? yearFull : undefined;
      const unverified=kind==="edit" && (work.factCheck??0)<plans[work.genre].standard
        ? t("Първо провери фактите и източниците.","Check the facts and sources first.") : undefined;
      return {...action,disabled:action.disabled??blocked??unverified};
    });
  const published=state.works.filter(item=>item.stage==="published").slice(-8);
  const active=state.works.filter(item=>item.stage!=="published");
  const readyHeirs=published.length?availableHeirs(life):[];
  for (const work of [...active,...published]) {
    const {genre}=work;
    const plan=plans[genre];
    const add=(command: string,label: Text,disabled?: Text,detail?: Text) => {
      const id=command+"."+work.id;
      actions.push({id,label:t(label.bg+" · "+work.title,label.en+" · "+work.title),
        disabled:used.length>=7||used.includes(id)?yearFull:disabled,detail});
    };
    if (work.stage==="draft") {
      if (work.deadline!==undefined) facts.push(t(work.title+" · срок до "+work.deadline+" г.",work.title+" · deadline through age "+work.deadline));
      if (plan.standard>(work.factCheck??0)) add("factcheck",t("Провери фактите","Verify the facts"),
        deadlinePassed(life,work)?yearFull:work.research<1?t("Първо събери източници.","Gather sources first."):undefined);
      if (deadlinePassed(life,work)) add("extend",t("Уговори нов редакционен срок","Arrange a new editorial deadline"));
    }
    if (work.stage==="edited" || work.stage==="offered") {
      if (deadlinePassed(life,work)) add("extend",t("Уговори нов редакционен срок","Arrange a new editorial deadline"));
      if (genre!=="article") add("publish",t("Издай сам","Self-publish"),paid ??
        (life.cash<plan.cost?t("Нямаш достатъчно пари.","You do not have enough money."):undefined),
        t("Издателски разход "+money(plan.cost)+". Запазваш правата.","Publication costs "+money(plan.cost)+". You keep your rights."));
      if (work.stage==="offered") {
        const terms=work.terms??defaultTerms(genre);
        add("accept",t("Приеми договора","Accept the contract"),paid,termsText(terms));
        add("decline",t("Откажи договора","Decline the contract"));
        if (!terms.responded) {
          add("counter-advance",t("Поискай по-висок аванс","Ask for a higher advance"),paid,
            t("Предложи по-нисък процент в замяна.","Offer a lower royalty rate in exchange."));
          if (genre!=="article") {
            add("counter-royalty",t("Поискай по-висок авторски процент","Ask for a higher royalty rate"),paid,
              t("Предложи по-малък аванс в замяна.","Offer a smaller advance in exchange."));
            add("counter-rights",terms.adaptationRights==="author"?t("Предложи права срещу по-голям аванс","Offer adaptation rights for a larger advance")
              :t("Запази лицензионните права","Keep licensing rights"),paid);
          }
        }
      }
    }
    if (work.stage!=="published") continue;
    if (genre==="poetry") add("reading",t("Организирай литературно четене","Host a literary reading"));
    add("interview",t("Дай интервю за произведението","Give an interview about the work"),paid);
    add("review",t("Изпрати за независима рецензия","Submit for an independent review"));
    if (genre==="article") {
      if (work.correctionsDue || work.factCheck===2 && work.corrected===undefined) add("correct",t("Публикувай видима поправка","Publish a visible correction"));
      if (!work.serial) add("column",t("Кандидатствай за постоянна рубрика","Pitch a regular column"),paid ??
        (work.readers<160||(state.trust??55)<52?t("Нужни са 160 прочитания и 52 доверие.","Requires 160 reads and 52 trust."):undefined));
      continue;
    }
    const rightsBlock=work.channel==="publisher" && work.terms?.adaptationRights==="publisher"
      ? t("Издателят държи лицензионните права.","The publisher holds the licensing rights.") : undefined;
    for (const format of Object.keys(formats) as Format[]) {
      if (genre==="poetry" && format==="screen") continue;
      for (const territory of options) {
        const active=activeLicense(work,format,territory,life.age);
        if (active) continue;
        const territorySuffix=territory==="bg"?"":"-"+territory;
        const previous=work.licenses.some(item=>item.format===format && (item.territory??"bg")===territory);
        add("rights-"+format+territorySuffix,previous?t("Поднови "+formats[format].bg.toLowerCase()+" в "+territories[territory].bg,
          "Renew "+formats[format].en.toLowerCase()+" in "+territories[territory].en)
          :t(formats[format].bg+" · "+territories[territory].bg,formats[format].en+" · "+territories[territory].en),
        paid??rightsBlock??(work.seasons<1 || Math.max(work.acclaim,work.quality)<56 ? begun : undefined),
        t("Срок "+horizon[territory]+" г. · отделен аванс и дял от разпространението.",
          horizon[territory]+"-year term · separate advance and revenue share."));
      }
    }
    for (const heir of readyHeirs) if (work.beneficiary!==heir) {
      const name = heirs[heir] ?? lifeHeirLabel(life, heir);
      add("estate-"+heir,t("Предвиди авторските права за "+name.bg,"Assign copyright to "+name.en));
    }
  }
  return {facts,actions};
}

export function applyWriterV2(life: GameState, previous: WriterState | undefined, id: string, input?: string): PremiumUpdate<WriterState> | null {
  const state=loadedWriter(life,previous??initialWriter());
  const selected=writerViewV2(life,state).actions.find(item=>item.id===id);
  if (!selected || selected.disabled) return null;
  const [command,target]=id.split(".");
  const work=state.works.find(item=>item.id===target);
  const used=[...writerUsedNow(life,state),id];
  const update=(patch: Partial<Work>,text: Text,cashDelta=0,writer: Partial<WriterState>={}): PremiumUpdate<WriterState> => ({
    state:{...state,...writer,works:state.works.map(item=>item===work?{...item,...patch}:item),
      usedAge:life.age,used,earnings:state.earnings+Math.max(0,cashDelta)},text,cashDelta,
  });
  if (command==="start") {
    const result=applyWriterV1(life,state,id,input);
    if (!result) return null;
    const genre=target as Genre;
    return {...result,state:{...result.state,works:result.state.works.map(item=>item.id==="w"+state.nextId
      ? {...item,opened:life.age,deadline:life.age+plans[genre].years,factCheck:0} : item)}};
  }
  if (!work) return null;
  const plan=plans[work.genre];
  if (command==="extend") return update({deadline:life.age+Math.max(1,plan.years-1),polish:Math.max(0,work.polish-1)},
    t("Получаваш нов срок. Редакторът поиска още преработка.","You received another deadline. The editor requested another revision."));
  if (command==="factcheck") return update({factCheck:(work.factCheck??0)+1},selected.label,0,{craft:Math.min(100,state.craft+2)});
  if (command==="pitch") {
    const result=applyWriterV1(life,state,id,input);
    if (!result) return null;
    const offered=result.state.works.find(item=>item.id===work.id)?.stage==="offered";
    const terms=defaultTerms(work.genre);
    if (offered && work.genre!=="article" && pathRoll(life,"writer:publisher-rights:"+work.id+":"+work.pitches)<.39) {
      terms.adaptationRights="publisher";
      terms.advance=Math.round(terms.advance*1.27);
    }
    return {...result,state:{...result.state,works:result.state.works.map(item=>item.id===work.id?{...item,terms:offered?terms:undefined}:item)}};
  }
  if (command.startsWith("counter-")) {
    const terms=work.terms??defaultTerms(work.genre);
    const favorable=pathRoll(life,"writer:counter:"+work.id+":"+work.pitches) < .52+state.standing*.004;
    const newTerms={...terms,responded:true};
    if (favorable) {
      if (command==="counter-advance") {
        newTerms.advance=Math.round(terms.advance*1.36);
        newTerms.royalty=Math.max(0,terms.royalty-3);
      } else if (command==="counter-royalty") {
        newTerms.advance=Math.round(terms.advance*.79);
        newTerms.royalty=terms.royalty+5;
      } else {
        newTerms.adaptationRights=terms.adaptationRights==="author"?"publisher":"author";
        newTerms.advance=Math.round(terms.advance*(newTerms.adaptationRights==="author" ? .73 : 1.44));
      }
    }
    return update({terms:newTerms},favorable?t("Редакторът прие новите условия.","The editor accepted your counteroffer.")
      :t("Редакторът запази първоначалните условия.","The editor kept the original terms."));
  }
  if (command==="decline") return update({stage:"edited",terms:undefined},selected.label);
  if (command==="accept" || command==="publish") {
    const publisher=command==="accept";
    const terms=publisher?(work.terms??defaultTerms(work.genre)):undefined;
    const advance=terms?.advance??0;
    return update({stage:"published",quality:Math.min(100,releaseQuality(state,work)+(work.factCheck??0)*3),terms,
      channel:publisher?"publisher":"independent",releaseAge:life.age,editions:1,advanceDue:work.genre==="article"?0:advance,
      trust:state.trust??55},t("„"+work.title+"“ вече е публикувано.","“"+work.title+"” is now published."),
    publisher?advance:-plan.cost,{standing:Math.min(100,state.standing+2)});
  }
  if (command==="reading" || command==="interview" || command==="review") {
    const roll=pathRoll(life,"writer:media:"+work.id+":"+command);
    const reaction=Math.round(limit(roll*65+work.quality*.44+(state.trust??55)*.12,0,100));
    const coverage=reaction>=63?2:reaction>=36?1:0;
    const result=t(reaction>=63?"Публиката прие добре представянето.":reaction>=36?"Реакциите бяха смесени.":"Представянето привлече критика.",
      reaction>=63?"The audience welcomed the appearance.":reaction>=36?"Reactions were mixed.":"The appearance drew criticism.");
    return update({publicity:Math.min(5,work.publicity+coverage),acclaim:command==="review"?Math.max(work.acclaim,reaction):work.acclaim,
      media:[...(work.media??[]),{age:life.age,kind:command as "reading"|"interview"|"review",result:reaction}].slice(-30)},result,0,
    {standing:Math.round(limit(state.standing+(reaction>=63?4:reaction<36?-2:1),0,100)),
      trust:Math.round(limit((state.trust??55)+(reaction>=63?3:reaction<36?-4:0),0,100))});
  }
  if (command==="correct") {
    const recovered=Math.min(100,(state.trust??55)+(work.correctionsDue?11:5));
    return update({corrected:life.age,correctionsDue:false,trust:recovered,
      media:[...(work.media??[]),{age:life.age,kind:"correction" as const,result:recovered}].slice(-30)},
    t("Публикува поправка и посочи източника.","You published a correction and cited the source."),0,{trust:recovered});
  }
  if (command==="column") return update({serial:true},t("Редакцията прие рубриката ти.","The editor commissioned your regular column."));
  if (command.startsWith("rights-")) {
    const [,rawFormat,rawTerritory]=command.split("-");
    const format=rawFormat as Format;
    const territory=(rawTerritory??"bg") as Territory;
    const projectId="adapt-"+work.id+"-"+format+"-"+territory+"-"+life.age;
    const until=life.age+horizon[territory];
    const fee=Math.round(((format==="screen"?54_000:format==="voice"?24_000:31_000)+work.quality*470)*
      (territory==="bg"?1:territory==="europe"?1.3:1.58));
    return update({licenses:[...work.licenses,{format,territory,projectId,until,age:life.age,premiereAt:life.age+2,fee}]},
      t("Подписа лиценз за „"+work.title+"“ до "+until+" г.","You licensed “"+work.title+"” through age "+until+"."),fee);
  }
  if (command.startsWith("estate-")) return update({beneficiary:command.slice(7) as EstateHeir},
    t("Отбеляза получателя на авторските права в наследството.","You recorded the copyright beneficiary in your estate."));
  return applyWriterV1(life,state,id,input);
}

export function adaptationOpportunities(life: GameState, state?: WriterState) {
  const available: {id:string;title:string;medium:"screen"|"voice";due:number;deadline:number}[]=[];
  for (const work of state?.works??[]) for (const license of work.licenses) {
    if (!license.projectId || license.format==="translation" || license.premiere || license.until<life.age) continue;
    available.push({id:license.projectId,title:work.title,medium:license.format,
      due:Math.max(life.age,license.premiereAt??license.age+2),deadline:license.until});
  }
  return available;
}

export function adaptationStatus(state: WriterState | undefined, projectId: string) {
  if (!projectId.startsWith("adapt-")) return undefined;
  return state?.works.flatMap(work=>work.licenses).find(license=>license.projectId===projectId)?.premiere;
}

function settleAdaptation(life: GameState, work: Work, license: License, ended: boolean) {
  const id=license.projectId;
  if (!id || license.premiere || license.format==="translation") return {license};
  const actor=life.premium?.actor;
  const credit=actor?.credits.find(item=>item.projectId===id);
  const target=license.premiereAt??license.age+2;
  if (credit && credit.year===life.age) return {license:{...license,premiere:{age:life.age,cast:"player" as const}},
    ...(credit.receipts!==undefined&&{event:t("Премиера на „"+work.title+"“ с твое участие · критика "+credit.reviews+".",
      "Premiere of “"+work.title+"” with you in the cast · critics "+credit.reviews+".")})};
  if (!ended && target>life.age) return {license};
  const occupied=[actor?.contract,actor?.queued].some(contract=>contract?.id===id && contract.due<=license.until);
  if (!ended && occupied && license.until>life.age) return {license};
  return {license:{...license,premiere:{age:life.age,cast:"producer" as const}},
    event:t("Премиера на „"+work.title+"“ с резервния състав на продуцента.",
      "Premiere of “"+work.title+"” with the producer's backup cast.")};
}

export function closeWriterV2(life: GameState, previous: WriterState, ended: boolean): PremiumYear<WriterState> {
  const state=loadedWriter(life,previous);
  if (state.settledAge===life.age) return {state};
  const events: NonNullable<PremiumYear<WriterState>["events"]>[number][]=[];
  const eligible=ended?archiveHeirs(life):[];
  const estate: LiteraryEstate[]=ended?[]:state.estate??[];
  let cashDelta=0;
  let standing=state.standing;
  let trust=state.trust??55;
  const creator=life.premium?.creator;
  const promoBlock=creator?.crisis?.stage==="boycott" || creator?.crisis?.stage==="paused";
  const works=state.works.map(work=>{
    if (work.stage!=="published") {
      if (!ended && work.deadline===life.age && work.stage==="draft") events.push({id:work.id+".deadline",
        text:t("Срокът за „"+work.title+"“ изтича. Можеш да поискаш удължаване.","The deadline for “"+work.title+"” is expiring. You can request an extension.")});
      return work;
    }
    const add=(id: string,text: Text)=>events.push({id:work.id+"."+id,text});
    const {genre}=work;
    const plan=plans[genre];
    const first=work.seasons===0;
    const recognition=pathRoll(life,"writer:literary:"+work.id);
    const acclaim=first ? Math.max(work.acclaim,Math.round(limit(work.quality+(recognition-.5)*44,0,100))) : work.acclaim;
    const momentum=Math.pow(.66,Math.min(28,work.seasons));
    const markets={poetry:1.65, article:7.5, novel:8.1, nonfiction:7.25};
    const demand=pathRoll(life,"writer:market:"+work.id);
    const rediscovered=!first&&genre!=="article"&&work.seasons>=3&&work.quality>=55&&pathRoll(life,"writer:reissue:"+work.id)>.972;
    const promoted=promoBlock?0:creator?.releasePromotions?.filter(item=>
      (item.projectId===work.id || work.licenses.some(row=>row.projectId===item.projectId)) && item.age===life.age).reduce((sum,item)=>sum+item.views,0)??0;
    const [expanded,moneyFromRights]=work.licenses.reduce<[number,number]>(([reach,cash],license)=>{
      if (license.until<life.age||license.age>=life.age) return [reach,cash];
      const produced=license.premiere || license.format==="translation";
      const value=produced?Math.round((license.fee??0)*(.045+.07*demand)):0;
      return [reach+Number(Boolean(produced))*29,cash+value];
    },[0,0]);
    const readThisYear=genre!=="article" || first || work.serial || work.publicity>0 || promoted>0;
    const copies=readThisYear ? Math.max(0,Math.round((work.quality-32)*markets[genre]*momentum*(.14+demand*1.8)
      *(work.channel==="publisher"?1.19:.88) + work.publicity*29 + (promoted?Math.min(180,Math.round(Math.log10(1+promoted)*28)):0)
      +expanded+(rediscovered?620:0)+(work.serial?115:0))) : 0;
    const gross=work.channel==="publisher" ? copies*Math.round(genres[genre].margin*(work.terms?.royalty??10)/10) : copies*genres[genre].margin;
    const authorPay=work.channel==="publisher"?Math.max(0,gross-work.advanceDue):gross;
    const nextDue=Math.max(0,work.advanceDue-gross);
    const seriesPay=work.serial&&copies>=65?16_000:0;
    const reviewYear=first||rediscovered||work.editions>1&&work.publicity>0||copies>=plan.commercial;
    if (reviewYear) {
      const note=rediscovered?t("Преоткрито заглавие","Rediscovered title")
        :copies>=plan.commercial?t(genre==="article"?"Широк отзвук":"Бестселър",genre==="article"?"Wide readership":"Bestseller")
        :acclaim>=plan.literary?t("Литературно признание","Literary recognition")
        :copies<Math.round(plan.commercial*.12)?t("Слаб отзвук","Quiet reception"):t("Нови читатели","New readers");
      add("reviews",t(note.bg+" за „"+work.title+"“ · "+copies+" "+(genre==="article"?"прочитания.":"екземпляра."),
        note.en+" for “"+work.title+"” · "+copies+" "+(genre==="article"?"reads.":"copies.")));
      standing=Math.round(limit(standing+(acclaim>=plan.literary?9:copies>=plan.commercial?7:copies<=20?-2:2),0,100));
    }
    if (first&&genre!=="article"&&acclaim>=plan.literary+7&&pathRoll(life,"writer:honour:"+work.id)>.52) {
      add("honour",t("„"+work.title+"“ получи литературна награда.","“"+work.title+"” received a literary award."));
      standing=Math.min(100,standing+9);
    }
    const questioned=first&&genre==="article"&&work.corrected===undefined&&pathRoll(life,"writer:source:"+work.id)>.61;
    if (questioned) {
      trust=Math.max(0,trust-9);
      add("source",t("Читатели оспориха източник в твоята статия. Редакторът очаква отговор.",
        "Readers challenged a source in your article. Your editor is waiting for a response."));
    }
    const licenses=work.licenses.map(license=>{
      const completion=settleAdaptation(life,work,license,ended);
      if (completion.event) events.push({id:"premiere."+license.projectId,text:completion.event});
      return completion.license;
    });
    if (ended&&genre!=="article") {
      const holders: (EstateHeir|"estate")[]=work.beneficiary&&eligible.includes(work.beneficiary)?[work.beneficiary]
        :eligible.length?eligible:["estate"];
      estate.push({workId:work.id,title:work.title,shares:holders.map(heir=>({heir,fraction:1/holders.length})),
        licenses:licenses.filter(license=>license.until>=life.age).map(({format,territory,until})=>({format,territory:territory??"bg",until}))});
      add("estate",t("Права и действащи лицензи за „"+work.title+"“ преминават към наследството.",
        "Copyright and current licenses for “"+work.title+"” pass to the estate."));
    }
    cashDelta+=authorPay+moneyFromRights+seriesPay;
    return {...work,licenses,seasons:work.seasons+1,readers:work.readers+copies,advanceDue:nextDue,acclaim,publicity:0,
      correctionsDue:questioned||work.correctionsDue};
  });
  if (cashDelta) events.push({id:"royalties",text:t("Авторски приходи за годината "+money(cashDelta)+".",
    "Author earnings this year "+money(cashDelta)+".")});
  return {state:{...state,works,standing,trust,estate,settledAge:life.age,earnings:state.earnings+cashDelta},events,cashDelta};
}

export function writerInheritedRights(state?: WriterState): readonly LiteraryEstate[] {
  return state?.estate??[];
}

export function writerAgenda(life: GameState, state?: WriterState): PremiumAgendaEvent[] {
  const items: PremiumAgendaEvent[]=[];
  for (const work of state?.works??[]) {
    if (work.stage==="draft"&&work.deadline!==undefined&&work.deadline>=life.age) items.push({id:"writer.draft."+work.id,
      pack:"writer",action:"draft."+work.id,title:t(work.title,work.title),detail:plans[work.genre].label,
      cause:t("Редакционен срок","Editorial deadline"),dueAge:work.deadline,priority:"deadline",resources:["schedule"]});
    if (work.correctionsDue) items.push({id:"writer.correct."+work.id,pack:"writer",action:"correct."+work.id,title:t(work.title,work.title),
      detail:t("Редакторът очаква поправка.","The editor expects a correction."),
      cause:t("Оспорен източник","Source challenged"),dueAge:life.age,priority:"optional"});
    for (const license of work.licenses) if (license.projectId&&!license.premiere&&license.format!=="translation") {
      items.push({id:"writer.premiere."+license.projectId,pack:"writer",title:t(work.title,work.title),detail:formats[license.format],
        cause:t("Подписан лиценз","Signed adaptation license"),dueAge:Math.min(license.until,life.premium?.actor?.contract?.id===license.projectId
          ? life.premium.actor.contract.due : Math.max(life.age,license.premiereAt??license.age+2)),priority:"deadline"});
    }
  }
  return items;
}

export function settleWriterContactDeath(life: GameState, state: WriterState, person: PeopleId): WriterState {
  if (!state.works.some(work=>work.beneficiary)) return state;
  const heir: EstateHeir | undefined = person===life.lifeSystems.family.partner ? "partner" : person==="rumi"||person==="friend" ? person
    :isChild(person)&&life.lifeSystems.family.childProfiles.every((_,index)=>Boolean(life.deceased[`child-${index}`]))?"children":undefined;
  return {...state,works:state.works.map(work=>work.beneficiary &&
    (work.beneficiary===person || work.beneficiary===heir)?{...work,beneficiary:undefined}:work)};
}
export {settleWriterContactDeath as onWriterContactDeath};
