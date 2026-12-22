import { createLocalJWKSet, jwtVerify } from 'jose';
import request from 'supertest';

import {
  createPostgresE2eContext,
  toCookieHeader,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';
import {
  createWorkspaceOAuthGrant,
  prepareWorkspaceOAuthClient,
} from '../workspace-oauth.fixture.js';

describe('Workspace OAuth provider', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);
  const read = 'issue:read';
  const listTools = () =>
    request(ctx.baseUrl)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });

  it('pairs the configured GraphQL scopes with their OAuth values', async () => {
    const user = await createAuthenticatedUser('OAuth scopes');
    const result = await ctx.gql('query { oauthScopes { scope value } }', {
      cookies: user.cookies,
    });
    const scopes = result.body.data?.oauthScopes;
    expect(scopes, result.text).toEqual(
      expect.arrayContaining([
        { scope: 'ISSUE__READ', value: read },
        { scope: 'ISSUE__WRITE', value: 'issue:write' },
        { scope: 'ISSUE_HISTORY__READ', value: 'issue-history:read' },
        { scope: 'PROJECT_HISTORY__READ', value: 'project-history:read' },
        { scope: 'PROJECT__READ', value: 'project:read' },
        { scope: 'OFFLINE_ACCESS', value: 'offline_access' },
      ]),
    );
    expect(scopes).not.toContainEqual(
      expect.objectContaining({ value: expect.stringMatching(/:manage$/) }),
    );
  });

  it('advertises CIMD and rejects dynamic registration', async () => {
    const owner = await createAuthenticatedUser('OAuth discovery');
    await request(ctx.baseUrl)
      .get('/.well-known/oauth-protected-resource')
      .expect(404);
    const metadataPath = '/.well-known/oauth-protected-resource/mcp';
    const metadata = await request(ctx.baseUrl).get(metadataPath).expect(200);
    expect(metadata.body.resource).toBe('http://127.0.0.1/mcp');
    await request(ctx.baseUrl).head(metadataPath).expect(200);
    const issuer = await request(ctx.baseUrl)
      .get('/.well-known/oauth-authorization-server/api/auth')
      .expect(200);
    expect(metadata.body.authorization_servers).toEqual([issuer.body.issuer]);
    expect(metadata.body.scopes_supported).toContain(read);
    expect(metadata.body.scopes_supported).not.toContain('offline_access');
    await request(ctx.baseUrl)
      .get('/api/auth/token')
      .set('Cookie', toCookieHeader(owner.cookies))
      .expect(404);
    expect(issuer.body.client_id_metadata_document_supported).toBe(true);
    expect(issuer.body.registration_endpoint).toBeUndefined();
    await request(ctx.baseUrl)
      .post('/api/auth/oauth2/register')
      .send({})
      .expect(404);
  });

  it('requires a resource for GET and form POST and honors session age', async () => {
    const owner = await createAuthenticatedUser('OAuth client');
    const { authorization } = await prepareWorkspaceOAuthClient(ctx);
    const endpoint = '/api/auth/oauth2/authorize';
    const cookie = toCookieHeader(owner.cookies);
    const missing = { ...authorization, resource: undefined };
    for (const start of [
      request(ctx.baseUrl).get(endpoint).query(missing),
      request(ctx.baseUrl).post(endpoint).type('form').send(missing),
    ]) {
      const result = await start.set('Cookie', cookie).expect(400);
      expect(result.body.error).toBe('invalid_target');
    }
    const fresh = await request(ctx.baseUrl)
      .post(endpoint)
      .set('Cookie', cookie)
      .set('Accept', 'text/html')
      .type('form')
      .send({ ...authorization, max_age: 600 });
    const redirect = new URL(fresh.headers.location);
    expect(redirect.pathname).toBe('/oauth/consent');
    expect(redirect.searchParams.has('prompt')).toBe(false);
    expect(redirect.searchParams.has('max_age')).toBe(false);

    await ctx.migrationOrm.em.execute(
      "update session set created_at = now() - interval '1 hour' where user_id = ?",
      [owner.user.id],
    );
    const stale = await request(ctx.baseUrl)
      .get(endpoint)
      .set('Cookie', cookie)
      .set('Accept', 'text/html')
      .query({ ...authorization, max_age: 600 });
    expect(new URL(stale.headers.location).searchParams.get('prompt')).toBe(
      'login',
    );
  });

  it('binds PKCE, consent and refresh to one live membership', async () => {
    const owner = await createAuthenticatedUser('OAuth owner');
    const workspace = await createWorkspace(owner, 'OAuth');
    const cookie = toCookieHeader(owner.cookies);

    const em = ctx.migrationOrm.em;
    const {
      client_id,
      resource,
      redirect_uri,
      accessToken,
      refreshToken,
      startAuthorization,
    } = await createWorkspaceOAuthGrant(ctx, owner, workspace);
    const issuer = ctx.baseUrl + '/api/auth';
    const discovery = await request(ctx.baseUrl)
      .get('/.well-known/oauth-authorization-server/api/auth')
      .expect(200);
    expect(discovery.body.issuer).toBe(issuer);
    const jwksUri = ctx.baseUrl + '/.well-known/jwks.json';
    expect(discovery.body.jwks_uri).toBe(jwksUri);
    const localDiscovery = await request(ctx.baseUrl)
      .get('/api/auth/.well-known/oauth-authorization-server')
      .expect(200);
    expect(localDiscovery.body.jwks_uri).toBe(jwksUri);
    await request(ctx.baseUrl).get('/api/auth/jwks').expect(404);
    const appKeys = await request(ctx.baseUrl)
      .get(new URL(jwksUri).pathname)
      .expect(200);
    const keys = createLocalJWKSet(appKeys.body);
    const verification = { issuer, audience: resource, typ: 'at+jwt' };
    const { payload: claims } = await jwtVerify(
      accessToken,
      keys,
      verification,
    );
    const [member] = await em.execute<{ id: string }[]>(
      'select id from workspace_member where user_id=? and workspace_id=?',
      [owner.user.id, workspace.id],
    );
    expect(claims).toMatchObject({
      sub: owner.user.id,
      member_id: member.id,
      aud: resource,
      client_id,
      azp: client_id,
    });
    const bearer = 'Bearer ' + accessToken;
    // An owner session must not widen the read-only MCP grant.
    const list = await listTools()
      .set('Cookie', cookie)
      .set('Authorization', bearer)
      .expect(200);
    expect(list.text).toContain('"name":"count_issues"');
    expect(list.text).not.toContain('create_issue');
    await listTools()
      .set('Cookie', cookie)
      .set('Authorization', bearer + 'invalid')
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
    const refreshedToken = String(refresh.body.access_token);
    const rotated = await jwtVerify(refreshedToken, keys, verification);
    expect(rotated.payload.member_id).toBe(member.id);
    await listTools()
      .set('Authorization', 'Bearer ' + refreshedToken)
      .expect(200);
    // Reconnect with the same client and workspace but withdraw offline access.
    const reconnect = await startAuthorization();
    await request(ctx.baseUrl)
      .post('/api/auth/oauth2/consent')
      .set('Cookie', cookie)
      .set('Origin', 'http://127.0.0.1')
      .set('x-workspace', crypto.randomUUID())
      .send({ oauth_query: reconnect, accept: true, scope: read })
      .expect(403);
    const narrowed = await request(ctx.baseUrl)
      .post('/api/auth/oauth2/consent')
      .set('Cookie', cookie)
      .set('Origin', 'http://127.0.0.1')
      .set('x-workspace', workspace.id)
      .send({
        oauth_query: reconnect,
        accept: true,
        scope: read,
      });
    expect(narrowed.body.url ?? narrowed.text).toContain(redirect_uri);
    expect(refresh.body).toHaveProperty('refresh_token');
    const revoked = await request(ctx.baseUrl)
      .post('/api/auth/oauth2/token')
      .type('form')
      .send({
        grant_type: 'refresh_token',
        client_id,
        resource,
        scope: read,
        refresh_token: refresh.body.refresh_token,
      });
    expect(revoked.body).not.toHaveProperty('access_token');
    expect(revoked.body).not.toHaveProperty('refresh_token');
    expect(revoked.status).toBe(400);
    await listTools().set('Authorization', bearer).expect(200);
    await em.execute(
      'update oauth_client set disabled=true where client_id=?',
      [client_id],
    );
    await listTools().set('Authorization', bearer).expect(403);
    await em.execute(
      'update oauth_client set disabled=false where client_id=?',
      [client_id],
    );
    await listTools().set('Authorization', bearer).expect(200);
    await em.execute(
      "update workspace_member set status='DISABLED' where id=?",
      [member.id],
    );
    await listTools().set('Authorization', bearer).expect(403);
    await em.execute("update workspace_member set status='ACTIVE' where id=?", [
      member.id,
    ]);
    await em.execute('delete from oauth_consent where client_id=?', [
      client_id,
    ]);
    await listTools().set('Authorization', bearer).expect(403);
  });
});
