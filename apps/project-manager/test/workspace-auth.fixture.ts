import { randomUUID } from 'node:crypto';

import request from 'supertest';

import {
  collectSetCookies,
  expectNoGraphQLErrors,
  type PostgresE2eContext,
  uniqueEmail,
  waitForEmailUrl,
} from './postgres-server.fixture.js';

/** Authenticated user fixture with session cookies and credentials. */
export interface AuthenticatedUser {
  cookies: string[];
  email: string;
  password: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

/** Workspace fixture metadata returned after creation. */
export interface WorkspaceFixture {
  id: string;
  name: string;
}

/** Email and password sign-in payload. */
export interface EmailSignInInput {
  email: string;
  password: string;
}

/** Email registration payload. */
export interface EmailSignUpInput extends EmailSignInInput {
  name: string;
}

/** Workspace authentication, membership, invitation, and API-key test helpers. */
export type WorkspaceAuthHelpers = ReturnType<
  typeof createWorkspaceAuthHelpers
>;

/**
 * Creates workspace, authentication, membership, invitation, and API-key helpers bound to an e2e server context.
 * @param ctx - Active PostgreSQL e2e test context.
 * @returns Helper functions scoped to the provided e2e server context.
 */
export function createWorkspaceAuthHelpers(ctx: PostgresE2eContext) {
  /**
   * Returns HTTP request that registers the supplied credentials.
   * @param input - Registration credentials and display name.
   * @returns HTTP request that registers the supplied credentials.
   */
  function signUpWithEmail(input: EmailSignUpInput) {
    return request(ctx.baseUrl).post('/api/auth/sign-up/email').send(input);
  }

  /**
   * Returns HTTP request that authenticates the supplied credentials.
   * @param input - Sign-in email and password.
   * @returns HTTP request that authenticates the supplied credentials.
   */
  function signInWithEmail(input: EmailSignInInput) {
    return request(ctx.baseUrl).post('/api/auth/sign-in/email').send(input);
  }

  /**
   * Follows the verification URL sent to the test user.
   * @param email - Address whose verification email is awaited.
   */
  async function verifyEmail(email: string): Promise<void> {
    const verificationUrl = await waitForEmailUrl(
      email,
      'Verify your email address',
    );
    const url = new URL(verificationUrl);
    const response = await request(ctx.baseUrl).get(
      `${url.pathname}${url.search}`,
    );

    expect(response.status).toBe(302);
  }

  /**
   * Returns registered user with credentials and authenticated cookies.
   * @param name - Name used to identify the user.
   * @param email - Email address used to identify the user.
   * @returns Registered user with credentials and authenticated cookies.
   */
  async function createAuthenticatedUser(
    name: string,
    email = uniqueEmail(name),
  ): Promise<AuthenticatedUser> {
    const password = 'correct-horse-battery-staple';

    const registered = await signUpWithEmail({ name, email, password });

    expect(registered.status).toBe(200);
    await verifyEmail(email);

    const loggedIn = await signInWithEmail({ email, password });
    const cookies = collectSetCookies(loggedIn);

    expect(loggedIn.status).toBe(200);
    expect(cookies.length).toBeGreaterThan(0);

    return {
      cookies,
      email,
      password,
      user: loggedIn.body.user,
    };
  }

  /**
   * Returns the created workspace fixture.
   * @param user - The user creating the workspace.
   * @param name - Name used to identify the workspace.
   * @param slug - Unique URL identifier for the workspace.
   * @returns Workspace ID and name.
   */
  async function createWorkspace(
    user: AuthenticatedUser,
    name: string,
    slug = `workspace-${randomUUID().slice(0, 18)}`,
  ): Promise<WorkspaceFixture> {
    const response = await ctx.gql(
      /* GraphQL */ `
        mutation WorkspaceCreate($input: WorkspaceCreateInput!) {
          workspaceCreate(input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        variables: {
          input: { name, slug },
        },
      },
    );

    expectNoGraphQLErrors(response);

    expect(response.body.data.workspaceCreate).toEqual({
      id: expect.any(String),
    });
    return { id: response.body.data.workspaceCreate.id, name };
  }

  /**
   * Loads the workspace statuses using the example GraphQL endpoint.
   * @param scope - Workspace and authentication for the request.
   * @returns The ordered issue statuses.
   */
  async function workspaceIssueStatuses(
    scope: Parameters<PostgresE2eContext['gql']>[1],
  ) {
    const response = await ctx.gql(
      'query { selectedWorkspace { issueStatuses(first: 30) { edges { node { id name type } } } } }',
      scope,
    );
    expectNoGraphQLErrors(response);
    return (
      response.body.data.selectedWorkspace.issueStatuses.edges as {
        node: { id: string; name: string; type: string };
      }[]
    ).map(({ node }) => node);
  }

  /**
   * Returns created workspace membership.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param email - Email address used to identify the user.
   * @returns Created workspace membership.
   */
  async function addWorkspaceMember(
    user: AuthenticatedUser,
    workspaceId: string,
    email: string,
  ) {
    const response = await ctx.gql(
      /* GraphQL */ `
        mutation WorkspaceMemberAdd($input: WorkspaceMemberAddInput!) {
          workspaceMemberAdd(input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: {
          input: {
            email,
          },
        },
      },
    );

    expectNoGraphQLErrors(response);

    return await readWorkspaceMember(
      user,
      workspaceId,
      response.body.data.workspaceMemberAdd.id,
    );
  }

  /**
   * Returns member data returned by the GraphQL query.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param id - Identifier of the record to access.
   * @returns WorkspaceMember data returned by the GraphQL query.
   */
  async function readWorkspaceMember(
    user: AuthenticatedUser,
    workspaceId: string,
    id: string,
  ) {
    const response = await ctx.gql(
      'query ($id: ID!) { workspaceMember(id: $id) { id roles permissions status name email } }',
      { cookies: user.cookies, workspaceId, variables: { id } },
    );
    expectNoGraphQLErrors(response);
    return response.body.data.workspaceMember as {
      id: string;
      roles: string[];
      permissions: string[];
      status: string;
      name: string;
      email: string | null;
    };
  }

  /**
   * Returns member data after the role update.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param id - Identifier of the record to access.
   * @param roles - Role names to assign.
   * @returns WorkspaceMember data after the role update.
   */
  async function setWorkspaceMemberRoles(
    user: AuthenticatedUser,
    workspaceId: string,
    id: string,
    roles: string[],
  ) {
    const response = await ctx.gql(
      /* GraphQL */ `
        mutation WorkspaceMemberRolesSet(
          $id: ID!
          $input: WorkspaceMemberRolesSetInput!
        ) {
          workspaceMemberRolesSet(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: { id, input: { roles } },
      },
    );

    expectNoGraphQLErrors(response);
    return await readWorkspaceMember(user, workspaceId, id);
  }

  /**
   * Returns member data after the permission update.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param id - Identifier of the record to access.
   * @param permissions - Permission names to apply.
   * @returns WorkspaceMember data after the permission update.
   */
  async function setWorkspaceMemberPermissions(
    user: AuthenticatedUser,
    workspaceId: string,
    id: string,
    permissions: string[],
  ) {
    const response = await ctx.gql(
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
        cookies: user.cookies,
        workspaceId,
        variables: { id, input: { permissions } },
      },
    );

    expectNoGraphQLErrors(response);
    return await readWorkspaceMember(user, workspaceId, id);
  }

  /**
   * Returns created invitation as returned by the follow-up query.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param input - Requested field values for the operation.
   * @param input.email - Email address that receives the invitation.
   * @param input.roles - Roles to grant when the invitation is accepted.
   * @returns Created invitation as returned by the follow-up query.
   */
  async function createWorkspaceInvitation(
    user: AuthenticatedUser,
    workspaceId: string,
    input: { email: string; roles: string[] },
  ) {
    const response = await ctx.gql(
      /* GraphQL */ `
        mutation WorkspaceInvitationCreate(
          $input: WorkspaceInvitationCreateInput!
        ) {
          workspaceInvitationCreate(input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: {
          input,
        },
      },
    );

    expectNoGraphQLErrors(response);

    const lookup = await ctx.gql(
      'query ($id: ID!) { workspaceInvitation(id: $id) { id email expiresAt roles status } }',
      {
        cookies: user.cookies,
        workspaceId,
        variables: { id: response.body.data.workspaceInvitationCreate.id },
      },
    );
    expectNoGraphQLErrors(lookup);
    return lookup.body.data.workspaceInvitation as {
      id: string;
      email: string;
      expiresAt: string;
      roles: string[];
      status: string;
    };
  }

  /**
   * Returns created key metadata and its one-time plaintext credential.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param input - Requested field values for the operation.
   * @param input.expiresAt - Expiration time for the new API key.
   * @param input.memberId - WorkspaceMember that will own the API key.
   * @param input.name - Display name for the new API key.
   * @param input.permissions - Permissions requested for the API key.
   * @param input.prefix - Prefix for the generated API key.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  async function createWorkspaceApiKey(
    user: AuthenticatedUser,
    workspaceId: string,
    input: {
      expiresAt?: string;
      memberId?: string | null;
      name: string;
      permissions?: string[];
      prefix?: string;
    },
  ) {
    let memberId = (
      await ctx.migrationOrm.em.execute<{ id: string }[]>(
        'select id from workspace_member where workspace_id = ? and user_id = ?',
        [workspaceId, user.user.id],
      )
    )[0].id;
    if (input.memberId === null) {
      const account = await ctx.gql(
        'mutation ($input: WorkspaceMemberAddInput!) { workspaceMemberAdd(input: $input) { id } }',
        {
          cookies: user.cookies,
          workspaceId,
          variables: {
            input: {
              type: 'SERVICE_ACCOUNT',
              name: input.name,
              ...(input.permissions?.length
                ? { roles: [], permissions: input.permissions }
                : {}),
            },
          },
        },
      );
      expectNoGraphQLErrors(account);
      memberId = account.body.data.workspaceMemberAdd.id;
    }
    const response = await ctx.gql(
      /* GraphQL */ `
        mutation WorkspaceApiKeyCreate($input: WorkspaceApiKeyCreateInput!) {
          workspaceApiKeyCreate(input: $input) {
            apiKey
            entity {
              id
              name
              revokedAt
              permissions
              prefix
              start
            }
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: {
          input: {
            ...input,
            memberId: input.memberId ?? memberId,
          },
        },
      },
    );

    expectNoGraphQLErrors(response);
    expect(response.body.data.workspaceApiKeyCreate.apiKey).toMatch(
      new RegExp(`^${input.prefix ?? 'wak_'}[A-Za-z0-9_-]{64}$`),
    );
    expect(response.body.data.workspaceApiKeyCreate.entity).toMatchObject({
      revokedAt: null,
      permissions: input.permissions ?? [],
      prefix: input.prefix ?? 'wak_',
      start: response.body.data.workspaceApiKeyCreate.apiKey.slice(0, 8),
    });

    return {
      ...response.body.data.workspaceApiKeyCreate,
      memberId: input.memberId ?? memberId,
    } as {
      apiKey: string;
      memberId: string;
      entity: {
        id: string;
        name: string;
        revokedAt: string | null;
        permissions: string[];
        prefix: string;
        start: string;
      };
    };
  }

  /**
   * Returns created key metadata and its one-time plaintext credential.
   * @param user - The user whose account is being accessed.
   * @param input - Requested field values for the operation.
   * @param input.expiresAt - Expiration time for the new API key.
   * @param input.name - Display name for the new API key.
   * @param input.permissions - Permissions requested for the API key.
   * @param input.prefix - Prefix for the generated API key.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  async function createUserApiKey(
    user: AuthenticatedUser,
    input: {
      expiresAt?: string;
      name: string;
      permissions?: string[];
      prefix?: string;
    },
  ) {
    const response = await ctx.gql(
      /* GraphQL */ `
        mutation UserApiKeyCreate($input: UserApiKeyCreateInput!) {
          userApiKeyCreate(input: $input) {
            apiKey
            entity {
              id
              name
              revokedAt
              permissions
              prefix
              start
            }
          }
        }
      `,
      {
        cookies: user.cookies,
        variables: { input },
      },
    );

    expectNoGraphQLErrors(response);
    expect(response.body.data.userApiKeyCreate.apiKey).toMatch(
      new RegExp(`^${input.prefix ?? 'uak_'}[A-Za-z0-9_-]{64}$`),
    );
    return response.body.data.userApiKeyCreate as {
      apiKey: string;
      entity: {
        id: string;
        name: string;
      };
    };
  }

  /**
   * Returns responses from the concurrent operations after releasing the workspace lock.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param operations - Concurrent operations to execute.
   * @returns Responses from the concurrent operations after releasing the workspace lock.
   */
  async function raceWithWorkspaceLock<T>(
    workspaceId: string,
    operations: (() => PromiseLike<T>)[],
  ): Promise<T[]> {
    const connection = ctx.migrationOrm.em.getConnection();
    const requests: Promise<T>[] = [];
    try {
      await connection.transactional(async (transaction) => {
        await connection.execute(
          'select id from workspace where id = ? for update',
          [workspaceId],
          'all',
          transaction,
        );
        for (const operation of operations) {
          requests.push(Promise.resolve(operation()));
          await vi.waitFor(
            async () => {
              const [waiting] = await connection.execute<{ count: number }[]>(
                `select count(*)::int as count from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query like '%"workspace"%'`,
              );
              expect(waiting.count).toBe(requests.length);
            },
            { timeout: 5000, interval: 20 },
          );
        }
      });
      return await Promise.all(requests);
    } finally {
      await Promise.allSettled(requests);
    }
  }

  return {
    signUpWithEmail,
    signInWithEmail,
    verifyEmail,
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    addWorkspaceMember,
    readWorkspaceMember,
    setWorkspaceMemberRoles,
    setWorkspaceMemberPermissions,
    createWorkspaceInvitation,
    createWorkspaceApiKey,
    createUserApiKey,
    raceWithWorkspaceLock,
  };
}
