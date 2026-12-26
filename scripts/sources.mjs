// One parser per web source. Each takes the raw reply and returns tidy data, or throws.
import { XMLParser } from 'fast-xml-parser';

const CHANNEL_ID = 'UC[\\w-]{22}';

export function parseWeather(json) {
  const { current, hourly, daily } = json;
  return {
    now: current.temperature_2m,
    feelsLike: current.apparent_temperature,
    code: current.weather_code,
    sunrise: daily.sunrise[0],
    sunset: daily.sunset[0],
    hours: hourly.temperature_2m.slice(0, 24), // today, one per hour
    days: daily.time.map((date, i) => ({
      date,
      code: daily.weather_code[i],
      max: daily.temperature_2m_max[i],
      min: daily.temperature_2m_min[i],
      rainChance: daily.precipitation_probability_max[i],
    })),
  };
}

export function parseStock(json, name) {
  const { meta, indicators, timestamp } = json.chart.result[0];
  // Keep one close per trading day, the latest: Yahoo can list the same day twice,
  // which would compare a day with itself and show no change. Then use the last two.
  // meta.chartPreviousClose is the close before the whole range, not yesterday's.
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: meta.exchangeTimezoneName ?? 'UTC' });
  const byDay = new Map();
  indicators.quote[0].close.forEach((close, i) => {
    if (Number.isFinite(close)) byDay.set(day.format(timestamp[i] * 1000), close);
  });
  const closes = [...byDay.values()];
  if (closes.length === 0) throw new Error('No prices in the reply');
  const price = closes.at(-1);
  const previousClose = closes.at(-2) ?? null;
  return {
    symbol: meta.symbol,
    name,
    price,
    previousClose,
    changePct: previousClose ? ((price - previousClose) / previousClose) * 100 : null,
    currency: meta.currency,
    asOf: new Date(meta.regularMarketTime * 1000).toISOString(),
    history: closes, // for the small chart
  };
}

// parseTagValue off: ids and titles made only of digits must stay as text.
const xml = new XMLParser({ parseTagValue: false, isArray: tag => tag === 'entry' });

export function parseYouTube(text) {
  const { feed } = xml.parse(text);
  if (feed === undefined) throw new Error('Not a YouTube feed');
  return (feed.entry ?? []).map(entry => ({
    videoId: entry['yt:videoId'],
    title: entry.title,
    channel: entry.author?.name ?? feed.title,
    publishedAt: new Date(entry.published).toISOString(),
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(entry['yt:videoId'])}`,
  }));
}

// Channel pages mention other channels too, so only trust the spots that name the page's owner.
export function extractChannelId(html) {
  const owner = [
    new RegExp(`<link rel="canonical" href="https://www\\.youtube\\.com/channel/(${CHANNEL_ID})"`),
    new RegExp(`"externalId":"(${CHANNEL_ID})"`),
  ];
  for (const pattern of owner) {
    const match = html.match(pattern);
    if (match) return match[1];
  }
  return null;
}

export function toSection(result, previous, nowIso) {
  if (result.ok) return { status: 'ok', fetchedAt: nowIso, message: result.message ?? null, data: result.data };
  if (previous?.data) return { status: 'stale', fetchedAt: previous.fetchedAt, message: result.message, data: previous.data };
  return { status: 'error', fetchedAt: null, message: result.message, data: null };
}
