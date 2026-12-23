import { useLayoutEffect, useRef, useState } from "react";
import vipImage from "../public/art/store/vip.webp";
import { LifePortrait } from "./AvatarPortrait.tsx";
import { gameName } from "./brand.ts";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import type { GameState, Memory } from "./engine.ts";
import { archiveLifeSlot, forkBirthdayChoices, forkDecisionChoices, moveLifeSlot, vipSlots, type VipSlot } from "./premiumLives.ts";
import type { Language, Session } from "./sessionCodec.ts";
import { ageLabel, copy, Icon, lifeName, money, NavigationButton, town, type IconName } from "./ui.tsx";
import { checkpointLabel, createVipBranch, isVipOrigin, isVipStyle, vipCopy, vipOptions, vipOrigins, vipSectionIds, vipSections, vipStyle,
  type VipBranch, type VipOrigin, type VipSection } from "./vipHub.ts";
import "./vip-screen.css";

type Props = {
  session: Session;
  l: Language;
  owned: boolean;
  playtest: boolean;
  initialSection?: VipSection;
  initialAction?: string;
  onClose: () => void;
  onStore: () => void;
  onJournal: () => void;
  onNewSlot: (slot: VipSlot) => void;
  onSession: (update: (session: Session) => Session) => boolean;
  onAction: (id: string) => Memory | undefined;
};

const sectionIcons: Record<VipSection, IconName> = { lives: "journal", family: "people", style: "sparkle" };
const originIcons: Record<VipOrigin, IconName> = { studio: "scissors", relocation: "places", sports: "shoes" };
type Sheet = { kind: "branch"; choice?: VipBranch; target?: VipSlot }
  | { kind: "archive"; id: VipSlot; life: GameState }
  | { kind: "family"; id: string };

export function VipScreen({ session, l, owned, playtest, initialSection, initialAction, onClose, onStore,
  onJournal, onNewSlot, onSession, onAction }: Props) {
  const [section, setSection] = useState<VipSection>(initialSection ??
    (initialAction ? isVipStyle(initialAction) ? "style" : "family" : "lives"));
  const [sheet, setSheet] = useState<Sheet | undefined>(() => initialAction && !isVipStyle(initialAction)
    ? { kind: "family", id: initialAction } : undefined);
  const [receipt, setReceipt] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  const t = (bg: string, en: string) => copy(l, bg, en);
  const life = session.life;
  const slots = vipSlots(session);
  const free = slots.filter(slot => !slot.active && !slot.life);
  const filled = slots.filter(slot => slot.life).length;
  const birthdays = forkBirthdayChoices(session);
  const decisions = forkDecisionChoices(session);
  const canBranch = free.length > 0 && (birthdays.length > 0 || decisions.length > 0);
  const { family, event, origin, originLabel, style, blocked } = vipOptions(life);
  const familyAction = sheet?.kind === "family" ? family.find(action => action.id === sheet.id) : undefined;
  const familyBlock = familyAction?.disabled ?? blocked;
  const branchSlot = sheet?.kind === "branch" ? free.find(slot => slot.id === sheet.target)?.id ?? free[0]?.id : undefined;
  const slotLabel = (id: VipSlot) => t("Място ", "Slot ") + (id + 1);
  const closeSheet = () => setSheet(undefined);
  const openSheet = (next: Sheet) => { setReceipt(undefined); setSheet(next); };

  function apply(id: string) {
    const result = onAction(id);
    if (!result) {
      closeSheet();
      setReceipt(vipCopy.unavailable[l]);
      return;
    }
    closeSheet();
    const amount = result.cashDelta ? " · " + (result.cashDelta > 0 ? "+" : "") + money(result.cashDelta, l) : "";
    setReceipt((isVipStyle(id) ? vipCopy.changed[l] : result.text[l]) + amount);
  }

  function renderSlot({ id, life: character, active }: (typeof slots)[number]) {
    const archive = character && (!active || character.finished);
    const journalLabel = character?.finished ? vipCopy.epilogue[l] : vipCopy.continue[l];
    return <article className={active ? "vip-slot vip-slot-current" : "vip-slot"} key={id}
      data-testid={"vip-slot-" + id} data-can-archive={Boolean(archive) || undefined}>
      <div className="vip-slot-meta">
        <span>{active && character ? <><i/>{vipCopy.current[l]}</> : slotLabel(id)}</span>
        {archive && <button type="button" className="vip-archive" aria-label={vipCopy.archive[l] + " · " + lifeName(l, character)}
          title={vipCopy.archive[l]} data-testid={"vip-archive-" + id} onClick={() => openSheet({kind:"archive", id, life:character})}>
          <Icon name="album" size={15}/>{vipCopy.archive[l]}
        </button>}
      </div>
      <div className="vip-slot-person">
        <span className="vip-portrait">{character ? <LifePortrait life={character} region="badge"/> : <Icon name="plus" size={23}/>}</span>
        <div>
          <h3>{character ? lifeName(l, character) : vipCopy.empty[l]}</h3>
          {character && <p>{ageLabel(character.age, l)} · {character.finished ? vipCopy.ended[l] : town(character.city, l)}</p>}
        </div>
      </div>
      <button type="button" className={active ? "vip-primary vip-slot-open" : "vip-slot-open"}
        data-testid={(character ? active ? "vip-current-" : "vip-switch-" : "vip-new-") + id}
        onClick={() => {
          if (!character) onNewSlot(id);
          else if (active || onSession(current => moveLifeSlot(current, id))) onJournal();
          else setReceipt(vipCopy.unavailable[l]);
        }}>
        {character ? active ? journalLabel : t("Играй този живот", "Play this life") : vipCopy.newLife[l]}
        <Icon name={character ? "right" : "plus"} size={16}/>
      </button>
    </article>;
  }

  return <section className="vip-screen" aria-labelledby="vip-title" data-testid="premium-gameplay-vip">
    <header className="vip-hero">
      <img className="vip-hero-art" src={vipImage} alt=""/>
      <div className="vip-hero-tools">
        <NavigationButton label={t("Назад", "Back")} onClick={onClose} back/>
        {playtest && <span className="vip-preview-note">{t("Тестов запис", "Test save")}</span>}
      </div>
      <div className="vip-hero-title">
        <h1 id="vip-title" ref={heading} tabIndex={-1}>{gameName[l]} <em>VIP</em></h1>
        <p>{vipCopy.headline[l]}</p>
        {!owned && <button className="vip-primary" type="button" onClick={onStore}>{t("Към магазина", "View in Store")}</button>}
      </div>
    </header>
    {owned && <>
      <nav className="vip-tabs" aria-label={t("Раздели на VIP", "VIP sections")}>
        {vipSectionIds.map(id => <button type="button" key={id} aria-pressed={section === id} data-testid={"vip-section-" + id}
          onClick={() => { setSection(id); setReceipt(undefined); }}><Icon name={sectionIcons[id]} size={18}/><span>{vipSections[id][l]}</span></button>)}
      </nav>
      {receipt && <p role="status" className="vip-receipt"><Icon name="journal" size={17}/>{receipt}</p>}
      {section === "lives" && <section className="vip-section" aria-labelledby="vip-lives-title">
        <div className="vip-section-head">
          <h2 id="vip-lives-title">{t("Твоите животи", "Your lives")}</h2><span>{filled}{t(" от 3 заети", " of 3 used")}</span>
        </div>
        <div className="vip-slots">
          {slots.filter(slot => slot.active).map(renderSlot)}
          {slots.filter(slot => !slot.active).map(renderSlot)}
        </div>
        <button type="button" className="vip-branch" data-testid="vip-branch" aria-haspopup="dialog" disabled={!canBranch}
          onClick={() => openSheet({kind:"branch"})}>
          <span className="vip-branch-icon"><Icon name="shuffle" size={24}/></span>
          <span><strong>{vipCopy.branch[l]}</strong>
            <small>{(canBranch ? vipCopy.branchDetail : free.length ? vipCopy.branchTooEarly : vipCopy.branchFull)[l]}</small>
          </span>
          {canBranch && <Icon name="next" size={18}/>}
        </button>
      </section>}
      {section === "family" && <section className="vip-section" aria-labelledby="vip-family-title">
        <div className="vip-section-head"><h2 id="vip-family-title">{vipCopy.family[l]}</h2></div>
        {!origin && <p>{(family.length ? vipCopy.familyIntro : vipCopy.familyLate)[l]}</p>}
        {origin && <div className="vip-origin-summary">
          <Icon name={originIcons[origin]} size={25}/>
          <div><h3>{originLabel?.[l]}</h3><p>{vipOrigins[origin][l]}</p></div>
        </div>}
        {event && <div className="vip-family-scene"><h3>{event.title[l]}</h3><p>{event.detail[l]}</p></div>}
        {origin && !event && family.length > 0 && <h3 className="vip-family-subtitle">{vipCopy.familyDecision[l]}</h3>}
        {family.length > 0 && <div className={"vip-family-options" + (origin ? "" : " vip-family-origins")}>
          {family.map(action => {
            const id = action.id;
            const originId = isVipOrigin(id) ? id : undefined;
            return <button type="button" key={id} data-origin={originId} data-testid={"premium-action-" + id}
              aria-haspopup="dialog" onClick={() => openSheet({kind:"family", id})}>
              <span className="vip-family-icon"><Icon name={originId ? originIcons[originId] : "letter"} size={22}/></span>
              <span><strong>{action.label[l]}</strong>{originId && <small>{vipOrigins[originId][l]}</small>}</span>
              <Icon name="next" size={16}/>
            </button>;
          })}
        </div>}
      </section>}
      {section === "style" && <section className="vip-section" aria-labelledby="vip-style-title">
        <div className="vip-section-head"><h2 id="vip-style-title">{vipCopy.style[l]}</h2></div>
        {blocked && <p>{blocked[l]}</p>}
        <div className="vip-styles">
          {style.map(action => {
            if (!isVipStyle(action.id)) return null;
            const { key, detail } = vipStyle[action.id];
            const on = Boolean(life.premium?.vip?.[key]);
            return <button type="button" key={key} className="vip-style" role="switch" aria-checked={on}
              aria-label={action.label[l]} aria-describedby={"vip-style-detail-" + key} data-testid={"premium-action-" + action.id}
              disabled={Boolean(blocked ?? action.disabled)} onClick={() => apply(action.id)}>
              <span className={"vip-style-preview vip-style-" + key} aria-hidden="true">{key === "theme"
                ? <span className="vip-book"><Icon name="journal" size={20}/><i/><i/><i/></span>
                : <span className="vip-portrait"><LifePortrait life={life} region="badge"/></span>}</span>
              <span className="vip-style-copy"><strong>{action.label[l]}</strong><small id={"vip-style-detail-" + key}>{detail[l]}</small></span>
              <span className="vip-switch" aria-hidden="true"/>
            </button>;
          })}
        </div>
      </section>}
    </>}
    {owned && familyAction && <ChoiceSheet className="vip-sheet" title={familyAction.label[l]} closeLabel={t("Затвори", "Close")} onClose={closeSheet}
      footer={<button className="vip-primary" type="button" disabled={Boolean(familyBlock)}
        onClick={() => apply(familyAction.id)}>{t("Потвърди", "Confirm")}</button>}>
      {isVipOrigin(familyAction.id) && <p>{vipOrigins[familyAction.id][l]}</p>}
      {familyAction.detail && <p>{familyAction.detail[l]}</p>}
      {familyBlock && <p>{familyBlock[l]}</p>}
    </ChoiceSheet>}
    {owned && sheet?.kind === "archive" && <ChoiceSheet className="vip-sheet" title={vipCopy.archive[l]} closeLabel={t("Отказ", "Cancel")} onClose={closeSheet}
      footer={<button type="button" className="vip-primary" data-testid={"vip-confirm-archive-" + sheet.id} onClick={() => {
        const archived = onSession(current => vipSlots(current).find(slot => slot.id === sheet.id)?.life === sheet.life
          ? archiveLifeSlot(current, sheet.id) : current);
        closeSheet();
        setReceipt((archived ? vipCopy.archived : vipCopy.unavailable)[l]);
      }}>{t("Потвърди преместването", "Confirm move to album")}</button>}>
      <p><strong>{lifeName(l, sheet.life)}</strong></p><p>{vipCopy.archiveDetail[l]}</p>
    </ChoiceSheet>}
    {owned && sheet?.kind === "branch" && <ChoiceSheet className="vip-sheet" title={vipCopy.branch[l]} closeLabel={t("Затвори", "Close")} onClose={closeSheet}
      footer={<button type="button" className="vip-primary" data-testid="vip-confirm-fork"
        disabled={!sheet.choice || branchSlot === undefined} onClick={() => {
          const choice = sheet.choice;
          if (!choice || branchSlot === undefined) return;
          if (onSession(current => createVipBranch(current, choice, branchSlot))) onJournal();
          else { closeSheet(); setReceipt(vipCopy.unavailable[l]); }
        }}>{vipCopy.branchSave[l]}</button>}>
      <p>{vipCopy.branchCopy[l]}</p>
      {birthdays.length > 0 && <div className="vip-branch-choices" role="group" aria-label={vipCopy.earlierBirthdays[l]}>
        <h3>{vipCopy.earlierBirthdays[l]}</h3>
        {birthdays.map(birthday => <button type="button" className="choice-tile" key={birthday}
          data-testid={"vip-fork-" + birthday} aria-pressed={sheet.choice && "birthday" in sheet.choice ? sheet.choice.birthday === birthday : false}
          onClick={() => setSheet({...sheet, choice:{birthday}})}>{birthday === 0 ? t("При раждането", "At birth") : ageLabel(birthday, l)}</button>)}
      </div>}
      {decisions.length > 0 && <div className="vip-branch-choices" role="group" aria-label={vipCopy.earlierDecisions[l]}>
        <h3>{vipCopy.earlierDecisions[l]}</h3>
        {decisions.map(checkpoint => <button type="button" className="choice-tile" key={checkpoint.index + "-" + checkpoint.kind}
          data-testid={"vip-fork-point-" + checkpoint.index} aria-pressed={sheet.choice && "checkpoint" in sheet.choice
            ? sheet.choice.checkpoint.index === checkpoint.index && sheet.choice.checkpoint.kind === checkpoint.kind : false}
          onClick={() => setSheet({...sheet, choice:{checkpoint}})}>{checkpointLabel[checkpoint.kind][l]} · {ageLabel(checkpoint.age, l)}</button>)}
      </div>}
      {free.length > 0 && <div className="vip-branch-choices" role="group" aria-label={vipCopy.branchSlot[l]}>
        <h3>{vipCopy.branchSlot[l]}</h3>
        {free.map(slot => <button type="button" className="choice-tile" key={slot.id} aria-pressed={branchSlot === slot.id}
          onClick={() => setSheet({...sheet, target:slot.id})}>{slotLabel(slot.id)}</button>)}
      </div>}
    </ChoiceSheet>}
  </section>;
}
