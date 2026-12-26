import { useLayoutEffect, useRef, useState } from "react";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import { companionsAtHome, restoreCompanions } from "./companions.ts";
import { getEstate, lifeHeirLabel, type GameState } from "./engine.ts";
import { lifeRecap } from "./lifeRecap.ts";
import { deathCauses } from "./mortality.ts";
import type { PeopleId } from "./peopleIdentity.ts";
import type { Language } from "./sessionCodec.ts";
import { endingCopy } from "./story.ts";
import { childSuccessionLabel, heirsForSuccession, livingSuccessionLabel, livingSuccessionNotice } from "./succession.ts";
import { rewindLabel } from "./premiumLives.ts";
import { Icon, ageLabel, copy, money, town } from "./ui.tsx";
import "./memorial.css";

type Props = {
  life: GameState;
  l: Language;
  onAlbum: () => void;
  onReplay: () => void;
  onTree?: () => void;
  onJournal?: () => void;
  onMemorial?: () => void;
  onContinue?: (heir: PeopleId) => void;
  onRewind?: () => void;
};

export function LifeEpilogue({ life, l, onAlbum, onReplay, onTree, onJournal, onMemorial, onContinue, onRewind }: Props) {
  const [choosing, setChoosing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const t = (bg: string, en: string) => copy(l, bg, en);
  const recap = lifeRecap(life);
  const estate = getEstate(life);
  const ending = life.endReason === "chapter" ? endingCopy(life) : null;
  const cause = life.death ? (recap.end?.text ?? deathCauses[life.death.cause])[l] : undefined;
  const memorial = Boolean(life.death && onJournal);
  const heirs = onContinue ? heirsForSuccession(life) : [];
  const pets = life.death ? companionsAtHome(restoreCompanions(life)).map(pet => pet.name[l]).join(", ") : "";
  const continueLabel = t("Продължи като наследник", "Continue as an heir");

  useLayoutEffect(() => {
    if (!memorial) return;
    heading.current?.closest(".game-layout")?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [memorial]);

  return <section className={memorial ? "life-memorial" : "story-card ending-card"} data-testid="life-recap">
    {memorial ? <header className="memorial-scene" data-testid="death-memorial">
      <div className="memorial-stone" aria-hidden="true"><span/></div>
      <div className="memorial-inscription">
        <p>{t("В памет на", "In memory of")}</p>
        <h1 ref={heading} tabIndex={-1}>{recap.name[l]}</h1>
        <p>{recap.summary[l]}</p>
        <p className="memorial-cause" data-testid="death-cause">{cause}</p>
      </div>
    </header> : <>
      <p className="section-kicker"><Icon name="album"/>{t("Епилог", "Epilogue")}</p>
      <h4>{recap.name[l]}</h4>
      <p className="story-body">{recap.summary[l]}</p>
      {ending && <p className="story-body">{ending.body[l]}</p>}
      {cause && <p className="story-body">{cause}</p>}
    </>}
    <div className="ending-actions">
      {heirs.length > 0 && <button className="primary-button" type="button" aria-haspopup="dialog"
        data-testid="epilogue-continue-heir" onClick={() => setChoosing(true)}>
        <Icon name="people" size={17}/>{continueLabel}
      </button>}
      {memorial && onRewind && <button className={heirs.length > 0 ? "secondary-button" : "primary-button rewind-button"}
        type="button" aria-haspopup="dialog" data-testid="epilogue-rewind" onClick={onRewind}>
        <Icon name="rewind" size={18}/>{rewindLabel[l]}
      </button>}
      {onTree && <button className="secondary-button" type="button" aria-haspopup="dialog" onClick={onTree}>
        <Icon name="people" size={17}/>{t("Родословно дърво", "Family tree")}
      </button>}
      {onJournal && <button className="secondary-button" type="button" onClick={onJournal}>
        <Icon name="journal" size={17}/>{t("Прочети дневника", "Read the journal")}
      </button>}
      {onMemorial && <button className="primary-button" type="button" onClick={onMemorial}>{t("Към епилога", "Back to the epilogue")}</button>}
      <button className={memorial || onMemorial || heirs.length > 0 ? "secondary-button" : "primary-button"} type="button" onClick={onAlbum}>
        <Icon name="album" size={17}/>{t("Отвори албума", "Open your album")}
      </button>
      <button className="secondary-button" type="button" data-testid="replay" onClick={onReplay}>{t("Изживей друга история", "Play another life")}</button>
    </div>
    {memorial && heirs.length === 0 && pets && <p className="story-body">
      {t("Ветеринарният екип намери сигурен дом за", "The veterinary team found a safe home for")} {pets}.
    </p>}
    {(estate.shares.length > 0 || heirs.length > 0) && <div className="estate-summary">
      <h5>{t("Наследство", "Estate")}</h5>
      {heirs.length > 0
        ? heirs.map(heir => <div className="stat-row" key={heir.id}><span>{heir.name[l]} · {heir.relation[l]}</span><b>{money(heir.amount, l)}</b></div>)
        : estate.shares.map(({ heir, amount }) => <div className="stat-row" key={heir}><span>{lifeHeirLabel(life, heir)[l]}</span><b>{money(amount, l)}</b></div>)}
    </div>}
    {estate.literaryRights && <div className="estate-summary">
      <h5>{t("Наследени авторски права", "Inherited literary rights")}</h5>
      {estate.literaryRights.map(work => <div className="stat-row" key={work.workId}>
        <b>{work.title}</b>
        <span>{work.shares.map(share => (share.heir === "estate" ? t("Наследство", "Estate")
          : lifeHeirLabel(life, share.heir)[l]) + " " + Math.round(share.fraction * 100) + "%").join(" · ")}</span>
      </div>)}
    </div>}
    {recap.moments.length > 0 && <ul className="ending-moments" role="list">
      {recap.moments.map(moment => <li key={moment.age + "." + moment.id}>
        <small>{ageLabel(moment.age, l)} · {town(moment.city, l)}</small>
        <strong>{moment.title[l]}</strong>
        <span>{moment.text[l]}</span>
      </li>)}
    </ul>}
    {choosing && onContinue && <SuccessionDialog l={l} heirs={heirs} pets={pets}
      onClose={() => setChoosing(false)} onContinue={onContinue} />}
  </section>;
}

export function SuccessionDialog({ l, heirs, target, living, pets, onClose, onContinue }: {
  l: Language;
  heirs: ReturnType<typeof heirsForSuccession>;
  target?: PeopleId;
  living?: boolean;
  pets?: string;
  onClose: () => void;
  onContinue: (heir: PeopleId) => void;
}) {
  const [selection, setSelection] = useState<PeopleId>();
  const selected = heirs.find(heir => heir.id === (target ?? selection));
  const t = (bg: string, en: string) => copy(l, bg, en);
  const label = target ? childSuccessionLabel[l] : living ? livingSuccessionLabel[l] : t("Продължи като наследник", "Continue as an heir");
  const heirDetails = (heir: (typeof heirs)[number]) =>
    [heir.relation[l], ageLabel(heir.age, l), ...(!living ? [money(heir.amount, l)] : [])].join(" · ");
  return <ChoiceSheet title={label} closeLabel={t("Затвори", "Close")} onClose={onClose}
      footer={selected && <button className="primary-button" type="button" data-testid="succession-confirm"
        onClick={() => { onContinue(selected.id); onClose(); }}>{living ? label : t("Продължи", "Continue")}</button>}>
      {selected ? <div className="memorial-heir">
        <strong>{selected.name[l]}</strong>
        <small>{heirDetails(selected)}</small>
        {living && <p>{livingSuccessionNotice[l]}</p>}
        {pets && <p>{t("Ще се грижиш за", "You’ll take care of")} {pets}.</p>}
        {!target && <button className="secondary-button" type="button" onClick={() => setSelection(undefined)}>{t("Избери друг наследник", "Choose another heir")}</button>}
      </div> : <div className="choice-sheet-options">
        {heirs.map(heir => <button className="choice" type="button" key={heir.id} data-testid={"succession-heir-" + heir.id}
          onClick={() => setSelection(heir.id)}>
          <span className="memorial-heir choice-copy"><strong>{heir.name[l]}</strong><small>{heirDetails(heir)}</small></span>
          <Icon name="next" size={16}/>
        </button>)}
      </div>}
  </ChoiceSheet>;
}
