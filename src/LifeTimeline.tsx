import React, { type ReactNode } from "react";
import { getCityOpportunity, type GameState, type Memory } from "./engine.ts";
import { cityEventDate } from "./cityLife.ts";
import { guestSceneLabel } from "./guestEvents.ts";
import { familyActivityLine, isJournalMilestone, journalLine } from "./journalCopy.ts";
import { childhoodDecision, familyDecision, weddingDecision } from "./journalDecisions.ts";
import { journalSceneHeading, presentJournalYear } from "./journalPresentation.ts";
import { contactNewsCopy } from "./contactNewsCopy.ts";
import { nationalBulletins } from "./nationalNews.ts";
import { quietYear } from "./everydayEvents.ts";
import { activityMoment } from "./activityMoments.ts";
import type { Language } from "./session.ts";
import { Icon, copy, lifeStatLabels, money, occupation, town } from "./ui.tsx";

const ageTitle = (age: number, l: Language) => l === "bg" ? age + (age === 1 ? " година" : " години") : "Age " + age;

function signedMoney(amount: number, l: Language) {
  return (amount > 0 ? "+" : "") + money(amount, l);
}

function StatChanges({ delta, l }: { delta: Memory["statsDelta"]; l: Language }) {
  if (!delta) return null;
  const labels = lifeStatLabels(l);
  return <>{(Object.keys(labels) as Array<keyof typeof labels>).map(key => {
    const change = delta[key];
    return change ? <span key={key} className={change > 0 ? "life-stat-up" : "life-stat-down"}>
      {labels[key]} {change > 0 ? "+" : ""}{change}
    </span> : null;
  })}</>;
}

const hasStatChanges = (delta: Memory["statsDelta"]) => Object.values(delta ?? {}).some(Boolean);

function LifeEvent({ event, l, life, latestWithId, featured = false, children }: {
  event: Memory; l: Language; life: GameState; latestWithId: boolean; featured?: boolean; children?: ReactNode;
}) {
  const personEvent = event.kind === "action" && event.id.startsWith("people.");
  const cityResult = event.kind === "action" && event.id.startsWith("city-life.");
  const guestScene = event.cityEvent?.id.startsWith("guest-");
  const guestResult = cityResult && event.id.includes(".guest-");
  const decisionResult = event.kind === "choice" || cityResult;
  const pregnancyEvent = event.kind === "event" && (event.id.startsWith("pregnancy-") || (event.id === "birth" && event.age > 0));
  const familyEvent = pregnancyEvent || event.id === "relationship-anniversary" || event.id === "wedding-anniversary" || event.id.startsWith("maternity-");
  const focusable = latestWithId && (event.decision || personEvent || decisionResult || familyEvent
    || (event.kind === "action" && /^(city-life|asset|bank)\./.test(event.id)));
  const sceneHeading = journalSceneHeading(event, featured)?.[l];
  const eventDate = event.cityEvent && cityEventDate(event.cityEvent)?.[l];
  const detail = contactNewsCopy(life, event)?.[l] ?? familyActivityLine(event, l, life) ?? activityMoment(event, life.seed)?.[l];
  const line = detail ?? journalLine(event, l, life.birthFamily);
  const original = event.text[l];
  const showTitle = event.kind === "choice" || Boolean(event.decision);
  const showOriginal = !detail && original !== line;
  const impact = event.workImpact;
  const hasChanges = event.movedTo || event.startedCareer || event.cashDelta !== 0
    || hasStatChanges(event.statsDelta) || impact?.performance || impact?.relationship || impact?.career?.length;
  const content = isJournalMilestone(event) ? <strong>{line}</strong> : <span>{line}</span>;

  return <li className={"life-event" + (featured ? " life-event-featured" : "")} data-decision-result={decisionResult || undefined}
    id={focusable ? "life-event-" + event.age + "-" + event.id : undefined}
    tabIndex={focusable ? -1 : undefined} data-person-event={personEvent || undefined} data-event-id={event.id}>
    {sceneHeading && <div className="life-event-heading">
      <h3>{sceneHeading}</h3>
      {eventDate && <small>{eventDate}</small>}
      {guestScene && <small>{guestSceneLabel[l]}</small>}
    </div>}
    {familyEvent && <span className="family-event-title">{event.title[l]}</span>}
    {showTitle || showOriginal || hasChanges ? <details className="life-event-disclosure">
      <summary className={"life-event-line" + (event.decision ? " work-decision-line" : "")}>
        {event.decision && <Icon name={guestScene || guestResult ? "sparkle" : "bag"} size={14}/>}
        {content}<Icon name="down" size={12}/>
      </summary>
      <div className="life-event-detail">
        {guestResult && <p>{guestSceneLabel[l]}</p>}
        {showTitle && <p className="life-event-title">{event.title[l]}</p>}
        {event.decision && <>
          <p>{event.decision.situation[l]}</p>
          <p className="work-journal-choice">{copy(l, "Избрах", "I chose")} · {event.decision.choice[l]}</p>
        </>}
        {showOriginal && <p>{original}</p>}
        {hasChanges && <div className="life-event-changes">
          {event.movedTo && <span>{copy(l, "Нов град", "New city")} · {town(event.movedTo, l)}</span>}
          {event.startedCareer && <span>{copy(l, "Нова работа", "New job")} · {occupation(event.startedCareer, l, life.avatar)}</span>}
          {event.cashDelta !== 0 && <span className={event.cashDelta > 0 ? "cash-in" : "cash-out"}>{signedMoney(event.cashDelta, l)}</span>}
          {impact?.performance ? <span className={impact.performance > 0 ? "life-stat-up" : "life-stat-down"}>
            {copy(l, "Представяне", "Performance")} {impact.performance > 0 ? "+" : ""}{impact.performance}
          </span> : null}
          {impact?.relationship && <span className={impact.relationship.delta > 0 ? "life-stat-up" : "life-stat-down"}>
            {impact.relationship.name[l]} {impact.relationship.delta > 0 ? "+" : ""}{impact.relationship.delta}
          </span>}
          {impact?.career?.map(effect => <span className="career-effect" key={effect.label.en}>
            {effect.label[l]} {effect.delta > 0 ? "+" : ""}{effect.delta}
          </span>)}
          <StatChanges delta={event.statsDelta} l={l}/>
        </div>}
      </div>
    </details> : <p className="life-event-line">{content}</p>}
    {children}
  </li>;
}

function groupLifeYears(s: GameState) {
  const entries = new Map<number, Memory[]>();
  let totalDelta = 0;
  for (const event of s.history) {
    totalDelta += event.cashDelta;
    const year = entries.get(event.age);
    if (year) year.push(event);
    else entries.set(event.age, [event]);
  }
  if (!entries.has(s.age)) entries.set(s.age, []);
  let balance = s.cash - totalDelta;
  return [...entries].sort(([a], [b]) => a - b).map(([age, year]) => {
    const cashDelta = year.reduce((sum, event) => sum + event.cashDelta, 0);
    balance += cashDelta;
    return { age, cashDelta, balance, events: year.filter(event => event.kind !== "year"),
      budget: year.find(event => event.kind === "year") };
  });
}

export function JournalFinances({ s, l }: { s: GameState; l: Language }) {
  const years = groupLifeYears(s).filter(year => year.budget).reverse();
  if (!years.length) return null;

  return <details className="journal-finances">
    <summary><Icon name="journal" size={16}/>{copy(l, "Сметки по години", "Yearly finances")}<Icon name="down" size={14}/></summary>
    {years.map(({ age, cashDelta, balance, budget }) => budget && <details className="life-year-budget" key={age}>
      <summary>
        <span>{ageTitle(age, l)}</span>
        {cashDelta !== 0 && <span className={cashDelta > 0 ? "cash-in" : "cash-out"}>{signedMoney(cashDelta, l)}</span>}
        <Icon name="down" size={12}/>
      </summary>
      <div className="life-event-detail">
        <p className="life-year-balance">{copy(l, "Краен баланс", "Closing balance")} <strong>{money(balance, l)}</strong></p>
        <p>{budget.text[l]}</p>
        {hasStatChanges(budget.statsDelta) && <div className="life-event-changes"><StatChanges delta={budget.statsDelta} l={l}/></div>}
      </div>
    </details>)}
  </details>;
}

export function LifeTimeline({ s, l, children, currentNotice, visibleNotices, onCityDecision, onWeddingDecision, onChildhoodDecision, onFamilyDecision }: {
  s: GameState; l: Language; children: ReactNode; onCityDecision: () => void; onWeddingDecision: () => void;
  onChildhoodDecision: () => void; onFamilyDecision: () => void;
  currentNotice?: ReactNode;
  visibleNotices?: ReadonlySet<string>;
}) {
  const opportunity = getCityOpportunity(s);
  const wedding = weddingDecision(s);
  const childhood = childhoodDecision(s);
  const family = familyDecision(s);
  const pending = new Set([opportunity?.id, wedding?.id, childhood?.id, family?.id].filter((id): id is string => Boolean(id)));
  return <section className="life-timeline" aria-labelledby="timeline-heading">
    <h1 id="timeline-heading" className="timeline-heading"><Icon name="journal" size={16}/>{copy(l, "Дневник", "Journal")}</h1>
    {groupLifeYears(s).map(({ age, events: memories }) => {
      const latest = age === s.age;
      const { entries: events, featured, routine } = presentJournalYear(memories.filter(entry => !visibleNotices?.has(entry.id)), latest ? pending : undefined);
      const bulletins = nationalBulletins(s.seed, age, latest && !s.finished);
      const lastById = new Map(events.map(event => [event.id, event]));
      return <section className={"life-year" + (latest ? " life-year-latest" : "")} key={age} data-life-year={age} aria-labelledby={"life-year-" + age}>
        <h2 className="life-year-title" id={"life-year-" + age} tabIndex={-1} aria-current={latest && !s.finished ? "step" : undefined}>
          {ageTitle(age, l)}
        </h2>
        {latest && currentNotice}
        {events.length > 0 ? <ul className="life-entries" role="list">
          {events.map((event, index) => <LifeEvent key={event.kind + event.id + index} event={event} l={l} life={s} featured={latest && event === featured} latestWithId={lastById.get(event.id)===event}>
            {latest && opportunity?.id === event.id && <button type="button" className="decision-trigger city-decision-trigger"
              data-city-opportunity aria-haspopup="dialog" onClick={onCityDecision}>
              <Icon name="pin" size={15}/><span>{copy(l, "Виж вариантите", "See options")}</span><Icon name="next" size={14}/>
            </button>}
            {latest && (childhood?.id === event.id || family?.id === event.id) && <button type="button" className="decision-trigger"
              aria-haspopup="dialog" onClick={childhood?.id === event.id ? onChildhoodDecision : onFamilyDecision}>
              <Icon name="sparkle" size={15}/><span>{copy(l, "Вземи решение", "Make a choice")}</span><Icon name="next" size={14}/>
            </button>}
            {latest && wedding?.id === event.id && <button type="button" className="decision-trigger"
              data-wedding-invitation aria-haspopup="dialog" onClick={onWeddingDecision}>
              <Icon name="heart" size={15}/><span>{copy(l, "Покана за сватба", "Wedding invitation")}</span><Icon name="next" size={14}/>
            </button>}
          </LifeEvent>)}
        </ul> : <p className="life-quiet">{quietYear(s.seed, age)[l]}</p>}
        {bulletins.length > 0 && <div className="life-national-news" data-national-news={bulletins[0].id}>
          <h3>{copy(l, "Национални новини", "National news")}</h3>
          {bulletins.map(bulletin => <div key={bulletin.id} data-news-id={bulletin.id}>
            <p>{bulletin.headline[l]}</p>
            <small>{bulletin.category[l]}</small>
          </div>)}
        </div>}
        {routine.length > 0 && <details className="life-routine">
          <summary><Icon name="people" size={15}/><span>{copy(l, "Новини за познати", "Updates from people")}</span>
            <span className="life-routine-count">{routine.length}</span><Icon name="down" size={13}/>
          </summary>
          <ul className="life-entries" role="list">
            {routine.map((event, index) => <LifeEvent key={event.id + index} {...{ event, l }} life={s} latestWithId={false}/>)}
          </ul>
        </details>}
        {latest && children}
      </section>;
    })}
  </section>;
}
