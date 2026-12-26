import {
  collectRawSetCookies,
  collectSetCookies,
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Authentication sessions and impersonation (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { signInWithEmail, createAuthenticatedUser, createUserApiKey } =
    createWorkspaceAuthHelpers(ctx);

  it('resolves User.sessions as application Session objects without exposing tokens', async () => {
    const administrator = await createAuthenticatedUser(
      'Session Administrator',
    );
    const target = await createAuthenticatedUser('Session Target');
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);
    const query = `query($id: ID!) { user(id: $id) { sessions(first: 100) { edges { node { __typename id current expiresAt ipAddress userAgent impersonatedById createdAt updatedAt } } } } }`;
    const listed = await gql(query, {
      cookies: administrator.cookies,
      variables: { id: target.user.id },
    });
    expectNoGraphQLErrors(listed);
    expect(listed.body.data.user.sessions.edges).toHaveLength(1);
    expect(listed.body.data.user.sessions.edges[0].node).toMatchObject({
      __typename: 'Session',
      current: false,
      impersonatedById: null,
    });
    const own = await gql(query, {
      cookies: administrator.cookies,
      variables: { id: administrator.user.id },
    });
    expectNoGraphQLErrors(own);
    expect(own.body.data.user.sessions.edges[0].node.current).toBe(true);
    const denied = await gql(
      'query { currentUser { sessions(first: 100) { edges { node { id } } } } }',
      {
        cookies: target.cookies,
      },
    );
    expectNoGraphQLErrors(denied);
    expect(denied.body.data.currentUser.sessions.edges).toHaveLength(1);
    const missingPageSize = await gql(
      'query { currentUser { sessions { edges { node { id } } } } }',
      { cookies: target.cookies },
    );
    expectGraphQLError(missingPageSize);
    expect(missingPageSize.body.errors[0].extensions.code).toBe(
      'BAD_USER_INPUT',
    );

    const credentials = await gql(
      'query { currentUser { sessions(first: 1) { edges { node { token } } } } }',
      {
        cookies: target.cookies,
      },
    );
    expectGraphQLError(credentials);
    expect(credentials.body.errors[0].extensions.code).toBe(
      'GRAPHQL_VALIDATION_FAILED',
    );
  });

  it('paginates users and own sessions with cursors, without returning expired or foreign sessions', async () => {
    const prefix = `Pagination${Date.now()}`;
    const owner = await createAuthenticatedUser(`${prefix} First`);
    const other = await createAuthenticatedUser(`${prefix} Second`);
    const admin = await createAuthenticatedUser('Connection Administrator');
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        admin.user.id,
      ]);
    const query = `query($after: String, $query: String) { users(first: 1, after: $after, query: $query) { edges { node { id } } pageInfo { hasNextPage endCursor } } }`;
    const first = await gql(query, {
      cookies: admin.cookies,
      variables: { query: prefix + '*' },
    });
    expectNoGraphQLErrors(first);
    expect(first.body.data.users.pageInfo.hasNextPage).toBe(true);
    const second = await gql(query, {
      cookies: admin.cookies,
      variables: {
        query: prefix + '*',
        after: first.body.data.users.pageInfo.endCursor,
      },
    });
    expectNoGraphQLErrors(second);
    expect(second.body.data.users.pageInfo.hasNextPage).toBe(false);
    expect(
      [
        first.body.data.users.edges[0].node.id,
        second.body.data.users.edges[0].node.id,
      ].sort(),
    ).toEqual([owner.user.id, other.user.id].sort());
    expectGraphQLError(await gql(query, { cookies: owner.cookies }));

    await signInWithEmail({ email: owner.email, password: owner.password });
    await ctx.migrationOrm.em
      .getConnection()
      .execute(
        `insert into session (id, token, user_id, expires_at) values (gen_random_uuid(), ?, ?, now() - interval '1 day')`,
        [`expired-${prefix}`, owner.user.id],
      );
    const sessions = `query($after: String) { currentUser { sessions(first: 1, after: $after) { edges { node { id current } } pageInfo { hasNextPage endCursor } } accounts(first: 20) { edges { node { id } } } } }`;
    const sessionFirst = await gql(sessions, { cookies: owner.cookies });
    expectNoGraphQLErrors(sessionFirst);
    const connection = sessionFirst.body.data.currentUser.sessions;
    expect(connection.pageInfo.hasNextPage).toBe(true);
    const sessionNext = await gql(sessions, {
      cookies: owner.cookies,
      variables: { after: connection.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(sessionNext);
    expect(
      sessionNext.body.data.currentUser.sessions.pageInfo.hasNextPage,
    ).toBe(false);
    expect(
      sessionNext.body.data.currentUser.sessions.edges[0].node.id,
    ).not.toBe(connection.edges[0].node.id);
    const secret = await gql(
      'query { currentUser { accounts(first: 20) { edges { node { password accessToken refreshToken idToken } } } } }',
      { cookies: owner.cookies },
    );
    expectGraphQLError(secret);
    expect(secret.body.errors[0].extensions.code).toBe(
      'GRAPHQL_VALIDATION_FAILED',
    );
  });

  it('paginates account bindings without exposing another user or accepting API keys', async () => {
    const owner = await createAuthenticatedUser('Account pagination owner');
    const other = await createAuthenticatedUser('Other account owner');
    const connection = ctx.migrationOrm.em.getConnection();
    for (const provider of ['test-a', 'test-b']) {
      await connection.execute(
        `insert into account (id, account_id, provider_id, user_id, access_token, refresh_token, id_token) values (gen_random_uuid(), ?, ?, ?, 'private-access', 'private-refresh', 'private-id')`,
        [provider, provider, owner.user.id],
      );
    }
    const query = `query($after: String, $before: String, $first: Int, $last: Int, $filter: AccountFilter) {
      currentUser { accounts(first: $first, last: $last, after: $after, before: $before, filter: $filter) {
        edges { node { id providerId } } pageInfo { hasNextPage endCursor startCursor }
      } }
    }`;
    const first = await gql(query, {
      cookies: owner.cookies,
      variables: { first: 2 },
    });
    expectNoGraphQLErrors(first);
    const page = first.body.data.currentUser.accounts;
    expect(page.edges).toHaveLength(2);
    expect(page.pageInfo.hasNextPage).toBe(true);
    const second = await gql(query, {
      cookies: owner.cookies,
      variables: { first: 2, after: page.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(second);
    const nextPage = second.body.data.currentUser.accounts;
    expect(nextPage.pageInfo.hasNextPage).toBe(false);
    expect(
      [...page.edges, ...nextPage.edges]
        .map(({ node }: { node: { providerId: string } }) => node.providerId)
        .sort(),
    ).toEqual(['credential', 'test-a', 'test-b']);
    const previous = await gql(query, {
      cookies: owner.cookies,
      variables: { last: 2, before: nextPage.pageInfo.startCursor },
    });
    expectNoGraphQLErrors(previous);
    expect(previous.body.data.currentUser.accounts.edges).toEqual(page.edges);
    await connection.execute(
      `insert into account (id, account_id, provider_id, user_id) values (gen_random_uuid(), 'foreign-only', 'foreign-only', ?)`,
      [other.user.id],
    );
    const filtered = await gql(query, {
      cookies: owner.cookies,
      variables: {
        first: 10,
        filter: { provider_id: { $eq: 'foreign-only' } },
      },
    });
    expectNoGraphQLErrors(filtered);
    expect(filtered.body.data.currentUser.accounts.edges).toHaveLength(0);
    const key = await createUserApiKey(owner, {
      name: 'No account access',
      permissions: [],
    });
    expectGraphQLError(
      await gql(query, { bearerToken: key.apiKey, variables: { first: 10 } }),
    );
    const anonymous = await gql(query, { variables: { first: 10 } });
    expectNoGraphQLErrors(anonymous);
    expect(anonymous.body.data.currentUser).toBeNull();
    expectGraphQLError(
      await gql(
        'query($id: ID!) { user(id: $id) { accounts(first: 10) { edges { node { id } } } } }',
        {
          cookies: owner.cookies,
          variables: { id: other.user.id },
        },
      ),
    );
  });

  it('starts and stops administrator impersonation with signed session cookies', async () => {
    const administrator = await createAuthenticatedUser(
      'Impersonation Administrator',
    );
    const target = await createAuthenticatedUser('Impersonation Target');
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        target.user.id,
      ]);

    const restrictedKey = await createUserApiKey(administrator, {
      name: 'Restricted impersonation key',
      permissions: ['ADMIN__USER__IMPERSONATE'],
    });
    const rejectedAdminImpersonation = await gql(
      /* GraphQL */ `
        mutation UserImpersonationStart($id: ID!) {
          userImpersonationStart(id: $id) {
            id
            accounts(first: 20) {
              edges {
                node {
                  id
                }
              }
            }
            sessions(first: 100) {
              edges {
                node {
                  id
                  current
                }
              }
            }
          }
        }
      `,
      {
        bearerToken: restrictedKey.apiKey,
        variables: { id: target.user.id },
      },
    );

    expectGraphQLError(rejectedAdminImpersonation);

    const started = await gql(
      /* GraphQL */ `
        mutation UserImpersonationStart($id: ID!) {
          userImpersonationStart(id: $id) {
            id
            accounts(first: 20) {
              edges {
                node {
                  id
                }
              }
            }
            sessions(first: 100) {
              edges {
                node {
                  id
                  current
                }
              }
            }
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: { id: target.user.id },
      },
    );
    const impersonationCookies = collectSetCookies(started);

    expectNoGraphQLErrors(started);
    expect(started.body.data.userImpersonationStart.id).toBe(target.user.id);
    expect(
      started.body.data.userImpersonationStart.accounts.edges,
    ).toHaveLength(1);
    expect(
      started.body.data.userImpersonationStart.sessions.edges.some(
        ({ node }: { node: { current: boolean } }) => node.current,
      ),
    ).toBe(true);
    expect(impersonationCookies).toEqual(
      expect.arrayContaining([
        expect.stringContaining('better-auth.session_token='),
      ]),
    );

    const impersonated = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
          currentSession {
            impersonatedById
          }
        }
      `,
      { cookies: impersonationCookies },
    );

    expectNoGraphQLErrors(impersonated);
    expect(impersonated.body.data).toEqual({
      currentUser: { id: target.user.id },
      currentSession: { impersonatedById: administrator.user.id },
    });

    const visibleImpersonator = await gql(
      'query { currentSession { impersonatedBy { id name email } } }',
      { cookies: impersonationCookies },
    );
    expectNoGraphQLErrors(visibleImpersonator);
    expect(visibleImpersonator.body.data.currentSession.impersonatedBy.id).toBe(
      administrator.user.id,
    );
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['user'] where id = ?`, [
        target.user.id,
      ]);
    const privateImpersonator = await gql(
      'query { currentSession { impersonatedBy { id name email } } }',
      { cookies: impersonationCookies },
    );
    expectGraphQLError(privateImpersonator);
    expect(
      privateImpersonator.body.data.currentSession.impersonatedBy,
    ).toBeNull();
    expect(privateImpersonator.body.errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );

    const stopped = await gql(
      /* GraphQL */ `
        mutation {
          userImpersonationStop {
            id
            accounts(first: 20) {
              edges {
                node {
                  id
                }
              }
            }
            sessions(first: 100) {
              edges {
                node {
                  id
                  current
                }
              }
            }
          }
        }
      `,
      { cookies: impersonationCookies },
    );
    const restoredCookies = collectSetCookies(stopped);

    expectNoGraphQLErrors(stopped);
    expect(stopped.body.data.userImpersonationStop.id).toBe(
      administrator.user.id,
    );
    expect(stopped.body.data.userImpersonationStop.accounts.edges).toHaveLength(
      1,
    );
    expect(
      stopped.body.data.userImpersonationStop.sessions.edges.some(
        ({ node }: { node: { current: boolean } }) => node.current,
      ),
    ).toBe(true);

    const restored = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
          currentSession {
            impersonatedById
          }
        }
      `,
      { cookies: restoredCookies },
    );
    expectNoGraphQLErrors(restored);
    expect(restored.body.data).toEqual({
      currentUser: { id: administrator.user.id },
      currentSession: { impersonatedById: null },
    });
    const expiredIdentity = await gql('query { currentUser { id } }', {
      cookies: impersonationCookies,
    });
    expectNoGraphQLErrors(expiredIdentity);
    expect(expiredIdentity.body.data.currentUser).toBeNull();
  });

  it('commits impersonation revocation before rejecting restoration of a banned administrator', async () => {
    const administrator = await createAuthenticatedUser('Banned Impersonator');
    const target = await createAuthenticatedUser('Restoration Target');
    const connection = ctx.migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [administrator.user.id],
    );
    const started = await gql(
      'mutation($id: ID!) { userImpersonationStart(id: $id) { id } }',
      {
        cookies: administrator.cookies,
        variables: { id: target.user.id },
      },
    );
    expectNoGraphQLErrors(started);
    const cookies = collectSetCookies(started);
    const readSessions = () =>
      connection.execute(
        'select id from session where impersonated_by_id = ?',
        [administrator.user.id],
      );
    expect(await readSessions()).toHaveLength(1);
    await connection.execute(
      'update "user" set banned = true, ban_expires_at = null where id = ?',
      [administrator.user.id],
    );
    const stopped = await gql(
      'mutation($name: String!) { userImpersonationStop { id } workspaceCreate(input: { name: $name, slug: "after-impersonation" }) { id } }',
      {
        cookies,
        variables: { name: `Revoked restoration ${target.user.id}` },
      },
    );
    expect(stopped.body.errors).toEqual([
      expect.objectContaining({
        message: 'Banned administrators cannot restore their session',
      }),
      expect.objectContaining({
        path: ['workspaceCreate'],
        extensions: expect.objectContaining({ code: 'UNAUTHORIZED' }),
      }),
    ]);
    expect(
      await connection.execute('select id from workspace where name = ?', [
        `Revoked restoration ${target.user.id}`,
      ]),
    ).toEqual([]);
    expect(await readSessions()).toEqual([]);
    const expiredIdentity = await gql('query { currentUser { id } }', {
      cookies,
    });
    expectNoGraphQLErrors(expiredIdentity);
    expect(expiredIdentity.body.data.currentUser).toBeNull();
    expectNoGraphQLErrors(
      await gql('query { currentUser { id } }', { cookies: target.cookies }),
    );
  });

  it('revokes administrator impersonation sessions without revoking the target user sessions', async () => {
    const administrator = await createAuthenticatedUser(
      'Revoked Administrator',
    );
    const target = await createAuthenticatedUser('Impersonated User');
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);

    const started = await gql(
      /* GraphQL */ `
        mutation UserImpersonationStart($id: ID!) {
          userImpersonationStart(id: $id) {
            id
          }
        }
      `,
      { cookies: administrator.cookies, variables: { id: target.user.id } },
    );
    expectNoGraphQLErrors(started);
    const impersonationCookies = collectSetCookies(started);

    const revoked = await gql(
      /* GraphQL */ `
        mutation UserSessionsRevoke($userId: ID!) {
          userSessionsRevoke(userId: $userId)
        }
      `,
      {
        cookies: administrator.cookies,
        variables: { userId: administrator.user.id },
      },
    );
    expectNoGraphQLErrors(revoked);
    expect(revoked.body.data.userSessionsRevoke).toBe(true);

    const restored = await gql(
      /* GraphQL */ `
        mutation {
          userImpersonationStop {
            id
          }
        }
      `,
      { cookies: impersonationCookies },
    );
    expect(restored.body.errors).toEqual([
      expect.objectContaining({
        extensions: expect.objectContaining({ code: 'UNAUTHORIZED' }),
      }),
    ]);
    expect(
      collectRawSetCookies(restored).some((cookie) =>
        /session_token=[^;]/.test(cookie),
      ),
    ).toBe(false);

    for (const cookies of [administrator.cookies, impersonationCookies]) {
      const rejected = await gql(
        /* GraphQL */ `
          query {
            currentUser {
              id
            }
          }
        `,
        { cookies },
      );
      expectNoGraphQLErrors(rejected);
      expect(rejected.body.data.currentUser).toBeNull();
    }

    const unaffected = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
        }
      `,
      { cookies: target.cookies },
    );
    expectNoGraphQLErrors(unaffected);
    expect(unaffected.body.data.currentUser.id).toBe(target.user.id);
    const sessions = await ctx.migrationOrm.em
      .getConnection()
      .execute(
        'select id from session where user_id = ? or impersonated_by_id = ?',
        [administrator.user.id, administrator.user.id],
      );
    expect(sessions).toEqual([]);
  });
});
