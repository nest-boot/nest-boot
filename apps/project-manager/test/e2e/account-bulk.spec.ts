import { getAuthAbility, User } from '@nest-boot/auth';
import { JobAuthService } from '@nest-boot/auth/queue';
import { RequestContext } from '@nest-boot/request-context';
import { ModuleRef } from '@nestjs/core';

import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const ban = `mutation($filter: UserFilter, $query: String, $input: UserBanInput) {
  userBulkBan(filter: $filter, query: $query, input: $input) { job { id } }
}`;
const unban = `mutation($filter: UserFilter) {
  userBulkUnban(filter: $filter) { job { id } }
}`;
const revoke = `mutation($filter: UserApiKeyFilter, $query: String) {
  userApiKeyBulkRevoke(filter: $filter, query: $query) { job { id } }
}`;
const accept = `mutation($filter: WorkspaceInvitationFilter) {
  workspaceInvitationBulkAccept(filter: $filter) { job { id } }
}`;
const reject = `mutation($filter: WorkspaceInvitationFilter) {
  workspaceInvitationBulkReject(filter: $filter) { job { id } }
}`;

describe('Account batches without a current workspace', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createUserApiKey,
    createWorkspace,
    createWorkspaceInvitation,
  } = createWorkspaceAuthHelpers(ctx);

  /** @returns An administrator with no selected workspace. */
  async function createAdmin() {
    const admin = await createAuthenticatedUser('Batch administrator');
    await ctx.migrationOrm.em.execute(
      `update "user" set roles=array['admin'] where id=?`,
      [admin.user.id],
    );
    return admin;
  }

  /**
   * Starts both workers after the test finishes changing the submitter.
   * @param cookies - Session cookies for the submitting user.
   * @param id - Persisted history ID.
   * @param status - Expected terminal state.
   */
  async function waitForJob(
    cookies: string[],
    id: string,
    status = 'COMPLETED',
  ) {
    await ctx.startWorker(['bulk', 'job']);
    await expect
      .poll(
        async () => {
          const result = await ctx.gql(
            'query($id:ID!){job(id:$id){status progress}}',
            {
              cookies,
              variables: { id },
            },
          );
          return result.body.data?.job;
        },
        { timeout: 10000 },
      )
      .toMatchObject(
        status === 'FAILED' ? { status } : { status, progress: 100 },
      );
  }

  it('bans and unbans users without restoring revoked sessions', async () => {
    const admin = await createAdmin();
    const first = await createAuthenticatedUser('First user');
    const second = await createAuthenticatedUser('Second user');
    const ids = [first.user.id, second.user.id];
    const filter = { id: { $in: ids } };
    const input = { reason: 'Suspicious sign-ins', expiresIn: 3600 };
    const sessions = () =>
      ctx.migrationOrm.em.execute(
        'select id from session where user_id in (?, ?)',
        ids,
      );
    expect(await sessions()).toHaveLength(2);
    const submitted = await ctx.gql(ban, {
      cookies: admin.cookies,
      variables: { filter, input },
    });
    expectNoGraphQLErrors(submitted);
    const id = submitted.body.data.userBulkBan.job.id;
    await waitForJob(admin.cookies, id);
    const state = () =>
      ctx.migrationOrm.em.execute(
        `select banned, ban_reason, ban_expires_at > now() as temporary from "user" where id in (?, ?)`,
        ids,
      );
    expect(await state()).toEqual(
      ids.map(() => ({
        banned: true,
        ban_reason: input.reason,
        temporary: true,
      })),
    );
    expect(await sessions()).toHaveLength(0);
    const [row] = await ctx.migrationOrm.em.execute(
      'select headers, payload from job where id=?',
      [id],
    );
    expect(row.headers).toEqual({
      language: expect.any(String),
      timezone: expect.any(String),
      'auth-user-id': admin.user.id,
    });
    expect(row.payload).toEqual({ filter, input });
    const restored = await ctx.gql(unban, {
      cookies: admin.cookies,
      variables: { filter },
    });
    expectNoGraphQLErrors(restored);
    await waitForJob(admin.cookies, restored.body.data.userBulkUnban.job.id);
    expect(await state()).toEqual(
      ids.map(() => ({
        banned: false,
        ban_reason: null,
        temporary: null,
      })),
    );
    expect(await sessions()).toHaveLength(0);
  }, 40000);

  it('refuses empty selections and skips the submitting administrator', async () => {
    const admin = await createAdmin();
    const target = await createAuthenticatedUser('Target');
    const empty = await ctx.gql(ban, { cookies: admin.cookies });
    expectGraphQLError(empty);
    expect(empty.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const submitted = await ctx.gql(ban, {
      cookies: admin.cookies,
      variables: { filter: { id: { $in: [admin.user.id, target.user.id] } } },
    });
    expectNoGraphQLErrors(submitted);
    await waitForJob(admin.cookies, submitted.body.data.userBulkBan.job.id);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from "user" where banned=true and id in (?, ?)',
        [admin.user.id, target.user.id],
      ),
    ).toEqual([{ id: target.user.id }]);
  }, 40000);

  it('responds only to pending invitations for the submitting user across workspaces', async () => {
    const owner = await createAuthenticatedUser('Owner');
    const recipient = await createAuthenticatedUser('Recipient');
    const other = await createAuthenticatedUser('Other');
    const north = await createWorkspace(owner, 'North');
    const south = await createWorkspace(owner, 'South');
    const invite = (workspace: string, email: string) =>
      createWorkspaceInvitation(owner, workspace, { email, roles: ['MEMBER'] });
    const first = await invite(north.id, recipient.email);
    const second = await invite(south.id, recipient.email);
    const foreign = await invite(north.id, other.email);
    const selection = { filter: { id: { $in: [first.id, foreign.id] } } };
    const key = await createUserApiKey(recipient, {
      name: 'Personal',
      permissions: [],
    });
    const denied = await ctx.gql(accept, {
      bearerToken: key.apiKey,
      variables: selection,
    });
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const accepted = await ctx.gql(accept, {
      cookies: recipient.cookies,
      variables: selection,
    });
    expectNoGraphQLErrors(accepted);
    await waitForJob(
      recipient.cookies,
      accepted.body.data.workspaceInvitationBulkAccept.job.id,
    );
    const rejected = await ctx.gql(reject, {
      cookies: recipient.cookies,
      variables: { filter: { status: 'PENDING' } },
    });
    expectNoGraphQLErrors(rejected);
    await waitForJob(
      recipient.cookies,
      rejected.body.data.workspaceInvitationBulkReject.job.id,
    );
    expect(
      await ctx.migrationOrm.em.execute(
        'select id, status from workspace_invitation where id in (?, ?, ?) order by status',
        [first.id, second.id, foreign.id],
      ),
    ).toEqual([
      { id: first.id, status: 'ACCEPTED' },
      { id: foreign.id, status: 'PENDING' },
      { id: second.id, status: 'REJECTED' },
    ]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select workspace_id from workspace_member where user_id=?',
        [recipient.user.id],
      ),
    ).toEqual([{ workspace_id: north.id }]);
  }, 40000);

  it('continues through pending invitations as earlier pages leave the selection', async () => {
    const owner = await createAuthenticatedUser('Inviter');
    const user = await createAuthenticatedUser('Many invitations');
    await ctx.migrationOrm.em.execute(
      `with workspaces as (
        insert into workspace (id, name, slug)
        select gen_random_uuid(), 'Team ' || n, 'team-' || n from generate_series(1, 101) as n
        returning id
      )
      insert into workspace_invitation (id, workspace_id, email, inviter_id, expires_at)
      select gen_random_uuid(), id, ?, ?, now() + interval '1 day' from workspaces`,
      [user.email, owner.user.id],
    );
    const result = await ctx.gql(reject, {
      cookies: user.cookies,
      variables: { filter: { status: 'PENDING' } },
    });
    expectNoGraphQLErrors(result);
    await waitForJob(
      user.cookies,
      result.body.data.workspaceInvitationBulkReject.job.id,
    );
    expect(
      await ctx.migrationOrm.em.execute(
        `select count(*)::int as rejected from workspace_invitation where email=? and status='REJECTED'`,
        [user.email],
      ),
    ).toEqual([{ rejected: 101 }]);
  }, 40000);

  it('uses the personal key ceiling, owner and live selection without revoking the submitting key', async () => {
    const user = await createAuthenticatedUser('Key owner');
    const other = await createAuthenticatedUser('Other key owner');
    const manager = await createUserApiKey(user, {
      name: 'Retire',
      permissions: ['USER_API_KEY__READ', 'USER_API_KEY__WRITE'],
    });
    const create = (
      owner = user,
      name = 'Retire',
      permissions = ['USER_API_KEY__READ'],
    ) => createUserApiKey(owner, { name, permissions });
    const narrow = await create();
    const foreign = await create(other);
    const broader = await create(user, 'Retire', ['WORKSPACE__CREATE']);
    const unrelated = await create(user, 'Keep');
    const variables = { query: 'name:Retire', filter: { revoked_at: null } };
    const denied = await ctx.gql(revoke, {
      bearerToken: narrow.apiKey,
      variables,
    });
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const submitted = await ctx.gql(revoke, {
      bearerToken: manager.apiKey,
      variables,
    });
    expectNoGraphQLErrors(submitted);
    const id = submitted.body.data.userApiKeyBulkRevoke.job.id;
    const late = await create();
    await waitForJob(user.cookies, id);
    const [row] = await ctx.migrationOrm.em.execute(
      'select headers, payload from job where id=?',
      [id],
    );
    expect(row.headers).toEqual({
      language: expect.any(String),
      timezone: expect.any(String),
      'auth-user-id': user.user.id,
      'auth-api-key-id': manager.entity.id,
    });
    expect(row.payload).toEqual(variables);
    const keys = [manager, narrow, foreign, broader, unrelated, late];
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from api_key where revoked_at is not null and id in (?, ?, ?, ?, ?, ?) order by id',
        keys.map((key) => key.entity.id),
      ),
    ).toEqual([{ id: narrow.entity.id }, { id: late.entity.id }]);
  }, 40000);

  it('denies moderation to ordinary users and system keys with profile update access', async () => {
    const admin = await createAdmin();
    const user = await createAuthenticatedUser('Ordinary user');
    const created = await ctx.gql(
      `mutation {
        systemApiKeyCreate(input: { name: "Profile updates", permissions: [ADMIN__USER__UPDATE] }) {
          apiKey entity { id systemAccount { id } }
        }
      }`,
      { cookies: admin.cookies },
    );
    expectNoGraphQLErrors(created);
    const { apiKey: bearerToken, entity } =
      created.body.data.systemApiKeyCreate;
    for (const auth of [{ cookies: user.cookies }, { bearerToken }]) {
      for (const mutation of [ban, unban]) {
        const denied = await ctx.gql(mutation, {
          ...auth,
          variables: { filter: { id: admin.user.id } },
        });
        expectGraphQLError(denied);
        expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
      }
    }

    const worker = await ctx.startWorker(['bulk']);
    const context = new RequestContext({
      type: 'queue',
      moduleRef: worker.get(ModuleRef),
    });
    await RequestContext.run(async () => {
      await worker.get(JobAuthService).restore({
        'auth-api-key-id': entity.id,
        'auth-system-account-id': entity.systemAccount.id,
      });
      expect(RequestContext.get(User)).toBeUndefined();
      expect(getAuthAbility().can('update', User)).toBe(true);
      expect(getAuthAbility().can('ban', User)).toBe(false);
    }, context);
  }, 40000);

  it('denies an accepted admin batch after the role is removed', async () => {
    const admin = await createAdmin();
    const target = await createAuthenticatedUser('Unchanged');
    const submitted = await ctx.gql(ban, {
      cookies: admin.cookies,
      variables: { filter: { id: target.user.id } },
    });
    expectNoGraphQLErrors(submitted);
    await ctx.migrationOrm.em.execute(
      `update "user" set roles=array['user'] where id=?`,
      [admin.user.id],
    );
    await waitForJob(
      admin.cookies,
      submitted.body.data.userBulkBan.job.id,
      'FAILED',
    );
    expect(
      await ctx.migrationOrm.em.execute(
        'select banned from "user" where id=?',
        [target.user.id],
      ),
    ).toEqual([{ banned: false }]);
  }, 40000);
});
