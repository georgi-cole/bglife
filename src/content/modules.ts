import type { Text } from "../engine.ts";
import type { ModuleBundle, ModuleFile } from "./moduleSchema.ts";

type Module<K extends ModuleFile["kind"]> = Extract<ModuleFile, { kind: K }>;
let files = new Map<string, ModuleFile>();
const listeners = new Set<() => void>();

export function installContentModules(bundle: ModuleBundle | null): void {
  if (!bundle?.files.length && !files.size) return;
  files = new Map(bundle?.files.map(file => [file.id, file]));
  listeners.forEach(listener => listener());
}

export function getContentModule<K extends ModuleFile["kind"]>(id: string, kind: K): Module<K> | undefined {
  const file = files.get(id);
  return file?.kind === kind ? file as Module<K> : undefined;
}

export function moduleText(id: string, key: string, fallback: Text): Text {
  const strings = getContentModule(id, "copy")?.strings;
  return strings && Object.hasOwn(strings, key) ? strings[key] : fallback;
}

export const contentModuleSnapshot = (): ReadonlyMap<string, ModuleFile> => files;

export function subscribeContentModules(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
