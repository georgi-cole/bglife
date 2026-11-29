const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

module.exports = function withBillingActivity(config) {
  return withAndroidManifest(config, result => {
    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(result.modResults);
    // Keep the activity alive when Google Play opens an external payment verifier.
    mainActivity.$["android:launchMode"] = "singleTop";
    return result;
  });
};
