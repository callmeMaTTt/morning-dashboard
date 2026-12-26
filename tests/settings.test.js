import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelUrl, validateConfig } from '../src/logic.js';

const ID = 'UC' + 'a'.repeat(22);
const good = () => ({
  home: { name: ' Exampleville ', lat: '40.4', lon: '-3.7', tz: 'Europe/Madrid' },
  clocks: [{ name: 'London', tz: 'Europe/London' }],
  stocks: [{ symbol: ' exmpl ', name: 'Example Ltd' }],
  channels: [{ name: 'Example', url: 'youtube.com/@example' }],
});

test('channelUrl: accepts channel links and tidies them', () => {
  assert.equal(channelUrl('youtube.com/@example'), 'https://www.youtube.com/@example');
  assert.equal(channelUrl('https://m.youtube.com/@example/videos?x=1'), 'https://www.youtube.com/@example');
  assert.equal(channelUrl(`https://www.youtube.com/channel/${ID}`), `https://www.youtube.com/channel/${ID}`);
  assert.equal(channelUrl('https://www.youtube.com/c/Example'), 'https://www.youtube.com/c/Example');
});

test('channelUrl: refuses videos, other sites and lookalikes', () => {
  for (const bad of ['https://www.youtube.com/watch?v=abc', 'https://youtube.com.evil.example/@example',
    'https://example.com/@example', 'javascript:alert(1)', 'https://www.youtube.com/', '', null]) {
    assert.equal(channelUrl(bad), null, String(bad));
  }
});

test('validateConfig: tidies good settings', () => {
  const { config, errors } = validateConfig(good());
  assert.deepEqual(errors, []);
  assert.deepEqual(config, {
    home: { name: 'Exampleville', lat: 40.4, lon: -3.7, tz: 'Europe/Madrid' },
    clocks: [{ name: 'London', tz: 'Europe/London' }],
    stocks: [{ symbol: 'EXMPL', name: 'Example Ltd' }],
    channels: [{ name: 'Example', url: 'https://www.youtube.com/@example', channelId: null }],
  });
});

test('validateConfig: ignores empty rows and names a stock by its symbol if needed', () => {
  const raw = good();
  raw.clocks.push({ name: '', tz: ' ' });
  raw.stocks = [{ symbol: 'ABC', name: '' }, { symbol: '', name: '' }];
  const { config, errors } = validateConfig(raw);
  assert.deepEqual(errors, []);
  assert.equal(config.clocks.length, 1);
  assert.deepEqual(config.stocks, [{ symbol: 'ABC', name: 'ABC' }]);
});

test('validateConfig: a channel keeps its found id until its link changes', () => {
  const before = [{ name: 'Example', url: 'https://www.youtube.com/@example', channelId: ID }];
  assert.equal(validateConfig(good(), before).config.channels[0].channelId, ID);
  const raw = good();
  raw.channels[0].url = 'https://www.youtube.com/@other';
  assert.equal(validateConfig(raw, before).config.channels[0].channelId, null);
});

test('validateConfig: says what is wrong, in words', () => {
  const problem = change => { const raw = good(); change(raw); return validateConfig(raw).errors.join(' '); };
  assert.match(problem(r => { r.home.tz = 'Europe/Nowhere'; }), /Europe\/Nowhere.*time zone/);
  assert.match(problem(r => { r.home.tz = ''; }), /time zone/);
  assert.match(problem(r => { r.home.lat = '95'; }), /Latitude/);
  assert.match(problem(r => { r.home.lon = ''; }), /Longitude/);
  assert.match(problem(r => { r.home.name = ''; }), /home city/i);
  assert.match(problem(r => { r.clocks[0].tz = 'London'; }), /London.*time zone/);
  assert.match(problem(r => { r.channels[0].url = 'https://example.com/x'; }), /Example.*YouTube channel/);
  assert.match(problem(r => { r.clocks = Array(7).fill({ name: 'London', tz: 'Europe/London' }); }), /6 clocks/);
  assert.match(problem(r => { r.stocks = Array(11).fill({ symbol: 'A', name: 'A' }); }), /10 stocks/);
});
