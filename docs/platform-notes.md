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

## Web sources (tested from a Mac)

| Source | Result |
|---|---|
| Open-Meteo forecast | Works |
| Yahoo Finance chart, `^GSPC` and `AUDEUR=X` | Works from Node's `fetch`. `curl` got error 429, "Too Many Requests" |
| YouTube channel feed | Works |
