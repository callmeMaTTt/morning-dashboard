# Platform notes

What the connection tests proved. Tool names and field names only, never real values.

## Page connectors (`mcp`)

`const mcp = await claude.use("mcp")` gives `null` when unavailable. `mcp.callTool(server, tool, input)` resolves with `result.payload`; failures reject with an error that has a `code`.

| Server | Tool | Input used |
|---|---|---|
| `Google Calendar` | `list_events` | `startTime`, `endTime` (local time, no offset), `timeZone`, `orderBy: "startTime"`, `pageSize` |
| `Gmail` | `search_threads` | `query`, `pageSize`, `view: "THREAD_VIEW_SUMMARY"` |

**`list_events` result:** `summary`, `timeZone`, `updated`, `events[]`. The `events` field is **missing**, not empty, when there are none.
Each event: `id`, `status`, `summary`, `description`, `location`, `start`, `end`, `htmlLink`, `eventType`, `attendees[]` (`self`, `responseStatus`), `transparency`, `visibility`. All-day events use `start.date` and `end.date`, and the end date is exclusive.

**`search_threads` result:** `threads[]`, `nextPageToken`, `resultCountEstimate`. An empty object means no matches.
Each thread: `id`, `messageCount`, `viewUrl`, `messages[]`. With the summary view, `messages` holds only the newest message: `id`, `threadId`, `sender`, `addressDisplayNames[]` (`displayName`, `emailAddress`), `subject`, `snippet`, `date` (ISO, UTC), `labelIds[]`, `viewUrl`. Snippets contain HTML entities such as `&#39;`.

## Page database (`db`)

Page: `const db = await claude.use("db")`, then `db.doc("a/b").get()`, `.set()`, `.update()`, `.onSnapshot()`. `snap.exists` is a boolean and `snap.data()` is frozen.
Claude Code: `db_get`, `db_list`, `db_write`. Changing or deleting an existing document needs its current version as `ifVersion`.

`db_get` with `as_file: true` saves the document to a local file, wrapped as `{ id, version, data, updatedAt }`. `db_write_files` saves a local JSON file straight to a document. Both worked from Claude Code on a Mac. `db_query` with `as_file` also works in a cloud run, and `db_write_files` is available there.

## Web sources

| Source | From a Mac | From the cloud, Limited network |
|---|---|---|
| Open-Meteo forecast | Works | Works |
| Yahoo Finance chart, `^GSPC` and `AUDEUR=X` | Works from Node's `fetch`. `curl` got error 429, "Too Many Requests" | Works from Node's `fetch` |
| YouTube channel feed | Works | Works |

## Cloud scheduled tasks

Tested with two one-off runs: Limited network, package managers allowed, and the three data domains above.

| Check | Result |
|---|---|
| Clone the private repository | Works, with the Claude GitHub App installed on it |
| Node and npm | Node 22, npm registry reachable |
| Write and read the page database | Works in both runs, **including the one with no connectors**. Tools: `mcp__claude-artifacts__db_write`, `mcp__claude-artifacts__db_get` |
| Calendar tool name in a run | `mcp__Google-Calendar__list_events` |
| Gmail tool name in a run | `mcp__Gmail__search_threads` (available, not called) |
| Run with `clear_mcp_connections: true` | No Gmail, Calendar or Drive tools |
| `WebSearch` | Works |
| `WebFetch` on job listings | **Fails.** The Limited network also applies to `WebFetch`, so any domain not on the list gives `getaddrinfo ENOTFOUND` |

A third run tested the widgets environment (Full network, no connectors):

| Check | Result |
|---|---|
| `WebFetch` on job listings | Works on three of four sites. A Workday page (`myworkdayjobs.com`) loaded but came back empty, because its details are in a JSON-LD block. `prompts/widgets.md` has a fallback |
| `WebSearch`, `db_query` with `as_file` | Work |
| Gmail, Calendar or Drive tools | None |

Both daily tasks were then run once with "Run now" and saved to the dashboard without help. The briefing run took about 30 seconds and the widgets run about 2 minutes. `db_get` with `as_file` and `db_write_files` both work in a cloud run.

- `allowed_tools` on a task is not a hard limit: runs also used `PushNotification`, which wasn't listed.
- The database tools can't be limited to certain collections. "Reads only the widget collections" is an instruction to the widgets run, not a technical block.
- Yahoo can list the latest trading day twice (seen with `^AXJO` after the close), so `parseStock` keeps one close per day in the exchange's time zone.
