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
    workspaceIssueStatuses,
    createUserApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it.each(['issue', 'project'] as const)(
    'streams a single created %s and respects the active workspace',
    async (resource) => {
      const owner = await createAuthenticatedUser(`Agent ${resource} owner`);
      const workspace = await createWorkspace(owner, `Agent ${resource} home`);
      const foreign = await createWorkspace(owner, `Agent ${resource} foreign`);
      const [homeStates, foreignStates] = await Promise.all([
        workspaceIssueStatuses({
          workspaceId: workspace.id,
          cookies: owner.cookies,
        }),
        workspaceIssueStatuses({
          workspaceId: foreign.id,
          cookies: owner.cookies,
        }),
      ]);
      const scenario = {
        resource,
        statusId: homeStates[0].id,
        title: 'Automate the deployment checklist',
        lookup: true,
      };

      const endpoint = '/agent/chat';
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

      const unrelatedKey = await createUserApiKey(owner, {
        name: 'Workspace overview key',
        permissions: ['WORKSPACE__READ'],
      });
      await request(ctx.baseUrl)
        .post(endpoint)
        .set('Authorization', `Bearer ${unrelatedKey.apiKey}`)
        .set('x-workspace', workspace.id)
        .send(agentChatBody(JSON.stringify(scenario)))
        .expect(403);

      const writeKey = await createUserApiKey(owner, {
        name: 'Personal agent key',
        permissions: [
          'ISSUE__WRITE',
          'ISSUE_STATUS__READ',
          'PROJECT__WRITE',
          'PROJECT_STATUS__READ',
        ],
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
      expect(lookups).toContain(scenario.statusId);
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
                statusId: foreignStates[0].id,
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
      const [{ id: statusId }] = await workspaceIssueStatuses(options);
      const project = await gql(
        'mutation($input: ProjectCreateInput!) { projectCreate(input: $input) { id } }',
        {
          ...options,
          variables: { input: { name: title } },
        },
      );
      expectNoGraphQLErrors(project);
      const projectId = project.body.data.projectCreate.id as string;
      const issue = await gql(
        'mutation($input: IssueCreateInput!) { issueCreate(input: $input) { id } }',
        {
          ...options,
          variables: {
            input: { title, statusId, projectId, priority: 0 },
          },
        },
      );
      expectNoGraphQLErrors(issue);
      return {
        projectId,
        issueId: issue.body.data.issueCreate.id as string,
      };
    }
    const home = await seed(workspace.id, 'Workspace release');
    const other = await seed(foreign.id, 'Foreign release');
    const readPermissions = [
      'ISSUE__READ',
      'ISSUE_LABEL__READ',
      'PROJECT__READ',
      'PROJECT_LABEL__READ',
      'ISSUE_COMMENT__READ',
      'PROJECT_COMMENT__READ',
      'WORKSPACE_FILE__READ',
      'ISSUE_STATUS__READ',
      'PROJECT_STATUS__READ',
    ];
    const reader = await createUserApiKey(owner, {
      name: 'Agent query key',
      permissions: readPermissions,
    });
    const writer = await createUserApiKey(owner, {
      name: 'Agent mutation key',
      permissions: [
        'ISSUE_STATUS__READ',
        'PROJECT_STATUS__READ',
        'ISSUE__WRITE',
        'ISSUE_LABEL__WRITE',
        'PROJECT__WRITE',
        'PROJECT_LABEL__WRITE',
        'ISSUE_COMMENT__WRITE',
        'PROJECT_COMMENT__WRITE',
        'WORKSPACE_FILE__WRITE',
      ],
    });
    interface ScriptCall {
      name: string;
      arguments: Record<string, unknown>;
    }
    /**
     * Drives the agent through a prescribed sequence of tool calls.
     * @param calls - Tool names and arguments the model should return.
     * @param apiKey - User key, or omit it to use the owner session.
     * @returns The tools offered to the model and their results.
     */
    async function runTools(calls: ScriptCall[], apiKey?: string) {
      const scriptId = randomUUID();
      await request(ctx.baseUrl)
        .post('/agent/chat')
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
          name: 'list_issues',
          arguments: { number: 1, first: 1 },
        },
        { name: 'count_issues', arguments: { number: 1 } },
        {
          name: 'list_projects',
          arguments: { name: 'Workspace release' },
        },
        { name: 'count_projects', arguments: { name: 'Workspace release' } },
      ],
      reader.apiKey,
    );
    expect(read.available).toEqual(
      expect.arrayContaining([
        'get_issue',
        'get_project',
        'list_issue_statuses',
        'list_project_statuses',
        'list_project_labels',
      ]),
    );
    expect(read.available).not.toContain('update_issue');
    expect(read.available).not.toContain('move_issue');
    expect(read.available).not.toContain('delete_issue');
    expect(read.available).not.toContain('archive_project');
    expect(read.available).not.toContain('update_project');
    expect(read.available).not.toContain('create_issue_status');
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
            priority: null,
            statusId: expect.any(String),
            archivedAt: null,
            trashedAt: null,
          },
        ],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
    ]);
    const projectStatuses = await runTools(
      [{ name: 'list_project_statuses', arguments: {} }],
      reader.apiKey,
    );
    expect(projectStatuses.outputs).toEqual([
      {
        statuses: [
          expect.objectContaining({ type: 'BACKLOG', name: 'Backlog' }),
          expect.objectContaining({ type: 'PLANNED' }),
          expect.objectContaining({ type: 'STARTED' }),
          expect.objectContaining({ type: 'COMPLETED' }),
          expect.objectContaining({ type: 'CANCELED' }),
        ],
      },
    ]);
    const isolated = await runTools(
      [
        { name: 'list_issues', arguments: { number: 500 } },
        { name: 'get_project', arguments: { id: other.projectId } },
        { name: 'list_issues', arguments: { projectId: home.projectId } },
      ],
      reader.apiKey,
    );
    const projectLabel = await gql(
      'mutation { projectLabelCreate(input: { name: "Delivery", color: "#5e6ad2" }) { id name color description } }',
      { cookies: owner.cookies, workspaceId: workspace.id },
    );
    expectNoGraphQLErrors(projectLabel);
    const delivery = projectLabel.body.data.projectLabelCreate;
    const projectLabels = await runTools(
      [
        {
          name: 'update_project',
          arguments: {
            id: home.projectId,
            input: { labelIdsToAdd: [delivery.id] },
          },
        },
        {
          name: 'list_project_labels',
          arguments: { projectId: home.projectId },
        },
        { name: 'list_projects', arguments: { labelId: delivery.id } },
        { name: 'count_projects', arguments: { labelId: delivery.id } },
      ],
      writer.apiKey,
    );
    expect(projectLabels.outputs).toEqual([
      expect.objectContaining({ id: home.projectId }),
      { labels: [delivery], nextCursor: null },
      {
        projects: [expect.objectContaining({ id: home.projectId })],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
    ]);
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
        name: 'create_issue_comment',
        arguments: { issueId: home.issueId, body: discussion },
      },
      { name: 'list_issue_comments', arguments: { issueId: home.issueId } },
      {
        name: 'create_issue_label',
        arguments: { name: 'Deployment', color: '#245988' },
      },
      { name: 'list_files', arguments: {} },
    ]);
    expect(createDiscussion.outputs).toEqual([
      {
        id: expect.any(String),
        body: discussion,
        hasChildren: false,
        parent: null,
      },
      {
        comments: [
          {
            id: expect.any(String),
            body: discussion,
            hasChildren: false,
            parent: null,
          },
        ],
        nextCursor: null,
      },
      expect.objectContaining({ id: expect.any(String), name: 'Deployment' }),
      { files: [], nextCursor: null },
    ]);
    const labelId = createDiscussion.outputs?.[2].id as string;
    const labelAssignment = await runTools([
      {
        name: 'update_issue',
        arguments: { id: home.issueId, input: { labelIdsToAdd: [labelId] } },
      },
      { name: 'list_issue_labels', arguments: { issueId: home.issueId } },
    ]);
    expect(labelAssignment.outputs).toEqual([
      expect.objectContaining({ id: home.issueId }),
      { labels: [expect.objectContaining({ id: labelId })], nextCursor: null },
    ]);
    const fileId = randomUUID();
    for (const [id, workspaceId, filename, mimeType] of [
      [fileId, workspace.id, 'Project Release notes.txt', 'text/plain'],
      [randomUUID(), workspace.id, 'design.txt', 'text/plain'],
      [randomUUID(), workspace.id, 'Release summary.pdf', 'application/pdf'],
      [randomUUID(), foreign.id, 'Project Release notes.txt', 'text/plain'],
    ]) {
      await ctx.migrationOrm.em.execute(
        "insert into file (kind, id, workspace_id, status, filename, mime_type, storage_key, searchable_text) values ('workspace', ?, ?, 'ready', ?, ?, ?, to_tsvector('simple', ?))",
        [id, workspaceId, filename, mimeType, `files/${id}`, filename],
      );
    }
    const readContent = await runTools(
      [
        { name: 'list_issue_comments', arguments: { issueId: home.issueId } },
        {
          name: 'list_issue_comments',
          arguments: { issueId: home.issueId, query: 'deployment' },
        },
        { name: 'get_issue_label', arguments: { id: labelId } },
        {
          name: 'list_files',
          arguments: { query: 'release', mimeType: 'text/plain', used: false },
        },
      ],
      reader.apiKey,
    );
    expect(readContent.available).toEqual(
      expect.arrayContaining([
        'list_issue_comments',
        'get_issue_label',
        'list_files',
      ]),
    );
    for (const name of [
      'create_issue_comment',
      'create_issue_label',
      'update_issue',
      'create_file',
      'delete_file',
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
      {
        files: [expect.objectContaining({ id: fileId, used: false })],
        nextCursor: null,
      },
    ]);
    const files = await runTools(
      [
        { name: 'list_files', arguments: { query: '"notes.txt"' } },
        { name: 'list_files', arguments: { used: true } },
        { name: 'get_file', arguments: { id: fileId } },
      ],
      reader.apiKey,
    );
    expect(files.outputs).toEqual([
      { files: [expect.objectContaining({ id: fileId })], nextCursor: null },
      { files: [], nextCursor: null },
      expect.objectContaining({ id: fileId, used: false }),
    ]);
    const workspaceScope = {
      workspaceId: workspace.id,
      cookies: owner.cookies,
    };
    const [{ id: statusId }, , , { id: doneStatusId }] =
      await workspaceIssueStatuses(workspaceScope);
    const update = await runTools(
      [
        {
          name: 'update_issue',
          arguments: {
            id: home.issueId,
            input: {
              title: 'Release notes',
              projectId: null,
              dueDate: '2027-02-28',
              estimate: 5,
            },
          },
        },
        { name: 'get_issue', arguments: { id: home.issueId } },
        {
          name: 'update_issue',
          arguments: {
            id: home.issueId,
            input: { statusId: doneStatusId },
          },
        },
      ],
      writer.apiKey,
    );
    expect(update.available).toContain('update_issue');
    expect(update.outputs).toEqual([
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueDate: '2027-02-28',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueDate: '2027-02-28',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        statusId: doneStatusId,
        estimate: 5,
        startedAt: expect.any(String),
        completedAt: expect.any(String),
        canceledAt: null,
      }),
    ]);
    const anchor = await gql(
      'mutation($input: IssueCreateInput!) { issueCreate(input: $input) { id } }',
      {
        ...workspaceScope,
        variables: {
          input: { title: 'Reorder anchor', statusId, priority: 0 },
        },
      },
    );
    expectNoGraphQLErrors(anchor);
    const neighborId = anchor.body.data.issueCreate.id as string;
    const manualOrder = await runTools(
      [
        {
          name: 'move_issue',
          arguments: {
            id: home.issueId,
            input: { beforeId: neighborId },
          },
        },
        { name: 'list_issues', arguments: { orderBy: 'POSITION' } },
      ],
      writer.apiKey,
    );
    expect(manualOrder.available).toContain('move_issue');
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
          name: 'list_issues',
          arguments: {
            query: '#1',
            statusType: 'COMPLETED',
            labelId,
            assigneeId: null,
            priority: 0,
            estimate: 5,
            orderBy: 'ESTIMATE',
          },
        },
        {
          name: 'count_issues',
          arguments: { statusType: 'COMPLETED', labelId, estimate: 5 },
        },
        { name: 'list_projects', arguments: { query: 'release' } },
        { name: 'count_projects', arguments: { query: 'release' } },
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
        { name: 'archive_issue', arguments: { id: home.issueId } },
        { name: 'delete_issue', arguments: { id: home.issueId } },
        { name: 'unarchive_issue', arguments: { id: home.issueId } },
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
        { name: 'delete_project', arguments: { id: home.projectId } },
        { name: 'get_project', arguments: { id: home.projectId } },
        { name: 'unarchive_project', arguments: { id: home.projectId } },
        { name: 'get_project', arguments: { id: home.projectId } },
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
          name: 'update_project',
          arguments: {
            id: home.projectId,
            input: { name: 'Release planning', priority: 3 },
          },
        },
        { name: 'archive_project', arguments: { id: home.projectId } },
        { name: 'list_projects', arguments: { includeArchived: true } },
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
            priority: 3,
            statusId: expect.any(String),
            archivedAt: expect.any(String),
            trashedAt: null,
          },
        ],
        nextCursor: null,
      },
    ]);
    const assignees = await runTools([
      { name: 'list_issue_assignees', arguments: {} },
    ]);
    expect(assignees.outputs).toEqual([
      {
        members: [{ id: expect.any(String), name: 'Agent tools owner' }],
        nextCursor: null,
      },
    ]);
    const statuses = await runTools([
      { name: 'list_issue_statuses', arguments: {} },
    ]);
    expect(statuses.outputs).toEqual([
      {
        statuses: expect.arrayContaining([
          expect.objectContaining({ name: 'Backlog' }),
        ]),
      },
    ]);

    const subIssue1 = await runTools(
      [
        {
          name: 'create_issue',
          arguments: {
            title: 'Agent sub-issue 1',
            statusId,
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
          name: 'create_issue',
          arguments: {
            title: 'Agent sub-issue 2',
            statusId,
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
          name: 'move_sub_issue',
          arguments: { id: subId2, input: { beforeId: subId1 } },
        },
        { name: 'list_issues', arguments: { parentId: home.issueId } },
        {
          name: 'create_issue_relation',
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
          name: 'update_issue_relation',
          arguments: {
            id: agentRelationId,
            input: {
              issueId: neighborId,
              relatedIssueId: subId1,
              type: 'BLOCKS',
            },
          },
        },
        { name: 'list_issue_relations', arguments: { issueId: subId1 } },
        { name: 'delete_issue_relation', arguments: { id: agentRelationId } },
        {
          name: 'update_issue',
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
