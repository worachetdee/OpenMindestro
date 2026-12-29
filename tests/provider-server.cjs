// Preloaded with watch.cjs inside the offline test container. Exercise the
// packaged handler. No provider has an actual credential or a network path.
const assert = require("node:assert/strict");
global.fetch = async (url, init) => {
  const reply = (value, status = 200) => Response.json(value, { status });
  try {
    const dest = new URL(url);
    const provider = dest.hostname.split(".")[1];
    assert.ok(["openai", "anthropic", "grok", "deepseek"].includes(provider));
    const claude = provider === "anthropic";
    const list = init.method === "GET";
    const endpoint = list ? "/models" : claude ? "/messages" : "/chat/completions";
    const prefix = provider === "deepseek" ? "" : "/v1";
    assert.equal(url, `https://api.${provider}.com${prefix}${endpoint}`);
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.equal(init.referrerPolicy, "no-referrer");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal instanceof AbortSignal);
    const headers = new Headers(init.headers);
    const key = claude ? headers.get("x-api-key") : headers.get("authorization")?.slice(7);
    if (claude) assert.equal(headers.get("anthropic-version"), "2023-06-01");
    else assert.ok(headers.get("authorization").startsWith("Bearer "));
    assert.equal(headers.has("cookie"), false);
    assert.equal(headers.has("origin"), false);
    assert.equal(headers.has("referer"), false);
    assert.ok(key.startsWith("fixture-" + provider + "-"));
    if (key.endsWith("-denied")) return reply({ error: { message: "echo:" + key } }, 401);
    if (key.endsWith("-rate")) return reply({ error: key }, 429);
    if (key.endsWith("-redirect")) return new Response(null, { status: 302 });
    if (key.endsWith("-invalid")) return reply({ result: key });
    if (key.endsWith("-echo")) return reply({ choices: [{ message: { content: key } }] });
    if (list) {
      assert.equal(init.body, undefined);
      return reply({
        data: [
          { id: provider + "-sample" },
          { id: "image-model" },
          { id: "bad name" },
          { id: provider + "-sample" },
          { id: provider + "-other" },
        ],
      });
    }
    assert.equal(init.method, "POST");
    assert.equal(headers.get("content-type"), "application/json");
    const payload = JSON.parse(init.body);
    assert.equal(payload.messages.length, 1);
    const input = payload.messages[0].content;
    const test = input === "Reply only with OK.";
    const budget =
      provider === "openai" || provider === "grok" ? "max_completion_tokens" : "max_tokens";
    assert.deepEqual(payload, {
      model: payload.model,
      messages: [{ role: "user", content: input }],
      [budget]: test ? 512 : 4096,
      ...(provider === "openai" ? { store: false } : {}),
    });
    assert.ok(!init.body.includes(key));
    if (payload.model === "bad-model") return reply({ error: key }, 400);
    if (payload.model === "empty-model") return reply({ choices: [] });
    if (payload.model === "long-model")
      return reply({ choices: [{ finish_reason: "length", message: { content: "" } }] });
    if (input === "Wait for cancellation") {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          process.stderr.write("Cancellation did not reach the provider\n");
          resolve();
        }, 3500);
        init.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
      });
      return reply({});
    }
    const text = test ? "OK" : `Example reply via ${provider} for ${payload.model}.`;
    return reply(
      claude
        ? {
            content: [
              { type: "thinking", thinking: "private" },
              { type: "text", text },
            ],
            stop_reason: "end_turn",
          }
        : { choices: [{ message: { content: text }, finish_reason: "stop" }] },
    );
  } catch {
    process.stderr.write("Unexpected provider request\n");
    throw Error("Unexpected fixture request");
  }
};
require("../apps/web/server.cjs")();
