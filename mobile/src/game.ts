import { createContext, useContext } from "react";
import type { PremiumProduct } from "../../src/premiumModel.ts";
import type { VipSlot } from "../../src/premiumLives.ts";
import type { AssetPage } from "../../src/assetMenu.ts";
import type { StoreProductId } from "../../src/premiumStore.ts";
import type { Language, Session } from "../../src/sessionCodec.ts";
import type { PremiumBilling } from "./premiumBilling";
import type { SaveNotice } from "./saveStore";

export type Screens = {
  Home: undefined;
  NewLife: { vipSlot?: VipSlot } | undefined;
  Journal: { archive: number } | undefined;
  Assets: { page: AssetPage } | undefined;
  Occupation: { section: "career" | "work" };
  Album: undefined;
  Settings: undefined;
  Store: undefined;
  StoreProduct: { id: StoreProductId; action?: string; fromPremium?: boolean };
  Premium: { id: PremiumProduct; action?: string };
  Agenda: undefined;
};

export const Game = createContext<{
  session: Session;
  billing: PremiumBilling;
  premiumOwned: readonly PremiumProduct[];
  language: Language;
  saving: boolean;
  notice: SaveNotice | null;
  dismissNotice: () => void;
  updateSession: (update: (session: Session) => Session) => Promise<boolean>;
  updateLanguage: (language: Language) => Promise<boolean>;
  analyticsConsent: boolean;
  updateAnalyticsConsent: (enabled: boolean) => Promise<boolean>;
} | null>(null);

export function useGame() {
  const game = useContext(Game);
  if (!game) throw new Error("BgLife is not loaded");
  return game;
}
