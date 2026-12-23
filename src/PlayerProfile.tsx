import React, { useState } from "react";
import { getAvatarLook } from "./avatar.ts";
import { AvatarPortrait, LifePortrait } from "./AvatarPortrait.tsx";
import { familyChronicle, familyTree, type FamilyMember } from "./familyTree.ts";
import { cities, type City } from "./cities.ts";
import type { GameState } from "./engine.ts";
import { personAge, personAvatarTraits, personGender, personName } from "./peopleIdentity.ts";
import { maritalStatus, playerBirthday, playerEducation, playerJob, playerStatus, zodiacFor } from "./playerProfile.ts";
import { isAwakenedVampire, vampireAppearanceAge } from "./premiumVampire.ts";
import type { Language } from "./session.ts";
import { ageLabel, copy, Icon, lifeName, money, town } from "./ui.tsx";
import "./player-profile.css";

const cityMotifs = {
  coast: "M2 13c3 0 3-3 6-3s3 3 6 3 3-3 6-3M2 18c3 0 3-3 6-3s3 3 6 3 3-3 6-3",
  danube: "M3 10h18M4 10c0-5 7-5 7 0 0-5 7-5 7 0m-16 6c3 0 3-2 6-2s3 2 6 2 3-2 6-2",
  mountain: "m2 18 7-11 4 6 3-4 6 9M7 10l2 2 2-2",
  inland: "M3 18c5-5 13-5 18 0m-15-5a6 6 0 0 1 12 0M12 4V2M5 7 3 5m16 2 2-2",
  capital: "M4 19V9l5-4 3 3 3-3 5 4v10H4Zm5 0v-4h6v4m-6-8h.01m6 0h.01",
  clock: "M6 21h12V9l-6-6-6 6v12Zm6-11v3l2 1",
  pier: "M3 11h18m-4 0V8m-9 3V8m-5 7c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 19h18",
  hills: "M2 18c2-5 5-6 8-2 3-8 7-8 12 2M9 8l3-4 3 4",
};

export function CityBadge({ city, l }: { city: City; l: Language }) {
  const place = cities[city];
  const motif = city === "tryavna" ? "clock" : city === "burgas" ? "pier" : city === "plovdiv" ? "hills" : place.landscape;
  const code = city === "tryavna" ? "TRY" : city === "samokov" ? "SMK" : place.district;
  return <span className="city-token" data-city={city} data-terrain={place.landscape} role="img" aria-label={place.name[l]} title={place.name[l]}>
    <span className="city-insignia" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={cityMotifs[motif]}/></svg>
      <span className="city-code">{code}</span>
    </span>
  </span>;
}

export function CharacterHeader({ life, l, onProfile, onWallet }: {
  life: GameState; l: Language; onProfile?: () => void; onWallet?: () => void;
}) {
  const night = isAwakenedVampire(life.premium?.vampire);
  const identity = <>
    <span className="character-avatar"><LifePortrait life={life} region="badge"/></span>
    <span className="character-identity">
      <strong className="character-name">{lifeName(l, life)}</strong>
      <span className="character-occupation">
        <span className="character-status">{night && <span className="character-night">{copy(l, "Кръволак", "Kravolak")} · </span>}{playerStatus(life)[l]}</span>
        <span className="character-age" data-testid={onProfile ? "chapter-age" : undefined}>{life.age}<span aria-hidden="true"> {copy(l, "г.", "yr")}</span></span>
      </span>
    </span>
  </>;
  const balance = <><strong>{money(life.cash, l)}</strong><span>{copy(l, "Налични пари", "Cash balance")}</span></>;
  return <div className="character-header">
    {onProfile ? <button type="button" className="character-summary" aria-haspopup="dialog" aria-label={copy(l, "Профил на ", "Profile of ") + lifeName(l, life)} onClick={onProfile}>
      {identity}<Icon name="next" size={13}/>
    </button> : <div className="character-summary">{identity}</div>}
    {onWallet ? <button type="button" className="character-money" onClick={onWallet}>{balance}</button>
      : <div className="character-money">{balance}</div>}
  </div>;
}

function memberDetails(life: GameState, member: FamilyMember, l: Language) {
  const age = personAge(life, member.id);
  const death = life.deceased[member.id];
  return [member.label[l], member.connection?.[l], member.adopted && copy(l, "Осиновяване", "Adopted"),
    death && copy(l, personGender(life, member.id) === "male" ? "Починал" : "Починала", "Deceased"),
    age !== null && ageLabel(age, l)].filter(Boolean).join(" · ");
}

function MemberCard({ life, member, l, compact = false }: { life: GameState; member: FamilyMember; l: Language; compact?: boolean }) {
  const age = personAge(life, member.id) ?? life.age;
  const look = getAvatarLook(personAvatarTraits(life, member.id), age);
  const name = personName(life, member.id)[l];
  const details = memberDetails(life, member, l);
  const [first, ...rest] = name.split(" ");
  return <div className="tree-member" data-family-member={member.id} data-deceased={Boolean(life.deceased[member.id])}
    title={compact ? name + " · " + details : undefined}>
    <AvatarPortrait region="badge" className="tree-portrait" look={look}/>
    <div className="tree-member-copy">
      {compact ? <strong><span>{first}</span>{rest.length > 0 && <span>{rest.join(" ")}</span>}</strong> : <strong>{name}</strong>}
      <small>{compact ? member.label[l] + " · " + ageLabel(age, l) + (life.deceased[member.id] ? " †" : "") : details}</small>
    </div>
  </div>;
}

export function FamilyTree({ life, l, tree = familyTree(life) }: { life: GameState; l: Language; tree?: ReturnType<typeof familyTree> }) {
  const { branches, partner, descendantGroups, unlinkedGrandchildren, extended } = tree;
  const chronicle = familyChronicle(life);
  const card = (member: FamilyMember) => <MemberCard key={member.id} life={life} l={l} member={member}/>;
  return <section className="family-tree" aria-label={copy(l, "Родословно дърво", "Family tree")}>
    <div className="tree-chart" data-partner={Boolean(partner)}>
      {branches.length > 0 && <div className="tree-ancestors" data-two={branches.length === 2}>
        {branches.map(({ side, parent, elders }) => <section className="tree-branch" data-side={side} key={side}>
          <h3 className="tree-lineage"><span aria-hidden="true"/>{side === "maternal"
            ? copy(l, "Майчина линия", "Maternal side") : copy(l, "Бащина линия", "Paternal side")}</h3>
          <div className="tree-grandparents" data-paired={elders.length === 2}>
            {elders.map(member => <MemberCard key={member.id} {...{ life, member, l }} compact/>)}
          </div>
          <div className="tree-parent">{parent ? card(parent) : <div className="tree-parent-unknown">
            <strong>{side === "maternal" ? copy(l, "Майка", "Mother") : copy(l, "Баща", "Father")}</strong>
            <small>{copy(l, "Няма запис", "No record")}</small>
          </div>}</div>
        </section>)}
      </div>}
      <div className="tree-centre">
        <div className="tree-member tree-self">
          <LifePortrait life={life} region="badge" className="tree-portrait"/>
          <div className="tree-member-copy"><strong>{lifeName(l, life)}</strong><small>{copy(l, "Ти", "You")} · {ageLabel(life.age, l)}</small></div>
        </div>
        {partner && <div className="tree-partner"><MemberCard life={life} l={l} member={partner}/></div>}
      </div>
      {descendantGroups.length > 0 && <section className="tree-descendants" aria-labelledby="tree-children-heading">
        <h3 id="tree-children-heading">{copy(l, "Деца", "Children")}</h3>
        <div className="tree-children">{descendantGroups.map(({ child, grandchildren }) => <div key={child.id} className="tree-descendant-group">
          {card(child)}
          {grandchildren.length > 0 && <div className="tree-grandchildren">{grandchildren.map(card)}</div>}
        </div>)}</div>
      </section>}
      {unlinkedGrandchildren.length > 0 && <section className="tree-descendants" aria-labelledby="tree-grandchildren-heading">
        <h3 id="tree-grandchildren-heading">{copy(l, "Внуци", "Grandchildren")}</h3>
        <div className="tree-children">{unlinkedGrandchildren.map(card)}</div>
      </section>}
    </div>
    {chronicle.length > 0 && <details className="tree-extended">
      <summary><Icon name="journal" size={16}/><strong>{copy(l, "Семейна хроника", "Family chronicle")}</strong><Icon name="down" size={15}/></summary>
      <ol className="tree-chronicle">{chronicle.map(entry => <li key={entry.id}>
        <small>{entry.age === null ? copy(l, "Преди раждането", "Before birth")
          : entry.age === 0 ? copy(l, "При раждането", "At birth") : ageLabel(entry.age, l)}</small>
        <strong>{entry.title[l]}</strong>
        <p>{entry.text[l]}</p>
      </li>)}</ol>
    </details>}
    {extended.length > 0 && <details className="tree-extended">
      <summary><Icon name="people" size={16}/><strong>{copy(l, "Други роднини", "Other relatives")}</strong><span>{extended.length}</span><Icon name="down" size={15}/></summary>
      <div className="tree-other">{extended.map(member => <MemberCard key={member.id} life={life} l={l} member={member}/>)}</div>
    </details>}
  </section>;
}

const birthdays = {
  bg: new Intl.DateTimeFormat("bg-BG", { dateStyle: "long", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }),
};

export function PlayerProfile({ life, l, onAesthetics, onWardrobe }: {
  life: GameState; l: Language; onAesthetics: () => void; onWardrobe: () => void;
}) {
  const [tree, setTree] = useState(false);
  const { pets } = life.lifeSystems;
  const pedigree = familyTree(life);
  const birthday = playerBirthday(life);
  const male = life.avatar?.presentation === "male";
  const { partner, children } = pedigree;
  const job = playerJob(life);
  const petsList = pets.companions ? companionsAtHome(pets).map(pet => pet.name[l]).join(", ")
    : [pets.adopted && copy(l, "куче", "dog"), pets.rescued && copy(l, "котка", "cat")].filter(Boolean).join(", ");
  const none = copy(l, "Няма", "None");
  const facts: [string, React.ReactNode][] = [
    ...(isAwakenedVampire(life.premium?.vampire) ? [
      [copy(l, "Природа", "Nature"), copy(l, "Кръволак", "Kravolak")],
      [copy(l, "Видима възраст", "Visible age"), ageLabel(vampireAppearanceAge(life, life.premium?.vampire), l)],
    ] as [string, string][] : []),
    [copy(l, "Пол", "Sex"), male ? copy(l, "Мъжки", "Male") : copy(l, "Женски", "Female")],
    [copy(l, "Дата на раждане", "Date of birth"), <time dateTime={birthday.toISOString().slice(0, 10)}>{birthdays[l].format(birthday)}</time>],
    [copy(l, "Зодия", "Zodiac sign"), zodiacFor(birthday)[l]],
    [copy(l, "Семеен статус", "Relationship status"), maritalStatus(life)[l]],
    [copy(l, "Партньор", "Partner"), partner ? personName(life, partner.id)[l] : none],
    [copy(l, "Деца", "Children"), children.length ? <ul className="profile-children">
      {children.map(member => <li key={member.id}>{personName(life, member.id)[l]} <small>{memberDetails(life, member, l)}</small></li>)}
    </ul> : none],
    [copy(l, "Образование", "Education"), playerEducation(life)[l]],
    ...(job ? [[copy(l, "Работа", "Job"), job[l]] as [string, string]] : []),
    [copy(l, "Град", "City"), town(life.city, l)],
    ...(petsList ? [[copy(l, "Домашни любимци", "Pets"), petsList] as [string, string]] : []),
  ];
  return <>
    {!tree && <div className="profile-heading">
      <span className="profile-portrait"><LifePortrait life={life} region="badge"/></span>
      <div><strong>{lifeName(l, life)}</strong><span>{ageLabel(life.age, l)}</span></div>
    </div>}
    <div className={tree ? "profile-tree-bar" : undefined}>
      <button type="button" className={tree ? "profile-tree-back" : "secondary-button profile-tree-toggle"}
        aria-controls="profile-tree" aria-expanded={tree} onClick={() => setTree(!tree)}>
        <Icon name={tree ? "back" : "people"} size={17}/>{tree ? copy(l, "Към профила", "Back to profile") : copy(l, "Родословно дърво", "Family tree")}
      </button>
      {tree && <h3>{copy(l, "Родословие", "Family tree")}</h3>}
    </div>
    <div id="profile-tree" hidden={!tree}>{tree && <FamilyTree life={life} l={l} tree={pedigree}/>}</div>
    {!tree && <>
      <dl className="profile-facts">
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {!life.finished && <button type="button" className="secondary-button profile-aesthetics" onClick={onAesthetics}>
        <Icon name="sparkle" size={15}/>{copy(l, "Визия и грижа", "Aesthetics")}
      </button>}
      {!life.finished && <button type="button" className="secondary-button profile-aesthetics" onClick={onWardrobe}>
        <Icon name="bag" size={15}/>{copy(l, "Гардероб", "Wardrobe")}
      </button>}
    </>}
  </>;
}
import { companionsAtHome } from "./companions.ts";
