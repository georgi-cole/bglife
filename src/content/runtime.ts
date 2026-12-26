import { isKin, relativesOf } from "../birthFamily.ts";
import { cities, isCity, type City } from "../cities.ts";
import { findJob } from "../employment.ts";
import type { GameState, Memory, Option, Text } from "../engine.ts";
import { hasCourtDecision, justiceRestriction } from "../justiceState.ts";
import { applyStats, statsChange } from "../lifeStats.ts";
import { onMaternityLeave } from "../maternity.ts";
import { lifeDraw } from "../mortality.ts";
import { legacyGenericJob } from "../pathCatalog.ts";
import { childIndex, hasLivingChildren, isChild, isContactId, isKnownPerson, personAge, personCity, personName, personRelationship, storyPeople, type PeopleId } from "../peopleIdentity.ts";
import { gameplayPacks } from "../premiumModel.ts";
import { workTrack } from "../workplaceContent.ts";
import {
  contentId, parseContentPack, validContentActor, validContentConditions, validContentEffect, validContentText,
  type ContentActor, type ContentChoice, type ContentConditions, type ContentControl, type ContentPack, type RemoteEvent, type StoryModule,
} from "./schema.ts";

/** At most 131 scenes per ordinary life; this cap keeps snapshots within the existing save budget. */
export const MAX_CONTENT_SNAPSHOT_CHARS = 8000;

export type ResolvedContentEvent = {
  schema: 1;
  packId: string;
  packVersion: string;
  eventId: string;
  eventVersion: number;
  family: string;
  topic: string;
  tone: "warm" | "humour" | "dramatic" | "neutral";
  age: number;
  city: City;
  variantId: string;
  componentIds: string[];
  title: Text;
  text: Text;
  choices: ContentChoice[];
  conditions?: ContentConditions;
  actor?: { id: PeopleId; name: Text; rule: ContentActor };
  /** Saved delivery hints keep this arc's shard available until its continuation window closes. */
  continuationUntil?: number;
  continuationChoiceIds?: string[];
};
export type ContentSeen = { eventId: string; family: string; topic: string; age: number; variantId: string; choiceId?: string; actorId?: PeopleId };
export type ContentState = { seen: ContentSeen[]; pending?: ResolvedContentEvent };
type RegisteredEvent = { event: RemoteEvent; pack: Pick<ContentPack, "id" | "version"> };
let catalogue: RegisteredEvent[] = [];
let control: ContentControl = { enabled: true };
let accountFamilies = new Map<string, number>();
let accountVariants = new Set<string>();

/** A complete validated catalogue swap; a partial/invalid download never mutates the active set. */
export function installContentPacks(packs: ContentPack[], nextControl: ContentControl = {}): void {
  if (packs.length > 8 || packs.some(pack => !parseContentPack(pack))) throw new Error("Invalid content catalogue");
  const ids = new Set<string>();
  const next = packs.flatMap(pack => pack.events.map(event => {
    if (ids.has(event.id)) throw new Error("Duplicate content event: " + event.id);
    ids.add(event.id);
    return { event, pack: { id: pack.id, version: pack.version } };
  }));
  catalogue = JSON.parse(JSON.stringify(next)) as RegisteredEvent[];
  control = { enabled: nextControl.enabled !== false, disabledEventIds: [...(nextControl.disabledEventIds ?? [])], disabledFamilies: [...(nextControl.disabledFamilies ?? [])] };
}
export function clearContentPacks(): void { catalogue = []; control = { enabled: true }; }
export function contentCatalogueStatus() {
  return { enabled: control.enabled !== false, events: catalogue.length, packs: [...new Set(catalogue.map(row => row.pack.id))] };
}
/** Local-session memory across archived lives and VIP slots; no account or telemetry requests. */
export function setContentHistory(session: { life: GameState; album: GameState[]; vip?: { parked: (GameState | null)[] } }): void {
  const families = new Map<string, number>();
  const variants = new Set<string>();
  const lives = [...session.album, ...(session.vip?.parked ?? []).filter((life): life is GameState => Boolean(life))].slice(-30);
  const seenLives = new Set<string>();
  for (const life of lives) {
    if (life.seed === session.life.seed) continue;
    const key = life.seed + ":" + life.birthCity;
    if (seenLives.has(key)) continue;
    seenLives.add(key);
    for (const entry of (life.content?.seen ?? []).slice(-256)) {
      families.set(entry.family, (families.get(entry.family) ?? 0) + 1);
      variants.add(entry.eventId + ":" + entry.variantId);
    }
  }
  accountFamilies = families;
  accountVariants = variants;
}

const hash = (value: string) => Array.from(value).reduce((n, ch) => Math.imul(n ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
const pick = <T>(s: GameState, values: readonly T[], key: string): T => values[Math.floor(lifeDraw(s.seed, s.age, hash(key)) * values.length)];
const eventKey = (event: Pick<ResolvedContentEvent, "eventId">) => "remote-content." + event.eventId;
const effectBlocked = (s: GameState, choice: ContentChoice) => (choice.effect?.cash ?? 0) < 0 && s.cash < -(choice.effect?.cash ?? 0);

function moduleActive(s: GameState, module: StoryModule): boolean {
  const { family, reproduction, bank, assets, pets, social, legacy, medicalIssue, healthCondition } = s.lifeSystems;
  const progress = s.path?.special;
  const role = s.path?.work.job?.special?.kind;
  switch (module) {
    case "family": return family.partner !== null || hasLivingChildren(s);
    case "pregnancy": return Boolean(reproduction.pregnancy || reproduction.maternity || family.expecting);
    case "fertility": return reproduction.evaluationAt !== null || reproduction.treatmentUntil > s.age;
    case "adoption": return Boolean(reproduction.adoption || family.childProfiles.some(child => child.origin === "adoption"));
    case "health": return Boolean(medicalIssue || healthCondition);
    case "bank": return bank.accountOpen || bank.loan > 0 || bank.mortgage > 0;
    case "assets": return bank.ownsHome || Object.values(assets.goods).some(Boolean) || Object.values(assets.funds).some(Boolean);
    case "pets": return pets.adopted || pets.rescued;
    case "social": return Object.values(social).some(Boolean);
    case "legacy": return legacy.prepared;
    case "justice": return Boolean(s.justice?.case || s.justice?.convictions.length || s.justice?.supervision.length);
    case "acting": return Boolean(role === "actor" || progress?.actor.portfolio || progress?.actor.credits);
    case "athlete": return Boolean(progress?.sport.sport && !progress.sport.retired);
    case "creator": return Boolean(progress?.channel && !progress.channel.paused);
    case "politics": return Boolean(role === "politics" || progress?.politics.campaign);
    default: {
      const pack = gameplayPacks.find(pack => module === `premium-${pack}`);
      return Boolean(pack && s.premium?.[pack]);
    }
  }
}

export function contentConditionsMatch(s: GameState, conditions?: ContentConditions): boolean {
  if (!conditions) return true;
  if (conditions.cities && !conditions.cities.includes(s.city)) return false;
  if (conditions.module && !moduleActive(s, conditions.module)) return false;
  const employed = Boolean(s.path ? s.path.work.job : s.localJob || (s.career !== "student" && !s.retirement));
  const retired = Boolean(s.path ? s.path.work.pension && !s.path.work.job : s.retirement);
  if (conditions.employment === "employed" && (!employed || onMaternityLeave(s))) return false;
  if (conditions.employment === "unemployed" && (employed || retired)) return false;
  if (conditions.employment === "retired" && !retired) return false;
  if (conditions.workTracks) {
    const contract = s.path?.work.job;
    const job = contract && isCity(contract.city) ? findJob(contract.city, contract.job) : undefined;
    // A broad legacy career label or placeholder cannot establish a profession.
    // Pension recipients who still have a real job follow the existing employed model.
    if (!job || job.id === legacyGenericJob.id || onMaternityLeave(s)
      || !conditions.workTracks.includes(workTrack(job).id)) return false;
  }
  const university = Boolean(s.path?.university.student && !s.path.university.student.paused);
  const school = Boolean(s.path ? s.path.school.grade !== null && s.path.school.enrolled && !s.path.school.left : s.enrollment && s.age < s.enrollment.graduationAge);
  if (conditions.schooling === "school" && !school) return false;
  if (conditions.schooling === "university" && !university) return false;
  if (conditions.schooling === "none" && (school || university)) return false;
  const family = s.lifeSystems.family;
  if (conditions.relationship === "single" && family.partner !== null) return false;
  if (conditions.relationship === "partnered" && (family.partner === null || s.deceased[family.partner])) return false;
  if (conditions.relationship === "married" && (family.stage !== "married" || family.partner === null || s.deceased[family.partner])) return false;
  if (conditions.children !== undefined && conditions.children !== hasLivingChildren(s)) return false;
  if (conditions.minCash !== undefined && s.cash < conditions.minCash) return false;
  if (conditions.maxCash !== undefined && s.cash > conditions.maxCash) return false;
  if (conditions.flags?.some(flag => !s.flags.includes(flag)) || conditions.without?.some(flag => s.flags.includes(flag))) return false;
  return true;
}

function eligibleActors(s: GameState, rule: ContentActor): PeopleId[] {
  const relatives = relativesOf(s);
  const children = s.lifeSystems.family.childProfiles.map((_, index) => "child-" + index as PeopleId);
  const partner = s.lifeSystems.family.partner;
  const candidates: PeopleId[] = rule.role === "friend" ? ["friend"]
    : rule.role === "partner" ? (partner ? [partner] : [])
    : rule.role === "parent" ? relatives.filter(row => ["mother", "father"].includes(row.role)).map(row => row.id)
    : rule.role === "sibling" ? relatives.filter(row => row.role === "sibling").map(row => row.id)
    : rule.role === "child" ? children
    : [...relatives.map(row => row.id), ...children, ...storyPeople, ...(partner ? [partner] : [])];
  return [...new Set(candidates)].filter(id => isKnownPerson(s, id) && !s.deceased[id]
    && (!rule.sameCity || personCity(s, id) === s.city)
    && (rule.minAge === undefined || (personAge(s, id) ?? -1) >= rule.minAge)
    && (rule.maxAge === undefined || (personAge(s, id) ?? Infinity) <= rule.maxAge)
    && (rule.minBond === undefined || (personRelationship(s, id) ?? 0) >= rule.minBond));
}

function actorStillEligible(s: GameState, actor: ResolvedContentEvent["actor"]): boolean {
  return !actor || eligibleActors(s, actor.rule).includes(actor.id);
}

/** The candidate pool is bounded to the downloaded packs; it never scans the full remote repository. */
export function drawContentEvent(s: GameState, allowDecision: boolean): ResolvedContentEvent | null {
  if (control.enabled === false || !catalogue.length || s.finished || justiceRestriction(s) || s.lifespanStart === null) return null;
  const seen = s.content?.seen ?? [];
  // Only actual health/loss/care events affect the tone. Annual path entries such
  // as health-contributions-42 describe a budget shortfall, not a medical episode.
  const sensitiveYear = s.history.some(entry => entry.kind === "event" && entry.age >= s.age - 1 && entry.age <= s.age
    && (entry.id.startsWith("loss-") || entry.id === "pregnancy-loss" || /^(health|caregiver)-\d+$/.test(entry.id)));
  const activeTopic = seen.at(-1)?.topic;
  let candidates = catalogue.flatMap(row => {
    const event = row.event;
    if (control.disabledEventIds?.includes(event.id) || control.disabledFamilies?.includes(event.family)
      || s.age < event.minAge || s.age > event.maxAge || !contentConditionsMatch(s, event.conditions)
      || (!allowDecision && event.choices?.length) || (sensitiveYear && event.tone === "humour")) return [];
    const eventSeen = seen.filter(entry => entry.eventId === event.id);
    if (eventSeen.length >= (event.maxPerLife ?? 1)) return [];
    const familySeen = seen.filter(entry => entry.family === event.family);
    let ancestor: ContentSeen | undefined;
    if (event.after) {
      const after = event.after;
      ancestor = [...seen].reverse().find(entry => entry.eventId === after.eventId
        && (!after.choiceId || entry.choiceId === after.choiceId)
        && s.age - entry.age >= after.minYears && s.age - entry.age <= after.maxYears
        && entry.choiceId !== "skipped");
      if (!ancestor) return [];
    } else if (familySeen.length >= (event.maxPerLife ?? 1)
      || familySeen.some(entry => s.age - entry.age < (event.cooldownYears ?? 5))) return [];
    let actor: ResolvedContentEvent["actor"];
    if (event.actor) {
      const pool = eligibleActors(s, event.actor).filter(id => !event.after?.sameActor || id === ancestor?.actorId);
      if (!pool.length) return [];
      const id = pick(s, pool, event.id + ".actor");
      actor = { id, name: personName(s, id), rule: event.actor };
    }
    if (event.choices?.length && event.choices.every(choice => effectBlocked(s, choice))) return [];
    const novelty = 1 / (1 + (accountFamilies.get(event.family) ?? 0));
    const topicWeight = activeTopic === event.topic ? .25 : 1;
    const dramaWeight = sensitiveYear && event.tone === "dramatic" ? .1 : 1;
    const followupWeight = event.after ? 3 : 1;
    let continuationDeadline = ancestor && event.after ? Math.min(event.maxAge, ancestor.age + event.after.maxYears) : undefined;
    if (continuationDeadline !== undefined && actor?.rule.maxAge !== undefined) {
      const age = personAge(s, actor.id);
      if (age !== null && Number.isFinite(age)) {
        continuationDeadline = Math.min(continuationDeadline, s.age + actor.rule.maxAge - age);
      }
    }
    return [{ ...row, actor, continuationDeadline, score: (event.weight ?? 1) * novelty * topicWeight * dramaWeight * followupWeight }];
  });
  if (!candidates.length) return null;
  // In the final two eligible annual ages, finish the earliest expiring story
  // before drawing generic filler. Every hard gate above still applies; an arc
  // cannot override a missing actor, a withdrawn event or a busy decision slot.
  const due = candidates.filter(row => row.continuationDeadline !== undefined && row.continuationDeadline - s.age < 2);
  if (due.length) {
    const earliest = Math.min(...due.map(row => row.continuationDeadline!));
    candidates = due.filter(row => row.continuationDeadline === earliest);
  }
  const newFamilies = candidates.filter(row => row.event.after || !accountFamilies.has(row.event.family));
  if (newFamilies.length) candidates = newFamilies;
  const total = candidates.reduce((sum, row) => sum + row.score, 0);
  let position = lifeDraw(s.seed, s.age, 0xa2c10973) * total;
  const chosen = candidates.find(row => (position -= row.score) < 0) ?? candidates.at(-1)!;
  const { event, pack, actor } = chosen;
  const unusedVariants = event.variants.filter(variant => !accountVariants.has(event.id + ":" + variant.id)
    && !seen.some(entry => entry.eventId === event.id && entry.variantId === variant.id));
  const variant = pick(s, unusedVariants.length ? unusedVariants : event.variants, event.id + ".variant");
  const replacements: Record<string, Text> = { city: cities[s.city].name, ...(actor && { actor: actor.name }) };
  const componentIds: string[] = [];
  for (const [name, options] of Object.entries(event.slots ?? {})) {
    const value = pick(s, options, event.id + ".slot." + name);
    replacements[name] = value.text;
    componentIds.push(name + ":" + value.id);
  }
  const render = (text: Text): Text => ({
    bg: text.bg.replace(/\{\{([^{}]+)\}\}/g, (_, key: string) => replacements[key].bg),
    en: text.en.replace(/\{\{([^{}]+)\}\}/g, (_, key: string) => replacements[key].en),
  });
  // The publisher keeps linked events in one shard. Save only their bounded delivery
  // window and branch IDs, so a reconnect or five-year rotation cannot strand an arc.
  const continuations = catalogue.filter(row => row.pack.id === pack.id && row.event.after?.eventId === event.id
    && (!row.event.after.choiceId || event.choices?.some(choice => choice.id === row.event.after!.choiceId))
    && Math.max(row.event.minAge, s.age + row.event.after.minYears) <= Math.min(row.event.maxAge, s.age + row.event.after.maxYears));
  const continuationUntil = continuations.length
    ? Math.min(131, Math.max(...continuations.map(row => Math.min(row.event.maxAge, s.age + row.event.after!.maxYears)))) : undefined;
  const continuationChoiceIds = continuations.length && continuations.every(row => row.event.after?.choiceId)
    ? [...new Set(continuations.map(row => row.event.after!.choiceId!))] : undefined;
  const resolved: ResolvedContentEvent = {
    schema: 1, packId: pack.id, packVersion: pack.version, eventId: event.id, eventVersion: event.version,
    family: event.family, topic: event.topic, tone: event.tone ?? "neutral", age: s.age, city: s.city,
    variantId: variant.id, componentIds, title: render(event.title), text: render(variant.text),
    choices: (event.choices ?? []).map(choice => ({ ...choice, label: render(choice.label), result: render(choice.result) })),
    ...(event.conditions && { conditions: event.conditions }), ...(actor && { actor }),
    ...(continuationUntil !== undefined && { continuationUntil }),
    ...(continuationChoiceIds && { continuationChoiceIds }),
  };
  return parseResolvedContentEvent(resolved);
}

function validResolvedChoice(value: unknown): value is ContentChoice {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).every(key => ["id", "label", "result", "effect"].includes(key))
    && contentId(row.id, 24) && validContentText(row.label, 1500) && validContentText(row.result, 8000)
    && (row.effect === undefined || validContentEffect(row.effect));
}

/** Snapshot parser is independent of the current catalogue and intentionally accepts historical versions. */
export function parseResolvedContentEvent(value: unknown): ResolvedContentEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  try { if (JSON.stringify(value).length > MAX_CONTENT_SNAPSHOT_CHARS) return null; } catch { return null; }
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(key => !["schema", "packId", "packVersion", "eventId", "eventVersion", "family", "topic", "tone", "age", "city", "variantId", "componentIds", "title", "text", "choices", "conditions", "actor", "continuationUntil", "continuationChoiceIds"].includes(key))
    || v.schema !== 1 || !contentId(v.packId) || !contentId(v.eventId) || !contentId(v.family) || !contentId(v.topic)
    || typeof v.packVersion !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(v.packVersion)
    || !Number.isSafeInteger(v.eventVersion) || Number(v.eventVersion) < 1 || Number(v.eventVersion) > 100_000
    || !["warm", "humour", "dramatic", "neutral"].includes(String(v.tone))
    || !Number.isSafeInteger(v.age) || Number(v.age) < 1 || Number(v.age) > 131 || typeof v.city !== "string" || !isCity(v.city)
    || !contentId(v.variantId, 24) || !Array.isArray(v.componentIds) || v.componentIds.length > 6
    || !v.componentIds.every(id => typeof id === "string" && /^[a-z][a-zA-Z0-9]{0,23}:[a-z][a-z0-9-]{0,23}$/.test(id))
    || !validContentText(v.title, 1500) || !validContentText(v.text, 8000)
    || !Array.isArray(v.choices) || v.choices.length > 5 || v.choices.length === 1
    || !v.choices.every(validResolvedChoice) || new Set(v.choices.map(row => row.id)).size !== v.choices.length
    || (v.conditions !== undefined && !validContentConditions(v.conditions))) return null;
  if (v.continuationUntil !== undefined && (!Number.isSafeInteger(v.continuationUntil)
    || Number(v.continuationUntil) <= Number(v.age) || Number(v.continuationUntil) > 131)) return null;
  if (v.continuationChoiceIds !== undefined && (v.continuationUntil === undefined || !Array.isArray(v.continuationChoiceIds)
    || v.continuationChoiceIds.length < 1 || v.continuationChoiceIds.length > 5
    || new Set(v.continuationChoiceIds).size !== v.continuationChoiceIds.length
    || !v.continuationChoiceIds.every(id => contentId(id, 24) && (v.choices as ContentChoice[]).some(choice => choice.id === id)))) return null;
  if (v.actor !== undefined) {
    if (!v.actor || typeof v.actor !== "object" || Array.isArray(v.actor)) return null;
    const actor = v.actor as Record<string, unknown>;
    if (Object.keys(actor).some(key => !["id", "name", "rule"].includes(key)) || typeof actor.id !== "string" || actor.id.length > 100
      || !(isContactId(actor.id) || /^kin-[a-z0-9-]{1,90}$/.test(actor.id)) || !validContentText(actor.name, 240) || !validContentActor(actor.rule)) return null;
  }
  const snapshot = v as ResolvedContentEvent;
  if ([snapshot.title, snapshot.text, ...snapshot.choices.flatMap(choice => [choice.label, choice.result])]
    .some(text => /[{}]/.test(text.bg + text.en))) return null;
  return snapshot;
}

/** Append only the selected scene, keeping the complete remote pack out of the save. */
export function applyContentYear(s: GameState, snapshot: ResolvedContentEvent): GameState {
  const entry: Memory = { age: s.age, city: s.city, kind: "event", id: eventKey(snapshot), title: snapshot.title, text: snapshot.text,
    witnesses: [], cashDelta: 0 };
  const history = [...s.history];
  const replace = history.findIndex(memory => memory.age === s.age && memory.id.startsWith("diary-") && memory.id !== "diary-remembrance");
  if (replace >= 0) history.splice(replace, 1, entry); else history.push(entry);
  const seen: ContentSeen = { eventId: snapshot.eventId, family: snapshot.family, topic: snapshot.topic, age: s.age,
    variantId: snapshot.variantId, ...(snapshot.actor && { actorId: snapshot.actor.id }) };
  return { ...s, history, content: { seen: [...(s.content?.seen ?? []), seen].slice(-256),
    ...(snapshot.choices.length && { pending: snapshot }) } };
}

export function getRemoteOpportunity(s: GameState) {
  const pending = s.content?.pending;
  if (!pending || pending.age !== s.age || pending.city !== s.city || s.finished || justiceRestriction(s) || hasCourtDecision(s)
    || s.skippedDecisions.includes(eventKey(pending)) || !contentConditionsMatch(s, pending.conditions) || !actorStillEligible(s, pending.actor)) return null;
  const entry = s.history.find(memory => memory.age === s.age && memory.id === eventKey(pending));
  if (!entry || !pending.choices.length) return null;
  return { id: entry.id, entry, options: pending.choices.map(choice => ({
    option: { id: entry.id + "." + choice.id, label: choice.label, result: choice.result,
      effect: { cash: choice.effect?.cash, stats: choice.effect?.stats } } satisfies Option,
    blocked: effectBlocked(s, choice),
  })) };
}

function markChoice(s: GameState, choiceId: string): ContentState | undefined {
  const current = s.content;
  if (!current?.pending) return current;
  const pending = current.pending;
  return { seen: current.seen.map(entry => entry.eventId === pending.eventId && entry.age === pending.age ? { ...entry, choiceId } : entry) };
}
export function skipRemoteContent(s: GameState, id: string): GameState {
  return getRemoteOpportunity(s)?.id === id ? { ...s, content: markChoice(s, "skipped") } : s;
}

export function chooseRemoteContent(s: GameState, actionId: string): GameState {
  const pending = s.content?.pending;
  const opportunity = getRemoteOpportunity(s);
  if (!pending || !opportunity || !opportunity.options.some(option => option.option.id === actionId && !option.blocked)) return s;
  const choice = pending.choices.find(row => eventKey(pending) + "." + row.id === actionId);
  if (!choice) return s;
  const effect = choice.effect;
  const cash = effect?.cash ?? 0;
  const stats = applyStats(s.stats, effect?.stats ?? {});
  const flags = [...new Set([...s.flags, ...(effect?.flags ?? [])])];
  let lifeSystems = s.lifeSystems;
  let trust = s.trust;
  const actor = pending.actor?.id;
  const bond = effect?.bond ?? 0;
  const clamp = (value: number) => Math.max(0, Math.min(100, value + bond));
  if (actor && bond) {
    if (isKin(actor)) lifeSystems = { ...lifeSystems, kinBonds: { ...lifeSystems.kinBonds, [actor]: clamp(personRelationship(s, actor) ?? 0) } };
    else if (isChild(actor)) lifeSystems = { ...lifeSystems, family: { ...lifeSystems.family,
      childProfiles: lifeSystems.family.childProfiles.map((child, index) => index === childIndex(actor) ? { ...child, bond: clamp(child.bond) } : child) } };
    else if (lifeSystems.family.partner === actor) lifeSystems = { ...lifeSystems, family: { ...lifeSystems.family, bond: clamp(lifeSystems.family.bond) } };
    else if (storyPeople.some(id => id === actor)) trust = { ...trust, [actor]: clamp(personRelationship(s, actor) ?? 0) };
  }
  const memory: Memory = { age: s.age, city: s.city, kind: "action", id: actionId, title: choice.label,
    text: choice.result, witnesses: [], cashDelta: cash, statsDelta: statsChange(s.stats, stats),
    decision: { choice: choice.label, situation: pending.text } };
  return { ...s, cash: s.cash + cash, stats, flags, trust, lifeSystems, content: markChoice(s, choice.id),
    usedActions: [...s.usedActions, actionId], history: [...s.history, memory], commands: [...s.commands, { age: s.age, kind: "action", id: actionId }] };
}
