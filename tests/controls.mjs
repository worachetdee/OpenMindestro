import assert from "node:assert/strict";
import { appendRow } from "./assistant.mjs";
import { $, pack, restore, toolbarAction } from "./files.mjs";

export async function checkSelect(control) {
  await control.waitFor();
  const metrics = await control.evaluate((field) => {
    const wrapper = field.closest("[data-select-control]");
    const icon = wrapper?.querySelector('[data-pixel-icon="chevronDown"]');
    if (!wrapper || !icon) return null;
    const box = field.getBoundingClientRect();
    const glyph = icon.getBoundingClientRect();
    const style = getComputedStyle(field);
    return {
      appearance: style.appearance,
      padding: parseFloat(style.paddingRight),
      height: box.height,
      width: glyph.width,
      inset: box.right - glyph.right,
      offset: Math.abs(glyph.top + glyph.height / 2 - box.top - box.height / 2),
      pointer: getComputedStyle(icon).pointerEvents,
      contained: box.width <= wrapper.clientWidth + 1 && box.right <= innerWidth && box.left >= 0,
    };
  });
  assert.ok(metrics, "Missing shared chevron");
  assert.equal(metrics.appearance, "none");
  assert.equal(metrics.pointer, "none");
  assert.equal(metrics.width, 14);
  assert.ok(metrics.contained && metrics.height >= 34 && metrics.offset <= 1, JSON.stringify(metrics));
  assert.ok(
    metrics.inset >= 8 && metrics.padding >= metrics.inset + metrics.width + 8,
    JSON.stringify(metrics),
  );
}

async function bounded(panel) {
  await panel.waitFor();
  const box = await panel.boundingBox();
  const { width, height } = panel.page().viewportSize();
  assert.ok(
    box.x >= 7 && box.y >= 7 && box.x + box.width <= width - 7 && box.y + box.height <= height - 7,
    JSON.stringify(box),
  );
  assert.equal(await panel.evaluate((el) => el.matches("body > [data-popout]")), true);
}

export async function dropdowns(p, empty, browser) {
  const packet = structuredClone(empty);
  const now = Date.now();
  const go = (path) => p.goto(new URL(path, p.url()).href);
  const titles = ["Paper sizes", "Ink recipes", "Lantern route " + "เที่ยว ".repeat(20).trimEnd()];
  for (const [i, title] of titles.entries()) {
    appendRow(packet, "notes", {
      id: "sample" + i,
      title,
      kind: "note",
      content_md: title.slice(0, 12) + " #linocut",
      word_count: 3,
      is_goal: 0,
      archived: 0,
      created_at: now - 10000,
      updated_at: now - i * 100,
    });
  }
  const projects = Array.from({ length: 16 }, (_, i) => "Printing " + i);
  for (const name of ["Bridge", "Paper studio", "Print shop", ...projects]) {
    appendRow(packet, "folders", { name, created_at: now, updated_at: now });
  }
  await restore(p, await pack(packet));
  if (browser !== "chromium") await p.evaluate(() => localStorage.setItem("om-theme", "dark"));
  await go("/sparks");
  const first = $(p, 'spark-source="first"');
  const second = $(p, 'spark-source="second"');
  await checkSelect(first);
  await checkSelect(second);
  if ((await second.inputValue()) === "sample2")
    await second.selectOption((await first.inputValue()) === "sample1" ? "sample0" : "sample1");
  await first.selectOption("sample2");
  await checkSelect(first);
  assert.equal(await first.getAttribute("title"), titles[2]);
  assert.equal(await second.locator('option[value="sample2"]').isDisabled(), true);
  assert.match(await $(p, "spark-excerpt").innerText(), /Lantern/);
  await go("/review");
  await $(p, 'review-tab="topics"').click();
  const field = $(p, "review-folder");
  const list = p.locator("[data-popout]:has([role=listbox])");
  await field.waitFor();
  await field.fill("paper");
  await bounded(list);
  assert.equal(await list.getByRole("option").count(), 1);
  await field.press("ArrowDown");
  await field.press("Enter");
  assert.equal(await field.inputValue(), "Paper studio");
  await list.waitFor({ state: "hidden" });
  await field.press("ArrowUp");
  await bounded(list);
  await p.waitForFunction(() => {
    const field = document.querySelector("[data-review-folder]");
    const panel = document.querySelector("[data-popout]")?.getBoundingClientRect();
    const box = field.getBoundingClientRect();
    const selected = document
      .getElementById(field.getAttribute("aria-activedescendant"))
      ?.getBoundingClientRect();
    return (
      panel &&
      selected &&
      (panel.top - box.bottom >= 7 || box.top - panel.bottom >= 7) &&
      selected.top >= panel.top &&
      selected.bottom <= panel.bottom
    );
  });
  await field.evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        isComposing: true,
        bubbles: true,
      }),
    ),
  );
  assert.ok(await list.isVisible());
  await field.press("Escape");
  await list.waitFor({ state: "hidden" });
  assert.equal(await field.evaluate((n) => document.activeElement === n), true);
  const toggle = field.locator("..").locator("button");
  if (browser === "webkit") await toggle.tap();
  else await toggle.click();
  await bounded(list);
  const option = list.getByRole("option", { name: "Bridge" });
  if (browser === "webkit") await option.tap();
  else await option.click();
  assert.equal(await field.inputValue(), "Bridge");
  await field.press("ArrowDown");
  await bounded(list);
  await field.press("Tab");
  await list.waitFor({ state: "hidden" });
  assert.equal(await field.inputValue(), "Bridge");
  await field.fill("Another project");
  assert.equal(await field.inputValue(), "Another project");
  await list.waitFor({ state: "hidden" });
  await go("/write/sample1");
  const editor = p.locator(".tiptap[contenteditable=true]").first();
  await $(p, "note-project").click();
  const folders = $(p, "folder-pick");
  await $(p, 'folder-option="Printing 15"').waitFor({ state: "attached" });
  await bounded(folders);
  await $(p, "folder-new").click();
  await $(p, "folder-new-input").press("Escape");
  await $(p, "folder-new").waitFor();
  await p.keyboard.press("Escape");
  await folders.waitFor({ state: "hidden" });
  await editor.click();
  await editor.press("Control+End");
  await p.keyboard.insertText(" [[Paper");
  const wiki = p.locator(".wikisuggest");
  await bounded(wiki);
  await p.keyboard.press("Enter");
  await wiki.waitFor({ state: "hidden" });
  assert.ok((await editor.innerText()).includes("[[Paper sizes]]"));
  await $(p, 'save-state="saved"').waitFor();
  await toolbarAction(p, 'tool="type"');
  const type = $(p, "type-menu");
  await bounded(type);
  await p.keyboard.press("Escape");
  await type.waitFor({ state: "hidden" });
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute("data-tool")), "type");
  const size = $(p, 'tool="size"');
  await size.press("Enter");
  const sizes = $(p, "size-menu");
  await bounded(sizes);
  await sizes.locator("button:focus").waitFor();
  await p.keyboard.press("End");
  await p.keyboard.press("Enter");
  await sizes.waitFor({ state: "hidden" });
  assert.equal(await p.evaluate(() => document.documentElement.dataset.editorSize), "l");
  await go("/mind");
  await $(p, "spotlight-open").click();
  const query = $(p, "mind-spotlight-input");
  await query.fill("Ink rec");
  const results = $(p, "mind-spotlight");
  await bounded(results);
  await $(p, 'mind-spotlight-row="sample1"').waitFor();
  await query.press("Escape");
  await results.waitFor({ state: "hidden" });
  console.log(
    "PASS shared dropdowns, long titles, project suggestions, note links, editor controls and Mind search",
    browser,
  );
}
