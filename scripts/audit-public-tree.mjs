#!/usr/bin/env node

import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { basename, extname, join, relative, resolve, sep } from "node:path";

const FORBIDDEN_PARTS = [
  ".env",
  ".vercel",
  ".next",
  "node_modules",
  "certificates",
  "apps/desktop",
  "_brief",
];

const FORBIDDEN_NAMES = [
  "HANDOVER.md",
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
  "api.deepseek.com",
  "mindestro://auth",
  "window.mindnoteDesktop",
  "github.com/worachetdee/mindnote",
  "worachet.dee@gmail.com",
];

const BINARY_EXTENSIONS = new Set([
  ".avif", ".gif", ".ico", ".icns", ".jpeg", ".jpg", ".pdf", ".png",
  ".sqlite", ".wasm", ".webp", ".woff", ".woff2", ".zip",
]);

const CONTENT_ROOTS = ["apps", "mcp", "tests"];
const ROOT_CONTENT_FILES = new Set([
  "package.json",
  "package-lock.json",
  "server.js",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "turbo.json",
]);

function slash(path) {
  return path.split(sep).join("/");
}

function deniedPath(rel) {
  const normalized = slash(rel);
  const parts = normalized.split("/");
  if (FORBIDDEN_NAMES.includes(basename(normalized))) return "forbidden filename";
  if (parts.some((part) => part.startsWith(".env"))) return "environment file";
  if (parts.some((part) => [".git", ".vercel", "node_modules", "certificates"].includes(part))) {
    return "private or generated directory";
  }
  if (parts.some((part) => part.startsWith(".next"))) return "build output";
  if (normalized === "apps/desktop" || normalized.startsWith("apps/desktop/")) {
    return "desktop source";
  }
  if (normalized === "_brief" || normalized.startsWith("_brief/")) return "private brief";
  return null;
}

function scanContent(rel) {
  const normalized = slash(rel);
  return ROOT_CONTENT_FILES.has(normalized) || CONTENT_ROOTS.some(
    (root) => normalized === root || normalized.startsWith(`${root}/`),
  );
}

async function walk(root, current = root, findings = []) {
  for (const entry of await readdir(current, { withFileTypes: true })) {
    const absolute = join(current, entry.name);
    const rel = relative(root, absolute);
    if (rel === ".git" || rel.startsWith(`.git${sep}`)) continue;
    // Ignore local test dependencies only in a checkout where Git confirms
    // that none are tracked. The audit still rejects them in an export.
    if (rel === "node_modules" && entry.isDirectory()) {
      try {
        const tracked = execFileSync("git", ["ls-files", "--", "node_modules"], { cwd: root, stdio: "pipe" });
        if (!tracked.length) continue;
      } catch { /* no Git metadata, apply the normal denylist */ }
    }
    const denial = deniedPath(rel);
    if (denial) {
      findings.push(`${slash(rel)}: ${denial}`);
      if (entry.isDirectory()) continue;
    }
    if (entry.isDirectory()) {
      await walk(root, absolute, findings);
      continue;
    }
    if (!entry.isFile() || !scanContent(rel) || BINARY_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      continue;
    }
    const content = await readFile(absolute, "utf8").catch(() => null);
    if (content === null) continue;
    for (const needle of FORBIDDEN_TEXT) {
      if (content.includes(needle)) findings.push(`${slash(rel)}: forbidden text ${JSON.stringify(needle)}`);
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

    await writeFile(join(root, ".env.local"), "SECRET=test\n");
    findings = await auditPublicTree(root);
    if (!findings.some((line) => line.includes(".env.local"))) {
      throw new Error("environment fixture was not rejected");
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

