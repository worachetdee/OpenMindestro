// Only the explicit API-key controls call this module. The browser's network
// policy stays self-only. No saved credentials, user-supplied URLs or redirects.
const endpoints = new Map([
  ["openai", "https://api.openai.com/v1"],
  ["anthropic", "https://api.anthropic.com/v1"],
  ["grok", "https://api.grok.com/v1"],
  ["deepseek", "https://api.deepseek.com"],
]);
const modelId = (id) => typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/.test(id);
const maxRequest = 256 * 1024;

async function readJSON(stream, limit) {
  const chunks = [];
  for await (const bytes of stream) {
    limit -= bytes.length;
    if (limit < 0) throw Error("Too large");
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function valid(data) {
  if (!data || typeof data !== "object" || !endpoints.has(data.provider)) return false;
  if (typeof data.key !== "string" || !/^[\x21-\x7e]{1,2048}$/.test(data.key)) return false;
  if (
    !Object.keys(data).every((field) => ["provider", "action", "key", "model", "input"].includes(field))
  )
    return false;
  if (data.action === "models") return data.input === undefined && data.model === undefined;
  if (!modelId(data.model) || data.model === data.key) return false;
  if (data.action === "test") return data.input === undefined;
  return (
    data.action === "chat" &&
    typeof data.input === "string" &&
    data.input.length <= 32000 &&
    data.input.trim().length > 0
  );
}

function failure(status) {
  if (status === 401 || status === 403) return "denied";
  if (status === 429 || status === 402) return "limit";
  if (status === 400 || status === 404 || status === 422) return "request";
  return "offline";
}

async function ask({ provider, key, model, action, input }, signal) {
  const base = endpoints.get(provider);
  const claude = provider === "anthropic";
  const list = action === "models";
  const test = action === "test";
  const headers = claude
    ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
    : { Authorization: "Bearer " + key };
  const path = list ? "/models" : claude ? "/messages" : "/chat/completions";
  const budget = provider === "openai" || provider === "grok" ? "max_completion_tokens" : "max_tokens";
  const body = list
    ? undefined
    : JSON.stringify({
        model,
        messages: [{ role: "user", content: test ? "Reply only with OK." : input }],
        [budget]: test ? 512 : 4096,
        ...(provider === "openai" ? { store: false } : {}),
      });
  if (!list) headers["Content-Type"] = "application/json";
  const reply = await fetch(base + path, {
    method: list ? "GET" : "POST",
    headers,
    body,
    signal,
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
  if (!reply.ok) {
    await reply.body?.cancel();
    return { error: failure(reply.status) };
  }
  const result = await readJSON(reply.body, 2 * 1024 * 1024);
  // Never forward a remote error body, headers or a reflected credential.
  if (!result || result.error || JSON.stringify(result).includes(key)) return { error: "invalidReply" };
  if (list) {
    if (!Array.isArray(result.data)) return { error: "invalidReply" };
    const ids = result.data
      .map((item) => item?.id)
      .filter(modelId)
      .filter(
        (name) =>
          !/(?:audio|image|video|vision-preview|realtime|embedding|moderation|transcrib|whisper|tts|dall-e|sora|imagine)/i.test(
            name,
          ),
      );
    return ids.length ? { models: [...new Set(ids)].sort().slice(0, 1000) } : { error: "noModels" };
  }
  const choice = result.choices?.[0];
  const reason = claude ? result.stop_reason : choice?.finish_reason;
  const cut = reason === "max_tokens" || reason === "length";
  const text = claude
    ? result.content
        ?.filter((part) => part.type === "text" && typeof part.text === "string")
        .map((part) => part.text)
        .join("\n")
    : choice?.message?.content;
  if (test && cut) return { ok: true };
  if (cut) return { error: "tooLong" };
  if (typeof text !== "string" || !text.trim() || text.length > 128000)
    return { error: "invalidReply" };
  return test ? { ok: true } : { text: text.trim() };
}

module.exports = async function providerRequest(req, res, origin) {
  const send = (status, data) => {
    if (res.destroyed) return;
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
  };
  const headers = req.headers;
  if (req.method !== "POST") return send(405, { error: "request" });
  if (
    headers.origin !== origin ||
    headers["x-openmindestro"] !== "ai" ||
    (headers["sec-fetch-site"] && headers["sec-fetch-site"] !== "same-origin")
  )
    return send(403, { error: "request" });
  if (
    headers["content-type"] !== "application/json" ||
    headers["transfer-encoding"] ||
    !(Number(headers["content-length"]) > 0 && Number(headers["content-length"]) <= maxRequest)
  )
    return send(400, { error: "request" });
  let data;
  try {
    data = await readJSON(req, maxRequest);
  } catch {
    return send(400, { error: "request" });
  }
  if (!valid(data)) return send(400, { error: "request" });
  if (res.destroyed) return;
  const stop = new AbortController();
  res.once("close", () => stop.abort());
  const timeout = AbortSignal.timeout(data.action === "chat" ? 180000 : 45000);
  try {
    send(200, await ask(data, AbortSignal.any([stop.signal, timeout])));
  } catch {
    send(200, { error: timeout.aborted ? "timeout" : "offline" });
  }
};
