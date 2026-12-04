#!/usr/bin/env bash
set -euo pipefail

mkdir -p mobile/smoke-results
capture_failure() {
  local status=$?
  if [ "$status" -ne 0 ]; then
    adb logcat -d -t 500 > "$GITHUB_WORKSPACE/mobile/smoke-results/android-logcat.txt" || true
    adb logcat -b crash -d -t 60 || true
  fi
}
trap capture_failure EXIT

adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
adb shell mkdir -p /sdcard/Download
node mobile/e2e/web-backup.mjs "$RUNNER_TEMP/BgLife-Web-Backup.json"
adb push "$RUNNER_TEMP/BgLife-Web-Backup.json" /sdcard/Download/
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/BgLife-Web-Backup.json

cd mobile
app_id=$(node -p 'require("./app.json").expo.android.package')
maestro="$RUNNER_TEMP/maestro/bin/maestro"

adb shell am start -W -n "$app_id/.MainActivity"
"$maestro" test --debug-output smoke-results -e "APP_ID=$app_id" e2e/life.yaml
adb shell am start -S -W -n "$app_id/.MainActivity"
"$maestro" test --debug-output smoke-results -e "APP_ID=$app_id" \
  -e SAVED_NAME="Mila Vasileva" -e SAVED_AGE=1 -e SCREENSHOT=journal e2e/resume.yaml
adb shell am start -S -W -n "$app_id/.MainActivity"
"$maestro" test --debug-output smoke-results -e "APP_ID=$app_id" e2e/import-android.yaml
adb shell am start -S -W -n "$app_id/.MainActivity"
"$maestro" test --debug-output smoke-results -e "APP_ID=$app_id" \
  -e SAVED_NAME="Nikolay Iliev" -e SAVED_AGE=3 -e SCREENSHOT=imported-journal e2e/resume.yaml
