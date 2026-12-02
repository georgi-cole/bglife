const PROJECT_URL = "https://mavxfpzxfypawmeepqcz.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_xpZBPOl4HJzhI00Q9hjbTQ_8KXWg2Hs";
const CONSENT_KEY = "bglife.analytics.consent.v1";
const INSTALL_KEY = "bglife.analytics.install.v1";
const FIRST_OPEN_KEY = "bglife.analytics.first-open.v1";
const SESSION_KEY = "bglife.analytics.session.v1";

export type GameAnalyticsEvent = "first_open" | "session_started" | "life_started" | "year_advanced" | "life_ended";

export function readAnalyticsConsent(): boolean {
  try { return localStorage.getItem(CONSENT_KEY) === "yes"; }
  catch { return false; }
}

export function writeAnalyticsConsent(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(CONSENT_KEY, "yes");
      return;
    }
    localStorage.removeItem(CONSENT_KEY);
    localStorage.removeItem(INSTALL_KEY);
    localStorage.removeItem(FIRST_OPEN_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch { /* Analytics remains disabled if browser storage is unavailable. */ }
}

function createId(): string | null {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch { return null; }
}

function analyticsIds(): { installId: string; sessionId: string } | null {
  try {
    let installId = localStorage.getItem(INSTALL_KEY);
    if (!installId) {
      installId = createId();
      if (!installId) return null;
      localStorage.setItem(INSTALL_KEY, installId);
    }
    let sessionId = sessionStorage.getItem(SESSION_KEY);
    if (!sessionId) {
      sessionId = createId();
      if (!sessionId) return null;
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
    return { installId, sessionId };
  } catch { return null; }
}

export async function submitGameAnalyticsEvent(eventName: GameAnalyticsEvent, ids: { installId: string; sessionId: string }, platform: "web" | "ios" | "android" = "web"): Promise<boolean> {
  try {
    const response = await fetch(PROJECT_URL + "/rest/v1/game_analytics_events", {
      method: "POST",
      headers: {
        apikey: PUBLISHABLE_KEY,
        Authorization: "Bearer " + PUBLISHABLE_KEY,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        install_id: ids.installId,
        session_id: ids.sessionId,
        event_name: eventName,
        platform,
        app_version: "0.1.0",
      }),
      keepalive: true,
    });
    return response.ok;
  } catch { return false; }
}

export async function beginWebAnalyticsSession(): Promise<void> {
  if (!readAnalyticsConsent()) return;
  const ids = analyticsIds();
  if (!ids) return;
  try {
    if (localStorage.getItem(FIRST_OPEN_KEY) !== "sent" && await submitGameAnalyticsEvent("first_open", ids, "web")) {
      localStorage.setItem(FIRST_OPEN_KEY, "sent");
    }
  } catch { return; }
  await submitGameAnalyticsEvent("session_started", ids, "web");
}

export function trackWebGameEvent(eventName: Exclude<GameAnalyticsEvent, "first_open" | "session_started">): void {
  if (!readAnalyticsConsent()) return;
  const ids = analyticsIds();
  if (ids) void submitGameAnalyticsEvent(eventName, ids, "web");
}
