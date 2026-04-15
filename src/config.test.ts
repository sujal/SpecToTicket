import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  writeFileSync,
  mkdtempSync,
  rmSync,
  statSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadConfig, saveConfig, configPath } from './config.js';

let home: string;
let originalXdg: string | undefined;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'stt-cfg-'));
  originalXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = home;
});

afterEach(() => {
  if (originalXdg === undefined) delete process.env.XDG_CONFIG_HOME;
  else process.env.XDG_CONFIG_HOME = originalXdg;
  rmSync(home, { recursive: true, force: true });
});

describe('configPath', () => {
  it('honors XDG_CONFIG_HOME', () => {
    expect(configPath()).toBe(join(home, 'spec-to-ticket', 'config.json'));
  });
});

describe('loadConfig', () => {
  it('returns null when file does not exist', () => {
    expect(loadConfig()).toBeNull();
  });

  it('round-trips with saveConfig', () => {
    saveConfig({ apiKey: 'lin_api_abc' });
    expect(loadConfig()).toEqual({ apiKey: 'lin_api_abc' });
  });

  it('throws a clear error when file is malformed JSON', () => {
    const p = configPath();
    saveConfig({ apiKey: 'x' });
    writeFileSync(p, '{ not json', 'utf8');
    expect(() => loadConfig()).toThrow(/corrupt/i);
  });
});

describe('saveConfig', () => {
  it('creates parent directories when missing', () => {
    expect(existsSync(join(home, 'spec-to-ticket'))).toBe(false);
    saveConfig({ apiKey: 'abc' });
    expect(existsSync(configPath())).toBe(true);
  });

  it('writes the file with mode 0600', () => {
    saveConfig({ apiKey: 'abc' });
    const mode = statSync(configPath()).mode & 0o777;
    expect(mode).toBe(0o600);
  });
});
