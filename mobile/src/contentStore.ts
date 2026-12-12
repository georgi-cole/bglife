import { openDatabaseAsync } from "expo-sqlite";
import type { ContentStore } from "../../src/content/remoteClient.ts";

/** Independent, disposable SQLite cache. A single-row replacement is atomic. */
export function nativeContentStore(): ContentStore {
  let database: ReturnType<typeof openDatabaseAsync> | null = null;
  function open() {
    if (database) return database;
    const opening = (async () => {
      const db = await openDatabaseAsync("bulgarity-content-v1.db");
      try {
        await db.execAsync("PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS content_cache (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL)");
        return db;
      } catch (error) { await db.closeAsync(); throw error; }
    })();
    database = opening;
    void opening.catch(() => { if (database === opening) database = null; });
    return opening;
  }
  return {
    async read() {
      const db = await open();
      return (await db.getFirstAsync<{ payload: string }>("SELECT payload FROM content_cache WHERE id = 1"))?.payload ?? null;
    },
    async write(raw) {
      const db = await open();
      await db.runAsync("INSERT INTO content_cache (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload", raw);
    },
  };
}
