import assert from "node:assert/strict";
import { $, backup, receive, rows, unpack } from "./files.mjs";

export async function gallery(p) {
  await $(p, "onboarding-next").click();
  await $(p, "template-open").click();
  await $(p, "template-search").fill("Journal");
  await p.locator('[data-template="journal"]').click();
  await $(p, "template-use").click();
  await $(p, "template-modal").waitFor({ state: "hidden" });
  await p.waitForFunction(() => document.querySelector("[data-note-title]")?.value === "");
  await $(p, "note-title").fill("Greenhouse");
  await p.locator('[data-save-state="saved"]').first().waitFor();
  const prose = p.locator(".tiptap[contenteditable=true]").first();
  assert.match(await prose.innerText(), /Today/);
  assert.doesNotMatch(await prose.innerText(), /\{date\}/);
  const options = async (control = "note-files") => {
    if (
      !(await $(p, control).evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <=
          document.querySelector("[data-toolbar]").getBoundingClientRect().bottom,
      ))
    )
      await $(p, "toolbar-more").click();
    await $(p, control).click();
  };
  await options("download-menu");
  const plain = await receive(p, () => $(p, 'download="txt"').click());
  assert.match(plain.toString(), /Today/);
  assert.doesNotMatch(plain.toString(), /## Today/);
  await options("download-menu");
  const copy = await receive(p, () => $(p, "download-note").click());
  assert.match(copy.toString(), /## Today/);
  await options();
  await $(p, "template-save").click();
  await $(p, "template-title").fill("Greenhouse journal");
  await $(p, "template-confirm").click();
  await $(p, "template-user").click();
  await $(p, "template-use").click();
  await $(p, "template-modal").waitFor({ state: "hidden" });
  await p.waitForFunction(() => document.querySelector("[data-note-title]")?.value === "");
  await $(p, "note-title").fill("Seed trays");
  await p.locator('[data-save-state="saved"]').first().waitFor();
  await p.reload();
  await $(p, "note-title").waitFor();
  assert.equal(await $(p, "note-title").inputValue(), "Seed trays");
  const data = await unpack(await backup(p));
  const notes = rows(data, "notes");
  assert.equal(notes.length, 3);
  assert.equal(notes.find((n) => n.title === "Greenhouse journal").folder, "Templates");
  assert.equal(
    notes.find((n) => n.title === "Seed trays").content_md,
    notes.find((n) => n.title === "Greenhouse").content_md,
  );
  console.log("PASS built-in and personal templates, date substitution and Markdown handoff");
}
