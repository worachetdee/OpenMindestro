// Only app-owned identifiers reach SQLite. The same projection is used
// for saving, previewing and restoring, including older file formats.
(function () {
  const MAX_BYTES = 64 * 1024 * 1024;
  const quote = (name) => '"' + name.replaceAll('"', '""') + '"';
  const HEX = Array.from({ length: 256 }, (_, b) => b.toString(16).padStart(2, "0"));
  const hex = (bytes) => {
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += 4096) {
      let part = "";
      for (let i = offset; i < Math.min(offset + 4096, bytes.length); i++) part += HEX[bytes[i]];
      chunks.push(part);
    }
    return chunks.join("");
  };
  function encode(value) {
    if (value instanceof Uint8Array) return { hex: hex(value) };
    if (typeof value === "number" && Number.isInteger(value) && !Number.isSafeInteger(value))
      throw new Error("Integer exceeds the lossless backup range");
    if (
      value === null ||
      typeof value === "string" ||
      (typeof value === "number" && Number.isFinite(value))
    )
      return value;
    throw new Error("Unsupported database value in backup");
  }
  function decode(value) {
    if (
      value === null ||
      typeof value === "string" ||
      (typeof value === "number" && Number.isFinite(value))
    )
      return value;
    if (
      value &&
      Object.keys(value).length === 1 &&
      typeof value.hex === "string" &&
      /^(?:[0-9a-f]{2})*$/.test(value.hex)
    ) {
      const bytes = new Uint8Array(value.hex.length / 2);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.hex.slice(i * 2, i * 2 + 2), 16);
      return bytes;
    }
    throw new Error("Invalid backup cell");
  }
  function columns(run, table) {
    return run(`PRAGMA table_info(${quote(table)})`).map((r) => r.name);
  }
  function transaction(run, write, action) {
    run(write ? "BEGIN IMMEDIATE" : "BEGIN");
    try {
      const result = action();
      run("COMMIT");
      return result;
    } catch (error) {
      run("ROLLBACK");
      throw error;
    }
  }
  const shared = [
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
  const local = ["source_links", "tutorial", "conversations", "messages", "decisions"];
  const tables = [...shared, ...local];
  const validId = (value) => typeof value === "string" && /^[a-zA-Z0-9_-]{1,150}$/.test(value);
  function check(condition, message = "Invalid backup data") {
    if (!condition) throw Error(message);
  }
  const portableKey = (k) =>
    k === "pinned_notes" ||
    k === "task_board:v1:columns" ||
    /^task_board:v1:task:[a-zA-Z0-9_-]{1,150}$/.test(k) ||
    /^import:v1:[a-f0-9]{64}$/.test(k);
  function meta(k, v) {
    check(typeof k === "string" && typeof v === "string" && portableKey(k));
    if (k.startsWith("task_board:v1:task:")) {
      check(/^lane-[a-zA-Z0-9-]+$/.test(v));
      return v;
    }
    const data = JSON.parse(v);
    if (k === "task_board:v1:columns") {
      check(Array.isArray(data));
      const ids = new Set(),
        names = new Set();
      return JSON.stringify(
        data.map(({ id, title }) => {
          check(
            typeof title === "string" &&
              title.trim() &&
              !/[\x00-\x1f\x7f]/.test(title) &&
              typeof id === "string" &&
              /^lane-[a-zA-Z0-9-]+$/.test(id),
          );
          const key = title.normalize("NFKC").trim().toLowerCase();
          check(!ids.has(id) && !names.has(key));
          ids.add(id);
          names.add(key);
          return { id, title };
        }),
      );
    }
    if (k === "pinned_notes") {
      check(Array.isArray(data) && data.every(validId));
      return JSON.stringify(data);
    }
    const { source, path, noteId, importedAt } = data;
    check(
      ["files", "folder", "apple-notes", "obsidian-logseq", "notion-keep-evernote"].includes(source) &&
        typeof path === "string" &&
        validId(noteId) &&
        Number.isSafeInteger(importedAt),
    );
    return JSON.stringify({ version: 1, source, path, noteId, importedAt });
  }
  function snapshot(run) {
    return transaction(run, false, () => {
      const data = {
        format: "openmindestro-vault",
        version: 1,
        schema: 1,
        createdAt: Date.now(),
        tables: tables.map((name) => {
          const fields = columns(run, name);
          const rows = run("SELECT * FROM " + quote(name) + " ORDER BY rowid").filter(
            (r) => name !== "_meta" || portableKey(r.key),
          );
          return {
            name,
            columns: fields,
            rows: rows.map((r) =>
              fields.map((field) =>
                encode(name === "_meta" && field === "value" ? meta(r.key, r.value) : r[field]),
              ),
            ),
          };
        }),
      };
      check(
        new TextEncoder().encode(JSON.stringify(data)).length <= MAX_BYTES,
        "Backup is larger than 64 MiB.",
      );
      return data;
    });
  }
  function project(run, data) {
    const legacy = data?.format === "mindestro-vault";
    check(
      data?.version === 1 &&
        (legacy
          ? [23, 24].includes(data.schema)
          : data.format === "openmindestro-vault" && data.schema === 1),
      "Unsupported backup version.",
    );
    check(Array.isArray(data.tables) && Number.isSafeInteger(data.createdAt) && data.createdAt > 0);
    check(new TextEncoder().encode(JSON.stringify(data)).length <= MAX_BYTES);
    const source = new Map();
    let skipped = 0,
      paused = 0;
    for (const t of data.tables) {
      check(
        t &&
          typeof t.name === "string" &&
          !source.has(t.name) &&
          Array.isArray(t.columns) &&
          t.columns.length === new Set(t.columns).size &&
          t.columns.every((c) => typeof c === "string") &&
          Array.isArray(t.rows),
      );
      check(t.rows.every((row) => Array.isArray(row) && row.length === t.columns.length));
      source.set(t.name, t);
      if (!(legacy ? shared : tables).includes(t.name)) {
        check(legacy, "Unexpected table in backup.");
        if (t.name !== "agent_tasks") skipped += t.rows.length;
      }
    }
    const rowsByName = new Map();
    const sources = [];
    for (const name of tables) {
      const t = source.get(name);
      if (legacy && local.includes(name)) {
        rowsByName.set(name, []);
        continue;
      }
      const schema = run("PRAGMA table_info(" + quote(name) + ")");
      check(
        t && t.columns.length === schema.length && schema.every((col, i) => col.name === t.columns[i]),
        "Unsupported table layout for " + name + ".",
      );
      const rows = [];
      for (const raw of t.rows) {
        if (name === "_meta" && !portableKey(raw[0])) {
          check(legacy, "Unexpected setting in backup.");
          if (typeof raw[0] === "string" && raw[0].startsWith("ai_draft_sources:")) {
            const id = raw[0].slice("ai_draft_sources:".length);
            const entry = JSON.parse(raw[1]);
            if (validId(id) && Array.isArray(entry.sources))
              for (const item of entry.sources) {
                if (validId(item?.id))
                  sources.push([id, item.id, entry.sparkId ? "spark" : "reference"]);
              }
          } else skipped++;
          continue;
        }
        const row = raw.map((cell, i) => {
          const col = schema[i];
          const value = decode(cell);
          if (value === null) {
            check(!col.notnull && !col.pk);
            return value;
          }
          if (col.type === "INTEGER") {
            check(Number.isSafeInteger(value));
            if (col.name.endsWith("_at") || col.name === "note_version")
              check(Number.isFinite(new Date(value).getTime()), "Invalid date in backup.");
          }
          if (col.type === "TEXT") check(typeof value === "string");
          if (col.type === "REAL") check(Number.isFinite(value));
          if (col.type === "BLOB")
            check(value instanceof Uint8Array && value.length > 0 && value.length <= 5 * 1024 * 1024);
          return value;
        });
        const value = Object.fromEntries(t.columns.map((field, i) => [field, row[i]]));
        if (name === "_meta") row[1] = meta(value.key, value.value);
        if (name === "notes") {
          check(
            value.word_count >= 0 &&
              (value.day === null || /^\d{4}-\d\d-\d\d$/.test(value.day)) &&
              (value.scheduled_minutes === null || value.scheduled_minutes >= 0),
          );
          check(
            validId(value.id) &&
              ["note", "task"].includes(value.kind) &&
              [0, 1].includes(value.is_goal) &&
              [0, 1].includes(value.archived),
          );
          check(
            [null, "open", "done"].includes(value.task_status) &&
              [null, "low", "medium", "high"].includes(value.priority),
          );
          check(
            value.folder === null ||
              value.folder.split("/").every((s) => s && s !== "." && s !== ".." && !/[\\\x00]/.test(s)),
            "Invalid folder in backup.",
          );
        }
        if (name === "folders")
          check(
            value.name.split("/").every((s) => s && s !== "." && s !== ".." && !/[\\\x00]/.test(s)),
            "Invalid project in backup.",
          );
        if (name === "source_links")
          check(
            validId(value.source_id) &&
              value.note_id !== value.source_id &&
              ["spark", "reference"].includes(value.relation),
          );
        if (name === "links" && value.kind !== "wiki") {
          check(legacy);
          skipped++;
          continue;
        }
        if (name === "attachments")
          check(validId(value.id) && /^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/.test(value.mime));
        if (name === "events") {
          if (value.source !== "local") {
            check(legacy);
            skipped++;
            continue;
          }
          check(validId(value.id) && [0, 1].includes(value.all_day));
          if (!legacy) check(value.external_id === null && value.calendar_id === null);
          row[t.columns.indexOf("external_id")] = null;
          row[t.columns.indexOf("calendar_id")] = null;
        }
        if (name === "tutorial")
          check(validId(value.note_id) && /^[a-f0-9]{64}$/.test(value.fingerprint));
        if (name === "messages" || name === "conversations") check(validId(value.id));
        if (name === "decisions") {
          check(validId(value.note_id) && validId(value.message_id) && value.note_version > 0);
          check(["pending", "dismissed", "applied", "undone"].includes(value.status));
          check(value.original_stage === null || /^lane-[a-zA-Z0-9-]+$/.test(value.original_stage));
          check(
            value.action === "complete"
              ? value.before_value === null && value.after_value === null
              : value.action === "reschedule" &&
                  value.after_value !== null &&
                  [value.before_value, value.after_value].every(
                    (x) => x === null || Number.isFinite(new Date(x).valueOf()),
                  ),
          );
        }
        if (name === "messages") {
          check(validId(value.conversation_id) && ["model", "user", "local"].includes(value.role));
          const ids = JSON.parse(value.sources);
          check(Array.isArray(ids) && ids.every(validId));
        }
        rows.push(row);
      }
      rowsByName.set(name, rows);
    }
    const notes = rowsByName.get("notes");
    const ids = new Set(notes.map((row) => row[0]));
    for (const pair of sources) {
      if (ids.has(pair[0]) && ids.has(pair[1])) rowsByName.get("source_links").push(pair);
      else skipped++;
    }
    // Prior assignments are imported only as readable notes, without
    // permission data, queued actions or instructions for a runner.
    if (legacy && source.has("agent_tasks")) {
      const t = source.get("agent_tasks");
      for (const raw of t.rows) {
        const field = (k) => raw[t.columns.indexOf(k)];
        if (field("deleted_at") !== null) {
          skipped++;
          continue;
        }
        check(validId(field("id")) && typeof field("title") === "string");
        const body = ["detail_md", "answer_md"]
          .map(field)
          .filter((v) => typeof v === "string" && v)
          .join("\n\n");
        const record = {
          id: "paused-" + field("id"),
          kind: "note",
          title: field("title"),
          content_md: body,
          word_count: body.split(/\s+/).filter(Boolean).length,
          archived: 0,
          is_goal: 0,
          folder: "Paused work",
          created_at: data.createdAt,
          updated_at: data.createdAt,
        };
        notes.push(columns(run, "notes").map((k) => record[k] ?? null));
        paused++;
      }
    }
    return {
      rowsByName,
      info: {
        notes: notes.length,
        attachments: rowsByName.get("attachments").length,
        links: rowsByName.get("links").length + rowsByName.get("source_links").length,
        revisions: rowsByName.get("note_revisions").length,
        skipped,
        paused,
        legacy,
      },
    };
  }
  function assertEmpty(run) {
    for (const name of tables) {
      if (name === "_meta") continue;
      check(
        !run("SELECT 1 FROM " + quote(name) + " LIMIT 1").length,
        "Restore requires an empty workspace. Open a fresh browser profile to restore a separate copy.",
      );
    }
    check(
      !run("SELECT key FROM _meta").some((row) => portableKey(row.key)),
      "This profile already contains saved settings. Restore in a new browser profile.",
    );
  }
  function restore(run, data) {
    const { rowsByName, info } = project(run, data);
    return transaction(run, true, () => {
      assertEmpty(run);
      for (const [table, rows] of rowsByName) {
        const fields = columns(run, table);
        const sql =
          "INSERT INTO " +
          quote(table) +
          " (" +
          fields.map(quote).join(",") +
          ") VALUES (" +
          fields.map(() => "?").join(",") +
          ")";
        for (const row of rows) run(sql, row);
      }
      for (const [table, field] of [
        ["links", "from_note"],
        ["note_revisions", "note_id"],
        ["note_tags", "note_id"],
        ["space_nodes", "note_id"],
        ["notes", "goal_id"],
      ]) {
        check(
          !run(
            "SELECT 1 FROM " +
              quote(table) +
              " WHERE " +
              quote(field) +
              " IS NOT NULL AND " +
              quote(field) +
              " NOT IN (SELECT id FROM notes) LIMIT 1",
          ).length,
          "Missing note in backup relationships.",
        );
      }
      check(!run("PRAGMA foreign_key_check").length, "Invalid backup relationships.");
      check(
        run("PRAGMA quick_check")[0].quick_check === "ok",
        "Local storage failed its integrity check.",
      );
      return info;
    });
  }
  globalThis.LocalBackup = { snapshot, preview: (run, data) => project(run, data).info, restore };
})();
