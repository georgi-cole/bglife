import { useLayoutEffect, useRef, useState } from "react";
import { AvatarPortrait } from "./AvatarPortrait.tsx";
import { Icon, MenuTitle } from "./ui.tsx";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import type { GameState, Memory } from "./engine.ts";
import { getLifeAvatarLook, looksComparison, looksNeedsAppearanceApproval, wardrobeComparison } from "./premiumLooks.ts";
import { wardrobeItemsFor, type HairLengthFilter, type WardrobeSlot } from "./premiumWardrobe.ts";
import { WardrobeFilters } from "./WardrobeFilters.tsx";
import { premiumDisplayView } from "./premiumGameplay.ts";
import { politicalActionSections } from "./politicalConnections.ts";
import { archiveLifeSlot, forkBirthdayChoices, forkDecisionChoices, forkLifeAtBirthday, forkLifeAtCheckpoint, moveLifeSlot, vipSlots, type VipSlot } from "./premiumLives.ts";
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
  onAppearanceApproval?: () => void;
};

function VipLives({ session, l, onSession, onNewSlot }: Pick<Props, "session" | "l" | "onSession" | "onNewSlot">) {
  const [forkAge, setForkAge] = useState<number>();
  const [archive, setArchive] = useState<VipSlot>();
  const slots = vipSlots(session);
  const open = slots.find(slot => !slot.active && !slot.life);
  const ages = forkBirthdayChoices(session);
  const pending = forkDecisionChoices(session);
  const t = (bg: string, en: string) => l === "bg" ? bg : en;
  return <section className="store-panel premium-actions">
    <h2>{t("Твоите животи", "Your lives")}</h2>
    {slots.map(slot => <div className="premium-slot" data-active={slot.active} key={slot.id}>
      <strong>{slot.id + 1}. {slot.life?.profile?.name ?? (slot.life ? t("Дневник", "Journal") : t("Свободно място", "Empty slot"))}</strong>
      {slot.life && <span>{slot.life.age} {t("г.", "yr")}</span>}
      {slot.active ? <><span>{t("Текущ", "Current")}</span>
        {slot.life?.finished && <button type="button" className="store-chip" onClick={() => setArchive(slot.id)}>{t("Към албума", "Archive")}</button>}
      </> : slot.life ? <>
        <button type="button" className="store-chip" onClick={() => { setForkAge(undefined); onSession(s => moveLifeSlot(s, slot.id)); }}>{t("Отвори", "Open")}</button>
        <button type="button" className="store-chip" onClick={() => setArchive(slot.id)}>{t("Към албума", "Archive")}</button>
      </> : <button type="button" className="store-chip" onClick={() => onNewSlot(slot.id)}>{t("Нов живот", "New life")}</button>}
      {archive === slot.id && <button type="button" className="store-chip" onClick={() => { onSession(s => archiveLifeSlot(s, slot.id)); setArchive(undefined); }}>
        {t("Потвърди преместването в албума", "Confirm move to album")}
      </button>}
      {archive === slot.id && <button className="store-chip" type="button" onClick={() => setArchive(undefined)}>{t("Отказ","Cancel")}</button>}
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
    {open && pending.map(item => <button key={item.index + "-" + item.kind} type="button" className="store-chip"
      onClick={() => onSession(s => forkLifeAtCheckpoint(s, item.index, open.id))}>
      {item.age} {t("г.", "yr")} · {item.kind === "ritual" ? t("Предстоящ обет", "Pending oath")
        : item.kind === "runoff" ? t("Предстоящ балотаж", "Pending runoff")
          : item.kind === "spare-key" ? t("Резервният ключ", "The spare key") : t("Предстоящ договор", "Pending contract")}
    </button>)}
  </section>;
}

function ActionDetail({ action, life, l, product, owned, onAction, onStore, onAppearanceApproval }: {
  action: PremiumAction; life: GameState; l: Language; product: PremiumProduct; owned: boolean;
  onAction: Props["onAction"]; onStore: Props["onStore"]; onAppearanceApproval?: () => void;
}) {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<Memory>();
  const [blocked, setBlocked] = useState(false);
  const wardrobe = findStoreProduct(product);
  const comparison = product === "aesthetics" ? looksComparison(life, action.id)
    : wardrobe?.category === "wardrobe" ? wardrobeComparison(life, wardrobe.presentation, action.id) : null;
  return <div className="premium-action-detail">
    {action.detail && <p>{action.detail[l]}</p>}
    {comparison && <div className="premium-compare">
      <div className="premium-portrait"><span>{l === "bg" ? "Преди" : "Before"}</span><AvatarPortrait look={comparison.before}/></div>
      <div className="premium-portrait"><span>{l === "bg" ? "След" : "After"}</span><AvatarPortrait look={comparison.after}/></div>
    </div>}
    {comparison && comparison.previewAge !== comparison.appearanceAge && <p className="store-preview-note">
      {l === "bg" ? "Преглед на " : "Preview at age "}{comparison.previewAge}{l === "bg" ? " г." : ""}
    </p>}
    {owned && product === "aesthetics" && comparison && onAppearanceApproval && looksNeedsAppearanceApproval(life) &&
      <button className="store-chip" type="button" onClick={onAppearanceApproval}>{l === "bg" ? "Предоговори визията" : "Negotiate the look"}</button>}
    {owned && action.input && <label className="premium-input">{action.input[l]}
      <input type="text" value={input} maxLength={100} onChange={event => setInput(event.target.value)} />
    </label>}
    {!owned ? <button className="primary-button" type="button" onClick={onStore}>{l === "bg" ? "Отключи в магазина" : "Unlock in Store"}</button>
      : !life.finished && <button className="primary-button" type="button"
          disabled={Boolean(action.disabled || action.input && !input.trim())}
          onClick={() => { const entry = onAction(action.id, action.input ? input : undefined); setResult(entry); setBlocked(!entry); }}>
          {action.id === "vampire.awaken.legacy" ? (l === "bg" ? "Приеми обета" : "Accept the oath")
            : comparison ? (l === "bg" ? "Приложи" : "Apply") : (l === "bg" ? "Потвърди" : "Confirm")}
        </button>}
    {action.disabled && <p>{action.disabled[l]}</p>}
    {result && <p role="status" className="store-outcome">{result.text[l]}</p>}
    {blocked && <p role="status">{l === "bg" ? "Първо довърши текущото събитие в дневника." : "Finish the pending journal event first."}</p>}
  </div>;
}

export function PremiumGameplayScreen({ product, initialAction, session, l, playtest, onClose, onStore, onAction, onSession, onNewSlot, onAppearanceApproval }: Props) {
  const life = session.life;
  const definition = findStoreProduct(product);
  const wardrobe = definition?.category === "wardrobe" ? definition : undefined;
  const [slot, setSlot] = useState<WardrobeSlot>("hair");
  const [length, setLength] = useState<HairLengthFilter>("all");
  const { actions, facts } = premiumDisplayView(life, product);
  const pieceIds = wardrobe && new Set(wardrobeItemsFor(wardrobe.presentation, slot, length).map(piece => piece.id as string));
  const visibleActions = pieceIds ? actions.filter(action => pieceIds.has(action.id)) : actions;
  const [selected, setSelected] = useState<string | undefined>(initialAction);
  const [receipt, setReceipt] = useState<Memory>();
  const heading = useRef<HTMLHeadingElement | null>(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, [product]);
  const t = (bg: string, en: string) => l === "bg" ? bg : en;
  const directActions = visibleActions.filter(action => !action.section);
  const appearance = Boolean(wardrobe || product === "aesthetics");
  const selectedAppearance = appearance && directActions.find(action => action.id === selected);
  const applyAction = (id: string, input?: string) => {
    const entry = onAction(id, input);
    if (entry) { setSelected(undefined); setReceipt(entry); }
    return entry;
  };
  function renderLook(action: PremiumAction) {
    const preview = wardrobe ? wardrobeComparison(life, wardrobe.presentation, action.id) : looksComparison(life, action.id);
    return <button className="appearance-action" type="button" aria-haspopup="dialog"
      data-testid={"premium-action-" + action.id} key={action.id}
      onClick={() => { setSelected(action.id); setReceipt(undefined); }}>
      {preview ? <AvatarPortrait look={preview.after} region="badge"/> : <Icon name="scissors" size={24}/>}
      <span>{action.label[l]}</span>
      {preview && "equipped" in preview && preview.equipped === true && <small>{t("Сложено", "Wearing")}</small>}
    </button>;
  }
  const renderAction = (action: PremiumAction) => <div key={action.id}>
    <button className="store-choice" type="button" aria-expanded={selected === action.id} data-testid={"premium-action-" + action.id}
      onClick={() => { setSelected(selected === action.id ? undefined : action.id); setReceipt(undefined); }}>{action.label[l]}</button>
    {selected === action.id && <ActionDetail {...{action, life, l, product, onStore, onAppearanceApproval}} owned={playtest}
      onAction={applyAction} />}
  </div>;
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
    {appearance && <div className="store-panel appearance-preview">
      <div className="store-preview-portrait" style={{ background: wardrobe?.accent }}>
        <AvatarPortrait look={getLifeAvatarLook(life)} label={t("Текуща визия", "Current look")} />
      </div>
      {wardrobe && <WardrobeFilters l={l} slot={slot} length={length}
        onSlot={value => { setSlot(value); setSelected(undefined); }} onLength={setLength} />}
    </div>}
    {Object.entries(politicalActionSections).map(([id, title]) => {
      const items = visibleActions.filter(action => action.section === id);
      return items.length > 0 && <details className="store-panel premium-actions" key={id}
        open={items.some(action => action.id === initialAction) || undefined}>
        <summary className="store-choice">{title[l]}</summary>
        {items.map(renderAction)}
      </details>;
    })}
    {directActions.length > 0 && <div className={appearance ? "appearance-grid" : "store-panel premium-actions"}>
      {directActions.map(appearance ? renderLook : renderAction)}
    </div>}
    {selectedAppearance && <ChoiceSheet title={selectedAppearance.label[l]} closeLabel={t("Затвори", "Close")} onClose={() => setSelected(undefined)}>
      <ActionDetail key={selectedAppearance.id} action={selectedAppearance} {...{life, l, product, onStore, onAppearanceApproval}}
        owned={playtest} onAction={applyAction}/>
    </ChoiceSheet>}
  </section>;
}
