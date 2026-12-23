import { MenuTitle } from "./ui.tsx";
import { premiumAgenda } from "./premiumGameplay.ts";
import { calendarGuidance, guidanceAction, type GuidanceDestination } from "./lifeGuidance.ts";
import { isAgendaUrgent } from "./premiumAgenda.ts";
import type { GameState } from "./engine.ts";
import type { GameplayPack } from "./premiumModel.ts";
import type { Language } from "./sessionCodec.ts";

export function PremiumAgendaScreen({ life, l, onBack, onAdvance, onOpen, onGuidance }: {
  life: GameState; l: Language; onBack: () => void; onAdvance: () => void;
  onOpen: (pack?: GameplayPack, action?: string) => void;
  onGuidance: (destination: GuidanceDestination) => void;
}) {
  const entries = premiumAgenda(life);
  const guidance = calendarGuidance(life);
  const paused = guidance.some(entry => entry.blocksAdvance !== false) || entries.some(entry => !entry.heldBy && isAgendaUrgent(entry, life.age));
  const t = (bg: string, en: string) => l === "bg" ? bg : en;
  return <section className="premium-store premium-gameplay" data-testid="premium-agenda">
    <MenuTitle back onClose={onBack} closeLabel={t("Назад", "Back")}><h1>{t("Предстоящи", "Upcoming")}</h1></MenuTitle>
    {!entries.length && !guidance.length && <p className="store-panel">{t("Нямаш предстоящи решения.", "No upcoming decisions.")}</p>}
    {guidance.map(entry => <section className="store-panel" key={entry.id}>
      <h2>{entry.title[l]}</h2>
      <p>{entry.detail[l]}</p>
      <button type="button" className="secondary-button" onClick={() => onGuidance(entry.destination)}>{guidanceAction(entry.destination)[l]}</button>
    </section>)}
    {entries.map(entry => <section className="store-panel" key={entry.id}>
      <h2>{entry.title[l]}</h2>
      <p>{entry.detail[l]}</p>
      <p>{entry.cause[l]}</p>
      {entry.priority !== "optional" && <p>{t("Срок", "Due")} · {entry.dueAge} {t("г.", "yr")}</p>}
      {entry.heldTitle ? <p>{t("Изчаква", "Waiting for")} · {entry.heldTitle[l]}</p>
        : <button type="button" className="secondary-button" onClick={() => onOpen(entry.pack, entry.action)}>{t("Към решението", "Open decision")}</button>}
    </section>)}
    {!life.finished && <button type="button" className="primary-button" disabled={paused} data-testid="agenda-advance" onClick={onAdvance}>
      {t("До следващото важно събитие", "Until the next important event")}
    </button>}
  </section>;
}
