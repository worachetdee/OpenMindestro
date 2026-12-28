// Enumerate third-party packages in emitted browser chunks. Keep the
// inventory outside the static export. No machine paths or source maps.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export class BrowserDependencies {
  apply(compiler) {
    compiler.hooks.afterEmit.tap("BrowserDependencies", (compilation) => {
      const found = new Map();
      const visit = (module) => {
        if (module.modules) for (const member of module.modules) visit(member);
        const resource = module.resource?.split("?")[0]?.replaceAll("\\", "/");
        if (!resource?.includes("/node_modules/")) return;
        const at = resource.lastIndexOf("/node_modules/") + "/node_modules/".length;
        const relative = resource.slice(at);
        const pkg = relative.match(/^(?:@[^/]+\/)?[^/]+/)?.[0];
        if (!pkg) return;
        const dir = resource.slice(0, at) + pkg;
        const filename = join(dir, "package.json");
        if (!existsSync(filename)) throw Error("Missing package metadata for " + pkg);
        const { name, version, license } = JSON.parse(readFileSync(filename, "utf8"));
        const compiled = relative.match(/^next\/dist\/compiled\/((?:@[^/]+\/)?[^/]+)/)?.[1];
        const id = name + "@" + version;
        if (!found.has(id)) found.set(id, { name, version, license, compiled: new Set() });
        if (compiled) found.get(id).compiled.add(compiled);
      };
      for (const chunk of compilation.chunks) {
        for (const module of compilation.chunkGraph.getChunkModulesIterable(chunk)) visit(module);
      }
      const inventory = Array.from(found.keys())
        .sort()
        .map((key) => {
          const { compiled, ...info } = found.get(key);
          return compiled.size ? { ...info, compiled: [...compiled].sort() } : info;
        });
      writeFileSync(
        join(process.cwd(), ".next", "client-packages.json"),
        JSON.stringify(inventory, null, 2) + "\n",
      );
    });
  }
}
