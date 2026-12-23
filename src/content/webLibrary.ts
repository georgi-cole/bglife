import { browserContentStore } from "./cacheWeb.ts";
import { createContentClient } from "./remoteClient.ts";
import { installContentPacks } from "./runtime.ts";
import { installContentModules } from "./modules.ts";
import { parseModuleBundle } from "./moduleSchema.ts";

declare const __BULGARITY_CONTENT_URL__: string | undefined;

export function createWebContentLibrary() {
  const embedded = document.getElementById("bglife-playtest-modules")?.textContent;
  const playtest = embedded ? readPlaytestModules(embedded) : null;
  const ids = new Set(playtest?.files.map(file => file.id));
  return createContentClient({ store: browserContentStore(), activate: installContentPacks,
    activateModules: playtest ? bundle => installContentModules({
      schemaVersion: 1,
      files: [...(bundle?.files ?? []).filter(file => !ids.has(file.id)), ...playtest.files],
    }) : installContentModules,
    sourceUrl: typeof __BULGARITY_CONTENT_URL__ === "string" && __BULGARITY_CONTENT_URL__ ? __BULGARITY_CONTENT_URL__ : undefined });
}

function readPlaytestModules(content: string) {
  try { return parseModuleBundle(JSON.parse(content)); }
  catch { return null; }
}
