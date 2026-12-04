import { openDatabaseAsync } from "expo-sqlite";
import { Platform } from "react-native";
import type { AudioPreferences } from "../../src/gameAudio.ts";
import { newLife, startCareerLife } from "../../src/engine.ts";
import { deserialize, serialize, type Language, type Session } from "../../src/sessionCodec.ts";

export type SaveNotice = "recovered" | "damaged";

type SaveRow = {
  current_save: string | null;
  previous_save: string | null;
  language: string;
};

type AnalyticsRow = {
  consent: number;
  install_id: string | null;
  first_open_sent: number;
};

function newAnalyticsId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, character => {
    const value = Math.floor(Math.random() * 16);
    return (character === "x" ? value : (value & 3) | 8).toString(16);
  });
}

export async function openSaveStore() {
  const db = await openDatabaseAsync(process.env.EXPO_PUBLIC_PREMIUM_PLAYTEST === "1" ? "bglife-premium-playtest.db" : "bglife.db");
  try {
    await db.execAsync(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS game (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        current_save TEXT,
        previous_save TEXT,
        language TEXT NOT NULL DEFAULT 'bg'
      );
      INSERT OR IGNORE INTO game (id) VALUES (1);
      CREATE TABLE IF NOT EXISTS analytics_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        consent INTEGER NOT NULL DEFAULT 0 CHECK (consent IN (0, 1)),
        install_id TEXT,
        first_open_sent INTEGER NOT NULL DEFAULT 0 CHECK (first_open_sent IN (0, 1))
      );
      INSERT OR IGNORE INTO analytics_state (id) VALUES (1);
      CREATE TABLE IF NOT EXISTS audio_preferences (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        music INTEGER NOT NULL DEFAULT 1 CHECK (music IN (0, 1)),
        effects INTEGER NOT NULL DEFAULT 1 CHECK (effects IN (0, 1))
      );
      INSERT OR IGNORE INTO audio_preferences (id) VALUES (1);`);

    const row = await db.getFirstAsync<SaveRow>("SELECT * FROM game WHERE id = 1");
    if (!row) throw new Error("BgLife’s save row is missing");
    const analytics = await db.getFirstAsync<AnalyticsRow>("SELECT consent, install_id, first_open_sent FROM analytics_state WHERE id = 1");
    if (!analytics) throw new Error("BgLife’s analytics settings row is missing");
    const audio = await db.getFirstAsync<{ music: number; effects: number }>("SELECT music, effects FROM audio_preferences WHERE id = 1");
    const analyticsSessionId = newAnalyticsId();
    const analyticsPlatform = Platform.OS === "ios" ? "ios" as const : "android" as const;
    const current = deserialize(row.current_save);
    const previous = current ? null : deserialize(row.previous_save);
    const loaded = current ?? previous;
    let lastGood = current ? row.current_save : previous ? row.previous_save : null;
    const notice: SaveNotice | null = previous ? "recovered" : !current && row.current_save ? "damaged" : null;
    const language: Language = row.language === "en" ? "en" : "bg";

    if (previous) {
      await db.runAsync("UPDATE game SET current_save = ? WHERE id = 1", lastGood);
    }

    return {
      session: loaded ? { ...loaded, life: startCareerLife(loaded.life) } : { life: startCareerLife(newLife()), album: [] },
      language,
      notice,
      analyticsConsent: analytics.consent === 1,
      audioPreferences: { music: audio?.music !== 0, effects: audio?.effects !== 0 },
      async saveAudioPreference(key: keyof AudioPreferences, enabled: boolean) {
        const statement = key === "music" ? "UPDATE audio_preferences SET music = ? WHERE id = 1"
          : "UPDATE audio_preferences SET effects = ? WHERE id = 1";
        await db.runAsync(statement, enabled ? 1 : 0);
      },
      async getAnalyticsState() {
        const current = await db.getFirstAsync<AnalyticsRow>("SELECT consent, install_id, first_open_sent FROM analytics_state WHERE id = 1");
        if (!current) return { consent: false, installId: null, firstOpenSent: false, sessionId: analyticsSessionId, platform: analyticsPlatform };
        let installId = current.install_id;
        if (current.consent === 1 && !installId) {
          installId = newAnalyticsId();
          await db.runAsync("UPDATE analytics_state SET install_id = ? WHERE id = 1", installId);
        }
        return { consent: current.consent === 1, installId, firstOpenSent: current.first_open_sent === 1, sessionId: analyticsSessionId, platform: analyticsPlatform };
      },
      async setAnalyticsConsent(enabled: boolean) {
        const current = await db.getFirstAsync<AnalyticsRow>("SELECT consent, install_id, first_open_sent FROM analytics_state WHERE id = 1");
        const installId = enabled ? current?.install_id ?? newAnalyticsId() : null;
        const firstOpenSent = enabled ? current?.first_open_sent ?? 0 : 0;
        await db.runAsync("UPDATE analytics_state SET consent = ?, install_id = ?, first_open_sent = ? WHERE id = 1",
          enabled ? 1 : 0, installId, firstOpenSent);
      },
      async markAnalyticsFirstOpenSent() {
        await db.runAsync("UPDATE analytics_state SET first_open_sent = 1 WHERE id = 1");
      },
      async save(session: Session) {
        const payload = serialize(session);
        if (payload === lastGood) return;
        await db.runAsync("UPDATE game SET current_save = ?, previous_save = ? WHERE id = 1", payload, lastGood);
        lastGood = payload;
      },
      async saveLanguage(value: Language) {
        await db.runAsync("UPDATE game SET language = ? WHERE id = 1", value);
      },
    };
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

export type SaveStore = Awaited<ReturnType<typeof openSaveStore>>;
