import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import mobileAds, {
  AdEventType, AdsConsent, AdsConsentPrivacyOptionsRequirementStatus, InterstitialAd,
  MaxAdContentRating, RewardedAd, RewardedAdEventType, TestIds,
} from "react-native-google-mobile-ads";
import type { GameState } from "../../src/engine.ts";
import { birthdaysBetweenAds, fullscreenAdCooldown, isAdBreakAfterBirthday } from "../../src/adPlacements.ts";
import admob from "../admob.json";

const testing = process.env.EXPO_PUBLIC_ADMOB_TEST_ADS === "1";
const live = process.env.EXPO_PUBLIC_ADMOB_ENABLE === "1";
const config = Platform.OS === "android" ? admob.android : Platform.OS === "ios" ? admob.ios : undefined;
const interstitialUnit = config && (testing ? TestIds.INTERSTITIAL : live ? config.interstitial : undefined);
const rewardedUnit = config && (testing ? TestIds.REWARDED : live ? config.rewarded : undefined);
const adOptions = { requestNonPersonalizedAdsOnly: true };

function useAdSlot(unitId: string | undefined, format: "interstitial" | "rewarded", ready: boolean, consentRevision: number) {
  const [available, setAvailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const open = useRef<(() => Promise<boolean> | undefined) | undefined>(undefined);

  useEffect(() => {
    setAvailable(false);
    if (!unitId || !ready) return;
    const ad = format === "interstitial" ? InterstitialAd.createForAdRequest(unitId, adOptions)
      : RewardedAd.createForAdRequest(unitId, adOptions);
    let reward = false;
    let active = true;
    let resolve: ((success: boolean) => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    function finish(success: boolean) {
      resolve?.(success);
      resolve = undefined;
    }
    function failed() {
      if (!active) return;
      finish(false);
      setAvailable(false);
      clearTimeout(retry);
      retry = setTimeout(() => setAttempt(value => value + 1), 60_000);
    }
    function closed() {
      finish(format === "interstitial" || reward);
      ad.load();
    }
    if (ad instanceof RewardedAd) {
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => setAvailable(true));
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { if (resolve) reward = true; });
      ad.addAdEventListener(AdEventType.CLOSED, closed);
      ad.addAdEventListener(AdEventType.ERROR, failed);
    } else {
      ad.addAdEventListener(AdEventType.LOADED, () => setAvailable(true));
      ad.addAdEventListener(AdEventType.CLOSED, closed);
      ad.addAdEventListener(AdEventType.ERROR, failed);
    }
    open.current = () => {
      if (!ad.loaded || resolve) return;
      setAvailable(false);
      reward = false;
      return new Promise<boolean>(complete => {
        resolve = complete;
        try { void ad.show().catch(failed); }
        catch { failed(); }
      });
    };
    ad.load();
    return () => {
      active = false;
      open.current = undefined;
      clearTimeout(retry);
      finish(false);
      ad.destroy();
    };
  }, [unitId, format, ready, consentRevision, attempt]);

  return { available, open };
}

export function useNativeAds(adFree: boolean) {
  const [ready, setReady] = useState(false);
  const [privacyOptionsRequired, setPrivacyOptionsRequired] = useState(false);
  const [consentRevision, setConsentRevision] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const busy = useRef(false);
  const consentChanging = useRef(false);
  const birthdays = useRef(0);
  const lastFullscreen = useRef(Date.now());
  const initialized = useRef<Promise<void> | undefined>(undefined);

  function initialize() {
    initialized.current ??= mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.T })
      .then(() => mobileAds().initialize()).then(() => {});
    return initialized.current;
  }

  async function mayRequestAds(canRequestAds: boolean) {
    if (!canRequestAds) return false;
    if (!await AdsConsent.getGdprApplies()) return true;
    return (await AdsConsent.getPurposeConsents()).startsWith("1");
  }

  useEffect(() => {
    if (!interstitialUnit && !rewardedUnit) return;
    let active = true;
    async function prepareAds() {
      if (!testing) {
        const consent = await AdsConsent.gatherConsent();
        if (!active) return;
        setPrivacyOptionsRequired(consent.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED);
        if (!await mayRequestAds(consent.canRequestAds)) return;
      }
      await initialize();
      if (active) setReady(true);
    }
    void prepareAds().catch(() => {});
    return () => { active = false; };
  }, []);

  const interstitial = useAdSlot(interstitialUnit, "interstitial", ready && !adFree, consentRevision);
  const rewarded = useAdSlot(rewardedUnit, "rewarded", ready, consentRevision);

  async function showPrivacyOptions() {
    if (!privacyOptionsRequired || consentChanging.current || busy.current) return false;
    consentChanging.current = true;
    setReady(false);
    try {
      const consent = await AdsConsent.showPrivacyOptionsForm();
      setPrivacyOptionsRequired(consent.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED);
      if (await mayRequestAds(consent.canRequestAds)) {
        await initialize();
        setReady(true);
      }
      setConsentRevision(value => value + 1);
      return true;
    } catch { return false; }
    finally { consentChanging.current = false; }
  }

  async function present(slot: ReturnType<typeof useAdSlot>) {
    if (consentChanging.current || busy.current || AppState.currentState !== "active") return false;
    const closed = slot.open.current?.();
    if (!closed) return false;
    busy.current = true;
    setFullscreen(true);
    lastFullscreen.current = Date.now();
    try { return await closed; }
    finally {
      lastFullscreen.current = Date.now();
      busy.current = false;
      setFullscreen(false);
    }
  }

  function afterBirthday(previous: GameState, next: GameState) {
    if (adFree || !interstitialUnit || next.age !== previous.age + 1 || previous.seed !== next.seed) return;
    birthdays.current++;
    if (!interstitial.available || birthdays.current < birthdaysBetweenAds || Date.now() - lastFullscreen.current < fullscreenAdCooldown
      || !isAdBreakAfterBirthday(previous, next)) return;
    void present(interstitial).then(shown => { if (shown) birthdays.current = 0; });
  }

  return { afterBirthday, fullscreen, privacyOptionsRequired, rewardedAvailable: rewarded.available,
    showPrivacyOptions, watchRewarded: () => present(rewarded) };
}
