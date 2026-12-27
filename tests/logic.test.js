import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatClock, monthGrid, isStale, describeWeather,
  formatChange, formatPrice, isoWeek, sparkline, safeUrl,
  agenda, callWindows, callCard, zonedTime, timeRange,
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

test('isoWeek: Monday-first weeks, including the turn of the year', () => {
  assert.equal(isoWeek('2026-12-26'), 52);
  assert.equal(isoWeek('2027-01-01'), 53);
  assert.equal(isoWeek('2027-01-04'), 1);
  assert.equal(isoWeek('2030-01-16'), 3);
});

test('sparkline: highest at the top, lowest at the bottom, flat in the middle', () => {
  assert.equal(sparkline([1, 3, 2], 100, 20), '0,20 50,0 100,10');
  assert.equal(sparkline([5, 5], 100, 20), '0,10 100,10');
  assert.equal(sparkline([5], 100, 20), null);
  assert.equal(sparkline(undefined, 100, 20), null);
});

test('safeUrl: only https links', () => {
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('http://example.com'), null);
  assert.equal(safeUrl(null), null);
  assert.equal(safeUrl('https://example.com'), 'https://example.com');
});

// Call home. Robin is made up.
const WINTER = new Date('2026-12-28T06:00:00Z'); // Monday, 07:00 in Madrid and 17:00 in Melbourne
const ME = { awakeFrom: '08:00', awakeTo: '22:00' };
const ROBIN = { name: 'Robin', tz: MEL, awakeFrom: '08:00', awakeTo: '22:00' };
const busyWith = (...events) => agenda(events.map(([start, end]) => (start.includes('T')
  ? { summary: 'Busy', start: { dateTime: start }, end: { dateTime: end } }
  : { summary: 'All day', start: { date: start }, end: { date: end } })), WINTER, MAD).today;
const windows = (more = {}) => callWindows({ now: WINTER, myTz: MAD, me: ME, person: ROBIN, busy: [], ...more });
const inMadrid = list => list.map(w => `${formatClock(new Date(w.start), MAD, MAD).time}-${formatClock(new Date(w.end), MAD, MAD).time}`);

test('callWindows: hours when both are awake', () => {
  assert.deepEqual(windows(), [{ start: '2026-12-28T07:00:00.000Z', end: '2026-12-28T11:00:00.000Z' }]);
  assert.deepEqual(inMadrid(windows()), ['08:00-12:00']);
});

test('callWindows: a busy event splits a window', () => {
  const busy = busyWith(['2026-12-28T09:00:00+01:00', '2026-12-28T10:00:00+01:00']);
  assert.deepEqual(inMadrid(windows({ busy })), ['08:00-09:00', '10:00-12:00']);
});

test('callWindows: overlapping events and one that began before the window', () => {
  const busy = busyWith(['2026-12-28T07:00:00+01:00', '2026-12-28T08:30:00+01:00'],
    ['2026-12-28T09:30:00+01:00', '2026-12-28T10:30:00+01:00'], ['2026-12-28T10:00:00+01:00', '2026-12-28T11:00:00+01:00']);
  assert.deepEqual(inMadrid(windows({ busy })), ['08:30-09:30', '11:00-12:00']);
});

test('callWindows: weekday hours apply on their weekdays only', () => {
  const person = { ...ROBIN, weekdayFrom: '18:00', weekdayTo: '21:00' };
  assert.deepEqual(inMadrid(windows({ person })), ['08:00-11:00']);
  assert.deepEqual(inMadrid(windows({ person, now: new Date('2026-12-27T06:00:00Z') })), ['08:00-12:00']); // Sunday
});

test('callWindows: the weekday is theirs, not mine', () => {
  // Sunday evening in Madrid is already Monday morning in Melbourne.
  const person = { ...ROBIN, awakeFrom: '06:00', weekdayFrom: '07:00', weekdayTo: '07:45' };
  const now = new Date('2026-12-27T06:00:00Z');
  assert.deepEqual(inMadrid(windows({ person, now })), ['08:00-12:00', '21:00-21:45']);
});

test('callWindows: daylight saving in both places', () => {
  assert.deepEqual(inMadrid(windows({ now: new Date('2027-04-05T06:00:00Z') })), ['08:00-14:00']);
});

test('callWindows: gaps shorter than half an hour are left out', () => {
  const busy = busyWith(['2026-12-28T09:00:00+01:00', '2026-12-28T10:00:00+01:00'], ['2026-12-28T10:20:00+01:00', '2026-12-28T11:00:00+01:00']);
  assert.deepEqual(inMadrid(windows({ busy })), ['08:00-09:00', '11:00-12:00']);
});

test('callWindows: an all-day event blocks nothing', () => {
  const busy = busyWith(['2026-12-28', '2026-12-29']);
  assert.equal(busy.length, 1);
  assert.deepEqual(inMadrid(windows({ busy })), ['08:00-12:00']);
});

test('callWindows: no overlap', () => {
  assert.deepEqual(windows({ person: { ...ROBIN, awakeFrom: '08:00', awakeTo: '12:00' } }), []);
});

test('zonedTime: either side of a clock change', () => {
  assert.equal(zonedTime('2027-03-28', '01:30', MAD).toISOString(), '2027-03-28T00:30:00.000Z');
  assert.equal(zonedTime('2027-03-28', '08:00', MAD).toISOString(), '2027-03-28T06:00:00.000Z');
  assert.equal(zonedTime('2027-04-04', '08:00', MEL).toISOString(), '2027-04-03T22:00:00.000Z');
  assert.equal(zonedTime('2027-04-04', '00:30', MEL).toISOString(), '2027-04-03T13:30:00.000Z');
});

test('timeRange: am and pm are named once if they match', () => {
  const range = (a, b, short) => timeRange(`2026-12-28T${a}:00Z`, `2026-12-28T${b}:00Z`, 'UTC', short);
  assert.equal(range('08:00', '09:30'), '8:00–9:30am');
  assert.equal(range('18:00', '19:30', true), '6–7:30pm');
  assert.equal(range('11:00', '13:00'), '11:00am–1:00pm');
  assert.equal(range('12:00', '12:30'), '12:00–12:30pm');
  assert.equal(range('00:00', '01:00', true), '12–1am');
});

const card = (time, more = {}) => callCard({ now: new Date(time), myTz: MAD, me: ME, person: ROBIN, busy: [], ...more });

test('callCard: who, how far ahead, and both times', () => {
  const c = card('2026-12-28T04:45:00Z'); // 05:45 in Madrid
  assert.equal(c.city, 'Melbourne');
  assert.equal(c.ahead, '10h ahead');
  assert.deepEqual(c.windows, [{ mine: '8:00am–12:00pm', theirs: '6–10pm', state: '', label: 'next in 2h 15m' }]);
  assert.equal(c.tomorrow, null);
  assert.equal(card('2026-12-28T04:45:00Z', { person: { ...ROBIN, tz: 'America/New_York' } }).ahead, '6h behind');
  assert.equal(card('2026-12-28T04:45:00Z', { person: { ...ROBIN, tz: MAD } }).ahead, 'same time');
  assert.equal(card('2026-12-28T04:45:00Z', { person: { ...ROBIN, tz: 'America/New_York' } }).city, 'New York');
});

test('callCard: marks now, only counts down to the next one, and drops finished ones', () => {
  const busy = busyWith(['2026-12-28T08:30:00+01:00', '2026-12-28T09:00:00+01:00'], ['2026-12-28T09:30:00+01:00', '2026-12-28T10:00:00+01:00'], ['2026-12-28T10:30:00+01:00', '2026-12-28T11:00:00+01:00']);
  const labels = time => card(time, { busy }).windows.map(w => w.label);
  assert.deepEqual(labels('2026-12-28T06:30:00Z'), ['next in 30m', '', '']); // 3 of the 4
  assert.deepEqual(labels('2026-12-28T07:00:00Z'), ['now', '', '']);
  assert.deepEqual(labels('2026-12-28T07:30:00Z'), ['next in 30m', '', '']);
  assert.deepEqual(labels('2026-12-28T10:15:00Z'), ['now']);
});

test('callCard: nothing left today shows tomorrow, without busy times', () => {
  const c = card('2026-12-28T11:00:00Z'); // 12:00 in Madrid
  assert.deepEqual(c.windows, []);
  assert.deepEqual(c.tomorrow, ['8:00am–12:00pm']);
  const never = { ...ROBIN, awakeFrom: '08:00', awakeTo: '12:00' };
  assert.deepEqual(card('2026-12-28T11:00:00Z', { person: never }).tomorrow, []);
});

test('callCard: the bar covers my awake hours', () => {
  const { bar } = card('2026-12-28T08:24:00Z'); // 09:24, a tenth of the way through 08:00-22:00
  assert.deepEqual([bar.from, bar.to, Math.round(bar.now)], ['8am', '10pm', 10]);
  assert.deepEqual(bar.windows.map(w => [Math.round(w.left), Math.round(w.width)]), [[0, 29]]);
  assert.equal(bar.text, 'Good times today: 8:00am–12:00pm. The time now is 9:24am.');
  assert.equal(card('2026-12-28T06:00:00Z').bar.now, null); // before I am up
});
