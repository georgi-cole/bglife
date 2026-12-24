# Bulgarity mobile ads

The journal can show a full-screen ad after at least five birthday advances and two minutes since opening the game or closing a full-screen ad. It waits for a birthday without an important decision or life event. The current VIP entitlement removes these interruptions. The journal and Activities also offer an optional video for five Happiness points once every three in-game years for adult characters. The reward is saved when the native SDK confirms completion.

## Native builds

- The default build makes no ad requests. Its native SDK has Google's sample application IDs so Expo prebuild and ordinary smoke tests can run.
- Set `EXPO_PUBLIC_ADMOB_TEST_ADS=1` for both Expo prebuild and bundling to verify Google's sample interstitial and rewarded units in a development build. Test mode takes precedence over live mode. Expo Go does not include the native SDK.
- The real account has separate Android and iOS app and unit IDs in `admob.json`. Set `EXPO_PUBLIC_ADMOB_ENABLE=1` in the same environment for prebuild and bundling only for an ad-enabled release.

## Before enabling live ads

1. Publish the updated privacy page and the Bulgarity consent message in AdMob. The app asks the Google consent SDK before initializing ads and offers a way to revisit ad privacy choices when required.
2. Update the Google Play Ads and Data safety declarations and the App Store privacy answers for the ad-enabled binary. Confirm that the store's developer website domain has the correct publisher entry at `/app-ads.txt`.
3. Link the public store listings to the two AdMob records and check AdMob's verification and readiness status. Test with sample IDs or registered test devices throughout development.
