// Fork-only overrides for the language-learning build ("Streamyfin Learn").
//
// Everything the fork changes in the Expo config lives here, so upstream's
// app.json and app.config.ts stay untouched except for one call, and merges
// from streamyfin/streamyfin keep conflicting on as little as possible.
//
// The build is installed with SideStore and signed with a free Apple ID, which
// cannot hold capabilities that need a paid team (push notifications, WiFi
// info, App Groups) and spends one of its 10 weekly App IDs per extension.
import type { ExpoConfig } from "expo/config";

// Provisional: the display name can change at any time; the bundle identifier
// should be settled before saved words exist, since changing it installs a new
// app with empty storage.
export const LEARN_APP_NAME = "Streamyfin Learn";
export const LEARN_BUNDLE_ID = "com.diegovicentegu.streamyfinlearn";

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

export const applyLearnFork = (config: ExpoConfig): ExpoConfig => {
  if (process.env.EXPO_TV === "1") return config;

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
