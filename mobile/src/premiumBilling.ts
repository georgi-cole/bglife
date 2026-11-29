import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import Storage from "expo-sqlite/kv-store";
import Purchases, { PRODUCT_CATEGORY, PURCHASES_ERROR_CODE, type CustomerInfo, type PurchasesStoreProduct } from "react-native-purchases";
import { applyVerifiedEntitlements, emptyBillingAccess, markAwaitingPurchase, premiumProducts, readVerifiedEntitlements, storeIdentifier } from "../../src/premiumCommerce.ts";
import { previewPremiumProducts } from "../../src/premiumAccess.ts";
import type { PremiumProduct } from "../../src/premiumModel.ts";

const playtest = process.env.EXPO_PUBLIC_PREMIUM_PLAYTEST === "1";
const suppliedKey = Platform.OS === "ios" ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_SDK_KEY
  : Platform.OS === "android" ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_SDK_KEY : undefined;
const isTestKey = suppliedKey?.startsWith("test_");
const apiKey = isTestKey && !__DEV__ ? undefined : suppliedKey;
const configuredMode = isTestKey ? "sandbox" : "store";
let configured = false;

type Offerings = Partial<Record<PremiumProduct, PurchasesStoreProduct>>;
export type PurchaseResult = "success" | "restored" | "cancelled" | "pending" | "unavailable" | "error";

export function usePremiumBilling() {
  const [access, setAccess] = useState(emptyBillingAccess);
  const [synced, setSynced] = useState(false);
  const [observationKey, setObservationKey] = useState<string>();
  const [offers, setOffers] = useState<Offerings>({});
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState(false);
  const running = useRef(false);
  const mostRecent = useRef(0);
  const previouslySeen = useRef<readonly PremiumProduct[]>([]);

  function receive(info: CustomerInfo) {
    const result = info.entitlements.verification;
    const verified = result === Purchases.VERIFICATION_RESULT.VERIFIED || result === Purchases.VERIFICATION_RESULT.VERIFIED_ON_DEVICE
      || (configuredMode === "sandbox" && result === Purchases.VERIFICATION_RESULT.NOT_REQUESTED);
    const owned = readVerifiedEntitlements(info.entitlements.active, verified);
    const request = Date.parse(info.requestDate);
    if (owned && (!Number.isFinite(request) || request >= mostRecent.current)) {
      if (Number.isFinite(request)) mostRecent.current = request;
      setAccess(current => applyVerifiedEntitlements({
        ...current, revoked: [...new Set([...current.revoked, ...previouslySeen.current])],
      }, owned));
      setSynced(true);
    }
    return owned;
  }

  useEffect(() => {
    if (playtest || !apiKey) return;
    let active = true;
    async function refresh(invalidate = false) {
      try {
        if (invalidate) await Purchases.invalidateCustomerInfoCache();
        const [products, info] = await Promise.all([
          Purchases.getProducts(premiumProducts.map(storeIdentifier), PRODUCT_CATEGORY.NON_SUBSCRIPTION),
          Purchases.getCustomerInfo(),
        ]);
        if (!active) return;
        const catalog: Offerings = {};
        for (const id of premiumProducts) {
          const product = products.find(item => item.identifier === storeIdentifier(id));
          if (product) catalog[id] = product;
        }
        setOffers(catalog);
        setProblem(receive(info) === null);
        setReady(true);
      } catch { if (active) setProblem(true); }
    }
    try {
      if (!configured) {
        Purchases.configure({ apiKey, entitlementVerificationMode: Purchases.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL });
        configured = true;
      }
      setReady(true);
    } catch { setProblem(true); return; }
    async function loadObservations() {
      try {
        const user = await Purchases.getAppUserID();
        const key = "premium.billing." + configuredMode + "." + user;
        const raw = await Storage.getItem(key);
        if (!active) return;
        if (raw) {
          const data: { pending?: unknown; seen?: unknown } = JSON.parse(raw);
          function asProducts(items: unknown): PremiumProduct[] {
            return Array.isArray(items) ? premiumProducts.filter(id => items.includes(id)) : [];
          }
          previouslySeen.current = asProducts(data.seen);
          setAccess(current => ({ ...current, pending: asProducts(data.pending).filter(id => !current.owned.includes(id)) }));
        }
        setObservationKey(key);
      } catch { /* Store ownership still comes from the verified SDK response. */ }
      finally { if (active) void refresh(); }
    }
    const update = (info: CustomerInfo) => { if (active) receive(info); };
    Purchases.addCustomerInfoUpdateListener(update);
    void loadObservations();
    const resume = AppState.addEventListener("change", state => { if (state === "active") void refresh(true); });
    return () => { active = false; resume.remove(); Purchases.removeCustomerInfoUpdateListener(update); };
  }, []);

  useEffect(() => {
    if (!observationKey || !synced) return;
    const data = JSON.stringify({ pending: access.pending, seen: [...access.owned, ...access.revoked] });
    void Storage.setItem(observationKey, data).catch(() => {});
  }, [access, observationKey, synced]);

  async function run(operation: () => Promise<PurchaseResult>): Promise<PurchaseResult> {
    if (!apiKey || !ready || running.current || playtest) return "unavailable";
    running.current = true;
    setBusy(true);
    try { return await operation(); }
    catch { return "error"; }
    finally { running.current = false; setBusy(false); }
  }

  function purchase(id: PremiumProduct) {
    return run(async () => {
      const product = offers[id];
      if (!product) return "unavailable";
      if (access.owned.includes(id)) return "success";
      try {
        const { customerInfo } = await Purchases.purchaseStoreProduct(product);
        const owned = receive(customerInfo);
        if (owned === null) return "error";
        if (owned.includes(id)) return "success";
        setAccess(current => markAwaitingPurchase(current, id));
        return "pending";
      } catch (error) {
        const issue = error && typeof error === "object" ? error as { code?: string; userCancelled?: boolean } : {};
        if (issue.userCancelled || issue.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return "cancelled";
        if (issue.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) {
          setAccess(current => markAwaitingPurchase(current, id));
          return "pending";
        }
        return "error";
      }
    });
  }

  function restore() {
    return run(async () => {
      const owned = receive(await Purchases.restorePurchases());
      if (owned === null) return "error";
      setAccess(current => ({ ...current, pending: [] }));
      return "restored";
    });
  }

  return {
    mode: playtest ? "playtest" as const : apiKey ? configuredMode : "preview" as const,
    owned: playtest ? previewPremiumProducts : access.owned,
    pending: access.pending, revoked: access.revoked,
    price: (id: PremiumProduct) => offers[id]?.priceString,
    ready, problem, busy, purchase, restore,
  };
}

export type PremiumBilling = ReturnType<typeof usePremiumBilling>;
