import assert from "node:assert/strict";
import { $, pack, restore, settings, closeSettings } from "./files.mjs";
import { appendRow } from "./assistant.mjs";
const label = (p, key) => p.locator("[data-" + key + "]:visible").first();
const bounded = async (locator, margin = 0) =>
  locator.evaluate((el, margin) => {
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
    const x = (left + right) / 2,
      y = (top + bottom) / 2;
    return {
      hit: el.contains(document.elementFromPoint(x, y)),
      inside:
        left >= -1 &&
        top >= -1 &&
        right <= innerWidth + 1 &&
        bottom <= visualViewport.height - margin + 1,
      left,
      top,
      right,
      bottom,
      width,
      height,
    };
  }, margin);
async function visible(locator, margin) {
  await locator.waitFor();
  const b = await bounded(locator, margin);
  assert.ok(b.inside && b.hit, String(locator) + " " + JSON.stringify(b));
  return b;
}
async function keyboard(p, px = 0) {
  // Synthetic viewport resize, with the real selection and scroll tree.
  await p.evaluate((px) => {
    if (px)
      Object.defineProperty(visualViewport, "height", { value: innerHeight - px, configurable: true });
    else delete visualViewport.height;
    visualViewport.dispatchEvent(new Event("resize"));
  }, px);
  await p.waitForFunction(
    (up) => document.documentElement.hasAttribute("data-keyboard-up") === up,
    !!px,
  );
  await p.waitForTimeout(150);
}
async function composerLabels(p) {
  const local = p.locator("[data-chat-local] > span");
  await local.waitFor();
  await p.evaluate(() => document.fonts.ready);
  assert.equal(await local.innerText(), "On this device");
  for (const part of [local, $(p, "chat-api"), $(p, "chat-setup-ai"), $(p, "chat-controls")]) {
    await visible(part);
    assert.ok(await part.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), String(part));
  }
}

export async function compact(p, width) {
  const nav = label(p, 'compact-navigation="' + (width === 390 ? "bar" : "rail") + '"');
  await visible($(p, "setup-restore"));
  await visible($(p, "onboarding-next"));
  await $(p, "setup-restore").click();
  const pw = $(p, "backup-password");
  await pw.focus();
  await keyboard(p, 310);
  const box = await visible(pw);
  assert.ok(box.height >= 44);
  await visible($(p, "backup-submit"));
  await keyboard(p);
  await p.keyboard.press("Escape");
  await pw.waitFor({ state: "hidden" });
  await $(p, "onboarding-next").click();
  const editor = p.locator(".tiptap[contenteditable=true]").first();
  await editor.waitFor();
  await $(p, "note-title").waitFor();
  assert.equal(await $(p, "editor-tools").count(), 0);
  assert.equal(await $(p, "draft-greet").isVisible(), false);
  assert.equal(await editor.locator("p").first().getAttribute("data-placeholder"), "Start writing…");
  assert.equal((await visible($(p, "template-open"))).left, (await visible($(p, "note-title"))).left);
  await p.waitForFunction(() => document.activeElement?.isContentEditable);
  await keyboard(p, 310);
  await nav.waitFor({ state: "hidden" });
  await p.keyboard.insertText(
    Array.from({ length: 62 }, (_, i) => "Window seat " + (i + 1)).join("\n"),
  );
  await $(p, 'save-state="saved"').waitFor();
  const edge = await p.evaluate(() => {
    const r = getSelection().getRangeAt(0).getBoundingClientRect();
    return [r.top, r.bottom, visualViewport.height];
  });
  assert.ok(edge[0] > 0 && edge[1] <= edge[2] + 1, JSON.stringify(edge));
  await keyboard(p);
  const activity = await visible(label(p, "workspace-activity"));
  const spark = await visible(label(p, "workspace-spark"));
  const bell = await visible(label(p, "bell-open"));
  assert.ok(activity.right <= spark.left && spark.right <= bell.left);
  await label(p, "workspace-spark").click();
  await $(p, "workspace-review").waitFor();
  assert.equal(await p.locator("[data-spark-save]").count(), 0);
  await p.keyboard.press("Escape");
  await $(p, "workspace-review").waitFor({ state: "hidden" });
  await visible($(p, "mobile-menu"));
  await $(p, "mobile-menu").click();
  await $(p, "mobile-library").click();
  await p
    .locator('[data-mobile-sheet="library"] [data-sidebar-note-row] button[data-title]')
    .first()
    .click();
  await $(p, "mobile-sheet").waitFor({ state: "hidden" });
  assert.match(await editor.innerText(), /Window seat 62/);
  await $(p, 'mobile-tab="tasks"').click();
  await $(p, "tasks-view-group").waitFor();
  await nav.waitFor();
  const heading = await visible(label(p, "tasks-counts"));
  const actions = [];
  for (const key of ["workspace-activity", "workspace-spark", "bell-open", "compact-chat"]) {
    const button = await visible(label(p, key));
    assert.ok(button.width >= 44 && button.height >= 44, key);
    if (actions.length) assert.ok(button.left >= actions.at(-1).right, key);
    actions.push(button);
  }
  assert.ok(
    heading.right <= actions[0].left &&
      heading.top >= actions[0].top &&
      heading.bottom <= actions[0].bottom,
    "Compact task counts and actions must share a row " + JSON.stringify({ heading, actions }),
  );
  await $(p, "mobile-menu").click();
  await visible($(p, "mobile-library"));
  await $(p, "mobile-search").click();
  await $(p, "search-palette").fill("Window seat");
  await keyboard(p, 280);
  await visible($(p, "search-palette"));
  await keyboard(p);
  await p.keyboard.press("Escape");
  await $(p, "mobile-menu").click();
  await $(p, 'mobile-link="settings"').click();
  await $(p, 'settings-tab="data"').click();
  await $(p, "backup-open").click();
  await $(p, "backup-repeat").focus();
  await keyboard(p, 300);
  await visible($(p, "backup-repeat"));
  await visible($(p, "backup-submit"));
  await keyboard(p);
  await p.goto(new URL("/chat", p.url()).href);
  await composerLabels(p);
  console.log(
    "PASS compact " +
      width +
      "px, keyboard clearance, editor caret, mobile navigation, search, backup dialog",
  );
}
export async function fold(p) {
  await $(p, "onboarding-next").waitFor();
  const left = async (el) => assert.ok((await visible(el)).right <= 457, String(el));
  const right = async (el) => assert.ok((await visible(el)).left >= 494, String(el));
  await left($(p, "setup-tour"));
  await right($(p, "onboarding-next"));
  await $(p, "onboarding-next").click();
  await $(p, "editor-scroll").waitFor();
  await p.waitForFunction(() => document.activeElement?.isContentEditable);
  await p.keyboard.insertText("A path between two ponds");
  await $(p, 'save-state="saved"').waitFor();
  await right($(p, "note-title"));
  await left(label(p, "mind-pane"));
  await label(p, "compact-chat").click();
  await right($(p, "chat-input"));
  await composerLabels(p);
  await $(p, "chat-input").focus();
  await keyboard(p, 295);
  await right($(p, "chat-input"));
  await keyboard(p);
  await p.goto(new URL("/settings/appearance", p.url()).href);
  await $(p, 'settings-pane="appearance"').waitFor();
  await left($(p, "settings-navigation"));
  await right($(p, "settings-content"));
  console.log("PASS simulated 951px book hinge, two panels, composer clearance and Settings");
}
export async function appearance(p) {
  await $(p, "language-more").click();
  await $(p, 'lang-pick="th"').click();
  await p.waitForFunction(() => document.documentElement.lang === "th");
  const heading = p.locator("#onboarding-heading");
  assert.match(await heading.innerText(), /[\u0e00-\u0e7f]/);
  // Ask Chromium which face actually supplied glyphs, not just the CSS stack.
  await p.evaluate(() => document.fonts.ready);
  const dev = await p.context().newCDPSession(p);
  await dev.send("DOM.enable");
  await dev.send("CSS.enable");
  const { root } = await dev.send("DOM.getDocument");
  const { nodeId } = await dev.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: "#onboarding-heading",
  });
  const { fonts } = await dev.send("CSS.getPlatformFontsForNode", { nodeId });
  assert.ok(
    fonts.some(
      (font) => font.isCustomFont && /Noto.*Thai/i.test(font.familyName) && font.glyphCount > 4,
    ),
    JSON.stringify(fonts),
  );
  await dev.detach();
  await $(p, 'lang-pick="en"').click();
  await $(p, "onboarding-next").click();
  await settings(p, "appearance");
  await $(p, 'theme-toggle="dark"').click();
  await p.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  await p.waitForFunction(
    () => getComputedStyle(document.querySelector("[data-settings-overlay] .scrim")).opacity === "1",
  );
  const shade = await p
    .locator("[data-settings-overlay] .scrim")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.match(shade, /rgba\(0, 0, 0, 0\.[4-9]/);
  for (const option of ["particles", "snowing", "none"]) {
    await $(p, 'background-pick="' + option + '"').click();
    await closeSettings(p);
    if (option !== "none") {
      const c = p.locator('[data-background-effect="' + option + '"] canvas').first();
      await c.waitFor();
      const frame = () =>
        c.evaluate(async (canvas) => {
          const bytes = new TextEncoder().encode(canvas.toDataURL());
          return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).join("");
        });
      await p.waitForTimeout(200);
      const first = await frame();
      await p.waitForTimeout(200);
      assert.equal(first, await frame(), option + " respects reduced motion");
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await p.waitForTimeout(450);
      assert.notEqual(first, await frame(), option + " resumes motion");
      await p.emulateMedia({ reducedMotion: "reduce" });
      await p.waitForTimeout(300);
      const paused = await frame();
      await p.waitForTimeout(250);
      assert.equal(paused, await frame(), option + " pauses again");
    } else assert.equal(await p.locator("[data-ambient-background]").count(), 0);
    await settings(p, "appearance");
  }
  await $(p, 'theme-toggle="dim"').click();
  await closeSettings(p);
  await p.reload();
  await $(p, "editor-scroll").waitFor();
  assert.equal(await p.locator("html[data-theme=dark][data-dim]").count(), 1);
  console.log(
    "PASS Thai glyphs via bundled Noto, themes, dark scrim, Particles and Snowing pause and resume when reduced motion changes",
  );
}
export async function board(p, empty) {
  const packet = structuredClone(empty),
    now = Date.now();
  const task = {
    kind: "task",
    word_count: 0,
    content_md: "",
    is_goal: 0,
    archived: 0,
    created_at: now,
    updated_at: now,
  };
  for (const status of ["open", "done"])
    for (let i = 0; i < 48; i++) {
      appendRow(packet, "notes", {
        ...task,
        id: status + i,
        title: status + " basket " + i,
        task_status: status,
        completed_at: status === "done" ? now : null,
      });
    }
  await restore(p, await pack(packet));
  await $(p, 'menu-nav="tasks"').click();
  await $(p, 'column-scroll="open"').waitFor();
  const lane = (id) => $(p, 'column-scroll="' + id + '"');
  const header = (id) => $(p, 'column-title="' + id + '"');
  const y = async (locator) => (await locator.boundingBox()).y;
  const pair = await Promise.all([y(header("open")), y(header("done"))]);
  assert.ok(Math.abs(pair[1] - pair[0]) <= 1);
  for (const id of ["open", "done"]) {
    const other = lane(id === "open" ? "done" : "open");
    const before = await other.evaluate((el) => el.scrollTop);
    assert.ok(
      await lane(id).evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop > 80;
      }),
      id + " lane must scroll",
    );
    assert.equal(await other.evaluate((el) => el.scrollTop), before);
    assert.deepEqual(await Promise.all([y(header("open")), y(header("done"))]), pair);
  }
  await $(p, 'menu-nav="calendar"').click();
  await $(p, 'calendar-level="week"').click();
  await $(p, "calendar-column").waitFor();
  const aligned = async () => {
    const bounds = await p.locator("[data-calendar-grid]").evaluate((grid) =>
      ["drill", "band", "column"].map((name) =>
        Array.from(grid.querySelectorAll("[data-calendar-" + name + "]"), (el) => {
          const b = el.getBoundingClientRect();
          return [b.left, b.right];
        }),
      ),
    );
    assert.equal(bounds[0].length, 7);
    for (const row of bounds.slice(1))
      for (let day = 0; day < 7; day++)
        for (const edge of [0, 1]) {
          assert.ok(Math.abs(row[day][edge] - bounds[0][day][edge]) < 1.1, JSON.stringify(bounds));
        }
  };
  await aligned();
  await p.setViewportSize({ width: 951, height: 669 });
  await p.waitForTimeout(300);
  await aligned();
  console.log(
    "PASS independent 48-card lanes with pinned headers, seven aligned Calendar headers at two widths",
  );
}
