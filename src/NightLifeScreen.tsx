import { useLayoutEffect, useRef, useState } from "react";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import type { GameState } from "./engine.ts";
import { nightActionBlock, nightActions, nightFollowUps, nightReceiptChanges, nightSections, nightStatus, type NightAct, type NightReceipt, type NightSection } from "./nightLife.ts";
import { premiumDisplayView } from "./premiumGameplay.ts";
import type { PremiumAction } from "./premiumModel.ts";
import type { Language } from "./sessionCodec.ts";
import { Icon, MenuTitle, ageLabel, copy, lifeName, money, type IconName } from "./ui.tsx";
import "./night-life.css";

type NightLink = (section?: NightSection) => void;
const icons: Record<NightSection, IconName> = { supplies: "drop", places: "key", path: "ring", decisions: "moon" };

export function NightOptions({ actions, l, onSelect }: {
  actions: readonly PremiumAction[]; l: Language; onSelect: (id: string) => void;
}) {
  return <div className="night-options">{actions.map(action => <button key={action.id} type="button" className="night-option"
    data-testid={"premium-action-" + action.id} aria-haspopup="dialog" onClick={() => onSelect(action.id)}>
    <span className="night-option-icon"><Icon name={/\.(buy|trade|drink|donor)(\.|$)/u.test(action.id) ? "drop"
      : action.id.includes(".refuge") ? "key" : "moon"} size={19}/></span>
    <span><strong>{action.label[l]}</strong>{action.disabled && <small>{action.disabled[l]}</small>}</span>
    <Icon name={action.disabled ? "key" : "next"} size={15}/>
  </button>)}</div>;
}

function Outcome({ receipt, l }: { receipt: NightReceipt; l: Language }) {
  return <div className="night-outcome" role="status">
    <p>{receipt.entry.text[l]}</p>
    <div className="night-effects">
      {receipt.entry.cashDelta !== 0 && <span><Icon name="wallet" size={14}/>{money(receipt.entry.cashDelta, l)}</span>}
      {nightReceiptChanges(receipt).map(({ label, delta }) => <span key={label.en}>
        {label[l]} {delta > 0 ? "+" : "−"}{Math.abs(delta)}
      </span>)}
    </div>
  </div>;
}

export function NightActionDialog({ life, l, id, onClose, onSelect, onAct }: {
  life: GameState; l: Language; id: string; onClose: () => void; onSelect: (id: string) => void; onAct: NightAct;
}) {
  const [receipt, setReceipt] = useState<NightReceipt>();
  const action = premiumDisplayView(life, "vampire").actions.find(option => option.id === id);
  const blocked = action?.disabled ?? nightActionBlock(life);
  const title = receipt?.entry.title ?? action?.label;
  if (!title) return null;
  const t = (bg: string, en: string) => copy(l, bg, en);
  const followUps = receipt ? nightFollowUps(receipt) : [];
  return <ChoiceSheet className="night-sheet" title={title[l]} closeLabel={t("Затвори", "Close")} onClose={onClose}
    footer={receipt
      ? <button className="night-primary" type="button" onClick={onClose}>{t("Продължи", "Continue")}</button>
      : <button className="night-primary" type="button" disabled={!action || Boolean(blocked)}
        onClick={() => setReceipt(onAct(id))}>{t("Потвърди", "Confirm")}</button>}>
    {receipt ? <>
      <Outcome receipt={receipt} l={l}/>
      {followUps.length > 0 && <NightOptions actions={followUps} l={l} onSelect={onSelect}/>}
    </> : <>
      {action?.detail && <p>{action.detail[l]}</p>}
      {blocked && <p className="night-blocked">{blocked[l]}</p>}
    </>}
  </ChoiceSheet>;
}

export function NightJournal({ life, l, onOpen, onSelect }: {
  life: GameState; l: Language; onOpen: NightLink; onSelect: (id: string) => void;
}) {
  const night = nightStatus(life);
  if (!night) return null;
  const t = (bg: string, en: string) => copy(l, bg, en);
  return <section className="night-journal" data-testid="journal-night" data-awakening={Boolean(night.awakening)} data-danger={night.danger}>
    <div className="night-journal-main">
      <span className="night-journal-icon"><Icon name="moon" size={24}/></span>
      <div>
        <h3>{night.awakening ? t("Първа нощ като кръволак", "First night as a Kravolak") : t("След полунощ", "After Midnight")}</h3>
        <p>{night.hunger[l]} · {night.rations[l]}</p>
      </div>
      <button className="night-open" type="button" onClick={() => onOpen()} data-testid="journal-open-night">
        {t("Нощен живот", "Night life")}<Icon name="next" size={15}/>
      </button>
    </div>
    {night.awakening && <p className="night-journal-story">{t("Обетът забавя видимото ти стареене. Ще трябва да намираш дажби, да пазиш убежището си и да решиш на кого да се довериш.",
      "The oath slows your visible ageing. You’ll need to find rations, protect your refuge and decide who to trust.")}</p>}
    {(night.danger || night.interrupted) && <div className="night-journal-warning">
      {!!night.impact.stats.health && <p>{t("Ако гладът остане така, ще загубиш здраве и радост при следващия рожден ден.", "If hunger goes unchecked, your health and happiness will suffer at your next birthday.")}</p>}
      {night.state.pursuit && <p>{night.trail[l]}</p>}
      {night.interrupted && <p>{t("Редовната доставка на дажби е прекъсната.", "The regular ration delivery is interrupted.")}</p>}
      {(Boolean(night.impact.stats.health) || night.interrupted) && <button className="night-open" type="button" onClick={() => onOpen("supplies")}>
        {t("Провери дажбите", "Check rations")}<Icon name="next" size={14}/>
      </button>}
    </div>}
    {night.urgent.flatMap(entry => {
      const action = entry.action;
      return action ? [<div className="night-journal-decision" key={entry.id}>
        <span><strong>{entry.title[l]}</strong><small>{entry.detail[l]}</small></span>
        <button className="night-open" type="button" onClick={() => onSelect(action)}>{t("Виж избора", "See the choice")}<Icon name="next" size={14}/></button>
      </div>] : [];
    })}
  </section>;
}

export function NightWorkNotice({ life, l, onSelect }: { life: GameState; l: Language; onSelect: (id: string) => void; }) {
  const night = nightStatus(life);
  if (!night?.impact.stats.influence) return null;
  const action = nightActions(life, "decisions").find(option => option.id === "vampire.public.prepare");
  if (!action) return null;
  return <section className="night-context" data-testid="work-night-notice">
    <h2>{copy(l, "Слухове на работа", "Rumours at work")}</h2>
    <p>{copy(l, "Ако слуховете продължат, ще загубиш влияние при следващия рожден ден.",
      "If the rumours continue, you’ll lose influence at your next birthday.")}</p>
    <NightOptions actions={[action]} l={l} onSelect={onSelect}/>
  </section>;
}

export function NightLifeScreen({ life, l, initialSection, initialAction, owned, onClose, onStore, onPeople, onSelect, onAct }: {
  life: GameState; l: Language; initialSection?: NightSection; initialAction?: string; owned: boolean;
  onClose: () => void; onStore: () => void; onPeople: () => void; onSelect: (id: string) => void; onAct: NightAct;
}) {
  const [section, setSection] = useState(initialSection);
  const [introChoice, setIntroChoice] = useState(initialAction);
  const [receipt, setReceipt] = useState<NightReceipt>();
  const heading = useRef<HTMLHeadingElement>(null);
  const t = (bg: string, en: string) => copy(l, bg, en);
  const night = nightStatus(life);
  const view = !night ? premiumDisplayView(life, "vampire") : null;
  const title = section && night ? nightSections[section][l] : night ? t("След полунощ", "After Midnight") : t("Кръволак", "Kravolak");
  const letter = view?.actions.some(action => action.id === "vampire.origin.decline");
  const stateBlock = nightActionBlock(life);
  const decisions = night ? nightActions(life, "decisions") : [];

  useLayoutEffect(() => {
    heading.current?.closest(".game-layout")?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [section]);

  const hints = night ? {
    supplies: night.rations[l] + " · " + night.hunger[l], places: night.refuge?.[l] ?? t("Още нямаш убежище", "No refuge yet"),
    path: night.rank[l], decisions: night.trail[l],
  } : null;
  return <section className="night-screen" data-testid="premium-gameplay-vampire" aria-labelledby="night-heading">
    <header className={"night-hero" + (section && night ? " night-hero-compact" : "")}>
      <MenuTitle back onClose={section && night ? () => setSection(undefined) : onClose} closeLabel={t("Назад", "Back")}>
        <span className="night-eyebrow"><Icon name={letter ? "letter" : "moon"} size={15}/>
          {letter ? t("Нощно наследство", "Night Inheritance") : night ? night.site[l] : t("Нощният обет", "The Night Oath")}
        </span>
      </MenuTitle>
      <div className="night-hero-copy">
        <h1 id="night-heading" tabIndex={-1} ref={heading}>{letter ? t("Семейното писмо", "The family letter") : title}</h1>
        {night ? !section && <>
          <p>{lifeName(l, life)} · {ageLabel(life.age, l)}</p>
          <p className="night-appearance">{t("Видима възраст", "Visible age")} · {ageLabel(night.appearanceAge, l)}</p>
        </> : <p>{view?.facts[0]?.[l]}</p>}
      </div>
    </header>
    {receipt && <Outcome receipt={receipt} l={l}/>}
    {!owned ? <button className="night-primary" type="button" onClick={onStore}>{t("Към магазина", "View in Store")}</button> : night ? section ? <>
      {hints && <p className="night-section-note">{hints[section]}</p>}
      {section === "supplies" && <p className="night-section-note">{night.interrupted ? t("Доставката е прекъсната. Нощната размяна и доброволните дарители остават достъпни.",
        "The delivery is interrupted. You can still trade a favour or ask a willing donor.")
        : t("При силен глад използваш дажба от запаса автоматично на следващия рожден ден.",
          "When you are hungry, a ration from your reserve is used automatically on your next birthday.")}</p>}
      <NightOptions actions={section === "decisions" ? decisions : nightActions(life, section)} l={l} onSelect={onSelect}/>
      {section === "supplies" && <button className="night-open night-contacts-link" type="button" onClick={onPeople}>
        <Icon name="people" size={19}/>{t("Потърси доброволен дарител в „Хора“", "Find a willing donor in People")}<Icon name="next" size={15}/>
      </button>}
    </> : <>
      <div className="night-vitals">
        <div><Icon name="drop" size={20}/><span><small>{t("Кръвен глад", "Blood hunger")}</small><strong>{night.hunger[l]}</strong></span></div>
        <div><Icon name="eye" size={20}/><span><small>{t("Следи", "Trail")}</small><strong>{night.trail[l]}</strong></span></div>
      </div>
      {night.urgent.map(entry => <button className="night-option night-urgent" type="button" key={entry.id}
        onClick={() => entry.action ? onSelect(entry.action) : setSection("supplies")}>
        <span className="night-option-icon"><Icon name="moon" size={19}/></span>
        <span><strong>{entry.title[l]}</strong><small>{entry.detail[l]}</small></span><Icon name="next" size={15}/>
      </button>)}
      <div className="night-routes">
        {(Object.keys(nightSections) as NightSection[]).filter(key => key !== "decisions" || decisions.length > 0)
          .map(key => <button className="night-route" key={key} type="button" data-testid={"night-section-" + key} onClick={() => setSection(key)}>
            <Icon name={icons[key]} size={23}/><span><strong>{nightSections[key][l]}</strong><small>{hints?.[key]}</small></span><Icon name="next" size={15}/>
          </button>)}
        <button className="night-route" type="button" onClick={onPeople}>
          <Icon name="people" size={23}/><span><strong>{t("Хора", "People")}</strong><small>{night.kin
            ? t("Нощни сродници · " + night.kin, "Night kin · " + night.kin) : t("Доверие, дарители и Обет", "Trust, donors and the oath")}</small></span>
          <Icon name="next" size={15}/>
        </button>
      </div>
    </> : view?.actions.map(action => {
      const selected = introChoice === action.id;
      const blocked = action.disabled ?? stateBlock;
      return <div className="night-intro" key={action.id}>
        <button className="night-option" type="button" data-testid={"premium-action-" + action.id} aria-expanded={selected}
          onClick={() => setIntroChoice(selected ? undefined : action.id)}>
          <span className="night-option-icon"><Icon name={action.id === "vampire.origin.decline" ? "letter" : "moon"} size={20}/></span>
          <span><strong>{action.label[l]}</strong></span><Icon name={selected ? "down" : "next"} size={16}/>
        </button>
        {selected && <div className="night-intro-detail">
          {action.detail && <p>{action.detail[l]}</p>}
          {blocked && <p className="night-blocked">{blocked[l]}</p>}
          <button className={action.id === "vampire.origin.decline" ? "night-open" : "night-primary"} type="button" disabled={Boolean(blocked)}
            onClick={() => { const result = onAct(action.id); if (result) setReceipt(result); }}>
            {action.id === "vampire.awaken.legacy" ? t("Приеми обета", "Accept the oath") : t("Потвърди", "Confirm")}
          </button>
        </div>}
      </div>;
    })}
  </section>;
}
