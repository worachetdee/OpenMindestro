# Local edition boundary

## Goal

The public build must exclude cloud and hosted-provider code from its module
graph, not merely hide those features at runtime.

## Recommended private-source seam

Introduce a small compile-time edition module in the private source:

```ts
export const EDITION = "full" as "full" | "local";

export const CAPABILITIES = {
  account: EDITION === "full",
  cloudSync: EDITION === "full",
  hostedAi: EDITION === "full",
  desktopBridge: EDITION === "full",
  externalMapTiles: EDITION === "full",
} as const;
```

This registry controls presentation, but it is not enough to remove modules
from a client bundle. Static imports are resolved before runtime conditions.

For hard boundaries, use edition-specific implementations with stable APIs:

```text
lib/edition/account.full.ts      lib/edition/account.local.ts
lib/edition/ai.full.ts           lib/edition/ai.local.ts
lib/edition/purge.full.ts        lib/edition/purge.local.ts
lib/edition/desktop.full.ts      lib/edition/desktop.local.ts
```

The private build selects implementations through generated aliases or through
the history-free exporter. OpenMindestro receives only `.local` implementations
renamed to their stable public paths.

## Required seams

### Account

Local implementation exposes no hooks, modal, session, identity, or settings
topic. Shared profile UI renders only local avatar and preferences.

### Purge

Both editions share a `purgeAllNotes()` contract:

- full: delete remote vault first, abort on remote failure, then delete local;
- local: delete local corpus and attachments only.

This removes the current direct `StorageSettings -> cloudnotes` dependency.

### AI

The local engine exports the same call surface used by chat, rewrite, summaries,
ghost writing, conduct, and agents, but supports only `builtin` and development
`mock`. Provider keys, pins, endpoints, costs, and API gates do not compile.

The `ask` pass changes its default from API to built-in. Engine choices return
only `builtin` in the public edition.

### Agents

The public agent model may keep database columns for schema compatibility, but
public UI and runtime ignore provider/model pins. Internet permission is absent,
not merely disabled. Read-vault, draft, propose, and own-note capabilities remain
subject to the existing explicit permission model.

### Desktop

The browser database client uses only the worker transport. Desktop-specific
types, health route, Apple model probe, MCP installer, deep-link behavior, and
packaging code are excluded. Responsive uses of the word “desktop” remain; they
refer to viewport size, not Electron.

## Build assertions

The local gate must fail if its source or output contains:

- `@supabase/supabase-js`
- `NEXT_PUBLIC_SUPABASE_`
- hosted AI endpoint hostnames
- `mindestro://auth`
- `window.mindnoteDesktop`
- imports of excluded modules

These assertions supplement functional tests. They prove that hidden network
features did not remain in shipped chunks.

