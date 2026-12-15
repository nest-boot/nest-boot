import request from 'supertest';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Agent access (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createWorkspace, createWorkspaceApiKey } =
    createWorkspaceAuthHelpers(ctx);

  it('denies chat and conversation access to workspace and system keys', async () => {
    const owner = await createAuthenticatedUser('Agent access owner');
    const workspace = await createWorkspace(owner, 'Agent access');
    const create = 'mutation { createAgentConversation { id } }';
    const conversation = await ctx.gql(create, {
      cookies: owner.cookies,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(conversation);
    const threadId = conversation.body.data.createAgentConversation
      .id as string;
    const member = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Human member',
      permissions: ['PROJECT_MANAGEMENT__READ', 'PROJECT_MANAGEMENT__WRITE'],
    });
    const service = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Service account',
      memberId: null,
      permissions: ['PROJECT_MANAGEMENT__READ'],
    });
    await ctx.migrationOrm.em.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [owner.user.id],
    );
    const system = await ctx.gql(
      'mutation { createSystemApiKey(input: { name: "System agent", permissions: [WORKSPACE__READ_ANY] }) { apiKey } }',
      { cookies: owner.cookies },
    );
    expectNoGraphQLErrors(system);

    for (const bearerToken of [
      member.apiKey,
      service.apiKey,
      system.body.data.createSystemApiKey.apiKey as string,
    ]) {
      await request(ctx.baseUrl)
        .post('/api/agent/chat')
        .set('Authorization', `Bearer ${bearerToken}`)
        .set('x-workspace', workspace.id)
        .send({
          messages: [
            {
              id: 'hello',
              role: 'user',
              parts: [{ type: 'text', text: 'Hello' }],
            },
          ],
        })
        .expect(403);
      for (const query of [
        create,
        `query { agentConversation(id: "${threadId}") { id } }`,
        'query { agentConversations(first: 1) { edges { node { id } } } }',
      ]) {
        const result = await ctx.gql(query, {
          bearerToken,
          workspaceId: workspace.id,
        });
        expect(result.body.errors?.[0]?.extensions.code, result.text).toBe(
          'FORBIDDEN',
        );
      }
    }
  });
});
