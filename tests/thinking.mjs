import assert from "node:assert/strict";
import { appendRow } from "./assistant.mjs";
import { $, backup, rows, unpack, restore, pack } from "./files.mjs";

export async function thinking(p, empty) {
  const packet = structuredClone(empty);
  const shared = "Cut stencil shapes from card for the evening print workshop. #linocut";
  const notes = [
    ["Print night", shared],
    ["Planning copy", shared],
    ["Inks", "For the evening print workshop bring blue ink and a clean roller. #linocut"],
  ];
  for (const [i, [title, text]] of notes.entries()) {
    appendRow(packet, "notes", {
      id: "print" + i,
      title,
      kind: "note",
      content_md: text,
      word_count: text.split(" ").length,
      is_goal: 0,
      archived: 0,
      created_at: Date.now() - 50000,
      updated_at: Date.now() - i * 5000,
    });
  }
  await restore(p, await pack(packet));
  await $(p, 'workspace-activity="ready"').click();
  await $(p, 'review-tab="topics"').click();
  const topic = p.locator("[data-review-topic]").first();
  await topic.waitFor();
  assert.equal(await topic.locator("[data-review-select]").count(), 3);
  await $(p, "review-folder").fill("Print studio");
  await $(p, "review-all").click();
  await $(p, "review-move").click();
  await $(p, "review-undo").waitFor();
  await $(p, "review-undo").click();
  await $(p, "review-undo").waitFor({ state: "hidden" });
  await $(p, 'workspace-activity="ready"').waitFor();
  await $(p, 'review-tab="copies"').click();
  await $(p, "review-copy").waitFor();
  assert.equal(await p.locator("[data-review-copy] [data-review-open-note]").count(), 2);
  await $(p, "review-dismiss").click();
  await $(p, "review-copy").waitFor({ state: "hidden" });
  await $(p, "review-close").click();
  const moved = await unpack(await backup(p));
  assert.equal(rows(moved, "notes").length, 3);
  assert.ok(rows(moved, "notes").every((note) => note.folder === null && note.deleted_at === null));
  await p.reload();
  await $(p, 'workspace-activity="ready"').click();
  await $(p, 'review-tab="copies"').click();
  assert.equal(await p.locator("[data-review-copy]").count(), 0);
  await $(p, "review-close").click();
  console.log("PASS local topic filing, undo, persistent duplicate dismissal without content loss");

  const bodyToEdit = p.locator(".tiptap[contenteditable=true]").first();
  await $(p, "workspace-activity").click();
  await $(p, "review-toggle").click();
  await $(p, 'workspace-activity="paused"').waitFor();
  await $(p, "review-close").click();
  await $(p, "workspace-spark").click();
  await $(p, "spark-idea").waitFor();
  assert.equal(await p.locator("[data-spark-source]").count(), 2);
  await $(p, "review-close").click();
  await $(p, "workspace-activity").click();
  await $(p, "review-toggle").click();
  await $(p, 'workspace-activity="ready"').waitFor();
  await $(p, "review-close").click();
  for (const id of ["print0", "print1"]) {
    await p.goto(new URL("/write/" + id, p.url()).href);
    await bodyToEdit.waitFor();
    await $(p, 'workspace-activity="ready"').waitFor();
    await bodyToEdit.click();
    await p.keyboard.press("Control+End");
    await p.keyboard.insertText(" Book one extra table.");
    await $(p, 'save-state="saved"').waitFor();
  }
  await $(p, "workspace-activity").click();
  await $(p, 'review-tab="copies"').click();
  await $(p, "review-copy").waitFor();
  await $(p, "review-close").click();
  console.log("PASS manual Sparks while paused and new duplicate detected after a live note edit");

  await $(p, 'menu-nav="mind"').click();
  await p.locator("[data-mind-ready=true]").waitFor();
  const stats = $(p, "space-stats");
  await stats.filter({ hasText: /3 nodes/i }).waitFor();
  await $(p, 'mind-view="field"').click();
  await $(p, "deepfield-stage").waitFor();
  await $(p, "deepfield-connectors").click();
  await $(p, "map-reset").click();
  await p.reload();
  await $(p, "deepfield-stage").waitFor();
  await $(p, 'mind-view="map"').click();
  await $(p, "deepfield-stage").waitFor({ state: "hidden" });
  await $(p, "space-new").click();
  await $(p, "space-new-project").click();
  await $(p, "new-project-input").fill("..");
  await $(p, "new-project-input").press("Enter");
  await p.locator("[data-new-project-panel] [aria-invalid=true]").waitFor();
  await $(p, "new-project-input").fill("Paper studio");
  await $(p, "new-project-input").press("Enter");
  await $(p, "new-project-panel").waitFor({ state: "hidden" });
  await p.getByText("Paper studio", { exact: true }).first().waitFor();
  await $(p, "space-new").click();
  await $(p, "space-new-note").click();
  await $(p, "editor-scroll").waitFor();
  const body = p.locator(".tiptap[contenteditable=true]").first();
  await body.click();
  await p.keyboard.insertText("Test the blue ink before the print workshop");
  await $(p, "note-title").fill("Roller practice");
  await $(p, 'save-state="saved"').waitFor();
  const after = await unpack(await backup(p));
  assert.equal(rows(after, "notes").find((n) => n.title === "Roller practice")?.folder, "Paper studio");
  console.log("PASS Mind map and field, persistent view switch, project creation and scoped note");
  const notesUrl = new URL("/notes", p.url()).href;
  await p.goto(notesUrl);
  await $(p, 'project-card="Paper studio"').click();
  await $(p, 'notes-scope="Paper studio"').waitFor();
  await $(p, "notes-tab-new").click();
  await $(p, "notes-tab-new-task").click();
  await $(p, 'task-status="open"').waitFor();
  await $(p, 'note-project="Paper studio"').waitFor();
  await $(p, "note-title").fill("Order paper");
  await $(p, 'save-state="saved"').waitFor();
  const scoped = rows(await unpack(await backup(p)), "notes").filter(
    (n) => n.folder === "Paper studio",
  );
  assert.equal(scoped.length, 2);
  assert.equal(scoped.find((n) => n.title === "Order paper")?.kind, "task");
  await p.goto(notesUrl);
  await $(p, 'folder-more="Paper studio"').click();
  await $(p, 'menu-item="delete-project"').click();
  await $(p, "project-delete-confirm").click();
  await $(p, 'folder-card="Paper studio"').waitFor({ state: "hidden" });
  await p.reload();
  await $(p, "notes-tab-new").waitFor();
  const result = await unpack(await backup(p));
  for (const source of scoped)
    assert.equal(rows(result, "notes").find((n) => n.id === source.id)?.folder, null);
  assert.ok(rows(result, "folders").find((r) => r.name === "Paper studio")?.deleted_at);
  console.log("PASS project task creation and project removal keep both notes after restart");
}
