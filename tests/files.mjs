import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { compactDecrypt, CompactEncrypt } from "jose";
export const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
export const secret = "Fictional test 12 🌱";
export const twoNotes = [
  {
    name: "River walk.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "Sketch the footbridge for our lantern festival. Riverbank lantern festival #riverwalk\n",
    ),
  },
  {
    name: "Lantern workshop.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "Plan a lantern festival workshop near the footbridge. Riverbank lantern festival #riverwalk\n",
    ),
  },
];
export const $ = (p, key) => p.locator("[data-" + key + "]").first();
// Overflow folds related controls together. A button can be hidden on
// the first line, or visible below it while the toolbar is expanded.
export async function toolbarAction(p, key) {
  const button = $(p, key);
  await button.waitFor({ state: "attached" });
  if (!(await button.isVisible())) {
    const more = $(p, "toolbar-more");
    if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
  }
  await button.click();
}

export async function receive(p, click) {
  const [file] = await Promise.all([p.waitForEvent("download"), click()]);
  return readFile(await file.path());
}
export async function unpack(data) {
  const { plaintext, protectedHeader } = await compactDecrypt(data.toString(), Buffer.from(secret), {
    keyManagementAlgorithms: ["PBES2-HS512+A256KW"],
    contentEncryptionAlgorithms: ["A256GCM"],
    maxPBES2Count: 220000,
  });
  assert.equal(protectedHeader.typ, "openmindestro-backup+jwe");
  const archive = JSON.parse(Buffer.from(plaintext).toString());
  assert.equal(createHash("sha256").update(archive.payload).digest("hex"), archive.sha256);
  return JSON.parse(archive.payload);
}
export const table = (archive, name) => archive.snapshot.tables.find((t) => t.name === name);
export const rows = (archive, name) => {
  const t = table(archive, name);
  return t.rows.map((row) => Object.fromEntries(t.columns.map((key, i) => [key, row[i]])));
};
export async function pack(data, encrypted = false) {
  const payload = JSON.stringify(data);
  const sha256 = createHash("sha256").update(payload).digest("hex");
  const archive = Buffer.from(
    JSON.stringify({
      format: data.snapshot.format.replace("vault", "backup"),
      version: 1,
      payload,
      sha256,
    }),
  );
  if (!encrypted) return archive;
  return Buffer.from(
    await new CompactEncrypt(archive)
      .setProtectedHeader({
        alg: "PBES2-HS512+A256KW",
        enc: "A256GCM",
        typ: "mindestro-backup+jwe",
        mbv: 1,
      })
      .setKeyManagementParameters({ p2c: 220000, p2s: crypto.getRandomValues(new Uint8Array(16)) })
      .encrypt(Buffer.from(secret)),
  );
}
export async function settings(p, topic = "data") {
  await p.locator("[data-profile-settings]:visible").first().click();
  await p.locator('[data-settings-tab="' + topic + '"]').click();
  await p.locator('[data-settings-pane="' + topic + '"]').waitFor();
}
export async function closeSettings(p) {
  await $(p, "settings-close").click();
  await $(p, "settings-dialog").waitFor({ state: "hidden" });
}
export async function backup(p, opened = false) {
  if (!opened) await settings(p);
  await $(p, "backup-open").click();
  await $(p, "backup-password").fill(secret);
  await $(p, "backup-repeat").fill(secret);
  const archive = await receive(p, () => $(p, "backup-submit").click());
  assert.ok(!archive.includes("footbridge"));
  assert.ok(!archive.includes("River walk"));
  await $(p, "backup-password").waitFor({ state: "hidden" });
  await closeSettings(p);
  return archive;
}
export async function reviewFile(p, buffer, pwd = secret) {
  await $(p, "backup-file").setInputFiles({
    name: "sample.om-backup",
    mimeType: "application/octet-stream",
    buffer,
  });
  await $(p, "backup-password").fill(pwd);
  await $(p, "backup-submit").click();
}
export async function restore(p, archive, pwd = secret) {
  await $(p, "setup-restore").click();
  await reviewFile(p, archive, pwd);
  await $(p, "backup-preview").waitFor();
  await $(p, "backup-submit").click();
  await $(p, "note-title").waitFor();
}
export async function importPair(p) {
  await $(p, "import-files-input").setInputFiles(twoNotes);
  await $(p, "import-preview").waitFor();
  assert.equal(await p.locator("[data-import-preview-item][data-import-duplicate=new]").count(), 2);
  await $(p, "import-commit").click();
  await $(p, "note-title").waitFor();
  await p.locator(".tiptap[contenteditable=true]").filter({ hasText: "footbridge" }).first().waitFor();
  assert.match(await $(p, "note-title").inputValue(), /River walk|Lantern workshop/);
  console.log("PASS import preview opens the first note");
}
export async function repeatPair(p) {
  await settings(p);
  await $(p, "settings-import").click();
  await $(p, "import-files-input").setInputFiles(twoNotes);
  await $(p, "import-preview").waitFor();
  assert.equal(await p.locator("[data-import-preview-item][data-import-duplicate=exact]").count(), 2);
  assert.equal(await $(p, "import-commit").isDisabled(), true);
  await p.keyboard.press("Escape");
  await $(p, "import-center-dialog").waitFor({ state: "hidden" });
  await closeSettings(p);
  console.log("PASS duplicate imports excluded");
}
export async function addImage(p) {
  await p.locator(".tiptap[contenteditable=true]").first().click();
  await p.keyboard.press("Control+End");
  await p.keyboard.press("Enter");
  await $(p, "image-input").setInputFiles({ name: "tile.png", mimeType: "image/png", buffer: png });
  await p.waitForFunction(() =>
    [...document.querySelectorAll("[data-image] img")].some((img) => img.naturalWidth === 1),
  );
  const image = p.locator(".tiptap figure[data-image]").first();
  await image.locator('[data-imgtool="img75"]').focus();
  await p.keyboard.press("Enter");
  await p.locator(".tiptap figure.img-w75").first().waitFor();
  await image.locator('[data-imgtool="imgFull"]').focus();
  await p.keyboard.press("Space");
  await p.locator(".tiptap figure.img-w75").first().waitFor({ state: "hidden" });
  console.log("PASS image resize actions by keyboard");
  await p.waitForTimeout(1100);
  await $(p, 'save-state="saved"').waitFor();
}
export async function exportTest(p) {
  await settings(p);
  const zip = await receive(p, () => $(p, "export-markdown").click());
  assert.equal(zip.subarray(0, 2).toString(), "PK");
  for (const part of ["River walk.md", "Lantern workshop.md", "footbridge", "assets/", png])
    assert.ok(zip.includes(part), String(part));
  const archive = await backup(p, true);
  const packet = await unpack(archive);
  assert.equal(rows(packet, "notes").length, 2);
  assert.equal(rows(packet, "attachments")[0].bytes.hex, png.toString("hex"));
  console.log("PASS Markdown ZIP and protected local backup with exact attachment bytes");
  await settings(p);
  await $(p, "restore-open").click();
  const alert = p.locator("[data-dialog-shell] [role=alert]");
  await reviewFile(p, archive, "This is intentionally wrong");
  await alert.filter({ hasText: /Wrong password/ }).waitFor();
  const damaged = Buffer.from(archive);
  damaged[Math.floor(damaged.length * 0.8)] =
    damaged[Math.floor(damaged.length * 0.8)] === 65 ? 66 : 65;
  await reviewFile(p, damaged);
  await alert.filter({ hasText: /damaged|could not be opened/ }).waitFor();
  await reviewFile(p, archive);
  await $(p, "backup-preview").waitFor();
  await $(p, "backup-submit").click();
  await alert.filter({ hasText: /has work/ }).waitFor();
  await p.keyboard.press("Escape");
  await $(p, "backup-file").waitFor({ state: "hidden" });
  await closeSettings(p);
  assert.deepEqual((await unpack(await backup(p))).snapshot.tables, packet.snapshot.tables);
  console.log("PASS invalid passwords, corrupt files and nonempty restores preserve existing work");
  return archive;
}
