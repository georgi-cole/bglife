import { useEffect, useState, useSyncExternalStore } from "react";
import map from "../public/art/bg-history-map.webp";
import { historyFactCopy, historyLocation, historyTitle, historyUnavailableCopy } from "./bgHistory.ts";
import { useHistoryFact } from "./useHistoryFact.ts";
import { Icon, copy } from "./ui.tsx";
import type { Language } from "./sessionCodec.ts";
import "./bg-history.css";

export function BgHistory({ l, onBack, refresh }: { l: Language; onBack: () => void; refresh: (force?: boolean) => Promise<void> }) {
  const { fact, availability, hasMore, next, retry } = useHistoryFact({ useEffect, useState, useSyncExternalStore }, refresh);
  const t = (bg: string, en: string) => copy(l, bg, en);
  const item = fact && historyFactCopy(fact, l);
  const location = fact && historyLocation(fact);

  return <section className="history-screen" aria-labelledby="history-heading">
    <header className="history-header">
      <button type="button" className="start-icon" aria-label={t("Назад към менюто", "Back to main menu")} onClick={onBack}>
        <Icon name="back" size={19}/>
      </button>
      <h1 id="history-heading">{historyTitle[l]}</h1>
    </header>
    <div className="history-map" aria-hidden="true">
      <img src={map} alt=""/>
      {location && <span className="history-marker" style={{ left: (location.x * 100) + "%", top: (location.y * 100) + "%" }}/>}
    </div>
    <div className="history-reading">
      {item && fact ? <>
        <article className="history-entry" aria-live="polite" aria-atomic="true" data-history-id={fact.id}>
          <span className="history-topic">{item.topic}</span>
          <h2>{item.title}</h2>
          <p>{item.text}</p>
        </article>
        <footer className="history-footer">
          <a href={item.source} target="_blank" rel="noopener noreferrer"><Icon name="book" size={17}/>{t("Източник", "Source")}</a>
          {hasMore && <button type="button" className="history-next" onClick={next}>
            {t("Още един факт", "Another fact")}<Icon name="right" size={19}/>
          </button>}
        </footer>
      </> : <div className="history-entry">
        <p role="status">{historyUnavailableCopy[availability][l]}</p>
        {availability === "offline" && <button type="button" className="history-next history-retry" onClick={() => { void retry(); }}>
          {t("Опитай пак", "Try again")}
        </button>}
      </div>}
    </div>
  </section>;
}
