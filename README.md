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
