import { createHash, randomBytes } from 'node:crypto';

import request from 'supertest';

import {
  type PostgresE2eContext,
  toCookieHeader,
} from './postgres-server.fixture.js';
import type {
  AuthenticatedUser,
  WorkspaceFixture,
} from './workspace-auth.fixture.js';

/**
 * Registers a public PKCE client and prepares its authorization request.
 * @param ctx - Running example server and test database.
 * @param resourcePath - Public path of the resource under test.
 * @returns Request parameters and the verifier used for token exchange.
 */
export async function prepareWorkspaceOAuthClient(
  ctx: PostgresE2eContext,
  resourcePath = '',
) {
  const {
    body: { resource },
  } = await request(ctx.baseUrl)
    .get('/.well-known/oauth-protected-resource' + resourcePath)
    .expect(200);
  const client_id = crypto.randomUUID();
  const redirect_uri = 'http://127.0.0.1:9876/callback';
  const em = ctx.migrationOrm.em;
  await em.execute(
    `insert into oauth_client (id,client_id,name,redirect_uris,token_endpoint_auth_method,application_type,grant_types,response_types,require_pkce)
      values(gen_random_uuid(),?,'Example',array[?],'none','native',array['authorization_code','refresh_token'],array['code'],true)`,
    [client_id, redirect_uri],
  );
  await em.execute(
    'insert into oauth_client_resource (id,client_id,resource_id) values(gen_random_uuid(),?,?)',
    [client_id, resource],
  );
  const code_verifier = randomBytes(48).toString('base64url');
  const authorization = {
    client_id,
    resource,
    redirect_uri,
    scope: 'project-management:read project-management:write offline_access',
    state: 'abc',
    response_type: 'code',
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256')
      .update(code_verifier)
      .digest('base64url'),
  };
  return { authorization, code_verifier };
}

/**
 * Issues an OAuth grant to a pre-registered public client using PKCE and workspace consent.
 * @param ctx - Running example server and test database.
 * @param owner - Signed-in user who approves the request.
 * @param workspace - Workspace selected for the grant.
 * @param scope - Scopes selected on the consent page.
 * @param resourcePath - Public path of the resource under test.
 * @returns The issued tokens and client details for renewal and consent checks.
 */
export async function createWorkspaceOAuthGrant(
  ctx: PostgresE2eContext,
  owner: AuthenticatedUser,
  workspace: WorkspaceFixture,
  scope = 'project-management:read offline_access',
  resourcePath = '',
) {
  const { authorization, code_verifier } = await prepareWorkspaceOAuthClient(
    ctx,
    resourcePath,
  );
  const { client_id, resource, redirect_uri } = authorization;
  const cookie = toCookieHeader(owner.cookies);
  const startAuthorization = async () => {
    const start = await request(ctx.baseUrl)
      .get('/api/auth/oauth2/authorize')
      .set('Cookie', cookie)
      .set('Accept', 'text/html')
      .query(authorization);
    expect(start.headers.location ?? start.text).toContain('/oauth/consent?');
    return new URL(start.headers.location).search.slice(1);
  };
  const oauth_query = await startAuthorization();
  const consent = await request(ctx.baseUrl)
    .post('/api/auth/oauth2/consent')
    .set('Cookie', cookie)
    .set('Origin', 'http://127.0.0.1')
    .set('x-workspace', workspace.id)
    .send({ oauth_query, accept: true, scope });
  expect(consent.body.url ?? consent.text).toContain(redirect_uri);
  const code = new URL(consent.body.url).searchParams.get('code');
  const token = await request(ctx.baseUrl)
    .post('/api/auth/oauth2/token')
    .type('form')
    .send({
      grant_type: 'authorization_code',
      client_id,
      resource,
      redirect_uri,
      code,
      code_verifier,
    });
  expect(token.body, token.text).toHaveProperty('access_token');

  return {
    client_id,
    resource,
    redirect_uri,
    accessToken: String(token.body.access_token),
    refreshToken: token.body.refresh_token as string | undefined,
    startAuthorization,
  };
}
