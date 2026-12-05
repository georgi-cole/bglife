import { useState } from "react";
import { avatarPalettes, avatarPartColors, avatarParts, avatarPresets, avatarStages, getAvatarLook, type AvatarPart, type AvatarPresentation, type AvatarTraits } from "./avatar.ts";
import { AvatarPortrait } from "./AvatarPortrait.tsx";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import { CityPicker } from "./CityPicker.tsx";
import { cities, cityIds, type City } from "./cities.ts";
import { automaticAppearance, dispositions, generatedName, HEIR_CASH, talents, validName,
  type Disposition, type NewLifeDraft, type Talent } from "./lifeProfile.ts";
import { lifeDraw } from "./mortality.ts";
import type { Language } from "./session.ts";
import { Icon, MenuTitle, copy, money, type IconName } from "./ui.tsx";
import "./avatar.css";
import "./newLife.css";

type Props = { l: Language; vip: boolean; onVip: () => void; onClose: () => void; nightAvailable?: boolean; onStart: (draft: NewLifeDraft, nightInheritance?: boolean) => void };
type Editor = "appearance" | "disposition" | "talent";
const sampleSeed = () => globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? Date.now() >>> 0;

function randomDraft() {
  const seed = sampleSeed();
  const fields = Object.keys(talents) as Talent[];
  const presentation: AvatarPresentation = lifeDraw(seed,0,0x531ba287) < .5 ? "female" : "male";
  return {
    seed, presentation, city: cityIds[Math.floor(lifeDraw(seed,0,0x9ae82571) * cityIds.length)],
    talent: fields[Math.floor(lifeDraw(seed,0,0x641e8d01) * fields.length)],
  };
}

export function AvatarCreator({ l, vip, onVip, onClose, onStart, nightAvailable }: Props) {
  const [seed, setSeed] = useState(sampleSeed);
  const [presentation, setPresentation] = useState<AvatarPresentation>("female");
  const [customName, setCustomName] = useState<string | null>(null);
  const [birthCity, setBirthCity] = useState<City>("tryavna");
  const [talent, setTalent] = useState<Talent>("none");
  const [nightInheritance, setNightInheritance] = useState(false);
  const [wealthy, setWealthy] = useState(false);
  const [disposition, setDisposition] = useState<Disposition | null>(null);
  const [edited, setEdited] = useState<Partial<Record<AvatarPresentation, AvatarTraits>>>({});
  const [editor, setEditor] = useState<Editor | null>(null);
  const [previewAge, setPreviewAge] = useState(0);
  const [previewTraits, setPreviewTraits] = useState<AvatarTraits | null>(null);
  const [selectedPart, setSelectedPart] = useState<AvatarPart>("face");
  const t = (bg: string, en: string) => copy(l, bg, en);
  const suggestedName = generatedName(seed, presentation);
  const name = customName ?? suggestedName;
  const normalized = validName(name);
  const traits = (vip && edited[presentation]) || automaticAppearance(presentation, seed);
  const look = getAvatarLook(traits, 0);
  const availableParts = avatarParts.filter(part => part.tier <= look.stage.tier);
  const part = availableParts.find(part => part.id === selectedPart) ?? availableParts[0];
  const palette = avatarPartColors[part.id];
  const preview = previewTraits ?? traits;
  const previewLook = getAvatarLook(preview, previewAge);
  const editable = previewAge === 0;
  const row = (icon: IconName, label: string, value: string, action: () => void, active: boolean, kind?: Editor) =>
    <button type="button" className="setup-vip-row" data-option={kind ?? "wealthy"} disabled={!vip} onClick={action}
      aria-pressed={!kind ? active : undefined} aria-expanded={kind ? active : undefined} aria-haspopup={kind === "appearance" ? "dialog" : undefined}>
      <span className="setup-icon"><Icon name={icon} size={19}/></span>
      <span><strong>{label}</strong><small>{value}</small></span>
      <Icon name={vip ? kind ? "down" : wealthy ? "check" : "plus" : "key"} size={16}/>
    </button>;

  function openAppearance() {
    setPreviewTraits(traits);
    setPreviewAge(0);
    setSelectedPart("face");
    setEditor("appearance");
  }
  function applyAppearance() {
    if (previewTraits) setEdited(current => ({ ...current, [presentation]: previewTraits }));
    setEditor(null);
  }
  function changeTraits(patch: Partial<AvatarTraits>) {
    setPreviewTraits(current => ({ ...(current ?? traits), ...patch }));
  }
  function reroll() {
    const next = randomDraft();
    setSeed(next.seed);
    setPresentation(next.presentation);
    setBirthCity(next.city);
    setTalent(next.talent);
    setCustomName(null);
    setEdited({});
    setEditor(null);
    setDisposition(null);
    setWealthy(false);
    setNightInheritance(false);
  }
  function startRandom() {
    const next = randomDraft();
    onStart({ seed: next.seed, city: next.city, presentation: next.presentation,
      avatar: automaticAppearance(next.presentation, next.seed),
      profile: { name: generatedName(next.seed, next.presentation), talent: next.talent, vip, wealthy: false, disposition: null } });
  }
  function toggleVip() {
    if (vip) {
      setWealthy(false);
      setDisposition(null);
      setEdited({});
      setEditor(null);
    }
    onVip();
  }
  function start() {
    if (!normalized) return;
    onStart({ seed, city: birthCity, presentation, avatar: traits,
      profile: { name: normalized, talent, vip, wealthy: vip && wealthy, disposition: vip ? disposition : null } }, nightAvailable && nightInheritance);
  }

  return <section className="setup-life" aria-labelledby="new-life-heading">
    <header className="setup-head">
      <MenuTitle onClose={onClose} closeLabel={t("Назад", "Back")} back>
        <h1 id="new-life-heading">{t("Нов живот", "New life")}</h1>
      </MenuTitle>
      <button type="button" className="setup-shuffle" onClick={reroll} aria-label={t("Случаен профил", "Randomize profile")}>
        <Icon name="shuffle" size={18}/>{t("Разбъркай", "Randomize")}
      </button>
    </header>

    <section className="setup-preview" aria-label={t("Новородено", "Newborn")}>
      <AvatarPortrait look={look} className="setup-baby"/>
      <div>
        <span>{t("Новородено", "Newborn")}</span>
        <h2>{name.trim() || suggestedName}</h2>
        <p><Icon name="pin" size={15}/>{cities[birthCity].name[l]}</p>
      </div>
    </section>

    <div className="setup-fields">
      <div className="setup-field">
        <label htmlFor="life-name">{t("Име", "Name")}</label>
        <input id="life-name" value={name} maxLength={48} autoComplete="off" aria-invalid={!normalized}
          aria-describedby={!normalized ? "life-name-error" : undefined}
          onChange={event => setCustomName(event.target.value)}/>
        {!normalized && <small className="setup-error" id="life-name-error">{t("Въведи име с букви.", "Enter a name using letters.")}</small>}
      </div>
      <fieldset className="setup-field setup-gender">
        <legend>{t("Пол", "Sex")}</legend>
        <div>
          <button type="button" aria-pressed={presentation === "female"} onClick={() => setPresentation("female")}>{t("Момиче","Girl")}</button>
          <button type="button" aria-pressed={presentation === "male"} onClick={() => setPresentation("male")}>{t("Момче","Boy")}</button>
        </div>
      </fieldset>
      <div className="setup-field">
        <label htmlFor="birth-city">{t("Град на раждане", "Birth city")}</label>
        <CityPicker id="birth-city" city={birthCity} language={l} onChange={setBirthCity} allowRandom/>
      </div>
      <div className="setup-field">
        <label htmlFor="life-talent">{t("Талант","Talent")}</label>
        <button id="life-talent" type="button" className="choice-tile choice-tile-trigger" aria-haspopup="dialog"
          aria-expanded={editor === "talent"} onClick={() => setEditor("talent")}>
          <Icon name="sparkle" size={16}/><span>{talent === "none" ? t("Без талант", "No talent") : talents[talent][l]}</span><Icon name="next" size={14}/>
        </button>
        {editor === "talent" && <ChoiceSheet title={t("Талант", "Talent")} closeLabel={t("Затвори", "Close")} onClose={() => setEditor(null)}>
          <div className="choice-city-grid">
            {(Object.keys(talents) as Talent[]).map(id => <button key={id} type="button" className="choice-tile"
              aria-pressed={id === talent} onClick={() => { setTalent(id); setEditor(null); }}>
              <span>{talents[id][l]}</span>{id === talent && <Icon name="check" size={16}/>}
            </button>)}
          </div>
        </ChoiceSheet>}
      </div>
    </div>

    {nightAvailable && <label className="secondary-button">
      <input type="checkbox" checked={nightInheritance} onChange={event => setNightInheritance(event.target.checked)} />
      {t("Нощно наследство", "Night inheritance")}
    </label>}
    <button type="button" className="setup-appearance-entry choice-tile" onClick={openAppearance} aria-haspopup="dialog">
      <Icon name="eye" size={22}/><span><strong>{t("Външен вид", "Appearance")}</strong>
      <small>{t("Портрет и преглед по възраст", "Portrait and age preview")}</small></span><Icon name="next" size={17}/>
    </button>
    <section className="setup-vip" aria-labelledby="setup-vip-title">
      <div className="setup-vip-head">
        <h2 id="setup-vip-title">VIP</h2>
        <button type="button" aria-pressed={vip} onClick={toggleVip} data-testid="trial-vip">
          {vip ? t("VIP е включен за теста","VIP trial is on") : t("Пробвай VIP","Try VIP")}
        </button>
      </div>
      {row("wallet", t("Богат наследник","Wealthy heir"), money(HEIR_CASH,l), () => setWealthy(!wealthy), wealthy)}
      {editor === "appearance" && <ChoiceSheet title={t("Външен вид", "Appearance")} closeLabel={t("Затвори", "Close")}
        onClose={() => setEditor(null)} footer={<button type="button" className="primary-button"
          onClick={applyAppearance}>{t("Готово", "Done")}</button>}>
        <div className="setup-preview setup-editor-preview">
          <AvatarPortrait look={previewLook} className="setup-baby" label={t("Портрет на героя", "Character portrait")}/>
          <div><h2>{name.trim() || suggestedName}</h2><p>{previewLook.stage.label[l]}</p></div>
        </div>
        <div className="avatar-feature-tabs setup-age-tabs" role="group" aria-label={t("Преглед по възраст", "Preview by age")}>
          {avatarStages.map(stage => <button type="button" key={stage.id} aria-pressed={previewAge === stage.previewAge}
            onClick={() => setPreviewAge(stage.previewAge)}>{stage.label[l]}</button>)}
        </div>
        {vip && editable && <div className="setup-custom">
          <div className="avatar-feature-tabs" role="group" aria-label={t("Части на лицето", "Facial features")}>
            {availableParts.map(item => <button type="button" key={item.id} aria-pressed={item.id === part.id}
              onClick={() => setSelectedPart(item.id)}>{item.label[l]}</button>)}
          </div>
          {palette && <fieldset className="avatar-palette">
            <legend>{palette.label[l]}</legend>
            <div className="avatar-swatches">
              {avatarPalettes[palette.key].map(shade => <button type="button" key={shade.id} aria-label={shade.label[l]}
                aria-pressed={preview[palette.key] === shade.id} onClick={() => changeTraits({ [palette.key]: shade.id })}>
                <span style={{ backgroundColor: shade.color }}>{preview[palette.key] === shade.id && <Icon name="check" size={17}/>}</span>
              </button>)}
            </div>
          </fieldset>}
          <div className="avatar-option-grid">
            {avatarPresets[part.id].filter(preset => preset.tier <= look.stage.tier).map(preset => (
              <button type="button" key={preset.id} aria-pressed={previewLook.traits[part.id] === preset.id}
                onClick={() => changeTraits({ [part.id]: preset.id })}>
                <AvatarPortrait look={getAvatarLook({ ...preview, [part.id]: preset.id }, 0)} className="avatar-option-image" region={part.id}/>
                <span>{preset.label[l]}</span>
              </button>
            ))}
          </div>
        </div>}
        {!vip && editable && <button type="button" className="secondary-button" onClick={onVip}>
          {t("Пробвай VIP външност", "Try VIP customization")}
        </button>}
      </ChoiceSheet>}
      {row("sparkle", t("Избери черти","Choose traits"), disposition ? dispositions[disposition].label[l]
        : t("По подразбиране","Default"), () => setEditor(editor === "disposition" ? null : "disposition"), editor === "disposition", "disposition")}
      {vip && editor === "disposition" && <fieldset className="setup-custom setup-traits">
        <legend>{t("Характер","Personality")}</legend>
        {(Object.keys(dispositions) as Disposition[]).map(id => <button type="button" key={id} aria-pressed={disposition === id}
          onClick={() => setDisposition(disposition === id ? null : id)}>
          <strong>{dispositions[id].label[l]}</strong><small>{dispositions[id].effect[l]}</small>
        </button>)}
      </fieldset>}
    </section>
    <footer className="setup-footer">
      <button type="button" className="secondary-button" onClick={startRandom}><Icon name="shuffle" size={18}/>{t("Случаен живот", "Random Life")}</button>
      <button type="button" className="primary-button" disabled={!normalized} onClick={start}>
        {t("Започни живота","Start life")}<Icon name="right" size={19}/>
      </button>
    </footer>
  </section>;
}
