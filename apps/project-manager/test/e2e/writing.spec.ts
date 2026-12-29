import request from 'supertest';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
  toCookieHeader,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Description writing (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createWorkspace, createUserApiKey } =
    createWorkspaceAuthHelpers(ctx);

  it('streams the selected passage without opening a conversation', async () => {
    const owner = await createAuthenticatedUser('Description editor');
    const workspace = await createWorkspace(owner, 'Writing');
    for (const [path, limit, permission, other] of [
      ['/issues/writing', 20_000, 'ISSUE__WRITE', '/projects/writing'],
      ['/projects/writing', 5_000, 'PROJECT__WRITE', '/issues/writing'],
    ] as const) {
      const run = (text: string, action = 'POLISH') =>
        request(ctx.baseUrl)
          .post(path)
          .set({
            Cookie: toCookieHeader(owner.cookies),
            'x-workspace': workspace.id,
          })
          .send({ action, text });

      await request(ctx.baseUrl)
        .post(path)
        .set('Cookie', toCookieHeader(owner.cookies))
        .send({ action: 'POLISH', text: 'Draft' })
        .expect(403);
      const key = await createUserApiKey(owner, {
        name: permission,
        permissions: [permission],
      });
      const scoped = (route: string) =>
        request(ctx.baseUrl)
          .post(route)
          .set('Authorization', 'Bearer ' + key.apiKey)
          .set('x-workspace', workspace.id)
          .send({ action: 'REWRITE', text: 'Draft' });
      await scoped(other).expect(403);
      const allowed = await scoped(path).expect(200);
      expect(allowed.text).toContain('"finishReason":"stop"');
      await run('  ').expect(400);
      await run('Draft', 'UNKNOWN').expect(400);
      await run('X'.repeat(limit + 1)).expect(400);

      const res = await run('Draft')
        .expect(200)
        .expect('Content-Type', /text\/event-stream/)
        .expect('X-Accel-Buffering', 'no');
      expect(res.headers['x-agent-thread-id']).toBeUndefined();
      expect(res.text).toContain('"delta":"POLISH"');
      expect(res.text).toContain('"delta":" Draft"');
      expect(res.text).toContain('"finishReason":"stop"');
      expect(res.text).toContain('data: [DONE]');

      const failed = await run('invalid result').expect(200);
      expect(failed.text).toContain('"type":"error"');
      expect(failed.text).not.toContain('"type":"finish"');
    }

    const history = await ctx.gql(
      'query { agentConversations(first: 1) { edges { node { id } } } }',
      { cookies: owner.cookies, workspaceId: workspace.id },
    );
    expectNoGraphQLErrors(history);
    expect(history.body.data.agentConversations.edges).toEqual([]);
  });
});
