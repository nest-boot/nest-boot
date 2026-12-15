import { decodeJwt } from 'jose';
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
    expect(metadata.body.resource).toBe('http://127.0.0.1/api/mcp');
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

  it('binds access and refresh tokens to the selected OAuth resource', async () => {
    const owner = await createAuthenticatedUser('MCP resource owner');
    const workspace = await createWorkspace(owner, 'MCP resource');
    const appGrant = await createWorkspaceOAuthGrant(ctx, owner, workspace);
    await rpc()
      .set('Authorization', 'Bearer ' + appGrant.accessToken)
      .expect(401);
    const { accessToken, client_id, resource, refreshToken } =
      await createWorkspaceOAuthGrant(
        ctx,
        owner,
        workspace,
        read + ' offline_access',
        '/api/mcp',
      );
    const bearer = 'Bearer ' + accessToken;
    const claims = decodeJwt(accessToken);
    expect(claims.aud).toBe('http://127.0.0.1/api/mcp');
    expect(Number(claims.exp) - Number(claims.iat)).toBe(900);
    await request(ctx.baseUrl)
      .post('/api/graphql')
      .set('Authorization', bearer)
      .send({ query: '{ __typename }' })
      .expect(401);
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
    expect(decodeJwt(refreshed).aud).toBe(resource);
    await rpc()
      .set('Authorization', 'Bearer ' + refreshed)
      .expect(200);

    // The same client may register both endpoints, but this grant covers only MCP.
    await ctx.migrationOrm.em.execute(
      'insert into oauth_client_resource (id,client_id,resource_id) values(gen_random_uuid(),?,?)',
      [client_id, appGrant.resource],
    );
    const switched = await request(ctx.baseUrl)
      .post('/api/auth/oauth2/token')
      .type('form')
      .send({
        grant_type: 'refresh_token',
        client_id,
        resource: appGrant.resource,
        refresh_token: refresh.body.refresh_token,
      })
      .expect(400);
    expect(switched.body).toHaveProperty('error', 'invalid_target');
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
      read,
      '/api/mcp',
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
