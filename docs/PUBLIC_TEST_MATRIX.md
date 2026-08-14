# Public verification matrix

This is the minimum acceptance matrix for the first runnable OpenMindestro
snapshot. Existing private tests should be selected and adapted rather than
copied wholesale.

## Build gates

- Clean pnpm install from the public lockfile
- TypeScript typecheck
- Next.js production build
- Generated prompts, icons, SQLite assets, and MCP artifact are current
- Built chunks contain no excluded account, cloud, hosted-provider, or Electron
  references

## Storage

- Fresh OPFS database boot
- IndexedDB snapshot fallback on an unsupported/insecure origin
- Visible memory failure mode; no silent fallback
- Multi-tab writer/reader coordination
- Hung-worker recovery
- Existing internal `mindnote` namespace profile opens without migration loss
- Vault export and re-import round trip
- Device-only purge leaves a clean local corpus

## Notes and editor

- Draft-first note birth
- Autosave and flush before note switch
- Markdown and TipTap round trip
- Wiki-link creation, phantom target, backlinks, and rename behavior
- Tags, folders, pins, revisions, trash, restore, and permanent deletion
- Images and attachments remain local and export correctly
- Recents reorder after an edit

## Mind and planning

- Deterministic graph and arrangement output
- Agent seat band and goal orbit geometry
- Drag pin persistence
- Notes, stitches, calendar, and kanban local workflows
- Travel is absent from `0.1.0`

## Local AI

- No model download before explicit consent
- Model cache restore
- Embeddings and semantic search
- Chat over corpus with citations
- Ghost text, summaries, rewrite proposals, and conduct
- Apply/dismiss discipline: no proposal writes without the user's action
- Missing/disabled model is a visible named state
- No hosted endpoint request

## Local agents

- Agent birth and role note
- Local engine only
- Explicit read, draft, propose, and own-note permissions
- No internet permission or provider pin in UI/runtime
- Retiring a seat preserves its note; deleting its note retires the agent

## Import, export, and MCP

- Markdown, text, and HTML import
- Date and folder preservation
- Portable Markdown vault export
- Snapshot MCP protocol negotiation and every public tool
- MCP write containment and additive-only capture behavior

## User-facing audit

- Visible name is OpenMindestro
- No account, cloud, paid tier, API-key, Supabase, Electron, or private-roadmap
  copy
- Local storage and model-network behavior are described accurately
- Credits and third-party notices are present
- Keyboard, touch, reduced-motion, and supported-language smoke checks

