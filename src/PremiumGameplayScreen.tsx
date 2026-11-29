import { useLayoutEffect, useRef, useState } from "react";
import { AvatarPortrait } from "./AvatarPortrait.tsx";
import { MenuTitle } from "./ui.tsx";
import type { GameState, Memory } from "./engine.ts";
import { getLifeAvatarLook } from "./premiumLooks.ts";
import { vampireAppearanceAge } from "./premiumVampire.ts";
import { premiumView } from "./premiumGameplay.ts";
import { archiveLifeSlot, forkBirthdayChoices, forkLifeAtBirthday, moveLifeSlot, vipSlots, type VipSlot } from "./premiumLives.ts";
import { findStoreProduct } from "./premiumStore.ts";
import type { PremiumAction, PremiumProduct } from "./premiumModel.ts";
import type { Language, Session } from "./sessionCodec.ts";

type Props = {
  product: PremiumProduct;
  initialAction?: string;
  session: Session;
  l: Language;
  playtest: boolean;
  onClose: () => void;
  onStore: () => void;
  onAction: (id: string, input?: string) => Memory | undefined;
  onSession: (update: (session: Session) => Session) => void;
  onNewSlot: (slot: VipSlot) => void;
};

function VipLives({ session, l, onSession, onNewSlot }: Pick<Props, "session" | "l" | "onSession" | "onNewSlot">) {
  const [forkAge, setForkAge] = useState<number>();
  const [archive, setArchive] = useState<VipSlot>();
  const slots = vipSlots(session);
  const open = slots.find(slot => !slot.active && !slot.life);
  const ages = forkBirthdayChoices(session);
  const t = (bg: string, en: string) => l === "bg" ? bg : en;
  return <section className="store-panel premium-actions">
    <h2>{t("Твоите животи", "Your lives")}</h2>
    {slots.map(slot => <div className="premium-slot" key={slot.id}>
      <strong>{slot.id + 1}. {slot.life?.profile?.name ?? (slot.life ? t("Дневник", "Journal") : t("Свободно място", "Empty slot"))}</strong>
      {slot.life && <span>{slot.life.age} {t("г.", "yr")}</span>}
      {slot.active ? <span>{t("Текущ", "Current")}</span> : slot.life ? <>
        <button type="button" className="store-chip" onClick={() => { setForkAge(undefined); onSession(s => moveLifeSlot(s, slot.id)); }}>{t("Отвори", "Open")}</button>
        <button type="button" className="store-chip" onClick={() => setArchive(slot.id)}>{t("Към албума", "Archive")}</button>
      </> : <button type="button" className="store-chip" onClick={() => onNewSlot(slot.id)}>{t("Нов живот", "New life")}</button>}
      {archive === slot.id && <button type="button" className="store-chip" onClick={() => { onSession(s => archiveLifeSlot(s, slot.id)); setArchive(undefined); }}>
        {t("Потвърди преместването в албума", "Confirm move to album")}
      </button>}
    </div>)}
    {open && ages.length > 0 && <label className="premium-input">{t("Разклони от рожден ден", "Branch from a birthday")}
      <select value={forkAge ?? ""} onChange={event => setForkAge(event.target.value === "" ? undefined : Number(event.target.value))}>
        <option value="">{t("Избери възраст", "Choose an age")}</option>
        {ages.map(age => <option value={age} key={age}>{age}</option>)}
      </select>
      <button type="button" className="store-chip" disabled={forkAge === undefined || !ages.includes(forkAge)}
        onClick={() => { if (forkAge !== undefined) onSession(s => forkLifeAtBirthday(s, forkAge, open.id)); setForkAge(undefined); }}>
        {t("Започни разклонение", "Start a branch")}
      </button>
    </label>}
  </section>;
}

function ActionDetail({ action, life, l, product, owned, onAction, onStore }: {
  action: PremiumAction; life: GameState; l: Language; product: PremiumProduct; owned: boolean;
  onAction: Props["onAction"]; onStore: Props["onStore"];
}) {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<Memory>();
  const [blocked, setBlocked] = useState(false);
  return <div className="premium-action-detail">
    {action.detail && <p>{action.detail[l]}</p>}
    {product === "aesthetics" && <div className="premium-portrait">
      <AvatarPortrait look={getLifeAvatarLook(life, { previewProcedure: action.id, appearanceAge: vampireAppearanceAge(life, life.premium?.vampire) })} />
    </div>}
    {owned && action.input && <label className="premium-input">{action.input[l]}
      <input type="text" value={input} maxLength={100} onChange={event => setInput(event.target.value)} />
    </label>}
    {!owned ? <button className="primary-button" type="button" onClick={onStore}>{l === "bg" ? "Отключи в магазина" : "Unlock in Store"}</button>
      : !life.finished && <button className="primary-button" type="button"
          disabled={Boolean(action.disabled || action.input && !input.trim())}
          onClick={() => { const entry = onAction(action.id, action.input ? input : undefined); setResult(entry); setBlocked(!entry); }}>
          {l === "bg" ? "Потвърди" : "Confirm"}
        </button>}
    {action.disabled && <p>{action.disabled[l]}</p>}
    {result && <p role="status" className="store-outcome">{result.text[l]}</p>}
    {blocked && <p role="status">{l === "bg" ? "Първо довърши текущото събитие в дневника." : "Finish the pending journal event first."}</p>}
  </div>;
}

export function PremiumGameplayScreen({ product, initialAction, session, l, playtest, onClose, onStore, onAction, onSession, onNewSlot }: Props) {
  const life = session.life;
  const definition = findStoreProduct(product);
  const { actions, facts } = premiumView(life, product);
  const [selected, setSelected] = useState<string | undefined>(initialAction);
  const [receipt, setReceipt] = useState<Memory>();
  const heading = useRef<HTMLHeadingElement | null>(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, [product]);
  const t = (bg: string, en: string) => l === "bg" ? bg : en;
  return <section className="premium-store premium-gameplay" data-testid={"premium-gameplay-" + product} aria-labelledby="premium-heading">
    <MenuTitle back onClose={onClose} closeLabel={t("Назад", "Back")}>
      <h1 id="premium-heading" ref={heading} tabIndex={-1}>{definition?.name[l]}</h1>
    </MenuTitle>
    {playtest ? <p className="store-preview-note">{t("Тестов режим · отделен запис", "Playtest · separate save")}</p>
      : product !== "aesthetics" && <button type="button" className="primary-button" onClick={onStore}>{t("Към магазина", "View in Store")}</button>}
    {playtest && product === "vip" && <VipLives {...{session, l, onSession, onNewSlot}} />}
    {facts.length > 0 && <section className="store-panel premium-facts">
      {facts.map((fact, i) => <p key={i}>{fact[l]}</p>)}
    </section>}
    {receipt && <p role="status" className="store-outcome">{receipt.text[l]}</p>}
    {life.finished && <p>{t("Този живот е завършен. Дневникът остава в албума.", "This life has ended. The journal stays in the album.")}</p>}
    {actions.length > 0 && <div className="store-panel premium-actions">
      {actions.map(action => <div key={action.id}>
        <button className="store-choice" type="button" aria-expanded={selected === action.id} data-testid={"premium-action-" + action.id}
          onClick={() => { setSelected(selected === action.id ? undefined : action.id); setReceipt(undefined); }}>{action.label[l]}</button>
        {selected === action.id && <ActionDetail {...{action, life, l, product, onStore}} owned={playtest}
          onAction={(id, input) => { const entry = onAction(id, input); if (entry) { setSelected(undefined); setReceipt(entry); } return entry; }} />}
      </div>)}
    </div>}
  </section>;
}
