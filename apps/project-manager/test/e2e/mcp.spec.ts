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
  const read = 'issue:read';
  const rpc = (method = 'tools/list', params = {}) =>
    request(ctx.baseUrl)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method, params });

  it('challenges browser sessions and accepts scoped workspace API keys', async () => {
    const owner = await createAuthenticatedUser('MCP key owner');
    const workspace = await createWorkspace(owner, 'MCP key');
    const challenge = await rpc()
      .set('Cookie', toCookieHeader(owner.cookies))
      .expect(401);
    expect(challenge.headers['www-authenticate']).toContain(
      '/.well-known/oauth-protected-resource/mcp',
    );
    expect(challenge.headers['www-authenticate']).toContain(`scope="${read}"`);
    expect(challenge.body).toMatchObject({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32000 },
    });
    const metadata = await request(ctx.baseUrl)
      .get('/.well-known/oauth-protected-resource/mcp')
      .expect(200);
    expect(metadata.body.resource).toBe('http://127.0.0.1/mcp');
    await rpc().set('Origin', 'https://untrusted.example').expect(403);
    const { apiKey } = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'MCP',
      permissions: ['ISSUE__READ'],
    });
    const result = await rpc()
      .set('Authorization', 'Bearer ' + apiKey)
      .set('x-workspace', workspace.id);
    expect(result.text).toContain('"name":"count_issues"');
    expect(result.text).not.toContain('"name":"tool_count_issues"');
    expect(result.text).not.toContain('create_issue');
    expect(result.text).not.toContain('list_projects');
    expect(result.text).not.toContain('list_issue_statuses');
  });

  it('includes issue queries in an issue:write OAuth grant', async () => {
    const owner = await createAuthenticatedUser('MCP writer');
    const workspace = await createWorkspace(owner, 'MCP write scope');
    const { accessToken } = await createWorkspaceOAuthGrant(
      ctx,
      owner,
      workspace,
      'issue:write',
    );
    const tools = await rpc()
      .set('Authorization', 'Bearer ' + accessToken)
      .expect(200);
    expect(tools.text).toContain('"name":"create_issue"');
    expect(tools.text).toContain('"name":"count_issues"');
    expect(tools.text).not.toContain('"name":"list_projects"');
  });

  it('binds access and refresh tokens to the selected OAuth resource', async () => {
    const owner = await createAuthenticatedUser('MCP resource owner');
    const workspace = await createWorkspace(owner, 'MCP resource');
    const { accessToken, client_id, resource, refreshToken } =
      await createWorkspaceOAuthGrant(ctx, owner, workspace);
    const bearer = 'Bearer ' + accessToken;
    expect(resource).toBe('http://127.0.0.1/mcp');
    expect(accessToken.startsWith('oat_')).toBe(true);
    for (const path of ['/api/graphql', '/agent/chat']) {
      await request(ctx.baseUrl)
        .post(path)
        .set('Authorization', bearer)
        .set('Cookie', toCookieHeader(owner.cookies))
        .send({})
        .expect(401);
    }
    const refresh = await request(ctx.baseUrl)
      .post('/api/auth/oauth2/token')
      .type('form')
      .send({
        grant_type: 'refresh_token',
        client_id,
        resource,
        refresh_token: refreshToken,
      });
    expect(refresh.body, refresh.text).toHaveProperty('access_token');
    const refreshed = String(refresh.body.access_token);
    expect(refreshed.startsWith('oat_')).toBe(true);
    await rpc()
      .set('Authorization', 'Bearer ' + refreshed)
      .expect(200);

    const switched = await request(ctx.baseUrl)
      .post('/api/auth/oauth2/token')
      .type('form')
      .send({
        grant_type: 'refresh_token',
        client_id,
        resource: new URL(resource).origin,
        refresh_token: refresh.body.refresh_token,
      })
      .expect(400);
    expect(switched.body).toHaveProperty('error', 'invalid_target');
    const replay = await request(ctx.baseUrl)
      .post('/api/auth/oauth2/token')
      .type('form')
      .send({
        grant_type: 'refresh_token',
        client_id,
        resource,
        refresh_token: refreshToken,
      })
      .expect(400);
    expect(replay.body).not.toHaveProperty('access_token');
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
      `${read} issue-status:read`,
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
