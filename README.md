# OpenMindestro

OpenMindestro is a local-only mindspace for notes, writing, planning, and
on-device AI. It is the open-source web edition of mindestro.

The project is being extracted from the private mindestro codebase as a clean,
history-free repository. The first milestone preserves the local product while
removing accounts, cloud synchronization, hosted AI providers, billing, and
private release infrastructure.

## Planned first release

- Markdown-canonical notes and wiki-links
- Local SQLite storage in the browser
- Writing, search, stitches, and revisions
- The spatial mind view
- Local embeddings and on-device AI
- Local agents constrained to local capabilities
- Markdown vault import and export
- Browser-compatible MCP snapshot bridge

The initial public edition is web-only. The desktop application is outside the
first release.

## Status

Repository setup and extraction planning are in progress. Application source
will be added after the public-boundary, asset, and dependency audits are
complete.

Planning documents:

- [Extraction plan](docs/EXTRACTION_PLAN.md)
- [Source and dependency audit](docs/AUDIT_MANIFEST.md)
- [Local edition boundary](docs/EDITION_BOUNDARY.md)
- [History-free export specification](docs/EXPORT_SPEC.md)
- [Public verification matrix](docs/PUBLIC_TEST_MATRIX.md)

The repository runs an executable public-tree audit on every change. Until the
application source arrives, run:

```bash
npm run test:audit
npm run audit:public
```

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
