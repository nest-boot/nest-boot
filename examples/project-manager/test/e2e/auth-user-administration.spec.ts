import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
  uniqueEmail,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Authentication user administration (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    setWorkspaceMemberPermissions,
    createWorkspaceApiKey,
    createUserApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('lists API-key grants using the current issuer and credential ceilings', async () => {
    const owner = await createAuthenticatedUser('Key Catalog Owner');
    const issuer = await createAuthenticatedUser('Key Catalog Issuer');
    const workspace = await createWorkspace(owner, 'Key Catalog Workspace');
    const member = await addWorkspaceMember(owner, workspace.id, issuer.email);
    await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
      'WORKSPACE__UPDATE',
    ]);

    const query = `query {
      userApiKeyPermissions { permission grantable }
      workspaceApiKeyPermissions { permission grantable }
    }`;
    const result = await gql(query, {
      cookies: issuer.cookies,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(result);
    expect(
      result.body.data.workspaceApiKeyPermissions.filter(
        (option: { grantable: boolean }) => option.grantable,
      ),
    ).toEqual(
      [
        'WORKSPACE__READ',
        'WORKSPACE__UPDATE',
        'WORKSPACE_MEMBER__READ',
        'ISSUE__READ',
        'ISSUE_LABEL__READ',
        'PROJECT__READ',
        'PROJECT_LABEL__READ',
        'ISSUE_COMMENT__READ',
        'PROJECT_COMMENT__READ',
        'AGENT_SKILL__READ',
        'WORKSPACE_FILE__READ',
        'ISSUE_HISTORY__READ',
        'ISSUE_STATUS__READ',
        'CYCLE__READ',
        'PROJECT_HISTORY__READ',
        'PROJECT_STATUS__READ',
        'ISSUE__WRITE',
        'ISSUE_LABEL__WRITE',
        'PROJECT__WRITE',
        'PROJECT_LABEL__WRITE',
        'ISSUE_COMMENT__WRITE',
        'PROJECT_COMMENT__WRITE',
        'AGENT_SKILL__WRITE',
        'WORKSPACE_FILE__WRITE',
      ].map((permission) => ({ permission, grantable: true })),
    );
    expect(result.body.data.workspaceApiKeyPermissions).toContainEqual({
      permission: 'WORKSPACE_MEMBER__INVITE',
      grantable: false,
    });
    expect(result.body.data.userApiKeyPermissions).toContainEqual({
      permission: 'USER_API_KEY__WRITE',
      grantable: true,
    });
    expect(result.body.data.userApiKeyPermissions).toContainEqual({
      permission: 'ADMIN__USER__DELETE',
      grantable: false,
    });

    const key = await createUserApiKey(issuer, {
      name: 'Catalog-only key',
      permissions: ['WORKSPACE__UPDATE'],
    });
    const keyResult = await gql(query, {
      bearerToken: key.apiKey,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(keyResult);
    for (const options of Object.values<
      { permission: string; grantable: boolean }[]
    >(keyResult.body.data)) {
      expect(options.filter((option) => option.grantable)).toEqual([
        { permission: 'WORKSPACE__UPDATE', grantable: true },
      ]);
    }
  });

  it('lists configured user roles and assigns them through GraphQL', async () => {
    const administrator = await createAuthenticatedUser('Role Administrator');
    const target = await createAuthenticatedUser('Role Target');
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);

    const catalog = await gql(
      /* GraphQL */ `
        query UserRoleCatalog {
          userRoles {
            role
            grantable
          }
          userPermissions {
            permission
            grantable
          }
        }
      `,
      { cookies: administrator.cookies },
    );

    expectNoGraphQLErrors(catalog);
    expect(catalog.body.data.userRoles).toEqual(
      expect.arrayContaining([
        { role: 'ADMIN', grantable: true },
        { role: 'USER', grantable: true },
      ]),
    );
    expect(catalog.body.data.userPermissions).toContainEqual({
      permission: 'ADMIN__USER__SET_ROLES',
      grantable: true,
    });

    await ctx.migrationOrm.em
      .getConnection()
      .execute(
        `update "user" set roles = array['user'], permissions = array['admin.user:set-roles', 'admin.user:set-permissions'] where id = ?`,
        [administrator.user.id],
      );
    const limitedCatalog = await gql(
      `query { userRoles { role grantable } userPermissions { permission grantable } }`,
      { cookies: administrator.cookies },
    );
    expectNoGraphQLErrors(limitedCatalog);
    expect(limitedCatalog.body.data.userRoles).toEqual(
      expect.arrayContaining([
        { role: 'ADMIN', grantable: false },
        { role: 'USER', grantable: true },
      ]),
    );
    expect(limitedCatalog.body.data.userPermissions).toContainEqual({
      permission: 'ADMIN__USER__DELETE',
      grantable: false,
    });
    await ctx.migrationOrm.em
      .getConnection()
      .execute(
        `update "user" set roles = array['admin'], permissions = '{}' where id = ?`,
        [administrator.user.id],
      );

    const assigned = await gql(
      /* GraphQL */ `
        mutation UserRolesSet($id: ID!, $input: UserRolesSetInput!) {
          userRolesSet(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          id: target.user.id,
          input: { roles: ['ADMIN'] },
        },
      },
    );

    expectNoGraphQLErrors(assigned);
    expect(assigned.body.data.userRolesSet).toEqual({
      id: target.user.id,
    });
    expect(
      await ctx.migrationOrm.em
        .getConnection()
        .execute('select roles from "user" where id = ?', [target.user.id]),
    ).toEqual([{ roles: ['admin'] }]);
  });

  it('returns ID-only payloads for administrative user writes and rejects relation selections before persistence', async () => {
    const administrator = await createAuthenticatedUser(
      'Payload Administrator',
    );
    const connection = ctx.migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [administrator.user.id],
    );
    const email = uniqueEmail('admin-payload');
    const create = (selection: string) =>
      gql(
        `mutation($input: UserCreateInput!) { userCreate(input: $input) { ${selection} } }`,
        {
          cookies: administrator.cookies,
          variables: {
            input: {
              email,
              name: 'Created',
              password: 'correct-horse-battery-staple',
            },
          },
        },
      );
    const rejected = await create(
      'accounts(first: 1) { edges { node { id } } }',
    );
    expect(rejected.body.errors[0].message).toContain(
      'Cannot query field "accounts"',
    );
    expect(
      await connection.execute('select id from "user" where email = ?', [
        email,
      ]),
    ).toEqual([]);
    const created = await create('id');
    expectNoGraphQLErrors(created);
    const id = created.body.data.userCreate.id as string;
    expect(created.body.data.userCreate).toEqual({ id: expect.any(String) });
    const readUser = () =>
      connection.execute(
        'select name, roles, permissions, banned from "user" where id = ?',
        [id],
      );
    for (const [operation, inputType, input, expected] of [
      [
        'userUpdate',
        'UserUpdateInput!',
        { name: 'Updated' },
        { name: 'Updated' },
      ],
      [
        'userRolesSet',
        'UserRolesSetInput!',
        { roles: ['USER'] },
        { roles: ['user'] },
      ],
      [
        'userPermissionsSet',
        'UserPermissionsSetInput!',
        { permissions: ['ADMIN__USER__READ'] },
        { permissions: ['admin.user:read'] },
      ],
      ['userBan', 'UserBanInput', { reason: 'Test ban' }, { banned: true }],
      ['userUnban', null, null, { banned: false }],
    ] as const) {
      const mutate = (selection: string) =>
        gql(
          `mutation($id: ID!${inputType ? `, $input: ${inputType}` : ''}) { ${operation}(id: $id${inputType ? ', input: $input' : ''}) { ${selection} } }`,
          {
            cookies: administrator.cookies,
            variables: { id, ...(inputType ? { input } : {}) },
          },
        );
      const before = await readUser();
      const invalid = await mutate(
        'accounts(first: 1) { edges { node { id } } }',
      );
      expect(invalid.body.errors[0].message).toContain(
        'Cannot query field "accounts"',
      );
      expect(await readUser()).toEqual(before);
      const updated = await mutate('id');
      expectNoGraphQLErrors(updated);
      expect(updated.body.data[operation]).toEqual({ id });
      expect((await readUser())[0]).toMatchObject(expected);
    }
  });

  it.each(['session', 'apiKey'] as const)(
    'caps user grants for a restricted %s',
    async (authentication) => {
      const issuer = await createAuthenticatedUser('Restricted Grant Issuer');
      const permissions = [
        'admin.user:read',
        'admin.user:create',
        'admin.user:set-roles',
        'admin.user:set-permissions',
      ];
      const connection = ctx.migrationOrm.em.getConnection();
      await connection.execute(
        'update "user" set roles = ?, permissions = ? where id = ?',
        [
          authentication === 'apiKey' ? '{admin}' : '{}',
          `{${permissions.join(',')}}`,
          issuer.user.id,
        ],
      );
      const credentials =
        authentication === 'session'
          ? { cookies: issuer.cookies }
          : {
              bearerToken: (
                await createUserApiKey(issuer, {
                  name: 'Limited administration',
                  permissions: [
                    'ADMIN__USER__READ',
                    'ADMIN__USER__CREATE',
                    'ADMIN__USER__SET_ROLES',
                    'ADMIN__USER__SET_PERMISSIONS',
                  ],
                })
              ).apiKey,
            };
      const grant = (grantedPermissions: string[]) =>
        gql(
          `mutation ($id: ID!, $input: UserPermissionsSetInput!) {
      userPermissionsSet(id: $id, input: $input) { id }
    }`,
          {
            ...credentials,
            variables: {
              id: issuer.user.id,
              input: { permissions: grantedPermissions },
            },
          },
        );
      for (const [permission, enumName] of [
        ['admin.user:delete', 'ADMIN__USER__DELETE'],
        ['admin.user:impersonate-admin', 'ADMIN__USER__IMPERSONATE_ADMIN'],
      ]) {
        const denied = await grant([enumName]);
        expect(denied.body.errors).toEqual([
          expect.objectContaining({
            message: `User permissions exceed issuer permissions: ${permission}`,
          }),
        ]);
      }
      const rolesDenied = await gql(
        `mutation ($id: ID!, $input: UserRolesSetInput!) {
      userRolesSet(id: $id, input: $input) { id }
    }`,
        {
          ...credentials,
          variables: { id: issuer.user.id, input: { roles: ['ADMIN'] } },
        },
      );
      expect(rolesDenied.body.errors[0].message).toContain(
        'User permissions exceed issuer permissions',
      );
      const email = uniqueEmail('Denied Grant');
      const createDenied = await gql(
        `mutation ($input: UserCreateInput!) { userCreate(input: $input) { id } }`,
        {
          ...credentials,
          variables: {
            input: {
              name: 'Denied Grant',
              email,
              password: issuer.password,
              roles: ['ADMIN'],
            },
          },
        },
      );
      expect(createDenied.body.errors[0].message).toContain(
        'User permissions exceed issuer permissions',
      );
      expect(
        await connection.execute('select id from "user" where email = ?', [
          email,
        ]),
      ).toEqual([]);
      const [unchanged] = await connection.execute(
        'select roles, permissions from "user" where id = ?',
        [issuer.user.id],
      );
      expect(unchanged).toEqual({
        roles: authentication === 'apiKey' ? ['admin'] : [],
        permissions,
      });
      expectNoGraphQLErrors(await grant(['ADMIN__USER__READ']));
    },
  );

  it.each(['self', 'administrator'] as const)(
    'preserves ownerless workspaces and cascades owned API-key deletion through %s deletion',
    async (mode) => {
      const administrator = await createAuthenticatedUser(
        'Deletion Administrator',
      );
      const target = await createAuthenticatedUser('Deletion Target');
      await ctx.migrationOrm.em
        .getConnection()
        .execute(`update "user" set roles = array['admin'] where id = ?`, [
          administrator.user.id,
        ]);

      const workspace = await createWorkspace(target, 'Deletion Workspace');
      const personalKey = await createUserApiKey(target, {
        name: 'Deletion target key',
        permissions: ['WORKSPACE__UPDATE'],
      });

      const connection = ctx.migrationOrm.em.getConnection();
      await connection.execute(
        "insert into workspace_member (id, workspace_id, user_id, name, roles) values (?, ?, ?, ?, array['member'])",
        [uuidv7(), workspace.id, administrator.user.id, 'Retained member'],
      );
      const deletedKey = await createWorkspaceApiKey(target, workspace.id, {
        name: 'Deleted user member key',
        permissions: [],
      });
      const retainedKey = await createWorkspaceApiKey(target, workspace.id, {
        memberId: null,
        name: 'Retained service account key',
        permissions: ['WORKSPACE_SERVICE_ACCOUNT__READ'],
      });
      const deleted = await gql(
        mode === 'self'
          ? /* GraphQL */ `
              mutation {
                currentUserDelete {
                  success
                }
              }
            `
          : /* GraphQL */ `
              mutation UserDelete($id: ID!) {
                userDelete(id: $id) {
                  __typename
                  id
                }
              }
            `,
        {
          cookies: mode === 'self' ? target.cookies : administrator.cookies,
          variables: { id: target.user.id },
        },
      );
      expectNoGraphQLErrors(deleted);
      if (mode === 'self') {
        expect(deleted.body.data.currentUserDelete.success).toBe(true);
      } else {
        expect(deleted.body.data.userDelete).toEqual({
          __typename: 'UserDeletePayload',
          id: target.user.id,
        });
      }
      const [retained] = await connection.execute(
        'select name from workspace where id = ?',
        [workspace.id],
      );
      expect(retained).toEqual({
        name: 'Deletion Workspace',
      });
      expect(
        await connection.execute(
          `select user_id::text, roles from workspace_member where workspace_id = ? and type = 'USER'`,
          [workspace.id],
        ),
      ).toEqual([{ user_id: administrator.user.id, roles: ['member'] }]);
      expect(
        await connection.execute(
          "select k.id from api_key k join workspace_member m on m.id = k.member_id where k.kind = 'workspace_member' and m.workspace_id = ?",
          [workspace.id],
        ),
      ).toEqual([{ id: retainedKey.entity.id }]);
      expect(
        await connection.execute('select id from api_key where id = ?', [
          deletedKey.entity.id,
        ]),
      ).toEqual([]);

      const [counts] = await ctx.migrationOrm.em.getConnection().execute<
        {
          accounts: number;
          api_keys: number;
          members: number;
          sessions: number;
          users: number;
        }[]
      >(
        /* SQL */ `
        select
          (select count(*)::int from "user" where id = ?) as users,
          (select count(*)::int from account where user_id = ?) as accounts,
          (select count(*)::int from session where user_id = ?) as sessions,
          (select count(*)::int from api_key where kind = 'user' and user_id = ?) as api_keys,
          (select count(*)::int from workspace_member where user_id = ? and workspace_id = ?) as members
      `,
        [
          target.user.id,
          target.user.id,
          target.user.id,
          target.user.id,
          target.user.id,
          workspace.id,
        ],
      );
      expect(counts).toEqual({
        accounts: 0,
        api_keys: 0,
        members: 0,
        sessions: 0,
        users: 0,
      });
      for (const credential of [personalKey, deletedKey]) {
        const rejected = await gql('query { currentUser { id } }', {
          bearerToken: credential.apiKey,
          workspaceId: workspace.id,
        });
        expect(rejected.status).toBe(401);
      }
      expectNoGraphQLErrors(
        await gql('query { currentWorkspaceMember { id } }', {
          bearerToken: retainedKey.apiKey,
          workspaceId: workspace.id,
        }),
      );
    },
  );

  it('rejects permissions outside the configured owner catalogs', async () => {
    const administrator = await createAuthenticatedUser(
      'Permission Catalog Administrator',
    );
    const target = await createAuthenticatedUser('Permission Catalog Target');
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);

    const invalidUserPermission = await gql(
      /* GraphQL */ `
        mutation UserPermissionsSet(
          $id: ID!
          $input: UserPermissionsSetInput!
        ) {
          userPermissionsSet(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          id: target.user.id,
          input: { permissions: ['WORKSPACE__UPDATE'] },
        },
      },
    );
    expectGraphQLError(invalidUserPermission);

    const workspace = await createWorkspace(
      administrator,
      'Permission Catalog Workspace',
    );
    const currentWorkspaceMember = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        workspaceId: workspace.id,
      },
    );
    expectNoGraphQLErrors(currentWorkspaceMember);

    const invalidWorkspaceMemberPermission = await gql(
      /* GraphQL */ `
        mutation WorkspaceMemberPermissionsSet(
          $id: ID!
          $input: WorkspaceMemberPermissionsSetInput!
        ) {
          workspaceMemberPermissionsSet(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          id: currentWorkspaceMember.body.data.currentWorkspaceMember.id,
          input: { permissions: ['ADMIN__USER__READ'] },
        },
        workspaceId: workspace.id,
      },
    );
    expectGraphQLError(invalidWorkspaceMemberPermission);

    const invalidWorkspaceMemberKey = await gql(
      /* GraphQL */ `
        mutation WorkspaceApiKeyCreate($input: WorkspaceApiKeyCreateInput!) {
          workspaceApiKeyCreate(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          input: {
            name: 'Invalid workspace key',
            permissions: ['ADMIN__WORKSPACE__UPDATE'],
          },
        },
        workspaceId: workspace.id,
      },
    );
    expectGraphQLError(invalidWorkspaceMemberKey);

    const invalidUserKey = await gql(
      /* GraphQL */ `
        mutation UserApiKeyCreate($input: UserApiKeyCreateInput!) {
          userApiKeyCreate(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: target.cookies,
        variables: {
          input: {
            name: 'Invalid user key',
            permissions: ['UNKNOWN__EXECUTE'],
          },
        },
      },
    );
    expectGraphQLError(invalidUserKey);
  });
});
