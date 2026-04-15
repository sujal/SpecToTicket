import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';

export interface ParsedSpec {
  title: string;
  body: string;
}

const H1_REGEX = /^#\s+(.+?)\s*$/m;

export function parseSpec(path: string): ParsedSpec {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (err) {
    throw new Error(`Cannot read file: ${path}`);
  }

  const match = raw.match(H1_REGEX);
  let title: string;
  let body: string;

  if (match && match.index !== undefined) {
    title = match[1];
    const before = raw.slice(0, match.index);
    const afterStart = match.index + match[0].length;
    const after = raw.slice(afterStart);
    // Remove the H1 line, but preserve what comes before and after
    body = before + after;
    // Remove a single newline immediately after the concatenation point
    body = body.replace(/\r?\n/, '');
  } else {
    title = titleFromFilename(path);
    body = raw;
  }

  body = body.replace(/^(?:\s*\r?\n)+/, '');
  return { title, body };
}

function titleFromFilename(path: string): string {
  const base = basename(path, extname(path));
  const spaced = base.replace(/[-_]+/g, ' ');
  if (spaced.length === 0) return spaced;
  return spaced[0].toUpperCase() + spaced.slice(1);
}
