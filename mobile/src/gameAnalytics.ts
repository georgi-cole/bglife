import {
  submitGameAnalyticsEvent,
  type GameAnalyticsEvent,
} from "../../src/gameAnalytics.ts";
import type { SaveStore } from "./saveStore";

export async function beginMobileAnalyticsSession(storage: SaveStore): Promise<void> {
  const state = await storage.getAnalyticsState();
  if (!state.consent || !state.installId) return;
  if (!state.firstOpenSent) {
    const sent = await submitGameAnalyticsEvent("first_open",
      { installId: state.installId, sessionId: state.sessionId }, state.platform);
    if (sent) await storage.markAnalyticsFirstOpenSent();
  }
  await submitGameAnalyticsEvent("session_started",
    { installId: state.installId, sessionId: state.sessionId }, state.platform);
}

export async function trackMobileGameEvent(storage: SaveStore, event: Exclude<GameAnalyticsEvent, "first_open" | "session_started">): Promise<void> {
  const state = await storage.getAnalyticsState();
  if (!state.consent || !state.installId) return;
  await submitGameAnalyticsEvent(event,
    { installId: state.installId, sessionId: state.sessionId }, state.platform);
}
