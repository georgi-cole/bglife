const { appendFile, readFile } = require("node:fs/promises");
const { join } = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");
const admob = require("./admob.json");
const live = process.env.EXPO_PUBLIC_ADMOB_ENABLE === "1" && process.env.EXPO_PUBLIC_ADMOB_TEST_ADS !== "1";
const workManagerRules = [
  "# WorkManager's Room database is created reflectively by the Ads SDK dependency.",
  "-keep class androidx.work.impl.WorkDatabase { *; }",
  "-keep class androidx.work.impl.WorkDatabase_Impl { *; }",
].join("\n");

module.exports = ({ config }) => withDangerousMod({
  ...config,
  plugins: [...(config.plugins ?? []), ["react-native-google-mobile-ads", {
    androidAppId: live ? admob.android.app : "ca-app-pub-3940256099942544~3347511713",
    iosAppId: live ? admob.ios.app : "ca-app-pub-3940256099942544~1458002511",
    delayAppMeasurementInit: true,
  }]],
  android: {
    ...config.android,
    blockedPermissions: [...(config.android?.blockedPermissions ?? []), "com.google.android.gms.permission.AD_ID"],
  },
}, ["android", async result => {
  const rulesPath = join(result.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
  const rules = await readFile(rulesPath, "utf8");
  if (!rules.includes(workManagerRules)) await appendFile(rulesPath, `\n${workManagerRules}\n`, "utf8");
  return result;
}]);
