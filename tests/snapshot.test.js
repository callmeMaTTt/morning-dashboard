import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSnapshot, withChannelIds } from '../scripts/make-snapshot.mjs';
import { unwrap } from '../scripts/files.mjs';

const NOW = '2030-01-01T06:30:00.000Z';
const section = { status: 'ok', fetchedAt: NOW, message: null, data: [] };
const data = { weather: section, stocks: section, youtube: section, resolvedChannels: [] };
const briefing = (lines, emailIds = []) => ({ lines, emailIds });

test('makeSnapshot: puts the briefing and the data together', () => {
  assert.deepEqual(makeSnapshot(data, briefing([' A quiet day. '], ['t1']), NOW), {
    generatedAt: NOW, briefing: { lines: ['A quiet day.'], emailIds: ['t1'] },
    weather: section, stocks: section, youtube: section,
  });
});

test('makeSnapshot: refuses a briefing that breaks the limits', () => {
  const words = n => Array(n).fill('word').join(' ');
  assert.throws(() => makeSnapshot(data, briefing([]), NOW), /at least 1 line/);
  assert.throws(() => makeSnapshot(data, briefing(Array(6).fill('Hi.')), NOW), /5 lines/);
  assert.throws(() => makeSnapshot(data, briefing([words(50), words(41)]), NOW), /91 words/);
  assert.doesNotThrow(() => makeSnapshot(data, briefing([words(50), words(40)]), NOW));
  assert.throws(() => makeSnapshot(data, briefing(['Hi.'], ['a', 'b', 'c', 'd']), NOW), /3 emails/);
  assert.throws(() => makeSnapshot(data, { lines: 'Hi.' }, NOW), /lines/);
});

test('makeSnapshot: refuses to save if a source is missing', () => {
  assert.throws(() => makeSnapshot({ ...data, stocks: undefined }, briefing(['Hi.']), NOW), /stocks/);
});

test('withChannelIds: fills in new ids and changes nothing else', () => {
  const channels = [{ name: 'A', url: 'u1', channelId: null }, { name: 'B', url: 'u2', channelId: 'old' }];
  assert.deepEqual(withChannelIds(channels, [{ url: 'u1', channelId: 'new' }]),
    [{ name: 'A', url: 'u1', channelId: 'new' }, { name: 'B', url: 'u2', channelId: 'old' }]);
});

test('unwrap: accepts a plain document or one saved by the database tool', () => {
  assert.deepEqual(unwrap('{"home":1}'), { home: 1 });
  assert.deepEqual(unwrap('{"id":"main","version":3,"data":{"home":1},"updatedAt":"x"}\n'), { home: 1 });
});
