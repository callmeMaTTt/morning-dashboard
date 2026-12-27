# Design

The decisions behind the dashboard, with example settings.

## Goal

Open one link in the morning and understand your day in under a minute, without opening Gmail or Calendar.

## Approach

| Option | For | Against |
|---|---|---|
| **Private Claude artifact plus scheduled cloud runs (chosen)** | No server, private by default, uses existing Gmail and Calendar connectors, works with the laptop off | Strict limits on what the page can load |
| Host Glance | Many ready-made widgets | Needs hosting, and the briefing and email parts would still need building |
| Custom web app | Total freedom | Google sign-in, secrets, hosting and security to maintain |

## Two runs, kept apart

| | Widgets run | Briefing run |
|---|---|---|
| Reads | Public web; `widgets`, `widgetItems`, `widgetRuns` | Calendar, unread email, three data sources; `config`, `snapshot` |
| Writes | New `widgetItems`, `widgetRuns` | `snapshot/latest`, channel ids in `config/main` |
| Never | Has Gmail or Calendar | Searches the web |
| Network | Full | Limited to the data sources and npm |

An email with hidden instructions can't steer a web search, a web page can't reach the inbox, and a slow widget can't delay the briefing.

**What is enforced and what isn't.** Connectors and network limits are enforced by the platform. Which database collections a run reads, and using only the read tools of a connector, are instructions in `prompts/`.

## Widgets

| Widget | Shows | Source | Limit |
|---|---|---|---|
| Briefing | The shape of the day, first commitment, clashes, replies needed | Briefing run | 5 lines, 90 words |
| Clocks, month | City times, the current month | Browser | 6 clocks |
| Call home | Today's best times to call each person: both awake, minus your timed events | Browser, using the calendar already loaded | 4 people, 3 times each |
| Calendar | Today's events and tomorrow's first | Live | 12 |
| Email | Unread inbox mail from the last 2 days, flagged mail first | Live | 8 |
| Weather | Now, today by the hour, next 4 days | Open-Meteo | |
| Markets | Price, change since the previous close, a month's trend, time taken | Yahoo Finance | 10 |
| YouTube | Newest uploads | Channel feeds | 10 |
| Custom | Whatever you describe | Widgets run | 3 active, 10 items a day each |

## Custom widgets

- **Find** searches the public web. Every item is opened first and links to its source. **Ideas** writes something new.
- **New** shows the latest run. **Earlier** keeps older results you haven't dealt with, until their closing date. **Saved** keeps what you saved.
- An item's id is a hash of its tidied link, or its title if it has no link. The same title at the same company also counts as a repeat.
- "Nothing new today" is a normal answer. The list is never padded.

Example description:

> Find graduate roles in renewable energy in New Zealand. Show the closing date and whether it's remote.

## Call home

- Worked out on the page every minute. It adds no connector tools and nothing to either morning run.
- Every time zone conversion uses `Intl.DateTimeFormat`, so daylight saving is right in both places.
- Someone's weekday hours, if set, replace their awake hours on their Monday to Friday.
- All-day events don't block anything. Gaps shorter than 30 minutes are left out.
- If the calendar can't be loaded, it uses awake hours only and says so.

## Database

| Document | Holds |
|---|---|
| `config/main` | Home city, clocks, stocks, channels, your awake hours, people to call. See [config.example.json](config.example.json) |
| `snapshot/latest` | The briefing, weather, stocks and videos, each with its own status and time |
| `widgets/<id>` | Name, kind, description, daily limit, paused, order |
| `widgetItems/<id>` | One result, when it was first seen, and Save or Dismiss |
| `widgetRuns/<widget id>` | When a widget last ran, and how it went |

Only the page's owner can read or write it.

## Layout

Three columns above 1000px, with the briefing, calendar, email and custom widgets in the middle. One column on phones: briefing, calendar, email, custom widgets, weather, clocks, Call home, markets, YouTube, month.

## Left out of version 1

Sending email, editing events, importing YouTube subscriptions, video thumbnails, live prices, sharing, and a phone app.
