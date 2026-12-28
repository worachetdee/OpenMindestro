import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { root, manifest, digest, checkedFile, sourceFiles, buildFiles } from "./package.mjs";
import { offlineWorker } from "../apps/web/lib/offline/worker.mjs";
import { createHash } from "node:crypto";
import "./notices.mjs";
import "./icons.mjs";
import { inferenceFiles } from "../apps/web/scripts/local-inference.mjs";

const read = (file) => fs.readFileSync(checkedFile(file), "utf8");
const source = new Set(sourceFiles());
// Profile links are user-initiated navigations. Never add them to the network allowlist.
const creator = JSON.parse(read("apps/web/creator.json"));
assert.deepEqual(Object.keys(creator).sort(), ["byline", "profiles"]);
assert.deepEqual(Object.keys(creator.byline).sort(), ["en", "ja", "th", "zh", "zht"]);
for (const label of Object.values(creator.byline)) assert.match(label, /^[^:/]+ Worachet Deeyai$/u);
assert.deepEqual(creator.profiles, [
  { name: "LinkedIn", href: "https://www.linkedin.com/in/wdeeyai" },
  { name: "X", href: "https://x.com/worachet" },
  { name: "GitHub", href: "https://github.com/worachetdee" },
]);
const browser = buildFiles();
const { version, files, routes, hashes } = manifest();
const allowedRoutes = [
  "/",
  "/write",
  "/notes",
  "/tasks",
  "/goals",
  "/mind",
  "/chat",
  "/calendar",
  "/settings",
  "/trash",
  "/notifications",
  "/review",
  "/sparks",
  "/templates",
  "/search",
];
assert.deepEqual(routes, allowedRoutes);
assert.equal(new Set(files).size, files.length);
assert.match(version, /^[0-9a-f]{20}$/);

const reject = (file, content, regex, reason) =>
  assert.ok(!regex.test(content), reason + " in " + file);
const forbidden =
  /\b(?:electron|electron-builder|capacitor|tauri|react-native|better-sqlite3|supabase|stripe|oauth|sentry|posthog|mixpanel|amplitudejs|paywall|checkout|wechatpay|entitlements|anthropic|openai|ollama|huggingface|transformers\.js|onnxruntime|firebase|paddlejs|togetherai|langchain|resend|autoupdater)\b|cloudvault|syncRunner|deviceSync|IPC(?:Main|Renderer)|preloadBridge|marketing-site|billingPortal|customerPortal|stripejs|remoteProvider|[a-z0-9-]*mindestro\.(?:com|app|io|ai|co|dev)\b/i;
const bannedUI =
  /\b(?:login|log in|sign in|sign up|billing|upgrade plan|free trial|token balance|payment plan|delete account|API key|remote model|virtual currency|join the waitlist|pro plan|paid plan)\b|ログイン|アカウント|クラウド同期|アップグレード|クラウド保存|サブスクリプション|เข้าสู่ระบบ|บัญชีผู้ใช้|อัปเกรด|云同步|雲端同步|登录|登入|注册账号|帳戶|升级套餐|升級方案/i;
const secret =
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:^|\W)(?:gh[ps]_[a-zA-Z0-9]{26,}|(?:sk-(?:(?:ant|live|proj)-)?|xai-)[a-zA-Z0-9_-]{18,}|AKIA[A-Z0-9]{16})|\/Users\/[^/]+\/|\/private\/var\/|(?:file:|link:|workspace:)\.\.\//;
const privateStorage = /\bmindestro[.:/-](?!(?:backup|vault)\b)|\b(?:Ekkamai|alpha-accepted)\b/i;
const network =
  /\b(?:WebSocket|sendBeacon|EventSource|XMLHttpRequest|RTCPeerConnection|importScripts\(["']https?:|navigator\.share)\b/;
const providerHandler = "apps/web/providers.cjs";
const providerClient = "apps/web/lib/providers.ts";
const providerOrigins = [
  "https://api.anthropic.com",
  "https://api.openai.com",
  "https://api.deepseek.com",
  "https://api.grok.com",
];
const providerText = [
  providerClient,
  providerHandler,
  "apps/web/lib/settings-registry.ts",
  "apps/web/components/settings/ApiProviderSettings.tsx",
  "apps/web/locales/providers.ts",
  "apps/web/locales/local.ts",
];
function inspect(file, text, { generated = false } = {}) {
  const labels =
    generated || providerText.includes(file) ? text.replace(/\b(?:anthropic|openai)\b/gi, "") : text;
  reject(file, labels, forbidden, "Excluded dependency or service");
  reject(file, text, secret, "Private data or non-portable path");
  reject(file, text, privateStorage, "Unreviewed storage key, branding or asset");
  if (generated) {
    reject(
      file,
      text,
      /https?:\/\/api\.(?:anthropic|openai|grok|deepseek|x)\./i,
      "Browser provider URL",
    );
    return;
  }
  reject(
    file,
    providerText.includes(file) ? text.replace(/\bAPI keys?\b/gi, "") : text,
    bannedUI,
    "Removed UI text",
  );
  reject(file, text, network, "Unexpected external communication");
  if (file !== "apps/web/components/ui/FormField.tsx") {
    reject(
      file,
      text,
      /<(?:select|datalist)\b|\bcreateElement\(\s*["'](?:select|datalist)["']/,
      "Use SelectControl or SuggestionField from ui/FormField",
    );
  }
  if (file === providerClient || file === providerHandler) {
    assert.equal((text.match(/\bfetch\s*\(/g) ?? []).length, 1);
    assert.ok(text.includes('redirect: "error"') && text.includes('credentials: "omit"'));
    if (file === providerClient) {
      assert.ok(text.includes('fetch("/api/ai",') && text.includes('mode: "same-origin"'));
      reject(file, text, /localStorage|sessionStorage|indexedDB|console\./, "Key storage or logging");
    } else {
      assert.ok(text.includes("fetch(base + path,") && text.includes("headers.origin !== origin"));
      reject(file, text, /console\.|node:fs|node:net|node:http/, "Unexpected server capability");
      assert.deepEqual(
        [...text.matchAll(/https?:\/\/[a-z\d.-]+/gi)].map(([url]) => url).sort(),
        providerOrigins.slice().sort(),
      );
    }
  } else if (file === "apps/web/lib/local-model.ts") {
    assert.equal((text.match(/\bfetch\s*\(/g) ?? []).length, 2);
    assert.equal((text.match(/\bfetch\(starterPath,/g) ?? []).length, 2);
    assert.match(text, /const starterPath\s*=\s*"\/local-ai\/starter\.gguf";/);
  } else if (file !== "apps/web/lib/offline/worker.mjs")
    reject(file, text, /\bfetch\s*\(/, "Unexpected networking");
  reject(file, text, /\b(?:process\.env|NEXT_PUBLIC_|import\.meta\.env)\b/, "Runtime configuration");
  for (const [address] of text.matchAll(/https?:\/\/[a-z\d.-]+(?::\d+)?/gi)) {
    assert.ok(
      ["http://www.w3.org", "http://127.0.0.1:47183"].includes(address) ||
        (file === providerHandler && providerOrigins.includes(address)),
      "Unexpected application origin in " + file,
    );
  }
  for (const [endpoint] of text.matchAll(/\/api\/[a-z0-9_-]+/gi))
    assert.ok(
      ["/api/health", "/api/offline"].includes(endpoint) ||
        (endpoint === "/api/ai" && [providerClient, "apps/web/server.cjs"].includes(file)),
      "Unexpected endpoint in " + file,
    );
}
let application = 0;
for (const file of source) {
  const absolute = checkedFile(file);
  const format = path.extname(file);
  if (format === ".woff2") {
    assert.equal(fs.readFileSync(absolute).subarray(0, 4).toString(), "wOF2");
    assert.ok(source.has(path.dirname(file) + "/OFL.txt"), "Missing font notice");
    continue;
  }
  const contents = read(file);
  reject(file, contents, secret, "Private data or non-portable path");
  if (
    (/^apps\/web\/(app|components|locales|lib|fonts|public)\//.test(file) && format !== ".txt") ||
    file === "apps/web/server.cjs" ||
    file === providerHandler
  ) {
    inspect(file, contents);
    application++;
  }
  if (/(?:package\.json|pnpm-workspace\.yaml|pnpm-lock\.yaml|\.config\.mjs)$/.test(file))
    reject(file, contents, forbidden, "Excluded project dependency");
}
const lock = read("pnpm-lock.yaml");
reject(
  "pnpm-lock.yaml",
  lock,
  /tarball:|git\+|https?:\/\/|\bfile:|\blink:\.\./,
  "Non-registry dependency",
);
const resolutions = lock.match(/^\s+resolution: .*$/gm) ?? [];
assert.ok(
  resolutions.length > 0 && resolutions.every((line) => line.includes("integrity: sha512-")),
  "Expected integrity hashes for every locked package",
);
assert.deepEqual(
  fs.readdirSync(path.join(root, "apps")).filter((name) => !name.startsWith(".")),
  ["web"],
);
const installed = fs.readdirSync(path.join(root, "node_modules/.pnpm"));
reject("installed dependencies", installed.join("\n"), forbidden, "Unexpected installed dependency");
assert.ok(!source.has("apps/web/public/sqlite3/sqlite3.wasm"));
const html = read("apps/web/out/index.html");
const inline = Array.from(
  html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),
  (match) => match[1],
).filter(Boolean);
assert.ok(inline.length > 0);
assert.deepEqual(
  inline.map((script) => "'sha256-" + createHash("sha256").update(script).digest("base64") + "'"),
  hashes,
);
assert.ok(html.includes("<title>OpenMindestro</title>"));
reject("index.html", html, /(?:src|href)="(?:[a-z]+:)?\/\//i, "External resource");
const contents = files.map((asset) => [asset, digest(checkedFile("apps/web/out" + asset))]);
const versionCheck = createHash("sha256")
  .update(JSON.stringify({ entries: contents, routes, worker: String(offlineWorker) }))
  .digest("hex")
  .slice(0, 20);
assert.equal(version, versionCheck);
const sw = read("apps/web/out/sw.js");
assert.equal(
  sw,
  "(" + String(offlineWorker) + ")(" + JSON.stringify({ entries: contents, routes, version }) + ");",
);
const wasm = files.filter((f) => f.endsWith(".wasm"));
assert.deepEqual(wasm, ["/local-ai/compat.wasm", "/local-ai/wllama.wasm", "/sqlite3/sqlite3.wasm"]);
const runtime = inferenceFiles();
assert.deepEqual(
  files.filter((f) => f.startsWith("/local-ai/")),
  Object.keys(runtime)
    .sort()
    .map((n) => "/local-ai/" + n),
);
for (const [name, bytes] of Object.entries(runtime))
  assert.ok(
    fs.readFileSync(checkedFile("apps/web/out/local-ai/" + name)).equals(Buffer.from(bytes)),
    "Unexpected AI runtime content",
  );
for (const [name, file] of browser) {
  checkedFile(file);
  if (name.startsWith("out/")) {
    assert.match(name, /\.(?:html|json|js|css|woff2|wasm)$/);
    if (!/\.(?:woff2|wasm)$/.test(name)) inspect(file, read(file), { generated: true });
  }
}
let checked = 0;
for (const base of ["apps/web/out", "apps/web/.next/server"]) {
  for (const relative of fs.readdirSync(path.join(root, base), { recursive: true })) {
    const file = base + "/" + relative;
    if (!/\.(?:js|mjs|json|html|txt|css)$/.test(file)) continue;
    // Next keys its font and module indexes by the local build root.
    // Only the disposable server intermediate may contain that exact prefix.
    const text = read(file);
    inspect(file, base.endsWith("/.next/server") ? text.replaceAll(root, "<root>/") : text, {
      generated: true,
    });
    checked++;
  }
}
console.log(
  "PASS",
  application,
  "app files,",
  resolutions.length,
  "registry integrity entries,",
  checked,
  "generated files,",
  files.length,
  "offline assets, SQLite, local inference WASM and optional API-key boundary",
);
console.log("PASS source, web package and service worker allowlists", version);
