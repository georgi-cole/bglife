import { vampirePersonActions } from "./premiumVampire.ts";
import { NightOptions } from "./NightLifeScreen.tsx";
import {useLayoutEffect,useRef,useState} from "react";
import {currentCaregiver} from "./birthFamily.ts";
import {AvatarPortrait} from "./AvatarPortrait.tsx";
import {contactDetails} from "./contactLives.ts";
import {getAvatarLook} from "./avatar.ts";
import {getLifeActivities,getPersonActivities,type GameState,type LifeActivityOption} from "./engine.ts";
import {datingProfiles,lifeNavigationCopy} from "./activityNavigation.ts";
import {personAvatarTraits,personCity,personName,type PeopleId} from "./peopleIdentity.ts";
import {getPeople,type Person} from "./peopleDirectory.ts";
import {deathCauses} from "./mortality.ts";
import {pregnancyStatus} from "./reproduction.ts";
import {marriageSummary} from "./maritalFinances.ts";
import {childSuccessionLabel,livingHeirs} from "./succession.ts";
import {SuccessionDialog} from "./LifeEpilogue.tsx";
import type {Language} from "./session.ts";
import {Icon,MenuTitle,ageLabel,copy,money,town,type IconName} from "./ui.tsx";
import "./people.css";

function RelationshipMeter({score}: {score:NonNullable<Person["score"]>}) {
  return <meter className="people-meter" aria-label={score.label} min={0} max={100} value={score.value}
    data-level={score.value<25?"poor":score.value<45?"strained":score.value<60?"neutral":"good"}/>;
}

function Portrait({person,life}: {person:Person;life:GameState}) {
  return <AvatarPortrait region="badge" className="people-portrait" look={getAvatarLook(personAvatarTraits(life,person.id),person.portraitAge)}/>;
}

const actionIcons: Record<string,IconName> = {
  "voice-note":"phone", coffee:"food", game:"video", gaming:"video", basketball:"bolt", meme:"photo", cinema:"video",
  feedback:"journal", advice:"phone", "video-call":"phone", takeaway:"food", concert:"music", "check-in":"phone",
  park:"leaf", bedtime:"journal", playground:"sun", "board-game":"sparkle", skate:"shoes",
  compliment:"sparkle", conversation:"people", gift:"bag", "give-money":"wallet", "ask-money":"wallet",
  walk:"places", fitness:"bolt", insult:"bolt", argue:"live", persuade:"heart", intimacy:"heart",
  "family-time":"heart", "family-story":"journal", "family-advice":"people", "family-help":"heart",
  "family-recipe":"food", "family-album":"photo", "remote-message":"phone", "remote-parcel":"bag", visit:"places", wedding:"heart", "hold-hands":"heart", "first-kiss":"heart", kiss:"heart",
  "inside-joke":"sparkle", "sunday-ritual":"clock", "future-together":"people",
  "call-off-engagement":"back", separate:"back", divorce:"back",
};

function ActionRow({options,l,onClick}: {options:LifeActivityOption[];l:Language;onClick:()=>void}) {
  const action=options[0],branch=action.branch;
  const symbol=actionIcons[branch?.id??action.id.split(".")[2]]??"people";
  const single=options.length===1;
  const blocked=single&&action.blocked;
  const label = branch && (!single || branch.id === "persuade") ? branch.label : action.label;
  return <button type="button" className="people-action" data-action-group={branch?.id} aria-disabled={!!blocked}
    onClick={()=>{if(!blocked)onClick()}}>
    <span className="people-action-icon"><Icon name={symbol} size={20}/></span>
    <span className="people-action-copy">
      <strong>{label[l]}</strong>
      {single&&action.cashDelta<0&&<span className="people-action-cost">
        <span><Icon name="wallet" size={13}/>{money(-action.cashDelta,l)}</span>
      </span>}
      {blocked&&<small className="people-action-blocked">{blocked[l]}</small>}
    </span>
    <Icon name={blocked?"key":"next"} size={16}/>
  </button>;
}

export function People({s,l,initialPerson,onFamily,onDating,onLegacy,onTree,onClose,closeLabel,onActivity,onSwitchHeir,onNight}: {
  s:GameState;l:Language;initialPerson?:PeopleId;onFamily:()=>void;onDating:()=>void;onLegacy:()=>void;onTree:()=>void;onClose:()=>void;closeLabel:string;onActivity:(contact:PeopleId,options:LifeActivityOption[])=>void;onSwitchHeir:(heir:PeopleId)=>void;onNight?:(action:string)=>void;
}) {
  const [selected,setSelected]=useState<PeopleId|null>(initialPerson ?? null);
  const [confirmHandoff,setConfirmHandoff]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const shouldFocus=useRef(false);
  const t=(bg:string,en:string)=>copy(l,bg,en);
  const groups=getPeople(s,l);
  const adultLinks = !s.finished && groups.some(group => group.dating);
  const canDate = adultLinks && datingProfiles(getLifeActivities(s)).length > 0;
  const person=groups.flatMap(group=>group.people).find(row=>row.id===selected);
  const heir=person?livingHeirs(s).find(candidate=>candidate.id===person.id):undefined;
  const {partner}=s.lifeSystems.family;
  const pregnancy=pregnancyStatus(s);
  const finances = person && person.id === partner ? marriageSummary(s) : null;
  const actions=person?getPersonActivities(s,person.id):[];
  const nightActions=person&&onNight?vampirePersonActions(s,s.premium?.vampire,person.id):[];
  const details=person&&!person.death?contactDetails(s,person.id):null;
  const partnerId=details?.relationship?.partner;
  const relationship=details?.relationship;
  const children=details?.children??[];
  const received=person?s.lifeSystems.assets.transfers?.filter(transfer=>transfer.recipient===person.id)??[]:[];
  const actionRows=new Map<string,LifeActivityOption[]>();
  for(const action of actions){
    const key=action.branch?.id??action.id;
    const row=actionRows.get(key);
    if(row)row.push(action);
    else actionRows.set(key,[action]);
  }

  useLayoutEffect(()=>{
    if(!shouldFocus.current)return;
    shouldFocus.current=false;
    const viewport=heading.current?.closest(".game-layout");
    if(viewport)viewport.scrollTop=0;
    heading.current?.focus({preventScroll:true});
  },[selected]);

  function openPerson(id:PeopleId|null) {
    shouldFocus.current=true;
    setConfirmHandoff(false);
    setSelected(id);
  }

  return <section className="people-screen" aria-labelledby="people-heading">
    <header className="more-heading">
      <MenuTitle back={!!person} onClose={person?()=>openPerson(null):onClose}
        closeLabel={person?t("Назад към Хора","Back to People"):closeLabel}>
        <h1 id="people-heading" ref={heading} tabIndex={-1}>{person?t("Профил","Profile"):t("Хора","People")}</h1>
      </MenuTitle>
    </header>
    {person ? <>
      <div className="people-profile">
        <Portrait person={person} life={s}/>
        <div className="people-profile-copy">
          <h2>{person.name}</h2>
          <small>{person.death ? person.status : ageLabel(person.portraitAge,l) + " · " + person.status + " · " + town(personCity(s,person.id),l)}</small>
          {person.death && <small>{deathCauses[person.death.cause][l]}</small>}
          {details?.education && <small>{details.education[l]}</small>}
          {details?.work && <small>{details.work[l]}</small>}
          {details?.formerWork && <small>{details.formerWork[l]}</small>}
          {partnerId && <small>{s.deceased[partnerId]
            ? t("Партньорът е починал", "Partner has died")
            : (relationship?.married ? t("В брак с ", "Married to ") : t("Във връзка с ", "In a relationship with ")) + personName(s,partnerId)[l]}</small>}
          {finances && <small>{finances[l]}</small>}
          {children.length>0 && <small>{t("Деца", "Children")} · {children.map(child=>child.name[l].split(" ")[0]).join(", ")}</small>}
          {person.score&&<RelationshipMeter score={person.score}/>}
        </div>
      </div>
      {!!details?.biography.length && <section className="people-biography">
        <h2 className="people-group-heading">{t("Живот и семейство", "Life and family")}</h2>
        {details.biography.map(line => <p key={line.en}>{line[l]}</p>)}
      </section>}
      {received.length > 0 && <section className="people-transfers" aria-labelledby="people-transfers-title">
        <h2 id="people-transfers-title" className="people-group-heading">{t("Получени притежания","Received assets")}</h2>
        <ul>{received.map(({item,age},index)=><li key={index}>
          <span>{item[l]}</span><small>{ageLabel(age,l)}</small>
        </li>)}</ul>
      </section>}
      {onNight && nightActions.length > 0 && <section className="night-context" aria-labelledby="person-night-heading">
        <h2 id="person-night-heading">{t("След полунощ","After Midnight")}</h2>
        <NightOptions actions={nightActions} l={l} onSelect={onNight}/>
      </section>}
      {!person.death && <section className="people-actions" aria-labelledby="people-actions-title">
        <h2 id="people-actions-title" className="people-group-heading">
          {t("Действия","Activities")}
        </h2>
        {heir && <button type="button" className="people-action people-action-handoff" aria-haspopup="dialog"
          data-testid="person-switch-to-child" onClick={()=>setConfirmHandoff(true)}>
          <span className="people-action-icon"><Icon name="people" size={20}/></span>
          <span className="people-action-copy"><strong>{childSuccessionLabel[l]}</strong></span>
          <Icon name="next" size={16}/>
        </button>}
        {[...actionRows].map(([key,options])=><div className="people-action-entry" key={key}>
          <ActionRow options={options} l={l} onClick={()=>onActivity(person.id,options)}/>
        </div>)}
      </section>}
    </> : <div className="people-directory">
      {canDate && <PeopleShortcut icon="heart" label={lifeNavigationCopy.dating[l]} onOpen={onDating} testId="open-dating" />}
      {adultLinks && <>
        <PeopleShortcut icon="people" label={lifeNavigationCopy.family[l]} onOpen={onFamily} testId="open-family-activities"
          detail={pregnancy?.[l] ?? (!partner ? t("Без връзка","Single") : undefined)} />
        <PeopleShortcut icon="journal" label={lifeNavigationCopy.legacy[l]} onOpen={onLegacy} testId="open-legacy" />
      </>}
      <button type="button" className="people-row people-tree-link" data-testid="open-family-tree"
        aria-haspopup="dialog" onClick={onTree}>
        <span className="people-family-icon"><Icon name="people" size={21}/></span>
        <span className="people-row-copy"><strong>{t("Родословно дърво","Family tree")}</strong></span>
        <Icon name="next" size={16}/>
      </button>
      {s.birthFamily && s.age < 18 && !currentCaregiver(s) && <p className="people-care-note">
        {t("За теб се грижи приемно семейство.","A foster family is looking after you.")}
      </p>}
      {groups.map(group=>{
        if(!group.people.length)return null;
        return <section className="people-group" key={group.title}>
          <h2 className="people-group-heading">{group.title}</h2>
          {group.people.map(row=><button type="button" className="people-row" key={row.id} data-person={row.id} onClick={()=>openPerson(row.id)}>
            <Portrait person={row} life={s}/>
            <span className="people-row-copy">
              <strong>{row.name}</strong><small>{row.status}{!row.death && " · " + town(personCity(s,row.id),l)}</small>
              {row.score&&<RelationshipMeter score={row.score}/>}
            </span>
            <Icon name="next" size={16}/>
          </button>)}
        </section>;
      })}
    </div>}
    {confirmHandoff && heir && <SuccessionDialog l={l} heirs={[heir]} target={heir.id} living
      onClose={()=>setConfirmHandoff(false)} onContinue={onSwitchHeir}/>}
  </section>;
}

function PeopleShortcut({ icon, label, detail, onOpen, testId }: {
  icon: "people" | "heart" | "journal"; label: string; detail?: string; onOpen: () => void; testId: string;
}) {
  return <button type="button" className="people-row people-family-link" data-testid={testId} onClick={onOpen}>
    <span className="people-family-icon"><Icon name={icon} size={21}/></span>
    <span className="people-row-copy"><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
    <Icon name="next" size={16}/>
  </button>;
}
