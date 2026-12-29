import { activityMoment } from "./activityMoments.ts";
import { healthCareStatus } from "./lifeHealth.ts";
import React, { useLayoutEffect, useRef, useState } from "react";
import {
  annualBudget, getEstate, getLifeActivities, hasPendingStoryDecision, lifePartnerLabel,
  type GameState, type LifeActivityCategory, type LifeActivityOption, type LifeStat, type Memory,
} from "./engine.ts";
import { marriageSummary } from "./maritalFinances.ts";
import { datingFilterGroups, filterDatingOptions, type DatingFilters } from "./matchmaking.ts";
import { justiceTitle } from "./justiceState.ts";
import { activeContraceptive, contraceptionNames } from "./contraception.ts";
import { canAccessAdoption, canAccessFertility } from "./lifeReproduction.ts";
import { adoptionStatus, familyPlayEnabled, pregnancyStatus } from "./reproduction.ts";
import type { Language } from "./session.ts";
import { avatarTreatments, getAvatarStage, getAvatarTreatments } from "./avatar.ts";
import { LifePortrait } from "./AvatarPortrait.tsx";
import { Icon, MenuTitle, copy, lifeStatLabels, money, type IconName } from "./ui.tsx";
import { ChoiceSheet } from "./ChoiceSheet.tsx";
import { activeCompanionCount, MAX_ACTIVE_COMPANIONS } from "./companions.ts";
import { TravelPlanner } from "./TravelPlanner.tsx";
import { SuccessionDialog } from "./LifeEpilogue.tsx";
import type { PeopleId } from "./peopleIdentity.ts";
import { livingHeirs, livingSuccessionLabel } from "./succession.ts";
import { activityCategoryCopy, activitySections, activitySubdirectories, adoptionOptions, canRunInline, datingProfiles, groupActivityOptions, introducedPartner, isAdoptionApplication, lifeNavigationCopy, optionsForActivityDirectory, showActivityInDirectory, singleDirectoryAction, type ActivityDirectoryDetail } from "./activityNavigation.ts";
import { willStatus } from "./inheritanceActivities.ts";
import "./more.css";

const categories = [
  { id: "hospital", title: { bg: "Болница", en: "Hospital" }, clue: { bg: "Лекар и прегледи", en: "Doctors and checkups" }, path: "M5 3h14v18H5zM9 7h6m-3-3v6m-4 4h2m4 0h2m-6 7v-4h4v4" },
  { id: "gym", title: { bg: "Спорт", en: "Gym" }, clue: { bg: "Тичане и тренировки", en: "Running and training" }, path: "M2 10v4m20-4v4M5 7v10m14-10v10M5 12h14M2 12h3m14 0h3" },
  { id: "pets", title: { bg: "Домашни любимци", en: "Pets" }, clue: { bg: "Осиновяване и грижи", en: "Adoption and care" }, path: "M12 21c-2 0-2.8-1.1-4.5-1.1C4.7 19.9 4 17 6 15l3.2-3.4a3.6 3.6 0 0 1 5.6 0L18 15c2 2 1.3 4.9-1.5 4.9-1.7 0-2.5 1.1-4.5 1.1ZM5.6 10.2a2 2 0 1 1-4-1 2 2 0 0 1 4 1ZM11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm5.4 3.2a2 2 0 1 1-4 1 2 2 0 0 1 4-1Z" },
  { id: "holidays", title: { bg: "Почивки", en: "Holidays" }, clue: { bg: "Уикенди и пътувания", en: "Weekends and travel" }, path: "M4 8h16v12H4zM9 8V5h6v3M8 10v8m8-8v8M2 11v6m20-6v6" },
  { id: "family", title: { bg: "Любов и семейство", en: "Love and family" }, clue: { bg: "Срещи, партньор и деца", en: "Dating, partners and children" }, path: "M20.5 5.7a4.7 4.7 0 0 0-6.7 0L12 7.5l-1.8-1.8a4.7 4.7 0 0 0-6.7 6.6l8.5 8.2 8.5-8.2a4.7 4.7 0 0 0 0-6.6Z" },
  { id: "fertility", title: { bg: "Фертилност", en: "Fertility" }, clue: { bg: "Контрацепция, прегледи и лечение", en: "Birth control, checkups and treatment" }, path: "M12 21c-4.4-2.7-7-6.2-7-10a7 7 0 0 1 14 0c0 3.8-2.6 7.3-7 10zM9 11h6m-3-3v6" },
  { id: "adoption", title: { bg: "Осиновяване", en: "Adoption" }, clue: { bg: "Кандидатура и предложения", en: "Application and matches" }, path: "M3 11 12 4l9 7M5 10v10h14V10m-10 6 2 2 4-4" },
  { id: "bank", title: { bg: "Банка", en: "Bank" }, clue: { bg: "Сметки, заеми и ипотека", en: "Accounts, loans and mortgages" }, path: "m3 8 9-5 9 5v2H3zm3 2v8m6-8v8m6-8v8M3 18h18v3H3z" },
  { id: "aesthetics", title: { bg: "Визия и грижа", en: "Aesthetics" }, clue: { bg: "Салони и процедури", en: "Salons and treatments" }, path: "M12 3c0 5-2 7-7 7 5 0 7 2 7 7 0-5 2-7 7-7-5 0-7-2-7-7ZM5 14v6m-3-3h6m12-4v6m-3-3h6" },
  { id: "fun", title: { bg: "Забавления", en: "Fun" }, clue: { bg: "Кино, концерти и излизания", en: "Films, concerts and nights out" }, path: "M4 8h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V8Zm10 0v2m0 2v2m0 2v2m-5-7 1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2L6 13.3l2-.3z" },
  { id: "night-out", title: { bg: "Нощен живот", en: "Nightlife" }, clue: { bg: "Барове, клубове и нови хора", en: "Bars, clubs and meeting people" }, path: "M20.9 13.3A8.5 8.5 0 0 1 10.7 3.1a8.6 8.6 0 1 0 10.2 10.2ZM17 3v5m-2.5-2.5h5" },
  { id: "social", title: { bg: "Социални мрежи", en: "Social media" }, clue: { bg: "Профили и аудитория", en: "Accounts and audiences" }, path: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 3h4m-3 11h2m-3-7 5 2-5 3z" },
  { id: "legacy", title: { bg: "Наследство", en: "Legacy" }, clue: { bg: "Завещание и наследници", en: "Wills and heirs" }, path: "M5 3h9l5 5v13H5zm9 0v6h5m-11 4h8m-8 4h6" },
] as const satisfies ReadonlyArray<{id: LifeActivityCategory; title: Record<Language, string>; clue: Record<Language, string>; path: string}>;

type Category = typeof categories[number];
const directorySections = activitySections.map(section => ({ ...section,
  items: section.categories.map(id => categories.find(item => item.id === id)!),
}));
const categoryTitle = (item: Category) => item.id in activityCategoryCopy
  ? activityCategoryCopy[item.id as keyof typeof activityCategoryCopy] : item.title;
const statOrder = ["health", "looks", "joy", "brains", "influence"] as const satisfies readonly LifeStat[];

export function StatsBars({ life, l }: { life: GameState; l: Language }) {
  const labels = lifeStatLabels(l);
  return <section className="life-status" aria-label={copy(l, "Показатели", "Life stats")}>
    <div className="life-status-inner">
      {statOrder.map(stat => {
        const value = life.stats[stat];
        return <div key={stat} className={`life-status-item stat-${stat}`}
          role="meter" aria-label={labels[stat]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={`${value}%`}>
          <span className="life-status-label" aria-hidden="true">{labels[stat]}</span>
          <div className="life-status-track" aria-hidden="true"><span style={{ width: value + "%" }} /></div>
          <strong className="life-status-value" aria-hidden="true">{value}%</strong>
        </div>;
      })}
    </div>
  </section>;
}

type MoreProps = {
  onAesthetics?: () => void;
  onClose: () => void;
  closeLabel: string;
  life: GameState;
  l: Language;
  onActivity: (id: string) => Memory | undefined;
  onGiveUp: () => void;
  onSwitchHeir: (heir: PeopleId) => void;
  initialCategory?: LifeActivityCategory | null;
  animateEntry?: boolean;
  onJournal?: () => void;
  onHospital?: () => void;
  onContact: (id: PeopleId) => void;
  onPlaces?: () => void;
  onNight?: () => void;
  onJustice: () => void;
  onCategoryBack?: () => void;
  categoryBackLabel: string;
  initialDating?: boolean;
};

function CategoryIcon({ category, size = 20 }: { category: Category; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={category.path} /></svg>;
}

function CategoryStatus({ life, category, l }: { life: GameState; category: LifeActivityCategory; l: Language }) {
  const { bank, family, pets, social } = life.lifeSystems;
  const t = (bg: string, en: string) => copy(l, bg, en);
  let fields: { label: string; value: string | number }[];

  switch (category) {
    case "hospital": {
      const health = healthCareStatus(life);
      fields = [{ label: t("Състояние","Condition"), value: health?.title[l] ?? t("Няма активен проблем","No active concern") }];
      if (health) fields.push({ label: t("Грижа", "Care"), value: health.detail[l] });
      break;
    }
    case "pets": {
      const count = activeCompanionCount(pets);
      fields = [{ label: t("Любимци у дома","Pets at home"), value: count + "/" + MAX_ACTIVE_COMPANIONS }];
      if (!pets.companions && count) fields.push({ label: t("Привързаност","Bond"), value: pets.bond + "%" });
      break;
    }
    case "family": {
      const status = {
        single: t("Без връзка","Single"), dating: t("Излизате","Dating"), committed: t("Сериозна връзка","Committed"),
        engaged: t("Сгодени","Engaged"), married: t("Женени","Married"),
      };
      fields = [{ label: t("Статус","Relationship"), value: status[family.stage] }];
      const partner = lifePartnerLabel(life);
      if (partner) fields.push({ label: t("Партньор","Partner"), value: partner[l] },
        { label: t("Близост","Bond"), value: family.bond + "%" });
      fields.push({ label: t("Деца","Children"), value: family.children });
      const finances = marriageSummary(life);
      if (finances) fields.push({ label: t("Брачни финанси", "Marital finances"), value: finances[l] });
      const pregnancy = pregnancyStatus(life);
      if (pregnancy) fields.push({ label: t("Бременност","Pregnancy"), value: pregnancy[l] });
      break;
    }
    case "fertility": {
      const { evaluationAt, treatmentUntil } = life.lifeSystems.reproduction;
      fields = [{ label: t("Консултация","Consultation"), value: evaluationAt === null ? t("Предстои","Pending") : t("Проведена","Complete") }];
      if (treatmentUntil >= life.age) fields.push({ label: t("Лечение","Treatment"), value: t("В ход","Active") });
      if (familyPlayEnabled(life)) {
        const method = activeContraceptive(life);
        const expired = life.lifeSystems.reproduction.contraception?.method === "iud";
        fields.push({ label: t("Контрацепция","Birth control"), value: method ? contraceptionNames[method][l]
          : expired ? t("Срокът на спиралата изтече","IUD expired") : t("Няма избран метод","No method selected") });
      }
      const pregnancy = pregnancyStatus(life);
      if (pregnancy) fields.push({ label: t("Бременност","Pregnancy"), value: pregnancy[l] });
      break;
    }
    case "bank":
      fields = [
        { label: t("Сметка","Bank account"), value: bank.accountOpen ? money(bank.balance, l) : t("Няма сметка","No account") },
        { label: t("Годишен баланс","Yearly balance"), value: money(annualBudget(life).net, l) },
      ];
      if (bank.loan > 0) fields.push({ label: t("Оставащ заем","Loan balance"), value: money(bank.loan, l) });
      if (bank.mortgage > 0) fields.push({ label: t("Оставаща ипотека","Mortgage balance"), value: money(bank.mortgage, l) });
      if (bank.ownsHome) fields.push({ label: t("Жилище","Home"), value: t("Собствено","Owned") });
      break;
    case "aesthetics": {
      const treatments = getAvatarTreatments(life.history, life.age);
      return <section className="avatar-current" aria-labelledby="avatar-current-heading">
        <LifePortrait life={life} region="badge"/>
        <div>
          <h2 id="avatar-current-heading">{t("Външен вид", "Your appearance")}</h2>
          <p>{getAvatarStage(life.age).label[l]} · {life.age} {t("г.", "years old")}</p>
          {treatments.length > 0 && <p aria-live="polite">{treatments.map(treatment => treatment.label[l]).join(" · ")}</p>}
        </div>
      </section>;
    }
    case "social":
      fields = [{ label: t("Активни профили","Active accounts"), value: Object.keys(social).length }];
      break;
    case "legacy": {
      const estate = getEstate(life);
      fields = [
        { label: t("Нетно наследство","Net estate"), value: money(estate.net, l) },
        { label: t("Завещание","Will"), value: willStatus(life)[l] },
      ];
      break;
    }
    default:
      return null;
  }

  return <dl className="activity-state">{fields.map(({ label, value }) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function ActivityFeedback({ feedback, life, onJournal, onHospital, onContact, l }: {
  feedback: Memory; life: GameState; onJournal?: () => void; onHospital?: () => void; onContact: (id: PeopleId) => void; l: Language;
}) {
  const t = (bg: string, en: string) => copy(l, bg, en);
  const text = activityMoment(feedback, life.seed)?.[l] ?? feedback.text[l];
  const statLabels = lifeStatLabels(l);
  const deltas = statOrder.filter(stat => feedback.statsDelta?.[stat]);
  const casual = feedback.id.startsWith("family.casual.");
  const pregnancy = casual && life.lifeSystems.reproduction.notice?.kind === "test";
  const clinic = casual && !pregnancy && life.lifeSystems.sexualHealth === "test";
  const contact = introducedPartner(life, feedback);
  const followUp = contact ? () => onContact(contact) : clinic && onHospital ? onHospital : onJournal;
  return <div className="activity-feedback" data-testid="activity-outcome">
    <div role="status" className="activity-outcome-copy">
      {text.split("\n\n").map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      {(feedback.cashDelta !== 0 || deltas.length > 0) && <div className="activity-outcome-changes">
        {feedback.cashDelta !== 0 && <span data-positive={feedback.cashDelta > 0}>
          <Icon name="wallet" size={14}/>{feedback.cashDelta > 0 ? "+" : "−"}{money(Math.abs(feedback.cashDelta), l)}
        </span>}
        {deltas.map(stat => {
          const value = feedback.statsDelta?.[stat] ?? 0;
          return <span key={stat} data-positive={value > 0}>{statLabels[stat]} {value > 0 ? "+" : "−"}{Math.abs(value)}</span>;
        })}
      </div>}
    </div>
    {followUp && <button type="button" onClick={followUp}>
      {contact ? t("Виж профила", "View profile") : pregnancy ? t("Към теста за бременност", "Open the pregnancy test")
        : clinic && onHospital ? t("Към болницата", "Open Hospital")
        : t("Към дневника", "View in journal")}<Icon name="right" size={15}/>
    </button>}
  </div>;
}

const activityIcons: Record<string, IconName> = {
  "hospital.gp":"phone", "hospital.grandma":"home", "hospital.clinic":"plus", "hospital.emergency":"bolt",
  "hospital.therapy":"people", "hospital.psychiatrist":"journal", "hospital.eyes":"eye",
  "hospital.treatment":"heart", "hospital.follow-up":"calendar", "hospital.sti-test":"plus", "hospital.sti-treatment":"journal",
  "gym.run":"shoes", "gym.hiit":"bolt", "gym.crossfit":"people",
  "holidays.weekend":"bag", "holidays.picnic":"food", "holidays.local":"pin", "holidays.abroad":"flight",
  "aesthetics.hair":"scissors", "aesthetics.massage":"leaf", "aesthetics.facial":"sparkle",
  "aesthetics.nails":"sparkle", "aesthetics.makeup":"eye", "aesthetics.barber":"scissors",
  "aesthetics.botox":"plus", "aesthetics.filler":"sparkle", "aesthetics.liposuction":"heart", "aesthetics.augmentation":"plus",
  "fun.club":"music", "fun.bar":"people", "fun.dinner":"food", "fun.cinema":"video",
  "fun.theatre":"sparkle", "fun.concert":"music", "fun.escape-room":"key", "fun.mall":"bag",
  "pets.adopt":"home", "pets.rescue":"heart", "pets.vet":"plus", "pets.play":"sun",
  "family.tinder":"phone", "family.dating-service":"people", "family.casual.protected":"check", "family.casual.unprotected":"sparkle", "family.date-eli":"heart",
  "family.time-together":"clock", "family.commit":"check", "family.engage":"ring", "family.marry":"home",
  "family.call-off-engagement":"back", "family.separate":"back", "family.divorce":"back", "fertility.checkup":"plus", "fertility.treatment":"heart",
  "fertility.iui":"plus", "fertility.ivf":"heart", "fertility.donor-ivf":"heart",
  "fertility.contraception-pill":"plus", "fertility.contraception-iud":"plus",
  "fertility.contraception-tubal":"plus", "fertility.contraception-stop":"close",
  "adoption.apply":"journal", "adoption.accept":"people", "adoption.decline":"clock", "adoption.withdraw":"close",
  "bank.open":"wallet", "bank.deposit":"plus", "bank.withdraw":"down", "bank.loan":"bag",
  "bank.pay-loan":"check", "bank.mortgage":"home", "bank.pay-mortgage":"key",
  "legacy.designate":"people", "legacy.equal":"wallet",
};
const platformIcons: Record<string, IconName> = {
  Instagram:"photo", Facebook:"people", TikTok:"music", YouTube:"video", Vbox7:"video", OnlyFans:"sparkle",
};
const socialActionIcons: Record<string, IconName> = {
  register:"plus", photo:"photo", reel:"video", live:"live", post:"journal", event:"clock", video:"video",
  duet:"people", short:"video", clip:"video", series:"album", collab:"people",
};

const rowTones = ["rose", "teal", "amber", "indigo", "sage", "violet"] as const;

function ActivityRow({ category, option, tone, ageLock, onOpen, l }: {
  category: Category; option: LifeActivityOption; tone: typeof rowTones[number]; ageLock?: number;
  onOpen: () => void; l: Language;
}) {
  const [domain, group, action] = option.id.split(".");
  const icon = domain === "social" ? socialActionIcons[action] : activityIcons[option.id] ?? activityIcons[domain + "." + group];
  const cost = option.cashDelta;
  return <li className="activity-entry">
    <button type="button" className="activity-card" aria-haspopup="dialog" data-activity-id={option.id} data-locked={Boolean(option.blocked)} onClick={onOpen}>
      <span className="activity-row-icon" data-tone={tone}>{icon ? <Icon name={icon} size={16}/> : <CategoryIcon category={category} size={16}/>}</span>
      <strong>{option.label[l]}</strong>
      <span className="activity-row-tail">
        {ageLock && <span className="activity-age" aria-label={copy(l, "Достъпно от " + ageLock + " г.", "Available from age " + ageLock)}>{ageLock}+</span>}
        {!ageLock && cost !== 0 && <span className={"activity-price " + (cost > 0 ? "cash-in" : "cash-out")}>{cost > 0 ? "+" : "−"}{money(Math.abs(cost), l)}</span>}
        {option.blocked && <span className="activity-row-lock" aria-label={copy(l, "Заключено", "Locked")}><Icon name="key" size={14}/></span>}
        <Icon name="next" size={14}/>
      </span>
    </button>
  </li>;
}

function ActivityDetails({ option, onChoose, l }: { option: LifeActivityOption; onChoose: (id: string) => void; l: Language }) {
  const t = (bg: string, en: string) => copy(l, bg, en);
  const labels = lifeStatLabels(l);
  const deltas = statOrder.filter(key => option.statDelta[key]);
  const treatment = avatarTreatments.find(item => item.id === option.id);
  const cost = option.cashDelta;
  return <div className="activity-detail">
    <p className="activity-description">{option.description[l]}</p>
    {cost !== 0 && <div className="activity-meta">
      <span><Icon name="wallet" size={15}/>{(cost > 0 ? "+" : "−") + money(Math.abs(cost), l)}</span>
    </div>}
    {treatment && <p className="avatar-treatment-note">
      {treatment.label[l]} · {treatment.years === 1 ? t("тази година", "this year") : t("тази и следващата година", "this year and next")}
    </p>}
    {deltas.length > 0 && <div className="activity-meta">
      {deltas.map(stat => {
        const delta = option.statDelta[stat] ?? 0;
        return <span key={stat} className={"activity-delta stat-" + stat}>{labels[stat]} {delta > 0 ? "+" : "−"}{Math.abs(delta)}</span>;
      })}
    </div>}
    <button type="button" className="primary-button activity-confirm" data-activity-confirm={option.id} onClick={() => onChoose(option.id)}>
      {t("Потвърди", "Confirm")}<Icon name="right" size={17}/>
    </button>
  </div>;
}

export function More({ life, l, onActivity, onGiveUp, onSwitchHeir, initialCategory = null, initialDating = false, animateEntry = false, onJournal, onHospital, onContact, onPlaces, onNight, onJustice, onAesthetics, onClose, closeLabel, onCategoryBack, categoryBackLabel }: MoreProps) {
  const [selected, setSelected] = useState(initialCategory === "adoption" ? "family" : initialCategory);
  const [target, setTarget] = useState<ActivityDirectoryDetail>();
  const [expanded, setExpanded] = useState<string | null>(initialCategory === "adoption" ? "adoption" : null);
  const [panel, setPanel] = useState<{ option: LifeActivityOption; feedback?: Memory; message?: string }>();
  const [picker, setPicker] = useState<LifeActivityOption[]>(() => initialDating ? datingProfiles(getLifeActivities(life)) : []);
  const [datingFilters, setDatingFilters] = useState<DatingFilters>({});
  const [choosingHeir, setChoosingHeir] = useState(false);
  const heirs = selected === "legacy" ? livingHeirs(life) : [];
  const focusHeading = useRef(initialCategory !== null);
  const animateDirectory = useRef(animateEntry);
  const heading = useRef<HTMLHeadingElement>(null);
  const screen = useRef<HTMLElement>(null);
  const t = (bg: string, en: string) => copy(l, bg, en);
  const category = categories.find(item => item.id === selected);
  const allOptions = getLifeActivities(life).filter(option => showActivityInDirectory(life, option) &&
    option.id !== "bank.mortgage" && !["aesthetics.filler", "aesthetics.botox"].includes(option.id));
  const availableByAge = allOptions.filter(option => (option.minAge ?? 0) <= life.age);
  const nested = categories.find(item => (selected === "hospital" && item.id === "fertility" && canAccessFertility(life)) ||
    (selected === "family" && item.id === "adoption" && canAccessAdoption(life)));
  const nestedOptions = nested?.id === "adoption" ? adoptionOptions(allOptions) : availableByAge.filter(option => option.category === nested?.id);
  const inlineNested = nested?.id === "adoption" || nestedOptions.length <= 1 || expanded === nested?.id;

  useLayoutEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    const viewport = screen.current?.closest(".game-layout");
    if (viewport) viewport.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [selected, target]);

  function changeCategory(next: LifeActivityCategory | null) {
    animateDirectory.current = false;
    focusHeading.current = true;
    setPanel(undefined);
    setPicker([]);
    setExpanded(next === "adoption" ? "adoption" : null);
    setTarget(undefined);
    setSelected(next === "adoption" ? "family" : next);
  }

  function openDirectory(next?: ActivityDirectoryDetail) {
    focusHeading.current = true;
    setTarget(next);
  }

  function chooseActivity(option: LifeActivityOption) {
    const feedback = onActivity(option.id);
    setPanel(feedback ? { option, feedback } : { option, message: t("Действието вече не е достъпно.", "This activity is no longer available.") });
  }

  function openActivity(option: LifeActivityOption, direct = false) {
    if (option.blocked) setPanel({ option, message: option.blocked[l] });
    else if (direct) chooseActivity(option);
    else setPanel({ option });
  }

  function closePanel() {
    if (picker.length && panel && !panel.feedback) {
      setPanel(undefined);
      return;
    }
    const id = picker[0]?.branch?.id ?? panel?.option.id;
    setPicker([]);
    setPanel(undefined);
    if (initialDating && onCategoryBack) { onCategoryBack(); return; }
    if (!id) return;
    requestAnimationFrame(() => {
      const row = screen.current?.querySelector<HTMLButtonElement>("[data-activity-id=" + CSS.escape(id) + "]");
      (row ?? screen.current?.querySelector<HTMLButtonElement>("button[aria-expanded=true]"))?.focus({ preventScroll: true });
    });
  }

  function rows(item: Category, options: LifeActivityOption[], inline = false) {
    return <ul className={"activity-list" + (inline ? " activity-inline-list" : "")} role="list">
      {groupActivityOptions(options).map(([first, ...others], index) => {
        const branch = first.branch;
        const option = branch ? {
          ...first, id: branch.id, label: branch.label,
          blocked: branch.id !== "dating-app" && !branch.id.startsWith("fertility-clinic.")
            && [first, ...others].every(candidate => candidate.blocked) ? first.blocked : null,
        } : first;
        return <ActivityRow category={item} option={option} tone={rowTones[index % rowTones.length]}
          ageLock={!life.finished && option.minAge !== undefined && life.age < option.minAge ? option.minAge : undefined}
          key={option.id} onOpen={() => branch && !option.blocked ? setPicker([first, ...others]) : openActivity(option,
            isAdoptionApplication(option.id) || (inline && options.length === 1 && canRunInline(option)))} l={l}/>;
      })}
    </ul>;
  }

  const branch = picker[0]?.branch;
  const dating = branch?.id === "dating-app";
  const candidates = dating ? filterDatingOptions(picker, datingFilters) : picker;
  const modal = (panel || branch) && <ChoiceSheet className="activity-sheet" title={
    panel?.feedback?.title[l] ?? panel?.option.label[l] ?? branch?.label[l] ?? ""
  }
    closeLabel={t("Затвори", "Close")} onClose={closePanel}>
    {panel ? (panel.feedback ? <ActivityFeedback feedback={panel.feedback} {...{life, onJournal, onHospital, onContact, l}}/>
      : panel.message ? <p className="activity-blocked" role="status">{panel.message}</p>
      : <ActivityDetails option={panel.option} onChoose={() => chooseActivity(panel.option)} l={l}/>)
      : branch && <>
        <p className="activity-description">{branch.description[l]}</p>
        {dating && <details className="dating-filters" open={Object.values(datingFilters).some(Boolean) || undefined}>
          <summary>{t("Филтри", "Filters")}</summary>
          <div className="dating-filter-fields">
            {datingFilterGroups.map(filter => <label key={filter.key}>{filter.label[l]}
              <select value={datingFilters[filter.key] ?? ""} onChange={event => {
                const value = event.currentTarget.value;
                setDatingFilters(current => ({ ...current, [filter.key]: value }));
              }}>
                <option value="">{t("Без значение", "Any")}</option>
                {filter.options.map(option => <option key={option.value} value={option.value}>{option.label[l]}</option>)}
              </select>
            </label>)}
            {Object.values(datingFilters).some(Boolean) && <button type="button" className="secondary-button"
              onClick={() => setDatingFilters({})}>{t("Изчисти филтрите", "Clear filters")}</button>}
          </div>
        </details>}
        {!candidates.length && <p className="activity-description" role="status">{t("Няма профили с тези предпочитания.", "No profiles match those preferences.")}</p>}
        <ul className="activity-list heir-picker" role="list">
          {candidates.map(option => <li className="activity-entry" key={option.id}>
            <button type="button" className="activity-card" data-activity-person={option.id}
              disabled={Boolean(option.blocked)} onClick={() => option.confirm ? openActivity(option) : chooseActivity(option)}>
              <span className="activity-row-icon" data-tone="sage"><Icon
                name={option.category === "night-out" ? "moon" : branch.id === "wedding-plan" ? "heart" : "people"} size={16}/></span>
              <span className="heir-picker-name"><strong>{option.label[l]}</strong>
                <small>{option.description[l]}</small>
                {(option.cashDelta < 0 || option.blocked) && <small>{[
                  option.cashDelta < 0 ? money(-option.cashDelta, l) : "", option.blocked?.[l],
                ].filter(Boolean).join(" · ")}</small>}
              </span>
              <Icon name="next" size={14}/>
            </button>
          </li>)}
        </ul>
      </>}
  </ChoiceSheet>;

  function directoryRow(item: Category) {
    const single = singleDirectoryAction(item.id, availableByAge);
    const open = expanded === item.id;
    const inline = Boolean(single || open);
    const control = <button type="button" key={item.id} data-category={item.id} aria-expanded={inline ? open : undefined}
      aria-labelledby={"directory-title-" + item.id} aria-describedby={"directory-clue-" + item.id}
      className={`activity-category activity-${item.id}`} onClick={() => inline ? setExpanded(open ? null : item.id) : changeCategory(item.id)}>
      <span className="activity-category-icon"><CategoryIcon category={item} /></span>
      <span className="activity-category-copy">
        <strong id={"directory-title-" + item.id}>{categoryTitle(item)[l]}</strong>
        <small id={"directory-clue-" + item.id}>{item.clue[l]}</small>
      </span>
      <Icon name={inline ? "down" : "next"} size={15} />
    </button>;
    return inline ? <div key={item.id} className="activity-disclosure">{control}
      {open && rows(item, availableByAge.filter(option => option.category === item.id), true)}
    </div> : control;
  }

  if (!category) return <section key="directory" ref={screen} className={animateDirectory.current ? "more-screen menu-enter" : "more-screen"} aria-labelledby="more-heading">
    <header className="more-heading">
      <MenuTitle onClose={onClose} closeLabel={closeLabel}><h1 ref={heading} id="more-heading" tabIndex={-1}>{lifeNavigationCopy.activities[l]}</h1></MenuTitle>
    </header>
    <div className="activity-directory more-directory">
      {directorySections.map((section, index) => <React.Fragment key={section.title.en}>
        <h2 className="activity-section-heading">{section.title[l]}</h2>
        {index === 1 && onPlaces && <button type="button" className="activity-category" data-testid="open-city" onClick={onPlaces}>
          <span className="activity-category-icon"><Icon name="places" /></span>
          <span className="activity-category-copy"><strong>{t("Град и преместване", "City & moving")}</strong></span>
          <Icon name="next" size={15}/>
        </button>}
        {section.items.filter(item => item.id !== "night-out" || availableByAge.some(option => option.category === item.id)).map(directoryRow)}
      </React.Fragment>)}
      {!life.finished && life.age >= 10 && <button type="button" className="activity-category activity-justice"
        data-category="crime" onClick={onJustice}>
        <span className="activity-category-icon"><Icon name="justice"/></span>
        <span className="activity-category-copy"><strong>{lifeNavigationCopy.justice[l]}</strong><small>{justiceTitle(life)[l]}</small></span>
        <Icon name="next" size={15}/>
      </button>}
    </div>
    <div className="more-secondary">
      {onNight && <button type="button" data-testid="more-open-night" onClick={onNight}><Icon name="moon" size={17}/>{t("След полунощ", "After Midnight")}<Icon name="next" size={15}/></button>}
      {!life.finished && <button type="button" className="more-give-up" onClick={onGiveUp}>
        <Icon name="close" size={17} />{t("Откажи се", "Give up")}<Icon name="next" size={15}/>
      </button>}
    </div>
    {modal}
  </section>;

  const directories = activitySubdirectories(life, category.id, availableByAge);
  const detail = target && directories.find(entry => entry.target.kind === target.kind && entry.target.id === target.id);
  const optionsForCategory = optionsForActivityDirectory(category.id, category.id === "social" ? availableByAge : allOptions, detail?.target);

  return <section key={detail ? `${detail.target.kind}-${detail.target.id}` : category.id} ref={screen} className={"more-screen activity-" + category.id} aria-labelledby="more-heading">
    <header className="more-heading">
      <MenuTitle back onClose={detail ? () => openDirectory() : selected === "fertility" ? () => changeCategory("hospital") : onCategoryBack ?? (() => changeCategory(null))}
        closeLabel={detail ? (category.id === "pets" ? t("Назад към любимците", "Back to pets") : t("Назад към социалните мрежи", "Back to social media")) : selected === "fertility" ? t("Към болницата", "Back to Hospital") : onCategoryBack ? categoryBackLabel : lifeNavigationCopy.backToActivities[l]}>
        <h1 ref={heading} id="more-heading" tabIndex={-1}>{detail?.title[l] ?? categoryTitle(category)[l]}</h1>
      </MenuTitle>
    </header>
    {detail ? <p className="activity-note">{detail.subtitle[l]}</p> : <CategoryStatus life={life} category={category.id} l={l}/>}
    {heirs.length > 0 && <button type="button" className="activity-category activity-legacy" aria-haspopup="dialog"
      data-testid="open-living-succession" onClick={() => setChoosingHeir(true)}>
      <span className="activity-category-icon"><Icon name="people"/></span>
      <span className="activity-category-copy"><strong>{livingSuccessionLabel[l]}</strong></span>
      <Icon name="next" size={16}/>
    </button>}
    {category.id === "aesthetics" && onAesthetics && <button type="button" className="activity-category" onClick={onAesthetics} data-testid="open-aesthetics">
      <span className="activity-category-icon"><Icon name="sparkle"/></span>
      <span className="activity-category-copy"><strong>{t("Премиум процедури", "Premium treatments")}</strong></span>
      <Icon name="next" size={16}/>
    </button>}
    {nested && <div className="activity-disclosure">
      <button type="button" data-category={nested.id} className={`activity-category activity-${nested.id}`}
        aria-expanded={inlineNested ? expanded === nested.id : undefined}
        onClick={() => inlineNested ? setExpanded(expanded === nested.id ? null : nested.id) : changeCategory(nested.id)}>
        <span className="activity-category-icon"><CategoryIcon category={nested}/></span>
        <span className="activity-category-copy"><strong>{nested.title[l]}</strong>
          <small>{nested.id === "adoption" ? adoptionStatus(life)?.[l] ?? nested.clue[l] : nested.clue[l]}</small></span>
        <Icon name={inlineNested ? "down" : "next"} size={16}/>
      </button>
      {expanded === nested.id && rows(nested, nestedOptions, true)}
    </div>}
    {!life.finished && hasPendingStoryDecision(life) && onJournal && category.id !== "hospital" && category.id !== "legacy" && <div className="activity-unlock">
      <span>{t("Първо вземи решението за тази година.", "Make this year’s story decision to unlock activities.")}</span>
      <button type="button" onClick={onJournal}>{t("Към решението", "Go to decision")}<Icon name="right" size={15} /></button>
    </div>}
    {!detail && directories.length > 0 && <div className="activity-directory">
      {directories.map(entry => <button key={entry.target.id} type="button" className="activity-category"
        data-testid={`open-${entry.target.kind}-${entry.target.id}`} onClick={() => openDirectory(entry.target)}>
        <span className="activity-category-icon">{entry.target.kind === "pet" ? <CategoryIcon category={category}/>
          : <Icon name={platformIcons[entry.title.en] ?? "more"}/>}</span>
        <span className="activity-category-copy"><strong>{entry.title[l]}</strong><small>{entry.subtitle[l]}</small></span>
        <Icon name="next" size={17}/>
      </button>)}
    </div>}
    {optionsForCategory.length > 0 && rows(category, optionsForCategory)}
    {category.id === "holidays" && life.age >= 7 && <TravelPlanner life={life} language={l} onBook={chooseActivity} />}
    {modal}
    {choosingHeir && heirs.length > 0 && <SuccessionDialog l={l} heirs={heirs} living
      onClose={() => setChoosingHeir(false)} onContinue={onSwitchHeir} />}
  </section>;
}
