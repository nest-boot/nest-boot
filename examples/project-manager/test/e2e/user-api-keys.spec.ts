import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
  type GraphQLRequestOptions,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('User API keys (e2e)', () => {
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

  it('authenticates user API keys and intersects them with live membership', async () => {
    const user = await createAuthenticatedUser('User API Owner');
    const outsider = await createAuthenticatedUser('User API Outsider');
    const workspace = await createWorkspace(user, 'User API Workspace');
    const outsiderWorkspace = await createWorkspace(
      outsider,
      'Outsider Workspace',
    );
    const rejectedEscalatedKey = await gql(
      /* GraphQL */ `
        mutation UserApiKeyCreate($input: UserApiKeyCreateInput!) {
          userApiKeyCreate(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: user.cookies,
        variables: {
          input: {
            name: 'Escalated personal key',
            permissions: ['ADMIN__USER__READ'],
          },
        },
      },
    );

    expectGraphQLError(rejectedEscalatedKey);

    const createdKey = await createUserApiKey(user, {
      name: 'Personal automation',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
        'WORKSPACE_MEMBER__WRITE',
      ],
    });

    const authenticated = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
          selectedWorkspace {
            id
          }
          currentWorkspaceMember {
            id
          }
          currentSession {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(authenticated);
    expect(authenticated.body.data.currentUser.id).toBe(user.user.id);
    expect(authenticated.body.data.selectedWorkspace.id).toBe(workspace.id);
    expect(authenticated.body.data.currentWorkspaceMember.id).toEqual(
      expect.any(String),
    );
    expect(authenticated.body.data.currentSession).toBeNull();

    const rejectedCrossWorkspace = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
        }
      `,
      {
        bearerToken: createdKey.apiKey,
        workspaceId: outsiderWorkspace.id,
      },
    );

    expectNoGraphQLErrors(rejectedCrossWorkspace);
    expect(rejectedCrossWorkspace.body.data.selectedWorkspace).toEqual({
      id: outsiderWorkspace.id,
    });

    const listed = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            apiKeys(first: 10) {
              edges {
                node {
                  id
                  name
                }
              }
            }
          }
        }
      `,
      { cookies: user.cookies },
    );

    expectNoGraphQLErrors(listed);
    expect(listed.body.data.currentUser.apiKeys).toMatchObject({
      edges: [
        {
          node: {
            id: createdKey.entity.id,
            name: 'Personal automation',
          },
        },
      ],
    });
  });

  it('prevents user API keys from delegating permissions they do not have', async () => {
    const user = await createAuthenticatedUser('Delegated Key Owner');
    const authenticatingKey = await createUserApiKey(user, {
      name: 'Restricted delegator',
      permissions: ['USER_API_KEY__WRITE', 'WORKSPACE__UPDATE'],
    });
    const targetKey = await createUserApiKey(user, {
      name: 'Delegation target',
      permissions: ['WORKSPACE__UPDATE'],
    });

    const rejectedCreate = await gql(
      /* GraphQL */ `
        mutation UserApiKeyCreate($input: UserApiKeyCreateInput!) {
          userApiKeyCreate(input: $input) {
            apiKey
          }
        }
      `,
      {
        bearerToken: authenticatingKey.apiKey,
        variables: {
          input: {
            name: 'Escalated delegated key',
            permissions: ['WORKSPACE__DELETE'],
          },
        },
      },
    );
    expectGraphQLError(rejectedCreate);

    const rejectedUpdate = await gql(
      /* GraphQL */ `
        mutation UserApiKeyUpdate($id: ID!, $input: UserApiKeyUpdateInput!) {
          userApiKeyUpdate(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        bearerToken: authenticatingKey.apiKey,
        variables: {
          id: targetKey.entity.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        },
      },
    );
    expectGraphQLError(rejectedUpdate);

    const allowedCreate = await gql(
      /* GraphQL */ `
        mutation UserApiKeyCreate($input: UserApiKeyCreateInput!) {
          userApiKeyCreate(input: $input) {
            entity {
              permissions
            }
          }
        }
      `,
      {
        bearerToken: authenticatingKey.apiKey,
        variables: {
          input: {
            name: 'Bounded delegated key',
            permissions: ['WORKSPACE__UPDATE'],
          },
        },
      },
    );

    expectNoGraphQLErrors(allowedCreate);
    expect(allowedCreate.body.data.userApiKeyCreate.entity.permissions).toEqual(
      ['WORKSPACE__UPDATE'],
    );
  });

  it.each(['user', 'workspace'] as const)(
    'limits %s API-key management to explicitly granted actions and bounded credentials',
    async (scope) => {
      const user = await createAuthenticatedUser(`${scope} key manager`);
      const workspace = await createWorkspace(
        user,
        `${scope} managed workspace`,
      );
      const createKey = (permissions: string[]) =>
        scope === 'user'
          ? createUserApiKey(user, { name: 'Managed key', permissions })
          : createWorkspaceApiKey(user, workspace.id, {
              name: 'Managed key',
              permissions,
            });
      const management = [
        ...(scope === 'workspace' ? ['WORKSPACE__READ'] : []),
        scope === 'user' ? 'USER_API_KEY__READ' : 'WORKSPACE_API_KEY__READ',
        scope === 'user' ? 'USER_API_KEY__WRITE' : 'WORKSPACE_API_KEY__WRITE',
      ];
      const manager = await createKey([...management, 'WORKSPACE__UPDATE']);
      const broader = await createKey([...management, 'WORKSPACE__DELETE']);
      const empty = await createKey([]);
      const narrow = await createKey(['WORKSPACE__UPDATE']);
      const names =
        scope === 'user'
          ? {
              parent: 'currentUser',
              create: 'userApiKeyCreate',
              update: 'userApiKeyUpdate',
              revoke: 'userApiKeyRevoke',
            }
          : {
              parent: 'selectedWorkspace',
              create: 'workspaceApiKeyCreate',
              update: 'workspaceApiKeyUpdate',
              revoke: 'workspaceApiKeyRevoke',
            };
      const queries = {
        read: `query($id: ID!) { owner: ${names.parent} { result: apiKey(id: $id) { id permissions revokedAt lastModifiedAt createdBy { id } lastModifiedBy { id } revokedBy { id } } } }`,
        list:
          scope === 'user'
            ? `query { owner: currentUser { result: apiKeys(first: 100) { edges { node { id } } } } }`
            : `query { result: workspaceApiKeys(first: 100) { edges { node { id } } } }`,
        create: `mutation($input: ${scope === 'user' ? 'User' : 'Workspace'}ApiKeyCreateInput!) { result: ${names.create}(input: $input) { entity { id permissions } } }`,
        update: `mutation($id: ID!, $input: ${scope === 'user' ? 'User' : 'Workspace'}ApiKeyUpdateInput!) { result: ${names.update}(id: $id, input: $input) { id permissions name } }`,
        revoke: `mutation($id: ID!) { result: ${names.revoke}(id: $id) { id revokedAt } }`,
      };
      const memberId = (
        await ctx.migrationOrm.em.execute<{ id: string }[]>(
          'select id from workspace_member where workspace_id = ? and user_id = ?',
          [workspace.id, user.user.id],
        )
      )[0].id;
      const call = (
        operation: keyof typeof queries,
        bearerToken: string,
        variables: Record<string, unknown> = {},
      ) =>
        gql(queries[operation], {
          bearerToken,
          workspaceId: workspace.id,
          variables:
            scope === 'workspace' && operation === 'create'
              ? {
                  ...variables,
                  input: { ...(variables.input as object), memberId },
                }
              : variables,
        });
      const expectForbidden = (result: Awaited<ReturnType<typeof gql>>) => {
        expectGraphQLError(result);
        expect(result.body.errors[0].extensions.code).toBe('FORBIDDEN');
      };

      for (const key of [narrow]) {
        expectForbidden(await call('list', key.apiKey));
        expectForbidden(
          await call('read', key.apiKey, { id: broader.entity.id }),
        );
        expectForbidden(
          await call('create', key.apiKey, {
            input: { name: 'Denied', permissions: [] },
          }),
        );
        expectForbidden(
          await call('update', key.apiKey, {
            id: empty.entity.id,
            input: { name: 'Denied' },
          }),
        );
        expectForbidden(
          await call('revoke', key.apiKey, { id: broader.entity.id }),
        );
      }
      const inheritedList = await call('list', empty.apiKey);
      expectNoGraphQLErrors(inheritedList);
      expect(
        (scope === 'user'
          ? inheritedList.body.data.owner.result
          : inheritedList.body.data.result
        ).edges,
      ).toHaveLength(4);
      for (const operation of ['read', 'update', 'revoke'] as const) {
        const result = await call(operation, manager.apiKey, {
          id: empty.entity.id,
          input: { name: 'Denied' },
        });
        if (operation === 'read') {
          expectNoGraphQLErrors(result);
          expect(result.body.data.owner.result).toBeNull();
        } else {
          expectForbidden(result);
        }
      }
      const listed = await call('list', manager.apiKey);
      expectNoGraphQLErrors(listed);
      expect(
        (scope === 'user'
          ? listed.body.data.owner.result
          : listed.body.data.result
        ).edges,
      ).toHaveLength(2);
      expect(
        (scope === 'user'
          ? listed.body.data.owner.result
          : listed.body.data.result
        ).edges
          .map((edge: { node: { id: string } }) => edge.node.id)
          .sort(),
      ).toEqual([manager.entity.id, narrow.entity.id].sort());

      const hiddenKey = await call('read', manager.apiKey, {
        id: broader.entity.id,
      });
      expectNoGraphQLErrors(hiddenKey);
      expect(hiddenKey.body.data.owner.result).toBeNull();
      expectForbidden(
        await call('update', manager.apiKey, {
          id: broader.entity.id,
          input: { permissions: [] },
        }),
      );
      expectForbidden(
        await call('revoke', manager.apiKey, { id: broader.entity.id }),
      );
      expectForbidden(
        await call('create', manager.apiKey, {
          input: { name: 'Escalated', permissions: ['WORKSPACE__DELETE'] },
        }),
      );
      expectForbidden(
        await call('update', manager.apiKey, {
          id: narrow.entity.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        }),
      );

      const delegated = await call('create', manager.apiKey, {
        input: { name: 'Delegated', permissions: ['WORKSPACE__UPDATE'] },
      });
      expectNoGraphQLErrors(delegated);
      const id = delegated.body.data.result.entity.id as string;
      const expectedActorId = scope === 'user' ? user.user.id : memberId;
      const visibleKey = await call('read', manager.apiKey, { id });
      expectNoGraphQLErrors(visibleKey);
      expect(visibleKey.body.data.owner.result).toMatchObject({
        id,
        permissions: ['WORKSPACE__UPDATE'],
        revokedAt: null,
        lastModifiedAt: expect.any(String),
        createdBy: { id: expectedActorId },
        lastModifiedBy: { id: expectedActorId },
        revokedBy: null,
      });
      const renamed = await call('update', manager.apiKey, {
        id,
        input: { name: 'Renamed' },
      });
      expectNoGraphQLErrors(renamed);
      expect(renamed.body.data.result.name).toBe('Renamed');
      expectNoGraphQLErrors(await call('revoke', manager.apiKey, { id }));
      const editAfterRevoke = await call('update', manager.apiKey, {
        id,
        input: { name: 'AfterRevoke' },
      });
      expectGraphQLError(editAfterRevoke);
      expect(editAfterRevoke.body.errors[0].message).toBe('API key is revoked');

      const otherUser = await createAuthenticatedUser(`${scope} other owner`);
      const otherWorkspace = await createWorkspace(
        otherUser,
        `${scope} other workspace`,
      );
      const otherKey =
        scope === 'user'
          ? await createUserApiKey(otherUser, {
              name: 'Other key',
              permissions: [],
            })
          : await createWorkspaceApiKey(otherUser, otherWorkspace.id, {
              name: 'Other key',
              permissions: [],
            });
      const foreignKey = await call('read', manager.apiKey, {
        id: otherKey.entity.id,
      });
      expectNoGraphQLErrors(foreignKey);
      expect(foreignKey.body.data.owner.result).toBeNull();
      const hiddenRevocation = await call('revoke', manager.apiKey, {
        id: otherKey.entity.id,
      });
      expectGraphQLError(hiddenRevocation);
      expect(hiddenRevocation.body.errors[0].extensions.code).toBe('NOT_FOUND');

      // A browser session still manages every key owned by this user/workspace and reads audit actors.
      const sessionRead = await gql(queries.read, {
        cookies: user.cookies,
        workspaceId: workspace.id,
        variables: { id },
      });
      expectNoGraphQLErrors(sessionRead);
      expect(sessionRead.body.data.owner.result).toMatchObject({
        id,
        revokedAt: expect.any(String),
        lastModifiedAt: expect.any(String),
        createdBy: { id: expectedActorId },
        lastModifiedBy: { id: expectedActorId },
        revokedBy: { id: expectedActorId },
      });

      const sessionList = await gql(queries.list, {
        cookies: user.cookies,
        workspaceId: workspace.id,
      });
      expectNoGraphQLErrors(sessionList);
      expect(
        (scope === 'user'
          ? sessionList.body.data.owner.result
          : sessionList.body.data.result
        ).edges,
      ).toHaveLength(5);
    },
  );

  it('prevents duplicate credentials across owner kinds with a global database constraint', async () => {
    const user = await createAuthenticatedUser('Ambiguous Key Owner');
    const workspace = await createWorkspace(user, 'Ambiguous Keys');
    const personal = await createUserApiKey(user, {
      name: 'Personal',
      permissions: [],
    });
    const shared = await createWorkspaceApiKey(user, workspace.id, {
      name: 'Workspace',
      permissions: [],
    });
    await expect(
      ctx.migrationOrm.em
        .getConnection()
        .execute(
          'update api_key set key = (select key from api_key where id = ?) where id = ?',
          [personal.entity.id, shared.entity.id],
        ),
    ).rejects.toThrow(/unique/i);
    const response = await gql('query { currentUser { id } }', {
      bearerToken: personal.apiKey,
    });
    expectNoGraphQLErrors(response);
    expect(response.body.data.currentUser.id).toBe(user.user.id);
  });

  it('validates user and workspace key prefixes through GraphQL and authenticates valid custom prefixes', async () => {
    const owner = await createAuthenticatedUser('Prefix Owner');
    const workspace = await createWorkspace(owner, 'Prefix Workspace');
    for (const prefix of [
      '1a',
      'ABC',
      'aB',
      '-sk',
      '_sk',
      'a\n',
      'a\u0000',
      'é',
      'a😀',
      'a'.repeat(33),
    ]) {
      for (const mutation of ['workspaceApiKeyCreate', 'userApiKeyCreate']) {
        const response = await gql(
          `mutation ($input: ${mutation === 'userApiKeyCreate' ? 'User' : 'Workspace'}ApiKeyCreateInput!) { ${mutation}(input: $input) { apiKey } }`,
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: { input: { name: 'Invalid prefix', prefix } },
          },
        );
        expectGraphQLError(response);
        expect(response.body.errors[0].extensions.code).not.toBe(
          'GRAPHQL_VALIDATION_FAILED',
        );
      }
    }
    const connection = ctx.migrationOrm.em.getConnection();
    expect(
      await connection.execute(
        "select id from api_key where name = 'Invalid prefix'",
      ),
    ).toEqual([]);
    const memberKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Custom workspace prefix',
      prefix: 'abc123-',
      permissions: ['WORKSPACE__READ'],
    });
    const personalKey = await createUserApiKey(owner, {
      name: 'Custom user prefix',
      prefix: 'a',
      permissions: [],
    });
    expectNoGraphQLErrors(
      await gql('query { selectedWorkspace { id } }', {
        bearerToken: memberKey.apiKey,
      }),
    );
    const personal = await gql('query { currentUser { id } }', {
      bearerToken: personalKey.apiKey,
    });
    expectNoGraphQLErrors(personal);
    expect(personal.body.data.currentUser.id).toBe(owner.user.id);
  });

  it.each(['session', 'user-api-key'] as const)(
    'rechecks revoked permissions and disabled membership for an existing %s',
    async (authentication) => {
      const owner = await createAuthenticatedUser('Revocation Owner');
      const user = await createAuthenticatedUser('Revocation WorkspaceMember');
      const workspace = await createWorkspace(owner, 'Revocation Workspace');
      const member = await addWorkspaceMember(owner, workspace.id, user.email);
      await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
        'WORKSPACE__UPDATE',
      ]);
      const identity: GraphQLRequestOptions =
        authentication === 'session'
          ? { cookies: user.cookies }
          : {
              bearerToken: (
                await createUserApiKey(user, {
                  name: 'Revocable personal key',
                  permissions: ['WORKSPACE__UPDATE'],
                })
              ).apiKey,
            };
      const rename = (name: string) =>
        gql(
          'mutation ($workspaceId: ID!, $input: WorkspaceUpdateInput!) { workspaceUpdate(id: $workspaceId, input: $input) { id } }',
          {
            ...identity,
            workspaceId: workspace.id,
            variables: { input: { name } },
          },
        );
      const allowed = await rename('Allowed before revocation');
      expectNoGraphQLErrors(allowed);
      expect(allowed.body.data.workspaceUpdate).toEqual({ id: workspace.id });
      expect(
        await ctx.migrationOrm.em.execute(
          'select name from workspace where id = ?',
          [workspace.id],
        ),
      ).toEqual([{ name: 'Allowed before revocation' }]);

      await setWorkspaceMemberPermissions(owner, workspace.id, member.id, []);
      const revoked = await rename('Denied after revocation');
      expectGraphQLError(revoked);
      expect(revoked.body.data).toBeNull();
      expect(revoked.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        }),
      ]);

      await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
        'WORKSPACE__UPDATE',
      ]);
      expectNoGraphQLErrors(await rename('Allowed after regrant'));
      const disabled = await gql(
        'mutation ($id: ID!, $input: WorkspaceMemberUpdateInput!) { workspaceMemberUpdate(id: $id, input: $input) { id } }',
        {
          cookies: owner.cookies,
          workspaceId: workspace.id,
          variables: { id: member.id, input: { status: 'DISABLED' } },
        },
      );
      expectNoGraphQLErrors(disabled);
      const rejected = await rename('Denied after membership disabled');
      expectGraphQLError(rejected);
      expect(rejected.body.data).toBeNull();
      expect(rejected.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        }),
      ]);
      const profile = await gql('query { currentUser { id } }', identity);
      expectNoGraphQLErrors(profile);
      expect(profile.body.data.currentUser.id).toBe(user.user.id);
      expect(
        await ctx.migrationOrm.em
          .getConnection()
          .execute('select name from workspace where id = ?', [workspace.id]),
      ).toEqual([{ name: 'Allowed after regrant' }]);
    },
    20_000,
  );
});
