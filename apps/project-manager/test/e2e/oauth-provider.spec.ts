import { createHash } from 'node:crypto';

import { authorize, getCurrentAccessCredential } from '@nest-boot/auth';
import { JobAuthService } from '@nest-boot/auth/queue';
import { RequestContext } from '@nest-boot/request-context';
import { UnauthorizedException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import request from 'supertest';

import { Issue } from '@/app/issue/entities/issue.entity.js';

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

  it('restores only live OAuth credentials in a queue context', async () => {
    const owner = await createAuthenticatedUser('OAuth worker');
    const workspace = await createWorkspace(owner, 'OAuth worker');
    const { client_id } = await createWorkspaceOAuthGrant(
      ctx,
      owner,
      workspace,
    );
    const em = ctx.migrationOrm.em;
    const [token] = await em.execute<{ id: string; reference_id: string }[]>(
      'select id,reference_id from oauth_access_token where client_id=?',
      [client_id],
    );
    const worker = await ctx.startWorker(['bulk']);
    const restore = (action: string, workspaceId = workspace.id) => {
      const context = new RequestContext({
        type: 'queue',
        moduleRef: worker.get(ModuleRef),
      });
      return RequestContext.run(async () => {
        await worker.get(JobAuthService).restore({
          'auth-user-id': owner.user.id,
          'auth-workspace-id': workspaceId,
          'auth-workspace-member-id': token.reference_id,
          'auth-oauth-access-token-id': token.id,
        });
        authorize(action, Issue);
        return getCurrentAccessCredential();
      }, context);
    };
    await expect(restore('read')).resolves.toMatchObject({
      accessTokenId: token.id,
      permissions: ['issue:read'],
    });
    await expect(restore('update')).rejects.toThrow();
    await expect(restore('read', crypto.randomUUID())).rejects.toThrow(
      UnauthorizedException,
    );
    await em.execute(
      "update oauth_access_token set expires_at=now() - interval '1 minute' where id=?",
      [token.id],
    );
    await expect(restore('read')).rejects.toThrow(UnauthorizedException);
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
    expect(discovery.body).not.toHaveProperty('jwks_uri');
    expect(accessToken.startsWith('oat_')).toBe(true);
    expect(refreshToken?.startsWith('ort_')).toBe(true);
    const digest = (token: string) =>
      createHash('sha256').update(token.slice(4)).digest('base64url');
    const [member] = await em.execute<{ id: string }[]>(
      'select id from workspace_member where user_id=? and workspace_id=?',
      [owner.user.id, workspace.id],
    );
    const [stored] = await em.execute(
      'select user_id, reference_id, resources, client_id from oauth_access_token where token=?',
      [digest(accessToken)],
    );
    expect(stored).toMatchObject({
      user_id: owner.user.id,
      reference_id: member.id,
      resources: [resource],
      client_id,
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
    expect(refreshedToken.startsWith('oat_')).toBe(true);
    expect(String(refresh.body.refresh_token).startsWith('ort_')).toBe(true);
    expect(refresh.body.refresh_token === refreshToken).toBe(false);
    await listTools()
      .set('Authorization', 'Bearer ' + refreshedToken)
      .expect(200);
    await em.execute(
      'update oauth_access_token set revoked=now() where token=?',
      [digest(refreshedToken)],
    );
    await listTools()
      .set('Cookie', cookie)
      .set('Authorization', 'Bearer ' + refreshedToken)
      .expect(401);
    await listTools()
      .set('Cookie', cookie)
      .set('Authorization', 'Bearer ' + String(refreshToken))
      .expect(401);
    await listTools()
      .set('Authorization', 'DPoP ' + accessToken)
      .expect(401);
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
