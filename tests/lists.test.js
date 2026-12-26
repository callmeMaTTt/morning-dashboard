import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, addDays, agenda, mailRows, ageLabel } from '../src/logic.js';
import { buildPage } from '../scripts/build.mjs';

const TZ = 'Australia/Melbourne';
const NOW = new Date('2030-01-15T23:30:00Z'); // Wednesday 16 January 2030, 10:30 in Melbourne
const timed = (summary, start, end, more = {}) => ({ summary, start: { dateTime: start }, end: { dateTime: end }, ...more });
const allDay = (summary, start, end) => ({ summary, start: { date: start }, end: { date: end } });
const titles = list => list.map(e => e.title);

test('dayKey and addDays use the home time zone and cross months', () => {
  assert.equal(dayKey(NOW, TZ), '2030-01-16');
  assert.equal(addDays('2030-01-31', 1), '2030-02-01');
});

test('agenda: all-day first, then by start time, with the current event marked', () => {
  const { today } = agenda([
    timed('Later', '2030-01-16T14:00:00+11:00', '2030-01-16T15:00:00+11:00', { location: 'Room 2' }),
    timed('Now', '2030-01-16T10:00:00+11:00', '2030-01-16T11:00:00+11:00'),
    allDay('Holiday', '2030-01-16', '2030-01-17'),
  ], NOW, TZ);
  assert.deepEqual(titles(today), ['Holiday', 'Now', 'Later']);
  assert.deepEqual(today.map(e => e.time), ['All day', '10:00 – 11:00', '14:00 – 15:00']);
  assert.deepEqual(today.map(e => e.state), ['', 'now', '']);
  assert.equal(today[2].place, 'Room 2');
});

test('agenda: an all-day event ends the day before its end date', () => {
  const { today } = agenda([allDay('Finished', '2030-01-14', '2030-01-16'), allDay('Trip', '2030-01-14', '2030-01-18')], NOW, TZ);
  assert.deepEqual(titles(today), ['Trip']);
});

test('agenda: events that cross midnight show on both days, with the other day named', () => {
  const { today } = agenda([
    timed('Late one', '2030-01-15T22:00:00+11:00', '2030-01-16T01:00:00+11:00'),
    timed('Night shift', '2030-01-16T22:00:00+11:00', '2030-01-17T02:00:00+11:00'),
    timed('Ended at midnight', '2030-01-15T22:00:00+11:00', '2030-01-16T00:00:00+11:00'),
  ], NOW, TZ);
  assert.deepEqual(today.map(e => [e.title, e.time, e.state]), [
    ['Late one', 'Tue 22:00 – 01:00', 'past'],
    ['Night shift', '22:00 – Thu 02:00', ''],
  ]);
});

test('agenda: skips cancelled and declined events, and names untitled ones', () => {
  const { today } = agenda([
    timed('Cancelled', '2030-01-16T14:00:00+11:00', '2030-01-16T15:00:00+11:00', { status: 'cancelled' }),
    timed('Declined', '2030-01-16T14:00:00+11:00', '2030-01-16T15:00:00+11:00', { attendees: [{ self: true, responseStatus: 'declined' }] }),
    timed(undefined, '2030-01-16T14:00:00+11:00', '2030-01-16T15:00:00+11:00'),
  ], NOW, TZ);
  assert.deepEqual(titles(today), ['(No title)']);
});

test("agenda: tomorrow's first event is the earliest timed one, else an all-day one", () => {
  const all = allDay('Birthday', '2030-01-17', '2030-01-18');
  const events = [all,
    timed('Second', '2030-01-17T11:00:00+11:00', '2030-01-17T12:00:00+11:00'),
    timed('First', '2030-01-17T08:00:00+11:00', '2030-01-17T09:00:00+11:00')];
  assert.equal(agenda(events, NOW, TZ).tomorrow.title, 'First');
  assert.equal(agenda([all], NOW, TZ).tomorrow.title, 'Birthday');
  assert.equal(agenda([], NOW, TZ).tomorrow, null);
});

const thread = (id, date, more = {}) => ({
  id, viewUrl: `https://mail.example.com/${id}`,
  messages: [{ sender: 'sam@example.com', addressDisplayNames: [{ displayName: 'Sam Sample', emailAddress: 'sam@example.com' }], subject: `Subject ${id}`, date, ...more }],
});

test('mailRows: flagged first, then newest, 8 at most', () => {
  const threads = Array.from({ length: 10 }, (_, i) => thread(`t${i}`, `2030-01-15T${10 + i}:00:00Z`));
  const rows = mailRows(threads, ['t2'], NOW, TZ);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.slice(0, 3).map(r => r.id), ['t2', 't9', 't8']);
  assert.deepEqual(rows.slice(0, 2).map(r => r.flagged), [true, false]);
});

test('mailRows: time today, weekday before that; plain address and missing subject', () => {
  const rows = mailRows([
    thread('today', '2030-01-15T22:05:00Z'),
    thread('earlier', '2030-01-14T01:00:00Z', { addressDisplayNames: [], subject: '' }),
  ], [], NOW, TZ);
  assert.deepEqual(rows.map(r => [r.from, r.subject, r.time]), [
    ['Sam Sample', 'Subject today', '09:05'],
    ['sam@example.com', '(No subject)', 'Mon'],
  ]);
});

test('ageLabel', () => {
  assert.equal(ageLabel('2030-01-15T23:10:00Z', NOW), '20m ago');
  assert.equal(ageLabel('2030-01-15T20:30:00Z', NOW), '3h ago');
  assert.equal(ageLabel('2030-01-12T23:30:00Z', NOW), '3d ago');
  assert.equal(ageLabel('2029-11-15T23:30:00Z', NOW), '2mo ago');
});

test('build: code goes in, sample data only in the demo', async () => {
  const real = await buildPage({ demo: false });
  const demo = await buildPage({ demo: true });
  for (const html of [real, demo]) {
    assert.match(html, /^<!DOCTYPE html>/);
    assert.match(html, /function formatClock/);
    assert.doesNotMatch(html, /^export /m);
    assert.doesNotMatch(html, /BUILD:/);
  }
  assert.match(demo, /function demoData/);
  assert.doesNotMatch(real, /function demoData/);
  assert.doesNotMatch(real, /example\.com/);
});
