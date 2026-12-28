import { createHash } from "node:crypto";
import { root } from "../../../scripts/package.mjs";

// Next builds virtual client entries whose query strings include the encoded
// absolute checkout path. Webpack's normal relative IDs do not cover those
// query values. Assign only those entries a stable ID before chunk hashing.
export class EntryIds {
  apply(compiler) {
    const encoded = encodeURIComponent(root);
    compiler.hooks.compilation.tap("EntryIds", (compilation) => {
      compilation.hooks.beforeModuleIds.tap("EntryIds", (modules) => {
        const graph = compilation.chunkGraph;
        for (const mod of modules) {
          const name = mod.identifier();
          if (!name.includes(encoded) || graph.getModuleId(mod) != null) continue;
          const relative = name.replaceAll(encoded, "./").replaceAll(root, "./");
          const id = createHash("sha256").update(relative).digest("hex").slice(0, 16);
          graph.setModuleId(mod, "entry_" + id);
        }
      });
    });
  }
}
