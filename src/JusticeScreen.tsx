import { useState } from "react";
import type { GameState } from "./engine.ts";
import { justiceView } from "./justice.ts";
import { hasCourtDecision, inCustody } from "./justiceState.ts";
import type { Language } from "./session.ts";
import { Icon, MenuTitle, PlaySymbol, ageLabel, copy, money } from "./ui.tsx";
import "./justice.css";

type Option = ReturnType<typeof justiceView>["sections"][number]["actions"][number];

function JusticeChoice({ option, l, onChoose }: { option: Option; l: Language; onChoose: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [target, setTarget] = useState("");
  const preview = Boolean(option.confirm || option.targets);
  const active = expanded && !option.blocked;
  const choose = () => {
    setExpanded(false);
    setTarget("");
    onChoose(option.id + (target ? ":" + target : ""));
  };
  return <div className="justice-choice">
    <button type="button" className="justice-choice-row" disabled={Boolean(option.blocked)} data-testid={option.id}
      aria-expanded={preview ? active : undefined} onClick={() => preview ? setExpanded(!active) : choose()}>
      <span><strong>{option.label[l]}</strong>{option.detail && <small>{option.detail[l]}</small>}
        {option.blocked && <small className="justice-lock">{option.blocked[l]}</small>}</span>
      {option.cost ? <b className="justice-cost">{money(option.cost, l)}</b> : <Icon name={active ? "down" : "next"} size={16}/>}
    </button>
    {active && <div className="justice-choice-detail">
      {option.targets && <label>
        <span>{copy(l, "Избери човек", "Choose a person")}</span>
        <select value={target} onChange={event => setTarget(event.currentTarget.value)}>
          <option value="" disabled>{copy(l, "Избери от списъка", "Select from the list")}</option>
          {option.targets.map(person => <option key={person.id} value={person.id}>{person.label[l]}</option>)}
        </select>
      </label>}
      <div className="justice-choice-controls">
        <button type="button" className="secondary-button" onClick={() => setExpanded(false)}>{copy(l, "Отказ", "Cancel")}</button>
        <button type="button" className="primary-button" disabled={Boolean(option.targets && !target)} onClick={choose}>
          {copy(l, "Потвърди", "Confirm")}
        </button>
      </div>
    </div>}
  </div>;
}

export function JusticeScreen({ life, l, onBack, onChoose, onAdvance }: {
  life: GameState; l: Language; onBack: () => void; onChoose: (id: string) => void; onAdvance: () => void;
}) {
  const view = justiceView(life);
  const canServe = inCustody(life) && !hasCourtDecision(life);
  const custody = life.justice?.custody;
  const t = (bg: string, en: string) => copy(l, bg, en);
  const { naming, notice, pregnancy } = life.lifeSystems.reproduction;
  const journalEvent = naming || notice || pregnancy?.gestation;
  return <section className="justice-screen" aria-labelledby="justice-heading">
    <header className="justice-header">
      <MenuTitle back onClose={onBack} closeLabel={t("Назад", "Back")}>
        <h1 id="justice-heading">{view.title[l]}</h1>
      </MenuTitle>
      <span className="justice-wallet" aria-label={t("Наличност", "Wallet")}>{money(life.cash, l)}</span>
    </header>
    {(view.subtitle || view.status || canServe) && <div className="justice-status">
      {view.subtitle && <strong>{view.subtitle[l]}</strong>}
      {view.status && <span>{view.status[l]}</span>}
      {view.evidence && <span>{view.evidence[l]}</span>}
      {canServe && custody && <>
        <progress value={custody.served} max={custody.total} aria-label={t("Изтърпяна част от присъдата", "Sentence served")}/>
        <button className="primary-button justice-serve" type="button" data-testid="serve-year" onClick={onAdvance}>
          <PlaySymbol/>{journalEvent ? t("Към дневника", "Go to journal") : t("Изтърпи още една година", "Serve one more year")}
        </button>
      </>}
    </div>}
    {(view.courtFine > 0 || view.restitution > 0 || view.owed > 0 || view.terms.length > 0) && <dl className="justice-ledger">
      {view.courtFine > 0 && <div><dt>{t("Глоба по делото", "Court fine")}</dt><dd>{money(view.courtFine, l)}</dd></div>}
      {view.restitution > 0 && <div><dt>{t("Възстановяване на суми", "Restitution")}</dt><dd>{money(view.restitution, l)}</dd></div>}
      {view.owed > 0 && <div><dt>{t("Неплатени съдебни задължения", "Outstanding court payments")}</dt><dd>{money(view.owed, l)}</dd></div>}
      {view.terms.map((term, index) => <div key={index}><dt>{term.label[l]}</dt><dd>{term.remaining[l]}</dd></div>)}
    </dl>}
    {view.receipt && <div className="justice-receipt" role="status">
      <strong>{view.receipt.title[l]}</strong>
      <p>{view.receipt.text[l]}</p>
      {view.receipt.cashDelta !== 0 && <b>{view.receipt.cashDelta > 0 ? "+" : ""}{money(view.receipt.cashDelta, l)}</b>}
    </div>}
    {view.sections.map((section, index) => <section key={section.title?.en ?? index} className="justice-group">
      {section.title && <h2>{section.title[l]}</h2>}
      {section.actions.map(option => <JusticeChoice key={option.id + "-" + life.commands.length} option={option} l={l} onChoose={onChoose}/>)}
    </section>)}
    {view.convictions.length > 0 && <section className="justice-group">
      <h2>{t("Съдебно минало", "Criminal record")}</h2>
      <ul className="justice-record">{view.convictions.map(record => <li key={record.id}>
        <strong>{record.label[l]}</strong><small>{ageLabel(record.age, l)} · {record.ruling[l]}</small>
      </li>)}</ul>
    </section>}
  </section>;
}
