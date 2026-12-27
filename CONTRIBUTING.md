# Contributing to OpenMindestro

Fork the project, create a branch and run `npm start` with Node.js 22+.
Use a separate browser profile for development so an experiment cannot affect
your writing. The app loads its modules directly. Refresh after editing a file
and restart the server when adding a new file or editing `server.js`.

## Checks

Run `npm test` for the model, transfer, storage boundary and server checks.
These work before installing any packages.

The browser suite needs Playwright and its browsers. Installing them requires
internet access. On Linux, Playwright may also need system libraries.

```sh
npm ci --ignore-scripts
npx playwright install chromium webkit
npm run test:browser
```

The suite starts its own loopback server on a temporary port, opens fresh
profiles in both engines and discards them afterward.

## Pull requests

- Explain the user-visible change and how to verify it.
- Keep the app usable offline with no external service or runtime packages.
- Preserve Markdown and versioned backups. Include a migration for any
  change to saved data. Surface write failures and provide a recovery path.
- Use fictional data in tests and screenshots. Keep personal notes, exports
  and credentials out of commits.
- Add a regression test for a bug fix. Check narrow screens, keyboard
  access, and light and dark appearance for interface changes.

Contributions are licensed under Apache-2.0.
