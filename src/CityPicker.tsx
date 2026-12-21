import { useState } from "react";
import { cities, cityIds, type City } from "./cities.ts";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import { randomBirthplaceLabel } from "./lifeProfile.ts";
import type { Language } from "./session.ts";
import { Icon, copy } from "./ui.tsx";

export function CityPicker({ id, city, language, onChange, disabled, onRandom }: {
  id: string; city: City | null; language: Language; onChange: (city: City) => void; disabled?: boolean; onRandom?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const t = (bg: string, en: string) => copy(language, bg, en);
  const search = query.trim().toLocaleLowerCase(language);
  const visible = cityIds.filter(key => [cities[key].name.bg, cities[key].name.en]
    .some(name => name.toLocaleLowerCase(language).includes(search)))
    .sort((a, b) => cities[a].name[language].localeCompare(cities[b].name[language], language));

  function choose(next: City) {
    onChange(next);
    setOpen(false);
  }

  return <>
    <button id={id} type="button" className="choice-tile choice-tile-trigger" disabled={disabled}
      aria-haspopup="dialog" aria-expanded={open} onClick={() => { setQuery(""); setOpen(true); }}>
      <Icon name="pin" size={16}/><span>{city ? cities[city].name[language] : randomBirthplaceLabel[language]}</span><Icon name="next" size={14}/>
    </button>
    {open && <ChoiceSheet title={t("Избери град", "Choose a city")} closeLabel={t("Затвори", "Close")} onClose={() => setOpen(false)}>
      <input className="choice-sheet-search" type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder={t("Потърси град", "Search cities")} aria-label={t("Потърси град", "Search cities")}/>
      {onRandom && <button className="choice-tile" type="button" aria-pressed={city === null}
        onClick={() => { onRandom(); setOpen(false); }}><Icon name="shuffle"/><span>{randomBirthplaceLabel[language]}</span></button>}
      <div className="choice-city-grid">
        {visible.map(key => <button type="button" className="choice-tile" key={key} aria-pressed={key === city} onClick={() => choose(key)}>
          <span>{cities[key].name[language]}</span>{key === city && <Icon name="check" size={16}/>}
        </button>)}
      </div>
      {visible.length === 0 && <p role="status">{t("Няма намерени градове.", "No cities found.")}</p>}
    </ChoiceSheet>}
  </>;
}
