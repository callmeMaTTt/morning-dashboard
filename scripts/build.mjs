// Puts the code inside the page.
//   npm run build            -> dist/dashboard.html (the real page)
//   npm run build -- --demo  -> dist/demo.html (made-up data, no connections)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const inline = code => code.replace(/^export /gm, '');

export async function buildPage({ demo }) {
  const page = await read('src/page.html');
  const logic = inline(await read('src/logic.js'));
  const data = demo ? inline(await read('src/demo-data.js')) : 'const demoData = null;';
  // Functions as replacements, so "$" in the code is left alone.
  return page
    .replace('/* BUILD:LOGIC */', () => logic)
    .replace('/* BUILD:DEMO */', () => data);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const demo = process.argv.includes('--demo');
  const out = new URL(`../dist/${demo ? 'demo' : 'dashboard'}.html`, import.meta.url);
  await mkdir(new URL('.', out), { recursive: true });
  await writeFile(out, await buildPage({ demo }));
  console.log(`Built dist/${demo ? 'demo' : 'dashboard'}.html`);
}
