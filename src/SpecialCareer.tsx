import { useState, type ReactNode } from "react";
import type { GameState } from "./engine.ts";
import type { Language } from "./session.ts";
import { specialCareerIds } from "./specialCareerCatalog.ts";
import { describeSpecialCareer } from "./careerCopy.ts";
import { specialCareerView } from "./specialCareers.ts";
import type { SpecialAction, SpecialCard, SpecialCareerId } from "./specialCareerTypes.ts";
import { PremiumCareerPanel, premiumCareerIcons } from "./PremiumCareer.tsx";
import { isPremiumCareer, premiumCareers, premiumWork, type PremiumCareerAction, type PremiumCareerId } from "./premiumCareers.ts";
import type { PremiumProduct } from "./premiumModel.ts";
import { Icon, copy, money, type IconName } from "./ui.tsx";
import "./special-career.css";

type Props = { s: GameState; l: Language; renderActions: (actions: SpecialAction[]) => ReactNode; onEducation?: () => void };
type CareerChoice = SpecialCareerId | PremiumCareerId;
const choices: CareerChoice[] = [...specialCareerIds, "writer"];
const icons: Record<CareerChoice, IconName> = { ...premiumCareerIcons, athlete: "shoes" };
const describeCareer = (id: CareerChoice) => id === "writer"
  ? {title: premiumCareers.writer.title, summary: premiumCareers.writer.intro, minAge: 14}
  : describeSpecialCareer(id);

export function SpecialCards({ cards, l, renderActions, onEducation }: Pick<Props, "l" | "renderActions" | "onEducation"> & { cards: SpecialCard[] }) {
  return <>{cards.map(card => {
    const body = <div className="special-card-body">
      {card.detail && !card.fold && <p>{card.detail[l]}</p>}
      {card.facts?.map(({ label, value, money: isMoney }) => <div className="career-row" key={label.en}>
        <span>{label[l]}</span><strong>{typeof value !== "number" ? value[l] : isMoney ? money(value, l) : value.toLocaleString(l === "bg" ? "bg-BG" : "en-GB")}</strong>
      </div>)}
      {card.meters?.map(({ label, value }) => <div className="special-meter" key={label.en}>
        <div><span>{label[l]}</span><strong>{value}%</strong></div>
        <progress aria-label={label[l]} value={value} max={100}/>
      </div>)}
      {card.actions && renderActions(card.actions)}
      {card.id === "political-preparation" && onEducation && <button type="button" className="career-route-link" onClick={onEducation}>
        <Icon name="school" size={16}/>{copy(l, "Виж специалностите", "Browse degree programmes")}<Icon name="next" size={13}/>
      </button>}
    </div>;
    return card.fold ? <details className="career-card career-fold special-career-card" key={card.id}>
      <summary><span><strong>{card.title[l]}</strong>{card.detail && <small>{card.detail[l]}</small>}</span><Icon name="down" size={16}/></summary>
      {body}
    </details> : <section className="career-card special-career-card" key={card.id}>
      <h2>{card.title[l]}</h2>{body}
    </section>;
  })}</>;
}

export function SpecialCareerPanel({ s, l, renderActions, onEducation, initial, owned, onPremiumAction, onStore, onWorkplace }: Props & {
  initial?: PremiumCareerId;
  owned: readonly PremiumProduct[];
  onPremiumAction: (action: PremiumCareerAction) => void;
  onStore: (pack: PremiumCareerId) => void;
  onWorkplace: (pack: PremiumCareerId) => void;
}) {
  const [active, setActive] = useState<CareerChoice | null>(initial ?? null);
  const [showAway, setShowAway] = useState(false);
  const t = (bg: string, en: string) => copy(l, bg, en);
  const progress = s.path?.special;
  if (!active) return <section className="career-card special-career-panel" data-testid="special-careers">
    <h2>{t("Специални кариери", "Special careers")}</h2>
    {progress && progress.fame > 0 && <div className="career-row"><span>{t("Известност", "Fame")}</span><strong>{progress.fame}%</strong></div>}
    {!!progress?.careerReceipts && <div className="career-row"><span>{t("Хонорари и премии общо", "Fees and prizes to date")}</span><strong>{money(progress.careerReceipts, l)}</strong></div>}
    <div className="special-career-choices">
      {choices.map(id => {
        const item = describeCareer(id), locked = s.age < item.minAge;
        return <button type="button" className="career-action-row" key={id} data-special-career={id} disabled={locked}
          onClick={() => { setActive(id); setShowAway(false); }}>
          <span className="special-career-icon"><Icon name={icons[id]} size={21}/></span>
          <span><strong>{item.title[l]}</strong><small>{locked ? t("От " + item.minAge + " г.", "From age " + item.minAge) : item.summary[l]}</small></span>
          <Icon name={locked ? "key" : "next"} size={17}/>
        </button>;
      })}
    </div>
  </section>;
  const item = describeCareer(active);
  const { cards } = active === "writer" ? { cards: [] } : specialCareerView(s, active);
  const here = cards.filter(card => !card.city || card.city === s.city || !card.fold);
  const away = cards.filter(card => card.city && card.city !== s.city && card.fold);
  const hasPack = isPremiumCareer(active) && owned.includes(active);
  const local = <>
    <SpecialCards cards={here} l={l} renderActions={renderActions} onEducation={s.age >= 18 ? onEducation : undefined}/>
    {away.length > 0 && <button type="button" className="career-action-row special-away" aria-expanded={showAway} onClick={() => setShowAway(!showAway)}>
      <strong>{t("Други градове", "Other cities")}</strong><Icon name="down" size={16}/>
    </button>}
    {showAway && <SpecialCards cards={away} l={l} renderActions={renderActions}/>}
  </>;
  return <section className="special-career-panel" data-special-track={active}>
    <header className="career-card special-career-hero">
      <span className="special-career-icon"><Icon name={icons[active]} size={22}/></span>
      <h2>{item.title[l]}</h2>
      <button type="button" className="career-route-link" onClick={() => setActive(null)}>
        <Icon name="back" size={15}/>{t("Кариери", "Careers")}
      </button>
    </header>
    {isPremiumCareer(active) && hasPack && <PremiumCareerPanel life={s} l={l} pack={active} owned onSelect={onPremiumAction}
      onWork={premiumWork(s, owned).includes(active) ? () => onWorkplace(active) : undefined}/>}
    {hasPack && cards.length > 0 ? <details className="career-card career-fold">
      <summary><strong>{t("Местни възможности", "Local opportunities")}</strong><Icon name="down" size={16}/></summary>
      <div className="career-fold-content">{local}</div>
    </details> : local}
    {isPremiumCareer(active) && !hasPack && <PremiumCareerPanel life={s} l={l} pack={active} owned={false} onSelect={onPremiumAction}
      onStore={() => onStore(active)}/>}
  </section>;
}
