import assert from 'node:assert/strict';

import type request from 'supertest';
import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
  uniqueEmail,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace invitations (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    setWorkspaceMemberRoles,
    createWorkspaceInvitation,
    createWorkspaceApiKey,
    raceWithWorkspaceLock,
  } = createWorkspaceAuthHelpers(ctx);

  it('returns ID-only invitation results without requiring access to the inviter profile', async () => {
    const owner = await createAuthenticatedUser(
      'WorkspaceInvitation payload owner',
    );
    const recipient = await createAuthenticatedUser(
      'WorkspaceInvitation recipient',
    );
    const administrator = await createAuthenticatedUser(
      'WorkspaceInvitation administrator',
    );
    const workspace = await createWorkspace(
      owner,
      'WorkspaceInvitation payloads',
    );
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      administrator.email,
    );
    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['ADMIN']);
    for (const action of ['reject', 'cancel'] as const) {
      const invitation = await createWorkspaceInvitation(owner, workspace.id, {
        email: recipient.email,
        roles: ['MEMBER'],
      });
      const operation =
        action === 'reject'
          ? 'workspaceInvitationReject'
          : 'workspaceInvitationCancel';
      const response = await gql(
        `mutation ($id: ID!) { ${operation}(id: $id) { __typename id } }`,
        {
          cookies:
            action === 'reject' ? recipient.cookies : administrator.cookies,
          ...(action === 'cancel' ? { workspaceId: workspace.id } : {}),
          variables: { id: invitation.id },
        },
      );
      expectNoGraphQLErrors(response);
      expect(response.body.data[operation]).toEqual({
        __typename:
          action === 'reject'
            ? 'WorkspaceInvitationRejectPayload'
            : 'WorkspaceInvitationCancelPayload',
        id: invitation.id,
      });
      expect(
        await ctx.migrationOrm.em.execute(
          'select status from workspace_invitation where id = ?',
          [invitation.id],
        ),
      ).toEqual([{ status: action === 'reject' ? 'rejected' : 'canceled' }]);
    }
  });

  it.each(['member', 'invitation', 'acceptance'] as const)(
    'blocks %s after a concurrent workspace deletion',
    async (kind) => {
      const owner = await createAuthenticatedUser('Deletion Race Owner');
      const invitee = await createAuthenticatedUser('Deletion Race Invitee');
      const workspace = await createWorkspace(owner, 'Deletion Race');
      const invitation =
        kind === 'acceptance'
          ? await createWorkspaceInvitation(owner, workspace.id, {
              email: invitee.email,
              roles: ['MEMBER'],
            })
          : null;
      const createOperations = {
        member: () =>
          gql(
            `mutation ($input: WorkspaceMemberAddInput!) { workspaceMemberAdd(input: $input) { id } }`,
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: { input: { email: invitee.email } },
            },
          ),
        invitation: () =>
          gql(
            `mutation ($input: WorkspaceInvitationCreateInput!) { workspaceInvitationCreate(input: $input) { id } }`,
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: {
                input: { email: invitee.email, roles: ['MEMBER'] },
              },
            },
          ),
        acceptance: () =>
          gql(
            `mutation ($invitationId: ID!) { workspaceInvitationAccept(id: $invitationId) { id } }`,
            {
              cookies: invitee.cookies,
              variables: { invitationId: invitation?.id },
            },
          ),
      };
      const responses = await raceWithWorkspaceLock(workspace.id, [
        () =>
          gql(
            'mutation ($workspaceId: ID!) { workspaceDelete(id: $workspaceId) { id } }',
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
            },
          ),
        createOperations[kind],
      ]);
      expectNoGraphQLErrors(responses[0]);
      expect(responses[1].body.errors).toEqual([
        expect.objectContaining({
          message: 'Workspace not found',
        }),
      ]);
      const connection = ctx.migrationOrm.em.getConnection();
      expect(
        await connection.execute(
          'select user_id from workspace_member where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([]);
      expect(
        await connection.execute(
          'select status from workspace_invitation where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([]);
    },
    20_000,
  );

  it('rechecks invitee identity after waiting for the workspace lock', async () => {
    const owner = await createAuthenticatedUser('Invite Race Owner');
    const workspace = await createWorkspace(owner, 'Invite Identity Race');
    const email = uniqueEmail('late-registration');
    const connection = ctx.migrationOrm.em.getConnection();
    let pending: Promise<request.Response> | undefined;
    try {
      await connection.transactional(async (transaction) => {
        await connection.execute(
          'select id from workspace where id = ? for update',
          [workspace.id],
          'all',
          transaction,
        );
        pending = Promise.resolve(
          gql(
            'mutation ($input: WorkspaceInvitationCreateInput!) { workspaceInvitationCreate(input: $input) { id } }',
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: { input: { email, roles: ['MEMBER'] } },
            },
          ),
        );
        await vi.waitFor(
          async () => {
            const [waiting] = await connection.execute<{ count: number }[]>(
              `select count(*)::int as count from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query like '%"workspace"%'`,
            );
            expect(waiting.count).toBe(1);
          },
          { timeout: 5000, interval: 20 },
        );
        const user = await createAuthenticatedUser(
          'Late Registered WorkspaceMember',
          email,
        );
        await connection.execute(
          'insert into workspace_member (id, user_id, workspace_id, name) values (?, ?, ?, ?)',
          [uuidv7(), user.user.id, workspace.id, 'Late WorkspaceMember'],
          'run',
          transaction,
        );
      });
      const response = await pending;
      assert.ok(response, 'Expected the invitation response');
      expect(response.body.errors).toEqual([
        expect.objectContaining({ message: 'User is already a member' }),
      ]);
      expect(
        await connection.execute(
          'select id from workspace_invitation where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([]);
    } finally {
      await pending;
    }
  }, 20_000);

  it.each(['add', 'accept'] as const)(
    'keeps invitations terminal when %s wins a concurrent membership creation',
    async (first) => {
      const owner = await createAuthenticatedUser(
        'WorkspaceMembership Race Owner',
      );
      const invitee = await createAuthenticatedUser(
        'WorkspaceMembership Race Invitee',
      );
      const workspace = await createWorkspace(
        owner,
        'WorkspaceMembership Race',
      );
      const invitation = await createWorkspaceInvitation(owner, workspace.id, {
        email: invitee.email,
        roles: ['MEMBER'],
      });
      const operations = {
        add: () =>
          gql(
            `mutation ($input: WorkspaceMemberAddInput!) { workspaceMemberAdd(input: $input) { id } }`,
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: { input: { email: invitee.email } },
            },
          ),
        accept: () =>
          gql(
            `mutation ($invitationId: ID!) { workspaceInvitationAccept(id: $invitationId) { id } }`,
            {
              cookies: invitee.cookies,
              variables: { invitationId: invitation.id },
            },
          ),
      };
      const responses = await raceWithWorkspaceLock(workspace.id, [
        operations[first],
        operations[first === 'add' ? 'accept' : 'add'],
      ]);
      expectNoGraphQLErrors(responses[0]);
      expect(responses[1].body.errors).toEqual([
        expect.objectContaining({
          message:
            first === 'add'
              ? 'Workspace invitation is not pending'
              : 'User is already a member',
        }),
      ]);
      const connection = ctx.migrationOrm.em.getConnection();
      expect(
        await connection.execute(
          'select user_id from workspace_member where workspace_id = ? and user_id = ?',
          [workspace.id, invitee.user.id],
        ),
      ).toEqual([{ user_id: invitee.user.id }]);
      expect(
        await connection.execute(
          'select status from workspace_invitation where id = ?',
          [invitation.id],
        ),
      ).toEqual([{ status: first === 'add' ? 'canceled' : 'accepted' }]);
      const pending = await gql(
        'query { currentUser { invitations(first: 20) { edges { node { id } } } } }',
        { cookies: invitee.cookies },
      );
      expectNoGraphQLErrors(pending);
      expect(pending.body.data.currentUser.invitations.edges).toEqual([]);
    },
    20_000,
  );

  it('paginates invitation fields without escaping their parent authorization scope', async () => {
    const owner = await createAuthenticatedUser(
      'WorkspaceInvitation Page Owner',
    );
    const recipient = await createAuthenticatedUser(
      'WorkspaceInvitation Page Recipient',
    );
    const workspaces = await Promise.all([
      createWorkspace(owner, 'WorkspaceInvitation Page A'),
      createWorkspace(owner, 'WorkspaceInvitation Page B'),
    ]);
    const invitations = [];
    for (const workspace of workspaces) {
      invitations.push(
        await createWorkspaceInvitation(owner, workspace.id, {
          email: recipient.email,
          roles: ['MEMBER'],
        }),
      );
    }
    const unrelated = await createWorkspaceInvitation(owner, workspaces[0].id, {
      email: 'other-invitation-recipient@example.com',
      roles: ['MEMBER'],
    });
    const userQuery = `query($after: String, $before: String, $first: Int, $last: Int, $filter: WorkspaceInvitationFilter) {
      currentUser { invitations(first: $first, last: $last, after: $after, before: $before, filter: $filter) {
        edges { node { id } }
        pageInfo { startCursor endCursor hasNextPage hasPreviousPage }
      } }
    }`;
    const first = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 1 },
    });
    expectNoGraphQLErrors(first);
    const firstPage = first.body.data.currentUser.invitations;
    expect(firstPage.edges).toHaveLength(1);
    expect(firstPage.pageInfo.hasNextPage).toBe(true);
    const second = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 1, after: firstPage.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(second);
    const secondPage = second.body.data.currentUser.invitations;
    expect(secondPage.pageInfo.hasNextPage).toBe(false);
    expect(
      [...firstPage.edges, ...secondPage.edges]
        .map(({ node }: { node: { id: string } }) => node.id)
        .sort(),
    ).toEqual(invitations.map(({ id }) => id).sort());
    const previous = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { last: 1, before: secondPage.pageInfo.startCursor },
    });
    expectNoGraphQLErrors(previous);
    expect(previous.body.data.currentUser.invitations.edges).toEqual(
      firstPage.edges,
    );
    const override = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 20, filter: { email: { $eq: unrelated.email } } },
    });
    expectNoGraphQLErrors(override);
    expect(override.body.data.currentUser.invitations.edges).toHaveLength(0);

    const scoped = await gql(
      `query($filter: WorkspaceInvitationFilter) {
      selectedWorkspace { invitations(first: 1, filter: $filter) { edges { node { id } } pageInfo { hasNextPage } } }
    }`,
      {
        cookies: owner.cookies,
        workspaceId: workspaces[0].id,
        variables: { filter: { status: { $eq: 'pending' } } },
      },
    );
    expectNoGraphQLErrors(scoped);
    expect(scoped.body.data.selectedWorkspace.invitations.edges).toHaveLength(
      1,
    );
    expect(
      scoped.body.data.selectedWorkspace.invitations.pageInfo.hasNextPage,
    ).toBe(true);

    for (const field of ['invitations', 'members']) {
      const wrongWorkspace = await gql(
        `query($id: ID!) { workspace(id: $id) { ${field}(first: 1) { edges { node { id } } } } }`,
        {
          cookies: owner.cookies,
          workspaceId: workspaces[0].id,
          variables: { id: workspaces[1].id },
        },
      );
      expect(wrongWorkspace.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    }
    await ctx.migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        owner.user.id,
      ]);
    for (const field of ['invitations', 'workspaces', 'apiKeys']) {
      const wrongUser = await gql(
        `query($id: ID!) { user(id: $id) { ${field}(first: 1) { edges { node { id } } } } }`,
        {
          cookies: owner.cookies,
          variables: { id: recipient.user.id },
        },
      );
      expect(wrongUser.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    }
    await ctx.migrationOrm.em
      .getConnection()
      .execute(
        "update workspace_invitation set expires_at = now() - interval '1 day' where id = ?",
        [invitations[0].id],
      );
    const unexpired = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 20 },
    });
    expectNoGraphQLErrors(unexpired);
    expect(unexpired.body.data.currentUser.invitations.edges).toEqual([
      { node: { id: invitations[1].id } },
    ]);
  });

  it('reads invitations with a member API key while preserving workspace RLS', async () => {
    const owner = await createAuthenticatedUser(
      'WorkspaceInvitation API Owner',
    );
    const workspace = await createWorkspace(
      owner,
      'WorkspaceInvitation API Workspace',
    );
    const otherWorkspace = await createWorkspace(
      owner,
      'Other WorkspaceInvitation Workspace',
    );
    const invitation = await createWorkspaceInvitation(owner, workspace.id, {
      email: uniqueEmail('API invitee'),
      roles: ['MEMBER'],
    });
    const otherWorkspaceInvitation = await createWorkspaceInvitation(
      owner,
      otherWorkspace.id,
      {
        email: uniqueEmail('Other API invitee'),
        roles: ['MEMBER'],
      },
    );
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'WorkspaceInvitation reader',
      permissions: ['WORKSPACE_MEMBER__INVITE'],
    });
    const response = await gql(
      /* GraphQL */ `
        query WorkspaceInvitations($id: ID!, $otherId: ID!) {
          own: workspaceInvitation(id: $id) {
            id
            email
            workspace {
              id
            }
          }
          other: workspaceInvitation(id: $otherId) {
            id
          }
        }
      `,
      {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
        variables: { id: invitation.id, otherId: otherWorkspaceInvitation.id },
      },
    );
    expectNoGraphQLErrors(response);
    expect(response.body.data).toEqual({
      own: {
        id: invitation.id,
        email: invitation.email,
        workspace: { id: workspace.id },
      },
      other: null,
    });
  });

  it('rejects invitations to an existing login identity despite private or stale member profiles', async () => {
    const owner = await createAuthenticatedUser('WorkspaceInvitation owner');
    const target = await createAuthenticatedUser('Existing invitee');
    const workspace = await createWorkspace(
      owner,
      'WorkspaceInvitation identity',
    );
    const member = await addWorkspaceMember(owner, workspace.id, target.email);
    const loginEmail = uniqueEmail('Changed login');
    const connection = ctx.migrationOrm.em.getConnection();
    await connection.execute('update "user" set email = ? where id = ?', [
      loginEmail,
      target.user.id,
    ]);

    // Workspace ownership does not grant access to the user's private profile.
    const hidden = await gql(
      'query ($id: ID!) { workspaceMember(id: $id) { user { id email } } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: member.id },
      },
    );
    expectGraphQLError(hidden);
    expect(hidden.body.data.workspaceMember.user).toBeNull();

    for (const [email, status] of [
      [target.email, 'ACTIVE'],
      [null, 'DISABLED'],
    ] as const) {
      expectNoGraphQLErrors(
        await gql(
          'mutation ($id: ID!, $input: WorkspaceMemberUpdateInput!) { workspaceMemberUpdate(id: $id, input: $input) { id } }',
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: { id: member.id, input: { email, status } },
          },
        ),
      );
      const rejected = await gql(
        'mutation ($input: WorkspaceInvitationCreateInput!) { workspaceInvitationCreate(input: $input) { id } }',
        {
          cookies: owner.cookies,
          workspaceId: workspace.id,
          variables: {
            input: {
              email: loginEmail.toUpperCase(),
              roles: ['MEMBER'],
            },
          },
        },
      );
      expect(rejected.body.errors).toEqual([
        expect.objectContaining({ message: 'User is already a member' }),
      ]);
    }
    expect(
      await connection.execute(
        'select id from workspace_invitation where workspace_id = ?',
        [workspace.id],
      ),
    ).toEqual([]);
  });

  it.each([false, true])(
    'accepts an invitation when its email is only another member contact address (registered: %s)',
    async (registered) => {
      const owner = await createAuthenticatedUser('Contact collision owner');
      const workspace = await createWorkspace(owner, 'Contact collision');
      const email = uniqueEmail('Contact collision invitee');
      let invitee = registered
        ? await createAuthenticatedUser('Registered invitee', email)
        : null;
      if (invitee) {
        await createWorkspace(invitee, 'Different membership');
      }
      const connection = ctx.migrationOrm.em.getConnection();
      await connection.execute(
        'update workspace_member set email = ? where workspace_id = ? and user_id = ?',
        [email, workspace.id, owner.user.id],
      );
      const invitation = await createWorkspaceInvitation(owner, workspace.id, {
        email,
        roles: ['MEMBER'],
      });
      if (!invitee) {
        expect(
          await connection.execute('select id from "user" where email = ?', [
            email,
          ]),
        ).toEqual([]);
        invitee = await createAuthenticatedUser('New invitee', email);
      }
      const accepted = await gql(
        'mutation ($invitationId: ID!) { workspaceInvitationAccept(id: $invitationId) { id memberId workspaceId } }',
        {
          cookies: invitee.cookies,
          variables: { invitationId: invitation.id },
        },
      );
      expectNoGraphQLErrors(accepted);
      expect(accepted.body.data.workspaceInvitationAccept).toEqual({
        id: invitation.id,
        memberId: expect.any(String),
        workspaceId: workspace.id,
      });
      expect(
        await connection.execute(
          'select email from workspace_member where id = ?',
          [accepted.body.data.workspaceInvitationAccept.memberId],
        ),
      ).toEqual([{ email }]);
      expect(
        await connection.execute(
          'select status from workspace_invitation where id = ?',
          [invitation.id],
        ),
      ).toEqual([{ status: 'accepted' }]);
      // Editing a contact address must allow sharing another member's email too.
      for (const contactEmail of [null, email.toUpperCase()]) {
        const updated = await gql(
          'mutation ($id: ID!, $input: WorkspaceMemberUpdateInput!) { workspaceMemberUpdate(id: $id, input: $input) { id } }',
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: {
              id: accepted.body.data.workspaceInvitationAccept.memberId,
              input: { email: contactEmail },
            },
          },
        );
        expectNoGraphQLErrors(updated);
        expect(
          await connection.execute(
            'select email from workspace_member where id = ?',
            [updated.body.data.workspaceMemberUpdate.id],
          ),
        ).toEqual([{ email: contactEmail === null ? null : email }]);
      }
      const members = await connection.execute<{ user_id: string }[]>(
        'select user_id from workspace_member where workspace_id = ?',
        [workspace.id],
      );
      expect(members.map((member) => member.user_id).sort()).toEqual(
        [owner.user.id, invitee.user.id].sort(),
      );
    },
  );
});
