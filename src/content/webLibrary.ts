import { browserContentStore } from "./cacheWeb.ts";
import { createContentClient } from "./remoteClient.ts";
import { installContentPacks } from "./runtime.ts";

declare const __BULGARITY_CONTENT_URL__: string | undefined;

export function createWebContentLibrary() {
  return createContentClient({ store: browserContentStore(), activate: installContentPacks,
    sourceUrl: typeof __BULGARITY_CONTENT_URL__ === "string" && __BULGARITY_CONTENT_URL__ ? __BULGARITY_CONTENT_URL__ : undefined });
}
