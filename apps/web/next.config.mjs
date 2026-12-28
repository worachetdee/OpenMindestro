import { createHash } from "node:crypto";
import { sourceFiles, digest, checkedFile } from "../../scripts/package.mjs";
import { BrowserDependencies } from "./scripts/browser-deps.mjs";
import { EntryIds } from "./scripts/entry-ids.mjs";
/** @type {import('next').NextConfig} */
export default {
  output: "export",
  // Rebuilding unchanged app code should not replace a complete offline cache.
  // Source archives have no Git history. Hash their actual build inputs.
  generateBuildId() {
    const build = createHash("sha256");
    for (const file of sourceFiles()) {
      if (
        (file.startsWith("apps/web/") && !file.startsWith("apps/web/notices/")) ||
        ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].includes(file)
      ) {
        build.update(file + "\0" + digest(checkedFile(file)) + "\n");
      }
    }
    return build.digest("hex").slice(0, 24);
  },
  devIndicators: false,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: { unoptimized: true },
  experimental: { cpus: 3 },
  webpack(config, { isServer }) {
    if (!isServer) config.plugins.push(new EntryIds(), new BrowserDependencies());
    return config;
  },
};
