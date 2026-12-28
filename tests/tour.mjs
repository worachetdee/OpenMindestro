import assert from "node:assert/strict";
import { $, backup, unpack, rows, settings } from "./files.mjs";
export async function tour(p) {
  await $(p, "setup-tour").check();
  await $(p, "onboarding-next").click();
  await $(p, "tour-add").click();
  await $(p, "tour-added").waitFor();
  await $(p, "tour-skip").click();
  await $(p, "tour").waitFor({ state: "hidden" });
  const writing = p.locator(".tiptap[contenteditable=true]").first();
  assert.equal(await $(p, "note-title").inputValue(), "Garden path");
  await writing.click();
  await p.keyboard.press("Control+End");
  await p.keyboard.insertText(" Sketch reflections.");
  await p.locator('[data-save-state="saved"]').first().waitFor();
  await settings(p, "help");
  await $(p, "tour-start").click();
  await $(p, "tour").waitFor();
  assert.equal(await $(p, "tour").getAttribute("data-tour"), "notes");
  assert.equal(await $(p, "tour-add").count(), 0);
  for (const step of ["capture", "review", "spark", "mind", "tasks", "finish"]) {
    await $(p, "tour-next").click();
    assert.equal(await $(p, "tour").getAttribute("data-tour"), step);
    if (step === "spark") {
      await $(p, "tour-example").click();
      await p.locator("#tour-idea").waitFor();
    }
  }
  await $(p, "tour-protected").waitFor();
  await p.locator("[data-tour-choice=trash]").check();
  await $(p, "tour-finish").click();
  await $(p, "tour").waitFor({ state: "hidden" });
  await p.reload();
  assert.match(await writing.innerText(), /Sketch reflections/);
  const packet = await unpack(await backup(p));
  assert.deepEqual(
    rows(packet, "notes")
      .filter((n) => n.deleted_at)
      .map((n) => n.title),
    ["Pocket sketchbook"],
  );
  assert.deepEqual(
    rows(packet, "notes")
      .filter((n) => !n.deleted_at)
      .map((n) => n.title),
    ["Garden path"],
  );
  assert.equal(rows(packet, "tutorial").length, 0);
  console.log("PASS opt-in tour, skip, replay, cleanup only untouched notes and reopen edits");
}
