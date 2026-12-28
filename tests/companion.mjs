import assert from "node:assert/strict";
import { $, closeSettings, receive } from "./files.mjs";

// A browser API fixture isolates attachment, persistence and navigation behavior.
// The separate "model" suite runs a real GGUF in three browser engines.
export async function companion(p, compact) {
  await p.evaluate(() => {
    window.print = () => (window.didPrint = true);
    window.prompts = [];
    Object.defineProperty(window, "LanguageModel", {
      value: {
        availability: async () => "available",
        create: async () => ({
          async prompt(text) {
            window.prompts.push(text);
            return "Short test response.";
          },
          destroy() {},
        }),
      },
    });
  });
  await $(p, "onboarding-next").click();
  await $(p, "note-title").fill("Sunrise drawing");
  const editor = p.locator(".tiptap[contenteditable=true]").first();
  await editor.fill("From the causeway.");
  await $(p, 'save-state="saved"').waitFor();
  if (compact) {
    const menu = async () => {
      if ((await $(p, "toolbar-more").getAttribute("aria-expanded")) !== "true")
        await $(p, "toolbar-more").click();
      const more = $(p, "note-files");
      assert.ok(
        await more.evaluate(
          (el) => el.clientHeight >= 44 && getComputedStyle(el, "::after").content.includes("More"),
        ),
      );
      await more.click();
    };
    await menu();
    const file = await receive(p, () => $(p, 'download="txt"').click());
    assert.equal(file.toString(), "From the causeway.");
    await menu();
    await $(p, "print-open").click();
    assert.ok(await p.evaluate(() => window.didPrint));
    await menu();
    await $(p, "history-open").click();
    await $(p, 'history-drawer="overlay"').waitFor();
    await p.keyboard.press("Escape");
    await $(p, "history-drawer").waitFor({ state: "hidden" });
    if ((await $(p, "toolbar-more").getAttribute("aria-expanded")) === "true")
      await $(p, "toolbar-more").click();
  } else {
    for (const name of ["type", "size"]) {
      const toggle = $(p, 'tool="' + name + '"');
      await toggle.focus();
      await toggle.press("Enter");
      await $(p, name + "-menu").waitFor();
      await p.keyboard.press("Escape");
      await $(p, name + "-menu").waitFor({ state: "hidden" });
      assert.ok(await toggle.evaluate((el) => el === document.activeElement));
    }
    const pane = $(p, 'mind-pane="open"');
    await pane.waitFor();
    assert.equal(await pane.evaluate((el) => getComputedStyle(el).transitionDuration), "0s");
    await p.emulateMedia({ reducedMotion: "no-preference" });
    await p.waitForFunction(
      () =>
        getComputedStyle(document.querySelector("[data-mind-pane]")).transitionDuration === "0.3s",
    );
    await p.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await pane.evaluate((el) => getComputedStyle(el).transitionDuration), "0s");
    const before = await editor.boundingBox();
    await $(p, "chat-launcher").click();
    const box = await $(p, "ai-popover").boundingBox();
    assert.deepEqual([box.width, box.height], [360, 480]);
    assert.ok(
      box.x + box.width < p.viewportSize().width && box.y + box.height < p.viewportSize().height,
    );
    assert.deepEqual(await editor.boundingBox(), before);
    await $(p, "chat-input").fill("Pending question");
    await $(p, "chat-tools").click();
    await $(p, "dialog-shell").waitFor();
    await p.keyboard.press("Escape");
    await $(p, "dialog-shell").waitFor({ state: "hidden" });
    await $(p, "ai-drawer").waitFor();
    await p.keyboard.press("Escape");
    await $(p, "ai-drawer").waitFor({ state: "hidden" });
    await p.waitForFunction(() => document.activeElement?.hasAttribute("data-chat-launcher"));
  }
  await $(p, "refine").click();
  await $(p, 'settings-pane="models"').waitFor();
  await $(p, "use-browser").click();
  await $(p, 'model-selected="browser"').waitFor();
  await closeSettings(p);
  const latest = "Latest draft. Bring a green umbrella.";
  await editor.fill(latest);
  await $(p, "refine").click();
  const selected = $(p, "chat-attachment");
  await selected.waitFor();
  assert.match(await selected.innerText(), /Sunrise drawing/);
  const prompt = $(p, "chat-input");
  if (!compact) {
    assert.equal(await prompt.inputValue(), "Pending question");
    await $(p, "chat-expand").click();
  }
  await $(p, 'chat-variant="page"').waitFor();
  assert.equal(await p.locator("[data-chat-view]").count(), 1);
  assert.equal(await p.evaluate(() => window.prompts.length), 0);
  await selected.waitFor();
  await prompt.fill("Which color?");
  await $(p, "chat-send").click();
  await $(p, 'chat-via="model"').waitFor();
  const prompts = await p.evaluate(() => window.prompts);
  assert.equal(prompts.length, 1);
  assert.ok(prompts[0].includes(latest));
  assert.ok(!prompts[0].includes("causeway"));
  assert.equal(await selected.count(), 0);
  await $(p, "chat-source").click();
  await editor.waitFor();
  assert.equal(await editor.innerText(), latest);
  console.log(
    "PASS",
    compact
      ? "compact tool grid, text download, print callback and history"
      : "desktop Chat position, nested Escape, focus, draft and expansion",
    "and editor wand with explicitly selected latest note",
  );
}
