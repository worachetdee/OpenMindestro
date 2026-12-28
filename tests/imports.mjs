import { appendRow } from "./assistant.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import {
  pack,
  restore,
  backup,
  rows,
  unpack,
  png,
  settings,
  receive,
  closeSettings,
  $,
} from "./files.mjs";

function file(name, text, mimeType = "text/markdown") {
  return { name, mimeType, buffer: Buffer.from(text) };
}
const photo = "https://photos.example.invalid/leaf.png";
const doc = "https://notes.example.invalid/paper";
export async function inputErrors(p) {
  const source = $(p, "import-files-input"),
    back = $(p, "import-back");
  await source.setInputFiles([file("Same.md", "One"), file("Same.md", "Two")]);
  await $(p, "import-error").waitFor();
  assert.match(await $(p, "import-error").innerText(), /same import path/);
  await back.click();
  await source.setInputFiles(file("Too large.md", Buffer.alloc(2 * 1024 * 1024 + 1, 88)));
  await $(p, "import-error").waitFor();
  assert.match(await $(p, "import-error").innerText(), /2 MiB/);
  await back.click();
  await source.setInputFiles([
    file("Broken.md", [255, 10, 0, 87]),
    file("Unknown.zip", "Not a ZIP", "application/zip"),
  ]);
  await $(p, "import-preview").waitFor();
  assert.equal(await $(p, "import-commit").isDisabled(), true);
  await back.click();
  await source.setInputFiles([
    file("Moss.md", "Green moss #wild\n\n![Foliage](" + photo + ")\n\n[More information](" + doc + ")"),
    file(
      "Flowers.html",
      '<html><head><title>Wild roses</title><script src="' +
        doc +
        '"></script></head><body><h1>Wild roses</h1><p>Pink roses beside the stream.</p><img src="' +
        photo +
        '" alt="Flower"><iframe src="' +
        doc +
        '"></iframe></body></html>',
      "text/html",
    ),
    file("Letter.txt", Buffer.from("\ufeffMorning walk 日本語 คำ", "utf16le"), "text/plain"),
  ]);
  await $(p, "import-preview").waitFor();
  assert.equal(await p.locator("[data-import-preview-item]").count(), 3);
  await $(p, "import-commit").click();
  await $(p, "note-title").waitFor();
  const packet = await unpack(await backup(p));
  const notes = rows(packet, "notes");
  assert.equal(notes.length, 3);
  assert.equal(notes.find((n) => n.title === "Letter").content_md, "Morning walk 日本語 คำ");
  assert.equal(rows(packet, "attachments").length, 0);
  for (const title of ["Moss", "Wild roses"]) {
    const note = notes.find((n) => n.title === title);
    assert.ok(note && note.content_md.includes(photo));
    await p.goto(new URL("/write/" + note.id, p.url()).href);
    await $(p, "remote-image").waitFor();
    assert.equal(await p.locator('img[src^="http"]').count(), 0);
    assert.equal(await p.locator("iframe").count(), 0);
    assert.equal(
      await $(p, "remote-image").getAttribute("data-remote-image"),
      "photos.example.invalid",
    );
  }
  console.log(
    "PASS duplicate path, file size and invalid text recovery, Unicode, Markdown and inert HTML",
  );
}

async function pickDirectory(p, folder) {
  await $(p, "import-directory-input").setInputFiles(folder);
  await $(p, "import-preview").waitFor();
}
async function folder() {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "local-notes-"));
  await fs.mkdir(path.join(dir, "Press"));
  await fs.writeFile(
    path.join(dir, "Press", "Chalk.md"),
    "---\nkind: task\nstatus: done\ngoal: true\ncreated: 2020-01-01T00:00:00Z\n---\n\nKeep the color chart. #proof\n\n![Dot](tile.png)",
  );
  await fs.writeFile(path.join(dir, "Press", "tile.png"), png);
  await fs.writeFile(path.join(dir, "Press", "Loose.md"), "Do not select this file.");
  await fs.writeFile(path.join(dir, "Press", "extra.png"), Buffer.from("invalid"));
  await fs.writeFile(path.join(dir, ".hidden.md"), "Do not select this file.");
  return dir;
}
async function extracted(zip) {
  const dest = await fs.mkdtemp(path.join(tmpdir(), "roundtrip-"));
  let off = 0;
  const files = [];
  while (zip.readUInt32LE(off) === 0x04034b50) {
    assert.equal(zip.readUInt16LE(off + 8), 0);
    const length = zip.readUInt32LE(off + 18);
    const nameLength = zip.readUInt16LE(off + 26);
    const start = off + 30 + nameLength + zip.readUInt16LE(off + 28);
    const name = zip.subarray(off + 30, off + 30 + nameLength).toString();
    assert.ok(!path.isAbsolute(name) && !name.split("/").includes(".."));
    const target = path.join(dest, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, zip.subarray(start, start + length));
    files.push(name);
    off = start + length;
  }
  assert.equal(zip.readUInt32LE(off), 0x02014b50);
  return { dest, files };
}
async function verifySelection(p) {
  const packet = await unpack(await backup(p));
  const notes = rows(packet, "notes");
  assert.equal(notes.length, 1);
  const n = notes[0];
  assert.deepEqual(
    [n.folder, n.kind, n.task_status, n.is_goal, n.created_at],
    ["Press", "task", "done", 1, Date.UTC(2020, 0, 1)],
  );
  assert.equal(rows(packet, "attachments").length, 1);
  assert.equal(rows(packet, "attachments")[0].bytes.hex, png.toString("hex"));
  assert.ok(n.content_md.includes("attachment://" + rows(packet, "attachments")[0].id));
  assert.equal(rows(packet, "note_tags")[0].tag, "proof");
}
export async function folderInput(p) {
  await pickDirectory(p, await folder());
  assert.equal(await p.locator("[data-import-preview-item]").count(), 2);
  await p.locator("[data-import-preview-item]").filter({ hasText: "Loose" }).locator("input").uncheck();
  await $(p, "import-commit").click();
  await $(p, "note-title").waitFor();
  await verifySelection(p);
  await settings(p);
  const zip = await receive(p, () => $(p, "export-markdown").click());
  await closeSettings(p);
  const { dest, files } = await extracted(zip);
  assert.equal(files.length, 2);
  assert.ok(files.includes("Press/Chalk.md"));
  console.log("PASS selective folder import, nested project, goal, tag, date and local image");
  return dest;
}
export async function roundTrip(p, dir) {
  await pickDirectory(p, dir);
  await $(p, "import-commit").click();
  await $(p, "note-title").waitFor();
  await verifySelection(p);
  console.log("PASS extracted Markdown and companion image reimported into an empty profile");
}

// Names that cannot be used literally as file paths must still round-trip.
const fileExamples = [
  [".Sketches", ".Press"],
  ["朝のスケッチ".repeat(22) + "🌱", "予定"],
  ["Window / light #2", "Wall"],
  ["Window : light #2", "Wall"],
  ["Window - light #2", "wall"],
  ["CON", "NUL"],
  ["Paper", null],
  ["Index", "Paper.md"],
  ['"Proof" #3?', "Press"],
  ["", null],
  ["Untitled", null],
];
export async function exportNames(p, empty) {
  const fixture = structuredClone(empty);
  fileExamples.forEach(([title, folder], i) =>
    appendRow(fixture, "notes", {
      id: "example-" + i,
      kind: "note",
      word_count: 2,
      is_goal: 0,
      archived: 0,
      created_at: Date.now() - 10000,
      updated_at: Date.now() - i,
      content_md: "Proof " + i,
      title,
      folder,
    }),
  );
  await restore(p, await pack(fixture));
  await settings(p);
  const zip = await receive(p, () => $(p, "export-markdown").click());
  const { dest, files } = await extracted(zip);
  assert.equal(files.length, fileExamples.length);
  assert.equal(new Set(files.map((f) => f.normalize().toLowerCase())).size, files.length);
  for (const name of files)
    for (const segment of name.split("/")) {
      assert.ok(!segment.startsWith(".") && !/^(?:con|nul)(\.|$)/i.test(segment), name);
      assert.ok(Buffer.byteLength(segment) < 256, name);
    }
  return dest;
}
export async function reimportNames(p, dir) {
  await pickDirectory(p, dir);
  assert.equal(await p.locator("[data-import-preview-item]").count(), fileExamples.length);
  await $(p, "import-commit").click();
  await $(p, "note-title").waitFor();
  const notes = rows(await unpack(await backup(p)), "notes");
  assert.equal(notes.length, fileExamples.length);
  fileExamples.forEach(([title, folder], i) => {
    const n = notes.find((n) => n.content_md === "Proof " + i);
    assert.ok(n, "Proof " + i);
    assert.deepEqual([n.title, n.folder], [title, folder]);
  });
  console.log(
    "PASS Markdown ZIP names, hidden and reserved paths, long Unicode titles, case collisions and reimport",
  );
}

export async function largeImport(p) {
  const files = Array.from({ length: 202 }, (_, i) =>
    file(
      "Walk " + String(i).padStart(3, "0") + ".md",
      "Sketch number " + i + (i === 201 ? "\n\n![Lost](tile.png)" : ""),
    ),
  );
  files.push(file("Wrong encoding.md", [255, 0, 88]));
  const select = async () => {
    await $(p, "import-files-input").setInputFiles(files);
    await $(p, 'import-session-phase="review"').waitFor();
    assert.equal(await p.locator("[data-import-session-select]").count(), 50);
    await $(p, 'import-session-select="0"').uncheck();
    await p.getByRole("button", { name: "Next", exact: true }).click();
    await $(p, 'import-session-select="50"').waitFor();
    await $(p, "import-session-start").click();
  };
  await select();
  await $(p, "note-title").waitFor({ timeout: 25000 });
  assert.equal(await $(p, "note-title").inputValue(), "Walk 001");
  const summary = $(p, "import-summary");
  assert.equal(await summary.count(), 1, "Import issues must be visible after the workspace opens");
  const getReport = async (area) =>
    JSON.parse((await receive(p, () => area.locator("[data-import-report]").click())).toString());
  const first = await getReport(summary);
  assert.deepEqual(
    [first.imported, first.skipped, first.notSelected, first.unreadable, first.warnings],
    [201, 0, 1, ["Wrong encoding.md"], [{ path: "Walk 201.md", reference: "tile.png" }]],
  );
  await $(p, "import-dismiss").click();
  await summary.waitFor({ state: "hidden" });
  await settings(p);
  assert.deepEqual(await getReport($(p, "last-import")), first);
  await $(p, "settings-import").click();
  await select();
  await $(p, 'import-session-phase="done"').waitFor({ timeout: 25000 });
  const second = await getReport($(p, "import-center-dialog"));
  assert.equal(second.imported, 0);
  assert.equal(second.skipped, 201);
  await p.reload();
  await $(p, "settings-import").waitFor();
  assert.equal(await $(p, "last-import").count(), 0);
  const notes = rows(await unpack(await backup(p, true)), "notes");
  assert.equal(notes.length, 201);
  assert.ok(!notes.some((n) => n.title === "Walk 000"));
  assert.ok(notes.some((n) => n.title === "Walk 201" && n.content_md.includes("tile.png")));
  console.log(
    "PASS two batches, selected files, unreadable text, missing image, session report, repeat and reload",
  );
}

export async function missingPicture(p) {
  await $(p, "import-files-input").setInputFiles(
    file(
      "Canal.md",
      "Trace the path along the canal and cross at the footbridge.\n\n![Bridge](lost.png)",
    ),
  );
  await $(p, "import-preview").waitFor();
  await $(p, "import-commit").click();
  const summary = $(p, "import-summary");
  await summary.waitFor();
  assert.match(await summary.innerText(), /Missing images 1/);
  const image = p.locator(".tiptap figure[data-image]").first();
  await image.waitFor();
  assert.match(await image.innerText(), /Could not load this image/);
  assert.match(await image.innerText(), /Bridge/);
  await image.locator("[data-missing-image]").click();
  const remove = image.locator('[data-imgtool="imgDel"]');
  await remove.focus();
  assert.equal(await image.locator('[data-imgtool="img75"]').isVisible(), false);
  const previous = p.locator(".tiptap p").first();
  const above = await previous.boundingBox();
  const tools = await image.locator(".tabletools-inner").boundingBox();
  assert.ok(tools.y >= above.y + above.height && tools.x >= 0 && tools.x + tools.width <= 390);
  await remove.press("Enter");
  await image.waitFor({ state: "hidden" });
  await $(p, 'save-state="saved"').waitFor();
  await p.reload();
  await previous.waitFor();
  assert.match(await previous.innerText(), /footbridge/);
  assert.equal(await image.count(), 0);
  console.log(
    "PASS compact missing image, clear preceding text, keyboard deletion, autosave and reopen",
  );
}
