import { useLayoutEffect, useRef, useState } from "react";
import { acquiredHome, assetPageData, assetParent, housingFromReceipt, paidDeposit, type AssetPage, type AssetRow } from "./assetMenu.ts";
import type { GameState, LifeActivityOption, Memory } from "./engine.ts";
import { JournalFinances } from "./LifeTimeline.tsx";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import type { Language } from "./session.ts";
import { ageLabel, copy, Icon, MenuTitle, money, town } from "./ui.tsx";
import "./assets.css";

function signed(amount: number, l: Language): string {
  return (amount > 0 ? "+" : "") + money(amount, l);
}

function AssetsRow({ row, l, onOpen, banner }: {
  row: AssetRow; l: Language; onOpen: (page: AssetPage) => void; banner?: boolean;
}) {
  return <button type="button" className={banner ? "asset-row asset-spend" : "asset-row"} onClick={() => onOpen(row.page)}>
    <span className="asset-icon" data-icon={row.icon}><Icon name={row.icon} size={18}/></span>
    <span className="asset-row-text">
      <strong>{row.label[l]}</strong>
      {row.hint && <small>{row.hint[l]}</small>}
    </span>
    {row.value !== undefined && <span className="asset-row-value">{money(row.value, l)}</span>}
    <Icon name="next" size={14}/>
  </button>;
}

function Transaction({ option, active, l, onOpen, onConfirm }: {
  option: LifeActivityOption; active: boolean; l: Language;
  onOpen: () => void; onConfirm: () => void;
}) {
  const value = option.cashDelta;
  const price = value ? signed(value, l) : null;

  return <div className="asset-transaction">
    <button type="button" className="asset-row" onClick={onOpen} aria-haspopup="dialog">
      <span className="asset-icon"><Icon name={option.blocked ? "key" : "wallet"} size={17}/></span>
      <span className="asset-row-text"><strong>{option.label[l]}</strong></span>
      {price && <span className="asset-row-value">{price}</span>}
      <Icon name="next" size={14}/>
    </button>
    {active && <ChoiceSheet title={option.label[l]} closeLabel={copy(l, "Отказ", "Cancel")} onClose={onOpen}
      footer={!option.blocked && <button type="button" className="primary-button asset-confirm" data-asset-confirm={option.id} onClick={onConfirm}>
        {copy(l, "Потвърди", "Confirm")}<Icon name="check" size={16}/>
      </button>}>
      <div className="asset-transaction-details">
        <p>{option.description[l]}</p>
        {price && <p className="asset-transaction-price"><Icon name="wallet" size={18}/>{price}</p>}
        {option.blocked && <p className="asset-blocked">{option.blocked[l]}</p>}
      </div>
    </ChoiceSheet>}
  </div>;
}

type Props = {
  life: GameState; l: Language; initialPage: "overview" | "funds" | "property"; onClose: () => void;
  onRentals?: () => void;
  onAction: (id: string) => Memory | undefined; onJournal: (entry: Memory) => void;
};

export function Assets({ life, l, initialPage, onClose, onAction, onJournal, onRentals }: Props) {
  const [trail, setTrail] = useState<AssetPage[]>([{ kind: initialPage }]);
  const page = trail[trail.length - 1];
  const [selected, setSelected] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Memory | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const receiptStatus = useRef<HTMLDivElement>(null);
  const data = assetPageData(life, page);
  const parent = trail.length > 1 ? trail[trail.length - 2] : assetParent(page);
  const t = (bg: string, en: string) => copy(l, bg, en);

  useLayoutEffect(() => {
    const element = heading.current;
    const viewport = element?.closest(".game-layout");
    if (viewport) viewport.scrollTop = 0;
    element?.focus({ preventScroll: true });
  }, [page]);

  useLayoutEffect(() => {
    if (!receipt) return;
    receiptStatus.current?.scrollIntoView({ block: "nearest" });
    receiptStatus.current?.focus({ preventScroll: true });
  }, [receipt]);

  function open(next: AssetPage, replace = false) {
    setSelected(null);
    setReceipt(null);
    setTrail(current => [...(replace ? current.slice(0, -1) : current), next]);
  }

  function back() {
    if (!parent) return onClose();
    setSelected(null);
    setReceipt(null);
    setTrail(current => current.length > 1 ? current.slice(0, -1) : [parent]);
  }

  function transact(id: string) {
    const entry = onAction(id);
    if (!entry) return;
    setSelected(null);
    setReceipt(entry);
  }

  const housing = receipt && housingFromReceipt(life, receipt);

  return <section className="assets-screen" aria-labelledby="assets-heading">
    <header className="assets-heading">
      <MenuTitle back={Boolean(parent)} onClose={back}
        closeLabel={parent ? t("Назад", "Back") : t("Към дневника", "Back to journal")}>
        <h1 id="assets-heading" tabIndex={-1} ref={heading}>{data.title[l]}</h1>
      </MenuTitle>
    </header>
    {receipt && <div className="asset-receipt">
      <div role="status" tabIndex={-1} ref={receiptStatus}><strong>{receipt.title[l]}</strong><p>{receipt.text[l]}</p>
        {receipt.cashDelta !== 0 && <p>{t("Промяна в наличността", "Balance change")} · {signed(receipt.cashDelta, l)}</p>}
      </div>
      {housing && <button type="button" className="secondary-button" data-testid="receipt-open-home"
        onClick={() => page.kind === "lease-offer" ? back() : open(housing, true)}>
        {t("Към жилището", "View home")}<Icon name="next" size={14}/>
      </button>}
      <button type="button" className="secondary-button" onClick={() => onJournal(receipt)}>
        {t("Към дневника", "View in journal")}<Icon name="next" size={14}/>
      </button>
    </div>}
    {data.note && <p className="asset-note">{data.note[l]}</p>}
    {data.summary && <dl className="asset-amount">
      <dt>{data.summary.label[l]}</dt><dd>{money(data.summary.value, l)}</dd>
    </dl>}
    {data.condition !== undefined && <div className="asset-condition">
      <div><span>{t("Състояние", "Condition")}</span><strong>{data.condition}%</strong></div>
      <div role="meter" aria-label={t("Състояние на притежанието", "Asset condition")} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={data.condition}><span style={{ width: data.condition + "%" }}/></div>
    </div>}
    {data.status && <p className="asset-status">{data.status[l]}</p>}
    {page.kind === "funds" && data.rows?.map(row => <AssetsRow key={row.label.en} row={row} l={l} onOpen={open}/>)}
    {data.groups?.map(({ title, fields }, i) => <section className="asset-figures" key={title?.en ?? i}>
      {title && <h2>{title[l]}</h2>}
      <dl>{fields.map(({ label, value, change }) => <div key={label.en}>
        <dt>{label[l]}</dt><dd className={change ? value < 0 ? "cash-out" : "cash-in" : undefined}>
          {change ? signed(value, l) : money(value, l)}
        </dd>
      </div>)}</dl>
    </section>)}
    {page.kind === "funds" && <JournalFinances s={life} l={l}/>}
    {page.kind !== "funds" && Boolean(data.rows?.length) && <div className={page.kind === "overview" ? "asset-list asset-overview" : "asset-list"}>
      {data.rows?.map(row => <AssetsRow key={row.label.en} row={row} l={l} onOpen={open}/>)}
    </div>}
    {data.banner && <AssetsRow row={data.banner} l={l} onOpen={open} banner/>}
    {data.portfolioLink && onRentals && <button type="button" className="secondary-button career-route-link" onClick={onRentals}>
      <Icon name="home" size={18}/>{data.portfolioLink[l]}<Icon name="next" size={14}/>
    </button>}
    {Boolean(data.actions?.length) && <div className="asset-list">
        {data.actions?.map(option => <Transaction key={option.id} option={option} l={l}
        active={selected === option.id} onOpen={() => setSelected(selected === option.id ? null : option.id)}
        onConfirm={() => transact(option.id)}/>)}
    </div>}
    {Boolean(data.history?.length) && <div className="asset-list">
      {data.history?.map(entry => <button type="button" key={entry.age + "-" + entry.id} className="asset-row" onClick={() => onJournal(entry)}>
        <span className="asset-icon"><Icon name={acquiredHome(entry) ? "home" : "bag"} size={18}/></span>
        <span className="asset-row-text">
          <strong>{entry.title[l]}</strong>
          <small>{ageLabel(entry.age, l)} · {town(entry.city, l)}
            {paidDeposit(entry) && " · " + t("Самоучастие", "Down payment")}</small>
        </span>
        <span className="asset-row-value">{money(-entry.cashDelta, l)}</span>
        <Icon name="next" size={14}/>
      </button>)}
    </div>}
  </section>;
}
