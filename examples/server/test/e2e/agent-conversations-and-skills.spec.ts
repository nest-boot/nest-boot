import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import request from 'supertest';

import {
  createPostgresE2eContext,
  createServerEnv,
  expectNoGraphQLErrors,
  getFreePort,
  stopServer,
  toCookieHeader,
  uuidV7,
  waitForServer,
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

describe('Agent conversations and skills (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('scopes shared and personal skills to the workspace and refreshes chat skills per request', async () => {
    const owner = await createAuthenticatedUser('Skill owner');
    const contributor = await createAuthenticatedUser('Skill contributor');
    const workspace = await createWorkspace(owner, 'Skill workspace');
    const foreign = await createWorkspace(owner, 'Other skill workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      contributor.email,
    );
    const ownerScope = { cookies: owner.cookies, workspaceId: workspace.id };
    const memberScope = {
      cookies: contributor.cookies,
      workspaceId: workspace.id,
    };
    const foreignScope = { ...ownerScope, workspaceId: foreign.id };
    const fields =
      'id instructions member { id } createdBy { id } lastModifiedBy { id }';
    const create = `mutation ($input: CreateAgentSkillInput!) { createAgentSkill(input: $input) { ${fields} } }`;
    const update = `mutation ($id: ID!, $input: UpdateAgentSkillInput!) { updateAgentSkill(id: $id, input: $input) { ${fields} } }`;
    const remove = 'mutation ($id: ID!) { deleteAgentSkill(id: $id) }';
    const input = {
      name: 'issue-writing',
      title: 'Issue writing',
      description: 'Guidance for drafting issues.',
      instructions: '# Shared checklist',
    };
    const shared = await gql(create, {
      ...ownerScope,
      variables: { input: { ...input, shared: true } },
    });
    expectNoGraphQLErrors(shared);
    expect(shared.body.data.createAgentSkill.member).toBeNull();
    const sharedId = shared.body.data.createAgentSkill.id as string;
    const personalInput = { ...input, instructions: '# Personal checklist' };
    const personal = await gql(create, {
      ...memberScope,
      variables: { input: personalInput },
    });
    expectNoGraphQLErrors(personal);
    const personalId = personal.body.data.createAgentSkill.id as string;
    expect(personal.body.data.createAgentSkill).toEqual({
      id: personalId,
      member: { id: member.id },
      createdBy: { id: member.id },
      lastModifiedBy: { id: member.id },
      instructions: personalInput.instructions,
    });

    for (const [scope, ids] of [
      [ownerScope, [sharedId]],
      [memberScope, [sharedId, personalId]],
      [foreignScope, []],
    ] as const) {
      const response = await gql(
        'query { agentSkills(first: 10) { edges { node { id } } } }',
        scope,
      );
      expectNoGraphQLErrors(response);
      expect(response.body.data.agentSkills.edges).toHaveLength(ids.length);
      expect(response.body.data.agentSkills.edges).toEqual(
        expect.arrayContaining(ids.map((id) => ({ node: { id } }))),
      );
    }
    const nested = await gql(
      'query { selectedWorkspace { agentSkills(first: 1) { edges { node { id } } } } currentWorkspaceMember { agentSkills(first: 1) { edges { node { id } } } } }',
      memberScope,
    );
    expectNoGraphQLErrors(nested);
    expect(nested.body.data).toEqual({
      selectedWorkspace: {
        agentSkills: { edges: [{ node: { id: sharedId } }] },
      },
      currentWorkspaceMember: {
        agentSkills: { edges: [{ node: { id: personalId } }] },
      },
    });

    for (const [scope, id, expected] of [
      [memberScope, sharedId, 'FORBIDDEN'],
      [ownerScope, personalId, 'NOT_FOUND'],
      [foreignScope, sharedId, 'NOT_FOUND'],
    ] as const) {
      const attempted = await gql(update, {
        ...scope,
        variables: { id, input: { instructions: '# Unauthorized update' } },
      });
      expect(attempted.body.errors?.[0].extensions.code).toBe(expected);
      const deleted = await gql(remove, { ...scope, variables: { id } });
      expect(deleted.body.errors?.[0].extensions.code).toBe(expected);
    }
    const duplicate = await gql(create, {
      ...memberScope,
      variables: { input },
    });
    expect(duplicate.body.errors?.[0].extensions.code).toBe('CONFLICT');
    const sharedDuplicate = await gql(create, {
      ...ownerScope,
      variables: { input: { ...input, shared: true } },
    });
    expect(sharedDuplicate.body.errors?.[0].extensions.code).toBe('CONFLICT');
    const promote = await gql(update, {
      ...memberScope,
      variables: { id: personalId, input: { shared: true } },
    });
    expect(promote.body.errors?.[0].extensions.code).toBe('FORBIDDEN');

    const activate = async (
      scope: typeof ownerScope,
      content: string,
      threadId?: string,
    ) => {
      const script = {
        scriptId: randomUUID(),
        calls: [{ name: 'skill', arguments: { name: input.name } }],
      };
      const chat = await request(ctx.baseUrl)
        .post('/api/agent/chat')
        .set({
          Cookie: toCookieHeader(scope.cookies),
          'x-workspace': scope.workspaceId,
        })
        .send(agentChatBody(JSON.stringify(script), threadId))
        .expect(200);
      const run = ctx.workspaceAgentModel.runs.get(script.scriptId);
      expect(run?.available).toContain('skill');
      expect(JSON.stringify(run?.outputs)).toContain(content);
      return chat.headers['x-agent-thread-id'];
    };
    await activate(ownerScope, input.instructions);
    const threadId = await activate(memberScope, personalInput.instructions);
    const instructions = '# Updated personal checklist';
    const changed = await gql(update, {
      ...memberScope,
      variables: { id: personalId, input: { instructions } },
    });
    expectNoGraphQLErrors(changed);
    expect(changed.body.data.updateAgentSkill).toMatchObject({
      instructions,
      member: { id: member.id },
    });
    await activate(memberScope, instructions, threadId);
    expectNoGraphQLErrors(
      await gql(remove, { ...memberScope, variables: { id: personalId } }),
    );
    await activate(memberScope, input.instructions, threadId);

    const added = await gql(create, { ...memberScope, variables: { input } });
    expectNoGraphQLErrors(added);
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { removeWorkspaceMember(id: $id) { id } }',
        { ...ownerScope, variables: { id: member.id } },
      ),
    );
    const remaining = await ctx.migrationOrm.em.execute<{ id: string }[]>(
      'select id from agent_skill where workspace_id = ?',
      [workspace.id],
    );
    expect(remaining).toEqual([{ id: sharedId }]);
  });

  it('persists private agent threads and recalls only the selected conversation and its owner preferences', async () => {
    const owner = await createAuthenticatedUser('Agent thread owner');
    const member = await createAuthenticatedUser('Agent thread member');
    const workspace = await createWorkspace(owner, 'Agent thread workspace');
    const foreign = await createWorkspace(
      owner,
      'Agent thread other workspace',
    );
    await addWorkspaceMember(owner, workspace.id, member.email);
    const ownerHeaders = {
      Cookie: toCookieHeader(owner.cookies),
      'x-workspace': workspace.id,
    };
    const ownerScope = { cookies: owner.cookies, workspaceId: workspace.id };
    const create = `mutation { createAgentConversation { id title } }`;
    const [first, second] = await Promise.all([
      gql(create, ownerScope),
      gql(create, ownerScope),
    ]);
    expectNoGraphQLErrors(first);
    expectNoGraphQLErrors(second);
    const firstId = first.body.data.createAgentConversation.id as string;
    const secondId = second.body.data.createAgentConversation.id as string;
    expect(firstId).toMatch(uuidV7);
    expect(secondId).toMatch(uuidV7);
    expect(firstId).not.toBe(secondId);

    const preference = 'Prefer numbered acceptance criteria';
    const firstScript = {
      scriptId: randomUUID(),
      calls: [
        {
          name: 'updateWorkingMemory',
          arguments: { memory: { issueWritingStyle: preference } },
        },
      ],
    };
    await request(ctx.baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send(agentChatBody(JSON.stringify(firstScript), firstId))
      .expect('x-agent-thread-id', firstId)
      .expect(200);
    expect(
      ctx.workspaceAgentModel.runs.get(firstScript.scriptId)?.available,
    ).toContain('updateWorkingMemory');

    const secondScript = { scriptId: randomUUID(), calls: [] };
    await request(ctx.baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send(agentChatBody(JSON.stringify(secondScript), secondId))
      .expect('x-agent-thread-id', secondId)
      .expect(200);
    const secondContext =
      ctx.workspaceAgentModel.runs.get(secondScript.scriptId)?.messages ?? [];
    expect(
      JSON.stringify(secondContext.filter(({ role }) => role === 'system')),
    ).toContain(preference);
    expect(
      JSON.stringify(secondContext.filter(({ role }) => role === 'user')),
    ).not.toContain(firstScript.scriptId);

    const followUp = { scriptId: randomUUID(), calls: [] };
    await request(ctx.baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send(agentChatBody(JSON.stringify(followUp), firstId))
      .expect(200);
    const firstContext =
      ctx.workspaceAgentModel.runs.get(followUp.scriptId)?.messages ?? [];
    expect(
      JSON.stringify(firstContext.filter(({ role }) => role === 'user')),
    ).toContain(firstScript.scriptId);
    expect(
      JSON.stringify(firstContext.filter(({ role }) => role === 'user')),
    ).not.toContain(secondScript.scriptId);

    const listQuery = `
      query AgentConversations($after: String) {
        agentConversations(first: 1, after: $after) {
          edges { node { id title createdAt updatedAt } }
          pageInfo { endCursor hasNextPage }
        }
      }
    `;
    const list = await gql(listQuery, ownerScope);
    expectNoGraphQLErrors(list);
    const connection = list.body.data.agentConversations;
    expect(connection.edges).toEqual([
      {
        node: {
          id: firstId,
          title: expect.stringContaining(firstScript.scriptId),
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      },
    ]);
    expect(connection.pageInfo.hasNextPage).toBe(true);
    const next = await gql(listQuery, {
      ...ownerScope,
      variables: { after: connection.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(next);
    expect(next.body.data.agentConversations.edges).toEqual([
      {
        node: {
          id: secondId,
          title: expect.stringContaining(secondScript.scriptId),
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      },
    ]);
    expect(next.body.data.agentConversations.pageInfo.hasNextPage).toBe(false);

    const history = await gql(agentConversationHistory, {
      ...ownerScope,
      variables: { id: firstId },
    });
    expectNoGraphQLErrors(history);
    expect(
      history.body.data.agentConversation.messages.edges.map(
        ({ node }: { node: { role: string } }) => node.role,
      ),
    ).toEqual(['user', 'assistant', 'user', 'assistant']);
    expect(JSON.stringify(history.body)).not.toContain(secondScript.scriptId);
    expect(JSON.stringify(history.body)).not.toContain('working_memory_data');

    const db = ctx.migrationOrm.em.getConnection();
    const conversations = await db.execute<
      { id: string; resource_id: string }[]
    >('select id, resource_id from agent_conversation where workspace_id = ?', [
      workspace.id,
    ]);
    const resourceId = conversations.find(
      ({ id }) => id === firstId,
    )?.resource_id;
    assert.ok(resourceId);
    expect(resourceId).toMatch(uuidV7);
    expect(conversations).toContainEqual({
      id: secondId,
      resource_id: resourceId,
    });
    expect(
      await db.execute(
        'select role from agent_message where conversation_id = ? order by created_at, id',
        [firstId],
      ),
    ).toEqual([
      { role: 'user' },
      { role: 'assistant' },
      { role: 'user' },
      { role: 'assistant' },
    ]);
    expect(
      await db.execute(
        'select id, working_memory::jsonb as memory from agent_memory where workspace_id = ?',
        [workspace.id],
      ),
    ).toEqual([{ id: resourceId, memory: { issueWritingStyle: preference } }]);

    const otherWorkspaceReader = ctx.migrationOrm.em.fork({
      session: {
        role: 'authenticated',
        variables: { 'app.auth.workspace.id': foreign.id },
      },
    });
    expect(
      await otherWorkspaceReader.execute(
        'select id from agent_message where conversation_id = ?',
        [firstId],
      ),
    ).toEqual([]);

    const insertHiddenMessage = (workspaceId: string) =>
      db.execute(
        `insert into agent_message (id, workspace_id, conversation_id, role, content, created_at)
         values (?, ?, ?, 'system', ?, now())`,
        [
          randomUUID(),
          workspaceId,
          firstId,
          JSON.stringify({
            format: 2,
            parts: [{ type: 'text', text: 'Private system message' }],
          }),
        ],
      );
    await expect(insertHiddenMessage(foreign.id)).rejects.toMatchObject({
      code: '23503',
    });
    await insertHiddenMessage(workspace.id);
    const lastPage = await gql(agentConversationHistory, {
      ...ownerScope,
      variables: { id: firstId, last: 2 },
    });
    expectNoGraphQLErrors(lastPage);
    const tail = lastPage.body.data.agentConversation.messages;
    expect(tail.edges).toEqual(
      history.body.data.agentConversation.messages.edges.slice(2),
    );
    expect(tail.pageInfo.hasPreviousPage).toBe(true);
    const previous = await gql(agentConversationHistory, {
      ...ownerScope,
      variables: { id: firstId, last: 2, before: tail.pageInfo.startCursor },
    });
    expectNoGraphQLErrors(previous);
    const head = previous.body.data.agentConversation.messages;
    expect(head.edges).toEqual(
      history.body.data.agentConversation.messages.edges.slice(0, 2),
    );
    expect(head.pageInfo.hasPreviousPage).toBe(false);

    const isolatedScopes = [
      { cookies: member.cookies, workspaceId: workspace.id },
      { cookies: owner.cookies, workspaceId: foreign.id },
    ];
    for (const scope of isolatedScopes) {
      const isolated = await gql(listQuery, scope);
      expectNoGraphQLErrors(isolated);
      expect(isolated.body.data.agentConversations.edges).toEqual([]);
      const unavailable = await gql(agentConversationHistory, {
        ...scope,
        variables: { id: firstId },
      });
      expectNoGraphQLErrors(unavailable);
      expect(unavailable.body.data.agentConversation).toBeNull();
      await request(ctx.baseUrl)
        .post('/api/agent/chat')
        .set('Cookie', toCookieHeader(scope.cookies))
        .set('x-workspace', scope.workspaceId)
        .send(agentChatBody(JSON.stringify(secondScript), firstId))
        .expect(404);
    }
    await request(ctx.baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send({
        ...agentChatBody(JSON.stringify(secondScript), firstId),
        memory: { thread: firstId, resource: `workspace:${foreign.id}` },
      })
      .expect(400);
    const apiKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Private agent key',
      permissions: ['PROJECT_MANAGEMENT__READ'],
    });
    const apiKeyHistory = await gql(agentConversationHistory, {
      bearerToken: apiKey.apiKey,
      workspaceId: workspace.id,
      variables: { id: firstId },
    });
    expectNoGraphQLErrors(apiKeyHistory);
    expect(apiKeyHistory.body.data.agentConversation).toBeNull();
    await request(ctx.baseUrl)
      .get('/api/agent/threads')
      .set(ownerHeaders)
      .expect(404);

    const port = await getFreePort();
    const peerUrl = `http://127.0.0.1:${port}`;
    const peer = spawn(process.execPath, ['dist/main.js'], {
      cwd: process.cwd(),
      env: { ...createServerEnv(), PORT: String(port) },
    });
    let peerOutput = '';
    peer.stdout.on('data', (chunk: Buffer) => {
      peerOutput += chunk.toString();
    });
    peer.stderr.on('data', (chunk: Buffer) => {
      peerOutput += chunk.toString();
    });
    try {
      await waitForServer(peerUrl, peer, () => peerOutput);
      const persisted = await request(peerUrl)
        .post('/api/graphql')
        .set(ownerHeaders)
        .send({ query: agentConversationHistory, variables: { id: firstId } })
        .expect(200);
      expectNoGraphQLErrors(persisted);
      expect(persisted.body.data).toEqual(history.body.data);
    } finally {
      await stopServer(peer);
    }
  }, 30_000);
});
