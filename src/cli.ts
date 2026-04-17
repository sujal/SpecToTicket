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
