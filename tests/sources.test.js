import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseWeather, parseStock, parseYouTube, extractChannelId, toSection } from '../scripts/sources.mjs';
import { fetchAll } from '../scripts/fetch-data.mjs';

const fixture = name => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const json = name => JSON.parse(fixture(name));
const NOW = '2030-01-01T06:30:00.000Z';
const EARLIER = '2029-12-31T06:30:00.000Z';
const ID_A = 'UC' + 'a'.repeat(22);
const ID_B = 'UC' + 'b'.repeat(22);

function withCloses(close) {
  const j = json('stock.json');
  j.chart.result[0].indicators.quote[0].close = close;
  return j;
}

test('parseWeather: today, now and five days', () => {
  const w = parseWeather(json('weather.json'));
  assert.equal(w.now, 11.4);
  assert.equal(w.code, 3);
  assert.equal(w.feelsLike, 9.8);
  assert.equal(w.hours.length, 24); // today only
  assert.equal(w.hours[23], 17.5);
  assert.equal(w.sunrise, '2030-01-01T08:38');
  assert.equal(w.sunset, '2030-01-01T17:58');
  assert.equal(w.days.length, 5);
  assert.deepEqual(w.days[1], { date: '2030-01-02', code: 61, max: 12, min: 7.1, rainChance: 85 });
});

test('parseWeather: a broken reply is an error, not empty weather', () => {
  assert.throws(() => parseWeather({}));
});

test('parseStock: change uses the last two real closes, not chartPreviousClose', () => {
  assert.deepEqual(parseStock(json('stock.json'), 'Example Ltd'), {
    symbol: 'EXMPL', name: 'Example Ltd', price: 110, previousClose: 100, changePct: 10,
    currency: 'USD', asOf: new Date(1893510000 * 1000).toISOString(), history: [90, 95, 100, 110],
  });
});

test('parseStock: the same trading day listed twice counts once', () => {
  const j = withCloses([100, 110, 121, 121]);
  const r = j.chart.result[0];
  r.meta.exchangeTimezoneName = 'Australia/Sydney';
  // 10:00 on three days in Sydney, then a second entry at 15:46 on the last day.
  r.timestamp = ['2029-12-26T23:00:00Z', '2029-12-27T23:00:00Z', '2029-12-30T23:00:00Z', '2029-12-31T04:46:00Z']
    .map(t => Date.parse(t) / 1000);
  const s = parseStock(j, 'Example Index');
  assert.equal(s.price, 121);
  assert.equal(s.previousClose, 110);
  assert.equal(s.changePct, 10);
});

test('parseStock: one close gives a price but no change', () => {
  const s = parseStock(withCloses([null, null, 42]), 'Example Ltd');
  assert.equal(s.price, 42);
  assert.equal(s.previousClose, null);
  assert.equal(s.changePct, null);
});

test('parseStock: no closes is an error', () => {
  assert.throws(() => parseStock(withCloses([null, null]), 'Example Ltd'));
});

test('parseYouTube: reads videos, keeps ids and titles as text', () => {
  const videos = parseYouTube(fixture('youtube-two.xml'));
  assert.equal(videos.length, 2);
  assert.deepEqual(videos[0], {
    videoId: '0012345678', title: 'Bread & butter: a made-up video', channel: 'Example Channel',
    publishedAt: '2030-01-01T06:00:00.000Z', url: 'https://www.youtube.com/watch?v=0012345678',
  });
  assert.equal(videos[1].title, '2030');
});

test('parseYouTube: one video is still an array; no videos is an empty array', () => {
  assert.equal(parseYouTube(fixture('youtube-one.xml')).length, 1);
  assert.deepEqual(parseYouTube(fixture('youtube-empty.xml')), []);
});

test('parseYouTube: a web page instead of a feed is an error', () => {
  assert.throws(() => parseYouTube('<html><body>Sorry</body></html>'));
});

test('extractChannelId: finds the page owner, or null', () => {
  assert.equal(extractChannelId(
    `<script>{"channelId":"${ID_B}"}</script><link rel="canonical" href="https://www.youtube.com/channel/${ID_A}">`), ID_A);
  assert.equal(extractChannelId(`{"externalId":"${ID_A}"}`), ID_A);
  assert.equal(extractChannelId('<html></html>'), null);
});

test('toSection: success', () => {
  assert.deepEqual(toSection({ ok: true, data: [1] }, null, NOW),
    { status: 'ok', fetchedAt: NOW, message: null, data: [1] });
});

test('toSection: failure keeps earlier data and its time', () => {
  const previous = { status: 'ok', fetchedAt: EARLIER, message: null, data: [1] };
  assert.deepEqual(toSection({ ok: false, message: 'Timed out' }, previous, NOW),
    { status: 'stale', fetchedAt: EARLIER, message: 'Timed out', data: [1] });
});

test('toSection: failure with nothing earlier', () => {
  const failed = { status: 'error', fetchedAt: null, message: 'Timed out', data: null };
  assert.deepEqual(toSection({ ok: false, message: 'Timed out' }, null, NOW), failed);
  assert.deepEqual(toSection({ ok: false, message: 'Timed out' }, failed, NOW), failed);
});

// The whole script, with a pretend internet.
const config = {
  home: { name: 'Exampleville', lat: 1.5, lon: 2.5, tz: 'Europe/Madrid' },
  stocks: [{ symbol: 'GOOD', name: 'Good Co' }, { symbol: 'BAD', name: 'Bad Co' }],
  channels: [
    { name: 'Example Channel', url: `https://www.youtube.com/channel/${ID_A}`, channelId: null },
    { name: 'Solo Channel', url: 'https://www.youtube.com/@solo', channelId: null },
  ],
};
function pretendInternet(broken = []) {
  const calls = [];
  const fetch = async url => {
    calls.push(url);
    if (broken.some(b => url.includes(b))) return new Response('no', { status: 404 });
    if (url.includes('open-meteo')) return new Response(fixture('weather.json'));
    if (url.includes('finance')) return new Response(fixture('stock.json'));
    if (url.includes(`channel_id=${ID_A}`)) return new Response(fixture('youtube-two.xml'));
    if (url.includes(`channel_id=${ID_B}`)) return new Response(fixture('youtube-one.xml'));
    if (url.endsWith('/@solo')) return new Response(`<link rel="canonical" href="https://www.youtube.com/channel/${ID_B}">`);
    return new Response('no', { status: 404 });
  };
  return { fetch, calls, now: () => new Date(NOW), wait: async () => {} };
}

test('fetchAll: everything works, videos merged newest first', async () => {
  const net = pretendInternet();
  const out = await fetchAll(config, null, net);
  assert.equal(out.weather.status, 'ok');
  assert.equal(out.stocks.data.length, 2);
  assert.deepEqual(out.youtube.data.map(v => v.videoId), ['0012345678', 'soloVideo01', 'exampleVid2']);
  assert.deepEqual(out.resolvedChannels, [
    { url: config.channels[0].url, channelId: ID_A },
    { url: config.channels[1].url, channelId: ID_B },
  ]);
  const weatherUrl = new URL(net.calls.find(u => u.includes('open-meteo')));
  assert.equal(weatherUrl.searchParams.get('timezone'), 'Europe/Madrid');
  assert.equal(weatherUrl.searchParams.get('forecast_days'), '5');
});

test('fetchAll: one bad stock is retried once, named, and does not stop the rest', async () => {
  const net = pretendInternet(['/BAD']);
  const out = await fetchAll(config, null, net);
  assert.equal(out.stocks.status, 'ok');
  assert.deepEqual(out.stocks.data.map(s => s.name), ['Good Co']);
  assert.match(out.stocks.message, /Bad Co/);
  assert.equal(net.calls.filter(u => u.includes('/BAD')).length, 2);
});

test('fetchAll: a bad stock or channel keeps its earlier entry', async () => {
  const oldStock = { symbol: 'BAD', name: 'Bad Co', price: 7, previousClose: 7, changePct: 0, currency: 'USD', asOf: EARLIER };
  const oldVideo = { videoId: 'oldSolo', title: 'Old', channel: 'Solo Channel', publishedAt: '2029-12-29T00:00:00.000Z', url: 'https://www.youtube.com/watch?v=oldSolo' };
  const previous = {
    stocks: { status: 'ok', fetchedAt: EARLIER, message: null, data: [oldStock] },
    youtube: { status: 'ok', fetchedAt: EARLIER, message: null, data: [oldVideo] },
  };
  const out = await fetchAll(config, previous, pretendInternet(['/BAD', ID_B]));
  assert.deepEqual(out.stocks.data[1], oldStock);
  assert.ok(out.youtube.data.some(v => v.videoId === 'oldSolo'));
  assert.match(out.youtube.message, /Solo Channel/);
});

test('fetchAll: every stock failing does not touch weather or YouTube', async () => {
  const out = await fetchAll(config, null, pretendInternet(['finance']));
  assert.equal(out.stocks.status, 'error');
  assert.equal(out.weather.status, 'ok');
  assert.equal(out.youtube.status, 'ok');
});

test('fetchAll: no channels is an empty list, not an error', async () => {
  const out = await fetchAll({ ...config, channels: [] }, null, pretendInternet());
  assert.equal(out.youtube.status, 'ok');
  assert.deepEqual(out.youtube.data, []);
});

test('fetchAll: a saved channel id is used without looking it up again', async () => {
  const net = pretendInternet();
  const channels = [{ name: 'Solo Channel', url: 'https://www.youtube.com/@solo', channelId: ID_B }];
  const out = await fetchAll({ ...config, channels }, null, net);
  assert.equal(net.calls.some(u => u.endsWith('/@solo')), false);
  assert.deepEqual(out.resolvedChannels, []);
});

test('fetchAll: never opens a channel link that is not YouTube', async () => {
  const net = pretendInternet();
  const channels = [{ name: 'Odd', url: 'https://evil.example/@solo', channelId: null }];
  const out = await fetchAll({ ...config, channels }, null, net);
  assert.equal(net.calls.some(u => u.includes('evil.example')), false);
  assert.equal(out.youtube.status, 'error');
});
