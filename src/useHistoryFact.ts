import { drawHistoryFact, historyCatalogueSnapshot, subscribeHistoryCatalogue, type historyUnavailableCopy } from "./bgHistory.ts";

type HistoryReactHooks = {
  useState: <Value>(initial: Value | (() => Value)) => [Value, (value: Value) => void];
  useEffect: (effect: () => void | (() => void), dependencies: readonly unknown[]) => void;
  useSyncExternalStore: <Value>(subscribe: (listener: () => void) => () => void, getSnapshot: () => Value) => Value;
};

export function useHistoryFact(
  { useEffect, useState, useSyncExternalStore }: HistoryReactHooks,
  refresh: (force?: boolean) => Promise<void>,
) {
  const catalogue = useSyncExternalStore(subscribeHistoryCatalogue, historyCatalogueSnapshot);
  const [id, setId] = useState(() => drawHistoryFact(catalogue)?.id);
  const [waiting, setWaiting] = useState(true);
  const fact = catalogue?.facts.find(candidate => candidate.id === id);
  const next = () => setId(drawHistoryFact(catalogue)?.id);

  useEffect(() => {
    let open = true;
    const complete = () => { if (open) setWaiting(false); };
    void refresh().then(complete, complete);
    return () => { open = false; };
  }, [refresh]);

  useEffect(() => {
    if (!fact && catalogue?.facts.length) setId(drawHistoryFact(catalogue)?.id);
  }, [fact, catalogue]);

  async function retry() {
    setWaiting(true);
    await refresh(true).then(() => setWaiting(false), () => setWaiting(false));
  }

  const availability: keyof typeof historyUnavailableCopy = catalogue?.facts.length === 0 ? "empty" : waiting || catalogue ? "loading" : "offline";
  return { fact, next, retry, availability, hasMore: (catalogue?.facts.length ?? 0) > 1 };
}
