// Fork-only overrides for the language-learning build (Lingoflix).
//
// Everything the fork changes in the Expo config lives here, so upstream's
// app.json and app.config.ts stay untouched except for one call, and merges
// from streamyfin/streamyfin keep conflicting on as little as possible.
//
// The build is installed with SideStore and signed with a free Apple ID, which
// cannot hold capabilities that need a paid team (push notifications, WiFi
// info, App Groups) and spends one of its 10 weekly App IDs per extension.
import type { ExpoConfig } from "expo/config";

// Settled on 2026-12-17. The display name can change at any time; the bundle identifier
// should be settled before saved words exist, since changing it installs a new
// app with empty storage.
export const LEARN_APP_NAME = "Lingoflix";
export const LEARN_BUNDLE_ID = "com.diegovicentegu.lingoflix";

// Plugins that add an app extension or a paid-team capability.
const REMOVED_PLUGINS = new Set([
  "./plugins/withDownloadLiveActivity.ts", // Live Activity widget extension + App Group
  "expo-notifications", // aps-environment (push)
]);

const pluginName = (plugin: unknown): string | undefined =>
  typeof plugin === "string"
    ? plugin
    : Array.isArray(plugin) && typeof plugin[0] === "string"
      ? plugin[0]
      : undefined;

// Android TV build (learn-android-tv.yml): its own package, so it installs
// beside the official Streamyfin, and a version that grows with each CI run,
// read from LEARN_TV_BUILD. Apple TV builds go through here too and are left
// alone: only android is touched.
const applyLearnForkTV = (config: ExpoConfig): ExpoConfig => {
  const build = Number(process.env.LEARN_TV_BUILD);
  config.name = LEARN_APP_NAME;
  // Upstream's google-services.json (push via FCM) only knows upstream's
  // package, and the Google Services plugin then fails the build. A TV gets
  // no push notifications, so the fork builds without it.
  const { googleServicesFile: _fcm, ...android } = config.android ?? {};
  config.android = {
    ...android,
    package: LEARN_BUNDLE_ID,
    ...(Number.isInteger(build) && build > 0 ? { versionCode: build } : {}),
  };
  if (Number.isInteger(build) && build > 0) {
    config.version = config.version?.replace(/\.\d+$/, `.${build}`);
  }
  // The launcher banner says Lingoflix, not Streamyfin.
  config.plugins = (config.plugins ?? []).map((plugin) =>
    Array.isArray(plugin) && plugin[0] === "@react-native-tvos/config-tv"
      ? [
          plugin[0],
          { ...plugin[1], androidTVBanner: "./learn/assets/tv-banner.png" },
        ]
      : plugin,
  );
  return config;
};

export const applyLearnFork = (config: ExpoConfig): ExpoConfig => {
  if (process.env.EXPO_TV === "1") return applyLearnForkTV(config);

  config.name = LEARN_APP_NAME;
  config.plugins = (config.plugins ?? []).filter(
    (plugin) => !REMOVED_PLUGINS.has(pluginName(plugin) ?? ""),
  );

  const { appleTeamId: _team, entitlements = {}, ...ios } = config.ios ?? {};
  const {
    "com.apple.developer.networking.wifi-info": _wifi,
    ...keptEntitlements
  } = entitlements;
  config.ios = {
    ...ios,
    bundleIdentifier: LEARN_BUNDLE_ID,
    entitlements: keptEntitlements,
  };

  // Last, so it sees what every other plugin (and Expo's defaults) wrote.
  config.plugins.push("./learn/config/withLearnEntitlements.ts");
  return config;
};
