import { gameplayPacks, wardrobePacks, type PremiumProduct } from "./premiumModel.ts";

export const premiumProducts: readonly PremiumProduct[] = [...gameplayPacks, ...wardrobePacks];
const slug = (product: PremiumProduct) => product.replaceAll("-", "_");

export function storeIdentifier(product: PremiumProduct): string {
  return "com.georgicole.bglife." + slug(product);
}

export function entitlementIdentifier(product: PremiumProduct): string {
  return "bglife_" + slug(product);
}

export type BillingAccess = {
  owned: readonly PremiumProduct[];
  pending: readonly PremiumProduct[];
  revoked: readonly PremiumProduct[];
};

export const emptyBillingAccess: BillingAccess = { owned: [], pending: [], revoked: [] };

export function readVerifiedEntitlements(active: Readonly<Record<string, { isActive: boolean; productIdentifier: string }>>,
  verified: boolean): readonly PremiumProduct[] | null {
  if (!verified) return null;
  return premiumProducts.filter(id => {
    const entitlement = active[entitlementIdentifier(id)];
    return entitlement?.isActive && entitlement.productIdentifier === storeIdentifier(id);
  });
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
