import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatClock, monthGrid, isStale, describeWeather,
  formatChange, formatPrice, sortTasks, safeUrl,
} from '../src/logic.js';

const MEL = 'Australia/Melbourne';
const MAD = 'Europe/Madrid';

test('formatClock: summer in Melbourne', () => {
  const now = new Date('2026-12-26T06:19:00Z');
  assert.deepEqual(formatClock(now, MEL, MEL), { time: '17:19', day: 'Sat', offset: '' });
  assert.deepEqual(formatClock(now, MAD, MEL), { time: '07:19', day: 'Sat', offset: '-10h' });
});

test('formatClock: offset follows daylight saving', () => {
  const now = new Date('2026-07-01T00:00:00Z');
  assert.deepEqual(formatClock(now, MAD, MEL), { time: '02:00', day: 'Wed', offset: '-8h' });
});

test('formatClock: cities can be on different days', () => {
  const now = new Date('2026-12-26T14:00:00Z');
  assert.deepEqual(formatClock(now, MEL, MEL), { time: '01:00', day: 'Sun', offset: '' });
  assert.deepEqual(formatClock(now, MAD, MEL), { time: '15:00', day: 'Sat', offset: '-10h' });
});

test('formatClock: ahead of home, half hours, and midnight as 00:00', () => {
  const now = new Date('2026-12-26T13:00:00Z');
  assert.equal(formatClock(now, 'Pacific/Auckland', MEL).offset, '+2h');
  assert.equal(formatClock(now, 'Asia/Kolkata', MEL).offset, '-5h 30m');
  assert.equal(formatClock(now, MEL, MEL).time, '00:00');
});

test('monthGrid: January 2027 starts on a Friday', () => {
  const grid = monthGrid(2027, 1);
  assert.deepEqual(grid.slice(0, 5), [null, null, null, null, 1]);
  assert.deepEqual(grid.filter(Boolean), Array.from({ length: 31 }, (_, i) => i + 1));
});

test('monthGrid: month starting on Monday, and leap February', () => {
  assert.equal(monthGrid(2027, 2)[0], 1);
  assert.equal(monthGrid(2027, 2).filter(Boolean).length, 28);
  assert.equal(monthGrid(2028, 2).filter(Boolean).length, 29);
});

test('isStale: compares dates in the home time zone', () => {
  const made = '2026-12-26T19:55:00Z';
  assert.equal(isStale(made, new Date('2026-12-26T20:30:00Z'), MEL), false);
  assert.equal(isStale(made, new Date('2026-12-27T13:30:00Z'), MEL), true);
});

test('isStale: a missing or broken date counts as stale', () => {
  assert.equal(isStale(null, new Date('2026-12-26T20:30:00Z'), MEL), true);
  assert.equal(isStale('nonsense', new Date('2026-12-26T20:30:00Z'), MEL), true);
});

test('describeWeather: known and unknown codes', () => {
  assert.equal(describeWeather(0).label, 'Clear');
  assert.equal(describeWeather(95).label, 'Thunderstorm');
  assert.ok(describeWeather(61).icon);
  assert.equal(describeWeather(1234).label, 'Unknown');
  assert.equal(describeWeather(null).label, 'Unknown');
});

test('formatChange: always signed, except zero', () => {
  assert.equal(formatChange(1.23), '+1.2%');
  assert.equal(formatChange(-0.4), '-0.4%');
  assert.equal(formatChange(0), '0.0%');
  assert.equal(formatChange(-0.01), '0.0%');
  assert.equal(formatChange(0.04), '0.0%');
  assert.equal(formatChange(null), '-');
});

test('formatPrice: 4 decimals for exchange rates, otherwise 2 with commas', () => {
  assert.equal(formatPrice(0.56784, 'AUDEUR=X'), '0.5678');
  assert.equal(formatPrice(1234.5, '^GSPC'), '1,234.50');
  assert.equal(formatPrice(null, '^GSPC'), '-');
});

test('sortTasks: open oldest first, then done newest first', () => {
  const tasks = [
    { title: 'done early', done: true, createdAt: '2026-12-01', doneAt: '2026-12-02' },
    { title: 'open new', done: false, createdAt: '2026-12-05', doneAt: null },
    { title: 'done late', done: true, createdAt: '2026-12-01', doneAt: '2026-12-06' },
    { title: 'open old', done: false, createdAt: '2026-12-03', doneAt: null },
  ];
  const before = structuredClone(tasks);
  assert.deepEqual(sortTasks(tasks).map(t => t.title), ['open old', 'open new', 'done late', 'done early']);
  assert.deepEqual(tasks, before);
});

test('safeUrl: only https links', () => {
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('http://example.com'), null);
  assert.equal(safeUrl(null), null);
  assert.equal(safeUrl('https://example.com'), 'https://example.com');
});
