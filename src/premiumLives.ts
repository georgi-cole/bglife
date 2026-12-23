import { continueLife, decodeSave, encodeSave, hasPendingStoryDecision, hasStartedLife, newLife, newProfileLife, startCareerLife, type GameState, type Text } from "./engine.ts";
import type { NewLifeDraft } from "./lifeProfile.ts";
import type { PremiumProduct } from "./premiumModel.ts";
import { startFamilyDrama } from "./familyDrama.ts";
import { startPregnancyPlay } from "./pregnancyTimeline.ts";
import { startFamilyEvents } from "./reproduction.ts";
import { startPoliticalOversight } from "./politicalOffice.ts";
import type { Session } from "./sessionCodec.ts";

export const vipSlotIds = [0, 1, 2] as const;
export type VipSlot = typeof vipSlotIds[number];
export type LifeSlots = {
  active: VipSlot;
  parked: [GameState | null, GameState | null, GameState | null];
};

const emptySlots = (): LifeSlots => ({ active: 0, parked: [null, null, null] });

function slotsFor(session: Session): LifeSlots {
  return session.vip ?? emptySlots();
}

function ready(life: GameState) {
  return startPoliticalOversight(startFamilyDrama(startPregnancyPlay(startFamilyEvents(startCareerLife(continueLife(life))))));
}

function archived(album: GameState[], life: GameState, keep?: GameState) {
  if (!hasStartedLife(life)) return album;
  const key = encodeSave(life);
  if ((keep && encodeSave(keep) === key) || album.some(entry => encodeSave(entry) === key)) return album;
  return [...album, life];
}

export function vipSlots(session: Session) {
  const { active, parked } = slotsFor(session);
  return vipSlotIds.map(id => ({
    id, active: id === active,
    life: id === active ? (hasStartedLife(session.life) ? session.life : null) : parked[id],
  }));
}

export function moveLifeSlot(session: Session, target: VipSlot): Session {
  if (!vipSlotIds.includes(target)) return session;
  const { active, parked } = slotsFor(session);
  const life = parked[target];
  if (active === target || !life) return session;
  const switched: LifeSlots["parked"] = [...parked];
  switched[active] = hasStartedLife(session.life) ? session.life : null;
  switched[target] = null;
  return { ...session, life: ready(life), vip: { active: target, parked: switched } };
}

export function createLifeInSlot(session: Session, lifeOrDraft: GameState | NewLifeDraft, target?: VipSlot): Session {
  const { active, parked } = slotsFor(session);
  const destination = target ?? active;
  if (!vipSlotIds.includes(destination) || parked[destination]) return session;
  const life = "commands" in lifeOrDraft ? ready(lifeOrDraft) : ready(newProfileLife(lifeOrDraft));
  if (destination === active) {
    return { ...session, life, album: archived(session.album, session.life, life) };
  }
  const switched: LifeSlots["parked"] = [...parked];
  switched[active] = hasStartedLife(session.life) ? session.life : null;
  return { ...session, life, vip: { active: destination, parked: switched } };
}

export function archiveLifeSlot(session: Session, target: VipSlot): Session {
  if (!vipSlotIds.includes(target)) return session;
  const { active, parked } = slotsFor(session);
  if (target === active) {
    if (!session.life.finished) return session;
    const album = archived(session.album, session.life);
    const next = vipSlotIds.find(id => parked[id]);
    return next === undefined ? { ...session, life: ready(newLife()), album } : moveLifeSlot({ ...session, life: ready(newLife()), album }, next);
  }
  const past = parked[target];
  if (!past) return session;
  const cleared: LifeSlots["parked"] = [...parked];
  cleared[target] = null;
  return { ...session, album: archived(session.album, past), vip: { active, parked: cleared } };
}

function birthdayIndex(life: GameState, age: number): number | null {
  const firstAge = life.succession?.age ?? (life.origin === "birth" ? 0 : life.commands[0]?.age ?? life.age);
  if (age === firstAge) return 0;
  const year = life.commands.findIndex(command => command.kind === "year" && command.age === age - 1);
  return year === -1 ? null : year + 1;
}

export const rewindLabel: Text = { bg: "Върни времето", en: "Turn back time" };

export function rewindNotice(age: number): Text {
  return {
    bg: (age === 0 ? "Ще се върнеш при раждането." : `Ще се върнеш в началото на годината, в която навърши ${age}.`)
      + " Събитията и решенията след този момент ще отпаднат от този живот.",
    en: (age === 0 ? "You’ll return to birth." : `You’ll return to the start of the year you turned ${age}.`)
      + " Events and decisions after that point will be removed from this life.",
  };
}

export function rewindBirthday(life: GameState, owned: readonly PremiumProduct[]): number | undefined {
  if (!owned.includes("vip") || (life.finished && !life.death)) return;
  if (birthdayIndex(life, life.age - 1) !== null) return life.age - 1;
  if (life.death && birthdayIndex(life, life.age) !== null) return life.age;
}

export function rewindLife(session: Session, owned: readonly PremiumProduct[]): Session {
  const age = rewindBirthday(session.life, owned);
  if (age === undefined) return session;
  const index = birthdayIndex(session.life, age);
  const earlier = index === null ? null : replayPrefix(session.life, index);
  return earlier && !earlier.finished && earlier.age === age ? { ...session, life: ready(earlier) } : session;
}

export function forkBirthdayChoices(session: Session): number[] {
  const { life } = session;
  const ages: number[] = [];
  for (let age = life.age - 1; age >= Math.max(0, life.age - 5); age -= 1) {
    if (birthdayIndex(life, age) !== null) ages.push(age);
  }
  return ages;
}

type DecisionKind = "ritual" | "runoff" | "contract" | "spare-key";
export type VipDecisionCheckpoint = { age: number; index: number; kind: DecisionKind };

function pendingDecision(life: GameState, kind: DecisionKind): boolean {
  if (kind === "spare-key") return life.sceneId === "spare-key" && hasPendingStoryDecision(life);
  if (kind === "ritual") return Boolean(life.premium?.vampire?.ritual);
  if (kind === "runoff") return life.premium?.politics?.campaign?.runoff !== undefined;
  return Boolean(life.premium?.actor?.offer);
}

function decisionOpenedBy(command: GameState["commands"][number]): DecisionKind | undefined {
  if (command.kind !== "premium") return undefined;
  if (command.pack === "vampire" && (command.id.startsWith("vampire.invite.") || command.id === "vampire.ritual.defer")) return "ritual";
  if (command.pack === "politics" && command.id === "vote") return "runoff";
  if (command.pack === "actor" && /^(?:audition\.|invite\.|hold(?:\.|$))/u.test(command.id)) return "contract";
  return undefined;
}

function replayPrefix(life: GameState, index: number) {
  const keep = (checkpoint: number | null) => checkpoint !== null && checkpoint <= index ? checkpoint : null;
  const { familyEventsFrom, familyPlayFrom } = life.lifeSystems.reproduction;
  const drama = life.lifeSystems.familyDrama;
  return decodeSave(encodeSave({
    ...life,
    lifespanStart: keep(life.lifespanStart),
    careerFrom: keep(life.careerFrom),
    politicalOffice: life.politicalOffice && life.politicalOffice.from <= index ? life.politicalOffice : undefined,
      progressionFrom: life.progressionFrom !== undefined && life.progressionFrom <= index ? life.progressionFrom : undefined,
    commands: life.commands.slice(0, index),
    lifeSystems: { ...life.lifeSystems, familyDrama: drama && drama.from <= index ? drama : undefined,
      reproduction: { ...life.lifeSystems.reproduction, familyEventsFrom: keep(familyEventsFrom), familyPlayFrom: keep(familyPlayFrom) } },
  }));
}

function forkTarget(session: Session, target?: VipSlot): VipSlot | undefined {
  const { active, parked } = slotsFor(session);
  const id = target ?? vipSlotIds.find(slot => slot !== active && !parked[slot]);
  return id !== undefined && id !== active && vipSlotIds.includes(id) && !parked[id] ? id : undefined;
}

export function forkLifeAtBirthday(session: Session, age: number, target?: VipSlot): Session {
  if (!forkBirthdayChoices(session).includes(age)) return session;
  const destination = forkTarget(session, target);
  const index = birthdayIndex(session.life, age);
  if (destination === undefined || index === null) return session;
  const fork = replayPrefix(session.life, index);
  return fork && !fork.finished && fork.age === age ? createLifeInSlot(session, fork, destination) : session;
}

export function forkDecisionChoices(session: Session): VipDecisionCheckpoint[] {
  const { life } = session;
  const checkpoints: VipDecisionCheckpoint[] = [];
  const found = new Set<string>();
  const add = (age: number, index: number, kind: DecisionKind) => {
    found.add(age + "-" + kind);
    checkpoints.push({ age, index, kind });
  };
  const kinds = ["ritual", "runoff", "contract"] as const;
  if (!life.finished) {
    for (const kind of kinds) {
      if (pendingDecision(life, kind)) add(life.age, life.commands.length, kind);
    }
  }
  const oldest = life.age - 5;
  if (life.storyRoute && oldest <= 19 && life.age >= 19) {
    if (!life.finished && pendingDecision(life, "spare-key")) add(life.age, life.commands.length, "spare-key");
    else {
      const index = birthdayIndex(life, 19);
      const fork = index === null ? null : replayPrefix(life, index);
      if (index !== null && fork && pendingDecision(fork, "spare-key")) add(19, index, "spare-key");
    }
  }
  const hasRecentChoices = life.commands.some(command => command.age >= oldest - 1 && decisionOpenedBy(command));
  if (!hasRecentChoices) return checkpoints;
  for (let position = life.commands.length - 1; position >= 0; position--) {
    const command = life.commands[position];
    if (command.age < oldest - 1) break;
    const opening = decisionOpenedBy(command);
    const age = command.kind === "year" ? command.age + 1 : command.age;
    if (age < oldest) continue;
    const candidates = (command.kind === "year" ? kinds : opening ? [opening] : [])
      .filter(kind => !found.has(age + "-" + kind));
    if (!candidates.length) continue;
    const state = replayPrefix(life, position + 1);
    if (!state || state.finished || state.age !== age) continue;
    for (const kind of candidates) {
      if (pendingDecision(state, kind)) add(age, position + 1, kind);
    }
  }
  return checkpoints;
}

export function forkLifeAtCheckpoint(session: Session, index: number, target?: VipSlot): Session {
  const destination = forkTarget(session, target);
  if (destination === undefined) return session;
  const checkpoint = forkDecisionChoices(session).find(entry => entry.index === index);
  if (!checkpoint) return session;
  const fork = replayPrefix(session.life, index);
  return fork && !fork.finished && fork.age === checkpoint.age && pendingDecision(fork, checkpoint.kind)
    ? createLifeInSlot(session, fork, destination) : session;
}
