import { installHistoryCatalogue } from "../bgHistory.ts";
import { parseHistoryCatalogue } from "./historySchema.ts";
import { browserContentStore } from "./cacheWeb.ts";
import { createContentClient } from "./remoteClient.ts";
import { installContentPacks } from "./runtime.ts";
import { installContentModules } from "./modules.ts";
import { parseModuleBundle } from "./moduleSchema.ts";

declare const __BULGARITY_CONTENT_URL__: string | undefined;

export function createWebContentLibrary() {
  const playtest = readEmbedded("bglife-playtest-modules", parseModuleBundle);
  const localHistory = readEmbedded("bglife-playtest-history", parseHistoryCatalogue);
  const ids = new Set(playtest?.files.map(file => file.id));
  return createContentClient({ store: browserContentStore(), activate: installContentPacks,
    activateModules: playtest ? bundle => installContentModules({
      schemaVersion: 1,
      files: [...(bundle?.files ?? []).filter(file => !ids.has(file.id)), ...playtest.files],
    }) : installContentModules,
    activateHistory: catalogue => installHistoryCatalogue(catalogue ?? localHistory),
    sourceUrl: typeof __BULGARITY_CONTENT_URL__ === "string" && __BULGARITY_CONTENT_URL__ ? __BULGARITY_CONTENT_URL__ : undefined });
}

function readEmbedded<T>(id: string, parse: (value: unknown) => T | null) {
  const content = document.getElementById(id)?.textContent;
  try { return content ? parse(JSON.parse(content)) : null; }
  catch { return null; }
}
