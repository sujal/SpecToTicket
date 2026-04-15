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
