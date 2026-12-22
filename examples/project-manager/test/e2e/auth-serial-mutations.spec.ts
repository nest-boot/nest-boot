import {
  collectSetCookies,
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
  uniqueEmail,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Authentication serial mutations (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    createWorkspaceApiKey,
    createUserApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('uses the replacement password-change session in subsequent mutation fields', async () => {
    const administrator = await createAuthenticatedUser(
      'Rotation administrator',
    );
    const user = await createAuthenticatedUser('Password rotation user');
    const connection = ctx.migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [administrator.user.id],
    );
    const impersonated = await gql(
      'mutation($id: ID!) { userImpersonationStart(id: $id) { id } }',
      { cookies: administrator.cookies, variables: { id: user.user.id } },
    );
    expectNoGraphQLErrors(impersonated);
    const impersonatedCookies = collectSetCookies(impersonated);
    const oldSessions = await connection.execute<{ id: string }[]>(
      'select id from session where user_id = ?',
      [user.user.id],
    );
    expect(oldSessions).toHaveLength(2);
    const response = await gql(
      `mutation($input: CurrentUserPasswordChangeInput!) {
        currentUserPasswordChange(input: $input) { token }
        userImpersonationStop { id }
        workspaceCreate(input: { name: "Rotated identity workspace", slug: "rotated-identity-workspace" }) { id }
      }`,
      {
        cookies: impersonatedCookies,
        variables: {
          input: {
            currentPassword: user.password,
            newPassword: 'replacement-session-password',
            revokeOtherSessions: true,
          },
        },
      },
    );
    expectNoGraphQLErrors(response);
    const sessions = await connection.execute<{ id: string; token: string }[]>(
      'select id, token from session where user_id = ?',
      [user.user.id],
    );
    expect(sessions).toHaveLength(1);
    const [replacement] = sessions;
    expect(oldSessions.map(({ id }) => id)).not.toContain(replacement.id);
    expect(response.body.data.currentUserPasswordChange.token).toBe(
      replacement.token,
    );
    // The replacement is a normal session, not the revoked impersonation session.
    expect(response.body.data.userImpersonationStop).toBeNull();
    expect(
      await connection.execute(
        'select user_id from workspace_member where workspace_id = ?',
        [response.body.data.workspaceCreate.id],
      ),
    ).toEqual([{ user_id: user.user.id }]);
    const current = await gql('query { currentSession { id current } }', {
      cookies: collectSetCookies(response),
    });
    expectNoGraphQLErrors(current);
    expect(current.body.data.currentSession).toEqual({
      id: replacement.id,
      current: true,
    });
    for (const cookies of [user.cookies, impersonatedCookies]) {
      expectGraphQLError(
        await gql('query { currentSession { id } }', { cookies }),
      );
    }
  });

  it.each([
    'delete',
    'ban',
    'revoke-one',
    'revoke-all',
    'admin-delete',
    'admin-revoke-one',
    'admin-revoke-all',
  ] as const)(
    'clears the original request identity after self %s',
    async (action) => {
      const user = await createAuthenticatedUser('Revoked administrator');
      const connection = ctx.migrationOrm.em.getConnection();
      await connection.execute(
        `update "user" set roles = array['admin'] where id = ?`,
        [user.user.id],
      );
      const [session] = await connection.execute<{ id: string }[]>(
        'select id from session where user_id = ?',
        [user.user.id],
      );
      const operation = {
        delete: 'currentUserDelete { success }',
        ban: `userBan(id: "${user.user.id}") { id }`,
        'revoke-one': `currentUserSessionRevoke(id: "${session.id}")`,
        'revoke-all': 'currentUserSessionsRevoke',
        'admin-delete': `userDelete(id: "${user.user.id}") { id }`,
        'admin-revoke-one': `sessionRevoke(userId: "${user.user.id}", id: "${session.id}")`,
        'admin-revoke-all': `userSessionsRevoke(userId: "${user.user.id}")`,
      }[action];
      const email = uniqueEmail('Must not be created');
      const response = await gql(
        `mutation($email: String!) {
        first: ${operation}
        second: userCreate(input: { name: "Denied", email: $email, password: "long-enough-password" }) { id }
      }`,
        { cookies: user.cookies, variables: { email } },
      );
      expectGraphQLError(response);
      expect(
        await connection.execute('select id from session where id = ?', [
          session.id,
        ]),
      ).toEqual([]);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ['second'],
            extensions: expect.objectContaining({ code: 'UNAUTHORIZED' }),
          }),
        ]),
      );
      expect(
        await connection.execute('select id from "user" where email = ?', [
          email,
        ]),
      ).toEqual([]);
    },
  );

  it.each(['user', 'workspace'] as const)(
    'revokes stale authorization after changing the authenticating %s key',
    async (scope) => {
      for (const action of ['permissions', 'revoke'] as const) {
        const owner = await createAuthenticatedUser('Key authorization owner');
        const workspace = await createWorkspace(
          owner,
          'Retained key workspace',
        );
        const input = {
          name: 'Active key',
          permissions: [
            scope === 'user'
              ? 'USER_API_KEY__WRITE'
              : 'WORKSPACE_API_KEY__WRITE',
            'WORKSPACE__DELETE',
          ],
        };
        const key =
          scope === 'user'
            ? await createUserApiKey(owner, input)
            : await createWorkspaceApiKey(owner, workspace.id, input);
        const resource = scope === 'user' ? 'userApiKey' : 'workspaceApiKey';
        const first =
          action === 'revoke'
            ? `${resource}Revoke(id: $keyId)`
            : `${resource}Update(id: $keyId, input: { permissions: [${input.permissions[0]}] })`;
        const response = await gql(
          `mutation ($keyId: ID!, $id: ID!) { first: ${first} { id } workspaceDelete(id: $id) { id } }`,
          {
            bearerToken: key.apiKey,
            workspaceId: workspace.id,
            variables: { keyId: key.entity.id, id: workspace.id },
          },
        );
        expectGraphQLError(response);
        expect(response.body.errors[0].path).toEqual(['workspaceDelete']);
        expect(response.body.errors[0].extensions.code).toBe(
          action === 'permissions' ? 'FORBIDDEN' : 'UNAUTHORIZED',
        );
        expect(
          await ctx.migrationOrm.em.execute(
            'select id from workspace where id = ?',
            [workspace.id],
          ),
        ).toEqual([{ id: workspace.id }]);
        const table = 'api_key';
        const rows = await ctx.migrationOrm.em.execute(
          `select revoked_at, permissions, last_used_at, last_modified_at from ${table} where id = ?`,
          [key.entity.id],
        );
        expect(rows[0].last_modified_at).not.toBeNull();
        if (action === 'revoke') {
          expect(rows[0].revoked_at).not.toBeNull();
          expect(rows[0].last_used_at).not.toBeNull();
        } else {
          expect(rows[0].permissions).toEqual([
            scope === 'user' ? 'user-api-key:write' : 'workspace-api-key:write',
          ]);
        }
      }
    },
  );

  it.each(['impersonate', 'user-sign-in', 'workspace-sign-in'] as const)(
    'records the original API key after %s replaces its identity',
    async (operation) => {
      const owner = await createAuthenticatedUser('Original key owner');
      const target = await createAuthenticatedUser('Replacement identity');
      const connection = ctx.migrationOrm.em.getConnection();
      await connection.execute(
        `update "user" set roles = array['admin'] where id = ?`,
        [owner.user.id],
      );
      const workspace = await createWorkspace(owner, 'Usage scope');
      const memberKey = operation === 'workspace-sign-in';
      const key = memberKey
        ? await createWorkspaceApiKey(owner, workspace.id, {
            name: 'Switch key',
            permissions: [],
          })
        : await createUserApiKey(owner, {
            name: 'Switch key',
            permissions: ['ADMIN__USER__IMPERSONATE'],
          });
      const table = 'api_key';
      expect(
        await connection.execute(
          `select last_used_at from ${table} where id = ?`,
          [key.entity.id],
        ),
      ).toEqual([{ last_used_at: null }]);
      const response = await gql(
        operation === 'impersonate'
          ? 'mutation($id: ID!) { userImpersonationStart(id: $id) { id } }'
          : 'mutation($input: AuthSignInInput!) { authSignIn(input: $input) { user { id } } }',
        {
          bearerToken: key.apiKey,
          workspaceId: memberKey ? workspace.id : undefined,
          variables:
            operation === 'impersonate'
              ? { id: target.user.id }
              : { input: { email: target.email, password: target.password } },
        },
      );
      expectNoGraphQLErrors(response);
      expect(
        operation === 'impersonate'
          ? response.body.data.userImpersonationStart.id
          : response.body.data.authSignIn.user.id,
      ).toBe(target.user.id);
      const [stored] = await connection.execute<
        { last_used_at: Date | null }[]
      >(`select last_used_at from ${table} where id = ?`, [key.entity.id]);
      expect(stored.last_used_at).not.toBeNull();
      const current = await gql(
        'query { currentUser { id } selectedWorkspace { id } }',
        { cookies: collectSetCookies(response) },
      );
      expectNoGraphQLErrors(current);
      expect(current.body.data).toEqual({
        currentUser: { id: target.user.id },
        selectedWorkspace: null,
      });
    },
  );

  it('records the last API-key use when its owner bans itself', async () => {
    const user = await createAuthenticatedUser('Self-banning key owner');
    const connection = ctx.migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [user.user.id],
    );
    const key = await createUserApiKey(user, {
      name: 'Ban key',
      permissions: ['ADMIN__USER__BAN'],
    });
    expect(
      await connection.execute(
        'select last_used_at from api_key where id = ?',
        [key.entity.id],
      ),
    ).toEqual([{ last_used_at: null }]);
    const response = await gql(
      'mutation($id: ID!) { userBan(id: $id) { id } }',
      {
        bearerToken: key.apiKey,
        variables: { id: user.user.id },
      },
    );
    expectNoGraphQLErrors(response);
    const [stored] = await connection.execute<{ last_used_at: Date | null }[]>(
      'select last_used_at from api_key where id = ?',
      [key.entity.id],
    );
    expect(stored.last_used_at).not.toBeNull();
    expect(
      await connection.execute('select id from session where user_id = ?', [
        user.user.id,
      ]),
    ).toEqual([]);
    const rejected = await gql('query { currentUser { id } }', {
      bearerToken: key.apiKey,
    });
    expect(rejected.status).toBe(401);
    expect(rejected.body.message).toBe('Invalid API key');
    expect(
      await connection.execute(
        'select last_used_at from api_key where id = ?',
        [key.entity.id],
      ),
    ).toEqual([stored]);
  });

  it('clears authentication after signing out before the next mutation', async () => {
    const owner = await createAuthenticatedUser('Signing out owner');
    const response = await gql(
      'mutation { authSignOut workspaceCreate(input: { name: "Must not exist", slug: "must-not-exist" }) { id } }',
      { cookies: owner.cookies },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['workspaceCreate']);
    expect(response.body.errors[0].extensions.code).toBe('UNAUTHORIZED');
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from session where user_id = ?',
        [owner.user.id],
      ),
    ).toEqual([]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from workspace where name = ?',
        ['Must not exist'],
      ),
    ).toEqual([]);
  });

  it('uses the refreshed profile in a subsequent workspace creation', async () => {
    const owner = await createAuthenticatedUser('Original profile');
    const response = await gql(
      'mutation { currentUserUpdate(input: { name: "Updated profile" }) workspaceCreate(input: { name: "Updated member profile", slug: "updated-member-profile" }) { id } }',
      { cookies: owner.cookies },
    );
    expectNoGraphQLErrors(response);
    expect(
      await ctx.migrationOrm.em.execute(
        'select name from workspace_member where user_id = ? and workspace_id = ?',
        [owner.user.id, response.body.data.workspaceCreate.id],
      ),
    ).toEqual([{ name: 'Updated profile' }]);
  });

  it('rejects disabling the current member without changing their profile or workspace access', async () => {
    const owner = await createAuthenticatedUser('Active member');
    const workspace = await createWorkspace(owner, 'Retained workspace');
    const [member] = await ctx.migrationOrm.em.execute<
      { id: string; name: string }[]
    >(
      'select id, name from workspace_member where user_id = ? and workspace_id = ?',
      [owner.user.id, workspace.id],
    );
    const options = {
      cookies: owner.cookies,
      workspaceId: workspace.id,
    };
    const response = await gql(
      'mutation ($id: ID!) { workspaceMemberUpdate(id: $id, input: { status: DISABLED, name: "Must not change" }) { id } }',
      {
        ...options,
        variables: { id: member.id },
      },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['workspaceMemberUpdate']);
    expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(
      await ctx.migrationOrm.em.execute(
        'select name, status from workspace_member where id = ?',
        [member.id],
      ),
    ).toEqual([{ name: member.name, status: 'ACTIVE' }]);

    const current = await gql(
      'query { selectedWorkspace { id } currentWorkspaceMember { id name status } }',
      options,
    );
    expectNoGraphQLErrors(current);
    expect(current.body.data).toEqual({
      selectedWorkspace: { id: workspace.id },
      currentWorkspaceMember: { ...member, status: 'ACTIVE' },
    });
  });

  it.each(['roles', 'permissions'] as const)(
    'refreshes workspace authorization after changing own %s between serial mutations',
    async (field) => {
      const owner = await createAuthenticatedUser('Demoting member');
      const workspace = await createWorkspace(owner, 'Demotion workspace');
      const [member] = await ctx.migrationOrm.em.execute<{ id: string }[]>(
        'select id from workspace_member where user_id = ? and workspace_id = ?',
        [owner.user.id, workspace.id],
      );
      if (field === 'permissions') {
        await ctx.migrationOrm.em.execute(
          `update workspace_member set roles = array['member'], permissions = array['workspace-member:set-permissions', 'workspace:delete'] where id = ?`,
          [member.id],
        );
      }
      const first =
        field === 'roles'
          ? 'workspaceMemberRolesSet(id: $memberId, input: { roles: [MEMBER] })'
          : 'workspaceMemberPermissionsSet(id: $memberId, input: { permissions: [] })';
      const response = await gql(
        `mutation ($memberId: ID!, $id: ID!) { first: ${first} { id } workspaceDelete(id: $id) { id } }`,
        {
          cookies: owner.cookies,
          workspaceId: workspace.id,
          variables: { memberId: member.id, id: workspace.id },
        },
      );
      expectGraphQLError(response);
      expect(response.body.errors[0].path).toEqual(['workspaceDelete']);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(
        await ctx.migrationOrm.em.execute(
          'select id from workspace where id = ?',
          [workspace.id],
        ),
      ).toEqual([{ id: workspace.id }]);
      const [updated] = await ctx.migrationOrm.em.execute(
        'select roles, permissions, status from workspace_member where id = ?',
        [member.id],
      );
      expect(updated[field]).toEqual(field === 'roles' ? ['member'] : []);
    },
  );

  it.each(['roles', 'permissions'] as const)(
    'refreshes user authorization after changing own %s between serial mutations',
    async (field) => {
      const user = await createAuthenticatedUser('Demoting administrator');
      await ctx.migrationOrm.em.execute(
        field === 'roles'
          ? `update "user" set roles = array['admin'] where id = ?`
          : `update "user" set permissions = array['admin.user:set-permissions'] where id = ?`,
        [user.user.id],
      );
      const first =
        field === 'roles'
          ? 'userRolesSet(id: $id, input: { roles: [USER] })'
          : 'userPermissionsSet(id: $id, input: { permissions: [] })';
      const response = await gql(
        `mutation ($id: ID!) { first: ${first} { id } second: userPermissionsSet(id: $id, input: { permissions: [] }) { id } }`,
        { cookies: user.cookies, variables: { id: user.user.id } },
      );
      expectGraphQLError(response);
      expect(response.body.errors[0].path).toEqual(['second']);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      const [updated] = await ctx.migrationOrm.em.execute(
        'select roles, permissions from "user" where id = ?',
        [user.user.id],
      );
      expect(updated[field]).toEqual(field === 'roles' ? ['user'] : []);
    },
  );
});
