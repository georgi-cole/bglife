import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import {
  endConnection, ErrorCode, fetchProducts, finishTransaction, getAvailablePurchases,
  getPendingTransactionsIOS, initConnection, purchaseErrorListener, purchaseUpdatedListener,
  requestPurchase, restorePurchases, type Product,
} from "expo-iap";
import {
  applyVerifiedEntitlements, emptyBillingAccess, markAwaitingPurchase,
  premiumProducts, readStorePurchases, storeIdentifier,
} from "../../src/premiumCommerce.ts";
import { previewPremiumProducts } from "../../src/premiumAccess.ts";
import type { PremiumProduct } from "../../src/premiumModel.ts";

const playtest = process.env.EXPO_PUBLIC_PREMIUM_PLAYTEST === "1";
const store = Platform.OS === "ios" ? "apple" : Platform.OS === "android" ? "google" : undefined;
const skus = premiumProducts.map(storeIdentifier);
type Offers = Partial<Record<PremiumProduct, Product>>;
export type PurchaseResult = "success" | "restored" | "cancelled" | "pending" | "unavailable" | "error";

function checkoutError(error: unknown): PurchaseResult {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  if (code === ErrorCode.UserCancelled) return "cancelled";
  if (code === ErrorCode.Pending || code === ErrorCode.DeferredPayment) return "pending";
  return "error";
}

export function usePremiumBilling() {
  const [access, setAccess] = useState(emptyBillingAccess);
  const [offers, setOffers] = useState<Offers>({});
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState(false);
  const running = useRef(false);
  const synchronize = useRef<((restore?: boolean) => Promise<ReturnType<typeof readStorePurchases>>) | undefined>(undefined);
  const checkout = useRef<{ product: PremiumProduct; finish: (result: PurchaseResult | null) => void } | null>(null);

  useEffect(() => {
    if (playtest || !store) return;
    const activeStore = store;
    let active = true;
    let connected = false;
    let updates: ReturnType<typeof purchaseUpdatedListener> | undefined;
    let errors: ReturnType<typeof purchaseErrorListener> | undefined;
    let operations: Promise<unknown> = Promise.resolve();

    function enqueue<T>(work: () => Promise<T>): Promise<T> {
      const result = operations.then(work);
      operations = result.catch(() => {});
      return result;
    }

    const reconcile = (restore = false) => enqueue(async () => {
      if (!active || !connected) throw new Error("Store connection unavailable");
      if (restore) await restorePurchases();
      const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
      const snapshot = readStorePurchases(purchases, activeStore);
      if (active) {
        setAccess(current => {
          const next = applyVerifiedEntitlements(current, snapshot.owned);
          return { ...next, pending: activeStore === "apple" && !restore ? next.pending : snapshot.pending };
        });
      }

      // The active inventory determines ownership. Finish only known, completed transactions.
      const unfinished = activeStore === "apple"
        ? await getPendingTransactionsIOS()
        : purchases.filter(item => item.store === "google" &&
          (!("isAcknowledgedAndroid" in item) || !item.isAcknowledgedAndroid));
      for (const purchase of unfinished) {
        if (active && purchase.store === activeStore && purchase.purchaseState === "purchased" &&
            snapshot.owned.some(id => storeIdentifier(id) === purchase.productId)) {
          await finishTransaction({ purchase, isConsumable: false });
        }
      }
      return snapshot;
    });

    const refresh = async () => {
      try {
        if (!connected) {
          if (!await initConnection()) throw new Error("Store connection unavailable");
          connected = true;
          if (!active) return;
          updates = purchaseUpdatedListener(purchase => {
            const current = checkout.current;
            void reconcile().then(snapshot => {
              if (current && storeIdentifier(current.product) === purchase.productId) {
                if (snapshot.owned.includes(current.product)) current.finish("success");
                else if (snapshot.pending.includes(current.product)) current.finish("pending");
              }
            }).catch(() => { if (active) setProblem(true); });
          });
          errors = purchaseErrorListener(error => checkout.current?.finish(checkoutError(error)));
          synchronize.current = reconcile;
          setReady(true);
        }
        const products = await fetchProducts({ skus, type: "in-app" });
        if (!active) return;
        const catalog: Offers = {};
        for (const id of premiumProducts) {
          const item = products?.find(product => product.type === "in-app" && product.id === storeIdentifier(id));
          if (item?.type === "in-app") catalog[id] = item;
        }
        setOffers(catalog);
        setProblem(Object.keys(catalog).length === 0);
      } catch {
        if (active) setProblem(true);
      }
    };

    function refreshStore() {
      void enqueue(refresh).then(() => {
        if (active && connected) return reconcile();
      }).catch(() => { if (active) setProblem(true); });
    }

    refreshStore();
    const resume = AppState.addEventListener("change", state => {
      if (state === "active") refreshStore();
    });
    return () => {
      active = false;
      updates?.remove();
      errors?.remove();
      resume.remove();
      checkout.current?.finish("unavailable");
      synchronize.current = undefined;
      void operations.then(() => connected ? endConnection() : undefined).catch(() => {});
    };
  }, []);

  async function run(operation: () => Promise<PurchaseResult>): Promise<PurchaseResult> {
    if (!ready || running.current || playtest) return "unavailable";
    running.current = true;
    setBusy(true);
    try { return await operation(); }
    catch { return "error"; }
    finally { running.current = false; setBusy(false); }
  }

  function purchase(id: PremiumProduct) {
    return run(async () => {
      const product = offers[id];
      if (!product || !synchronize.current) return "unavailable";
      if (access.owned.includes(id)) return "success";
      if (store === "google" && access.pending.includes(id)) return "pending";

      let finish!: (result: PurchaseResult | null) => void;
      const outcome = new Promise<PurchaseResult | null>(resolve => { finish = resolve; });
      const attempt = { product: id, finish };
      checkout.current = attempt;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const sku = storeIdentifier(id);
        const offerToken = product.platform === "android"
          ? product.discountOffers?.find(offer => offer.displayPrice === product.displayPrice)?.offerTokenAndroid
          : undefined;
        const request = requestPurchase({
          type: "in-app",
          request: { apple: { sku }, google: { skus: [sku], offerToken } },
        }).then(
          () => {
            // Store results are delivered through the listener. The request can resolve first.
            if (checkout.current === attempt) timer = setTimeout(() => finish(null), 5000);
            return outcome;
          },
          error => checkoutError(error),
        );
        const result = await Promise.race([request, outcome]);
        if (result === "success" || result === "cancelled" || result === "unavailable") return result;
        const snapshot = await synchronize.current();
        if (snapshot.owned.includes(id)) return "success";
        if (result === "pending" || snapshot.pending.includes(id)) {
          setAccess(current => markAwaitingPurchase(current, id));
          return "pending";
        }
        return "error";
      } finally {
        if (timer) clearTimeout(timer);
        if (checkout.current === attempt) checkout.current = null;
      }
    });
  }

  function restore() {
    return run(async () => {
      if (!synchronize.current) return "unavailable";
      await synchronize.current(true);
      return "restored";
    });
  }

  return {
    mode: playtest ? "playtest" as const : store ? "store" as const : "preview" as const,
    owned: playtest ? previewPremiumProducts : access.owned,
    pending: access.pending, revoked: access.revoked,
    price: (id: PremiumProduct) => offers[id]?.displayPrice,
    ready, problem, busy, purchase, restore,
  };
}

export type PremiumBilling = ReturnType<typeof usePremiumBilling>;
