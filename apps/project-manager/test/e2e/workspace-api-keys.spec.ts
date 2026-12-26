import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
  type GraphQLRequestOptions,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace API keys (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    setWorkspaceMemberRoles,
    setWorkspaceMemberPermissions,
    createWorkspaceApiKey,
    createUserApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it.each([false, true])(
    'cascades workspace-key deletion and rejects reuse after workspace deletion (following mutation: %s)',
    async (followingMutation) => {
      const owner = await createAuthenticatedUser('Deleting key owner');
      const workspace = await createWorkspace(owner, 'Key deletion cascade');
      const key = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Deletion key',
        permissions: ['WORKSPACE__DELETE'],
      });
      const connection = ctx.migrationOrm.em.getConnection();
      const readKey = () =>
        connection.execute<{ id: string }[]>(
          'select id from api_key where id = ?',
          [key.entity.id],
        );
      expect(await readKey()).toEqual([{ id: key.entity.id }]);
      const response = await gql(
        `mutation($id: ID!) { workspaceDelete(id: $id) { id } ${followingMutation ? 'userImpersonationStop { id }' : ''} }`,
        {
          bearerToken: key.apiKey,
          workspaceId: workspace.id,
          variables: { id: workspace.id },
        },
      );
      if (followingMutation) {
        expectGraphQLError(response);
        expect(response.body.errors[0].path).toEqual(['userImpersonationStop']);
        expect(response.body.errors[0].extensions.code).toBe('UNAUTHORIZED');
      } else {
        expectNoGraphQLErrors(response);
      }
      expect(await readKey()).toEqual([]);
      const rejected = await gql('query { selectedWorkspace { id } }', {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
      });
      expect(rejected.status).toBe(401);
      expect(rejected.body.message).toBe('Invalid API key');
      expect(await readKey()).toEqual([]);
    },
  );

  it('authenticates member API keys with their owning member identity', async () => {
    const owner = await createAuthenticatedUser('API Owner');
    const workspace = await createWorkspace(owner, 'Workspace API Key');
    const createdKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Runtime key',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
      ],
    });

    const byBearer = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(byBearer);
    expect(byBearer.body.data.selectedWorkspace).toEqual(workspace);
    expect(byBearer.body.data.currentWorkspaceMember).toEqual({
      id: createdKey.memberId,
    });

    const membersByBearer = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            members(first: 10) {
              edges {
                node {
                  id
                }
              }
            }
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(membersByBearer);
    expect(
      membersByBearer.body.data.selectedWorkspace.members.edges,
    ).not.toHaveLength(0);

    const apiKeyWithWorkspaceHeader = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(apiKeyWithWorkspaceHeader);
    expect(apiKeyWithWorkspaceHeader.body.data.selectedWorkspace).toEqual({
      id: workspace.id,
    });

    const apiKeyCurrentUser = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(apiKeyCurrentUser);
    expect(apiKeyCurrentUser.body.data.currentUser).toEqual({
      id: owner.user.id,
    });

    const serviceAccountKey = await createWorkspaceApiKey(owner, workspace.id, {
      memberId: null,
      name: 'Service runtime key',
      permissions: ['WORKSPACE__READ', 'WORKSPACE_SERVICE_ACCOUNT__READ'],
    });
    const serviceIdentity = await gql(
      'query { currentWorkspaceMember { id type } }',
      {
        bearerToken: serviceAccountKey.apiKey,
        workspaceId: workspace.id,
      },
    );
    expectNoGraphQLErrors(serviceIdentity);
    expect(serviceIdentity.body.data.currentWorkspaceMember).toEqual({
      id: serviceAccountKey.memberId,
      type: 'SERVICE_ACCOUNT',
    });
    const serviceCurrentUser = await gql('query { currentUser { id } }', {
      bearerToken: serviceAccountKey.apiKey,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(serviceCurrentUser);
    expect(serviceCurrentUser.body.data.currentUser).toBeNull();

    const sessionTakesPrecedence = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
        }
      `,
      {
        bearerToken: createdKey.apiKey,
        cookies: owner.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(sessionTakesPrecedence);
    expect(sessionTakesPrecedence.body.data.currentUser.id).toBe(owner.user.id);

    const touchedKey = await gql(
      /* GraphQL */ `
        query ApiKey($id: ID!) {
          selectedWorkspace {
            apiKey(id: $id) {
              id
              name
              lastUsedAt
              permissions
            }
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: createdKey.entity.id,
        },
      },
    );

    expectNoGraphQLErrors(touchedKey);
    expect(touchedKey.body.data.selectedWorkspace.apiKey).toMatchObject({
      id: createdKey.entity.id,
      name: 'Runtime key',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
      ],
    });
    expect(touchedKey.body.data.selectedWorkspace.apiKey.lastUsedAt).toEqual(
      expect.any(String),
    );

    const renamed = await gql(
      /* GraphQL */ `
        mutation WorkspaceApiKeyUpdate(
          $id: ID!
          $input: WorkspaceApiKeyUpdateInput!
        ) {
          workspaceApiKeyUpdate(id: $id, input: $input) {
            id
            name
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: createdKey.entity.id,
          input: {
            name: 'Renamed runtime key',
            permissions: [
              'WORKSPACE__READ',
              'WORKSPACE_MEMBER__READ',
              'WORKSPACE__UPDATE',
            ],
          },
        },
      },
    );

    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.workspaceApiKeyUpdate).toEqual({
      id: createdKey.entity.id,
      name: 'Renamed runtime key',
    });
  });

  it('enforces workspace API-key permissions and permanent revocation', async () => {
    const owner = await createAuthenticatedUser('Restricted Key Owner');
    const workspace = await createWorkspace(owner, 'Restricted API Workspace');
    const restrictedKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Read workspace key',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
      ],
    });

    const allowed = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
        }
      `,
      { bearerToken: restrictedKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(allowed);
    expect(allowed.body.data.selectedWorkspace).toEqual(workspace);

    const updated = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          workspaceUpdate(
            id: $workspaceId
            input: { name: "Updated by API Key" }
          ) {
            id
          }
        }
      `,
      {
        bearerToken: restrictedKey.apiKey,
        workspaceId: workspace.id,
        variables: { workspaceId: workspace.id },
      },
    );

    expectNoGraphQLErrors(updated);
    expect(updated.body.data.workspaceUpdate).toEqual({
      id: workspace.id,
    });
    expect(
      await ctx.migrationOrm.em.execute(
        'select name from workspace where id = ?',
        [workspace.id],
      ),
    ).toEqual([{ name: 'Updated by API Key' }]);

    const denied = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          workspaceDelete(id: $workspaceId) {
            id
          }
        }
      `,
      {
        bearerToken: restrictedKey.apiKey,
        workspaceId: workspace.id,
        variables: { workspaceId: workspace.id },
      },
    );

    expectGraphQLError(denied);

    const disabled = await gql(
      /* GraphQL */ `
        mutation WorkspaceApiKeyRevoke($id: ID!) {
          workspaceApiKeyRevoke(id: $id) {
            id
            revokedAt
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: restrictedKey.entity.id,
        },
      },
    );

    expectNoGraphQLErrors(disabled);
    expect(disabled.body.data.workspaceApiKeyRevoke.revokedAt).toEqual(
      expect.any(String),
    );

    const rejectedDisabledKey = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
        }
      `,
      { bearerToken: restrictedKey.apiKey, workspaceId: workspace.id },
    );

    expect(rejectedDisabledKey.status).toBe(401);
    expect(rejectedDisabledKey.body).toMatchObject({
      message: 'API key is revoked',
      statusCode: 401,
    });
  });

  it('prevents workspace administrators from issuing keys above their permissions', async () => {
    const owner = await createAuthenticatedUser('Key Ceiling Owner');
    const administrator = await createAuthenticatedUser(
      'Key Ceiling Administrator',
    );
    const workspace = await createWorkspace(owner, 'Key Ceiling Workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      administrator.email,
    );
    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['ADMIN']);
    await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
      'WORKSPACE_API_KEY__WRITE',
    ]);

    const rejectedCreate = await gql(
      /* GraphQL */ `
        mutation WorkspaceApiKeyCreate($input: WorkspaceApiKeyCreateInput!) {
          workspaceApiKeyCreate(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: administrator.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            name: 'Escalated workspace key',
            permissions: ['WORKSPACE__DELETE'],
          },
        },
      },
    );

    expectGraphQLError(rejectedCreate);

    const key = await createWorkspaceApiKey(administrator, workspace.id, {
      name: 'Administrator workspace key',
      permissions: ['WORKSPACE__UPDATE'],
    });
    const rejectedUpdate = await gql(
      /* GraphQL */ `
        mutation WorkspaceApiKeyUpdate(
          $id: ID!
          $input: WorkspaceApiKeyUpdateInput!
        ) {
          workspaceApiKeyUpdate(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        workspaceId: workspace.id,
        variables: {
          id: key.entity.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        },
      },
    );

    expectGraphQLError(rejectedUpdate);
  });

  it('isolates concurrent cookie, user-key, and member-key requests', async () => {
    const fixtures = await Promise.all(
      ['First Isolated', 'Second Isolated'].map(async (name) => {
        const owner = await createAuthenticatedUser(name);
        const workspace = await createWorkspace(owner, name);
        const userKey = await createUserApiKey(owner, {
          name: `${name} personal key`,
          permissions: [
            'WORKSPACE__READ',
            'WORKSPACE_MEMBER__READ',
            'WORKSPACE__UPDATE',
          ],
        });
        const memberKey = await createWorkspaceApiKey(owner, workspace.id, {
          name: `${name} workspace key`,
          permissions: [
            'WORKSPACE__READ',
            'WORKSPACE_MEMBER__READ',
            'WORKSPACE__UPDATE',
          ],
        });
        return { owner, workspace, userKey, memberKey };
      }),
    );
    const query = /* GraphQL */ `
      query {
        selectedWorkspace {
          id
          name
        }
        currentWorkspaceMember {
          id
        }
        selectedWorkspace {
          members(first: 10) {
            edges {
              node {
                roles
              }
            }
          }
        }
      }
    `;

    for (let round = 0; round < 3; round++) {
      await Promise.all(
        fixtures.flatMap((fixture, index) => {
          const other = fixtures[1 - index];
          const identities: {
            options: GraphQLRequestOptions;
          }[] = [
            {
              options: {
                cookies: fixture.owner.cookies,
                workspaceId: fixture.workspace.id,
              },
            },
            {
              options: {
                bearerToken: fixture.userKey.apiKey,
                workspaceId: fixture.workspace.id,
              },
            },
            {
              options: {
                bearerToken: fixture.memberKey.apiKey,
                workspaceId: fixture.workspace.id,
              },
            },
            {
              // A cookie session takes precedence over a key belonging to another workspace;
              // the explicit workspace header also takes precedence over a stale workspace cookie.
              options: {
                cookies: [
                  ...fixture.owner.cookies,
                  `workspace=${other.workspace.id}`,
                ],
                bearerToken: other.memberKey.apiKey,
                workspaceId: fixture.workspace.id,
              },
            },
          ];
          return identities.map(async ({ options }) => {
            const result = await gql(query, options);
            expectNoGraphQLErrors(result);
            expect(result.body.data.selectedWorkspace).toMatchObject(
              fixture.workspace,
            );
            expect(result.body.data.currentWorkspaceMember).toEqual({
              id: expect.any(String),
            });
            expect(result.body.data.selectedWorkspace.members).toEqual({
              edges: [{ node: { roles: ['OWNER'] } }],
            });
          });
        }),
      );

      const anonymous = await gql(
        'query { selectedWorkspace { members(first: 10) { edges { node { id } } } } }',
      );
      expectNoGraphQLErrors(anonymous);
      expect(anonymous.body.data).toEqual({ selectedWorkspace: null });
    }
  }, 20_000);

  it.each(['header', 'cookie'] as const)(
    'selects another workspace through a %s without carrying private member scope',
    async (selection) => {
      const owner = await createAuthenticatedUser('Scoped Key Owner');
      const workspace = await createWorkspace(owner, 'Key Workspace');
      const otherWorkspace = await createWorkspace(
        owner,
        'Other Key Workspace',
      );
      const key = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Workspace-bound key',
        permissions: ['WORKSPACE__READ'],
      });
      const query =
        'query { selectedWorkspace { id name } currentWorkspace { id } currentWorkspaceMember { id } }';
      const selected = await gql(query, {
        bearerToken: key.apiKey,
        ...(selection === 'header'
          ? { workspaceId: otherWorkspace.id }
          : { cookies: [`workspace=${otherWorkspace.id}`] }),
      });
      expectNoGraphQLErrors(selected);
      expect(selected.body.data).toEqual({
        selectedWorkspace: otherWorkspace,
        currentWorkspace: null,
        currentWorkspaceMember: null,
      });
      const denied = await gql(
        'mutation($id: ID!) { workspaceUpdate(id: $id, input: {name: "Denied"}) {id} }',
        {
          bearerToken: key.apiKey,
          workspaceId: otherWorkspace.id,
          variables: { id: otherWorkspace.id },
        },
      );
      expectGraphQLError(denied);
      expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
      const unselected = await gql(query, { bearerToken: key.apiKey });
      expectNoGraphQLErrors(unselected);
      expect(unselected.body.data).toEqual({
        selectedWorkspace: null,
        currentWorkspace: null,
        currentWorkspaceMember: null,
      });
      const allowed = await gql(query, {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
      });
      expectNoGraphQLErrors(allowed);
      expect(allowed.body.data.selectedWorkspace).toEqual(workspace);
      expect(allowed.body.data.currentWorkspace).toEqual({ id: workspace.id });
      expect(allowed.body.data.currentWorkspaceMember).toEqual({
        id: key.memberId,
      });
    },
  );
});
