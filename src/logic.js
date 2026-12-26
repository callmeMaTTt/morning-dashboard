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
