// Optional source setup only. This program is never imported by the local server,
// web app, service worker, build or dependency installation.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { link, lstat, mkdtemp, open, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";

const name = "SmolLM2-135M-Instruct-Q4_K_M.gguf";
const size = 105454432;
const digest = "2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d";
const revision = "09816acd5d99df7be770d85ea30822623dab342c";
const source = `https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/${revision}/${name}`;
const directory = fileURLToPath(new URL("../apps/web/", import.meta.url));
const destination = join(directory, name);

async function verify(path) {
  const info = await lstat(path);
  if (info.isFile() && info.size === size) {
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    if (hash.digest("hex") === digest) return;
  }
  throw Error("SmolLM2 file failed verification. Existing files are never replaced.");
}

async function download() {
  // Keep redirected requests anonymous. Do not print temporary download URLs.
  const signal = AbortSignal.timeout(600000);
  let url = new URL(source);
  for (let hops = 0; hops < 6; hops++) {
    if (url.protocol !== "https:" || url.username || url.password) throw Error("Invalid download URL.");
    const reply = await fetch(url, { signal, redirect: "manual", credentials: "omit" });
    if (reply.status === 200 && reply.body) return reply.body;
    await reply.body?.cancel();
    const location = reply.headers.get("location");
    if (reply.status < 300 || reply.status >= 400 || !location)
      throw Error("Model download failed (HTTP " + reply.status + ").");
    url = new URL(location, url);
  }
  throw Error("Too many download redirects.");
}

async function prepare(checkOnly) {
  try {
    await verify(destination);
    return;
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    if (checkOnly) throw Error("Run pnpm model first to download the optional test model.");
  }
  const temporary = await mkdtemp(join(directory, ".om-model-"));
  try {
    const part = join(temporary, name + ".part");
    console.log("Downloading SmolLM2 135M Instruct (105 MB) from Hugging Face.");
    const body = await download();
    const handle = await open(part, "wx", 0o600);
    let count = 0,
      nextUpdate = 10;
    await pipeline(
      body,
      async function* (bytes) {
        for await (const chunk of bytes) {
          count += chunk.byteLength;
          if (count > size) throw Error("Larger than expected. Discarding download.");
          if (count * 100 >= size * nextUpdate) {
            console.log(nextUpdate + "%");
            nextUpdate += 10;
          }
          yield chunk;
        }
      },
      handle.createWriteStream(),
    );
    await verify(part);
    // Same filesystem. Link fails atomically if another process won the race.
    await link(part, destination);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

try {
  if (process.argv.length > 3 || (process.argv[2] && process.argv[2] !== "--check"))
    throw Error("Usage: pnpm model [--check]");
  await prepare(process.argv[2] === "--check");
  console.log("Verified " + name + ". Open Settings → AI models and choose Use SmolLM2.");
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
