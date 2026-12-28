import assert from "node:assert/strict";
import { $, pack, restore, twoNotes } from "./files.mjs";
import { appendRow } from "./assistant.mjs";

// Exercise the real scan and reminders together. A single screenshot of
// the resting state cannot catch a jump while the scan runs.
export async function desktopHeader(p, empty) {
  const populated = !!empty;
  if (populated) {
    const data = structuredClone(empty);
    const now = Date.now();
    const common = { is_goal: 0, archived: 0, created_at: now, updated_at: now };
    for (const [i, file] of twoNotes.entries()) {
      appendRow(data, "notes", {
        ...common,
        id: "library-" + i,
        kind: "note",
        title: file.name.slice(0, -3),
        word_count: 12,
        content_md: file.buffer.toString(),
      });
    }
    appendRow(data, "notes", {
      ...common,
      id: "paper",
      kind: "task",
      title: "Pick up paper",
      word_count: 0,
      content_md: "",
      task_status: "open",
      due_at: now - 86400000,
    });
    await restore(p, await pack(data));
    await $(p, 'bell-dot="warn"').waitFor();
  } else {
    await $(p, "onboarding-next").click();
  }
  await $(p, 'workspace-activity="ready"').waitFor();
  for (const width of [1440, 768]) {
    await p.setViewportSize({ width, height: 820 });
    await p.evaluate(() => document.fonts.ready);
    let initial;
    for (const route of ["notes", "mind", "notes", "tasks", "calendar", "mind"]) {
      await $(p, 'menu-nav="' + route + '"').click();
      await p.waitForFunction(
        (route) =>
          location.pathname === "/" + route &&
          document
            .querySelector("[data-tab-heading] :is(h1,[data-space-title])")
            ?.textContent.toLowerCase() === route,
        route,
      );
      // Let the canvas header measure the space beside the sidebar.
      await p.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      const position = await p.evaluate(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y, width, height];
        };
        return {
          topbar: box("[data-topbar]"),
          sidebar: box("[data-side-drawer]").slice(0, 2),
          heading: box("[data-tab-heading] :is(h1,[data-space-title])").slice(0, 2),
          controls: ["workspace-activity", "workspace-spark", "bell-open", "search-open"].map((key) =>
            box("[data-topbar] [data-" + key + "]"),
          ),
        };
      });
      assert.equal(position.topbar[3], 40);
      const all = position.controls;
      for (const [i, [x, y, w, h]] of all.entries()) {
        assert.ok(y >= 0 && y + h <= 40 && x > 0 && x + w <= width && w >= 24 && h >= 24);
        if (i) assert.equal(x - all[i - 1][0] - all[i - 1][2], 16);
      }
      assert.equal(await p.locator("[data-workspace-spark]").count(), 1);
      initial ??= position;
      assert.deepEqual(position, initial, route + " at " + width);
    }
    await $(p, "workspace-activity").click();
    await $(p, "review-toggle").click();
    await $(p, 'workspace-activity="paused"').waitFor();
    const samples = await p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const el = document.querySelector("[data-workspace-activity]");
          const states = [];
          const measure = () => {
            const { x, y, width, height } = el.getBoundingClientRect();
            const phase = el.dataset.workspaceActivity;
            states.push({
              phase,
              box: [x, y, width, height],
              label: el.querySelector("[data-review-label]").textContent,
              name: el.getAttribute("aria-label"),
              tip: el.title,
              progress: el.querySelector("progress")
                ? getComputedStyle(el.querySelector("progress")).position
                : null,
            });
            if (phase === "ready") {
              observer.disconnect();
              clearTimeout(timeout);
              resolve(states);
            }
          };
          const observer = new MutationObserver(measure);
          const timeout = setTimeout(() => {
            observer.disconnect();
            reject(new Error("Organization did not complete"));
          }, 10000);
          observer.observe(el, {
            childList: true,
            subtree: true,
            attributes: true,
            characterData: true,
          });
          measure();
          document.querySelector("[data-review-toggle]").click();
        }),
    );
    assert.ok(samples.some((s) => s.phase === "scanning"));
    for (const state of samples) {
      assert.deepEqual(state.box, initial.controls[0], state.phase);
      assert.equal(state.label, "Review");
      assert.equal(state.name, state.tip);
      if (state.phase === "scanning") {
        assert.equal(state.progress, "absolute");
        assert.match(state.name, /Checking/);
      }
    }
    if (populated) assert.match(samples.at(-1).tip, /Review · [1-9]/);
    await $(p, "review-close").click();
    await $(p, "workspace-review").waitFor({ state: "hidden" });
  }
  console.log(
    "PASS stable desktop heading, sidebar, Review scan, Sparks and bell at 1440px and 768px",
    populated ? "with suggestions and a reminder" : "empty",
  );
}
