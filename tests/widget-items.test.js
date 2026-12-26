import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseUrl, itemId, filterNew, toItemDoc, readSeen } from '../scripts/widget-items.mjs';
import { widgetView, validateWidget, postedLabel } from '../src/logic.js';

const job = (title, company, url, more = {}) => ({ title, subtitle: `${company} · Sydney`, details: [], url, ...more });
const seen = (item, reaction = null) => ({ id: itemId('w', item), data: { widgetId: 'w', reaction, ...item } });
const RUN = '2030-01-02T19:30:00.000Z';
const BEFORE = '2030-01-01T19:30:00.000Z';

test('normaliseUrl: host case, tracking, fragment and trailing slash do not matter', () => {
  assert.equal(normaliseUrl('https://Jobs.example.com/a/?utm_source=x#top'), normaliseUrl('https://jobs.example.com/a'));
  assert.equal(normaliseUrl('https://jobs.example.com/a?id=1&utm_medium=y'), 'https://jobs.example.com/a?id=1');
  assert.equal(normaliseUrl('https://jobs.example.com/Role'), 'https://jobs.example.com/Role'); // paths can be case-sensitive
});

test('itemId: same page, same id; different query, different id', () => {
  const id = url => itemId('w', job('Intern', 'Example', url));
  assert.equal(id('https://Jobs.example.com/a/?utm_source=x#top'), id('https://jobs.example.com/a'));
  assert.notEqual(id('https://jobs.example.com/a?id=1'), id('https://jobs.example.com/a?id=2'));
  assert.match(id('https://jobs.example.com/a'), /^[0-9a-f]+$/);
});

test('itemId: without a link, uses the title; widgets do not share ids', () => {
  const idea = title => ({ title, subtitle: 'About 30 seconds', details: [], url: null });
  assert.equal(itemId('w', idea('My  Morning')), itemId('w', idea('my morning')));
  assert.notEqual(itemId('w', idea('My morning')), itemId('v', idea('My morning')));
});

test('filterNew: same title and company on two sites is one item', () => {
  const found = [job('Growth Intern', 'Example Co', 'https://a.example.com/1'), job('growth  INTERN', 'EXAMPLE co', 'https://b.example.com/9')];
  assert.deepEqual(filterNew('w', found, []).map(i => i.url), ['https://a.example.com/1']);
});

test('filterNew: same title at two companies is two items, in the order found', () => {
  const found = [job('Intern', 'Zed', 'https://a.example.com/1'), job('Intern', 'Acme', 'https://b.example.com/2')];
  assert.deepEqual(filterNew('w', found, []).map(i => i.url), found.map(i => i.url));
});

test('filterNew: anything shown before is never new, whatever the reaction', () => {
  const old = [seen(job('A', 'X', 'https://x.example.com/a')), seen(job('B', 'X', 'https://x.example.com/b'), 'saved'), seen(job('C', 'X', 'https://x.example.com/c'), 'dismissed')];
  const found = [job('A', 'X', 'https://x.example.com/a?utm_source=y'), job('B', 'X', 'https://other.example.com/b'), job('C', 'X', 'https://x.example.com/c'), job('D', 'X', 'https://x.example.com/d')];
  assert.deepEqual(filterNew('w', found, old).map(i => i.title), ['D']);
});

test('filterNew: an empty list stays empty', () => {
  assert.deepEqual(filterNew('w', [], []), []);
});

test('toItemDoc: exactly the saved fields, with no reaction', () => {
  assert.deepEqual(toItemDoc('w', { ...job('A', 'X', 'https://x.example.com/a'), extra: 1 }, RUN), {
    widgetId: 'w', title: 'A', subtitle: 'X · Sydney', details: [], url: 'https://x.example.com/a',
    postedAt: null, closesAt: null, firstSeenAt: RUN, reaction: null, reactedAt: null,
  });
});

test('readSeen: one saved document per line', () => {
  assert.deepEqual(readSeen('{"id":"a","data":{"title":"A"},"version":1}\n{"id":"b","data":{"title":"B"},"version":2}\n').map(d => d.id), ['a', 'b']);
  assert.deepEqual(readSeen('[]'), []);
  assert.deepEqual(readSeen(''), []);
});

// What a widget shows on the page
const item = (id, firstSeenAt, reaction = null) => ({ id, title: id, firstSeenAt, reaction, reactedAt: null });
const ok = { status: 'ok', runAt: RUN, newCount: 1, message: null };

test('widgetView: before the first run', () => {
  assert.equal(widgetView(null, []).note, 'First results tomorrow morning.');
});

test('widgetView: only the latest run is new; dismissed is hidden; saved is kept', () => {
  const view = widgetView(ok, [item('new', RUN), item('gone', RUN, 'dismissed'), item('kept', RUN, 'saved'), item('old', BEFORE), item('oldSaved', BEFORE, 'saved')]);
  assert.deepEqual(view.fresh.map(i => i.id), ['new', 'kept']);
  assert.deepEqual(view.saved.map(i => i.id), ['kept', 'oldSaved']);
  assert.equal(view.note, null);
});

test('widgetView: nothing new, and everything dealt with', () => {
  assert.equal(widgetView({ ...ok, newCount: 0 }, [item('old', BEFORE)]).note, 'Nothing new today.');
  assert.equal(widgetView(ok, [item('gone', RUN, 'dismissed')]).note, 'You’ve been through everything new.');
});

test('widgetView: a failed run says so and still shows the last good items', () => {
  const view = widgetView({ status: 'error', runAt: RUN, newCount: 0, message: 'Search failed' }, [item('older', '2029-12-30T19:30:00.000Z'), item('recent', BEFORE)]);
  assert.equal(view.note, 'Couldn’t update today: Search failed');
  assert.deepEqual(view.fresh.map(i => i.id), ['recent']);
});

const raw = { name: ' Jobs ', kind: 'find', request: ' Find jobs ', maxItems: '8', paused: false };
const active = n => Array.from({ length: n }, (_, i) => ({ id: `o${i}`, paused: false }));

test('validateWidget: tidies a good widget', () => {
  assert.deepEqual(validateWidget(raw, []), { widget: { name: 'Jobs', kind: 'find', request: 'Find jobs', maxItems: 8, paused: false }, errors: [] });
});

test('validateWidget: says what is wrong', () => {
  const errors = (change, others = []) => validateWidget({ ...raw, ...change }, others).errors.join(' ');
  assert.match(errors({ name: '' }), /name/);
  assert.match(errors({ name: 'x'.repeat(41) }), /40/);
  assert.match(errors({ request: '' }), /Describe/);
  assert.match(errors({ request: 'x'.repeat(601) }), /600/);
  assert.match(errors({ maxItems: '0' }), /1 to 10/);
  assert.match(errors({ kind: 'other' }), /kind/);
  assert.match(errors({}, active(3)), /pause one/i);
  assert.equal(errors({ paused: true }, active(3)), '');
});

test('postedLabel: day and month, with the year only when it differs; nothing if unknown', () => {
  const now = new Date('2030-01-02T00:00:00Z');
  assert.equal(postedLabel('2030-01-01', now), 'Posted 1 January');
  assert.equal(postedLabel('2029-12-14', now), 'Posted 14 December 2029');
  assert.equal(postedLabel(null, now), '');
  assert.equal(postedLabel('last week', now), '');
});

test('widgetView: earlier holds older items with no reaction, newest first, without closed ones', () => {
  const older = '2029-12-30T19:30:00.000Z';
  const view = widgetView(ok, [
    item('new', RUN), item('older', older), item('old', BEFORE), item('gone', BEFORE, 'dismissed'), item('kept', BEFORE, 'saved'),
    { ...item('closed', BEFORE), closesAt: '2030-01-01' }, { ...item('lastDay', older), closesAt: '2030-01-02' },
  ], '2030-01-02');
  assert.deepEqual(view.earlier.map(i => i.id), ['old', 'older', 'lastDay']);
  assert.deepEqual(view.fresh.map(i => i.id), ['new']);
});

test('widgetView: after a failed run, items still shown as new are not repeated in earlier', () => {
  const view = widgetView({ status: 'error', runAt: RUN, newCount: 0, message: 'x' }, [item('recent', BEFORE), item('older', '2029-12-30T19:30:00.000Z')], '2030-01-02');
  assert.deepEqual(view.earlier.map(i => i.id), ['older']);
  assert.deepEqual(widgetView(null, [], '2030-01-02').earlier, []);
});
