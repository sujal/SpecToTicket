import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseSpec } from './markdown.js';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'stt-md-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function write(name: string, content: string): string {
  const p = join(dir, name);
  writeFileSync(p, content, 'utf8');
  return p;
}

describe('parseSpec', () => {
  it('extracts H1 on first line', () => {
    const p = write('a.md', '# Hello\n\nbody text');
    expect(parseSpec(p)).toEqual({ title: 'Hello', body: 'body text' });
  });

  it('extracts H1 after leading blank lines', () => {
    const p = write('a.md', '\n\n# Hello\n\nbody');
    expect(parseSpec(p)).toEqual({ title: 'Hello', body: 'body' });
  });

  it('extracts H1 after non-markdown preamble', () => {
    const p = write('a.md', 'preamble line\n\n# Title\n\nbody');
    expect(parseSpec(p)).toEqual({
      title: 'Title',
      body: 'preamble line\n\nbody',
    });
  });

  it('captures H1 with trailing characters verbatim', () => {
    const p = write('a.md', '# Hello `world`\n\nbody');
    expect(parseSpec(p)).toEqual({ title: 'Hello `world`', body: 'body' });
  });

  it('only strips the first H1; later H1s remain in body', () => {
    const p = write('a.md', '# First\n\ntext\n\n# Second\n\nmore');
    expect(parseSpec(p)).toEqual({
      title: 'First',
      body: 'text\n\n# Second\n\nmore',
    });
  });

  it('trims leading blank lines from the body', () => {
    const p = write('a.md', '# T\n\n\n\nbody');
    expect(parseSpec(p)).toEqual({ title: 'T', body: 'body' });
  });

  it('falls back to filename with hyphen when no H1 — "add-dark-mode.md"', () => {
    const p = write('add-dark-mode.md', 'just body text');
    expect(parseSpec(p)).toEqual({
      title: 'Add dark mode',
      body: 'just body text',
    });
  });

  it('filename fallback preserves camelCase casing — "FooBar.md"', () => {
    const p = write('FooBar.md', 'body');
    expect(parseSpec(p)).toEqual({ title: 'FooBar', body: 'body' });
  });

  it('filename fallback upper-cases a lowercase first letter — "spec.md"', () => {
    const p = write('spec.md', 'body');
    expect(parseSpec(p)).toEqual({ title: 'Spec', body: 'body' });
  });

  it('filename fallback also trims leading blank lines', () => {
    const p = write('notes.md', '\n\nbody');
    expect(parseSpec(p)).toEqual({ title: 'Notes', body: 'body' });
  });

  it('throws a clear error when the file does not exist', () => {
    expect(() => parseSpec(join(dir, 'missing.md'))).toThrow(
      /Cannot read file/,
    );
  });
});
