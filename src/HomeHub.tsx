import React, { useEffect, useRef, useState } from "react";
import { pickHomeScene, rememberHomeScene } from "./homeScenes.ts";
import { hasStartedLife, type GameState } from "./engine.ts";
import type { Language } from "./session.ts";
import { Icon, PlaySymbol, ageLabel, copy, lifeName, town, type IconName } from "./ui.tsx";
import { KolequantSplash } from "./KolequantSplash.tsx";
import { AvatarPortrait } from "./AvatarPortrait.tsx";
import { getLifeAvatarLook } from "./premiumLooks.ts";
import { bugReportUrl, gameName, gamePublicUrl } from "./brand.ts";
import historyMap from "../public/art/bg-history-map.webp";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import "./start.css";
import { randomLifeLabel } from "./lifeProfile.ts";

type Props = {
  life: GameState;
  l: Language;
  onContinue: () => void;
  onNewLife: () => void;
  onRandomLife: () => void;
  onStore: () => void;
  onLives: () => void;
  onHistory: () => void;
  onGuide: () => void;
  onSettings: () => void;
  music: boolean;
  onMusic: () => void;
  intro: boolean;
  onIntroEnd: () => void;
};

export function HomeHub({ life, l, onContinue, onNewLife, onRandomLife, onStore, onLives, onHistory, onGuide, onSettings, music, onMusic, intro, onIntroEnd }: Props) {
  const t = (bg: string, en: string) => copy(l, bg, en);
  const [scene] = useState(pickHomeScene);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const artwork = useRef<HTMLImageElement>(null);
  const flag = useRef<HTMLSpanElement>(null);
  useEffect(() => rememberHomeScene(scene), [scene]);
  const hasLife = hasStartedLife(life);
  const progress = [ageLabel(life.age, l), town(life.city, l)];
  if (life.endReason === "gaveUp") progress.push(t("Приключена история", "Story ended"));
  else if (life.death) progress.push(t("Край на живота", "Life ended"));
  else if (life.finished) progress.push(t("Завършена история", "Story complete"));

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: gameName[l], url: gamePublicUrl });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    setShareOpen(true);
  }

  return <>
    <div className="start-screen" data-home-scene={scene.id} inert={intro}>
      <figure className="start-cover">
        <img ref={artwork} className="start-cover-art" src={scene.art} alt="" fetchPriority="high" />
        <figcaption className="start-caption">{scene[l]}</figcaption>
      </figure>

      <h1 className="start-cover-title">
        <span ref={flag} className="bg-flag" aria-hidden="true" />
        <span className="start-wordmark">{gameName[l]}</span>
      </h1>

      <nav className="start-actions" aria-label={t("Начално меню", "Main menu")}>
        <button className={hasLife ? "start-primary" : "start-primary start-new-life"} onClick={hasLife ? onContinue : onNewLife}>
          {hasLife
            ? <AvatarPortrait look={getLifeAvatarLook(life)} className="start-life-portrait" region="badge"/>
            : <span className="start-play"><PlaySymbol /></span>}
          <span className="start-primary-text">
            <strong>{hasLife ? t("Продължи", "Continue") : t("Нов живот", "New life")}</strong>
            <small>{(hasLife ? [lifeName(l, life), ...progress] : [t("Избери име, град и талант", "Choose a name, city and talent")]).join(" · ")}</small>
          </span>
          <Icon name="next" size={19} />
        </button>

        {hasLife && <button className="start-option start-new-life start-new-life--compact" onClick={onNewLife}>
          <span className="start-play"><Icon name="plus" size={20}/></span>
          <span className="start-primary-text"><strong>{t("Нов живот", "New life")}</strong></span>
          <Icon name="next" size={17} />
        </button>}
        <button type="button" className="start-option" data-testid="home-random-life" onClick={onRandomLife}>
          <Icon name="shuffle" size={19}/><span className="start-primary-text"><strong>{randomLifeLabel[l]}</strong></span>
          <Icon name="next" size={17}/>
        </button>

        <div className="start-destinations">
          <button type="button" className="start-destination start-lives" data-testid="home-lives" onClick={onLives}>
            <Icon name="journal" size={20}/><span>{t("Животи", "Lives")}</span>
          </button>
          <button type="button" className="start-destination start-history" data-testid="open-history" onClick={onHistory}>
            <img className="start-history-map" src={historyMap} alt=""/>
            <Icon name="places" size={20}/><span>{t("BG История", "BG History")}</span>
          </button>
        </div>

        <div className="start-shortcuts" aria-label={t("Преки пътища", "Shortcuts")} role="group">
          <HomeIcon icon="bag" label={t("Магазин", "Store")} testId="open-store" onClick={onStore}/>
          <HomeIcon icon="help" label={t("Как се играе", "How to play")} testId="open-guide" onClick={onGuide}/>
          <HomeIcon icon="settings" label={t("Настройки", "Settings")} testId="settings" onClick={onSettings}/>
          <HomeIcon icon={music ? "music" : "musicOff"} label={t("Музика", "Music")} testId="home-music" pressed={music} onClick={onMusic}/>
          <a className="start-icon" href={bugReportUrl}
            aria-label={t("Докладвай бъг", "Report a bug")} title={t("Докладвай бъг", "Report a bug")}><Icon name="bug"/></a>
          <HomeIcon icon="share" label={t("Сподели", "Share")} testId="home-share" onClick={() => { void share(); }}/>
        </div>
      </nav>
    </div>
    {shareOpen && <ChoiceSheet className="home-share-sheet" title={t("Сподели Булгарити", "Share Bulgarity")}
      closeLabel={t("Затвори", "Close")} onClose={() => { setShareOpen(false); setCopied(false); }}>
      <label className="home-share-url">{t("Връзка към играта", "Game link")}
        <input readOnly value={gamePublicUrl} onFocus={event => event.currentTarget.select()}/>
      </label>
      <button type="button" className="start-option" onClick={async event => {
        const input = event.currentTarget.parentElement?.querySelector("input");
        try { await navigator.clipboard.writeText(gamePublicUrl); setCopied(true); }
        catch { input?.focus(); input?.select(); }
      }}><Icon name={copied ? "check" : "share"}/>{copied ? t("Копирано", "Copied") : t("Копирай връзката", "Copy link")}</button>
    </ChoiceSheet>}
    {intro && <KolequantSplash artwork={artwork} flag={flag} onFinish={onIntroEnd} />}
  </>;
}


function HomeIcon({ icon, label, onClick, testId, pressed }: {
  icon: IconName; label: string; onClick: () => void; testId?: string; pressed?: boolean;
}) {
  return <button type="button" className="start-icon" aria-label={label} title={label} data-testid={testId}
    aria-pressed={pressed} onClick={onClick}><Icon name={icon}/></button>;
}
