import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspaces (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createUserApiKey,
    createWorkspace,
    addWorkspaceMember,
    setWorkspaceMemberRoles,
  } = createWorkspaceAuthHelpers(ctx);

  it('checks whether normalized workspace slugs exist', async () => {
    const owner = await createAuthenticatedUser('Slug owner');
    const query = `query ($slug: String!) { workspaceExists(slug: $slug) }`;
    const options = {
      cookies: owner.cookies,
      variables: { slug: ' example-slug ' },
    };
    const before = await gql(query, options);
    expectNoGraphQLErrors(before);
    expect(before.body.data.workspaceExists).toBe(false);
    expect(before.body.extensions.cost).toMatchObject({
      requestedQueryCost: 1,
      actualQueryCost: 1,
    });
    await createWorkspace(owner, 'Availability example', 'example-slug');
    const after = await gql(query, options);
    expectNoGraphQLErrors(after);
    expect(after.body.data.workspaceExists).toBe(true);
    const privateCheck = await gql('{ workspaceExists(slug: "example-slug") }');
    expectGraphQLError(privateCheck);
    expect(privateCheck.body.errors[0].extensions.code).toBe('UNAUTHORIZED');
    for (const slug of ['ab', 'Example-Slug']) {
      const result = await gql(query, { ...options, variables: { slug } });
      expectGraphQLError(result);
      expect(result.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    }
  });

  it('requires a unique workspace slug and keeps slug lookups scoped to members', async () => {
    const owner = await createAuthenticatedUser('Slug owner');
    const stranger = await createAuthenticatedUser('Slug outsider');
    const slug = 'acme-2';
    const workspace = await createWorkspace(
      owner,
      'Acme workspace',
      ' acme-2 ',
    );
    const lookup = `query ($id: ID!, $slug: String!) {
      byId: workspace(id: $id) { id slug }
      bySlug: workspace(slug: $slug) { id slug }
      currentWorkspace { id slug }
    }`;
    const variables = { id: workspace.id, slug };
    const expectedWorkspace = { id: workspace.id, slug };
    for (const workspaceId of [workspace.id, slug]) {
      for (const source of ['header', 'cookie']) {
        const result = await gql(lookup, {
          variables,
          ...(source === 'header'
            ? { cookies: owner.cookies, workspaceId }
            : { cookies: [...owner.cookies, `workspace=${workspaceId}`] }),
        });
        expectNoGraphQLErrors(result);
        expect(result.body.data).toEqual({
          byId: expectedWorkspace,
          bySlug: expectedWorkspace,
          currentWorkspace: expectedWorkspace,
        });
      }
    }
    const hidden = await gql(lookup, {
      cookies: [...stranger.cookies, `workspace=${slug}`],
      variables,
    });
    expectNoGraphQLErrors(hidden);
    expect(hidden.body.data).toEqual({
      byId: null,
      bySlug: null,
      currentWorkspace: null,
    });

    const invalidHeader = await gql('{ currentWorkspace { id } }', {
      cookies: owner.cookies,
      workspaceId: 'ACME-2',
    });
    expect(invalidHeader.status).toBe(400);
    expect(invalidHeader.body.message).toBe('Invalid workspace slug');

    for (const query of [
      '{ workspace { id } }',
      '{ workspace(id: "1", slug: "acme-2") { id } }',
      '{ workspace(slug: "ACME-2") { id } }',
    ]) {
      const invalidLookup = await gql(query, { cookies: owner.cookies });
      expectGraphQLError(invalidLookup);
      expect(invalidLookup.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    }

    const create =
      'mutation ($input: WorkspaceCreateInput!) { workspaceCreate(input: $input) { id } }';
    for (const input of [{ name: 'Null slug', slug: null }]) {
      const rejected = await gql(create, {
        cookies: owner.cookies,
        variables: { input },
      });
      expectGraphQLError(rejected);
      expect(rejected.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
    const duplicate = await gql(create, {
      cookies: stranger.cookies,
      variables: { input: { name: 'Duplicate', slug } },
    });
    expectGraphQLError(duplicate);
    expect(duplicate.body.errors[0].extensions.code).toBe('CONFLICT');
    for (const invalidSlug of ['42', 'ACME-2']) {
      const invalid = await gql(create, {
        cookies: owner.cookies,
        variables: { input: { name: 'Invalid', slug: invalidSlug } },
      });
      expectGraphQLError(invalid);
      expect(invalid.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
  });

  it('generates workspace slugs and allows authorized renames without changing workspace identity', async () => {
    const owner = await createAuthenticatedUser('Generated slug owner');
    const create =
      'mutation { workspaceCreate(input: { name: "Generated slug" }) { id } }';
    const created = await gql(create, { cookies: owner.cookies });
    expectNoGraphQLErrors(created);
    const id = created.body.data.workspaceCreate.id;
    const read = () =>
      gql('query($id: ID!) { workspace(id: $id) { id name slug } }', {
        cookies: owner.cookies,
        variables: { id },
      });
    const initial = (await read()).body.data.workspace;
    expect(initial.slug).toMatch(/^[a-z][a-z0-9]{29}$/);
    const other = await createWorkspace(
      owner,
      'Occupied slug',
      'occupied-slug',
    );
    const rename = (slug: string | null, name?: string) =>
      gql(
        'mutation($id: ID!, $input: WorkspaceUpdateInput!) { workspaceUpdate(id: $id, input: $input) { id } }',
        {
          cookies: owner.cookies,
          workspaceId: id,
          variables: { id, input: { slug, ...(name ? { name } : {}) } },
        },
      );
    for (const slug of [null, 'UPPERCASE', 'ab']) {
      const invalid = await rename(slug);
      expectGraphQLError(invalid);
      expect(invalid.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
    const duplicate = await rename('occupied-slug', 'Must not be saved');
    expectGraphQLError(duplicate);
    expect(duplicate.body.errors[0].extensions.code).toBe('CONFLICT');
    expect((await read()).body.data.workspace).toEqual(initial);
    expectNoGraphQLErrors(await rename(' renamed-workspace '));
    const selected = await gql(
      '{ selectedWorkspace { id slug } currentWorkspace { id } }',
      { cookies: owner.cookies, workspaceId: 'renamed-workspace' },
    );
    expectNoGraphQLErrors(selected);
    expect(selected.body.data).toEqual({
      selectedWorkspace: { id, slug: 'renamed-workspace' },
      currentWorkspace: { id },
    });
    const old = await gql('{ selectedWorkspace { id } }', {
      cookies: owner.cookies,
      workspaceId: initial.slug,
    });
    expectNoGraphQLErrors(old);
    expect(old.body.data.selectedWorkspace).toBeNull();
    const stranger = await createAuthenticatedUser('Rename outsider');
    const denied = await gql(
      'mutation($id: ID!) { workspaceUpdate(id: $id, input: { slug: "stolen-slug" }) { id } }',
      { cookies: stranger.cookies, workspaceId: id, variables: { id } },
    );
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(other.id).not.toBe(id);
  });

  it('keeps platform reads independent of the selected membership and write grants', async () => {
    const user = await createAuthenticatedUser('Platform reader');
    const other = await createAuthenticatedUser('Other owner');
    const selected = await createWorkspace(user, 'Selected');
    const target = await createWorkspace(other, 'Read only');
    await ctx.migrationOrm.em
      .getConnection()
      .execute(
        `update "user" set permissions = array['admin.workspace:read'] where id = ?`,
        [user.user.id],
      );
    const options = {
      cookies: user.cookies,
      workspaceId: selected.id,
      variables: { id: target.id },
    };
    const result = await gql(
      `query ($id: ID!) {
        platformWorkspace(id: $id) { id }
        workspaces(first: 1, filter: {name: "Read only"}) { edges { node { id } } }
        currentUser { workspaces(first: 10) { edges { node { id } } } }
        currentWorkspace { id }
        workspacesCount { count }
      }`,
      options,
    );
    expectNoGraphQLErrors(result);
    expect(result.body.data.platformWorkspace.id).toBe(target.id);
    expect(result.body.data.workspaces.edges).toEqual([
      { node: { id: target.id } },
    ]);
    expect(result.body.data.currentUser.workspaces.edges).toEqual([
      { node: { id: selected.id } },
    ]);
    expect(result.body.data.currentWorkspace.id).toBe(selected.id);
    expect(result.body.data.workspacesCount.count).toBeGreaterThanOrEqual(2);
    const denied = await gql(
      'mutation ($id: ID!) { workspaceUpdate(id: $id, input: { name: "Denied" }) { id } }',
      options,
    );
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
  });

  it('isolates platform writes from the selected workspace and checks each action independently', async () => {
    const owner = await createAuthenticatedUser('Selected owner');
    const other = await createAuthenticatedUser('Target owner');
    const selected = await createWorkspace(owner, 'Selected');
    const target = await createWorkspace(other, 'Target');
    const options = {
      cookies: owner.cookies,
      workspaceId: selected.id,
      variables: { id: target.id },
    };
    const update =
      'mutation ($id: ID!) { workspaceUpdate(id: $id, input: { name: "Updated" }) { id } }';
    const remove = 'mutation ($id: ID!) { workspaceDelete(id: $id) { id } }';
    for (const mutation of [update, remove]) {
      const denied = await gql(mutation, options);
      expectGraphQLError(denied);
      expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }

    for (const query of [
      '{ workspaces(first: 1) { edges { node { id } } } }',
      '{ workspacesCount { count } }',
      'query ($id: ID!) { platformWorkspace(id: $id) { id } }',
    ]) {
      const denied = await gql(query, options);
      expectGraphQLError(denied);
      expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }

    const connection = ctx.migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set permissions = array['admin.workspace:update'] where id = ?`,
      [owner.user.id],
    );
    const key = await createUserApiKey(owner, {
      name: 'Member updates only',
      permissions: ['WORKSPACE__UPDATE'],
    });
    const asMember = { bearerToken: key.apiKey, workspaceId: selected.id };
    expectNoGraphQLErrors(
      await gql(update, { ...asMember, variables: { id: selected.id } }),
    );
    const blocked = await gql(update, {
      ...asMember,
      variables: options.variables,
    });
    expectGraphQLError(blocked);
    expect(blocked.body.errors[0].extensions.code).toBe('FORBIDDEN');

    const adminKey = await createUserApiKey(owner, {
      name: 'Workspace metadata only',
      permissions: ['ADMIN__WORKSPACE__UPDATE'],
    });
    const asAdmin = { bearerToken: adminKey.apiKey, workspaceId: selected.id };
    const settings = await gql(
      'mutation { issueStatusCreate(input: {type: TRIAGE, name: "Incoming"}) { id } }',
      asAdmin,
    );
    expectGraphQLError(settings);
    expect(settings.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expectNoGraphQLErrors(
      await gql(update, { ...asAdmin, variables: options.variables }),
    );
    const updated = await gql(update, {
      cookies: owner.cookies,
      variables: options.variables,
    });
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.workspaceUpdate).toEqual({ id: target.id });
    const denied = await gql(remove, options);
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');

    await connection.execute(
      `update "user" set permissions = array['admin.workspace:delete'] where id = ?`,
      [owner.user.id],
    );
    const deleted = await gql(
      `mutation ($id: ID!, $selected: ID!) {
        workspaceDelete(id: $id) { id }
        workspaceUpdate(id: $selected, input: { name: "Still selected" }) { id }
      }`,
      { ...options, variables: { id: target.id, selected: selected.id } },
    );
    expectNoGraphQLErrors(deleted);
    expect(deleted.body.data).toEqual({
      workspaceDelete: { id: target.id },
      workspaceUpdate: { id: selected.id },
    });
    expect(
      await connection.execute(
        'select id, name from workspace where id in (?, ?)',
        [selected.id, target.id],
      ),
    ).toEqual([{ id: selected.id, name: 'Still selected' }]);
  });

  it('limits system workspace grants to metadata even with a verified RLS scope', async () => {
    const admin = await createAuthenticatedUser('System key issuer');
    const owner = await createAuthenticatedUser('Tenant owner');
    const workspace = await createWorkspace(owner, 'System key target');
    await ctx.migrationOrm.em.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [admin.user.id],
    );
    const created = await gql(
      'mutation { systemApiKeyCreate(input: { name: "Metadata", permissions: [ADMIN__WORKSPACE__READ, ADMIN__WORKSPACE__UPDATE] }) { apiKey } }',
      { cookies: admin.cookies },
    );
    expectNoGraphQLErrors(created);
    const options = {
      bearerToken: created.body.data.systemApiKeyCreate.apiKey as string,
      workspaceId: workspace.id,
    };
    const scope = await gql(
      '{ currentWorkspace { id } currentWorkspaceMember { id } }',
      options,
    );
    expectNoGraphQLErrors(scope);
    expect(scope.body.data).toEqual({
      currentWorkspace: { id: workspace.id },
      currentWorkspaceMember: null,
    });
    for (const operation of [
      '{ issues(first: 1) { edges { node { id } } } }',
      'mutation { issueStatusCreate(input: {type: TRIAGE, name: "Incoming"}) { id } }',
    ]) {
      const denied = await gql(operation, options);
      expectGraphQLError(denied);
      expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }
  });

  it('clears the parent workspace scope after deletion before the next mutation', async () => {
    const owner = await createAuthenticatedUser('Deleting owner');
    const user = await createAuthenticatedUser('Retained member');
    const workspace = await createWorkspace(owner, 'Deleted workspace');
    const member = await addWorkspaceMember(owner, workspace.id, user.email);
    const response = await gql(
      'mutation ($id: ID!, $memberId: ID!) { workspaceDelete(id: $id) { id } workspaceMemberRemove(id: $memberId) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: workspace.id, memberId: member.id },
      },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['workspaceMemberRemove']);
    expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from workspace_member where id = ?',
        [member.id],
      ),
    ).toEqual([]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from workspace where id = ?',
        [workspace.id],
      ),
    ).toEqual([]);
  });

  it('invalidates workspace authorization between serial mutation fields after leaving', async () => {
    const owner = await createAuthenticatedUser('Departing owner');
    const workspace = await createWorkspace(owner, 'Retained workspace');
    const response = await gql(
      'mutation ($id: ID!) { workspaceLeave { memberId } workspaceDelete(id: $id) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: workspace.id },
      },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['workspaceDelete']);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from workspace_member where workspace_id = ? and user_id = ?',
        [workspace.id, owner.user.id],
      ),
    ).toEqual([]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from workspace where id = ?',
        [workspace.id],
      ),
    ).toEqual([{ id: workspace.id }]);
    const current = await gql(
      'query { currentUser { id } currentWorkspaceMember { id } selectedWorkspace { id } }',
      { cookies: owner.cookies },
    );
    expectNoGraphQLErrors(current);
    expect(current.body.data).toEqual({
      currentUser: { id: owner.user.id },
      currentWorkspaceMember: null,
      selectedWorkspace: null,
    });
  });

  it('resolves workspace context from header and cookie while returning null for missing member context', async () => {
    const alice = await createAuthenticatedUser('Alice');
    const bob = await createAuthenticatedUser('Bob');
    const aliceWorkspace = await createWorkspace(alice, 'Alice Workspace');
    const bobWorkspace = await createWorkspace(bob, 'Bob Workspace');

    const fromHeader = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            id
            roles
            user {
              email
            }
          }
        }
      `,
      { cookies: alice.cookies, workspaceId: aliceWorkspace.id },
    );

    expectNoGraphQLErrors(fromHeader);
    expect(fromHeader.body.data.selectedWorkspace).toEqual(aliceWorkspace);
    expect(fromHeader.body.data.currentWorkspaceMember).toMatchObject({
      roles: ['OWNER'],
      user: {
        email: alice.email,
      },
    });

    const fromCookie = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            roles
          }
        }
      `,
      {
        cookies: [...alice.cookies, `workspace=${aliceWorkspace.id}`],
      },
    );

    expectNoGraphQLErrors(fromCookie);
    expect(fromCookie.body.data.selectedWorkspace).toEqual(aliceWorkspace);
    expect(fromCookie.body.data.currentWorkspaceMember.roles).toEqual([
      'OWNER',
    ]);

    const crossWorkspace = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            id
          }
          currentSession {
            id
          }
        }
      `,
      { cookies: alice.cookies, workspaceId: bobWorkspace.id },
    );

    expectNoGraphQLErrors(crossWorkspace);
    expect(crossWorkspace.body.data.selectedWorkspace).toEqual(bobWorkspace);
    expect(crossWorkspace.body.data.currentWorkspaceMember).toBeNull();
    expect(crossWorkspace.body.data.currentSession.id).toEqual(
      expect.any(String),
    );

    const withoutWorkspace = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
          currentWorkspaceMember {
            id
          }
        }
      `,
      { cookies: alice.cookies },
    );

    expectNoGraphQLErrors(withoutWorkspace);
    expect(withoutWorkspace.body.data.selectedWorkspace).toBeNull();
    expect(withoutWorkspace.body.data.currentWorkspaceMember).toBeNull();

    const aliceWorkspaces = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            workspaces(first: 10) {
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
      { cookies: alice.cookies, workspaceId: aliceWorkspace.id },
    );

    expectNoGraphQLErrors(aliceWorkspaces);
    expect(aliceWorkspaces.body.data.currentUser.workspaces).toMatchObject({
      edges: [
        {
          node: aliceWorkspace,
        },
      ],
    });
  });

  it('lists all workspaces for the current user even when a workspace is active', async () => {
    const user = await createAuthenticatedUser('Workspace Switcher User');
    const firstWorkspace = await createWorkspace(
      user,
      'First Switcher Workspace',
    );
    const secondWorkspace = await createWorkspace(
      user,
      'Second Switcher Workspace',
    );

    const response = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            workspaces(first: 10) {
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
      { cookies: user.cookies, workspaceId: firstWorkspace.id },
    );

    expectNoGraphQLErrors(response);
    expect(response.body.data.currentUser.workspaces.edges).toHaveLength(2);
    expect(response.body.data.currentUser.workspaces.edges).toEqual(
      expect.arrayContaining([
        {
          node: firstWorkspace,
        },
        {
          node: secondWorkspace,
        },
      ]),
    );
  });

  it('updates and permanently deletes workspaces while enforcing member role rules', async () => {
    const owner = await createAuthenticatedUser('Workspace Owner');
    const memberUser = await createAuthenticatedUser(
      'Workspace WorkspaceMember',
    );
    const workspace = await createWorkspace(owner, 'Lifecycle Workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      memberUser.email,
    );

    const rejectedWorkspaceMemberUpdate = await gql(
      /* GraphQL */ `
        mutation WorkspaceUpdate(
          $workspaceId: ID!
          $input: WorkspaceUpdateInput!
        ) {
          workspaceUpdate(id: $workspaceId, input: $input) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            name: 'Rejected Workspace Name',
          },
        },
      },
    );

    expectGraphQLError(rejectedWorkspaceMemberUpdate);

    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['ADMIN']);

    const updatedByAdmin = await gql(
      /* GraphQL */ `
        mutation WorkspaceUpdate(
          $workspaceId: ID!
          $input: WorkspaceUpdateInput!
        ) {
          workspaceUpdate(id: $workspaceId, input: $input) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            name: 'Renamed Lifecycle Workspace',
          },
        },
      },
    );

    expectNoGraphQLErrors(updatedByAdmin);
    expect(updatedByAdmin.body.data.workspaceUpdate).toEqual({
      id: workspace.id,
    });
    expect(
      await ctx.migrationOrm.em.execute(
        'select name from workspace where id = ?',
        [workspace.id],
      ),
    ).toEqual([{ name: 'Renamed Lifecycle Workspace' }]);

    const rejectedAdminDelete = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          workspaceDelete(id: $workspaceId) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );

    expectGraphQLError(rejectedAdminDelete);

    const deleted = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          workspaceDelete(id: $workspaceId) {
            id
            __typename
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(deleted);
    expect(deleted.body.data.workspaceDelete).toMatchObject({
      id: workspace.id,
      __typename: 'WorkspaceDeletePayload',
    });

    const deletedLookup = await gql(
      /* GraphQL */ `
        query Workspace($id: ID!) {
          workspace(id: $id) {
            id
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: workspace.id,
        },
      },
    );

    expectNoGraphQLErrors(deletedLookup);
    expect(deletedLookup.body.data.workspace).toBeNull();
  });

  it.each([false, true])(
    'creates an ID-only workspace payload with an existing selection: %s',
    async (selected) => {
      const owner = await createAuthenticatedUser('Workspace payload owner');
      const original = selected
        ? await createWorkspace(owner, 'Original workspace')
        : null;
      const response = await gql(
        `mutation {
          workspaceCreate(input: { name: "Payload workspace", slug: "payload-${selected ? 'selected' : 'unselected'}" }) { __typename id }
          ${original ? `workspaceUpdate(id: "${original.id}", input: { name: "Original after create" }) { id }` : ''}
        }`,
        {
          cookies: owner.cookies,
          ...(original ? { workspaceId: original.id } : {}),
        },
      );
      expectNoGraphQLErrors(response);
      expect(response.body.data.workspaceCreate).toEqual({
        __typename: 'WorkspaceCreatePayload',
        id: expect.any(String),
      });
      if (original) {
        expect(response.body.data.workspaceUpdate).toEqual({
          id: original.id,
        });
        expect(
          await ctx.migrationOrm.em.execute(
            'select name from workspace where id = ?',
            [original.id],
          ),
        ).toEqual([{ name: 'Original after create' }]);
      }
      const id = response.body.data.workspaceCreate.id as string;
      const lookup = await gql(
        'query { selectedWorkspace { id name members(first: 1) { edges { node { id } } } } }',
        { cookies: owner.cookies, workspaceId: id },
      );
      expectNoGraphQLErrors(lookup);
      expect(lookup.body.data.selectedWorkspace).toMatchObject({
        id,
        name: 'Payload workspace',
      });
      expect(lookup.body.data.selectedWorkspace.members.edges).toHaveLength(1);
    },
  );

  it('rejects invalid update fields before persistence while allowing omission', async () => {
    const owner = await createAuthenticatedUser('Nullable Input Owner');
    const user = await createAuthenticatedUser(
      'Nullable Input WorkspaceMember',
    );
    const workspace = await createWorkspace(owner, 'Nullable Inputs');
    const member = await addWorkspaceMember(owner, workspace.id, user.email);
    const connection = ctx.migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [owner.user.id],
    );

    for (const [operation, inputType, id, field, sql] of [
      [
        'userUpdate',
        'UserUpdateInput',
        user.user.id,
        'email',
        'select email from "user" where id = ?',
      ],
      [
        'workspaceUpdate',
        'WorkspaceUpdateInput',
        workspace.id,
        'name',
        'select name from workspace where id = ?',
      ],
      [
        'workspaceMemberUpdate',
        'WorkspaceMemberUpdateInput',
        member.id,
        'status',
        'select status from workspace_member where id = ?',
      ],
      [
        'userUpdate',
        'UserUpdateInput',
        user.user.id,
        'name',
        'select name from "user" where id = ?',
      ],
      [
        'workspaceMemberUpdate',
        'WorkspaceMemberUpdateInput',
        member.id,
        'name',
        'select name from workspace_member where id = ?',
      ],
    ] as const) {
      const mutate = (input: Record<string, unknown>) =>
        gql(
          `mutation($id: ID!, $input: ${inputType}!) { ${operation}(id: $id, input: $input) { id } }`,
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: { id, input },
          },
        );
      const before = await connection.execute(sql, [id]);
      const invalidValues =
        field === 'name' ? [null, '', ' \n\t ', 'x'.repeat(256)] : [null];
      for (const invalid of invalidValues) {
        const rejected = await mutate({ [field]: invalid });
        expect(rejected.body.errors).toEqual([
          expect.objectContaining({
            extensions: expect.objectContaining({
              code: 'BAD_USER_INPUT',
              validationErrors: expect.arrayContaining([
                expect.objectContaining({ field: [field] }),
              ]),
            }),
          }),
        ]);
        expect(await connection.execute(sql, [id])).toEqual(before);
      }

      expectNoGraphQLErrors(await mutate({}));
      expect(await connection.execute(sql, [id])).toEqual(before);
      if (field === 'name') {
        expectNoGraphQLErrors(await mutate({ name: '  Trimmed name  ' }));
        expect(await connection.execute(sql, [id])).toEqual([
          { name: 'Trimmed name' },
        ]);
      }
    }

    for (const query of [
      'mutation($id: ID!) { userBan(id: $id, input: null) { id } }',
      'mutation { currentUserDelete(input: null) { success } }',
    ]) {
      const rejected = await gql(query, {
        cookies: owner.cookies,
        variables: { id: user.user.id },
      });
      expect(rejected.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        }),
      ]);
    }
    expect(
      await connection.execute('select banned from "user" where id = ?', [
        user.user.id,
      ]),
    ).toEqual([{ banned: false }]);
    expect(
      await connection.execute('select id from "user" where id = ?', [
        owner.user.id,
      ]),
    ).toEqual([{ id: owner.user.id }]);
    const banned = await gql('mutation($id: ID!) { userBan(id: $id) { id } }', {
      cookies: owner.cookies,
      variables: { id: user.user.id },
    });
    expectNoGraphQLErrors(banned);
    expect(banned.body.data.userBan).toEqual({ id: user.user.id });
    expect(
      await connection.execute('select banned from "user" where id = ?', [
        user.user.id,
      ]),
    ).toEqual([{ banned: true }]);
  });
});
