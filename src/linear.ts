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
