import { readFile } from 'node:fs/promises';

// Reads a document from a file. The database tool wraps what it saves as { id, version, data }.
export function unwrap(text) {
  const doc = JSON.parse(text);
  return doc && 'data' in doc && 'version' in doc ? doc.data : doc;
}

export const readDoc = async file => unwrap(await readFile(file, 'utf8'));
