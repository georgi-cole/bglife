import { useState } from "react";
import map from "../public/art/bg-history-map.webp";
import { drawHistoryFact, historyFactCopy, historyLocation, historyTitle } from "./bgHistory.ts";
import { Icon, copy } from "./ui.tsx";
import type { Language } from "./sessionCodec.ts";
import "./bg-history.css";

export function BgHistory({ l, onBack }: { l: Language; onBack: () => void }) {
  const [fact, setFact] = useState(drawHistoryFact);
  const t = (bg: string, en: string) => copy(l, bg, en);
  const item = historyFactCopy(fact, l);
  const { x, y } = historyLocation(fact);

  return <section className="history-screen" aria-labelledby="history-heading">
    <header className="history-header">
      <button type="button" className="start-icon" aria-label={t("Назад към менюто", "Back to main menu")} onClick={onBack}>
        <Icon name="back" size={19}/>
      </button>
      <h1 id="history-heading">{historyTitle[l]}</h1>
    </header>
    <div className="history-map" aria-hidden="true">
      <img src={map} alt=""/>
      <span className="history-marker" style={{ left: (x * 100) + "%", top: (y * 100) + "%" }}/>
    </div>
    <div className="history-reading">
      <article className="history-entry" aria-live="polite" aria-atomic="true" data-history-id={fact[0]}>
        <span className="history-topic">{item.topic}</span>
        <h2>{item.title}</h2>
        <p>{item.text}</p>
      </article>
      <footer className="history-footer">
        <a href={item.source} target="_blank" rel="noopener noreferrer"><Icon name="book" size={17}/>{t("Източник", "Source")}</a>
        <button type="button" className="history-next" onClick={() => setFact(drawHistoryFact())}>
          {t("Още един факт", "Another fact")}<Icon name="right" size={19}/>
        </button>
      </footer>
    </div>
  </section>;
}
