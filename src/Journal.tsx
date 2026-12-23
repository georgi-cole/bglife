import React, {useState} from "react";
import {healthCareStatus} from "./lifeHealth.ts";
import {getActions, getEstate, lifeHeirLabel, type GameState, type LifeActivityCategory} from "./engine.ts";
import {LifeTimeline} from "./LifeTimeline.tsx";
import {guidanceAction, yearGuidance, type GuidanceDestination} from "./lifeGuidance.ts";
import {lifeRecap} from "./lifeRecap.ts";
import {justiceShortcut} from "./justice.ts";
import {justiceTitle} from "./justiceState.ts";
import {maternityStatus} from "./maternity.ts";
import {endingCopy} from "./story.ts";
import {adoptionStatus, pregnancyStatus} from "./reproduction.ts";
import {canEndPregnancy} from "./pregnancyTimeline.ts";
import type {Language} from "./session.ts";
import {Icon,ageLabel,copy,money,town} from "./ui.tsx";
import {heirsForSuccession} from "./succession.ts";
import {companionsAtHome, restoreCompanions} from "./companions.ts";
import type {PeopleId} from "./peopleIdentity.ts";

type Props = {
  s: GameState;
  l: Language;
  onCityDecision: () => void;
  onWeddingDecision: () => void;
  onChildhoodDecision: () => void;
  onFamilyDecision: () => void;
  onAction: (id: string) => void;
  onReplay: () => void;
  onAlbum: () => void;
  onMore: (category?: LifeActivityCategory) => void;
  onEndPregnancy: () => void;
  onCareer: () => void;
  onJustice: () => void;
  onGuidance: (destination: GuidanceDestination) => void;
  onContinueHeir: (heir: PeopleId) => void;
};
export function Journal({s, l, onCityDecision, onWeddingDecision, onChildhoodDecision, onFamilyDecision, onAction, onReplay, onAlbum, onMore, onEndPregnancy, onCareer, onJustice, onGuidance, onContinueHeir}: Props) {
  const [selectedHeir, setSelectedHeir] = useState<PeopleId | null>(null);
  const actions = getActions(s);
  const ending = s.endReason === "chapter" ? endingCopy(s) : null;
  const health = healthCareStatus(s);
  const estate = s.finished ? getEstate(s) : null;
  const recap = s.finished ? lifeRecap(s) : null;
  const heirs = recap ? heirsForSuccession(s) : [];
  const heir = heirs.find(person => person.id === selectedHeir);
  const pets = s.death ? companionsAtHome(restoreCompanions(s)).map(pet => pet.name[l]).join(", ") : "";
  const pregnancy = s.finished ? null : pregnancyStatus(s);
  const maternity = maternityStatus(s);
  const adoptionOffer = !s.finished && s.lifeSystems.reproduction.adoption?.stage === "offer" ? adoptionStatus(s) : null;

  const justice = justiceShortcut(s);
  return <>
    {justice && <div className="journal-health-alert journal-family-alert">
      <span><strong>{justiceTitle(s)[l]}</strong></span>
      <button className="secondary-button" onClick={onJustice} data-testid="open-court">
        {justice[l]}<Icon name="next" size={15}/>
      </button>
    </div>}
    {health?.attention && <div className={"journal-health-alert " + (health.urgent?"urgent":"")} data-testid="health-care-alert">
      <span><strong>{health.title[l]}</strong><small>{health.detail[l]}</small></span>
      <button className="secondary-button" onClick={()=>onMore("hospital")}>{copy(l,"Болница","Hospital")}<Icon name="next" size={15}/></button>
    </div>}
    {pregnancy && <div className="journal-health-alert journal-family-alert pregnancy-status">
      <span><strong>{pregnancy[l]}</strong></span>
      <div className="pregnancy-status-actions">
        <button className="secondary-button" onClick={()=>onMore("family")}>{copy(l,"Семейство","Family")}<Icon name="next" size={15}/></button>
        {canEndPregnancy(s) && <button className="secondary-button pregnancy-end" onClick={onEndPregnancy}>{copy(l,"Прекъсване по желание","End the pregnancy")}</button>}
      </div>
    </div>}
    {maternity && <div className="journal-health-alert journal-family-alert" data-maternity-status>
      <span><strong>{maternity[l]}</strong></span>
      <button className="secondary-button" onClick={onCareer}>{copy(l,"Кариера","Career")}<Icon name="next" size={15}/></button>
    </div>}
    {adoptionOffer && <div className="journal-health-alert journal-family-alert">
      <span><strong>{copy(l,"Предложение за осиновяване","Adoption match")}</strong><small>{adoptionOffer[l]}</small></span>
      <button className="secondary-button" onClick={()=>onMore("adoption")}>{copy(l,"Виж","View")}<Icon name="next" size={15}/></button>
    </div>}
    <LifeTimeline s={s} l={l} onCityDecision={onCityDecision} onWeddingDecision={onWeddingDecision} onChildhoodDecision={onChildhoodDecision} onFamilyDecision={onFamilyDecision}
      currentNotice={yearGuidance(s).map(entry => <div className="journal-health-alert journal-family-alert" key={entry.id} data-guidance={entry.id}>
        <span><strong>{entry.title[l]}</strong><small>{entry.detail[l]}</small></span>
        <button className="secondary-button" onClick={() => onGuidance(entry.destination)}>{guidanceAction(entry.destination)[l]}<Icon name="next" size={15}/></button>
      </div>)}>
      {recap ? (
        <section className="story-card ending-card" data-testid="life-recap">
          <p className="section-kicker"><Icon name="album"/>{copy(l, "Епилог", "Epilogue")}</p>
          <h4>{recap.name[l]}</h4>
          <p className="story-body">{recap.summary[l]}</p>
          {ending && <p className="story-body">{ending.body[l]}</p>}
          {s.death && recap.end && <p className="story-body">{recap.end.text[l]}</p>}
          {recap.moments.length > 0 && <ul className="ending-moments" role="list">
            {recap.moments.map(moment => <li key={moment.age + "." + moment.id}>
              <small>{ageLabel(moment.age, l)} · {town(moment.city, l)}</small>
              <strong>{moment.title[l]}</strong>
              <span>{moment.text[l]}</span>
            </li>)}
          </ul>}
          {estate && estate.shares.length > 0 && <div className="estate-summary">
            <h5>{copy(l, "Наследство", "Estate")}</h5>
            {estate.shares.map(({heir, amount}) => <div className="stat-row" key={heir}><span>{lifeHeirLabel(s,heir)[l]}</span><b>{money(amount,l)}</b></div>)}
          </div>}
          {estate?.literaryRights && <div className="estate-summary">
            <h5>{copy(l, "Наследени авторски права", "Inherited literary rights")}</h5>
            {estate.literaryRights.map(work => <div className="stat-row" key={work.workId}>
              <b>{work.title}</b>
              <span>{work.shares.map(share => (share.heir === "estate" ? copy(l, "Наследство", "Estate")
                : lifeHeirLabel(s, share.heir)[l]) + " " + Math.round(share.fraction * 100) + "%").join(" · ")}</span>
            </div>)}
          </div>}
          {heirs.length > 0 && <details className="estate-summary" data-testid="web-succession">
            <summary>{copy(l, "Продължи като наследник", "Continue as an heir")}</summary>
            {heir ? <>
              <p>{heir.name[l]} · {ageLabel(heir.age, l)} · {money(heir.amount, l)}</p>
              {pets && <p>{copy(l, "Ще се грижиш за", "You’ll take care of")} {pets}.</p>}
              <div className="ending-actions">
                <button type="button" className="primary-button" data-testid="web-succession-confirm"
                  onClick={() => {setSelectedHeir(null); onContinueHeir(heir.id);}}>{copy(l, "Продължи", "Continue")}</button>
                <button type="button" className="secondary-button" onClick={() => setSelectedHeir(null)}>
                  {copy(l, "Избери друг наследник", "Choose another heir")}</button>
              </div>
            </> : <div className="ending-actions">{heirs.map(person => <button type="button" className="secondary-button" key={person.id}
              data-testid={"web-heir-" + person.id} onClick={() => setSelectedHeir(person.id)}>
              {person.name[l]} · {person.relation[l]} · {ageLabel(person.age, l)}
            </button>)}</div>}
          </details>}
          {heirs.length === 0 && pets && <p className="story-body">
            {copy(l, "Ветеринарният екип намери сигурен дом за", "The veterinary team found a safe home for")} {pets}.
          </p>}
          <div className="ending-actions">
            <button className="primary-button" onClick={onAlbum}>{copy(l, "Отвори албума", "Open your album")}<Icon name="right"/></button>
            <button className="secondary-button" data-testid="replay" onClick={onReplay}>{copy(l, "Изживей друга история", "Play another life")}</button>
          </div>
        </section>
      ) : actions.length > 0 && <details className="journal-actions" open={actions.some(action => action.id.startsWith("life.")) || undefined}>
        <summary><Icon name="journal" size={17}/>{copy(l, "Действия", "Activities")}<Icon name="down" size={15}/></summary>
        <div className="journal-action-list">
          {actions.map(action => <button type="button" key={action.id} data-action={action.id} onClick={() => onAction(action.id)}>{action.label[l]}<Icon name="next" size={14}/></button>)}
          <button type="button" onClick={()=>onMore()}>{copy(l,"Още дейности","More activities")}<Icon name="next" size={14}/></button>
        </div>
      </details>}
    </LifeTimeline>
  </>;
}
