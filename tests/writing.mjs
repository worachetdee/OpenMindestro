import assert from "node:assert/strict";
import { $, backup, closeSettings, settings, rows, toolbarAction, unpack } from "./files.mjs";
const body = (p) => p.locator(".tiptap[contenteditable=true]").first();
const ready = async (p) => $(p, 'save-state="saved"').waitFor();
async function restoreVersion(p, match) {
  await toolbarAction(p, "history-open");
  const v = p.locator("[data-revision]").filter({ hasText: match }).first();
  assert.equal(await $(p, "history-drawer").getAttribute("data-history-drawer"), "pane");
  await v.click();
  const submit = $(p, "restore-version");
  await submit.click();
  await submit.click();
  await $(p, "history-drawer").waitFor({ state: "hidden" });
  await ready(p);
}
async function trash(p) {
  await toolbarAction(p, "note-files");
  await $(p, "note-trash").click();
  await $(p, "note-trash").click();
  await $(p, "draft-editor").waitFor();
  await settings(p, "trash");
}
export async function writeMore(p) {
  await $(p, "onboarding-next").click();
  await p.waitForFunction(() => document.activeElement?.isContentEditable);
  await p.keyboard.insertText("Draw the lighthouse from the cove.");
  const title = $(p, "note-title");
  await title.fill("First sketch");
  await title.press("Control+s");
  await ready(p);
  await $(p, "note-project").click();
  await $(p, "folder-new").click();
  await $(p, "folder-new-input").fill("Coast/Studies");
  await $(p, "folder-new-input").press("Enter");
  await $(p, 'note-project="Coast/Studies"').waitFor();
  await title.fill("Second sketch");
  await body(p).fill("Move the horizon. #coast #ภาพ");
  await body(p).press("Control+s");
  await ready(p);
  const initial = await unpack(await backup(p));
  const count = rows(initial, "note_revisions").length;
  assert.ok(count > 0);
  const note = rows(initial, "notes")[0];
  assert.equal(note.folder, "Coast/Studies");
  assert.deepEqual(
    rows(initial, "note_tags")
      .map((t) => t.tag)
      .sort(),
    ["coast", "ภาพ"],
  );
  await restoreVersion(p, "First sketch");
  assert.equal(await title.inputValue(), "First sketch");
  assert.equal(await body(p).innerText(), "Draw the lighthouse from the cove.");
  const next = await unpack(await backup(p));
  assert.equal(rows(next, "note_revisions").length, count + 1);
  assert.equal(rows(next, "note_revisions").filter((v) => v.cause === "restore").length, 1);
  assert.equal(rows(next, "note_tags").length, 0);
  await restoreVersion(p, "Second sketch");
  await p.reload();
  await title.waitFor();
  assert.equal(await title.inputValue(), "Second sketch");
  assert.equal(await body(p).innerText(), "Move the horizon. #coast #ภาพ");
  await $(p, "search-open").click();
  await $(p, "search-palette").fill("project:studies #coast horizon");
  await p.getByRole("option", { name: /Second sketch/ }).click();
  await $(p, "search-overlay").waitFor({ state: "hidden" });
  console.log(
    "PASS nested project, Thai tags, search, Ctrl+S, one history restore point and reverse restore",
  );
  await trash(p);
  await $(p, 'restore-note="' + note.id + '"').click();
  await $(p, "restore-note").waitFor({ state: "hidden" });
  await closeSettings(p);
  await p.goto(new URL("/write/" + note.id, p.url()).href);
  await title.waitFor();
  assert.equal(await title.inputValue(), "Second sketch");
  assert.equal(await body(p).innerText(), "Move the horizon. #coast #ภาพ");
  await trash(p);
  await $(p, "purge-note").click();
  await $(p, "restore-note").waitFor();
  await $(p, "purge-note").click();
  await $(p, "purge-note").waitFor({ state: "hidden" });
  await closeSettings(p);
  const empty = await unpack(await backup(p));
  for (const table of ["notes", "note_tags", "note_revisions", "links"])
    assert.equal(rows(empty, table).length, 0, table);
  console.log("PASS confirmed trash, restore, guarded permanent deletion and associated records");
}
export async function markdown(p) {
  const raw =
    "## Ride notes\n\nPack **two** tools. [[Trip checklist]] #bike\n\n- [ ] Oil the chain\n- [x] Fill water bottles\n\n| Item | Count |\n| --- | --- |\n| Lamp | 2 |\n| Pump | 1 |\n";
  await $(p, "import-files-input").setInputFiles([
    { name: "Checklist.md", mimeType: "text/markdown", buffer: Buffer.from(raw) },
    {
      name: "Trip checklist.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("Keep the wheels turning."),
    },
  ]);
  await $(p, "import-preview").waitFor();
  await $(p, "import-commit").click();
  await $(p, "note-title").waitFor();
  const data = await unpack(await backup(p));
  const note = rows(data, "notes").find((n) => n.title === "Checklist");
  const trip = rows(data, "notes").find((n) => n.title === "Trip checklist");
  const go = async (id) => {
    await p.goto(new URL("/write/" + id, p.url()).href);
    await $(p, "note-title").waitFor();
  };
  await go(trip.id);
  const back = $(p, 'linked-note="' + note.id + '"');
  await back.click();
  await body(p).locator("h2").waitFor();
  assert.equal(new URL(p.url()).pathname, "/write/" + note.id);
  await p.reload();
  await body(p).locator("h2").waitFor();
  await p.goBack();
  await $(p, 'linked-note="' + note.id + '"').waitFor();
  await p.goForward();
  await body(p).locator("h2").waitFor();
  assert.equal(await body(p).locator("strong").innerText(), "two");
  assert.equal(await body(p).locator("table tr").count(), 3);
  const items = body(p).locator("input[type=checkbox]");
  assert.equal(await items.count(), 2);
  assert.equal(await items.nth(1).isChecked(), true);
  await items.nth(0).click();
  await ready(p);
  await go(note.id);
  assert.equal(await items.first().isChecked(), true);
  assert.equal(await body(p).locator("table tr").count(), 3);
  await p.locator("button[data-note-kind]").click();
  await $(p, 'note-type-option="goal"').click();
  await $(p, "task-status").waitFor();
  await go(trip.id);
  await p.locator("button[data-note-kind]").click();
  await $(p, 'note-type-option="task"').click();
  await $(p, "task-priority").click();
  await $(p, 'task-priority-option="high"').click();
  await $(p, 'task-priority="high"').waitFor();
  await $(p, "task-goal").click();
  await $(p, 'task-goal-option="Checklist"').click();
  await p.locator("[data-task-goal]").filter({ hasText: "Checklist" }).waitFor();
  const result = await unpack(await backup(p));
  const children = rows(result, "notes").filter((n) => n.goal_id === note.id);
  assert.equal(children.length, 1);
  assert.equal(children[0].priority, "high");
  assert.equal(children[0].id, trip.id);
  assert.equal(rows(result, "links").length, 1);
  console.log(
    "PASS wiki backlinks, Markdown table, rich text, checklist toggle, priority and task-to-goal link",
  );
  await $(p, 'menu-nav="tasks"').click();
  await $(p, "columns-open").click();
  await $(p, "column-template").click();
  await $(p, "columns-save").click();
  await p.waitForFunction(() => document.querySelectorAll("[data-column-title]").length > 2);
  const names = await p.locator("[data-column-title]").allInnerTexts();
  await p.reload();
  await $(p, "column-title").waitFor();
  assert.deepEqual(await p.locator("[data-column-title]").allInnerTexts(), names);
  console.log("PASS board template survives reload and backlinks follow browser history");
  await go(trip.id);
  await trash(p);
  await $(p, "purge-note").click();
  await $(p, "purge-note").click();
  await $(p, "purge-note").waitFor({ state: "hidden" });
  await $(p, 'settings-tab="data"').click();
  await $(p, "settings-import").click();
  await $(p, "import-files-input").setInputFiles({
    name: "Trip checklist.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("Keep the wheels turning."),
  });
  await p.locator("[data-import-preview-item][data-import-duplicate=new]").waitFor();
  await $(p, "import-commit").click();
  await $(p, "settings-dialog").waitFor({ state: "hidden" });
  assert.equal(await $(p, "note-title").inputValue(), "Trip checklist");
  assert.equal(await body(p).innerText(), "Keep the wheels turning.");
  console.log("PASS re-import after permanent deletion removes stale import receipts");
}

export async function freshEditor(p) {
  await $(p, "onboarding-next").click();
  const title = $(p, "note-title");
  await p.waitForFunction(() => document.activeElement?.isContentEditable);
  await $(p, "draft-banner").waitFor();
  const assertDraft = async () => {
    await $(p, "draft-editor").waitFor();
    assert.equal(await $(p, "editor-tools").count(), 0);
    assert.equal(await $(p, "editor-status").count(), 0);
    assert.equal(await title.getAttribute("placeholder"), "Untitled");
    assert.match(await body(p).locator("p").first().getAttribute("data-placeholder"), /^Start writing/);
    const t = await title.boundingBox(),
      b = await $(p, "draft-page").boundingBox(),
      a = await $(p, "template-open").boundingBox();
    assert.ok(t && b && a && t.y < 190 && t.y < b.y && b.height < 80 && a.y > b.y && a.y < 300);
    assert.ok(t.width > 600 && t.x === b.x && a.x === t.x && b.width === t.width);
    assert.equal(
      await $(p, "draft-page").evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgba(0, 0, 0, 0)",
    );
  };
  await assertDraft();
  await title.fill("   ");
  await assertDraft();
  await p.reload();
  await p.waitForFunction(() => document.activeElement?.isContentEditable);
  await assertDraft();
  await title.focus();
  const input = await title.elementHandle();
  const doc = await body(p).elementHandle();
  await p.keyboard.type("Paper houses", { delay: 14 });
  assert.equal(await input.evaluate((el) => document.activeElement === el), true);
  await p.keyboard.press("Enter");
  await p.waitForFunction((el) => el === document.activeElement, doc);
  await p.keyboard.type("Fold the corners.", { delay: 12 });
  await $(p, "editor-tools").waitFor();
  await $(p, "draft-greet").waitFor({ state: "detached" });
  await ready(p);
  await p.reload();
  await ready(p);
  assert.equal(await title.inputValue(), "Paper houses");
  assert.equal(await body(p).innerText(), "Fold the corners.");
  const snapshot = await unpack(await backup(p));
  assert.equal(rows(snapshot, "notes").length, 1);
  console.log(
    "PASS empty draft layout, whitespace, title-first birth, stable title and body focus, exact reload",
  );

  // Enter the next edit after the journal clears but before React can render the
  // saved note. Ordinary keyboard timing only hits this window intermittently.
  for (const [field, start, end] of [
    [title, " at", " dusk"],
    [body(p), " Add", " windows."],
  ]) {
    await field.focus();
    await p.keyboard.press("Control+End");
    await p.evaluate((suffix) => {
      const onSave = () => {
        if (Object.keys(localStorage).some((key) => key.startsWith("om-recovery-v1:"))) return;
        window.removeEventListener("om:draft-recovery", onSave);
        queueMicrotask(() => document.execCommand("insertText", false, suffix));
      };
      window.addEventListener("om:draft-recovery", onSave);
    }, end);
    await p.keyboard.insertText(start);
    await p.waitForFunction((suffix) => {
      const input = document.activeElement;
      return (input?.value ?? input?.innerText)?.endsWith(suffix);
    }, end);
    await $(p, 'save-state="pending"').waitFor({ state: "hidden" });
    assert.equal(await $(p, "save-state").getAttribute("data-save-state"), "saved");
  }
  await p.reload();
  await ready(p);
  assert.equal(await title.inputValue(), "Paper houses at dusk");
  assert.equal(await body(p).innerText(), "Fold the corners. Add windows.");
  console.log("PASS title and body edits at the instant a save finishes survive reload");
}
