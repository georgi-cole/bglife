import { gameplayPacks, wardrobePacks, type PremiumProduct } from "./premiumModel.ts";

export const premiumProducts: readonly PremiumProduct[] = [...gameplayPacks, ...wardrobePacks];
const slug = (product: PremiumProduct) => product.replaceAll("-", "_");

export function storeIdentifier(product: PremiumProduct): string {
  return "com.georgicole.bglife." + slug(product);
}

export type BillingAccess = {
  owned: readonly PremiumProduct[];
  pending: readonly PremiumProduct[];
  revoked: readonly PremiumProduct[];
};

export const emptyBillingAccess: BillingAccess = { owned: [], pending: [], revoked: [] };

type StorePurchase = {
  store: string;
  productId: string;
  purchaseState: "pending" | "purchased" | "unknown";
  purchaseToken?: string | null;
  revocationDateIOS?: number | null;
};

export function readStorePurchases(purchases: readonly StorePurchase[], store: "apple" | "google") {
  const inventory = purchases.filter(purchase => purchase.store === store && purchase.revocationDateIOS == null);
  const owned = premiumProducts.filter(id => inventory.some(purchase =>
    purchase.productId === storeIdentifier(id) && purchase.purchaseState === "purchased" && Boolean(purchase.purchaseToken)));
  const pending = premiumProducts.filter(id => !owned.includes(id) && inventory.some(purchase =>
    purchase.productId === storeIdentifier(id) && purchase.purchaseState === "pending"));
  return { owned, pending };
}

export function applyVerifiedEntitlements(current: BillingAccess, owned: readonly PremiumProduct[] | null): BillingAccess {
  if (owned === null) return current;
  return {
    owned,
    pending: current.pending.filter(id => !owned.includes(id)),
    revoked: premiumProducts.filter(id => !owned.includes(id) && (current.owned.includes(id) || current.revoked.includes(id))),
  };
}

export function markAwaitingPurchase(current: BillingAccess, id: PremiumProduct): BillingAccess {
  return current.owned.includes(id) || current.pending.includes(id) ? current : { ...current, pending: [...current.pending, id] };
}
