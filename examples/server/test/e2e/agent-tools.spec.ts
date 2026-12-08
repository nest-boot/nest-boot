import { randomUUID } from 'node:crypto';

import request from 'supertest';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
  toCookieHeader,
  uuidV7,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const agentConversationHistory = `
  query AgentConversationHistory($id: ID!, $last: Int = 40, $before: String) {
    agentConversation(id: $id) {
      messages(last: $last, before: $before) {
        edges { node { id role parts } }
        pageInfo { startCursor hasPreviousPage }
      }
    }
  }
`;

/**
 * Builds a submit-message request using the AI SDK chat route format.
 * @param text - The latest user message.
 * @param threadId - Existing thread, if continuing a conversation.
 * @returns A chat request carrying the new message only.
 */
function agentChatBody(text: string, threadId?: string) {
  return {
    trigger: 'submit-message',
    ...(threadId && { id: threadId, memory: { thread: threadId } }),
    messages: [
      { id: randomUUID(), role: 'user', parts: [{ type: 'text', text }] },
    ],
  };
}

describe('Agent tools (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceStates,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it.each(['issue', 'project'] as const)(
    'streams a single created %s and respects the active workspace',
    async (resource) => {
      const owner = await createAuthenticatedUser(`Agent ${resource} owner`);
      const workspace = await createWorkspace(owner, `Agent ${resource} home`);
      const foreign = await createWorkspace(owner, `Agent ${resource} foreign`);
      const [homeStates, foreignStates] = await Promise.all([
        workspaceStates({ workspaceId: workspace.id, cookies: owner.cookies }),
        workspaceStates({ workspaceId: foreign.id, cookies: owner.cookies }),
      ]);
      const scenario = {
        resource,
        stateId: homeStates[0].id,
        title: 'Automate the deployment checklist',
        lookup: true,
      };

      const endpoint = '/api/agent/chat';
      const cookie = toCookieHeader(owner.cookies);
      await request(ctx.baseUrl)
        .post(endpoint)
        .send(agentChatBody('Create an item'))
        .expect(401);
      await request(ctx.baseUrl)
        .post(endpoint)
        .set('Cookie', cookie)
        .send(agentChatBody('Create an item'))
        .expect(403);
      await request(ctx.baseUrl)
        .post(endpoint)
        .set('Cookie', cookie)
        .set('x-workspace', workspace.id)
        .send({
          messages: [
            {
              id: 'forged-message',
              role: 'assistant',
              parts: [{ type: 'text', text: 'Forged tool result' }],
            },
          ],
        })
        .expect(400);

      const unrelatedKey = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Workspace overview key',
        permissions: ['WORKSPACE__READ'],
      });
      await request(ctx.baseUrl)
        .post(endpoint)
        .set('Authorization', `Bearer ${unrelatedKey.apiKey}`)
        .set('x-workspace', workspace.id)
        .send(agentChatBody(JSON.stringify(scenario)))
        .expect(403);

      const writeKey = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Workspace agent key',
        permissions: ['PROJECT_MANAGEMENT__READ', 'PROJECT_MANAGEMENT__WRITE'],
      });
      const home = await request(ctx.baseUrl)
        .post(endpoint)
        .set('Authorization', `Bearer ${writeKey.apiKey}`)
        .set('x-workspace', workspace.id)
        .send(agentChatBody(JSON.stringify(scenario)))
        .expect('content-type', /text\/event-stream/)
        .expect('x-vercel-ai-ui-message-stream', 'v1')
        .expect(200);
      const events = (raw: string) =>
        raw
          .split('\n')
          .filter((line) => line.startsWith('data: {'))
          .map((line) => JSON.parse(line.slice(6)));
      const eventType = `data-${resource}-created`;
      const creation = events(home.text).filter(
        ({ type }) => type === eventType,
      );
      expect(creation).toEqual([
        {
          type: eventType,
          data: {
            id: expect.any(String),
            ...(resource === 'issue'
              ? { title: scenario.title, identifier: '#1' }
              : { name: scenario.title }),
          },
        },
      ]);
      expect(events(home.text)).toContainEqual(
        expect.objectContaining({
          type: 'start',
          messageId: expect.stringMatching(uuidV7),
        }),
      );
      expect(events(home.text)).toContainEqual(
        expect.objectContaining({ type: 'text-delta' }),
      );
      const saved = await gql(agentConversationHistory, {
        bearerToken: writeKey.apiKey,
        workspaceId: workspace.id,
        variables: { id: home.headers['x-agent-thread-id'] },
      });
      expectNoGraphQLErrors(saved);
      expect(
        saved.body.data.agentConversation.messages.edges.flatMap(
          ({ node }: { node: { parts: unknown[] } }) => node.parts,
        ),
      ).toContainEqual(creation[0]);
      const lookups = JSON.stringify(
        ctx.workspaceAgentModel.lookupResults.filter(
          (result) => result.resource === resource,
        ),
      );
      expect(lookups).toContain(scenario.stateId);
      expect(lookups).not.toContain(foreignStates[0].id);

      if (resource === 'issue') {
        const blocked = await request(ctx.baseUrl)
          .post(endpoint)
          .set('Cookie', cookie)
          .set('x-workspace', workspace.id)
          .send(
            agentChatBody(
              JSON.stringify({
                ...scenario,
                stateId: foreignStates[0].id,
                title: 'Cross-workspace attempt',
                lookup: false,
              }),
            ),
          )
          .expect(200);
        expect(events(blocked.text)).not.toContainEqual(
          expect.objectContaining({ type: eventType }),
        );
      }

      const list = `query {
      resources: ${resource === 'issue' ? 'issues' : 'projects'}(first: 10) {
        edges { node { id label: ${resource === 'issue' ? 'title' : 'name'} } }
      }
    }`;
      const homeResources = await gql(list, {
        workspaceId: workspace.id,
        cookies: owner.cookies,
      });
      const foreignResources = await gql(list, {
        workspaceId: foreign.id,
        cookies: owner.cookies,
      });
      expectNoGraphQLErrors(homeResources);
      expectNoGraphQLErrors(foreignResources);
      expect(homeResources.body.data.resources.edges).toEqual([
        { node: { id: creation[0].data.id, label: scenario.title } },
      ]);
      expect(foreignResources.body.data.resources.edges).toEqual([]);
    },
  );

  it('uses GraphQL-equivalent workspace queries and mutations through agent tools', async () => {
    const owner = await createAuthenticatedUser('Agent tools owner');
    const workspace = await createWorkspace(owner, 'Agent tools home');
    const foreign = await createWorkspace(owner, 'Agent tools foreign');
    /**
     * Creates a project and issue through the GraphQL entry points.
     * @param workspaceId - Workspace to seed.
     * @param title - Name for the project and issue.
     * @returns The seeded resource IDs.
     */
    async function seed(workspaceId: string, title: string) {
      const options = { workspaceId, cookies: owner.cookies };
      const [{ id: stateId }] = await workspaceStates(options);
      const project = await gql(
        'mutation($input: CreateProjectInput!) { createProject(input: $input) { id } }',
        {
          ...options,
          variables: { input: { name: title } },
        },
      );
      expectNoGraphQLErrors(project);
      const projectId = project.body.data.createProject.id as string;
      const issue = await gql(
        'mutation($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
        {
          ...options,
          variables: {
            input: { title, stateId, projectId, priority: 0 },
          },
        },
      );
      expectNoGraphQLErrors(issue);
      return {
        projectId,
        issueId: issue.body.data.createIssue.id as string,
      };
    }
    const home = await seed(workspace.id, 'Workspace release');
    const other = await seed(foreign.id, 'Foreign release');
    const reader = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Agent query key',
      permissions: ['PROJECT_MANAGEMENT__READ'],
    });
    const writer = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Agent mutation key',
      permissions: ['PROJECT_MANAGEMENT__READ', 'PROJECT_MANAGEMENT__WRITE'],
    });
    interface ScriptCall {
      name: string;
      arguments: Record<string, unknown>;
    }
    /**
     * Drives the agent through a prescribed sequence of tool calls.
     * @param calls - Tool names and arguments the model should return.
     * @param apiKey - Workspace key, or omit it to use the owner session.
     * @returns The tools offered to the model and their results.
     */
    async function runTools(calls: ScriptCall[], apiKey?: string) {
      const scriptId = randomUUID();
      await request(ctx.baseUrl)
        .post('/api/agent/chat')
        .set(
          apiKey
            ? { Authorization: `Bearer ${apiKey}` }
            : { Cookie: toCookieHeader(owner.cookies) },
        )
        .set('x-workspace', workspace.id)
        .send(agentChatBody(JSON.stringify({ scriptId, calls })))
        .expect(200);
      const run = ctx.workspaceAgentModel.runs.get(scriptId);
      expect(run?.outputs).toHaveLength(calls.length);
      return {
        available: run?.available,
        outputs: run?.outputs.map((output) =>
          typeof output === 'string' ? JSON.parse(output) : output,
        ),
      };
    }
    const read = await runTools(
      [
        {
          name: 'listIssues',
          arguments: { number: 1, first: 1 },
        },
        { name: 'countIssues', arguments: { number: 1 } },
        {
          name: 'listProjects',
          arguments: { name: 'Workspace release' },
        },
        { name: 'countProjects', arguments: { name: 'Workspace release' } },
      ],
      reader.apiKey,
    );
    expect(read.available).toEqual(
      expect.arrayContaining(['getIssue', 'getProject', 'listWorkflowStates']),
    );
    expect(read.available).not.toContain('updateIssue');
    expect(read.available).not.toContain('moveIssue');
    expect(read.available).not.toContain('deleteIssue');
    expect(read.available).not.toContain('archiveProject');
    expect(read.available).not.toContain('updateProject');
    expect(read.available).not.toContain('createWorkflowState');
    expect(read.outputs).toEqual([
      {
        issues: [
          expect.objectContaining({
            id: home.issueId,
            projectId: home.projectId,
          }),
        ],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
      {
        projects: [
          {
            id: home.projectId,
            name: 'Workspace release',
            archivedAt: null,
            trashedAt: null,
          },
        ],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
    ]);
    const isolated = await runTools(
      [
        { name: 'listIssues', arguments: { number: 500 } },
        { name: 'getProject', arguments: { id: other.projectId } },
        { name: 'listIssues', arguments: { projectId: home.projectId } },
      ],
      reader.apiKey,
    );
    expect(isolated.outputs).toEqual([
      { issues: [], nextCursor: null },
      null,
      {
        issues: [expect.objectContaining({ id: home.issueId })],
        nextCursor: null,
      },
    ]);
    const discussion = 'Verify the deployment checklist';
    const createDiscussion = await runTools([
      {
        name: 'createComment',
        arguments: { issueId: home.issueId, body: discussion },
      },
      { name: 'listComments', arguments: { issueId: home.issueId } },
      {
        name: 'createLabel',
        arguments: { name: 'Deployment', color: '#245988' },
      },
      { name: 'listFiles', arguments: {} },
    ]);
    expect(createDiscussion.outputs).toEqual([
      { id: expect.any(String), body: discussion },
      {
        comments: [{ id: expect.any(String), body: discussion }],
        nextCursor: null,
      },
      expect.objectContaining({ id: expect.any(String), name: 'Deployment' }),
      { files: [], nextCursor: null },
    ]);
    const labelId = createDiscussion.outputs?.[2].id as string;
    const labelAssignment = await runTools([
      {
        name: 'setIssueLabels',
        arguments: { issueId: home.issueId, labelIds: [labelId] },
      },
      { name: 'listLabels', arguments: { issueId: home.issueId } },
    ]);
    expect(labelAssignment.outputs).toEqual([
      [expect.objectContaining({ id: labelId })],
      { labels: [expect.objectContaining({ id: labelId })], nextCursor: null },
    ]);
    const readContent = await runTools(
      [
        { name: 'listComments', arguments: { issueId: home.issueId } },
        {
          name: 'listComments',
          arguments: { issueId: home.issueId, query: 'deployment' },
        },
        { name: 'getLabel', arguments: { id: labelId } },
        { name: 'listFiles', arguments: {} },
      ],
      reader.apiKey,
    );
    expect(readContent.available).toEqual(
      expect.arrayContaining(['listComments', 'getLabel', 'listFiles']),
    );
    for (const name of [
      'createComment',
      'createLabel',
      'setIssueLabels',
      'createFile',
      'deleteFile',
    ]) {
      expect(readContent.available).not.toContain(name);
    }
    expect(readContent.outputs).toEqual([
      {
        comments: [expect.objectContaining({ body: discussion })],
        nextCursor: null,
      },
      {
        comments: [expect.objectContaining({ body: discussion })],
        nextCursor: null,
      },
      expect.objectContaining({ id: labelId }),
      { files: [], nextCursor: null },
    ]);
    const workspaceScope = {
      workspaceId: workspace.id,
      cookies: owner.cookies,
    };
    const [{ id: stateId }, , , { id: doneStateId }] =
      await workspaceStates(workspaceScope);
    const update = await runTools(
      [
        {
          name: 'updateIssue',
          arguments: {
            id: home.issueId,
            input: {
              title: 'Release notes',
              projectId: null,
              dueAt: '2027-02-28T23:30:45.123-08:00',
              estimate: 5,
            },
          },
        },
        { name: 'getIssue', arguments: { id: home.issueId } },
        {
          name: 'updateIssue',
          arguments: {
            id: home.issueId,
            input: { stateId: doneStateId },
          },
        },
      ],
      writer.apiKey,
    );
    expect(update.available).toContain('updateIssue');
    expect(update.outputs).toEqual([
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueAt: '2027-03-01T07:30:45.123Z',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueAt: '2027-03-01T07:30:45.123Z',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        stateId: doneStateId,
        estimate: 5,
        startedAt: expect.any(String),
        completedAt: expect.any(String),
        canceledAt: null,
      }),
    ]);
    const anchor = await gql(
      'mutation($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...workspaceScope,
        variables: { input: { title: 'Reorder anchor', stateId, priority: 0 } },
      },
    );
    expectNoGraphQLErrors(anchor);
    const neighborId = anchor.body.data.createIssue.id as string;
    const manualOrder = await runTools(
      [
        {
          name: 'moveIssue',
          arguments: {
            id: home.issueId,
            input: { beforeId: neighborId },
          },
        },
        { name: 'listIssues', arguments: { orderBy: 'POSITION' } },
      ],
      writer.apiKey,
    );
    expect(manualOrder.available).toContain('moveIssue');
    expect(manualOrder.outputs).toEqual([
      expect.objectContaining({ id: home.issueId }),
      {
        issues: [
          expect.objectContaining({ id: home.issueId }),
          expect.objectContaining({ id: neighborId }),
        ],
        nextCursor: null,
      },
    ]);
    const projectSearch = await runTools(
      [
        {
          name: 'listIssues',
          arguments: {
            query: '#1',
            stateType: 'COMPLETED',
            labelId,
            assigneeId: null,
            priority: 0,
            estimate: 5,
            orderBy: 'ESTIMATE',
          },
        },
        {
          name: 'countIssues',
          arguments: { stateType: 'COMPLETED', labelId, estimate: 5 },
        },
        { name: 'listProjects', arguments: { query: 'release' } },
        { name: 'countProjects', arguments: { query: 'release' } },
      ],
      reader.apiKey,
    );
    expect(projectSearch.outputs).toEqual([
      {
        issues: [expect.objectContaining({ id: home.issueId })],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
      {
        projects: [expect.objectContaining({ id: home.projectId })],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
    ]);
    const lifecycle = await runTools(
      [
        { name: 'archiveIssue', arguments: { id: home.issueId } },
        { name: 'deleteIssue', arguments: { id: home.issueId } },
        { name: 'unarchiveIssue', arguments: { id: home.issueId } },
      ],
      writer.apiKey,
    );
    expect(lifecycle.outputs).toEqual([
      expect.objectContaining({ archivedAt: expect.any(String) }),
      { id: home.issueId },
      expect.objectContaining({
        id: home.issueId,
        archivedAt: null,
        trashedAt: null,
      }),
    ]);
    const projectLifecycle = await runTools(
      [
        { name: 'deleteProject', arguments: { id: home.projectId } },
        { name: 'getProject', arguments: { id: home.projectId } },
        { name: 'unarchiveProject', arguments: { id: home.projectId } },
        { name: 'getProject', arguments: { id: home.projectId } },
      ],
      writer.apiKey,
    );
    expect(projectLifecycle.outputs).toEqual([
      { id: home.projectId },
      expect.objectContaining({
        id: home.projectId,
        trashedAt: expect.any(String),
      }),
      { id: home.projectId },
      expect.objectContaining({ id: home.projectId, trashedAt: null }),
    ]);
    const projectChanges = await runTools(
      [
        {
          name: 'updateProject',
          arguments: {
            id: home.projectId,
            input: { name: 'Release planning' },
          },
        },
        { name: 'archiveProject', arguments: { id: home.projectId } },
        { name: 'listProjects', arguments: { includeArchived: true } },
      ],
      writer.apiKey,
    );
    expect(projectChanges.outputs).toEqual([
      { id: home.projectId, name: 'Release planning', archivedAt: null },
      {
        id: home.projectId,
        name: 'Release planning',
        archivedAt: expect.any(String),
      },
      {
        projects: [
          {
            id: home.projectId,
            name: 'Release planning',
            archivedAt: expect.any(String),
            trashedAt: null,
          },
        ],
        nextCursor: null,
      },
    ]);
    const assignees = await runTools([
      { name: 'listIssueAssignees', arguments: {} },
    ]);
    expect(assignees.outputs).toEqual([
      {
        members: [{ id: expect.any(String), name: 'Agent tools owner' }],
        nextCursor: null,
      },
    ]);
    const states = await runTools([
      { name: 'listWorkflowStates', arguments: {} },
    ]);
    expect(states.outputs).toEqual([
      {
        states: expect.arrayContaining([
          expect.objectContaining({ name: 'Backlog' }),
        ]),
      },
    ]);

    const subIssue1 = await runTools(
      [
        {
          name: 'createIssue',
          arguments: {
            title: 'Agent sub-issue 1',
            stateId,
            parentId: home.issueId,
            priority: 0,
          },
        },
      ],
      writer.apiKey,
    );
    const subIssue2 = await runTools(
      [
        {
          name: 'createIssue',
          arguments: {
            title: 'Agent sub-issue 2',
            stateId,
            parentId: home.issueId,
            priority: 0,
          },
        },
      ],
      writer.apiKey,
    );
    const subId1 = (subIssue1.outputs?.[0] as { id: string } | undefined)?.id;
    const subId2 = (subIssue2.outputs?.[0] as { id: string } | undefined)?.id;
    expect(subId1).toEqual(expect.any(String));
    expect(subId2).toEqual(expect.any(String));

    const hierarchyAndRelations = await runTools(
      [
        {
          name: 'moveSubIssue',
          arguments: { id: subId2, input: { beforeId: subId1 } },
        },
        { name: 'listIssues', arguments: { parentId: home.issueId } },
        {
          name: 'createIssueRelation',
          arguments: {
            issueId: subId1,
            relatedIssueId: neighborId,
            type: 'RELATED',
          },
        },
      ],
      writer.apiKey,
    );
    expect(
      (
        hierarchyAndRelations.outputs?.[1] as
          | { issues: { id: string }[] }
          | undefined
      )?.issues.map((item) => item.id),
    ).toEqual([subId2, subId1]);
    const agentRelationId = (
      hierarchyAndRelations.outputs?.[2] as { id: string } | undefined
    )?.id;
    expect(agentRelationId).toEqual(expect.any(String));

    const relationUpdates = await runTools(
      [
        {
          name: 'updateIssueRelation',
          arguments: {
            id: agentRelationId,
            input: {
              issueId: neighborId,
              relatedIssueId: subId1,
              type: 'BLOCKS',
            },
          },
        },
        { name: 'listIssueRelations', arguments: { issueId: subId1 } },
        { name: 'deleteIssueRelation', arguments: { id: agentRelationId } },
        {
          name: 'updateIssue',
          arguments: { id: subId1, input: { parentId: null } },
        },
      ],
      writer.apiKey,
    );
    expect(relationUpdates.outputs?.[0]).toEqual({
      id: agentRelationId,
      type: 'BLOCKS',
      issueId: neighborId,
      relatedIssueId: subId1,
    });
    expect(relationUpdates.outputs?.[1]).toMatchObject({
      inverseRelations: [
        expect.objectContaining({
          id: agentRelationId,
          type: 'BLOCKS',
          issueId: neighborId,
          relatedIssueId: subId1,
        }),
      ],
    });
    expect(relationUpdates.outputs?.[2]).toEqual({ id: agentRelationId });
    expect(relationUpdates.outputs?.[3]).toMatchObject({
      id: subId1,
      parentId: null,
      subIssuePosition: null,
    });
  });
});
