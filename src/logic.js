// Pure functions used by the page. No page, network or database access here.

function zoneParts(date, tz) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hourCycle: 'h23', weekday: 'short',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(date);
  return Object.fromEntries(parts.map(p => [p.type, p.value]));
}

// The wall-clock time in a zone, as minutes, so two zones can be compared.
function wallMinutes(p) {
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 60000;
}

export function formatClock(date, tz, homeTz) {
  const there = zoneParts(date, tz);
  const diff = wallMinutes(there) - wallMinutes(zoneParts(date, homeTz));
  const hours = Math.floor(Math.abs(diff) / 60);
  const minutes = Math.abs(diff) % 60;
  const offset = diff === 0 ? '' : `${diff > 0 ? '+' : '-'}${hours}h${minutes ? ` ${minutes}m` : ''}`;
  return { time: `${there.hour}:${there.minute}`, day: there.weekday, offset };
}

export function monthGrid(year, month) {
  const mondayFirst = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [...Array(mondayFirst).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

export function isStale(generatedAt, now, tz) {
  const made = new Date(generatedAt ?? NaN);
  if (Number.isNaN(made.getTime())) return true;
  const day = d => { const p = zoneParts(d, tz); return `${p.year}-${p.month}-${p.day}`; };
  return day(made) !== day(now);
}

// WMO weather codes, as used by Open-Meteo.
const WEATHER = [
  [[0], 'Clear', 'sun'],
  [[1], 'Mostly clear', 'sun'],
  [[2], 'Partly cloudy', 'part-cloud'],
  [[3], 'Cloudy', 'cloud'],
  [[45, 48], 'Fog', 'fog'],
  [[51, 53, 55, 56, 57], 'Drizzle', 'rain'],
  [[61, 63, 65, 66, 67], 'Rain', 'rain'],
  [[71, 73, 75, 77], 'Snow', 'snow'],
  [[80, 81, 82], 'Showers', 'rain'],
  [[85, 86], 'Snow showers', 'snow'],
  [[95, 96, 99], 'Thunderstorm', 'storm'],
];

export function describeWeather(code) {
  const match = WEATHER.find(([codes]) => codes.includes(code));
  return match ? { label: match[1], icon: match[2] } : { label: 'Unknown', icon: 'unknown' };
}

export function formatChange(pct) {
  if (!Number.isFinite(pct)) return '-';
  const size = Math.abs(pct).toFixed(1);
  if (size === '0.0') return '0.0%';
  return `${pct > 0 ? '+' : '-'}${size}%`;
}

export function formatPrice(price, symbol) {
  if (!Number.isFinite(price)) return '-';
  const digits = String(symbol).endsWith('=X') ? 4 : 2;
  return price.toLocaleString('en-AU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function sortTasks(tasks) {
  const by = key => (a, b) => String(a[key] ?? '').localeCompare(String(b[key] ?? ''));
  const open = tasks.filter(t => !t.done).sort(by('createdAt'));
  const done = tasks.filter(t => t.done).sort((a, b) => by('doneAt')(b, a));
  return [...open, ...done];
}

export function safeUrl(value) {
  return typeof value === 'string' && value.startsWith('https://') ? value : null;
}

// "2030-01-16": the calendar date in a time zone.
export function dayKey(date, tz) {
  const p = zoneParts(date, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDays(key, days) {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Turns Google Calendar events into today's list and tomorrow's first event.
export function agenda(events, now, tz) {
  const today = dayKey(now, tz);
  const tomorrow = addDays(today, 1);
  const kept = events.filter(e => e.status !== 'cancelled'
    && !e.attendees?.some(a => a.self && a.responseStatus === 'declined'));

  const items = kept.map(e => {
    const base = { title: e.summary || '(No title)', place: e.location ?? '', url: safeUrl(e.htmlLink) };
    if (e.start.date) {
      // Google's all-day end date is the day after the last day.
      return { ...base, allDay: true, first: e.start.date, last: addDays(e.end.date, -1), start: 0, time: 'All day', state: '' };
    }
    const start = new Date(e.start.dateTime);
    const end = new Date(e.end.dateTime);
    const label = d => {
      const p = zoneParts(d, tz);
      return { day: p.weekday, time: `${p.hour}:${p.minute}` };
    };
    const first = dayKey(start, tz);
    // An event ending exactly at midnight belongs to the day before.
    const last = dayKey(new Date(Math.max(start, end - 1)), tz);
    const s = label(start);
    const f = label(end);
    const from = first < today ? `${s.day} ${s.time}` : s.time;
    const to = last > first && last > today ? `${f.day} ${f.time}` : f.time;
    const state = end <= now ? 'past' : start <= now ? 'now' : '';
    return { ...base, allDay: false, first, last, start: +start, time: `${from} – ${to}`, state };
  });

  const order = (a, b) => (b.allDay - a.allDay) || (a.start - b.start);
  const next = items.filter(e => e.first === tomorrow).sort(order);
  return {
    today: items.filter(e => e.first <= today && e.last >= today).sort(order),
    tomorrow: next.find(e => !e.allDay) ?? next[0] ?? null,
  };
}

// Turns Gmail threads into rows: mail the briefing flagged first, then newest.
export function mailRows(threads, flaggedIds, now, tz, limit = 8) {
  return threads.filter(t => t.messages?.length).map(t => {
    const m = t.messages.at(-1);
    const date = new Date(m.date);
    const p = zoneParts(date, tz);
    const name = m.addressDisplayNames?.find(a => a.emailAddress === m.sender)?.displayName;
    return {
      id: t.id,
      from: name || m.sender,
      subject: m.subject || '(No subject)',
      time: dayKey(date, tz) === dayKey(now, tz) ? `${p.hour}:${p.minute}` : p.weekday,
      url: safeUrl(t.viewUrl),
      flagged: flaggedIds.includes(t.id),
      date: +date,
    };
  }).sort((a, b) => (b.flagged - a.flagged) || (b.date - a.date)).slice(0, limit);
}

export function ageLabel(iso, now) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso)) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`;
  const days = Math.floor(minutes / 1440);
  return days < 60 ? `${days}d ago` : `${Math.floor(days / 30)}mo ago`;
}
