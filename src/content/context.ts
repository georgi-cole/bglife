import type { GameState } from "../engine.ts";
import { MAX_ACTIVE_PACKS, type ContentContext } from "./manifest.ts";
import { contentId } from "./schema.ts";

/** Derive delivery hints from saved history, never from a network-only catalogue. */
export function contentContextForLife(life: GameState): ContentContext {
  const context: ContentContext = { age: life.age, city: life.city, seed: life.seed };
  if (life.finished) return context;
  const deadlines = new Map<string, number>();
  for (const command of life.commands) {
    if (command.kind !== "year") continue;
    const event = command.contentEvent;
    if (!event || !contentId(event.packId) || event.continuationUntil === undefined || event.continuationUntil < life.age) continue;
    const seen = life.content?.seen.find(entry => entry.eventId === event.eventId && entry.age === event.age);
    if (!seen || seen.choiceId === "skipped") continue;
    if (event.continuationChoiceIds && (seen.choiceId
      ? !event.continuationChoiceIds.includes(seen.choiceId)
      : life.age !== event.age)) continue;
    deadlines.set(event.packId, Math.min(deadlines.get(event.packId) ?? Infinity, event.continuationUntil));
  }
  const pinnedPackIds = [...deadlines].sort(([a, aDue], [b, bDue]) => aDue - bDue || a.localeCompare(b))
    .slice(0, MAX_ACTIVE_PACKS).map(([id]) => id);
  return pinnedPackIds.length ? { ...context, pinnedPackIds } : context;
}
