import { gameplayPacks, wardrobePacks, type PremiumProduct } from "./premiumModel.ts";

export const previewPremiumProducts: readonly PremiumProduct[] = [...gameplayPacks, ...wardrobePacks];

export function inWebPremiumPlaytest(search: string): boolean {
  return new URLSearchParams(search).get("premium") === "playtest";
}

export function isWebPremiumPlaytest(): boolean {
  return typeof window !== "undefined" && (inWebPremiumPlaytest(window.location.search)
    || document.querySelector('meta[name="bglife-premium-playtest"]')?.getAttribute("content") === "1");
}
