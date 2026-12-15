import { createLocalJWKSet, jwtVerify } from 'jose';
import request from 'supertest';

import {
  createPostgresE2eContext,
  toCookieHeader,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';
import { createWorkspaceOAuthGrant } from '../workspace-oauth.fixture.js';

describe('Workspace OAuth provider', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);
  const read = 'project-management:read';
  const query = () =>
    request(ctx.baseUrl)
      .post('/api/graphql')
      .send({ query: 'query { __typename }' });

  it('advertises CIMD and rejects dynamic registration', async () => {
    const owner = await createAuthenticatedUser('OAuth discovery');
    const root = await request(ctx.baseUrl)
      .get('/.well-known/oauth-protected-resource')
      .expect(200);

    const resource = new URL(root.body.resource);
    expect(resource.origin).toBe(ctx.baseUrl);
    const metadataPath =
      '/.well-known/oauth-protected-resource' + resource.pathname;
    const metadata = await request(ctx.baseUrl).get(metadataPath).expect(200);
    expect(root.body).toEqual(metadata.body);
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
    expect(claims).not.toHaveProperty('workspace_id');
    expect(
      await em.execute('select id from oauth_access_token where client_id=?', [
        client_id,
      ]),
    ).toHaveLength(0);
    const bearer = 'Bearer ' + accessToken;
    // The same grant authenticates REST and GraphQL without a per-route opt-in.
    await request(ctx.baseUrl)
      .post('/api/agent/chat')
      .set('Authorization', bearer)
      .send({})
      .expect(400);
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
