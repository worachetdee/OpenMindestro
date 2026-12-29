// Each instance serves a single loopback origin for its entire lifetime.
const providerRequest = require("./providers.cjs");
const http = require("node:http");
const { createHash } = require("node:crypto");
// Optional, known public weights beside the server. Never serve a user
// folder, the user's selected files or paths supplied by a request.
const starter = "SmolLM2-135M-Instruct-Q4_K_M.gguf";
const starterHash = "2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d";
function readStarter(head) {
  const path = join(__dirname, starter);
  try {
    const info = fs.lstatSync(path);
    if (!info.isFile() || info.size !== 105454432) return null;
    if (head) return true;
    const bytes = fs.readFileSync(path, { flag: fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW });
    return createHash("sha256").update(bytes).digest("hex") === starterHash ? bytes : null;
  } catch {
    return null;
  }
}
const fs = require("node:fs");
const { join, extname } = require("node:path");
const host = "127.0.0.1";
const dir = join(__dirname, "out");
const type = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".png": "image/png",
};
function serve({ preferredPort = 47183, allowFallback = false } = {}) {
  if (!Number.isInteger(preferredPort) || preferredPort < 1024 || preferredPort > 65535)
    throw new RangeError("Invalid loopback port");
  let authority, origin;
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(join(dir, "offline.json"), "utf8"));
  } catch {
    console.error("Build OpenMindestro with pnpm build first.");
    process.exitCode = 1;
    return;
  }
  const { version, files, hashes, routes } = manifest;
  const allow = new Set([...files, "/offline.json", "/sw.js"]);
  const policy =
    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' " +
    hashes.join(" ") +
    "; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src blob: data:; media-src blob:; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'; manifest-src 'self'";
  const server = http.createServer((req, res) => {
    const end = (code, value = "", mime = "text/plain; charset=utf-8") => {
      res.writeHead(code, { "Content-Type": mime });
      res.end(value);
    };
    res.setHeader("Content-Security-Policy", policy);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", req.url === "/api/ai" ? "no-store" : "no-cache");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    if (
      !authority ||
      req.headers.host !== authority ||
      (req.headers.origin !== undefined && req.headers.origin !== origin)
    )
      return end(403);
    if (req.url === "/api/ai") return void providerRequest(req, res, origin);
    if (
      !["GET", "HEAD"].includes(req.method) ||
      req.headers["transfer-encoding"] ||
      Number(req.headers["content-length"])
    )
      return end(405);
    if (!req.url.startsWith("/") || req.url.startsWith("//")) return end(400);
    const path = req.url.split("?")[0];
    if (path === "/api/health" || path === "/api/offline")
      return end(200, JSON.stringify({ version }), "application/json");
    if (path === "/local-ai/starter.gguf") {
      const bytes = readStarter(req.method === "HEAD");
      res.setHeader("Cache-Control", "no-store");
      if (!bytes) return end(204);
      return end(200, bytes === true ? "" : bytes, "application/octet-stream");
    }
    if (path === "/favicon.ico") return end(204);
    const file =
      routes.includes(path) || /^\/(?:write|notes|settings)\/[a-zA-Z0-9_-]+$/.test(path)
        ? "/index.html"
        : path;
    if (!allow.has(file)) {
      if (req.headers["sec-fetch-mode"] === "navigate" && !path.startsWith("/api/")) {
        res.writeHead(302, { Location: "/" });
        res.end();
        return;
      }
      return end(404);
    }
    const stream = fs.createReadStream(join(dir, file));
    stream.once("error", () => (res.headersSent ? res.destroy() : end(404)));
    res.setHeader("Content-Type", type[extname(file)] || "application/octet-stream");
    stream.pipe(res);
  });
  function failed(err) {
    console.error(
      err.code === "EADDRINUSE"
        ? `http://${host}:${preferredPort} is already in use.`
        : err.message,
    );
    process.exitCode = 1;
  }
  server.once("listening", () => {
    authority = host + ":" + server.address().port;
    origin = "http://" + authority;
    console.log(
      `OpenMindestro is ready at ${origin}\nOpen this address in your browser. Press Ctrl+C here to stop.`,
    );
  });
  server.once("error", (err) => {
    if (!allowFallback || authority || err.code !== "EADDRINUSE") return failed(err);
    // Let the OS choose and bind in one step. Never connect to the occupant.
    server.once("error", failed);
    server.listen(0, host);
  });
  server.listen(preferredPort, host);
}
module.exports = serve;
if (require.main === module) serve();
