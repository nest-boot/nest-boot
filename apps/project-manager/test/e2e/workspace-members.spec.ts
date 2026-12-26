import assert from 'node:assert/strict';

import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace members (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    setWorkspaceMemberRoles,
    setWorkspaceMemberPermissions,
    createWorkspaceInvitation,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('allows multiple owners through role updates without an ownership-transfer endpoint', async () => {
    const owner = await createAuthenticatedUser('Role Owner');
    const secondOwner = await createAuthenticatedUser('Second Owner');
    const workspace = await createWorkspace(owner, 'Multiple Owners');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      secondOwner.email,
    );
    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['OWNER']);
    const connection = ctx.migrationOrm.em.getConnection();
    const owners = await connection.execute<{ id: string; user_id: string }[]>(
      `select id, user_id from workspace_member where workspace_id = ? and 'owner' = any(roles)`,
      [workspace.id],
    );
    expect(owners.map(({ user_id }) => user_id).sort()).toEqual(
      [owner.user.id, secondOwner.user.id].sort(),
    );
    const original = owners.find(({ user_id }) => user_id === owner.user.id);
    assert.ok(original, 'Expected the original workspace owner');
    await setWorkspaceMemberRoles(secondOwner, workspace.id, original.id, [
      'ADMIN',
    ]);

    const denied = await gql(
      'mutation ($id: ID!, $input: WorkspaceMemberRolesSetInput!) { workspaceMemberRolesSet(id: $id, input: $input) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: original.id, input: { roles: ['OWNER'] } },
      },
    );
    expectGraphQLError(denied);
    expect(denied.body.errors[0].message).toContain(
      'Workspace permissions exceed issuer permissions',
    );
    const remainingOwners = await connection.execute<{ user_id: string }[]>(
      `select user_id from workspace_member where workspace_id = ? and 'owner' = any(roles)`,
      [workspace.id],
    );
    expect(remainingOwners).toEqual([{ user_id: secondOwner.user.id }]);
  });

  it.each(['disable', 'remove', 'leave'] as const)(
    'allows %s of an owner without deleting the workspace',
    async (action) => {
      const owner = await createAuthenticatedUser('Lifecycle Owner');
      const admin = await createAuthenticatedUser('Lifecycle Admin');
      const workspace = await createWorkspace(owner, 'Owner lifecycle');
      const adminWorkspaceMember = await addWorkspaceMember(
        owner,
        workspace.id,
        admin.email,
      );
      await setWorkspaceMemberRoles(
        owner,
        workspace.id,
        adminWorkspaceMember.id,
        ['ADMIN'],
      );
      const current = await gql('query { currentWorkspaceMember { id } }', {
        cookies: owner.cookies,
        workspaceId: workspace.id,
      });
      expectNoGraphQLErrors(current);
      const id = current.body.data.currentWorkspaceMember.id as string;
      const query =
        action === 'disable'
          ? 'mutation($id: ID!) { workspaceMemberUpdate(id: $id, input: { status: DISABLED }) { id } }'
          : action === 'remove'
            ? 'mutation($id: ID!) { workspaceMemberRemove(id: $id) { id } }'
            : 'mutation { workspaceLeave { memberId } }';
      if (action !== 'leave') {
        const ordinary = await createAuthenticatedUser(
          'Unprivileged WorkspaceMember',
        );
        await addWorkspaceMember(owner, workspace.id, ordinary.email);
        expectGraphQLError(
          await gql(query, {
            cookies: ordinary.cookies,
            workspaceId: workspace.id,
            variables: { id },
          }),
        );
      }
      const result = await gql(query, {
        cookies: action === 'leave' ? owner.cookies : admin.cookies,
        workspaceId: workspace.id,
        variables: { id },
      });
      expectNoGraphQLErrors(result);
      const rows = await ctx.migrationOrm.em
        .getConnection()
        .execute<
          { status: string }[]
        >('select status from workspace_member where id = ?', [id]);
      expect(rows).toEqual(
        action === 'disable' ? [{ status: 'DISABLED' }] : [],
      );
      const [retained] = await ctx.migrationOrm.em
        .getConnection()
        .execute<
          { id: string }[]
        >('select id from workspace where id = ?', [workspace.id]);
      expect(retained.id).toBe(workspace.id);
    },
  );

  it('returns forbidden when leaving without a current member', async () => {
    const user = await createAuthenticatedUser('Non WorkspaceMember');
    const owner = await createAuthenticatedUser('Other Owner');
    const workspace = await createWorkspace(owner, 'Other Workspace');
    for (const workspaceId of [undefined, workspace.id]) {
      const response = await gql('mutation { workspaceLeave { memberId } }', {
        cookies: user.cookies,
        workspaceId,
      });
      expect(response.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        }),
      ]);
    }
  });

  it('manages members, invite acceptance, and member removal through real auth', async () => {
    const owner = await createAuthenticatedUser('WorkspaceMember Owner');
    const memberUser = await createAuthenticatedUser('WorkspaceMember Target');
    const invitee = await createAuthenticatedUser('Invite Target');
    const wrongInvitee = await createAuthenticatedUser('Wrong Invite Target');
    const workspace = await createWorkspace(owner, 'WorkspaceMember Workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      memberUser.email,
    );

    const roleCatalog = await gql(
      /* GraphQL */ `
        query WorkspaceRoleCatalog {
          workspaceRoles {
            role
            grantable
          }
          workspacePermissions {
            permission
            grantable
          }
        }
      `,
      { cookies: owner.cookies, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(roleCatalog);
    expect(roleCatalog.body.data.workspaceRoles).toEqual(
      expect.arrayContaining(
        ['OWNER', 'ADMIN', 'MEMBER'].map((role) => ({
          role,
          grantable: true,
        })),
      ),
    );
    expect(roleCatalog.body.data.workspacePermissions).toContainEqual({
      permission: 'WORKSPACE_MEMBER__SET_PERMISSIONS',
      grantable: true,
    });

    const currentWorkspaceMember = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            id
            name
            email
            roles
            status
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(currentWorkspaceMember);
    expect(
      currentWorkspaceMember.body.data.currentWorkspaceMember,
    ).toMatchObject({
      id: member.id,
      roles: ['MEMBER'],
      status: 'ACTIVE',
      name: memberUser.user.name,
      email: memberUser.email,
    });

    const deniedWithoutAbility = await gql(
      'mutation ($id: ID!, $input: WorkspaceMemberPermissionsSetInput!) { workspaceMemberPermissionsSet(id: $id, input: $input) { id } }',
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: { id: member.id, input: { permissions: [] } },
      },
    );
    expectGraphQLError(deniedWithoutAbility);

    const updatedWorkspaceMember = await setWorkspaceMemberPermissions(
      owner,
      workspace.id,
      member.id,
      ['WORKSPACE__UPDATE', 'WORKSPACE_MEMBER__SET_PERMISSIONS'],
    );

    expect(updatedWorkspaceMember.permissions).toEqual([
      'WORKSPACE__UPDATE',
      'WORKSPACE_MEMBER__SET_PERMISSIONS',
    ]);

    const memberPermissions = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            permissions
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(memberPermissions);
    expect(memberPermissions.body.data.currentWorkspaceMember).toEqual({
      permissions: ['WORKSPACE__UPDATE', 'WORKSPACE_MEMBER__SET_PERMISSIONS'],
    });

    // A member's explicit permission-setting ability, not the owner role, permits grants.
    expect(
      await setWorkspaceMemberPermissions(memberUser, workspace.id, member.id, [
        'WORKSPACE__UPDATE',
        'WORKSPACE_MEMBER__SET_PERMISSIONS',
      ]),
    ).toMatchObject({
      permissions: ['WORKSPACE__UPDATE', 'WORKSPACE_MEMBER__SET_PERMISSIONS'],
    });

    const rejectedPermissionEscalation = await gql(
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
        cookies: memberUser.cookies,
        variables: {
          id: member.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        },
        workspaceId: workspace.id,
      },
    );

    expectGraphQLError(rejectedPermissionEscalation);
    expect(rejectedPermissionEscalation.body.errors[0].message).toContain(
      'Workspace permissions exceed issuer permissions',
    );

    const rejectedWorkspaceMemberAdd = await gql(
      /* GraphQL */ `
        mutation WorkspaceMemberAdd($input: WorkspaceMemberAddInput!) {
          workspaceMemberAdd(input: $input) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            email: invitee.email,
          },
        },
      },
    );

    expectGraphQLError(rejectedWorkspaceMemberAdd);

    const invite = await createWorkspaceInvitation(owner, workspace.id, {
      email: invitee.email,
      roles: ['MEMBER'],
    });

    const invitationById = await gql(
      /* GraphQL */ `
        query WorkspaceInvitation($id: ID!) {
          workspaceInvitation(id: $id) {
            id
            email
            roles
            status
            expiresAt
            workspace {
              id
              name
            }
          }
        }
      `,
      {
        cookies: invitee.cookies,
        variables: {
          id: invite.id,
        },
      },
    );

    expectNoGraphQLErrors(invitationById);
    const privateInviter = await gql(
      'query($id: ID!) { workspaceInvitation(id: $id) { inviter { name email } } }',
      { cookies: invitee.cookies, variables: { id: invite.id } },
    );
    expectGraphQLError(privateInviter);
    expect(privateInviter.body.data?.workspaceInvitation ?? null).toBeNull();
    const hiddenWorkspaceInvitation = await gql(
      'query($id: ID!) { workspaceInvitation(id: $id) { id } }',
      {
        cookies: wrongInvitee.cookies,
        workspaceId: workspace.id,
        variables: { id: invite.id },
      },
    );
    expectNoGraphQLErrors(hiddenWorkspaceInvitation);
    expect(hiddenWorkspaceInvitation.body.data.workspaceInvitation).toBeNull();
    expect(invitationById.body.data.workspaceInvitation).toMatchObject({
      id: invite.id,
      email: invitee.email,
      roles: ['MEMBER'],
      status: 'PENDING',
      workspace,
    });

    const rejectedWrongEmail = await gql(
      /* GraphQL */ `
        mutation WorkspaceInvitationAccept($invitationId: ID!) {
          workspaceInvitationAccept(id: $invitationId) {
            id
          }
        }
      `,
      {
        cookies: wrongInvitee.cookies,
        variables: {
          invitationId: invite.id,
        },
      },
    );

    expectGraphQLError(rejectedWrongEmail);

    const invalidAcceptance = await gql(
      'mutation($id: ID!) { workspaceInvitationAccept(id: $id) { invitation { inviter { id } } } }',
      { cookies: invitee.cookies, variables: { id: invite.id } },
    );
    expect(invalidAcceptance.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            'Cannot query field "invitation" on type "WorkspaceInvitationAcceptPayload"',
          ),
        }),
      ]),
    );
    expect(
      await ctx.migrationOrm.em
        .getConnection()
        .execute('select status from workspace_invitation where id = ?', [
          invite.id,
        ]),
    ).toEqual([{ status: 'PENDING' }]);
    expect(
      await ctx.migrationOrm.em
        .getConnection()
        .execute(
          'select id from workspace_member where workspace_id = ? and user_id = ?',
          [workspace.id, invitee.user.id],
        ),
    ).toEqual([]);

    const accepted = await gql(
      /* GraphQL */ `
        mutation WorkspaceInvitationAccept($invitationId: ID!) {
          workspaceInvitationAccept(id: $invitationId) {
            id
            memberId
            workspaceId
          }
        }
      `,
      {
        cookies: invitee.cookies,
        variables: {
          invitationId: invite.id,
        },
      },
    );

    expectNoGraphQLErrors(accepted);
    expect(accepted.body.data.workspaceInvitationAccept).toEqual({
      id: invite.id,
      memberId: expect.any(String),
      workspaceId: workspace.id,
    });
    const acceptedWorkspaceMemberId =
      accepted.body.data.workspaceInvitationAccept.memberId;
    expect(
      await ctx.migrationOrm.em
        .getConnection()
        .execute('select status from workspace_invitation where id = ?', [
          invite.id,
        ]),
    ).toEqual([{ status: 'ACCEPTED' }]);
    expect(
      await ctx.migrationOrm.em
        .getConnection()
        .execute(
          'select roles, status, user_id from workspace_member where id = ?',
          [acceptedWorkspaceMemberId],
        ),
    ).toEqual([
      { roles: ['member'], status: 'ACTIVE', user_id: invitee.user.id },
    ]);

    const removed = await gql(
      /* GraphQL */ `
        mutation WorkspaceMemberRemove($id: ID!) {
          workspaceMemberRemove(id: $id) {
            __typename
            id
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: acceptedWorkspaceMemberId,
        },
      },
    );

    expectNoGraphQLErrors(removed);
    expect(removed.body.data.workspaceMemberRemove).toEqual({
      __typename: 'WorkspaceMemberRemovePayload',
      id: acceptedWorkspaceMemberId,
    });

    const rejectedRemovedWorkspaceMember = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            id
          }
        }
      `,
      {
        cookies: invitee.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(rejectedRemovedWorkspaceMember);
    expect(
      rejectedRemovedWorkspaceMember.body.data.currentWorkspaceMember,
    ).toBeNull();

    const left = await gql(
      'mutation { workspaceLeave { __typename memberId } }',
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );
    expectNoGraphQLErrors(left);
    expect(left.body.data.workspaceLeave).toEqual({
      __typename: 'WorkspaceLeavePayload',
      memberId: member.id,
    });
    const afterLeaving = await gql('query { currentWorkspaceMember { id } }', {
      cookies: memberUser.cookies,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(afterLeaving);
    expect(afterLeaving.body.data.currentWorkspaceMember).toBeNull();
  });

  it('keeps member writes, invitation management, and grant setters independent', async () => {
    const owner = await createAuthenticatedUser('Explicit permission owner');
    const target = await createAuthenticatedUser('Explicit permission target');
    const workspace = await createWorkspace(
      owner,
      'Explicit permission workspace',
    );
    const member = await addWorkspaceMember(owner, workspace.id, target.email);
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'WorkspaceMember writer',
      permissions: ['WORKSPACE_MEMBER__WRITE'],
    });
    const auth = {
      bearerToken: key.apiKey,
      workspaceId: workspace.id,
      variables: { id: member.id },
    };
    expectNoGraphQLErrors(
      await gql(
        'mutation($id: ID!) { workspaceMemberUpdate(id: $id, input: { name: "Updated" }) { id } }',
        auth,
      ),
    );
    for (const operation of [
      'workspaceMemberRolesSet(id: $id, input: { roles: [MEMBER] })',
      'workspaceMemberPermissionsSet(id: $id, input: { permissions: [] })',
    ]) {
      const response = await gql(
        `mutation($id: ID!) { ${operation} { id } }`,
        auth,
      );
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }
    for (const query of [
      'query { workspaceMember(id: "missing") { id } }',
      'query { workspaceInvitation(id: "missing") { id } }',
    ]) {
      const response = await gql(query, {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
      });
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }
    expect(
      await ctx.migrationOrm.em.execute(
        'select roles, permissions from workspace_member where id = ?',
        [member.id],
      ),
    ).toEqual([{ roles: ['member'], permissions: [] }]);
  });

  it('shares member profiles without exposing or synchronizing private user profiles', async () => {
    const owner = await createAuthenticatedUser('Profile owner');
    const user = await createAuthenticatedUser('Original member profile');
    const peer = await createAuthenticatedUser('Workspace peer');
    const workspace = await createWorkspace(owner, 'Profile workspace');
    const member = await addWorkspaceMember(owner, workspace.id, user.email);
    await addWorkspaceMember(owner, workspace.id, peer.email);
    expectNoGraphQLErrors(
      await gql(
        'mutation { currentUserUpdate(input: { name: "Private renamed profile" }) }',
        { cookies: user.cookies },
      ),
    );
    const update = await gql(
      'mutation ($id: ID!, $input: WorkspaceMemberUpdateInput!) { workspaceMemberUpdate(id: $id, input: $input) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: member.id,
          input: {
            name: 'Shared member profile',
            email: 'workspace-contact@example.test',
          },
        },
      },
    );
    expectNoGraphQLErrors(update);
    const query = `query ($query: String) {
      selectedWorkspace {
        members(first: 10, query: $query) { edges { node { id name email } } }
        membersCount(query: $query) { count precision }
      }
    }`;
    for (const viewer of [owner, peer]) {
      const options = { cookies: viewer.cookies, workspaceId: workspace.id };
      const visible = await gql(query, {
        ...options,
        variables: { query: 'Shared*' },
      });
      expectNoGraphQLErrors(visible);
      expect(visible.body.data.selectedWorkspace.membersCount).toEqual({
        count: 1,
        precision: 'EXACT',
      });
      expect(visible.body.data.selectedWorkspace.members).toEqual({
        edges: [
          {
            node: {
              id: member.id,
              name: 'Shared member profile',
              email: 'workspace-contact@example.test',
            },
          },
        ],
      });
      for (const search of ['Private*', user.email]) {
        const hidden = await gql(query, {
          ...options,
          variables: { query: search },
        });
        expectNoGraphQLErrors(hidden);
        expect(hidden.body.data.selectedWorkspace.members.edges).toHaveLength(
          0,
        );
        expect(hidden.body.data.selectedWorkspace.membersCount).toEqual({
          count: 0,
          precision: 'EXACT',
        });
      }
      const hiddenUser = await gql(
        'query ($id: ID!) { workspaceMember(id: $id) { name email user { name email } } }',
        { ...options, variables: { id: member.id } },
      );
      expectGraphQLError(hiddenUser);
      expect(hiddenUser.body.data.workspaceMember.user).toBeNull();
      expect(hiddenUser.body.data.workspaceMember.name).toBe(
        'Shared member profile',
      );
    }
    const ownProfile = await gql('query { currentUser { name email } }', {
      cookies: user.cookies,
    });
    expectNoGraphQLErrors(ownProfile);
    expect(ownProfile.body.data.currentUser).toEqual({
      name: 'Private renamed profile',
      email: user.email,
    });

    const foreign = await createWorkspace(owner, 'Other workspace');
    const invisibleWorkspaceMember = await gql(
      'query ($id: ID!) { workspaceMember(id: $id) { name email } }',
      {
        cookies: owner.cookies,
        workspaceId: foreign.id,
        variables: { id: member.id },
      },
    );
    expectNoGraphQLErrors(invisibleWorkspaceMember);
    expect(invisibleWorkspaceMember.body.data.workspaceMember).toBeNull();

    await ctx.migrationOrm.em
      .getConnection()
      .execute(
        'update "user" set permissions = array[\'admin.user:read\']::text[] where id = ?',
        [owner.user.id],
      );
    const administrator = await gql(
      'query ($id: ID!) { workspaceMember(id: $id) { user { name email } } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: member.id },
      },
    );
    expectNoGraphQLErrors(administrator);
    expect(administrator.body.data.workspaceMember.user).toEqual({
      name: 'Private renamed profile',
      email: user.email,
    });
  });
});
