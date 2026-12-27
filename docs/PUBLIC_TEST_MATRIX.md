# Local web verification

Run the [contributor checks](../CONTRIBUTING.md) from a fresh checkout.

| Area | Automated coverage |
| --- | --- |
| Local server | Static client, content security policy, host checks, rejected requests for private paths and writes |
| Text and links | Normalization, rename, code exclusion, escaping, checklists, project and tag search |
| Portability | Duplicate review, heading removal, Unicode ZIP entries, invalid JSON rejection and backup round trip |
| Mind | Repeatable layout, isolated nodes, zoom and navigation |
| Editing | Wiki completion, new link targets, rename, history, trash, restore and reload |
| Planning | Task completion, date persistence, local day boundaries and Sparks source links |
| Browser isolation | Chromium and WebKit, narrow viewport, dark mode, recovery from a stale editing tab, no non-local requests during tested flows |
| Public checkout | Audit self-test, excluded paths, module checks and forbidden strings |

For visual review, open the sample workspace at desktop and phone widths.
Check the graph labels, title, editor toolbar and links. Switch themes and
navigate with a keyboard. For file interoperability, extract a Markdown ZIP
with an independent archive reader and open a note in a text editor.

Run storage failure experiments only in a disposable profile. Check that
unavailable storage stops startup visibly and a failed save offers a
download without claiming that the changes are on disk.
