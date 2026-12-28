import assert from "node:assert/strict";
import { $, backup, closeSettings, settings, unpack, rows } from "./files.mjs";
import { seedAgenda } from "./assistant.mjs";
import { restore } from "./files.mjs";
const select = (p, name) => $(p, 'settings-tab="' + name + '"').click();
const dialog = (p) => p.locator("[data-dialog-shell] [role=dialog]").last();
export async function firstSettingsLink(p, topic) {
  await $(p, "onboarding-next").click();
  await $(p, 'settings-pane="' + topic + '"').waitFor();
  await $(p, topic === "providers" ? "api-key" : "choose-file").waitFor();
  assert.equal(new URL(p.url()).pathname, "/settings/" + topic);
  await closeSettings(p);
  await p.locator(".tiptap[contenteditable=true]").first().waitFor();
  assert.equal(new URL(p.url()).pathname, "/write");
  console.log("PASS first use opens linked settings and returns to writing", topic);
}

export async function preferences(p) {
  await $(p, "onboarding-next").click();
  await settings(p, "profile");
  await $(p, "profile-name").fill("Mina");
  await $(p, 'avatar-pick="2"').click();
  await closeSettings(p);
  await p.reload();
  await settings(p, "profile");
  assert.equal(await $(p, "profile-name").inputValue(), "Mina");
  assert.equal(await $(p, 'avatar-pick="2"').getAttribute("aria-pressed"), "true");
  await $(p, "settings-search").fill("snowing");
  assert.equal(await p.locator("[data-settings-tab]").count(), 1);
  await select(p, "appearance");
  await $(p, "settings-search").fill("");
  await select(p, "shortcuts");
  await $(p, "shortcuts").click();
  await closeSettings(p);
  await p.keyboard.press("Control+k");
  assert.equal(await p.locator("[data-search-overlay]").count(), 0);
  await p.keyboard.press("Control+Shift+g");
  assert.equal(await p.locator("[data-quickadd]").count(), 0);
  await settings(p, "shortcuts");
  await $(p, "shortcuts").click();
  await select(p, "apps");
  for (const app of ["calendar", "chat", "tasks"]) await $(p, 'app-pick="' + app + '"').click();
  await closeSettings(p);
  for (const key of ["chat-launcher", 'menu-nav="calendar"', 'menu-nav="tasks"'])
    assert.equal(await $(p, key).isVisible(), false);
  for (const route of ["calendar", "chat", "tasks"]) {
    await p.goto(new URL("/" + route, p.url()).href);
    const gate = $(p, 'app-gate="' + route + '"');
    await gate.getByRole("link").click();
    await $(p, 'app-pick="' + route + '"').click();
    await closeSettings(p);
    await gate.waitFor({ state: "hidden" });
    assert.equal(new URL(p.url()).pathname, "/" + route);
  }
  await settings(p, "help");
  const creator = $(p, "creator");
  assert.equal(await creator.locator("p").textContent(), "App by Worachet Deeyai");
  const links = creator.getByRole("link");
  assert.deepEqual(await links.allTextContents(), ["LinkedIn", "X", "GitHub"]);
  assert.deepEqual(await links.evaluateAll((items) => items.map((a) => a.href)), [
    "https://www.linkedin.com/in/wdeeyai",
    "https://x.com/worachet",
    "https://github.com/worachetdee",
  ]);
  for (const link of await links.all()) {
    assert.equal(await link.getAttribute("target"), "_blank");
    assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
    assert.equal(await link.getAttribute("referrerpolicy"), "no-referrer");
  }
  await p.waitForFunction(() =>
    /^Offline build [0-9a-f]{20}$/.test(document.querySelector("[data-build-id]")?.textContent ?? ""),
  );
  await closeSettings(p);
  await p.keyboard.press("Control+k");
  await $(p, "search-overlay").waitFor();
  await p.keyboard.press("Escape");
  console.log(
    "PASS local name, avatar, Settings search, shortcut switch, hidden views, creator links, offline build",
  );
}

export async function languages(p) {
  await $(p, "language-more").click();
  for (const [key, lang, word] of [
    ["ja", "ja", "パスワード"],
    ["th", "th", "รหัสผ่าน"],
    ["zh", "zh-Hans", "密码"],
    ["zht", "zh-Hant", "密碼"],
    ["en", "en", "password"],
  ]) {
    await $(p, 'lang-pick="' + key + '"').click();
    await p.waitForFunction((lang) => document.documentElement.lang === lang, lang);
    await $(p, "setup-restore").click();
    assert.ok((await dialog(p).innerText()).includes(word));
    assert.equal(await dialog(p).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
    const box = await $(p, "backup-submit").boundingBox();
    assert.ok(
      box.x + box.width <= p.viewportSize().width && box.y + box.height <= p.viewportSize().height,
    );
    await p.keyboard.press("Escape");
    await dialog(p).waitFor({ state: "hidden" });
  }
  console.log("PASS onboarding and restore dialog in five languages at 390px");
}

// Interface contracts only. No model is shipped or run by this test.
export async function modelContract(p, packet) {
  await p.addInitScript(() => {
    const trace = { created: 0, questions: [], destroyed: 0 };
    window.contract = trace;
    Object.defineProperty(window, "LanguageModel", {
      value: {
        availability: async () => sessionStorage.getItem("test-language") ?? "downloadable",
        async create({ signal, monitor }) {
          signal.throwIfAborted();
          if (sessionStorage.getItem("test-language") !== "available") {
            const events = new EventTarget();
            monitor(events);
            events.dispatchEvent(new ProgressEvent("downloadprogress", { loaded: 1 }));
            sessionStorage.setItem("test-language", "available");
          }
          trace.created++;
          return {
            async prompt(text, { signal }) {
              signal.throwIfAborted();
              trace.questions.push(text);
              if (text === "Reject this prompt") throw Error("Synthetic rejection");
              return "Fictional reply. Complete the invoice.";
            },
            destroy() {
              trace.destroyed++;
            },
          };
        },
      },
    });
  });
  await restore(p, await seedAgenda(packet));
  await $(p, "chat-launcher").click();
  await $(p, "chat-input").fill("Draft about a lantern");
  await $(p, "chat-day").click();
  await $(p, 'chat-via="local"').waitFor();
  assert.equal(await $(p, "chat-input").inputValue(), "Draft about a lantern");
  await $(p, "chat-setup-ai").click();
  await $(p, 'settings-pane="models"').waitFor();
  await $(p, 'use-browser="downloadable"').waitFor();
  assert.equal(await p.evaluate(() => window.contract.created), 0);
  assert.equal(await $(p, "use-starter").count(), 0);
  await $(p, "model-input").setInputFiles({
    name: "broken.gguf",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("not a language model"),
  });
  await $(p, "model-error").waitFor();
  assert.equal(await $(p, "forget-model").count(), 0);
  await $(p, "use-browser").click();
  await $(p, 'model-selected="browser"').waitFor();
  assert.deepEqual(await p.evaluate(() => window.contract), {
    created: 1,
    destroyed: 1,
    questions: [],
  });
  await $(p, "model-open-chat").click();
  await $(p, 'chat-model="browser"').waitFor();
  assert.equal(await $(p, "chat-input").inputValue(), "Draft about a lantern");
  await p.reload();
  await $(p, 'chat-model="browser"').waitFor();
  assert.equal(await p.evaluate(() => window.contract.created), 0);
  await $(p, "chat-send").click();
  await $(p, 'chat-via="model"').waitFor();
  assert.deepEqual(await p.evaluate(() => window.contract), {
    created: 1,
    questions: ["Draft about a lantern"],
    destroyed: 1,
  });
  assert.equal(await $(p, "change-approve").count(), 0);
  await $(p, "chat-input").fill("Reject this prompt");
  await $(p, "chat-send").click();
  await p.locator('[data-chat-view] [role="alert"]').waitFor();
  assert.equal(await $(p, "chat-input").inputValue(), "Reject this prompt");
  assert.equal(await p.evaluate(() => window.contract.destroyed), 2);
  assert.equal(await p.locator("[data-chat-msg=assistant]").count(), 2);
  await $(p, "chat-attach").click();
  await $(p, 'chat-note="visit"').click();
  await $(p, "chat-input").fill("Read this note");
  await $(p, "chat-send").click();
  await p.locator('[data-chat-via="model"]').nth(1).waitFor();
  const third = await p.evaluate(() => window.contract.questions.at(-1));
  assert.match(third, /Gallery walkthrough/);
  assert.match(third, /Read this note/);
  assert.doesNotMatch(third, /invoice|permit|lantern|Reject this prompt/i);
  assert.equal(await $(p, "chat-attachment").count(), 0);
  await p.locator("[data-chat-msg=assistant]").last().locator('[data-chat-source="visit"]').waitFor();
  await $(p, "chat-input").fill("Complete invoice");
  await $(p, "chat-send").click();
  await $(p, "change-approve").waitFor();
  assert.equal(await p.evaluate(() => window.contract.questions.length), 3);
  await $(p, "chat-new").click();
  await $(p, "chat-tools").click();
  await $(p, "chat-history").click();
  await $(p, "chat-pending").waitFor();
  await $(p, "chat-thread").getByRole("button").last().click();
  await dialog(p).locator("[data-change-dismiss]").click();
  await dialog(p).locator("[data-work-review=dismissed]").waitFor();
  await p.keyboard.press("Escape");
  await dialog(p).waitFor({ state: "hidden" });
  const data = await unpack(await backup(p));
  assert.equal(rows(data, "decisions").length, 1);
  assert.equal(rows(data, "decisions")[0].status, "dismissed");
  assert.equal(rows(data, "notes").find((n) => n.id === "invoice").task_status, "open");
  console.log(
    "PASS chat draft survives day shortcut, pending change across threads, activity dismissal",
  );
  console.log(
    "PASS simulated browser API, explicit setup, invalid file, scoped note input, no automatic downloads, rejection and no model task authority.",
  );
}
