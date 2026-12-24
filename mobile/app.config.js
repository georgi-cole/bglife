const admob = require("./admob.json");
const live = process.env.EXPO_PUBLIC_ADMOB_ENABLE === "1" && process.env.EXPO_PUBLIC_ADMOB_TEST_ADS !== "1";

module.exports = ({ config }) => ({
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
});
