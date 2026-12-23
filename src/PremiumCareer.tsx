import { useState, type CSSProperties } from "react";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import type { GameState, Memory } from "./engine.ts";
import { premiumDisplayView } from "./premiumGameplay.ts";
import { premiumCareerBlock, premiumCareerJournal, premiumCareers, premiumCareerUnavailable, premiumCareerView,
  type PremiumCareerAction, type PremiumCareerId } from "./premiumCareers.ts";
import type { PremiumProduct } from "./premiumModel.ts";
import type { Language } from "./session.ts";
import { copy, Icon, money, type IconName } from "./ui.tsx";
import "./premium-career.css";

export const premiumCareerIcons: Record<PremiumCareerId, IconName> = {
  creator: "video", actor: "sparkle", politics: "people", writer: "journal",
};

export function PremiumCareerPanel({ life, l, pack, owned, atWork, onSelect, onStore, onWork }: {
  life: GameState; l: Language; pack: PremiumCareerId; owned: boolean;
  atWork?: boolean; onSelect: (action: PremiumCareerAction) => void; onStore?: () => void; onWork?: () => void;
}) {
  const definition = premiumCareers[pack];
  const view = owned ? premiumCareerView(life, pack, atWork) : undefined;
  return <section className="premium-career" data-testid={"career-pack-" + pack}
    style={{ "--track-accent": definition.accent } as CSSProperties}>
    <header className="premium-career-header">
      <Icon name={premiumCareerIcons[pack]} size={23}/>
      <div><h3>{definition.workspace[l]}</h3><p>{(view?.summary ?? definition.intro)[l]}</p></div>
    </header>
    {onWork && <button type="button" className="career-route-link" onClick={onWork}>
      <Icon name="bag" size={16}/>{copy(l, "Към работа", "Open Work")}<Icon name="next" size={14}/>
    </button>}
    {!view ? onStore && <button type="button" className="career-route-link" onClick={onStore}>
      <Icon name="bag" size={16}/>{copy(l, "Виж пакета в магазина", "View the pack in Store")}<Icon name="next" size={14}/>
    </button> : <>
      {view.facts.length > 0 && <div className="premium-career-facts">
        <p>{view.facts[0][l]}</p>
        {view.facts.length > 1 && <details><summary>{copy(l, "Развитие и ангажименти", "Progress and commitments")}<Icon name="down" size={14}/></summary>
          <ul>{view.facts.slice(1).map((fact, index) => <li key={index}>{fact[l]}</li>)}</ul>
        </details>}
      </div>}
      {view.groups.map((group, index) => <details className="premium-career-group" key={group.key} open={index === 0 || undefined}>
        <summary><strong>{group.title[l]}</strong><Icon name="down" size={15}/></summary>
        <ul className="career-action-list">
          {group.actions.map(action => <li key={action.id}>
            <button type="button" className="career-action-row" aria-haspopup="dialog"
              data-testid={"premium-action-" + action.id} onClick={() => onSelect({ pack, id: action.id })}>
              <span><strong>{action.label[l]}</strong>{action.disabled && <small>{action.disabled[l]}</small>}</span>
              <Icon name={action.disabled ? "key" : "next"} size={15}/>
            </button>
          </li>)}
        </ul>
      </details>)}
    </>}
  </section>;
}

export function PremiumCareerDialog({ life, l, selection, onClose, onAct }: {
  life: GameState; l: Language; selection: PremiumCareerAction;
  onClose: () => void; onAct: (input?: string) => Memory | undefined;
}) {
  const [input, setInput] = useState("");
  const [outcome, setOutcome] = useState<Memory>();
  const [failed, setFailed] = useState(false);
  const action = premiumDisplayView(life, selection.pack).actions.find(item => item.id === selection.id);
  const title = outcome?.title ?? action?.label ?? premiumCareers[selection.pack].workspace;
  const blocked = action?.disabled ?? premiumCareerBlock(life);
  const confirm = () => {
    const result = onAct(action?.input ? input.trim() : undefined);
    setFailed(!result);
    if (result) setOutcome(result);
  };
  return <ChoiceSheet className="premium-career-sheet" title={title[l]} closeLabel={copy(l, "Затвори", "Close")} onClose={onClose}
    footer={outcome ? <button type="button" className="primary-button" onClick={onClose}>{copy(l, "Продължи", "Continue")}</button>
      : <button type="button" className="primary-button" onClick={confirm} disabled={!action || Boolean(blocked) || Boolean(action.input && !input.trim())}>
        {copy(l, "Потвърди", "Confirm")}
      </button>}>
    {outcome ? <div className="premium-career-outcome" role="status">
      <p>{outcome.text[l]}</p>
      {outcome.cashDelta !== 0 && <strong><Icon name="wallet" size={16}/>{outcome.cashDelta > 0 ? "+" : ""}{money(outcome.cashDelta, l)}</strong>}
    </div> : <>
      {action?.detail && <p>{action.detail[l]}</p>}
      {action?.input && !blocked && <label className="premium-career-input">
        {action.input[l]}<input value={input} maxLength={100} onChange={event => setInput(event.target.value)} />
      </label>}
      {blocked && <p>{blocked[l]}</p>}
      {(!action || failed) && <p role="status">{premiumCareerUnavailable[l]}</p>}
    </>}
  </ChoiceSheet>;
}

export function PremiumCareerJournal({ life, l, owned, onOpen }: {
  life: GameState; l: Language; owned: readonly PremiumProduct[]; onOpen: (pack: PremiumCareerId, id?: string) => void;
}) {
  const rows = premiumCareerJournal(life, owned);
  if (!rows.length) return null;
  return <div className="journal-career-entries">
    {rows.map(({ pack, title, action, detail, urgent }) => <button key={pack} type="button"
      className="journal-career-entry" data-testid={"journal-career-" + pack} data-urgent={urgent || undefined}
      style={{ "--track-accent": premiumCareers[pack].accent } as CSSProperties} onClick={() => onOpen(pack, action)}>
      <Icon name={premiumCareerIcons[pack]} size={18}/>
      <span><small>{premiumCareers[pack].title[l]}{detail && " · " + detail[l]}</small><strong>{title[l]}</strong></span>
      <Icon name="next" size={16}/>
    </button>)}
  </div>;
}
