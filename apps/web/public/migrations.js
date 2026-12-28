export const MIGRATIONS = [
  {
    version: 1,
    sql: `
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'note',
  title TEXT NOT NULL DEFAULT '',
  content_md TEXT NOT NULL DEFAULT '',
  task_status TEXT,
  word_count INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_notes_updated ON notes(updated_at DESC);

CREATE VIRTUAL TABLE notes_fts USING fts5(
  title, content_md,
  content='notes', content_rowid='rowid'
);
CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
  INSERT INTO notes_fts(rowid, title, content_md)
  VALUES (new.rowid, new.title, new.content_md);
END;
CREATE TRIGGER notes_ad AFTER DELETE ON notes BEGIN
  INSERT INTO notes_fts(notes_fts, rowid, title, content_md)
  VALUES ('delete', old.rowid, old.title, old.content_md);
END;
CREATE TRIGGER notes_au AFTER UPDATE ON notes BEGIN
  INSERT INTO notes_fts(notes_fts, rowid, title, content_md)
  VALUES ('delete', old.rowid, old.title, old.content_md);
  INSERT INTO notes_fts(rowid, title, content_md)
  VALUES (new.rowid, new.title, new.content_md);
END;
CREATE TABLE links (
  from_note TEXT NOT NULL,
  to_title_norm TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'wiki',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (from_note, to_title_norm, kind)
);
CREATE INDEX idx_links_to ON links(to_title_norm);
ALTER TABLE notes ADD COLUMN due_at INTEGER;
ALTER TABLE notes ADD COLUMN scheduled_at INTEGER;
ALTER TABLE notes ADD COLUMN scheduled_minutes INTEGER;
ALTER TABLE notes ADD COLUMN completed_at INTEGER;
ALTER TABLE notes ADD COLUMN day TEXT;
CREATE UNIQUE INDEX idx_notes_day ON notes(day) WHERE day IS NOT NULL;

CREATE TABLE note_tags (
  note_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (note_id, tag)
);
CREATE INDEX idx_note_tags_tag ON note_tags(tag);

CREATE TABLE note_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  content_md TEXT NOT NULL,
  cause TEXT NOT NULL DEFAULT 'autosave',
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_revisions_note ON note_revisions(note_id, created_at DESC);

CREATE TABLE events (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'local',
  external_id TEXT,
  calendar_id TEXT,
  title TEXT NOT NULL DEFAULT '',
  start_at INTEGER NOT NULL,
  end_at INTEGER,
  all_day INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_events_start ON events(start_at);
CREATE TABLE _meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE space_nodes (
  note_id TEXT PRIMARY KEY,
  x REAL NOT NULL,
  y REAL NOT NULL,
  room_id TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
ALTER TABLE notes ADD COLUMN folder TEXT;
CREATE INDEX idx_notes_folder ON notes(folder);
ALTER TABLE notes ADD COLUMN is_goal INTEGER NOT NULL DEFAULT 0;
CREATE TABLE attachments (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  bytes BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
ALTER TABLE notes ADD COLUMN type_theme TEXT;
ALTER TABLE notes ADD COLUMN priority TEXT;
ALTER TABLE notes ADD COLUMN goal_id TEXT;
CREATE TABLE folders (
  name TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
ALTER TABLE folders ADD COLUMN description TEXT;
UPDATE notes
SET kind = 'task',
    task_status = CASE
      WHEN task_status IN ('open', 'done') THEN task_status
      ELSE 'open'
    END
WHERE is_goal = 1 AND kind <> 'task';
CREATE INDEX IF NOT EXISTS idx_notes_goal_id
  ON notes(goal_id) WHERE goal_id IS NOT NULL;
CREATE TABLE source_links (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  relation TEXT NOT NULL CHECK(relation IN ('spark','reference')),
  PRIMARY KEY (note_id,source_id)
);
CREATE INDEX source_reverse ON source_links(source_id);
CREATE TABLE tutorial (note_id TEXT PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE, fingerprint TEXT NOT NULL);
CREATE TRIGGER tutorial_edited AFTER UPDATE ON notes WHEN EXISTS(SELECT 1 FROM tutorial WHERE note_id=new.id) BEGIN
 DELETE FROM tutorial WHERE note_id=new.id;
END;
CREATE TABLE conversations (id TEXT PRIMARY KEY,title TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE messages (
  id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('user','local','model')),body TEXT NOT NULL,
  sources TEXT NOT NULL,created_at INTEGER NOT NULL
);
CREATE TABLE decisions (
  message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK(action IN ('complete','reschedule')),
  subject TEXT NOT NULL, note_version INTEGER NOT NULL,
  before_value INTEGER, after_value INTEGER, original_stage TEXT,
  status TEXT NOT NULL CHECK(status IN ('pending','dismissed','applied','undone')),
  updated_at INTEGER NOT NULL
);
`,
  },
];
