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
