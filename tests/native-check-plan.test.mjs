
import assert from "node:assert/strict";
import test from "node:test";
import { selectNativeChecks } from "../.github/scripts/native-check-plan.mjs";

const fast = { bundles: true, android: false, ios: false };
const both = { bundles: true, android: true, ios: true };
const android = { ...fast, android: true };
const ios = { ...fast, ios: true };

function pullRequest(paths, files = {}, draft = false) {
  return selectNativeChecks({
    event: "pull_request",
    draft,
    paths,
    read(side, path) {
      const pair = files[path];
      if (!pair) throw new Error("Missing file snapshot");
      return pair[side === "before" ? 0 : 1];
    },
  });
}

const config = {
  expo: {
    name: "Old brand",
    icon: "./assets/old.png",
    plugins: ["expo-iap"],
    android: { package: "example.game", adaptiveIcon: { foregroundImage: "./assets/old.png" } },
    ios: { bundleIdentifier: "example.game", supportsTablet: false },
  },
};
const update = structuredClone(config);
update.expo.name = "New brand";
update.expo.icon = update.expo.android.adaptiveIcon.foregroundImage = "./assets/new.png";
const configPath = "mobile/app.json";
const iconPaths = ["mobile/assets/old.png", "mobile/assets/new.png"];
const configFiles = { [configPath]: [JSON.stringify(config), JSON.stringify(update)] };

test("display name and configured icon changes keep the fast native checks", () => {
  assert.deepEqual(pullRequest([configPath, ...iconPaths], configFiles), fast);
  assert.deepEqual(pullRequest(["mobile/assets/old.png"], {
    [configPath]: [JSON.stringify(config), JSON.stringify(config)],
  }), fast);
  assert.deepEqual(pullRequest(["mobile/assets/unrelated.png"], configFiles), both);
});

test("changes to native config still need device tests, even in a branding PR", () => {
  for (const change of [
    next => { next.expo.android.package = "different.game"; },
    next => { next.expo.ios.bundleIdentifier = "different.game"; },
    next => { next.expo.plugins.push("./plugins/new.cjs"); },
    next => { next.expo.ios.supportsTablet = true; },
  ]) {
    const next = structuredClone(update);
    change(next);
    assert.deepEqual(pullRequest([configPath, ...iconPaths], {
      [configPath]: [JSON.stringify(config), JSON.stringify(next)],
    }), both);
  }
  assert.deepEqual(pullRequest([configPath], { [configPath]: ["{", "{}"] }), both);
  assert.deepEqual(pullRequest([configPath]), both);
});

test("the native wordmark and backup labels can change without running devices", () => {
  const app = "mobile/src/App.tsx";
  const screens = "mobile/src/Screens.tsx";
  const before = [
    '<Text accessibilityRole="header" style={styles.logo}>Old<Text style={styles.logoAccent}>Brand</Text></Text>',
    'new File(Paths.cache, "Old-save.json");',
    'await shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: t("Резервно копие", "Old Brand backup") });',
    't("Файлът не е съвместим запис на Стара марка.", "This file isn’t a compatible Old Brand save.")',
    '  logo: { fontSize: 47, fontWeight: "900", letterSpacing: -1.7, color: color.paper, includeFontPadding: false },',
    '  logoAccent: { color: color.gold },',
    'file.write(serialize(session));',
  ].join("\n");
  const after = [
    'import { backupFilename, gameName } from "../../src/brand.ts";',
    '<Text accessibilityRole="header" style={styles.logo}>{gameName[language]}</Text>',
    'new File(Paths.cache, backupFilename);',
    'await shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: t("Резервно копие", "New Brand backup") });',
    't("Файлът не е съвместим запис на Нова марка.", "This file isn’t a compatible New Brand save.")',
    '  logo: { flexShrink: 1, fontSize: 39, fontWeight: "900", letterSpacing: -1.4, color: color.gold, includeFontPadding: false },',
    'file.write(serialize(session));',
  ].join("\n");
  const files = {
    ...configFiles,
    [app]: ['<Text style={base.heading}>Old Brand</Text>', 'import { gameName } from "../../src/brand.ts";\n<Text style={base.heading}>{gameName.en}</Text>'],
    [screens]: [before, after],
  };
  const paths = [configPath, ...iconPaths, app, screens, "src/brand.ts"];
  assert.deepEqual(pullRequest(paths, files), fast);
  assert.deepEqual(pullRequest(paths, {
    ...files,
    [screens]: [before, after.replace("serialize(session)", "JSON.stringify(session)")],
  }), both);
  assert.deepEqual(pullRequest(paths, {
    ...files,
    [app]: [files[app][0], files[app][1].replace("{gameName.en}", "{openSaveStore()}")],
  }), both);
});

test("native behavior, platform-specific changes, drafts and manual runs keep their intended coverage", () => {
  for (const source of ["src/sessionCodec.ts", "mobile/src/saveStore.ts", "mobile/src/premiumBilling.ts",
    "mobile/package-lock.json", "mobile/e2e/life.yaml", ".github/workflows/native.yml"]) {
    assert.deepEqual(pullRequest([source]), both, source);
    assert.deepEqual(pullRequest([source], {}, true), fast, source);
  }
  assert.deepEqual(pullRequest(["mobile/e2e/import-android.yaml"]), android);
  assert.deepEqual(pullRequest(["mobile/e2e/run-ios.sh"]), ios);
  assert.deepEqual(pullRequest(["src/engine.ts"]), fast);
  assert.deepEqual(pullRequest(["src/HomeHub.tsx", "README.md"]), { ...fast, bundles: false });
  assert.deepEqual(selectNativeChecks({ event: "schedule" }), both);
  for (const [platform, expected] of [["both", both], ["android", android], ["ios", ios]]) {
    assert.deepEqual(selectNativeChecks({ event: "workflow_dispatch", platform }), expected);
  }
});
