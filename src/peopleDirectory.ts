import { currentCaregiver, getRelative, isKin, relativeLabel, relativesOf, type KinRole, type Relative } from "./birthFamily.ts";
import { familyConnection } from "./contactLives.ts";
import type { GameState, PersonId } from "./engine.ts";
import { inheritanceRelation } from "./inheritance.ts";
import type { Death } from "./mortality.ts";
import { isChild, isKnownPerson, isMatchId, personAge, personName, personRelationship, type PeopleId } from "./peopleIdentity.ts";
import { relationshipDuration } from "./relationships.ts";
import { personProfiles } from "./story.ts";
import type { Language } from "./sessionCodec.ts";
import { isTurned } from "./premiumVampire.ts";

type Partner = NonNullable<GameState["lifeSystems"]["family"]["partner"]>;

export type Person = {
  id: PeopleId;
  name: string;
  status: string;
  score?: { label: string; value: number };
  portraitAge: number;
  death?: Death;
};
type Group = { title: string; people: Person[]; dating?: boolean };

export function getPeople(s: GameState, l: Language): Group[] {
  const t = (bg: string, en: string) => l === "bg" ? bg : en;
  const {partner,stage,bond,formerPartners,childProfiles}=s.lifeSystems.family;
  const duration = relationshipDuration(s);
  const stages = {
    single:t("Без връзка","Single"), dating:t("Срещате се","Dating"), committed:t("Във връзка","In a relationship"),
    engaged:t("Сгодени","Engaged"), married:t("В брак","Married"),
  };
  function contact(id: PersonId): Person {
    const profile = personProfiles[id];
    const trust = s.trust[id];
    return {
      id, name:personName(s,id)[l], status:profile.role[l],
      score:{label:t("Доверие","Trust"),value:trust}, portraitAge:personAge(s,id)??0,
    };
  }
  function knownPartner(id: Partner, status: string): Person {
    const profile = id==="appMatch" || id==="serviceMatch" || isMatchId(id) ? null : contact(id);
    return {...profile,id,name:personName(s,id)[l],status,portraitAge:personAge(s,id)??0,score:undefined};
  }

  const former = formerPartners.filter(row=>row.id!==partner).slice().reverse();
  function introducedPeople(source: "evening" | "coworker", status: string): Person[] {
    return Object.entries(s.lifeSystems.family.individuals ?? {}).flatMap(([id, person]) =>
      isMatchId(id) && id !== partner && person?.source === source && !former.some(row => row.id === id) ? [{
        id, name: person.name[l], status: person.publicRole?.[l] ?? status,
        portraitAge: personAge(s, id) ?? 0, score: { label: t("Близост", "Bond"), value: person.bond ?? 0 },
      }] : []);
  }
  const acquaintances = introducedPeople("evening", t("Познат", "Acquaintance"));
  const friends = partner==="friend" || former.some(row=>row.id==="friend") ? [] : [contact("friend")];
  friends.push(...introducedPeople("coworker", t("Приятелство от работа", "Friend from work")));
  const relativeGroups: { title: string; roles: KinRole[] }[] = [
    { title: t("Родители","Parents"), roles: ["mother","father"] },
    { title: t("Братя и сестри","Siblings"), roles: ["sibling"] },
    { title: t("Баби и дядовци","Grandparents"), roles: ["grandmother","grandfather"] },
    { title: t("Лели, чичовци и вуйчовци","Aunts and uncles"), roles: ["aunt","uncle","maternal-uncle"] },
    { title: t("Племенници","Nieces and nephews"), roles: ["niece-nephew"] },
    { title: t("Внуци","Grandchildren"), roles: ["grandchild"] },
    { title: t("Братовчеди","Cousins"), roles: ["cousin"] },
    { title: t("Други познати","Other people"), roles: ["contact-partner","contact-child"] },
  ];
  const caregiver = currentCaregiver(s)?.id;
  function relativeStatus(relative: Relative): string {
    const connection = relative.role === "contact-partner" || relative.role === "contact-child"
      ? familyConnection(s, relative) : undefined;
    return (connection ?? relativeLabel(relative))[l];
  }
  function relativeCard(relative: Relative): Person {
    let status = relativeStatus(relative);
    if (s.age < 18 && relative.id === caregiver) status += " · " + t("Грижи се за теб","Your caregiver");
    else if (s.age < 18 && relative.household) status += " · " + t("У дома","At home");
    return { id: relative.id, name: relative.name[l], status, portraitAge: personAge(s,relative.id) ?? 0,
      score: { label: t("Близост","Bond"), value: personRelationship(s,relative.id) ?? relative.bond } };
  }
  const groups: Group[] = [
    ...relativeGroups.map(group => ({ title: group.title, people: relativesOf(s)
      .filter(relative => group.roles.includes(relative.role)).map(relativeCard) })),
    {title:t("Леля и братовчед","Aunt and cousin"),people:[contact("rumi"),contact("niki")]},
    {title:t("Деца","Children"),people:childProfiles.map(({bond},index)=>{
      const id=`child-${index}` as const;
      return {
        id,name:personName(s,id)[l],status:t("Дете","Child"),portraitAge:personAge(s,id)??0,
        score:{label:t("Близост","Bond"),value:bond},
      };
    })},
    {title:t("Любов","Love"),dating:s.age>=18,people:partner?[{
      ...knownPartner(partner, duration ? stages[stage] + " · " + duration[l] : stages[stage]),score:{label:t("Близост","Bond"),value:bond},
    }]:[]},
    {title:t("Приятели","Friends"),people:friends},
    {title:t("Нови познати","New contacts"),people:acquaintances},
    {title:t("Наставници","Mentors"),people:[contact("mentor")]},
    {title:t("Бивши партньори","Former partners"),people:former.map(({id,endedAt})=>
      knownPartner(id,t("Разделихте се на "+endedAt+" г.","Relationship ended at age "+endedAt)))},
  ].map(group => ({ ...group, people: group.people.filter(person => isKnownPerson(s,person.id) && !s.deceased[person.id])
    .map(person => isTurned(s.premium?.vampire, person.id) ? {
      ...person, status: person.status + " · " + t("Нощен сродник", "Night kin"),
    } : person) }));
  const remembered: Person[] = [];
  const relations = new Map(s.history.flatMap(entry => entry.deathNotice
    ? [[entry.deathNotice.person, entry.deathNotice.relationship[l]] as const] : []));
  for (const [id, death] of Object.entries(s.deceased) as [PeopleId,Death][]) {
    const relative = isKin(id) ? getRelative(s, id) : undefined;
    const relation = relations.get(id) ?? (relative ? relativeStatus(relative)
      : isChild(id) || id === partner ? inheritanceRelation(s, id)[l]
      : id === "rumi" || id === "niki" ? personProfiles[id].role[l] : undefined);
    remembered.push({ id, death, name: personName(s,id)[l], portraitAge: death.age,
      status: [relation, t("Почина на " + death.age + " г.", "Died at age " + death.age)].filter(Boolean).join(" · ") });
  }
  return [...groups, { title: t("В памет", "In memory"), people: remembered }];
}
