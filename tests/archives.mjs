import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendRow } from "./assistant.mjs";
import { $, backup, table, rows, pack, png, reviewFile, unpack } from "./files.mjs";

const now = 1798260000000;
const base = {
  title: "Garden plans",
  content_md: "Check the chalkboard.",
  word_count: 3,
  archived: 0,
  created_at: now,
  updated_at: now,
  kind: "note",
  is_goal: 0,
};
const core = [
  "notes",
  "links",
  "note_tags",
  "note_revisions",
  "events",
  "space_nodes",
  "rooms",
  "attachments",
  "folders",
  "_meta",
];
function sample(empty) {
  const packet = structuredClone(empty);
  appendRow(packet, "notes", {
    ...base,
    id: "garden",
    folder: "Ideas",
    content_md: "![Chalk](attachment://chalk)\n\nSee [[Paper sizes]]",
  });
  appendRow(packet, "notes", { ...base, id: "paper", title: "Paper sizes" });
  appendRow(packet, "folders", {
    name: "Ideas",
    created_at: now,
    updated_at: now,
    description: "A box of materials",
  });
  appendRow(packet, "links", {
    from_note: "garden",
    to_title_norm: "paper sizes",
    kind: "wiki",
    created_at: now,
  });
  appendRow(packet, "note_revisions", {
    id: 51,
    note_id: "paper",
    title: "Paper",
    content_md: "A small fold.",
    cause: "autosave",
    created_at: now,
  });
  appendRow(packet, "attachments", {
    id: "chalk",
    mime: "image/png",
    bytes: { hex: png.toString("hex") },
    created_at: now,
  });
  appendRow(packet, "_meta", { key: "pinned_notes", value: JSON.stringify(["paper"]) });
  packet.attachments = [
    { id: "chalk", bytes: png.length, sha256: createHash("sha256").update(png).digest("hex") },
  ];
  return packet;
}
function legacy(empty, schema) {
  const packet = sample(empty);
  const snap = packet.snapshot;
  snap.schema = schema;
  snap.format = "mindestro-vault";
  snap.tables = snap.tables.filter((t) => core.includes(t.name));
  snap.tables.push({
    name: "agent_tasks",
    columns: [
      "id",
      "agent_id",
      "title",
      "detail_md",
      "status",
      "progress_md",
      "estimate_min",
      "answer_md",
      "created_at",
      "updated_at",
      "deleted_at",
      "claimed_by",
      "claimed_at",
    ],
    rows: [
      [
        "old-item",
        "old-writer",
        "Print a proof",
        "Original draft",
        "working",
        "device-sentinel",
        12,
        "Print in two colors.",
        now,
        now,
        null,
        "lease-sentinel",
        now,
      ],
    ],
  });
  snap.tables.push({
    name: "agents",
    columns: ["id", "permissions_json"],
    rows: [["old-writer", "grant-sentinel"]],
  });
  snap.tables.push({ name: "discarded", columns: ["value"], rows: [["unrecognized-sentinel"]] });
  appendRow(packet, "_meta", { key: "peer-account:v1", value: "account-sentinel" });
  appendRow(packet, "_meta", { key: "unknown_setting", value: "device-sentinel" });
  appendRow(packet, "_meta", {
    key: "ai_draft_sources:garden",
    value: JSON.stringify({
      version: 1,
      sources: [{ id: "paper", title: "Paper sizes", other: "source-sentinel" }],
    }),
  });
  appendRow(packet, "events", {
    id: "external",
    source: "external",
    title: "external-sentinel",
    all_day: 0,
    start_at: now,
    created_at: now,
    updated_at: now,
  });
  appendRow(packet, "events", {
    id: "calendar",
    source: "local",
    title: "Garden party",
    external_id: "external-sentinel",
    calendar_id: "external-sentinel",
    all_day: 0,
    start_at: now,
    created_at: now,
    updated_at: now,
  });
  return packet;
}

export async function compatibility(p, empty, schema) {
  await $(p, "setup-restore").click();
  const input = legacy(empty, schema);
  await reviewFile(p, await pack(input, schema === 24));
  const preview = $(p, "backup-preview");
  assert.match(await preview.innerText(), /3 notes.*1 attachment.*2 links.*1 revision/);
  assert.match(await preview.innerText(), /1 assignment.*Paused work/);
  await $(p, "backup-submit").click();
  await $(p, "note-title").waitFor();
  const restored = await unpack(await backup(p));
  assert.ok(!JSON.stringify(restored).includes("sentinel"));
  assert.equal(rows(restored, "notes").length, 3);
  for (const name of ["attachments", "links", "note_revisions", "folders"])
    assert.deepEqual(rows(restored, name), rows(input, name));
  const paused = rows(restored, "notes").find((n) => n.folder === "Paused work");
  assert.deepEqual(
    [paused.kind, paused.title, paused.content_md],
    ["note", "Print a proof", "Original draft\n\nPrint in two colors."],
  );
  assert.deepEqual(rows(restored, "_meta"), [{ key: "pinned_notes", value: '["paper"]' }]);
  assert.deepEqual(rows(restored, "source_links"), [
    { note_id: "garden", source_id: "paper", relation: "reference" },
  ]);
  assert.equal(rows(restored, "events").length, 1);
  assert.equal(rows(restored, "events")[0].external_id, null);
  assert.equal(rows(restored, "decisions").length, 0);
  console.log(
    "PASS fabricated schema",
    schema,
    schema === 24 ? "protected" : "plain",
    "restore, original relationships, paused prose and metadata exclusion",
  );
}

export async function invalidArchives(p, empty) {
  await $(p, "setup-restore").click();
  const file = sample(empty);
  const alert = p.locator("[data-dialog-shell] [role=alert]");
  const bad = async (packet, match) => {
    await reviewFile(p, await pack(packet));
    await alert.waitFor();
    assert.match(await alert.innerText(), match);
    assert.equal(await p.locator("[data-backup-preview]").count(), 0);
  };
  const old = legacy(empty, 22);
  await bad(old, /Unsupported backup version/);
  const future = structuredClone(file);
  future.snapshot.schema = 999;
  await bad(future, /Unsupported backup version/);
  const damaged = structuredClone(file);
  damaged.attachments[0].sha256 = "0".repeat(64);
  await bad(damaged, /Attachment checksum/);
  const setting = structuredClone(file);
  appendRow(setting, "_meta", { key: "unrecognized", value: "rejected" });
  await bad(setting, /Unexpected setting/);
  const wrong = structuredClone(file);
  table(wrong, "notes").columns.reverse();
  await bad(wrong, /Unsupported table layout/);
  const dangling = structuredClone(file);
  appendRow(dangling, "note_tags", { note_id: "missing", tag: "stale" });
  await reviewFile(p, await pack(dangling));
  await $(p, "backup-preview").waitFor();
  await $(p, "backup-submit").click();
  await alert.waitFor();
  assert.match(await alert.innerText(), /Missing note in backup relationships/);
  await reviewFile(p, await pack(file));
  await $(p, "backup-preview").waitFor();
  await $(p, "backup-submit").click();
  await $(p, "note-title").waitFor();
  const after = await unpack(await backup(p));
  assert.deepEqual(after.snapshot.tables, file.snapshot.tables);
  console.log(
    "PASS unsupported versions, attachment checksum, unknown fields, relational rollback and clean retry",
  );
}
