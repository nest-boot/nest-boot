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
  const read = 'project-management:read';
  const query = () =>
    request(ctx.baseUrl)
      .post('/api/graphql')
      .send({ query: 'query { __typename }' });

  it('pairs the configured GraphQL scopes with their OAuth values', async () => {
    const user = await createAuthenticatedUser('OAuth scopes');
    const result = await ctx.gql('query { oauthScopes { scope value } }', {
      cookies: user.cookies,
    });
    expect(result.body.data?.oauthScopes, result.text).toEqual([
      { scope: 'PROJECT_MANAGEMENT__READ', value: read },
      { scope: 'PROJECT_MANAGEMENT__WRITE', value: 'project-management:write' },
      { scope: 'OFFLINE_ACCESS', value: 'offline_access' },
    ]);
  });

  it('advertises CIMD and rejects dynamic registration', async () => {
    const owner = await createAuthenticatedUser('OAuth discovery');
    const metadataPath = '/.well-known/oauth-protected-resource';
    const challenge = await request(ctx.baseUrl).post('/api/mcp').expect(401);
    expect(challenge.headers['www-authenticate']).toContain(
      'resource_metadata="http://127.0.0.1' + metadataPath + '"',
    );
    const metadata = await request(ctx.baseUrl).get(metadataPath).expect(200);
    expect(metadata.body.resource).toBe('http://127.0.0.1');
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

  it('lets readers manage their private views without granting sharing rights', async () => {
    const owner = await createAuthenticatedUser('View owner');
    const workspace = await createWorkspace(owner, 'Saved views');
    const { accessToken } = await createWorkspaceOAuthGrant(
      ctx,
      owner,
      workspace,
      read,
    );
    const created = await ctx.gql(
      'mutation { createWorkspaceCustomView(input: { resourceType: PROJECT, name: "Mine", definition: {} }) { id shared } }',
      { bearerToken: accessToken },
    );
    expect(
      created.body.data?.createWorkspaceCustomView.shared,
      created.text,
    ).toBe(false);
    const id = created.body.data.createWorkspaceCustomView.id;
    const reader = { bearerToken: accessToken, variables: { id } };
    const updated = await ctx.gql(
      'mutation($id: ID!) { updateWorkspaceCustomView(input: { id: $id, name: "Updated" }) { name } }',
      reader,
    );
    expect(updated.body.data?.updateWorkspaceCustomView.name).toBe('Updated');
    const denied = await ctx.gql(
      'mutation($id: ID!) { updateWorkspaceCustomView(input: { id: $id, shared: true }) { shared } }',
      reader,
    );
    expect(denied.body.errors?.[0]?.extensions.code, denied.text).toBe(
      'FORBIDDEN',
    );
    const deleted = await ctx.gql(
      'mutation($id: ID!) { deleteWorkspaceCustomView(id: $id) }',
      reader,
    );
    expect(deleted.body.data?.deleteWorkspaceCustomView).toBe(id);
  });

  it('binds PKCE, consent and refresh to one live membership', async () => {
    const owner = await createAuthenticatedUser('OAuth owner');
    const workspace = await createWorkspace(owner, 'OAuth');
    const foreign = await createWorkspace(owner, 'Foreign workspace');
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
    const createProject =
      'mutation { createProject(input: { name: "OAuth project" }) { id } }';
    const created = await ctx.gql(createProject, {
      cookies: owner.cookies,
      workspaceId: workspace.id,
    });
    const id = created.body.data.createProject.id;
    const delegated = { bearerToken: accessToken, workspaceId: foreign.id };
    const project = await ctx.gql(
      'query($id: ID!) { project(id: $id) { id } }',
      {
        ...delegated,
        variables: { id },
      },
    );
    expect(project.body.data?.project, project.text).toEqual({ id });
    // A simultaneous owner session must not widen the delegated permissions.
    const write = await ctx.gql(createProject, {
      ...delegated,
      cookies: owner.cookies,
    });
    expect(write.body.errors?.[0]?.extensions.code, write.text).toBe(
      'FORBIDDEN',
    );
    const sessions = await ctx.gql(
      'query { currentUser { sessions { edges { node { id } } } } }',
      delegated,
    );
    expect(sessions.body.errors?.[0]?.extensions.code, sessions.text).toBe(
      'FORBIDDEN',
    );
    await request(ctx.baseUrl)
      .post('/api/graphql')
      .set('Cookie', cookie)
      .set('Authorization', bearer + 'invalid')
      .send({ query: createProject })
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
    await query()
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
    await query().set('Authorization', bearer).expect(200);
    await em.execute(
      'update oauth_client set disabled=true where client_id=?',
      [client_id],
    );
    await query().set('Authorization', bearer).expect(403);
    await em.execute(
      'update oauth_client set disabled=false where client_id=?',
      [client_id],
    );
    await query().set('Authorization', bearer).expect(200);
    await em.execute(
      "update workspace_member set status='DISABLED' where id=?",
      [member.id],
    );
    await query().set('Authorization', bearer).expect(403);
    await em.execute("update workspace_member set status='ACTIVE' where id=?", [
      member.id,
    ]);
    await em.execute('delete from oauth_consent where client_id=?', [
      client_id,
    ]);
    await query().set('Authorization', bearer).expect(403);
  });
});
