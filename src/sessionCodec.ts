import { continueLife, decodeSave, encodeSave, hasStartedLife, startCareerLife, type GameState } from "./engine.ts";
import { vipSlotIds, type LifeSlots, type VipSlot } from "./premiumLives.ts";
import { startFamilyEvents } from "./reproduction.ts";
import { startFamilyDrama } from "./familyDrama.ts";
import { startPregnancyPlay } from "./pregnancyTimeline.ts";
import { startPoliticalOversight } from "./politicalOffice.ts";
import { reconcileSuccession } from "./succession.ts";

export type Session = { life: GameState; album: GameState[]; vip?: LifeSlots };
export type Language = "bg" | "en";

export function serialize(session: Session): string {
  const { vip } = session;
  return JSON.stringify({
    version: vip ? 2 : 1,
    life: encodeSave(session.life),
    album: session.album.map(encodeSave),
    ...(vip && { vip: { active: vip.active, parked: vip.parked.map(life => life ? encodeSave(life) : null) } }),
  });
}

function decodeSlots(value: unknown): LifeSlots | null {
  if (!value || typeof value !== "object") return null;
  const { active, parked } = value as { active?: unknown; parked?: unknown };
  if (!vipSlotIds.some(id => active === id) || !Array.isArray(parked) || parked.length !== vipSlotIds.length) return null;
  const slot = active as VipSlot;
  if (parked[slot] !== null) return null;
  const lives: LifeSlots["parked"] = [null, null, null];
  for (const id of vipSlotIds) {
    if (parked[id] === null) continue;
    const life = typeof parked[id] === "string" ? decodeSave(parked[id]) : null;
    if (!life) return null;
    lives[id] = life;
  }
  return { active: slot, parked: lives };
}

export function deserialize(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if ((value?.version !== 1 && value?.version !== 2) || typeof value.life !== "string" || !Array.isArray(value.album)) return null;
    const life = decodeSave(value.life);
    const album = value.album.map((entry: unknown) => typeof entry === "string" ? decodeSave(entry) : null);
    if (!life || !album.every((entry: GameState | null) => entry !== null)) return null;
    const vip = value.version === 2 ? decodeSlots(value.vip) : undefined;
    if (vip === null) return null;
    return reconcileSuccession({
      life: startPoliticalOversight(startFamilyDrama(startPregnancyPlay(startFamilyEvents(continueLife(life))))),
      album, ...(vip && { vip }),
    });
  } catch { return null; }
}

export function restoreSession(current: Session, backup: Session): Session {
  const life = startPoliticalOversight(startCareerLife(backup.life));
  const activeKey = encodeSave(life);
  const album = new Map<string, GameState>();
  const archived = hasStartedLife(current.life) ? [current.life] : [];
  const active = backup.vip?.active ?? current.vip?.active;
  const preferred = backup.vip ?? current.vip;
  const parked: LifeSlots["parked"] = preferred ? [...preferred.parked] : [null, null, null];
  const activeKeys = new Set([activeKey, ...parked.flatMap(past => past ? [encodeSave(past)] : [])]);

  function keepInAlbum(past: GameState) {
    const key = encodeSave(past);
    if (!activeKeys.has(key)) album.set(key, past);
  }
  for (const past of [...current.album, ...backup.album, ...archived]) keepInAlbum(past);
  if (backup.vip && current.vip) {
    for (const id of vipSlotIds) {
      const past = current.vip.parked[id];
      if (!past || activeKeys.has(encodeSave(past))) continue;
      const free = vipSlotIds.find(slot => slot !== active && !parked[slot]);
      if (free === undefined) keepInAlbum(past);
      else {
        const key = encodeSave(past);
        parked[free] = past;
        activeKeys.add(key);
        album.delete(key);
      }
    }
  }
  return { life, album: [...album.values()], ...(active !== undefined && { vip: { active, parked } }) };
}