# Today: a private morning dashboard, filled in by Claude

[![Tests](https://github.com/callmeMaTTt/morning-dashboard/actions/workflows/test.yml/badge.svg)](https://github.com/callmeMaTTt/morning-dashboard/actions/workflows/test.yml)

One private page that shows your day: a short written briefing, calendar, emails that need you, weather, markets, YouTube uploads and world clocks. You can also add **custom widgets** by describing them in plain English, such as "find graduate roles in renewable energy in New Zealand". Claude searches the web each morning and fills them in.

It has no server, no API keys and no framework. It updates while your laptop is closed.

**[Try the demo](https://callmemattt.github.io/morning-dashboard/)** (everything in it is made up)

![The dashboard with made-up data](docs/demo.png)

## How it works

The page is a private Claude artifact (a web page hosted by Claude) with a small built-in database. Two scheduled Claude Code runs fill the database each morning.

```mermaid
flowchart LR
  Web[Public web] --> W[Widgets run]
  W --> DB[(Page database)]
  G[Gmail and Calendar, read only] --> B[Briefing run]
  S[Weather, markets, YouTube] --> B
  B --> DB
  DB --> P[Private page]
  G -->|live, when you open it| P
```

**Why two runs?** Emails and web pages can contain hidden instructions aimed at an AI. So the run that reads your email never searches the web, and the run that searches the web has no email or calendar access.

Other choices worth a look:

- **One failure never breaks the page.** Each widget loads by itself, and shows the last good result or says what went wrong.
- **Nothing is invented.** Every "find" result must be opened and checked before it's shown.
- **Never the same result twice.** Links are tidied and compared, so the same listing on two sites counts once.
- **Outside text stays text.** It's never treated as HTML, and only `https://` links are allowed.

More detail is in [docs/design.md](docs/design.md) and [docs/platform-notes.md](docs/platform-notes.md).

## Set up your own

You need a Claude plan that includes Claude Code, artifacts and scheduled tasks, plus Node.js 20 or later and a GitHub account. Both runs count towards your Claude usage.

1. **Copy the code.** Fork this repository or make your own copy, clone it, then run:
   ```
   npm ci
   npm test
   npm run build
   ```
2. **Connect Gmail and Google Calendar** at [claude.ai/customize/connectors](https://claude.ai/customize/connectors).
3. **Create the page.** In Claude Code, ask:
   > Publish dist/dashboard.html as a new private artifact called Today. Declare these capabilities, then publish it again: `{"db":{"rules":[{"path":"","read":"owner","write":"owner"}]},"mcp":{"servers":[{"server":"Google Calendar","tools":["list_events"]},{"server":"Gmail","tools":["search_threads"]}]}}`

   Keep the artifact's id. **Don't share the page or put its id in the repository.**
4. **Add your settings.** Copy `docs/config.example.json` to `config.local.json`, which Git ignores, and edit it. Then ask Claude Code to save it to the artifact's database as `config/main`. After that you can change everything from **Settings** on the page.
5. **Create two environments** at [claude.ai/code](https://claude.ai/code):

   | Name | Network access |
   |---|---|
   | Morning dashboard | Limited, with package managers allowed, plus `api.open-meteo.com`, `query1.finance.yahoo.com` and `www.youtube.com` |
   | Morning dashboard widgets | Full, because listings can be on any site |

6. **Create two daily tasks** with `/schedule` in Claude Code, both using your copy of the repository. If it's private, install the Claude GitHub App on it first.

   | | Widgets | Briefing |
   |---|---|---|
   | Time | `CRON_TZ=<your time zone> 23 6 * * *` | `CRON_TZ=<your time zone> 52 6 * * *` |
   | Environment | Morning dashboard widgets | Morning dashboard |
   | Connectors | **None** (say this clearly, or it gets all of them) | Gmail and Google Calendar only |
   | Prompt | The dashboard is artifact `<id>`. Read prompts/widgets.md in this repository and follow it exactly. | The dashboard is artifact `<id>`. Read prompts/morning.md in this repository and follow it exactly. |

7. **Run each task once** and read its log. A run can say it succeeded even if a step inside it failed.

## Using it

- **Change settings:** press **Settings**. Clocks change straight away, the rest after the next morning run.
- **Add a widget:** press **Add widget**, choose Find or Ideas, and describe what you want. Up to 3 can be active.
- **Call home:** finds the best times to call across time zones, around your calendar. Add people in **Settings**.
- **Sort results:** **Save** keeps one, **Dismiss** hides it, and anything you leave moves to **Earlier**. Your choices guide the next search.
- **Read a failed run, change the times, or turn it off:** use the [scheduled tasks page](https://claude.ai/code/routines).

## Known limits

- Some rules are instructions, not locks. The Gmail and Calendar connectors can do more than read, and the runs are told not to. The page itself is only given read tools.
- Search results are never complete. Many job boards block automated reading, and the run doesn't try to get around that.
- The Yahoo Finance address is unofficial and could stop working.
- Prices and weather are from the morning run. Early in the day, US prices can be from before the market closed.
- YouTube feeds sometimes fail for channels that exist. The last good result is kept and marked as older.

## Development

`npm test` runs the tests. `npm run build -- --demo` makes `dist/demo.html`, with made-up data and no connections.

| Folder | Holds |
|---|---|
| `src/` | The page, its tested logic and the demo data |
| `scripts/` | Fetching data, checking the briefing, removing repeats, building the page |
| `prompts/` | What each morning run is told to do |

## Credits

The look is inspired by [Glance](https://github.com/glanceapp/glance). No Glance code is used. Built with [Claude Code](https://claude.com/claude-code). [MIT licence](LICENSE).
