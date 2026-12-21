import { useState } from "react";
import mountains from "../public/art/home-stara-planina.webp";
import { gameName } from "./brand.ts";
import type { Language } from "./session.ts";
import { Icon, PlaySymbol, ageLabel, copy, tabLabels } from "./ui.tsx";
import { guideCopy, guideSample, guideTopics } from "./howToPlayCopy.ts";
import "./how-to-play.css";

const topicIcons = { career: "school", people: "people", more: "more", activity: "trend" } as const;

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
  const careerTitle = `${labels.career} / ${tabLabels(l, 18).career}`;
  const reset = sampleAge === guideSample.length - 1;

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
        <h2 id="dialog-heading">{guideCopy.title[l]}</h2>
        <p>{guideCopy.intro[l]}</p>
      </div>
    </div>

    <section className="guide-year" aria-labelledby="guide-year-title">
      <div className="guide-year-copy">
        <h3 id="guide-year-title">{guideCopy.yearTitle[l]}</h3>
        <p>{guideCopy.year[l]}</p>
      </div>
      <div className="guide-demo">
        <div className="guide-demo-journal">
          <div className="guide-demo-label"><Icon name="journal" size={16} />{guideCopy.sample[l]}</div>
          <div className="guide-demo-entry" role="status" aria-atomic="true">
            <strong>{ageLabel(sampleAge, l)}</strong>
            <span>{guideSample[sampleAge][l]}</span>
          </div>
        </div>
        <button type="button" className="guide-demo-button" onClick={() => setSampleAge(age => (age + 1) % guideSample.length)}>
          {reset ? <Icon name="back" size={17} /> : <PlaySymbol />}
          {reset ? guideCopy.reset[l] : t("+1 година", "+1 year")}
        </button>
      </div>
    </section>

    <section className="guide-topics" aria-labelledby="guide-topics-title">
      <h3 id="guide-topics-title">{guideCopy.topicsTitle[l]}</h3>
      <ul>
        {guideTopics.map(({ id, title, description }) => <li key={id}>
          <span className={`guide-topic-icon guide-topic-icon--${topicIcons[id]}`}><Icon name={topicIcons[id]} size={19} /></span>
          <div><h4>{id === "career" ? careerTitle : title[l]}</h4><p>{description[l]}</p></div>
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
