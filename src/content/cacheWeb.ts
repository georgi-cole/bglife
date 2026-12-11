import type { ContentStore } from "./remoteClient.ts";

/** Separate database: clearing downloaded stories cannot erase a life. Writes are atomic. */
export function browserContentStore(): ContentStore {
  let database: Promise<IDBDatabase> | null = null;
  function open() {
    if (database) return database;
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === "undefined") { reject(new Error("Content cache is unavailable")); return; }
      let blocked = false;
      const request = indexedDB.open("bulgarity-content-v1", 1);
      request.onupgradeneeded = () => { request.result.createObjectStore("catalogue"); };
      request.onsuccess = () => {
        if (blocked) { request.result.close(); return; }
        request.result.onversionchange = () => { request.result.close(); database = null; };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => { blocked = true; reject(new Error("Content cache is busy")); };
    });
    database = opening;
    void opening.catch(() => { if (database === opening) database = null; });
    return opening;
  }
  return {
    async read() {
      const db = await open();
      return new Promise<string | null>((resolve, reject) => {
        const transaction = db.transaction("catalogue", "readonly");
        const request = transaction.objectStore("catalogue").get("active");
        request.onsuccess = () => resolve(typeof request.result === "string" ? request.result : null);
        request.onerror = () => reject(request.error);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error("Content cache read was cancelled"));
      });
    },
    async write(raw) {
      const db = await open();
      return new Promise<void>((resolve, reject) => {
        const transaction = db.transaction("catalogue", "readwrite");
        transaction.objectStore("catalogue").put(raw, "active");
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error("Content cache write was cancelled"));
      });
    },
  };
}
