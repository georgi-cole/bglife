import { useState } from "react";
import mountains from "../public/art/home-stara-planina.webp";
import { gameName } from "./brand.ts";
import type { Language } from "./session.ts";
import { Icon, PlaySymbol, ageLabel, copy, tabLabels, type IconName } from "./ui.tsx";
import "./how-to-play.css";

const sampleEntries = [
  { bg: "Родих се в Пловдив.", en: "I was born in Plovdiv." },
  { bg: "Казах първата си дума.", en: "I said my first word." },
  { bg: "Проходих в парка с мама.", en: "I took my first steps in the park with Mum." },
] as const;

type Props = {
  l: Language;
  hasLife: boolean;
  onBack: () => void;
  onPlay: () => void;
};

export function HowToPlay({ l, hasLife, onBack, onPlay }: Props) {
  const [sampleAge, setSampleAge] = useState(0);
  const t = (bg: string, en: string) => copy(l, bg, en);
  const labels = tabLabels(l, 0);
  const reset = sampleAge === sampleEntries.length - 1;
  const topics: { icon: IconName; title: string; description: string }[] = [
    { icon: "school", title: `${labels.career} / ${tabLabels(l, 18).career}`,
      description: t("Избери училище. От 18 г. следвай или търси работа.", "Choose a school. From 18, study or look for work.") },
    { icon: "people", title: labels.people,
      description: t("Виж се с близки, създавай приятелства и връзки.", "Spend time with family, make friends and build relationships.") },
    { icon: "more", title: labels.more,
      description: t("Открий занимания и места за посещение.", "Find activities and places to visit.") },
    { icon: "trend", title: t("Показатели", "Life stats"),
      description: t("Следи здравето, визията, радостта, ума и влиянието си под менюто.", "Watch your health, looks, joy, brains and influence below the controls.") },
  ];

  return <div className="game-menu-content how-to-play" lang={l}>
    <header className="how-to-play-bar">
      <button type="button" className="how-to-play-back" onClick={onBack}>
        <Icon name="back" size={17} />{t("Към менюто", "Back to menu")}
      </button>
      <span className="how-to-play-brand"><span className="bg-flag" aria-hidden="true" />{gameName[l]}</span>
    </header>

    <div className="how-to-play-cover">
      <img src={mountains} alt="" />
      <div>
        <h2 id="dialog-heading">{t("Как се играе", "How to play")}</h2>
        <p>{t("Избери име, роден град и талант. Историята ти започва от раждането.",
          "Choose a name, birthplace and talent. Your story begins at birth.")}</p>
      </div>
    </div>

    <section className="guide-year" aria-labelledby="guide-year-title">
      <div className="guide-year-copy">
        <h3 id="guide-year-title">{t("Година по година", "One year at a time")}</h3>
        <p>{t("Натисни „+1 година“, за да пораснеш. Случките и решенията ти остават в дневника.",
          "Tap “+1 year” to grow older. The journal keeps a record of what happens and what you decide.")}</p>
      </div>
      <div className="guide-demo">
        <div className="guide-demo-journal">
          <div className="guide-demo-label"><Icon name="journal" size={16} />{t("Пробен дневник", "Sample journal")}</div>
          <div className="guide-demo-entry" role="status" aria-atomic="true">
            <strong>{ageLabel(sampleAge, l)}</strong>
            <span>{sampleEntries[sampleAge][l]}</span>
          </div>
        </div>
        <button type="button" className="guide-demo-button" onClick={() => setSampleAge(age => (age + 1) % sampleEntries.length)}>
          {reset ? <Icon name="back" size={17} /> : <PlaySymbol />}
          {reset ? t("Отначало", "Reset example") : t("+1 година", "+1 year")}
        </button>
      </div>
    </section>

    <section className="guide-topics" aria-labelledby="guide-topics-title">
      <h3 id="guide-topics-title">{t("Между рождените дни", "Between birthdays")}</h3>
      <ul>
        {topics.map(({ icon, title, description }) => <li key={icon}>
          <span className={`guide-topic-icon guide-topic-icon--${icon}`}><Icon name={icon} size={19} /></span>
          <div><h4>{title}</h4><p>{description}</p></div>
        </li>)}
      </ul>
    </section>

    <footer className="guide-footer">
      <div className="guide-save"><Icon name="check" size={17} />
        <p>{t("Автоматичен запис в браузъра. Миналите истории са в", "Progress autosaves in this browser. Find past lives under")} <strong>{labels.more} → {labels.album}</strong>.</p>
      </div>
      <button type="button" className="start-primary guide-play" onClick={onPlay}>
        <span className="start-play"><PlaySymbol /></span>
        <strong>{hasLife ? t("Продължи", "Continue") : t("Нов живот", "New life")}</strong>
        <Icon name="right" size={19} />
      </button>
    </footer>
  </div>;
}
