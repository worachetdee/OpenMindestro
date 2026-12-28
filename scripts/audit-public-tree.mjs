#!/usr/bin/env node

import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join, relative, resolve, sep } from "node:path";

import { fileURLToPath } from "node:url";

const FORBIDDEN_NAMES = [
  "HANDOVER.md",
  "BRIEF.md",
  "ENGINEERING.md",
  "HANDOFF.md",
  "STATUS.md",
  "DECISIONS.md",
  "CHANGELOG.md",
];

const FORBIDDEN_TEXT = [
  "NEXT_PUBLIC_SUPABASE_",
  "@supabase/supabase-js",
  "api.anthropic.com",
  "api.openai.com",
  "api.x.ai",
  "api.grok.com",
  "api.deepseek.com",
  "mindestro://auth",
  "window.mindnoteDesktop",
];

// Only the loopback handler may contain these exact, fixed API roots.
const providerRoots = [
  "https://api.openai.com/v1",
  "https://api.anthropic.com/v1",
  "https://api.grok.com/v1",
  "https://api.deepseek.com",
];

const BINARY_EXTENSIONS = new Set([
  ".avif",
  ".gif",
  ".ico",
  ".icns",
  ".jpeg",
  ".jpg",
  ".pdf",
  ".png",
  ".sqlite",
  ".wasm",
  ".webp",
  ".woff",
  ".woff2",
  ".zip",
]);

function slash(path) {
  return path.split(sep).join("/");
}

function deniedPath(rel) {
  const normalized = slash(rel);
  const parts = normalized.split("/");
  if (
    /\.(?:gguf|part|pem|p8|keystore|pfx|p12|key|(?:sqlite3?|db)(?:-(?:wal|shm|journal))?|om-backup|zip|dmg)$/i.test(
      rel,
    )
  )
    return "private data or excluded binary";
  if (
    /^(?:apps\/(?!web(?:\/|$))|apps\/web\/(?:out|public\/sqlite3)(?:\/|$)|mcp(?:\/|$)|evidence(?:\/|$)|delivery(?:\/|$))/.test(
      normalized,
    )
  )
    return "outside the public web source";
  if (FORBIDDEN_NAMES.includes(basename(normalized))) return "forbidden filename";
  if (parts.some((part) => part.startsWith(".env") || part === ".npmrc")) return "environment file";
  if (parts.some((part) => [".git", ".vercel", "node_modules", "certificates"].includes(part))) {
    return "private or generated directory";
  }
  if (parts.some((part) => part.startsWith(".next"))) return "build output";
  if (normalized === "_brief" || normalized.startsWith("_brief/")) return "private brief";
  return null;
}

// Preserve upstream contact information in third-party copyright notices.
function normalizedNotice(rel) {
  return /^apps\/web\/(?:notices\/[\w.-]+\.txt|fonts\/[\w-]+\/OFL\.txt)$/.test(slash(rel));
}

async function walk(root, current = root, findings = []) {
  for (const entry of await readdir(current, { withFileTypes: true })) {
    const absolute = join(current, entry.name);
    const rel = relative(root, absolute);
    if (rel === ".git" || rel.startsWith(`.git${sep}`)) continue;
    const denial = entry.isSymbolicLink() ? "symbolic link" : deniedPath(rel);
    if (denial) {
      findings.push(`${slash(rel)}: ${denial}`);
      if (entry.isDirectory()) continue;
    }
    if (entry.isDirectory()) {
      await walk(root, absolute, findings);
      continue;
    }
    if (!entry.isFile() || BINARY_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;
    const content = await readFile(absolute, "utf8");
    if (/github\.com[/:][\w.-]+\/mindnote(?:\b|$)/i.test(content))
      findings.push(slash(rel) + ": private repository reference");
    if (!normalizedNotice(rel) && /[\w.+-]+@gmail\.com\b/i.test(content))
      findings.push(slash(rel) + ": personal contact");
    if (
      /(?:\b(?:sk-(?:(?:ant|proj|live)-)?|xai-)[a-z0-9_-]{18,}|gh[oprsu]_[a-z0-9]{26,}|github_pat_[a-z0-9_]{22,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\/Users\/[^/]+\/)/i.test(
        content,
      )
    )
      findings.push(slash(rel) + ": secret or machine path");
    // The two scanners contain the literal strings they reject. Their own
    // text still goes through the private data checks above.
    if (["scripts/audit-public-tree.mjs", "scripts/audit.mjs"].includes(slash(rel))) continue;
    const checked =
      slash(rel) === "apps/web/providers.cjs"
        ? providerRoots.reduce((text, root) => text.replace(JSON.stringify(root), '""'), content)
        : content;
    for (const needle of FORBIDDEN_TEXT) {
      if (checked.includes(needle))
        findings.push(`${slash(rel)}: forbidden text ${JSON.stringify(needle)}`);
    }
  }
  return findings;
}

export async function auditPublicTree(root) {
  return walk(resolve(root));
}

async function selfTest() {
  const root = await mkdtemp(join(tmpdir(), "openmindestro-audit-"));
  try {
    await mkdir(join(root, "apps", "web", "lib"), { recursive: true });
    await writeFile(join(root, "apps", "web", "lib", "safe.ts"), "export const local = true;\n");
    let findings = await auditPublicTree(root);
    if (findings.length) throw new Error(`safe fixture failed:\n${findings.join("\n")}`);

    await writeFile(
      join(root, "apps", "web", "lib", "leak.ts"),
      'export const endpoint = "api.openai.com";\n',
    );
    findings = await auditPublicTree(root);
    if (!findings.some((line) => line.includes("api.openai.com"))) {
      throw new Error("endpoint fixture was not rejected");
    }

    const handler = join(root, "apps", "web", "providers.cjs");
    await writeFile(handler, JSON.stringify(providerRoots));
    if ((await auditPublicTree(root)).some((line) => line.includes("providers.cjs")))
      throw Error("expected provider roots were rejected");
    await writeFile(handler, '"https://api.openai.com/unapproved"');
    await writeFile(join(root, "apps", "web", "lib", "example.ts"), "sk-" + "example".repeat(5));
    findings = await auditPublicTree(root);
    if (
      !findings.some((line) => line.includes("providers.cjs")) ||
      !findings.some((line) => line.includes("example.ts"))
    )
      throw Error("provider data guards failed");
    await writeFile(join(root, "apps", "web", "model.gguf"), "fake");
    await writeFile(join(root, "apps", "web", "lib", "contact.ts"), "synthetic" + "@gmail.com");
    findings = await auditPublicTree(root);
    if (
      !findings.some((line) => line.includes("model.gguf")) ||
      !findings.some((line) => line.includes("personal contact"))
    )
      throw Error("public data guards failed");
    await writeFile(join(root, ".env.local"), "SECRET=test\n");
    findings = await auditPublicTree(root);
    if (!findings.some((line) => line.includes(".env.local"))) {
      throw new Error("environment fixture was not rejected");
    }
    await mkdir(join(root, "scripts"));
    await mkdir(join(root, ".github", "workflows"), { recursive: true });
    const extra = ["README.md", ".github/workflows/check.yml", "scripts/example.mjs", "other.txt"];
    for (const file of extra) await writeFile(join(root, file), "sk-" + "example".repeat(5));
    const local = [".npmrc", "notes.sqlite3-wal", "workspace.om-backup"];
    for (const file of local) await writeFile(join(root, file), "fixture");
    findings = await auditPublicTree(root);
    for (const file of [...extra, ...local]) {
      if (!findings.some((line) => line.startsWith(file + ":")))
        throw Error("public data fixture was not rejected in " + file);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  console.log("public-tree audit self-test passed");
}

async function main() {
  const arg = process.argv[2] ?? ".";
  if (arg === "--self-test") return selfTest();
  const root = resolve(arg);
  const findings = await auditPublicTree(root);
  if (findings.length) {
    console.error(`OpenMindestro public-tree audit failed (${findings.length}):`);
    for (const finding of findings) console.error(`- ${finding}`);
    process.exitCode = 1;
    return;
  }
  console.log(`OpenMindestro public-tree audit passed: ${root}`);
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
