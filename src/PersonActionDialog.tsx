import {useLayoutEffect,useRef,useState} from "react";
import {activityMoment} from "./activityMoments.ts";
import {getAvatarLook} from "./avatar.ts";
import {AvatarPortrait} from "./AvatarPortrait.tsx";
import {getPersonActivities,type GameState,type LifeActivityOption,type Memory,type Text} from "./engine.ts";
import {familyActivityLine,journalLine} from "./journalCopy.ts";
import {getLifeActivityDefinition,lifeActivityOption,type ActivityBranch} from "./lifeActivities.ts";
import {customGiftId,giftAmount} from "./peopleMoney.ts";
import {personAge,personAvatarTraits,personName,type PeopleId} from "./peopleIdentity.ts";
import type {Language} from "./session.ts";
import {Icon,NavigationButton,copy,money} from "./ui.tsx";
import { gameName } from "./brand.ts";
import "./person-action.css";

export type PersonActionFlow = {
  contact:PeopleId; seed:number; age:number; ids:string[]; branch?:ActivityBranch;
  outcome:{entry:Memory;title:Text;relationship:{before:number;after:number}|null}|null;
};

export function GameMark({ l }: { l: Language }) {
  return <span className="game-brand" aria-label={gameName[l]}>
    <svg viewBox="0 0 28 32" width="21" height="24" fill="none" aria-hidden="true">
      <path d="M3 5h22v12c0 6-4.5 10-11 13-6.5-3-11-7-11-13z" fill="#542d37" stroke="#ddb975" strokeWidth="1.2"/>
      <path d="m10 10 1-3 3 2 3-2 1 3zm5 3 4-1-1 4-2 2 2 3-1 3h-3l1-3-2-2-2 2v3H8l1-5 2-3-2-1-2 2-1-1 3-4 3 1 1-2zm4 6c3 0 3-2 2-3" fill="#e9bf74" stroke="#e9bf74" strokeWidth=".8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg><span>{gameName[l]}</span>
  </span>;
}

function SpendPreview({option,l}: {option:LifeActivityOption;l:Language}) {
  if (option.cashDelta >= 0) return null;
  return <span className="action-spend">
    <span><Icon name="wallet" size={14}/>{money(-option.cashDelta,l)}</span>
  </span>;
}
export function PersonActionDialog({flow,life,l,onClose,onChoose}: {
  flow:PersonActionFlow;life:GameState;l:Language;onClose:()=>void;onChoose:(id:string)=>void;
}) {
  const ref=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null);
  const [gift,setGift]=useState("");
  const t=(bg:string,en:string)=>copy(l,bg,en);
  const options=!flow.outcome&&life.seed===flow.seed&&life.age===flow.age
    ?getPersonActivities(life,flow.contact).filter(option=>flow.ids.includes(option.id)):[];
  const confirmation=options.length===1&&options[0].confirm?options[0]:null;
  const cents=options.length>0&&flow.branch?.id==="give-money"?giftAmount(gift):null;
  const giftDefinition=cents===null?undefined:getLifeActivityDefinition(customGiftId(flow.contact,cents));
  const giftOption=giftDefinition&&lifeActivityOption(life,giftDefinition);
  const stage=flow.outcome?"outcome":confirmation?"confirm":"choose";
  const title=flow.outcome?.title[l]??confirmation?.label[l]??flow.branch?.label[l]??t("Действие","Activity");
  const contact=personName(life,flow.contact)[l];
  const portrait=getAvatarLook(personAvatarTraits(life,flow.contact),personAge(life,flow.contact)??life.age);
  const outcome=flow.outcome?.entry;
  const prefix=contact+" · ";
  const original=outcome?.text[l];
  const result=outcome && (familyActivityLine(outcome,l,life) ?? activityMoment(outcome,life.seed,false)?.[l]
    ?? (flow.branch?.id==="conversation"||flow.branch?.id==="compliment" ? journalLine(outcome,l,life.birthFamily)
      : original?.startsWith(prefix) ? original.slice(prefix.length) : original));
  const relation=flow.outcome?.relationship;
  const wentDown=relation ? relation.after<relation.before : false;
  const reactionLabel=wentDown ? t("Връзката се влоши","Relationship worsened") : t("Връзката се подобри","Relationship improved");
  useLayoutEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    dialog.showModal();
    return ()=>{if(dialog.open)dialog.close();};
  },[]);
  useLayoutEffect(()=>{
    if(ref.current)ref.current.scrollTop=0;
    heading.current?.focus({preventScroll:true});
  },[stage,outcome]);

  return <dialog ref={ref} className="modal-card person-action-dialog" aria-labelledby="person-action-heading"
    aria-describedby={outcome ? "person-action-result" : confirmation ? "person-action-confirmation" : undefined} data-action-phase={stage}
    onCancel={e=>{e.preventDefault();onClose();}}
    onClick={e=>{
      if(!outcome||e.target!==e.currentTarget)return;
      const {left,right,top,bottom}=e.currentTarget.getBoundingClientRect();
      if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)onClose();
    }}>
    <header className="person-dialog-top">
      <div className="person-dialog-identity"><AvatarPortrait look={portrait} region="badge" className="person-dialog-avatar"/><span>{contact}</span></div>
      <NavigationButton label={t("Затвори","Close")} onClick={onClose}/>
    </header>
    <div className="person-dialog-body">
      <h2 id="person-action-heading" ref={heading} tabIndex={-1}>{title}</h2>
      {stage==="choose" && (options.length>0?<div className="person-action-options">{options.map(option=>
        <button type="button" key={option.id} className="person-action-option" data-person-option={option.id}
          disabled={Boolean(option.blocked)} onClick={()=>onChoose(option.id)}>
          <span><strong>{option.label[l]}</strong><small>{option.description[l]}</small>
            <SpendPreview option={option} l={l}/>
            {option.blocked&&<small className="person-dialog-lock">{option.blocked[l]}</small>}
          </span>
          <span className="person-option-arrow"><Icon name={option.blocked?"key":"next"} size={16}/></span>
        </button>)}
        {flow.branch?.id==="give-money" && <div className="person-custom-gift">
          <label htmlFor="person-gift-amount">{t("Друга сума в евро","Custom amount in euros")}</label>
          <input id="person-gift-amount" value={gift} onChange={event=>setGift(event.target.value)} inputMode="decimal" maxLength={17}
            placeholder={t("Например 12,50","For example, 12.50")}/>
          {giftOption?.blocked && <small className="person-dialog-lock">{giftOption.blocked[l]}</small>}
          <button type="button" className="primary-button" disabled={!giftOption||Boolean(giftOption.blocked)}
            onClick={()=>{if(giftOption&&!giftOption.blocked)onChoose(giftOption.id);}}>
            {cents===null?t("Дай сумата","Give amount"):t("Дай ","Give ")+money(cents,l)}
          </button>
        </div>}
      </div>:<p className="person-dialog-lock">{t("Вариантите вече не са достъпни.","These choices are no longer available.")}</p>)}
      {confirmation && <>
        <p id="person-action-confirmation">{confirmation.description[l]}</p>
        {confirmation.blocked&&<p className="person-dialog-lock">{confirmation.blocked[l]}</p>}
        <div className="person-dialog-confirm-actions">
          <button type="button" className="secondary-button" onClick={onClose}>{t("Назад","Back")}</button>
          <button type="button" className="primary-button" disabled={Boolean(confirmation.blocked)}
            onClick={()=>onChoose(confirmation.id)}>{t("Потвърди","Confirm")}</button>
        </div>
      </>}
      {outcome && <>
        <p id="person-action-result" className="person-dialog-result">{result}</p>
        {relation && <div className="person-reaction" data-direction={wentDown?"down":"up"}>
          <span id="person-reaction-label">{reactionLabel}</span>
          <meter aria-labelledby="person-reaction-label" min={0} max={100} value={relation.after}/>
        </div>}
        <button type="button" className="person-dialog-done" onClick={onClose}>{t("Продължи","Continue")}<Icon name="next" size={14}/></button>
      </>}
    </div>
  </dialog>;
}
