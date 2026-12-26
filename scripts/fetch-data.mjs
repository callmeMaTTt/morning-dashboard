// Fetches weather, stocks and YouTube uploads, and prints them as JSON.
// Usage: node scripts/fetch-data.mjs --config config.json [--previous snapshot.json]
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parseWeather, parseStock, parseYouTube, extractChannelId, toSection } from './sources.mjs';

const TIMEOUT_MS = 10_000;
const MAX_VIDEOS = 10;

const realNet = {
  fetch: globalThis.fetch,
  now: () => new Date(),
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
};

async function getText(url, net) {
  for (let attempt = 1; ; attempt++) {
    try {
      const reply = await net.fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!reply.ok) throw new Error(`HTTP ${reply.status}`);
      return await reply.text();
    } catch (error) {
      if (attempt === 2) throw error;
      await net.wait(1000);
    }
  }
}

const failure = names => `Couldn't update: ${names.join(', ')}`;

async function getWeather({ home }, net) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: home.lat,
    longitude: home.lon,
    current: 'temperature_2m,apparent_temperature,weather_code',
    hourly: 'temperature_2m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
    forecast_days: 5,
    timezone: home.tz,
  });
  try {
    return { ok: true, data: parseWeather(JSON.parse(await getText(url.href, net))) };
  } catch {
    return { ok: false, message: failure(['weather']) };
  }
}

async function getStocks({ stocks = [] }, previous, net) {
  const data = [];
  const failed = [];
  let fresh = 0;
  // One at a time, because asking for many at once can be refused.
  for (const { symbol, name } of stocks) {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1mo&interval=1d`;
      data.push(parseStock(JSON.parse(await getText(url, net)), name));
      fresh++;
    } catch {
      failed.push(name);
      const earlier = previous?.data?.find(s => s.symbol === symbol);
      if (earlier) data.push(earlier); // its own "as of" time shows its age
    }
  }
  return result(data, failed, fresh);
}

async function findChannelId({ url, channelId }, net) {
  if (channelId) return channelId;
  const link = new URL(url);
  if (link.protocol !== 'https:' || !['www.youtube.com', 'youtube.com'].includes(link.hostname)) {
    throw new Error('Not a YouTube link');
  }
  const direct = link.pathname.match(/^\/channel\/(UC[\w-]{22})(\/|$)/);
  const id = direct ? direct[1] : extractChannelId(await getText(`https://www.youtube.com${link.pathname}`, net));
  if (!id) throw new Error('No channel found');
  return id;
}

async function getYouTube({ channels = [] }, previous, net) {
  const videos = [];
  const failed = [];
  const resolvedChannels = [];
  let fresh = 0;
  for (const channel of channels) {
    try {
      const id = await findChannelId(channel, net);
      if (!channel.channelId) resolvedChannels.push({ url: channel.url, channelId: id });
      const found = parseYouTube(await getText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, net));
      videos.push(...found.map(v => ({ ...v, channel: channel.name || v.channel })));
      fresh++;
    } catch {
      failed.push(channel.name);
      videos.push(...(previous?.data ?? []).filter(v => v.channel === channel.name));
    }
  }
  videos.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { ...result(videos.slice(0, MAX_VIDEOS), failed, fresh), resolvedChannels };
}

// Only a failure if something was asked for and nothing at all came back.
function result(data, failed, fresh) {
  if (failed.length && !fresh) return { ok: false, message: failure(failed) };
  return { ok: true, data, message: failed.length ? failure(failed) : null };
}

export async function fetchAll(config, previous, net = realNet) {
  const [weather, stocks, youtube] = await Promise.all([
    getWeather(config, net),
    getStocks(config, previous?.stocks, net),
    getYouTube(config, previous?.youtube, net),
  ]);
  const nowIso = net.now().toISOString();
  return {
    weather: toSection(weather, previous?.weather, nowIso),
    stocks: toSection(stocks, previous?.stocks, nowIso),
    youtube: toSection(youtube, previous?.youtube, nowIso),
    resolvedChannels: youtube.resolvedChannels,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { config: { type: 'string' }, previous: { type: 'string' } } });
  if (!values.config) {
    console.error('Usage: node scripts/fetch-data.mjs --config <file> [--previous <file>]');
    process.exit(1);
  }
  const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
  const previous = values.previous ? await readJson(values.previous) : null;
  console.log(JSON.stringify(await fetchAll(await readJson(values.config), previous), null, 2));
}
