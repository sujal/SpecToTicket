# SpecToTicket — Design

## Purpose

A small CLI that converts a markdown spec file into a Linear issue. Target use case: dump the output of an LLM-driven ideation session into a markdown file, then upload it to Linear for later work with Claude Code.

## Scope

- One markdown file → one Linear issue. No parent/sub-issue splitting, no frontmatter-driven configuration, no bulk mode.
- Interactive-first UX. The user confirms or fills in every Linear field each run; there is no saved default for team/project/labels.
- Two subcommands: `login` (store API key) and `create <file>` (the main flow).

## Stack

- Node ≥ 20, TypeScript compiled to ESM.
- Distributed via npm as `spec-to-ticket`; primary invocation is `npx spec-to-ticket ...`.
- Dependencies: `@linear/sdk`, `@inquirer/prompts`, `commander`. No markdown library — H1 extraction is a regex.
- Dev dependencies: `typescript`, `vitest`, `@types/node`.

## Module Layout

All source under `src/`. Dependency boundaries are strict: each third-party import lives in exactly one file so the rest of the codebase is trivially testable.

| File | Responsibility | Key exports |
|---|---|---|
| `cli.ts` | Commander wiring, subcommand definitions, top-level error handler. Only file that touches `process.argv` / `process.exit`. | `run(argv)` |
| `config.ts` | Load/save `~/.config/spec-to-ticket/config.json`. Resolve path via `XDG_CONFIG_HOME` or fallback to `~/.config`. | `loadConfig()`, `saveConfig(c)`, `configPath()` |
| `markdown.ts` | Read file, extract first H1 as title, return body with that H1 line stripped. Pure logic + `fs`. | `parseSpec(path): { title, body }` |
| `linear.ts` | Thin wrapper over `@linear/sdk`. Only file that imports the SDK. | `listTeams`, `listProjects`, `listLabels`, `listStates`, `getViewer`, `createIssue` |
| `prompts.ts` | Inquirer flows. Only file that imports `@inquirer/prompts`. | `gatherIssueInput(ctx)`, `promptApiKey()`, `confirmCreate(summary)` |
| `index.ts` | Shebang + `run(process.argv)`. | — |

## Subcommands

### `spec-to-ticket login`

1. Prompt for API key (masked input).
2. Write config file at `configPath()` with mode `0600`. Create parent directory if missing.
3. Print the written path.
4. Exit 0.

### `spec-to-ticket create <file>`

1. **Load config.** If missing or no `apiKey`, print `Error: No API key configured. Run 'spec-to-ticket login' first.` and exit 1.
2. **Parse the file** via `markdown.parseSpec`:
   - First line matching `/^#\s+(.+)$/m` is the title; that one line is removed from the body.
   - If no H1, derive a title from the filename: strip extension, replace `-`/`_` with spaces, upper-case the first letter (e.g. `add-dark-mode.md` → `Add dark mode`). Body is the full file contents.
   - In both branches, leading blank lines in the resulting body are trimmed before it is returned.
3. **Instantiate Linear client** once from the stored API key.
4. **Fetch teams.** Zero teams → error. One team → auto-select. Many → prompt.
5. **Interactive gather** (`prompts.gatherIssueInput`), in order:
   - **Title** — input prompt, pre-filled with parsed H1 (or filename fallback). Editable.
   - **Team** — list prompt (skipped if auto-selected).
   - **Project** — list prompt including a `<none>` option. Fetched lazily after team is known.
   - **Labels** — multi-select checkbox, fetched for the team. Skippable (zero selections allowed).
   - **Assignee** — choice: `Me` / `Unassigned`. `Me` resolved via `getViewer`.
   - **Priority** — list: `No priority / Urgent / High / Medium / Low`, mapping to Linear's `0..4`.
   - **State** — list of workflow states for the team, defaulting to the team's default state.
6. **Confirm.** Print a summary block (title, team, project, labels, assignee, priority, state) and a `Create issue? (Y/n)` prompt. `n` prints `Aborted. No issue created.` and exits 0.
7. **Create** via `linear.createIssue({ teamId, title, description, projectId?, labelIds?, assigneeId?, priority?, stateId })`. Optional fields are omitted from the payload when not set (not passed as `null`).
8. **Report.** Print the issue identifier (e.g. `ENG-423`) and URL from the response. Exit 0.

## Config File

- Path: `${XDG_CONFIG_HOME:-~/.config}/spec-to-ticket/config.json`.
- Shape: `{ "apiKey": "lin_api_..." }`. Other fields may be added later.
- Permissions: `0600` on write. On load, looser permissions produce a warning to stderr but do not block.

## Error Handling

Top-level handler in `cli.ts` wraps `run()` in try/catch. On any thrown error: print `Error: <message>` to stderr, exit 1. A `--debug` flag (or `SPEC_TO_TICKET_DEBUG=1` env var) re-throws so the full stack is shown.

| Failure | Where | Handling |
|---|---|---|
| File path not readable | `markdown.parseSpec` | `Error: Cannot read file: <path>` |
| File has no H1 | `markdown.parseSpec` | Non-fatal. Use filename-derived fallback title. |
| Config missing / no API key | `config.loadConfig` | `Error: No API key configured. Run 'spec-to-ticket login' first.` exit 1 |
| Config file malformed JSON | `config.loadConfig` | `Error: Config file at <path> is corrupt: <parse error>. Delete it and re-run 'spec-to-ticket login'.` |
| Linear 401 / auth failure | `linear.*` | `Error: Linear rejected the API key. Run 'spec-to-ticket login' to update it.` |
| Network failure / timeout | `linear.*` | `Error: Could not reach Linear: <underlying message>.` |
| Linear GraphQL error on create | `linear.createIssue` | `Error: Linear refused to create the issue: <message from response>.` No retry. User re-runs. |
| User declines confirm prompt | `prompts` | `Aborted. No issue created.` exit 0. |
| Ctrl+C mid-prompt | `prompts` | Catch inquirer `ExitPromptError`, print `Aborted.`, exit 130. |
| Zero teams on account | `linear.listTeams` | `Error: Your Linear account has no teams.` |

No retry logic. No partial-state recovery. No resume. The markdown file is the source of truth; failed runs are re-run.

## Testing

**Framework:** `vitest`. Tests colocated as `src/**/*.test.ts`.

**Unit tested with real assertions (no mocks):**

- `markdown.ts`:
  - H1 on line 1; H1 after blank lines; H1 after non-markdown preamble.
  - H1 containing trailing `#`s or inline code is captured verbatim.
  - Multiple H1s — only the first becomes the title; later H1s remain in the body.
  - No H1 → filename fallback: `add-dark-mode.md` → `Add dark mode`; `FooBar.md` → `FooBar`; `spec.md` → `Spec`.
  - Body preserves everything after the stripped H1 with leading blank lines trimmed.
  - Non-existent file → throws with a clear message.
- `config.ts`:
  - Uses a temp directory per test.
  - Save then load round-trips.
  - Load on missing file returns empty/`null` shape.
  - Load on malformed JSON throws.
  - Save creates missing parent directories and writes mode `0600`.

**Tested with injected mocks:**

- `linear.ts`: the `LinearClient` is injected so tests pass a fake with canned responses. Verify that `createIssue` maps our input shape to the SDK shape correctly — team/project/label/state IDs, priority enum mapping, and that optional fields are omitted (not passed as `null`) when unset.

**Not unit tested:** `prompts.ts` and `cli.ts`. Interactive and wiring code; covered by manual smoke tests instead.

**Manual smoke test checklist (pre-release):**

1. `spec-to-ticket login` writes a config file with mode `0600` at the expected path.
2. `spec-to-ticket create fixtures/sample.md` against a real Linear account creates a real issue; the printed URL opens that issue; title and body match.
3. Ctrl+C mid-prompt exits cleanly with no partial state.
4. A deliberately-wrong API key surfaces the auth error message.
5. A file with no H1 uses the filename-derived title.

**Coverage target:** none. Tests exist to catch regressions in pure modules, not to hit a number.

## Out of Scope (Explicit Non-Goals)

- Multiple issues from one file (parent/child, split by heading).
- Frontmatter-driven configuration.
- Updating or editing existing issues.
- Bulk mode / directory input.
- Saved defaults for team/project/labels.
- Assignee selection beyond `Me`/`Unassigned`.
- macOS Keychain integration.
- Automatic retries on network failure.
