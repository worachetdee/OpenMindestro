import assert from "node:assert/strict";
import { $ } from "./files.mjs";
import { verifyCache } from "./network.mjs";

export async function inference(p, backend) {
  const requests = [];
  p.context().on("request", (r) => {
    if (r.url().endsWith("/local-ai/starter.gguf")) requests.push(r.method());
  });
  await $(p, "onboarding-next").click();
  await $(p, "note-title").fill("Ferry plan");
  await p
    .locator(".tiptap")
    .first()
    .fill("The ferry to the island leaves at noon on Thursday. Bring a blue bag.");
  await $(p, 'save-state="saved"').waitFor();
  await $(p, "chat-launcher").click();
  const input = $(p, "chat-input");
  await input.fill("What is the capital city of Japan? Reply with the city name.");
  await $(p, "chat-setup-ai").click();
  await $(p, "use-starter").waitFor();
  assert.deepEqual(requests, ["HEAD"]);
  if (backend === "chromium") await $(p, "use-starter").click();
  else await $(p, "model-input").setInputFiles("apps/web/SmolLM2-135M-Instruct-Q4_K_M.gguf");
  await $(p, 'model-selected="file"').waitFor({ timeout: 60000 });
  assert.deepEqual(requests, backend === "chromium" ? ["HEAD", "GET"] : ["HEAD"]);
  await $(p, "model-input").setInputFiles({
    name: "invalid.gguf",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(256),
  });
  await $(p, "model-error").waitFor();
  await $(p, 'model-selected="file"').waitFor();
  await $(p, "model-open-chat").click();
  await $(p, 'chat-model="file"').waitFor();
  // Selecting and leaving a personal key must work without a connection,
  // keep the existing draft and restore the installed local model.
  await $(p, "chat-api").click();
  await $(p, "api-key").fill("fixture-openai-offline");
  await $(p, "api-use").click();
  await $(p, "api-open-chat").click();
  await $(p, 'chat-model="api"').waitFor();
  await $(p, "chat-setup-ai").click();
  await $(p, 'chat-model="file"').waitFor();
  assert.match(await input.inputValue(), /capital city of Japan/);
  await $(p, "chat-send").click();
  const answers = p.locator('[data-chat-msg="assistant"]');
  const models = p.locator('[data-chat-via="model"]');
  await models.first().waitFor({ timeout: 180000 });
  const answer = await answers.first().innerText();
  assert.match(answer, /Tokyo/i);
  console.log("REAL GGUF", backend, answer.split("\n")[0]);
  await verifyCache(p);
  await p.reload();
  await models.first().waitFor();
  await $(p, 'chat-model="file"').waitFor();
  if (backend !== "chromium") return;
  await p.context().setOffline(true);
  await p.reload();
  await $(p, 'chat-model="file"').waitFor();
  await $(p, "chat-attach").click();
  await $(p, "chat-note").click();
  await input.fill("When does the ferry leave?");
  await $(p, "chat-send").click();
  await models.nth(1).waitFor({ timeout: 180000 });
  const detail = await answers.last().innerText();
  assert.match(detail, /noon|12(:00)? ?p\.?m/i);
  await answers.last().locator("[data-chat-source]").waitFor();
  assert.equal(await $(p, "change-approve").count(), 0);
  const unsent = "Tell a very long story about a squirrel.";
  await input.fill(unsent);
  await $(p, "chat-send").click();
  await $(p, "model-stream").waitFor();
  await $(p, "chat-send").click();
  await $(p, "model-stream").waitFor({ state: "hidden" });
  assert.equal(await input.inputValue(), unsent);
  await input.fill("What is on my plate today?");
  await $(p, "chat-send").click();
  await $(p, 'chat-via="local"').waitFor();
  assert.equal(await models.count(), 2);
  await p.context().setOffline(false);
  await $(p, "chat-setup-ai").click();
  await $(p, "forget-model").click();
  await $(p, "forget-model").click();
  await $(p, 'chat-model="workspace"').waitFor({ state: "attached" });
  await $(p, "forget-model").waitFor({ state: "hidden" });
  console.log(
    "PASS real offline attached note answer, source, cancellation, workspace agenda and removal",
    detail.split("\n")[0],
  );
}
