import { type ConfigPlugin, withEntitlementsPlist } from "expo/config-plugins";

// A free Apple ID cannot sign these; SideStore would strip or refuse them.
const PAID_TEAM_ENTITLEMENTS = [
  "aps-environment",
  "com.apple.developer.networking.wifi-info",
  "com.apple.security.application-groups",
  "com.apple.developer.associated-domains",
];

const withLearnEntitlements: ConfigPlugin = (config) =>
  withEntitlementsPlist(config, (config) => {
    for (const key of PAID_TEAM_ENTITLEMENTS) {
      delete config.modResults[key];
    }
    return config;
  });

export default withLearnEntitlements;
