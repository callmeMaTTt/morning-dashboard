// Joins the fetched data and the written briefing into one snapshot, and checks the limits.
// Usage: node scripts/make-snapshot.mjs --data data.json --briefing briefing.json --config config.json --out <folder>
// Writes snapshot.local.json, and channels.local.json if any channel ids were found.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readDoc } from './files.mjs';

export function makeSnapshot(data, briefing, nowIso) {
  if (!Array.isArray(briefing.lines) || !Array.isArray(briefing.emailIds)) throw new Error('The briefing needs "lines" and "emailIds" lists.');
  const lines = briefing.lines.map(line => line.trim()).filter(Boolean);
  const words = lines.join(' ').split(/\s+/).filter(Boolean).length;
  if (!lines.length) throw new Error('The briefing needs at least 1 line.');
  if (lines.length > 5) throw new Error(`The briefing has ${lines.length} lines. The most is 5 lines.`);
  if (words > 90) throw new Error(`The briefing has ${words} words. The most is 90.`);
  if (briefing.emailIds.length > 3) throw new Error('Flag up to 3 emails.');
  for (const name of ['weather', 'stocks', 'youtube']) {
    if (!data[name]?.status) throw new Error(`The data file has no ${name} section.`);
  }
  const { weather, stocks, youtube } = data;
  return { generatedAt: nowIso, briefing: { lines, emailIds: briefing.emailIds }, weather, stocks, youtube };
}

export function withChannelIds(channels, resolved) {
  return channels.map(c => ({ ...c, channelId: c.channelId ?? resolved.find(r => r.url === c.url)?.channelId ?? null }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = { type: 'string' };
  const { values } = parseArgs({ options: { data: option, briefing: option, config: option, out: option } });
  const [data, briefing, config] = await Promise.all([values.data, values.briefing, values.config].map(readDoc));
  const save = async (name, doc) => {
    await writeFile(join(values.out, name), JSON.stringify(doc));
    console.log(`Wrote ${name}`);
  };
  const snapshot = makeSnapshot(data, briefing, new Date().toISOString());
  await save('snapshot.local.json', snapshot);
  if (data.resolvedChannels?.length) {
    await save('channels.local.json', { channels: withChannelIds(config.channels, data.resolvedChannels) });
  }
  console.log(`generatedAt ${snapshot.generatedAt}`);
}
