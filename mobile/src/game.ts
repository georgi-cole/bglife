import { createContext, useContext } from "react";
import type { PremiumProduct } from "../../src/premiumModel.ts";
import type { PremiumCareerId } from "../../src/premiumCareers.ts";
import type { VipSlot } from "../../src/premiumLives.ts";
import type { AssetPage } from "../../src/assetMenu.ts";
import type { StoreProductId } from "../../src/premiumStore.ts";
import type { AudioPreferences, GameCue } from "../../src/gameAudio.ts";
import type { GameState } from "../../src/engine.ts";
import type { Language, Session } from "../../src/sessionCodec.ts";
import type { PeopleId } from "../../src/peopleIdentity.ts";
import type { ActivityCategory } from "./LifeDirectoryScreen";
import type { ActivityDirectoryDetail } from "../../src/activityNavigation.ts";
import type { PremiumBilling } from "./premiumBilling";
import type { useNativeAds } from "./nativeAds";
import type { SaveNotice } from "./saveStore";
import type { User } from "@supabase/supabase-js";

export type Screens = {
  Home: undefined;
  Guide: undefined;
  History: undefined;
  Account: undefined;
  NewLife: { vipSlot?: VipSlot } | undefined;
  Journal: { archive: number } | undefined;
  Assets: { page: AssetPage } | undefined;
  People: undefined;
  Person: { id: PeopleId };
  FamilyTree: { archive?: number } | undefined;
  More: undefined;
  Places: undefined;
  Activities: { category: ActivityCategory; detail?: ActivityDirectoryDetail };
  Occupation: { section: "career" | "work"; panel?: "education" | "vacancies" | "special"; track?: PremiumCareerId; action?: string };
  Album: undefined;
  Settings: undefined;
  Store: undefined;
  StoreProduct: { id: StoreProductId; action?: string; fromPremium?: boolean };
  Premium: { id: Exclude<PremiumProduct, PremiumCareerId>; action?: string };
  Justice: undefined;
};

export const Game = createContext<{
  accountUser: User | null;
  session: Session;
  billing: PremiumBilling;
  ads: ReturnType<typeof useNativeAds>;
  premiumOwned: readonly PremiumProduct[];
  language: Language;
  saving: boolean;
  notice: SaveNotice | null;
  dismissNotice: () => void;
  updateSession: (update: (session: Session) => Session, sound?: GameCue | false) => Promise<boolean>;
  audioPreferences: AudioPreferences;
  updateAudioPreference: (key: keyof AudioPreferences, enabled: boolean) => Promise<boolean>;
  refreshContent: (force?: boolean) => Promise<void>;
  revealDecision: (key: string, life: GameState, explicit: boolean) => void;
  updateLanguage: (language: Language) => Promise<boolean>;
  analyticsConsent: boolean;
  updateAnalyticsConsent: (enabled: boolean) => Promise<boolean>;
} | null>(null);

export function useGame() {
  const game = useContext(Game);
  if (!game) throw new Error("BgLife is not loaded");
  return game;
}
