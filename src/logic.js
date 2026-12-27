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

// ISO week number: weeks start on Monday, and week 1 holds the year's first Thursday.
export function isoWeek(key) {
  const date = new Date(`${key}T00:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7;
  const thursday = Date.parse(addDays(key, 3 - weekday));
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - yearStart) / (7 * 864e5)) + 1;
}

// Points for a small SVG line chart, or null if there is no line to draw.
export function sparkline(values, width, height) {
  if (!values || values.length < 2) return null;
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const round = n => Math.round(n * 10) / 10;
  return values.map((v, i) => {
    const y = range ? height - ((v - low) / range) * height : height / 2;
    return `${round((i / (values.length - 1)) * width)},${round(y)}`;
  }).join(' ');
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
    return { ...base, allDay: false, first, last, start: +start, end: +end, time: `${from} – ${to}`, state };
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

// A tidy link to a YouTube channel, or null if it isn't one.
export function channelUrl(value) {
  let link;
  try {
    const text = String(value ?? '').trim();
    link = new URL(/^[a-z]+:/i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(link.protocol) || !['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(link.hostname)) return null;
  const path = link.pathname.match(/^\/(@[^/]+|channel\/UC[\w-]{22}|c\/[^/]+|user\/[^/]+)/);
  return path ? `https://www.youtube.com/${path[1]}` : null;
}

function isTimeZone(tz) {
  // Some browsers accept short names such as "EST", which don't follow daylight saving.
  if (!tz.includes('/') && tz !== 'UTC') return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const USUAL_HOURS = { awakeFrom: '08:00', awakeTo: '22:00' };
const isTime = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

// Checks what was typed into Settings. Returns tidy settings and a list of problems in plain words.
export function validateConfig(raw, previousChannels = []) {
  const errors = [];
  const text = value => String(value ?? '').trim();
  const filled = list => list.map(row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, text(v)])))
    .filter(row => Object.values(row).some(Boolean));
  const checkZone = (tz, who) => {
    if (!isTimeZone(tz)) errors.push(`${who}: "${tz}" isn't a time zone. Use one like Europe/Madrid.`);
  };
  const number = (value, label, limit) => {
    const n = text(value) === '' ? NaN : Number(value);
    if (!(Math.abs(n) <= limit)) errors.push(`${label} must be a number from -${limit} to ${limit}.`);
    return n;
  };

  const home = { name: text(raw.home.name), lat: number(raw.home.lat, 'Latitude', 90), lon: number(raw.home.lon, 'Longitude', 180), tz: text(raw.home.tz) };
  if (!home.name) errors.push('Add a name for your home city.');
  checkZone(home.tz, home.name || 'Home city');

  const clocks = filled(raw.clocks).map(({ name, tz }) => ({ name: name || tz, tz }));
  clocks.forEach(c => checkZone(c.tz, c.name || 'Clock'));
  if (clocks.length > 6) errors.push('You can have up to 6 clocks.');

  const stocks = filled(raw.stocks).map(({ symbol, name }) => ({ symbol: symbol.toUpperCase(), name: name || symbol.toUpperCase() }));
  stocks.filter(s => !s.symbol).forEach(s => errors.push(`${s.name}: add its Yahoo Finance symbol.`));
  if (stocks.length > 10) errors.push('You can have up to 10 stocks.');

  const channels = filled(raw.channels).map(({ name, url }) => {
    const tidy = channelUrl(url);
    if (!tidy) errors.push(`${name || url}: that isn't a link to a YouTube channel. It should look like youtube.com/@name.`);
    return { name: name || (tidy ?? '').split('/').pop(), url: tidy, channelId: previousChannels.find(c => c.url === tidy)?.channelId ?? null };
  });

  // Both times, in order. Hours can't run past midnight.
  const checkHours = (from, to, who) => {
    if (!isTime(from) || !isTime(to)) errors.push(`${who}: add a start and end time, such as 08:00 and 22:00.`);
    else if (to <= from) errors.push(`${who}: the end must be later than the start, on the same day.`);
  };
  const me = { awakeFrom: text(raw.me?.awakeFrom ?? USUAL_HOURS.awakeFrom), awakeTo: text(raw.me?.awakeTo ?? USUAL_HOURS.awakeTo) };
  checkHours(me.awakeFrom, me.awakeTo, 'Your awake hours');
  const callHome = filled(raw.callHome ?? []).filter(p => p.name || p.tz)
    .map(({ name, tz, awakeFrom = '', awakeTo = '', weekdayFrom = '', weekdayTo = '' }) => ({ name, tz, awakeFrom, awakeTo, weekdayFrom, weekdayTo }));
  for (const p of callHome) {
    const who = p.name || p.tz;
    if (!p.name) errors.push(`${who}: add this person's name.`);
    checkZone(p.tz, who);
    checkHours(p.awakeFrom, p.awakeTo, `${who}, awake hours`);
    if (Boolean(p.weekdayFrom) !== Boolean(p.weekdayTo)) errors.push(`${who}, weekday hours: fill in both times, or leave both blank.`);
    else if (p.weekdayFrom) checkHours(p.weekdayFrom, p.weekdayTo, `${who}, weekday hours`);
  }
  if (callHome.length > 4) errors.push('You can have up to 4 people to call.');

  return { config: { home, clocks, stocks, channels, me, callHome }, errors };
}

// What a custom widget shows: { fresh, earlier, saved, note }. Items carry their document id.
// "today" is a date such as 2030-01-02. Earlier items leave once their closing date has passed.
export function widgetView(run, items, today) {
  const newest = (a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt);
  const saved = items.filter(i => i.reaction === 'saved').sort(newest);
  if (!run) return { fresh: [], earlier: [], saved, note: 'First results tomorrow morning.' };
  const failed = run.status !== 'ok';
  // After a failed run, fall back to the items from the last run that found any.
  const from = failed ? [...items].sort(newest)[0]?.firstSeenAt : run.runAt;
  const shown = items.filter(i => i.firstSeenAt === from);
  const fresh = shown.filter(i => i.reaction !== 'dismissed');
  let note = null;
  if (failed) note = `Couldn’t update today: ${run.message || 'something went wrong'}`;
  else if (!shown.length) note = 'Nothing new today.';
  else if (!fresh.length) note = 'You’ve been through everything new.';
  const earlier = items.filter(i => !i.reaction && i.firstSeenAt !== from && !(i.closesAt && i.closesAt < today)).sort(newest);
  return { fresh, earlier, saved, note };
}

// Checks what was typed for a widget. "others" are the other saved widgets.
export function validateWidget(raw, others) {
  const errors = [];
  const name = String(raw.name ?? '').trim();
  const request = String(raw.request ?? '').trim();
  const maxItems = Number(raw.maxItems);
  const paused = Boolean(raw.paused);
  if (!name) errors.push('Give the widget a name.');
  if (name.length > 40) errors.push('Keep the name to 40 characters.');
  if (!['find', 'ideas'].includes(raw.kind)) errors.push('Choose a kind.');
  if (!request) errors.push('Describe what you want.');
  if (request.length > 600) errors.push(`Keep the description to 600 characters. It has ${request.length}.`);
  if (!Number.isInteger(maxItems) || maxItems < 1 || maxItems > 10) errors.push('Items a day must be from 1 to 10.');
  if (!paused && others.filter(w => !w.paused).length >= 3) errors.push('You already have 3 active widgets. Pause one first.');
  return { widget: { name, kind: raw.kind, request, maxItems, paused }, errors };
}

// "Posted 14 December" from a date such as 2030-12-14, or '' if there isn't a usable one.
export function postedLabel(date, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return '';
  const year = date.startsWith(String(now.getUTCFullYear())) ? undefined : 'numeric';
  return `Posted ${new Date(`${date}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year, timeZone: 'UTC' })}`;
}

// Call home: good times to call someone in another time zone.

// The moment a wall clock in "tz" shows this date ("2030-01-16") and time ("08:00").
export function zonedTime(key, time, tz) {
  const wall = Date.parse(`${key}T${time}:00Z`);
  const offsetAt = ms => wallMinutes(zoneParts(new Date(ms), tz)) * 60000 - ms;
  // The offset at the first guess can be from the wrong side of a clock change, so check it again.
  const guess = wall - offsetAt(wall);
  return new Date(wall - offsetAt(guess));
}

// Times today (my calendar day) when we're both awake and I'm free.
// "busy" is today's list from agenda(). All-day events don't block anything.
export function callWindows({ now, myTz, me, person, busy, minMinutes = 30 }) {
  const today = dayKey(now, myTz);
  const mine = [+zonedTime(today, me.awakeFrom, myTz), +zonedTime(today, me.awakeTo, myTz)];
  let free = [];
  const lastDay = dayKey(new Date(mine[1]), person.tz);
  for (let day = dayKey(new Date(mine[0]), person.tz); day <= lastDay; day = addDays(day, 1)) {
    const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
    const better = !weekend && person.weekdayFrom && person.weekdayTo;
    const from = zonedTime(day, better ? person.weekdayFrom : person.awakeFrom, person.tz);
    const to = zonedTime(day, better ? person.weekdayTo : person.awakeTo, person.tz);
    free.push([Math.max(from, mine[0]), Math.min(to, mine[1])]);
  }
  for (const event of busy.filter(e => !e.allDay)) {
    free = free.flatMap(([start, end]) => (event.end <= start || event.start >= end ? [[start, end]]
      : [[start, event.start], [event.end, end]]));
  }
  return free.filter(([start, end]) => end - start >= minMinutes * 60000)
    .map(([start, end]) => ({ start: new Date(start).toISOString(), end: new Date(end).toISOString() }));
}

// "8:00am", or "8am" when short and on the hour.
function clockTime(date, tz, short) {
  const { hour, minute } = zoneParts(new Date(date), tz);
  return { text: `${hour % 12 || 12}${short && minute === '00' ? '' : `:${minute}`}`, half: hour < 12 ? 'am' : 'pm' };
}

// "8:00–9:30am", or "6–7:30pm" when short.
export function timeRange(start, end, tz, short = false) {
  const a = clockTime(start, tz, short);
  const b = clockTime(end, tz, short);
  return `${a.text}${a.half === b.half ? '' : a.half}–${b.text}${b.half}`;
}

// Everything one person's block on the Call home card shows.
export function callCard({ now, myTz, me, person, busy }) {
  const oneTime = (date, short) => { const t = clockTime(date, myTz, short); return t.text + t.half; };
  const { offset } = formatClock(now, person.tz, myTz);
  const all = callWindows({ now, myTz, me, person, busy });
  const left = all.filter(w => new Date(w.end) > now).slice(0, 3);
  const windows = left.map((w, i) => {
    const wait = Math.ceil((new Date(w.start) - now) / 60000);
    const [hours, minutes] = [Math.floor(wait / 60), wait % 60];
    const label = wait <= 0 ? 'now' : i ? '' : `next in ${[hours && `${hours}h`, minutes && `${minutes}m`].filter(Boolean).join(' ')}`;
    return { mine: timeRange(w.start, w.end, myTz), theirs: timeRange(w.start, w.end, person.tz, true), state: wait <= 0 ? 'now' : '', label };
  });

  const today = dayKey(now, myTz);
  const tomorrow = left.length ? null
    : callWindows({ now: zonedTime(addDays(today, 1), '12:00', myTz), myTz, me, person, busy: [] }).slice(0, 3).map(w => timeRange(w.start, w.end, myTz));

  const dayStart = zonedTime(today, me.awakeFrom, myTz);
  const dayEnd = zonedTime(today, me.awakeTo, myTz);
  const portion = date => (new Date(date) - dayStart) / (dayEnd - dayStart) * 100;
  const good = all.map(w => timeRange(w.start, w.end, myTz)).join(', ') || 'none';
  return {
    city: person.tz.split('/').pop().replaceAll('_', ' '),
    ahead: offset ? `${offset.slice(1)} ${offset[0] === '+' ? 'ahead' : 'behind'}` : 'same time',
    windows,
    tomorrow,
    bar: {
      from: oneTime(dayStart, true),
      to: oneTime(dayEnd, true),
      now: now >= dayStart && now <= dayEnd ? portion(now) : null,
      windows: all.map(w => ({ left: portion(w.start), width: portion(w.end) - portion(w.start) })),
      text: `Good times today: ${good}. The time now is ${oneTime(now)}.`,
    },
  };
}
