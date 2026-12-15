import request from 'supertest';

import {
  createPostgresE2eContext,
  toCookieHeader,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';
import { createWorkspaceOAuthGrant } from '../workspace-oauth.fixture.js';

describe('Workspace MCP', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createWorkspace,
    createWorkspaceApiKey,
    workspaceIssueStatuses,
  } = createWorkspaceAuthHelpers(ctx);
  const read = 'project-management:read';
  const rpc = (method = 'tools/list', params = {}) =>
    request(ctx.baseUrl)
      .post('/api/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method, params });

  it('challenges browser sessions and accepts scoped workspace API keys', async () => {
    const owner = await createAuthenticatedUser('MCP key owner');
    const workspace = await createWorkspace(owner, 'MCP key');
    const challenge = await rpc()
      .set('Cookie', toCookieHeader(owner.cookies))
      .expect(401);
    expect(challenge.headers['www-authenticate']).toContain(
      '/.well-known/oauth-protected-resource/api/mcp',
    );
    expect(challenge.headers['www-authenticate']).toContain(`scope="${read}"`);
    expect(challenge.body).toMatchObject({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32000 },
    });
    const metadata = await request(ctx.baseUrl)
      .get('/.well-known/oauth-protected-resource/api/mcp')
      .expect(200);
    expect(metadata.body.resource).toBe(ctx.baseUrl + '/api/mcp');
    await rpc().set('Origin', 'https://untrusted.example').expect(403);
    const { apiKey } = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'MCP',
      permissions: ['PROJECT_MANAGEMENT__READ'],
    });
    const result = await rpc()
      .set('Authorization', 'Bearer ' + apiKey)
      .set('x-workspace', workspace.id);
    expect(result.text).toContain('"name":"count_issues"');
    expect(result.text).not.toContain('"name":"tool_count_issues"');
    expect(result.text).not.toContain('create_issue');
  });

  it('limits OAuth tool calls to the consented workspace and permissions', async () => {
    const owner = await createAuthenticatedUser('MCP OAuth owner');
    const workspace = await createWorkspace(owner, 'MCP OAuth');
    const foreign = await createWorkspace(owner, 'Foreign workspace');
    const statuses = await workspaceIssueStatuses({
      workspaceId: workspace.id,
      cookies: owner.cookies,
    });

    const { accessToken } = await createWorkspaceOAuthGrant(
      ctx,
      owner,
      workspace,
    );
    const bearer = 'Bearer ' + accessToken;
    await rpc()
      .set('Authorization', bearer + 'invalid')
      .expect(401);
    const initialized = await rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'example', version: '1.0' },
    })
      .set('Authorization', bearer)
      .expect(200);
    expect(initialized.text).toContain('serverInfo');
    const list = await rpc().set('Authorization', bearer);
    expect(list.text, String(list.status)).toContain('"name":"count_issues"');
    expect(list.text).not.toContain('create_issue');
    const call = await rpc('tools/call', {
      name: 'list_issue_statuses',
      arguments: {},
    })
      .set('Authorization', bearer)
      .set('x-workspace', foreign.id);
    expect(call.text).toContain(statuses[0].id);
    expect(call.text).toContain('content');
    expect(call.text).not.toContain('"isError":true');
    const denied = await rpc('tools/call', {
      name: 'create_issue',
      arguments: {},
    }).set('Authorization', bearer);
    expect(denied.text).toMatch(/error|isError/);
  });
});
