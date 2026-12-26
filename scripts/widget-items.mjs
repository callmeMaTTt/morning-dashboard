// Drops custom widget items that have been shown before, and gives each new one a stable id.
// Usage: node scripts/widget-items.mjs --widget <id> --found found.json --seen seen.jsonl [--seen more.jsonl]
//          [--kind find] [--max 8] [--run-at <ISO time>] [--out <folder>]
// Prints the new items. With --out, also saves each as <id>.local.json, ready for the database.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export function normaliseUrl(url) {
  const link = new URL(url); // lowercases the host
  link.hash = '';
  for (const key of [...link.searchParams.keys()]) if (/^utm_/i.test(key)) link.searchParams.delete(key);
  link.pathname = link.pathname.replace(/\/+$/, '');
  return link.href.replace(/\/(?=\?|$)/, '');
}

const plain = text => String(text ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

// The same role at the same company, wherever it is listed. Subtitles start "Company · ...".
// Ideas have no link or company, so the title alone decides.
const nameKey = item => (item.url ? `${plain(item.title)}|${plain(String(item.subtitle ?? '').split('·')[0])}` : plain(item.title));

export function itemId(widgetId, item) {
  const key = item.url ? normaliseUrl(item.url) : plain(item.title);
  return createHash('sha256').update(`${widgetId}|${key}`).digest('hex').slice(0, 24);
}

export function filterNew(widgetId, found, seen) {
  const ids = new Set(seen.map(doc => doc.id));
  const names = new Set(seen.map(doc => nameKey(doc.data)));
  return found.filter(item => {
    const id = itemId(widgetId, item);
    const name = nameKey(item);
    if (ids.has(id) || names.has(name)) return false;
    ids.add(id);
    names.add(name);
    return true;
  });
}

export function toItemDoc(widgetId, item, runAt) {
  const { title, subtitle = '', details = [], url = null, postedAt = null, closesAt = null } = item;
  return { widgetId, title, subtitle, details, url, postedAt, closesAt, firstSeenAt: runAt, reaction: null, reactedAt: null };
}

// The database tool saves one document per line. An ordinary JSON list works too.
export function readSeen(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return trimmed.startsWith('[') ? JSON.parse(trimmed) : trimmed.split('\n').map(line => JSON.parse(line));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = { type: 'string' };
  const { values } = parseArgs({ options: {
    widget: option, found: option, seen: { type: 'string', multiple: true, default: [] },
    kind: option, max: option, 'run-at': option, out: option,
  } });
  const found = JSON.parse(await readFile(values.found, 'utf8'));
  const seen = (await Promise.all(values.seen.map(file => readFile(file, 'utf8')))).flatMap(readSeen);
  const usable = found.filter(item => {
    const good = item.title && (values.kind !== 'find' || String(item.url).startsWith('https://'));
    if (!good) console.error(`Skipped, no title or https link: ${item.title}`);
    return good;
  });
  const fresh = filterNew(values.widget, usable, seen).slice(0, values.max ? Number(values.max) : undefined);
  const items = fresh.map(item => ({ id: itemId(values.widget, item), ...item }));
  if (values.out) {
    const runAt = values['run-at'] ?? new Date().toISOString();
    for (const item of items) await writeFile(join(values.out, `${item.id}.local.json`), JSON.stringify(toItemDoc(values.widget, item, runAt)));
  }
  console.log(JSON.stringify(items, null, 2));
}
