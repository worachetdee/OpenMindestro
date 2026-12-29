import assert from "node:assert/strict";
import { $, settings, closeSettings } from "./files.mjs";

// The separate Mac suite exercises real generation. This fixture covers
// states that would require changing system settings or switching devices.
export async function appleModel(p) {
  await p.addInitScript(() => {
    const actions = [];
    window.localFixture = { status: "appleOff", actions, reply: "appleLanguage" };
    let pending;
    window.webkit = {
      messageHandlers: {
        appleIntelligence: {
          async postMessage(command) {
            const fixture = window.localFixture;
            if (command.action === "status") return { status: fixture.status, languages: ["en"] };
            actions.push(command);
            if (command.action === "cancel") {
              pending?.({ status: "stopped" });
              return { status: "stopped" };
            }
            if (fixture.reply === "wait") return new Promise((done) => (pending = done));
            return { status: fixture.reply };
          },
        },
      },
    };
  });
  await p.reload();
  const click = (key) => $(p, key).click();
  await click("onboarding-next");
  await settings(p, "models");
  for (const [state, hint] of [
    ["appleOff", "System Settings"],
    ["applePreparing", "ready"],
    ["appleDevice", "GGUF"],
    ["appleOS", "macOS 26"],
    ["appleUnavailable", "unavailable"],
  ]) {
    await p.evaluate((status) => {
      window.localFixture.status = status;
      window.dispatchEvent(new Event("focus"));
    }, state);
    const row = $(p, 'apple-status="' + state + '"');
    await row.waitFor();
    assert.ok((await row.innerText()).includes(hint));
    assert.equal(await $(p, "use-apple").count(), 0);
    assert.ok(await $(p, "choose-file").isEnabled());
    assert.ok(await $(p, "model-api-keys").isEnabled());
  }
  await p.evaluate(() => (window.localFixture.status = "available"));
  await click("apple-refresh");
  await click("use-apple");
  await click("model-open-chat");
  await $(p, 'chat-model="apple"').waitFor();
  assert.deepEqual(await p.evaluate(() => window.localFixture.actions), []);
  const input = $(p, "chat-input");
  const question = "Write a sentence about the moon.";
  await input.fill(question);
  await click("chat-send");
  await p.getByText(/doesn’t support this language/).waitFor();
  assert.equal(await input.inputValue(), question);
  await p.evaluate(() => (window.localFixture.reply = "wait"));
  await click("chat-send");
  await p.waitForFunction(() => window.localFixture.actions.length === 2);
  await click("chat-send");
  await p.getByText(/Generation stopped/).waitFor();
  const actions = await p.evaluate(() => window.localFixture.actions);
  assert.deepEqual(actions.map((item) => item.action), ["generate", "generate", "cancel"]);
  assert.equal(actions[0].prompt, question);
  assert.equal(actions[1].id, actions[2].id);
  assert.equal(await input.inputValue(), question);
  assert.equal(await $(p, "chat-msg").count(), 0);
  await p.reload();
  await $(p, 'chat-model="apple"').waitFor();
  await click("chat-setup-ai");
  await click("workspace-only");
  await closeSettings(p);
  assert.equal(await p.evaluate(() => localStorage.getItem("om-assistant-mode")), "workspace");
  console.log("PASS simulated Apple availability, recheck, selection, language error, Stop and restart");
}
