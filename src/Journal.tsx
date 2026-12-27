import React from "react";
import {healthCareStatus} from "./lifeHealth.ts";
import {sexualHealthFollowUp} from "./lifeCare.ts";
import {getActions, type GameState, type LifeActivityCategory} from "./engine.ts";
import {LifeEpilogue} from "./LifeEpilogue.tsx";
import {recentBereavements} from "./lifeLoss.ts";
import {LifeTimeline} from "./LifeTimeline.tsx";
import {guidanceAction, yearGuidance, type GuidanceDestination} from "./lifeGuidance.ts";
import {justiceShortcut} from "./justice.ts";
import {justiceTitle} from "./justiceState.ts";
import {maternityStatus} from "./maternity.ts";
import {adoptionStatus, pregnancyStatus} from "./reproduction.ts";
import {canEndPregnancy,pregnancyProgress} from "./pregnancyTimeline.ts";
import {vampireFamilyLetter} from "./premiumVampire.ts";
import {NightJournal} from "./NightLifeScreen.tsx";
import {PremiumCareerJournal} from "./PremiumCareer.tsx";
import type {PremiumCareerId} from "./premiumCareers.ts";
import type {PremiumProduct} from "./premiumModel.ts";
import type {NightSection} from "./nightLife.ts";
import type {Language} from "./session.ts";
import {Icon,copy,lifeStatLabels} from "./ui.tsx";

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
  onMemorial: () => void;
  onFamilyLetter: (action: string) => void;
  onNight?: (section?: NightSection) => void;
  onNightAction: (id: string) => void;
  premiumOwned: readonly PremiumProduct[];
  onOpenCareer: (pack: PremiumCareerId, id?: string) => void;
  onMore: (category?: LifeActivityCategory) => void;
  onEndPregnancy: () => void;
  onPregnancyPlan: (choice: number) => void;
  onCareer: () => void;
  onJustice: () => void;
  onGuidance: (destination: GuidanceDestination) => void;
};
export function Journal({s, l, onCityDecision, onWeddingDecision, onChildhoodDecision, onFamilyDecision, onAction, onReplay, onAlbum, onMemorial, onFamilyLetter, onNight, onNightAction,
  premiumOwned, onOpenCareer, onMore, onEndPregnancy, onPregnancyPlan, onCareer, onJustice, onGuidance}: Props) {
  const actions = getActions(s);
  const health = healthCareStatus(s);
  const sexualHealth = sexualHealthFollowUp(s);
  const letter = vampireFamilyLetter(s);
  const pregnancy = s.finished ? null : pregnancyStatus(s);
  const maternity = maternityStatus(s);
  const progress = pregnancyProgress(s);
  const adoptionOffer = !s.finished && s.lifeSystems.reproduction.adoption?.stage === "offer" ? adoptionStatus(s) : null;

  const justice = justiceShortcut(s);
  const statLabels = lifeStatLabels(l);
  return <>
    {recentBereavements(s).map(loss => <aside className="journal-bereavement" key={loss.id} data-testid="journal-bereavement">
      <span>{copy(l, "В памет на", "In memory of")}</span>
      <strong>{loss.bereavement.name[l]}</strong>
      <p>{loss.bereavement.relationship[l]} · {loss.text[l]}</p>
      <ul>{(["joy", "health"] as const).map(stat => {
        const delta = loss.statsDelta?.[stat];
        return delta ? <li key={stat}>{statLabels[stat]} {delta}</li> : null;
      })}</ul>
    </aside>)}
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
      <span><strong>{progress?.moment.title[l] ?? pregnancy[l]}</strong>
        {progress && <small>{progress.moment.text[l]}</small>}
        {progress?.scan && <small>{progress.scan.title[l]} · {progress.scan.text[l]}</small>}
        {progress?.plan && <small>{progress.plan.text[l]}</small>}
      </span>
      <div className="pregnancy-status-actions">
        {progress?.options.map((plan, index) => <button key={plan.label.en} className="secondary-button"
          onClick={() => onPregnancyPlan(index)}>{plan.label[l]}</button>)}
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
      currentNotice={<>
        {onNight && <NightJournal life={s} l={l} onOpen={onNight} onSelect={onNightAction}/>}
        <PremiumCareerJournal life={s} l={l} owned={premiumOwned} onOpen={onOpenCareer}/>
        {sexualHealth && <div className="journal-health-alert journal-family-alert" data-guidance="sexual-health">
          <span><strong>{sexualHealth.title[l]}</strong><small>{sexualHealth.detail[l]}</small></span>
          <button type="button" className="secondary-button" onClick={() => onMore("hospital")}>
            {copy(l, "Към болницата", "Open Hospital")}<Icon name="next" size={15}/>
          </button>
        </div>}
        {letter && <div className="journal-health-alert journal-family-alert" data-guidance="family-letter" data-testid="family-letter">
          <span><strong>{letter.title[l]}</strong><small>{letter.detail[l]}</small></span>
          <button type="button" className="secondary-button" onClick={() => onFamilyLetter(letter.action)}>
            {letter.button[l]}<Icon name="next" size={15}/>
          </button>
        </div>}
        {yearGuidance(s).map(entry => <div className="journal-health-alert journal-family-alert" key={entry.id} data-guidance={entry.id}>
          <span><strong>{entry.title[l]}</strong><small>{entry.detail[l]}</small></span>
          <button className="secondary-button" onClick={() => onGuidance(entry.destination)}>{guidanceAction(entry.destination)[l]}<Icon name="next" size={15}/></button>
        </div>)}
      </>}>
      {s.finished ? <LifeEpilogue life={s} l={l} onAlbum={onAlbum} onReplay={onReplay}
        onMemorial={s.death ? onMemorial : undefined}/>
      : actions.length > 0 && <details className="journal-actions" open={actions.some(action => action.id.startsWith("life.")) || undefined}>
        <summary><Icon name="journal" size={17}/>{copy(l, "Действия", "Activities")}<Icon name="down" size={15}/></summary>
        <div className="journal-action-list">
          {actions.map(action => <button type="button" key={action.id} data-action={action.id} onClick={() => onAction(action.id)}>{action.label[l]}<Icon name="next" size={14}/></button>)}
          <button type="button" onClick={()=>onMore()}>{copy(l,"Още дейности","More activities")}<Icon name="next" size={14}/></button>
        </div>
      </details>}
    </LifeTimeline>
  </>;
}
