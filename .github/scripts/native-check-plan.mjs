
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";

const iosOnly = /^(?:mobile\/ios\/|mobile\/.*\.ios\.|mobile\/e2e\/(?:ios-|run-ios\.sh$|request-ios-restart\.js$))/;
const androidOnly = /^(?:mobile\/android\/|mobile\/.*\.android\.|mobile\/e2e\/(?:run-android\.sh|import-android\.yaml|web-backup\.mjs)$)/;
const sharedDevicePaths = new Set(["src/sessionCodec.ts", ".github/workflows/native.yml"]);
const configPath = "mobile/app.json";

function separateAppBranding(config) {
  const { name, icon, ios, android, ...expo } = config.expo;
  const { icon: iosIcon, ...iosSettings } = ios ?? {};
  const { icon: androidIcon, adaptiveIcon, ...androidSettings } = android ?? {};
  const { foregroundImage, backgroundImage, monochromeImage, backgroundColor, ...adaptiveSettings } = adaptiveIcon ?? {};
  const icons = new Set([icon, iosIcon, androidIcon, foregroundImage, backgroundImage, monochromeImage]
    .filter(path => typeof path === "string" && /^\.\/assets\/[\w-]+(?:\/[\w-]+)*\.(png|webp|jpe?g)$/.test(path))
    .map(path => "mobile/" + path.slice(2)));
  return { icons, settings: { ...config, expo: { ...expo, iosSettings, androidSettings, adaptiveSettings } } };
}

function cosmeticConfig(read) {
  try {
    const before = separateAppBranding(JSON.parse(read("before", configPath)));
    const after = separateAppBranding(JSON.parse(read("after", configPath)));
    return {
      configOnly: isDeepStrictEqual(before.settings, after.settings),
      icons: new Set([...before.icons, ...after.icons]),
    };
  } catch {
    // Missing or malformed snapshots must never be treated as cosmetic.
    return { configOnly: false, icons: new Set() };
  }
}

// Only these existing wordmark, backup label, and logo style expressions are
// cosmetic. Compare the rest of each screen verbatim to catch mixed changes.
function withoutScreenBranding(path, source) {
  const text = source.replace(/\r\n/g, "\n")
    .replace(/^import \{ (?:backupFilename, )?gameName \} from "\.\.\/\.\.\/src\/brand\.ts";\n/m, "");
  if (path === "mobile/src/App.tsx") {
    return text.replace(/(<Text style=\{base\.heading\}>)(?:[\p{L}\d ]+|\{gameName\.en\})(<\/Text>)/gu, "$1$2");
  }
  return text
    .replace(/(<Text accessibilityRole="header" style=\{styles\.logo\}>)(?:[\p{L}\d ]+(?:<Text style=\{styles\.logoAccent\}>[\p{L}\d ]+<\/Text>)?|\{gameName\[language\]\})(<\/Text>)/gu, "$1$2")
    .replace(/(new File\(Paths\.cache, )(?:"[\w-]+-save\.json"|backupFilename)(\))/g, "$1$2")
    .replace(/(dialogTitle: t\("Резервно копие", )"[\p{L}\d -]+ backup"(\))/gu, "$1$2")
    .replace(/(t\("Файлът не е съвместим запис на )[\p{L}\d -]+(\.", "This file isn’t a compatible )[\p{L}\d -]+( save\."\))/gu, "$1$2$3")
    .replace(/^  logo: \{ (?:flexShrink: \d+, )?fontSize: \d+, fontWeight: "\d+", letterSpacing: -?[\d.]+, color: color\.\w+, includeFontPadding: (?:true|false) \},$/m, "  logo: {},")
    .replace(/^  logoAccent: \{ color: color\.\w+ \},\n/m, "");
}

function isCosmeticScreen(path, read) {
  if (path !== "mobile/src/App.tsx" && path !== "mobile/src/Screens.tsx") return false;
  try {
    return withoutScreenBranding(path, read("before", path)) === withoutScreenBranding(path, read("after", path));
  } catch {
    return false;
  }
}

export function selectNativeChecks({ event, draft, platform, paths, read }) {
  let bundles = false;
  let android = false;
  let ios = false;

  if (event === "pull_request") {
    const branding = paths.some(path => path === configPath || path.startsWith("mobile/assets/"))
      ? cosmeticConfig(read)
      : { configOnly: false, icons: new Set() };
    for (const path of paths) {
      if ((path === configPath && branding.configOnly) || branding.icons.has(path) || isCosmeticScreen(path, read)) {
        bundles = true;
      } else if (iosOnly.test(path)) ios = true;
      else if (androidOnly.test(path)) android = true;
      else if (path.startsWith("mobile/") || sharedDevicePaths.has(path)) android = ios = true;
      else if (/^src\/.*\.ts$/.test(path) || path === "public/art/tryavna.webp") bundles = true;
    }
  } else if (event === "schedule") {
    android = ios = true;
  } else if (event === "workflow_dispatch" && ["both", "android", "ios"].includes(platform)) {
    android = platform !== "ios";
    ios = platform !== "android";
  } else {
    throw new Error("Unrecognized native check trigger or platform");
  }

  bundles ||= android || ios;
  if (event === "pull_request" && draft) android = ios = false;
  return { bundles, android, ios };
}

function run() {
  const [event, draft, platform] = process.argv.slice(2);
  const paths = event === "pull_request" ? readFileSync(0, "utf8").split("\0").filter(Boolean) : [];
  const { BASE, HEAD } = process.env;
  let mergeBase;
  const read = (side, path) => {
    mergeBase ??= execFileSync("git", ["merge-base", BASE, HEAD], { encoding: "utf8" }).trim();
    return execFileSync("git", ["show", (side === "before" ? mergeBase : HEAD) + ":" + path], { encoding: "utf8" });
  };
  const plan = selectNativeChecks({ event, draft: draft === "true", platform, paths, read });
  for (const [name, enabled] of Object.entries(plan)) console.log(name + "=" + enabled);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run();
