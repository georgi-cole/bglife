import type { GameState, Text } from "./engine.ts";
import { limit, pathRoll } from "./pathActions.ts";
import { pathCities, pathText as t } from "./pathCatalog.ts";
import { politicalCast, type PoliticalLevel, type PoliticalTopic } from "./politicalCast.ts";
import type { PoliticsState } from "./premiumPolitics.ts";

type Contact = {
  city?: GameState["city"];
  trust: number;
  lastMeeting: number;
  endorsed?: true;
  projectAge?: number;
};

export type PoliticalCircle = {
  contacts: Record<string, Contact>;
  introductionAge?: number;
  debateClub?: true;
  expertBrief?: true;
  patron?: { age: number; status: "accepted" | "refused" | "exposed" | "quiet" };
};

export type CircleAction = {
  id: string;
  label: Text;
  detail?: Text;
  note: Text;
  circle: PoliticalCircle;
  disabled?: Text;
  support?: number;
  integrity?: number;
  approval?: number;
};

const emptyCircle: PoliticalCircle = { contacts: {} };
const levels: readonly PoliticalLevel[] = ["local", "campaign", "chamber", "government"];
const metThisYear = t("Вече разговаряхте тази година.", "You already spoke this year.");
const needsTrust = t("Първо изгради доверие чрез срещи.", "Build trust by meeting first.");
const trustedAt = 55;
const score = (value: number) => limit(value, 0, 100);
const contactLabel = (label: Text, name: Text) => t(label.bg + " · " + name.bg, label.en + " · " + name.en);

export const politicalActionSections = {
  politicalCircle: t("Подготовка и познанства", "Preparation and contacts"),
  politicalColleagues: t("Политически колеги", "Political colleagues"),
};

function relatedDegree(life: GameState) {
  return life.path?.university.degrees.some(degree => degree.field === "law" || degree.field === "business");
}

export function politicalExpertise(life: GameState) {
  const university = life.path?.university;
  const circle = life.politicalCircle;
  if (university?.degrees.some(degree => degree.field === "publicPolicy")) return 5;
  if (circle?.expertBrief && relatedDegree(life)) return 4;
  const student = university?.student;
  const field = student && !student.paused && pathCities[student.city].programs.find(program => program.id === student.program)?.field;
  return field === "publicPolicy" || circle?.debateClub ? 2 : 0;
}

export function politicalPreparation(life: GameState) {
  const circle = life.politicalCircle ?? emptyCircle;
  const actions: CircleAction[] = [];
  if (!circle.debateClub) actions.push({
    id: "circle.debating", label: t("Запиши се в клуб по дебати", "Join a debating club"),
    note: t("В клуба се упражних да защитавам позиция, докато някой ми задава неудобни въпроси.",
      "At the club I practised defending a position under awkward questioning."),
    circle: { ...circle, debateClub: true },
  });
  if (!circle.expertBrief && relatedDegree(life)) actions.push({
    id: "circle.brief", label: t("Подготви експертно становище", "Write an expert briefing"),
    note: t("Приложих наученото в университета в становище с аргументи, разчети и конкретни предложения.",
      "I put my degree to work in a briefing with arguments, cost estimates and specific proposals."),
    circle: { ...circle, expertBrief: true },
  });
  const expertise = politicalExpertise(life);
  return {
    detail: t("Политология, публична администрация, право и икономика помагат при дебати. Потърси ги в „Кариера → Образование“, в София.",
      "Political science, public administration, law and economics help in debates. Look for them in Career → Education, under Sofia."),
    expertise: expertise === 5 ? t("Диплома по публични политики", "Public policy degree")
      : expertise === 4 ? t("Експертно становище", "Expert briefing")
      : expertise === 2 ? t("Подготовка за дебати", "Debate preparation") : t("Начална", "Entry level"),
    actions,
  };
}

function politicalScope(life: GameState, paid: PoliticsState | null | undefined) {
  const legacyJob = life.path?.work.job?.special;
  const office = paid?.executive && paid.executive.from <= life.age && paid.executive.until > life.age ? paid.executive.role
    : paid?.mandate && paid.mandate.from <= life.age && paid.mandate.until > life.age ? paid.mandate.role
    : legacyJob?.kind === "politics" ? legacyJob.office : undefined;
  const campaign = paid?.campaign ?? life.path?.special?.politics.campaign;
  const workplace = office === "council" || office === "mayor" ? "local"
    : office === "assembly" || office === "deputy" ? "chamber" : office ? "government" : undefined;
  const leadership = workplace === "government" || workplace === "chamber"
    && (paid?.assemblyRole === "speaker" || paid?.assemblyRole === "deputySpeaker");
  const level: PoliticalLevel = leadership ? "government" : workplace === "chamber" ? "chamber"
    : campaign || office || (paid?.support ?? 0) >= 18 || (life.path?.special?.politics.standing ?? 0) >= 15 ? "campaign" : "local";
  const topic = paid?.parliament?.bill?.issue ?? paid?.portfolio ?? paid?.agenda
    ?? (legacyJob?.kind === "politics" ? legacyJob.agenda : undefined);
  return { office, workplace, level, topic, campaigning: Boolean(campaign) };
}

export function politicalContacts(life: GameState, paid: PoliticsState | null | undefined = life.premium?.politics) {
  const circle = life.politicalCircle ?? emptyCircle;
  const { office, workplace, level, topic, campaigning } = politicalScope(life, paid);
  const expertise = politicalExpertise(life);
  const introductions = politicalCast.flatMap<CircleAction & { colleague: boolean }>(person => {
    if (circle.introductionAge === life.age || circle.contacts[person.id] || levels.indexOf(person.level) > levels.indexOf(level)
      || (person.id === "kvadratov" && life.age < 18)) return [];
    return [{
      id: "circle.meet." + person.id, label: contactLabel(t("Запознай се", "Meet"), person.name), detail: person.role,
      note: person.introduction,
      circle: { ...circle, introductionAge: life.age, contacts: { ...circle.contacts, [person.id]: {
        trust: 32 + expertise * 2, lastMeeting: life.age, ...(person.level === "local" && { city: life.city }),
      } } },
      colleague: Boolean(workplace && person.workplace === workplace),
    }];
  });
  const people = politicalCast.flatMap(person => {
    const contact = circle.contacts[person.id];
    if (!contact) return [];
    const colleague = Boolean(workplace && person.workplace === workplace && (!contact.city || contact.city === life.city));
    const blocked = contact.lastMeeting === life.age ? metThisYear : undefined;
    const trustBlock = blocked ?? (contact.trust < trustedAt ? needsTrust : undefined);
    const meet = (update: Partial<Contact>): PoliticalCircle => ({
      ...circle, contacts: { ...circle.contacts, [person.id]: { ...contact, ...update, lastMeeting: life.age } },
    });
    const location = colleague ? t("Колеги", "Colleagues") : contact.city ? pathCities[contact.city].name : undefined;
    const role = person.id === "gadev" && office === "premier" ? t("Бивш премиер и пилот", "Former prime minister and pilot")
      : person.id === "yotoskopova" && office === "president" ? t("Бивша президентка и телевизионна водеща", "Former president and TV presenter")
      : person.id === "zvancheva" && paid?.assemblyRole === "speaker" ? t("Бивша парламентарна председателка", "Former parliamentary speaker")
      : person.role;
    const detail = location ? contactLabel(role, location) : role;
    const actions: CircleAction[] = [{
      id: "circle.scene." + person.id, label: person.scene.label, note: person.scene.outcome,
      circle: meet({ trust: score(contact.trust + 12 + expertise) }), support: person.id === "kvadratov" ? 0 : 2,
      disabled: blocked,
    }];
    if (person.id !== "kvadratov" && campaigning && !contact.endorsed) actions.push({
      id: "circle.endorse." + person.id, label: t("Поискай публична подкрепа", "Ask for a public endorsement"),
      note: t("Получих публична подкрепа за кампанията от " + person.name.bg + ".",
        "My campaign received a public endorsement from " + person.name.en + "."),
      circle: meet({ endorsed: true, trust: score(contact.trust + 3) }), support: 6, disabled: trustBlock,
    });
    if (colleague) actions.push({
      id: "circle.project." + person.id, label: t("Внеси общо предложение", "Put forward a joint proposal"),
      note: t("С " + person.name.bg + " внесохме общо предложение.", person.name.en + " and I submitted a joint proposal."),
      circle: meet({ projectAge: life.age, trust: score(contact.trust + 4) }), support: 2,
      approval: topic === person.topic ? 6 : 4, disabled: trustBlock,
    });
    if (person.id === "kvadratov" && !circle.patron && (campaigning || workplace)) {
      const request = t("Квадратов предлага хора и зала за публичната ти среща. Очаква един ден да подкрепиш проекта му.",
        "Kvadratov offers a venue and staff for your public meeting. He expects your support for his project someday.");
      actions.push({
        id: "circle.patron.accept", label: t("Приеми услугата с условие", "Accept the favour with strings attached"),
        detail: request, note: t("Получих помощ за срещата. Квадратов си записа, че му дължа услуга.",
          "I got help with the meeting. Kvadratov made a note that I owed him one."),
        circle: { ...meet({ trust: score(contact.trust + 8) }), patron: { age: life.age, status: "accepted" } },
        support: 14, integrity: -12, disabled: trustBlock,
      }, {
        id: "circle.patron.refuse", label: t("Откажи сделката", "Turn down the deal"), detail: request,
        note: t("Отказах на Квадратов. Залата отпадна и екипът премести срещата на открито.",
          "I turned Kvadratov down. We lost the venue and moved the meeting outdoors."),
        circle: { ...meet({ trust: score(contact.trust - 5) }), patron: { age: life.age, status: "refused" } },
        integrity: 5, disabled: trustBlock,
      });
    }
    return [{ id: person.id, name: person.name, detail, trust: contact.trust, colleague, actions }];
  });
  return { introductions, people };
}

export function politicalListBacking(life: GameState) {
  return Math.min(12, Object.values(life.politicalCircle?.contacts ?? {}).filter(contact => contact.endorsed).length * 6);
}

export function politicalCommitteeHelp(life: GameState, topic: PoliticalTopic) {
  return politicalCast.some(person => person.workplace === "chamber" && person.topic === topic
    && life.politicalCircle?.contacts[person.id]?.projectAge === life.age) ? .06 : 0;
}

export function advancePoliticalCircle(life: GameState): GameState {
  const circle = life.politicalCircle;
  const patron = circle?.patron;
  if (!circle || patron?.status !== "accepted" || patron.age >= life.age || life.finished) return life;
  const exposed = pathRoll(life, "politics.kvadratov.press") < .65;
  const politicalCircle: PoliticalCircle = { ...circle, patron: { ...patron, status: exposed ? "exposed" : "quiet" } };
  const path = life.path;
  const special = path?.special;
  const premium = life.premium;
  const politics = premium?.politics;
  return {
    ...life, politicalCircle,
    ...(exposed && path && special && { path: { ...path, special: { ...special, politics: {
      ...special.politics, standing: score(special.politics.standing - 10), approval: score(special.politics.approval - 12),
    } } } }),
    ...(exposed && premium && politics && { premium: { ...premium, politics: {
      ...politics, support: score(politics.support - 10), approval: score(politics.approval - 12), publicTrust: score(politics.publicTrust - 10),
    } } }),
    history: [...life.history, { age: life.age, city: life.city, kind: "event", id: "politics.kvadratov.press",
      title: t("Услугата на Квадратов", "Kvadratov's favour"), cashDelta: 0, witnesses: [],
      text: exposed ? t("Местна медия публикува кой е осигурил залата. Последваха въпроси за проекта на Квадратов и доверието спадна.",
        "A local news outlet named the man who provided the venue. Questions about Kvadratov's project followed, and public trust fell.")
        : t("Журналист попита кой е осигурил залата. Квадратов отложи проекта и материалът остана за друг брой.",
          "A journalist asked who provided the venue. Kvadratov put off his project, and the story was held for another issue.") }],
  };
}
