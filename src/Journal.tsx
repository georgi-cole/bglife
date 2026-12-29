import React from "react";
import {healthCareStatus} from "./lifeHealth.ts";
import {sexualHealthFollowUp} from "./lifeCare.ts";
import {getActions, type GameState, type LifeActivityCategory, type LifeActivityOption} from "./engine.ts";
import {LifeEpilogue} from "./LifeEpilogue.tsx";
import {farewellOptions,recentContactLosses} from "./lifeLoss.ts";
import {getAvatarLook} from "./avatar.ts";
import {AvatarPortrait} from "./AvatarPortrait.tsx";
import {personAvatarTraits,type PeopleId} from "./peopleIdentity.ts";
import {LifeTimeline} from "./LifeTimeline.tsx";
import {guidanceAction, journalGuidance, type GuidanceDestination} from "./lifeGuidance.ts";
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
import {Icon,copy,lifeStatLabels,money} from "./ui.tsx";

type Props = {
  s: GameState;
  l: Language;
  onCityDecision: () => void;
  onWeddingDecision: () => void;
  onChildhoodDecision: () => void;
  onFamilyDecision: () => void;
  onAction: (id: string) => void;
  onPerson: (id: PeopleId) => void;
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
export function Journal({s, l, onCityDecision, onWeddingDecision, onChildhoodDecision, onFamilyDecision, onAction, onPerson, onReplay, onAlbum, onMemorial, onFamilyLetter, onNight, onNightAction,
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
  const losses = recentContactLosses(s);
  return <>
    {losses.map(loss => {
      const { name, memorial, relationship, person } = loss.deathNotice;
      const { plans, attendance } = farewellOptions(s, loss);
      const choices = (options: LifeActivityOption[]) => <div className="farewell-actions">
        {options.map(option => <button key={option.id} type="button" className="farewell-choice"
          data-testid={option.id} disabled={Boolean(option.blocked)} title={option.blocked?.[l]} onClick={() => onAction(option.id)}>
          {option.label[l]}{option.cashDelta < 0 && " · " + money(-option.cashDelta, l)}
        </button>)}
      </div>;
      return <aside key={loss.id} className={memorial ? "journal-bereavement" : "journal-death-note"}
        data-testid={memorial ? "journal-bereavement" : "journal-death-note"}>
        {memorial ? <>
          <div className="bereavement-rule" aria-hidden="true"><span /></div>
          <button type="button" className="bereavement-profile" onClick={() => onPerson(person)}
            aria-label={copy(l, "Виж профила", "View profile") + " · " + name[l]}>
            <AvatarPortrait region="badge" className="bereavement-portrait"
              look={getAvatarLook(personAvatarTraits(s, person), s.deceased[person]?.age ?? 0)} />
            <span className="bereavement-copy">
              <small>{copy(l, "В памет на", "In memory of")}</small>
              <strong>{name[l]}</strong>
              <span>{relationship[l]} · {loss.text[l]}</span>
            </span>
            <Icon name="next" size={16}/>
          </button>
          <div className="bereavement-impact">{(["joy", "health"] as const).map(stat => {
            const delta = loss.statsDelta?.[stat];
            return delta ? <span key={stat}>{statLabels[stat]} {delta}</span> : null;
          })}</div>
        </> : <p><strong>{loss.title[l]}</strong> <span>{relationship[l]} · {loss.text[l]}</span></p>}
        {plans.length > 0 && <details className="farewell-plan">
          <summary>{copy(l, "Уреди прощаването", "Plan the farewell")}<Icon name="down" size={14}/></summary>
          {choices(plans)}
        </details>}
        {attendance.length > 0 && choices(attendance)}
      </aside>;
    })}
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
      visibleNotices={new Set(losses.map(loss => loss.id))}
      currentNotice={<>
        {journalGuidance(s, premiumOwned).map(entry => <div className="journal-health-alert journal-family-alert" key={entry.id}
          data-guidance={entry.id} data-testid={entry.destination === "workplace" ? "journal-open-work" : undefined}>
          <span><strong>{entry.title[l]}</strong><small>{entry.detail[l]}</small></span>
          <button type="button" className="secondary-button" onClick={() => onGuidance(entry.destination)}>{guidanceAction(entry.destination)[l]}<Icon name="next" size={15}/></button>
        </div>)}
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
