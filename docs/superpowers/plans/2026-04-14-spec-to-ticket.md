# SpecToTicket Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Node CLI that converts a markdown file into a Linear issue through an interactive flow, distributed via `npx spec-to-ticket`.

**Architecture:** Layered TypeScript/ESM modules with strict dependency boundaries — each third-party import lives in exactly one file. Two subcommands (`login`, `create`) wired via commander. Pure modules (markdown parsing, config I/O) are unit-tested with real assertions; the Linear wrapper is tested with an injected fake client; prompts and CLI wiring are manually smoke-tested.

**Tech Stack:** Node ≥ 20, TypeScript (ESM, `NodeNext`), `@linear/sdk`, `@inquirer/prompts`, `commander`, `vitest`.

**Reference spec:** `docs/superpowers/specs/2026-04-14-spec-to-ticket-design.md`

---

## File Structure

Files created by this plan:

| Path | Responsibility |
|---|---|
| `package.json` | npm manifest, `bin`, scripts, deps |
| `tsconfig.json` | TS compiler config (ESM, NodeNext) |
| `.gitignore` | Ignore `node_modules/`, `dist/`, local test artifacts |
| `vitest.config.ts` | Vitest config (Node env, include `src/**/*.test.ts`) |
| `src/index.ts` | Shebang entry — delegates to `cli.run(process.argv)` |
| `src/cli.ts` | Commander wiring, subcommands, top-level error handler |
| `src/config.ts` | Load/save `~/.config/spec-to-ticket/config.json` |
| `src/config.test.ts` | Unit tests (temp dir, round-trip, permissions) |
| `src/markdown.ts` | Parse file → `{ title, body }` with H1 extraction + filename fallback |
| `src/markdown.test.ts` | Unit tests (H1 variants, no-H1 fallback, body trimming) |
| `src/linear.ts` | Thin wrapper over `@linear/sdk`, client is injected |
| `src/linear.test.ts` | Unit tests against a fake `LinearClient` |
| `src/prompts.ts` | Inquirer flows (interactive gather, confirm, API key) |
| `fixtures/sample.md` | Example input used for manual smoke testing |

---

## Task 1: Project scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `vitest.config.ts`
- Create: `src/index.ts`

- [ ] **Step 1: Create `.gitignore`**

```
node_modules/
dist/
*.log
.DS_Store
```

- [ ] **Step 2: Create `package.json`**

```json
{
  "name": "spec-to-ticket",
  "version": "0.1.0",
  "description": "Turn a markdown spec into a Linear issue",
  "type": "module",
  "bin": {
    "spec-to-ticket": "dist/index.js"
  },
  "files": [
    "dist",
    "README.md"
  ],
  "scripts": {
    "build": "tsc",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "start": "node dist/index.js"
  },
  "engines": {
    "node": ">=20"
  },
  "dependencies": {
    "@inquirer/prompts": "^5.3.8",
    "@linear/sdk": "^27.0.0",
    "commander": "^12.1.0"
  },
  "devDependencies": {
    "@types/node": "^20.14.10",
    "typescript": "^5.5.3",
    "vitest": "^2.0.2"
  }
}
```

- [ ] **Step 3: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "declaration": false,
    "sourceMap": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["src/**/*.test.ts", "node_modules", "dist"]
}
```

- [ ] **Step 4: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 5: Create stub `src/index.ts`**

```ts
#!/usr/bin/env node
console.log('spec-to-ticket (stub)');
```

- [ ] **Step 6: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, no errors. A `package-lock.json` is generated.

- [ ] **Step 7: Verify typecheck and build pass**

Run: `npm run typecheck && npm run build`
Expected: exit 0, `dist/index.js` exists.

- [ ] **Step 8: Commit**

```bash
git add .gitignore package.json package-lock.json tsconfig.json vitest.config.ts src/index.ts
git commit -m "chore: scaffold TypeScript/ESM project"
```

---

## Task 2: `markdown.ts` — parse spec file

**Responsibility:** Read a markdown file, extract the title (first H1 or filename fallback), return `{ title, body }` with the H1 line removed from the body and leading blank lines trimmed.

**Files:**
- Create: `src/markdown.ts`
- Test: `src/markdown.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/markdown.test.ts`:

```ts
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
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `npm test`
Expected: FAIL — `parseSpec` not defined / module not found.

- [ ] **Step 3: Implement `src/markdown.ts`**

```ts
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
    body = (before + after).replace(/^\r?\n/, '');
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
```

- [ ] **Step 4: Run tests to confirm they pass**

Run: `npm test`
Expected: all `markdown` tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/markdown.ts src/markdown.test.ts
git commit -m "feat(markdown): parse spec file into title + body"
```

---

## Task 3: `config.ts` — load and save API key

**Responsibility:** Read and write `~/.config/spec-to-ticket/config.json` (honoring `XDG_CONFIG_HOME`). Save creates parents and writes mode `0600`. Load returns `null` on missing file and throws a clear error on malformed JSON.

**Files:**
- Create: `src/config.ts`
- Test: `src/config.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/config.test.ts`:

```ts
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
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `npm test`
Expected: FAIL — module `./config.js` not found.

- [ ] **Step 3: Implement `src/config.ts`**

```ts
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  chmodSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';

export interface Config {
  apiKey: string;
}

export function configPath(): string {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
  return join(base, 'spec-to-ticket', 'config.json');
}

export function loadConfig(): Config | null {
  const path = configPath();
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, 'utf8');
  try {
    return JSON.parse(raw) as Config;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Config file at ${path} is corrupt: ${msg}. Delete it and re-run 'spec-to-ticket login'.`,
    );
  }
}

export function saveConfig(config: Config): void {
  const path = configPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(config, null, 2), { mode: 0o600 });
  chmodSync(path, 0o600);
}
```

- [ ] **Step 4: Run tests to confirm they pass**

Run: `npm test`
Expected: all `config` tests PASS (markdown tests still PASS).

- [ ] **Step 5: Commit**

```bash
git add src/config.ts src/config.test.ts
git commit -m "feat(config): load and save API key config file"
```

---

## Task 4: `linear.ts` — Linear wrapper with injected client

**Responsibility:** Thin wrapper over `@linear/sdk`. Exposes only what the CLI needs. The `LinearClient` is injected so tests can pass a fake. `createIssue` omits optional fields that are unset (does not pass `null`).

**Files:**
- Create: `src/linear.ts`
- Test: `src/linear.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/linear.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import {
  listTeams,
  listProjects,
  listLabels,
  listStates,
  getViewer,
  createIssue,
  type LinearLike,
} from './linear.js';

function fakeClient(overrides: Partial<LinearLike> = {}): LinearLike {
  return {
    teams: vi.fn().mockResolvedValue({ nodes: [] }),
    viewer: Promise.resolve({ id: 'u1', name: 'Me' }),
    createIssue: vi.fn().mockResolvedValue({
      success: true,
      issue: Promise.resolve({ identifier: 'ENG-1', url: 'https://linear.app/x/ENG-1' }),
    }),
    ...overrides,
  };
}

describe('listTeams', () => {
  it('returns team nodes from the client', async () => {
    const client = fakeClient({
      teams: vi.fn().mockResolvedValue({
        nodes: [{ id: 't1', name: 'Eng', key: 'ENG' }],
      }),
    });
    const teams = await listTeams(client);
    expect(teams).toEqual([{ id: 't1', name: 'Eng', key: 'ENG' }]);
  });
});

describe('listProjects', () => {
  it('returns project nodes for a given team', async () => {
    const projects = vi
      .fn()
      .mockResolvedValue({ nodes: [{ id: 'p1', name: 'Q2' }] });
    const client = fakeClient({
      team: vi.fn().mockResolvedValue({ projects }),
    } as Partial<LinearLike>);
    const result = await listProjects(client, 't1');
    expect(result).toEqual([{ id: 'p1', name: 'Q2' }]);
  });
});

describe('listLabels', () => {
  it('returns label nodes for a given team', async () => {
    const labels = vi
      .fn()
      .mockResolvedValue({ nodes: [{ id: 'l1', name: 'bug' }] });
    const client = fakeClient({
      team: vi.fn().mockResolvedValue({ labels }),
    } as Partial<LinearLike>);
    const result = await listLabels(client, 't1');
    expect(result).toEqual([{ id: 'l1', name: 'bug' }]);
  });
});

describe('listStates', () => {
  it('returns workflow states for a given team', async () => {
    const states = vi.fn().mockResolvedValue({
      nodes: [{ id: 's1', name: 'Backlog', type: 'backlog' }],
    });
    const client = fakeClient({
      team: vi.fn().mockResolvedValue({ states }),
    } as Partial<LinearLike>);
    const result = await listStates(client, 't1');
    expect(result).toEqual([{ id: 's1', name: 'Backlog', type: 'backlog' }]);
  });
});

describe('getViewer', () => {
  it('returns the viewer id and name', async () => {
    const client = fakeClient();
    expect(await getViewer(client)).toEqual({ id: 'u1', name: 'Me' });
  });
});

describe('createIssue', () => {
  it('passes required fields through', async () => {
    const createSpy = vi.fn().mockResolvedValue({
      success: true,
      issue: Promise.resolve({
        identifier: 'ENG-7',
        url: 'https://linear.app/x/ENG-7',
      }),
    });
    const client = fakeClient({ createIssue: createSpy });
    const result = await createIssue(client, {
      teamId: 't1',
      title: 'T',
      description: 'B',
    });
    expect(createSpy).toHaveBeenCalledWith({
      teamId: 't1',
      title: 'T',
      description: 'B',
    });
    expect(result).toEqual({
      identifier: 'ENG-7',
      url: 'https://linear.app/x/ENG-7',
    });
  });

  it('omits optional fields when unset (does not pass null)', async () => {
    const createSpy = vi.fn().mockResolvedValue({
      success: true,
      issue: Promise.resolve({ identifier: 'ENG-8', url: 'u' }),
    });
    const client = fakeClient({ createIssue: createSpy });
    await createIssue(client, {
      teamId: 't1',
      title: 'T',
      description: 'B',
      projectId: undefined,
      assigneeId: undefined,
      priority: undefined,
      stateId: undefined,
      labelIds: undefined,
    });
    const payload = createSpy.mock.calls[0][0];
    expect(payload).not.toHaveProperty('projectId');
    expect(payload).not.toHaveProperty('assigneeId');
    expect(payload).not.toHaveProperty('priority');
    expect(payload).not.toHaveProperty('stateId');
    expect(payload).not.toHaveProperty('labelIds');
  });

  it('passes through optional fields when set', async () => {
    const createSpy = vi.fn().mockResolvedValue({
      success: true,
      issue: Promise.resolve({ identifier: 'ENG-9', url: 'u' }),
    });
    const client = fakeClient({ createIssue: createSpy });
    await createIssue(client, {
      teamId: 't1',
      title: 'T',
      description: 'B',
      projectId: 'p1',
      assigneeId: 'u1',
      priority: 2,
      stateId: 's1',
      labelIds: ['l1', 'l2'],
    });
    expect(createSpy).toHaveBeenCalledWith({
      teamId: 't1',
      title: 'T',
      description: 'B',
      projectId: 'p1',
      assigneeId: 'u1',
      priority: 2,
      stateId: 's1',
      labelIds: ['l1', 'l2'],
    });
  });

  it('throws when the create response reports failure', async () => {
    const client = fakeClient({
      createIssue: vi.fn().mockResolvedValue({ success: false, issue: null }),
    });
    await expect(
      createIssue(client, { teamId: 't1', title: 'T', description: 'B' }),
    ).rejects.toThrow(/refused to create/);
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `npm test`
Expected: FAIL — module `./linear.js` not found.

- [ ] **Step 3: Implement `src/linear.ts`**

```ts
import { LinearClient } from '@linear/sdk';

export interface Team {
  id: string;
  name: string;
  key: string;
}

export interface Project {
  id: string;
  name: string;
}

export interface Label {
  id: string;
  name: string;
}

export interface WorkflowState {
  id: string;
  name: string;
  type: string;
}

export interface Viewer {
  id: string;
  name: string;
}

export interface CreateIssueInput {
  teamId: string;
  title: string;
  description: string;
  projectId?: string;
  assigneeId?: string;
  priority?: number;
  stateId?: string;
  labelIds?: string[];
}

export interface CreatedIssue {
  identifier: string;
  url: string;
}

// Structural type so tests can inject a fake without importing the SDK.
export interface LinearLike {
  teams(): Promise<{ nodes: Team[] }>;
  team?(id: string): Promise<{
    projects(): Promise<{ nodes: Project[] }>;
    labels(): Promise<{ nodes: Label[] }>;
    states(): Promise<{ nodes: WorkflowState[] }>;
  }>;
  viewer: Promise<Viewer>;
  createIssue(input: Record<string, unknown>): Promise<{
    success: boolean;
    issue: Promise<CreatedIssue> | null;
  }>;
}

export function newClient(apiKey: string): LinearLike {
  return new LinearClient({ apiKey }) as unknown as LinearLike;
}

export async function listTeams(client: LinearLike): Promise<Team[]> {
  const { nodes } = await client.teams();
  return nodes.map((t) => ({ id: t.id, name: t.name, key: t.key }));
}

export async function listProjects(
  client: LinearLike,
  teamId: string,
): Promise<Project[]> {
  if (!client.team) throw new Error('client does not support team()');
  const team = await client.team(teamId);
  const { nodes } = await team.projects();
  return nodes.map((p) => ({ id: p.id, name: p.name }));
}

export async function listLabels(
  client: LinearLike,
  teamId: string,
): Promise<Label[]> {
  if (!client.team) throw new Error('client does not support team()');
  const team = await client.team(teamId);
  const { nodes } = await team.labels();
  return nodes.map((l) => ({ id: l.id, name: l.name }));
}

export async function listStates(
  client: LinearLike,
  teamId: string,
): Promise<WorkflowState[]> {
  if (!client.team) throw new Error('client does not support team()');
  const team = await client.team(teamId);
  const { nodes } = await team.states();
  return nodes.map((s) => ({ id: s.id, name: s.name, type: s.type }));
}

export async function getViewer(client: LinearLike): Promise<Viewer> {
  const v = await client.viewer;
  return { id: v.id, name: v.name };
}

export async function createIssue(
  client: LinearLike,
  input: CreateIssueInput,
): Promise<CreatedIssue> {
  const payload: Record<string, unknown> = {
    teamId: input.teamId,
    title: input.title,
    description: input.description,
  };
  if (input.projectId !== undefined) payload.projectId = input.projectId;
  if (input.assigneeId !== undefined) payload.assigneeId = input.assigneeId;
  if (input.priority !== undefined) payload.priority = input.priority;
  if (input.stateId !== undefined) payload.stateId = input.stateId;
  if (input.labelIds !== undefined) payload.labelIds = input.labelIds;

  const response = await client.createIssue(payload);
  if (!response.success || !response.issue) {
    throw new Error('Linear refused to create the issue.');
  }
  const issue = await response.issue;
  return { identifier: issue.identifier, url: issue.url };
}
```

- [ ] **Step 4: Run tests to confirm they pass**

Run: `npm test`
Expected: all `linear` tests PASS. Typecheck also passes (`npm run typecheck`).

- [ ] **Step 5: Commit**

```bash
git add src/linear.ts src/linear.test.ts
git commit -m "feat(linear): thin wrapper with injectable client"
```

---

## Task 5: `prompts.ts` — interactive flows

**Responsibility:** All interactive I/O via `@inquirer/prompts`. Exposes three functions: `promptApiKey()` (masked), `gatherIssueInput()` (the full create flow), and `confirmCreate()` (final Y/n). No unit tests — covered by manual smoke testing in Task 8.

**Files:**
- Create: `src/prompts.ts`

- [ ] **Step 1: Implement `src/prompts.ts`**

```ts
import {
  input,
  password,
  select,
  checkbox,
  confirm,
} from '@inquirer/prompts';
import {
  listTeams,
  listProjects,
  listLabels,
  listStates,
  getViewer,
  type LinearLike,
  type Team,
  type Project,
  type Label,
  type WorkflowState,
  type CreateIssueInput,
} from './linear.js';

export interface GatherContext {
  client: LinearLike;
  defaultTitle: string;
  body: string;
}

export interface GatheredIssue {
  input: CreateIssueInput;
  summary: IssueSummary;
}

export interface IssueSummary {
  title: string;
  team: string;
  project: string;
  labels: string;
  assignee: string;
  priority: string;
  state: string;
}

const PRIORITY_CHOICES: Array<{ name: string; value: number }> = [
  { name: 'No priority', value: 0 },
  { name: 'Urgent', value: 1 },
  { name: 'High', value: 2 },
  { name: 'Medium', value: 3 },
  { name: 'Low', value: 4 },
];

export async function promptApiKey(): Promise<string> {
  return password({
    message: 'Linear API key:',
    mask: '*',
  });
}

export async function gatherIssueInput(
  ctx: GatherContext,
): Promise<GatheredIssue> {
  const title = await input({
    message: 'Issue title:',
    default: ctx.defaultTitle,
  });

  const team = await pickTeam(ctx.client);
  const project = await pickProject(ctx.client, team.id);
  const labels = await pickLabels(ctx.client, team.id);
  const assigneeChoice = await pickAssignee(ctx.client);
  const priority = await pickPriority();
  const state = await pickState(ctx.client, team.id);

  const issueInput: CreateIssueInput = {
    teamId: team.id,
    title,
    description: ctx.body,
    projectId: project?.id,
    assigneeId: assigneeChoice?.id,
    priority,
    stateId: state.id,
    labelIds: labels.length > 0 ? labels.map((l) => l.id) : undefined,
  };

  const summary: IssueSummary = {
    title,
    team: `${team.name} (${team.key})`,
    project: project ? project.name : '<none>',
    labels: labels.length > 0 ? labels.map((l) => l.name).join(', ') : '<none>',
    assignee: assigneeChoice ? assigneeChoice.name : 'Unassigned',
    priority:
      PRIORITY_CHOICES.find((p) => p.value === priority)?.name ?? 'No priority',
    state: state.name,
  };

  return { input: issueInput, summary };
}

export async function confirmCreate(summary: IssueSummary): Promise<boolean> {
  console.log('');
  console.log('About to create issue:');
  console.log(`  Title:    ${summary.title}`);
  console.log(`  Team:     ${summary.team}`);
  console.log(`  Project:  ${summary.project}`);
  console.log(`  Labels:   ${summary.labels}`);
  console.log(`  Assignee: ${summary.assignee}`);
  console.log(`  Priority: ${summary.priority}`);
  console.log(`  State:    ${summary.state}`);
  console.log('');
  return confirm({ message: 'Create issue?', default: true });
}

async function pickTeam(client: LinearLike): Promise<Team> {
  const teams = await listTeams(client);
  if (teams.length === 0) {
    throw new Error('Your Linear account has no teams.');
  }
  if (teams.length === 1) return teams[0];
  const id = await select({
    message: 'Team:',
    choices: teams.map((t) => ({ name: `${t.name} (${t.key})`, value: t.id })),
  });
  return teams.find((t) => t.id === id)!;
}

async function pickProject(
  client: LinearLike,
  teamId: string,
): Promise<Project | null> {
  const projects = await listProjects(client, teamId);
  if (projects.length === 0) return null;
  const NONE = '__none__';
  const id = await select({
    message: 'Project:',
    choices: [
      { name: '<none>', value: NONE },
      ...projects.map((p) => ({ name: p.name, value: p.id })),
    ],
  });
  if (id === NONE) return null;
  return projects.find((p) => p.id === id)!;
}

async function pickLabels(
  client: LinearLike,
  teamId: string,
): Promise<Label[]> {
  const labels = await listLabels(client, teamId);
  if (labels.length === 0) return [];
  const ids = await checkbox({
    message: 'Labels (space to toggle, enter to confirm):',
    choices: labels.map((l) => ({ name: l.name, value: l.id })),
  });
  return labels.filter((l) => ids.includes(l.id));
}

async function pickAssignee(
  client: LinearLike,
): Promise<{ id: string; name: string } | null> {
  const choice = await select<'me' | 'none'>({
    message: 'Assignee:',
    choices: [
      { name: 'Me', value: 'me' },
      { name: 'Unassigned', value: 'none' },
    ],
  });
  if (choice === 'none') return null;
  const viewer = await getViewer(client);
  return { id: viewer.id, name: viewer.name };
}

async function pickPriority(): Promise<number> {
  return select({
    message: 'Priority:',
    choices: PRIORITY_CHOICES.map((p) => ({ name: p.name, value: p.value })),
    default: 0,
  });
}

async function pickState(
  client: LinearLike,
  teamId: string,
): Promise<WorkflowState> {
  const states = await listStates(client, teamId);
  if (states.length === 0) {
    throw new Error('Team has no workflow states.');
  }
  const preferred =
    states.find((s) => s.type === 'backlog') ??
    states.find((s) => s.type === 'unstarted') ??
    states[0];
  const id = await select({
    message: 'State:',
    choices: states.map((s) => ({ name: s.name, value: s.id })),
    default: preferred.id,
  });
  return states.find((s) => s.id === id)!;
}
```

- [ ] **Step 2: Verify typecheck passes**

Run: `npm run typecheck`
Expected: exit 0, no type errors.

- [ ] **Step 3: Run tests to confirm nothing regressed**

Run: `npm test`
Expected: all previous tests still PASS.

- [ ] **Step 4: Commit**

```bash
git add src/prompts.ts
git commit -m "feat(prompts): interactive flows for login and create"
```

---

## Task 6: `cli.ts` — commander wiring and error handler

**Responsibility:** Wire up commander with `login` and `create` subcommands, handle config loading, instantiate the Linear client, parse markdown, run prompts, call `createIssue`, print the resulting identifier/URL. Handles all top-level errors and the Ctrl+C abort case.

**Files:**
- Create: `src/cli.ts`

- [ ] **Step 1: Implement `src/cli.ts`**

```ts
import { Command } from 'commander';
import { loadConfig, saveConfig, configPath } from './config.js';
import { parseSpec } from './markdown.js';
import {
  newClient,
  createIssue,
  type LinearLike,
} from './linear.js';
import {
  promptApiKey,
  gatherIssueInput,
  confirmCreate,
} from './prompts.js';

const DEBUG =
  process.env.SPEC_TO_TICKET_DEBUG === '1' ||
  process.argv.includes('--debug');

export async function run(argv: string[]): Promise<void> {
  const program = new Command();
  program
    .name('spec-to-ticket')
    .description('Turn a markdown spec into a Linear issue')
    .option('--debug', 'print full stack traces on error');

  program
    .command('login')
    .description('Store your Linear API key')
    .action(async () => {
      await runLogin();
    });

  program
    .command('create')
    .description('Create a Linear issue from a markdown file')
    .argument('<file>', 'path to the markdown spec file')
    .action(async (file: string) => {
      await runCreate(file);
    });

  try {
    await program.parseAsync(argv);
  } catch (err) {
    handleError(err);
  }
}

async function runLogin(): Promise<void> {
  const apiKey = await promptApiKey();
  saveConfig({ apiKey });
  console.log(`Saved API key to ${configPath()}`);
}

async function runCreate(file: string): Promise<void> {
  const config = loadConfig();
  if (!config || !config.apiKey) {
    throw new Error(
      "No API key configured. Run 'spec-to-ticket login' first.",
    );
  }

  const { title, body } = parseSpec(file);
  const client: LinearLike = newClient(config.apiKey);

  const { input: issueInput, summary } = await gatherIssueInput({
    client,
    defaultTitle: title,
    body,
  });

  const ok = await confirmCreate(summary);
  if (!ok) {
    console.log('Aborted. No issue created.');
    return;
  }

  try {
    const issue = await createIssue(client, issueInput);
    console.log(`Created ${issue.identifier}: ${issue.url}`);
  } catch (err) {
    throw wrapLinearError(err);
  }
}

function wrapLinearError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/401|unauthorized|authentication/i.test(msg)) {
    return new Error(
      "Linear rejected the API key. Run 'spec-to-ticket login' to update it.",
    );
  }
  if (/network|ENOTFOUND|ECONNREFUSED|timeout|fetch failed/i.test(msg)) {
    return new Error(`Could not reach Linear: ${msg}`);
  }
  if (/refused to create/i.test(msg)) {
    return err as Error;
  }
  return new Error(`Linear refused to create the issue: ${msg}`);
}

function handleError(err: unknown): never {
  if (isExitPromptError(err)) {
    console.error('Aborted.');
    process.exit(130);
  }
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Error: ${msg}`);
  if (DEBUG && err instanceof Error && err.stack) {
    console.error(err.stack);
  }
  process.exit(1);
}

function isExitPromptError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'ExitPromptError';
}
```

- [ ] **Step 2: Replace the stub `src/index.ts`**

Overwrite `src/index.ts`:

```ts
#!/usr/bin/env node
import { run } from './cli.js';

run(process.argv);
```

- [ ] **Step 3: Verify typecheck and build**

Run: `npm run typecheck && npm run build`
Expected: exit 0, `dist/cli.js` and `dist/index.js` exist.

- [ ] **Step 4: Run tests**

Run: `npm test`
Expected: all previously-passing tests still PASS.

- [ ] **Step 5: Make the built entry executable**

Run: `chmod +x dist/index.js`
Expected: no output.

- [ ] **Step 6: Smoke-check the help output**

Run: `node dist/index.js --help`
Expected: commander prints usage showing `login` and `create` subcommands, exit 0.

- [ ] **Step 7: Commit**

```bash
git add src/cli.ts src/index.ts
git commit -m "feat(cli): wire login and create subcommands"
```

---

## Task 7: Sample fixture and manual smoke test

**Responsibility:** Provide a sample markdown file and walk through the end-to-end smoke test checklist from the spec against a real Linear account. This task is not automated — the plan records the procedure and the expected observations.

**Files:**
- Create: `fixtures/sample.md`

- [ ] **Step 1: Create `fixtures/sample.md`**

```markdown
# Add dark mode toggle

## Context
Users have asked for a dark mode preference stored per-account.

## Requirements
- Toggle in Settings.
- Persists across sessions.
- Defaults to system preference on first load.
```

- [ ] **Step 2: Run `login` against a real account**

Run: `node dist/index.js login`
Then paste a real Linear API key at the masked prompt.

Expected:
- Prompt masks the input.
- Output: `Saved API key to <path>`.
- The file at `<path>` exists and has permissions `0600`. Verify with:
  `stat -f '%Lp' "$(node -e "import('./dist/config.js').then(m=>console.log(m.configPath()))")"`
  Expected stat output: `600`.

- [ ] **Step 3: Run `create` with the sample fixture**

Run: `node dist/index.js create fixtures/sample.md`

Expected flow:
- Title prompt pre-filled with `Add dark mode toggle`. Accept it.
- Team picker (or auto-select if only one team).
- Project picker with `<none>` option.
- Labels multi-select (can confirm with zero selections).
- Assignee: `Me` / `Unassigned`.
- Priority: No priority / Urgent / High / Medium / Low.
- State: list of workflow states, default to backlog-type.
- Summary printed, `Create issue? (Y/n)` — answer `Y`.
- Output: `Created <KEY>-<N>: <URL>`.

Verify in Linear that the issue exists with the expected title and that the description matches the body (everything in `sample.md` except the first `# Add dark mode toggle` line).

- [ ] **Step 4: Abort at the confirm prompt**

Run: `node dist/index.js create fixtures/sample.md`
Step through the prompts, answer `n` at the confirm step.

Expected: `Aborted. No issue created.`, exit 0. No new issue in Linear.

- [ ] **Step 5: Ctrl+C mid-prompt**

Run: `node dist/index.js create fixtures/sample.md`
Hit Ctrl+C during any prompt.

Expected: `Aborted.`, exit code 130. No new issue in Linear.

- [ ] **Step 6: Bad API key**

Temporarily corrupt the API key:
```bash
node -e "const m=require('fs');const p=require('os').homedir()+'/.config/spec-to-ticket/config.json';m.writeFileSync(p, JSON.stringify({apiKey:'lin_api_bogus'}), {mode:0o600});"
```
Run: `node dist/index.js create fixtures/sample.md`
Step through until the create call.

Expected error: `Error: Linear rejected the API key. Run 'spec-to-ticket login' to update it.`, exit 1.

Restore your real key with `node dist/index.js login`.

- [ ] **Step 7: Filename fallback**

Create a temporary file with no H1:
```bash
printf "some body text\n" > /tmp/stt-fallback.md
```
Run: `node dist/index.js create /tmp/stt-fallback.md`

Expected: title prompt default is `Stt fallback`. (Abort with `n` at confirm — no need to actually create an issue for this check.)

- [ ] **Step 8: Commit the fixture**

```bash
git add fixtures/sample.md
git commit -m "test: add sample fixture for manual smoke test"
```

---

## Task 8: Update README with usage

**Responsibility:** Replace the one-paragraph README with usage instructions so the published package is self-explanatory.

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Rewrite `README.md`**

```markdown
# SpecToTicket

A small CLI that turns a markdown spec file into a Linear issue. Intended for dumping the output of an LLM-driven ideation session into Linear for later work with Claude Code.

## Install

```sh
npx spec-to-ticket --help
```

Or install globally:

```sh
npm install -g spec-to-ticket
```

## Usage

### Store your Linear API key (one-time)

```sh
spec-to-ticket login
```

You will be prompted for your API key. It is saved to `~/.config/spec-to-ticket/config.json` with mode `0600`.

Create a Linear API key at https://linear.app/settings/api.

### Create an issue from a markdown file

```sh
spec-to-ticket create path/to/spec.md
```

The first `# Heading` in the file becomes the default issue title; the rest of the file becomes the issue description. If the file has no H1, the filename is used as the title (e.g. `add-dark-mode.md` → `Add dark mode`).

You will be prompted to confirm or edit the title and choose team, project, labels, assignee, priority, and state before the issue is created.

## Requirements

- Node.js ≥ 20
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: document install and usage"
```

---

## Final Verification

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: all tests PASS.

- [ ] **Step 2: Typecheck and build**

Run: `npm run typecheck && npm run build`
Expected: exit 0.

- [ ] **Step 3: Confirm the binary works end-to-end**

Run: `node dist/index.js --help`
Expected: commander prints usage with `login` and `create` subcommands.
