// Writes a SideStore/AltStore source (apps.json format, v2) describing the IPA
// the learn-ios workflow just built, so SideStore can install and update it.
//
// Usage: bun learn/ci/make-sidestore-source.ts <app.ipa> <out.json>
import { execFileSync } from "node:child_process";
import { statSync, writeFileSync } from "node:fs";
// Parses XML and binary plists; already a devDependency of the project.
import plist from "simple-plist";

const [ipaPath, outPath] = process.argv.slice(2);
if (!ipaPath || !outPath) {
  console.error("usage: make-sidestore-source.ts <app.ipa> <out.json>");
  process.exit(1);
}

const entries = execFileSync("unzip", ["-Z1", ipaPath]).toString().split("\n");
const infoEntry = entries.find((e) =>
  /^Payload\/[^/]+\.app\/Info\.plist$/.test(e),
);
if (!infoEntry) throw new Error("No Payload/*.app/Info.plist in the IPA");
const info = plist.parse(
  execFileSync("unzip", ["-p", ipaPath, infoEntry], {
    maxBuffer: 16 * 1024 * 1024,
  }),
) as Record<string, unknown>;

const repo = process.env.GITHUB_REPOSITORY ?? "DiegoVicenteGu/streamyfin";
const sha = (process.env.GITHUB_SHA ?? "").slice(0, 7);
const runNumber = process.env.GITHUB_RUN_NUMBER ?? "0";
const bundleIdentifier = String(info.CFBundleIdentifier);
const version = String(info.CFBundleShortVersionString);
const buildVersion = String(info.CFBundleVersion);
const name = String(info.CFBundleDisplayName ?? info.CFBundleName);
const base = `https://github.com/${repo}/releases/download/app`;

const source = {
  name: "Lingoflix (fork personal)",
  // Fixed: AltStore keys the added source on it, and the app's bundle id
  // changed once (Streamyfin Learn → Lingoflix) under the same source URL.
  identifier: "com.diegovicentegu.streamyfinlearn.source",
  subtitle: "Build personal de Streamyfin con subtítulos para aprender idiomas",
  website: `https://github.com/${repo}`,
  apps: [
    {
      name,
      bundleIdentifier,
      developerName: "Fork personal de Streamyfin (MPL-2.0)",
      subtitle: "Jellyfin + subtítulos interactivos",
      localizedDescription:
        "Fork personal de Streamyfin (https://github.com/streamyfin/streamyfin) con subtítulos interactivos para aprender inglés.",
      iconURL: `https://raw.githubusercontent.com/${repo}/learn/assets/images/icon.png`,
      tintColor: "9333EA",
      category: "entertainment",
      versions: [
        {
          version,
          buildVersion,
          date: new Date().toISOString(),
          localizedDescription: `Build #${runNumber} (commit ${sha})`,
          downloadURL: `${base}/StreamyfinLearn.ipa`,
          size: statSync(ipaPath).size,
          minOSVersion: String(info.MinimumOSVersion ?? "16.4"),
        },
      ],
      appPermissions: { entitlements: [], privacy: {} },
    },
  ],
  news: [],
};

writeFileSync(outPath, `${JSON.stringify(source, null, 2)}\n`);
console.log(
  `SideStore source: ${bundleIdentifier} ${version} (${buildVersion}) -> ${outPath}`,
);
