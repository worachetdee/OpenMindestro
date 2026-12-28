(function (root) {
  function batch(run, input) {
    if (!Array.isArray(input) || input.length === 0 || input.length > 4096)
      throw new Error("Invalid database batch size");
    for (const entry of input) {
      if (
        !entry ||
        typeof entry.sql !== "string" ||
        entry.sql.length > 32768 ||
        !/^\s*(SELECT|INSERT|UPDATE|DELETE)\b/i.test(entry.sql) ||
        entry.sql.includes(";") ||
        !Array.isArray(entry.params) ||
        entry.params.length > 256 ||
        (entry.requireRows !== undefined &&
          (!Number.isSafeInteger(entry.requireRows) || entry.requireRows < 0)) ||
        (entry.requireUniqueTitle !== undefined &&
          (entry.requireUniqueTitle !== true ||
            entry.requireRows !== 1 ||
            !/^\s*SELECT\b/i.test(entry.sql)))
      ) {
        throw new Error("Invalid database batch statement");
      }
    }
    run("BEGIN IMMEDIATE");
    try {
      const results = input.map((entry) => {
        const rows = run(entry.sql, entry.params);
        if (entry.requireRows !== undefined && rows.length !== entry.requireRows)
          throw new Error("Database batch precondition failed");
        if (entry.requireUniqueTitle) {
          const { id, title } = rows[0];
          if (typeof id !== "string" || typeof title !== "string")
            throw new Error("Invalid title precondition");
          const key = title.trim().toLowerCase();
          const others = run(
            "SELECT title FROM notes WHERE deleted_at IS NULL AND id<>? AND (title GLOB '*[^ -~]*' OR lower(trim(title))=?)",
            [id, key],
          );
          if (others.some((row) => row.title.trim().toLowerCase() === key))
            throw new Error("Database batch precondition failed");
        }
        return rows;
      });
      run("COMMIT");
      return results;
    } catch (error) {
      try {
        run("ROLLBACK");
      } catch {}
      throw error;
    }
  }
  root.LocalDbOperations = { batch };
})(globalThis);
