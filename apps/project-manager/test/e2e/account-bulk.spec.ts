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

const ban = `mutation($ids: [ID!]!, $input: UserBanInput) {
  userBulkBan(ids: $ids, input: $input) { job { id } }
}`;
const unban = `mutation($ids: [ID!]!) {
  userBulkUnban(ids: $ids) { job { id } }
}`;
const create = `mutation($items: [WorkspaceCreateInput!]!) {
  workspaceBulkCreate(items: $items) { job { id } }
}`;

describe('Account batches without a current workspace', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createUserApiKey, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);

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
    const input = { reason: 'Suspicious sign-ins', expiresIn: 3600 };
    const sessions = () =>
      ctx.migrationOrm.em.execute(
        'select id from session where user_id in (?, ?)',
        ids,
      );
    expect(await sessions()).toHaveLength(2);
    const submitted = await ctx.gql(ban, {
      cookies: admin.cookies,
      variables: { ids, input },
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
    expect(row.payload).toEqual({ ids, input });
    const restored = await ctx.gql(unban, {
      cookies: admin.cookies,
      variables: { ids },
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

  it('rejects a self-ban before starting the batch', async () => {
    const admin = await createAdmin();
    const target = await createAuthenticatedUser('Target');
    const rejected = await ctx.gql(ban, {
      cookies: admin.cookies,
      variables: { ids: [target.user.id, admin.user.id.toUpperCase()] },
    });
    expectGraphQLError(rejected);
    expect(rejected.body.errors[0].extensions.code).toBe('BAD_REQUEST');
  });

  it('creates workspaces for their submitting user without inheriting an unrelated workspace', async () => {
    const user = await createAuthenticatedUser('Workspace batch creator');
    const other = await createAuthenticatedUser('Unrelated owner');
    const unrelated = await createWorkspace(other, 'Unrelated');
    const items = [{ name: 'Batch north' }, { name: 'Batch south' }];
    const submitted = await ctx.gql(create, {
      cookies: user.cookies,
      workspaceId: unrelated.id,
      variables: { items },
    });
    expectNoGraphQLErrors(submitted);
    const id = submitted.body.data.workspaceBulkCreate.job.id;
    await waitForJob(user.cookies, id);
    expect(
      await ctx.migrationOrm.em.execute(
        `select w.name, m.user_id, m.roles from workspace w join workspace_member m on m.workspace_id=w.id where m.user_id=? order by w.name`,
        [user.user.id],
      ),
    ).toEqual(
      items.map(({ name }) => ({
        name,
        user_id: user.user.id,
        roles: ['owner'],
      })),
    );
    const hidden = await ctx.gql('query($id:ID!){job(id:$id){id}}', {
      cookies: other.cookies,
      workspaceId: unrelated.id,
      variables: { id },
    });
    expect(hidden.body.data.job).toBeNull();
  }, 40000);

  it('rejects invalid batches before enqueueing any work', async () => {
    const user = await createAuthenticatedUser('Invalid batch');
    for (const items of [
      [],
      [{ name: 'Valid' }, { name: '   ' }],
      Array.from({ length: 101 }, () => ({ name: 'Extra' })),
    ]) {
      const result = await ctx.gql(create, {
        cookies: user.cookies,
        variables: { items },
      });
      expectGraphQLError(result);
      expect(result.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
  });

  it('runs a personal key batch in order and stops at the first conflict', async () => {
    const user = await createAuthenticatedUser('Personal key owner');
    const key = await createUserApiKey(user, {
      name: 'Create workspaces',
      permissions: ['WORKSPACE__CREATE'],
    });
    const items = [
      { name: 'Created', slug: 'batch-north' },
      { name: 'Conflict', slug: 'batch-north' },
      { name: 'Skipped', slug: 'batch-south' },
    ];
    const submitted = await ctx.gql(create, {
      bearerToken: key.apiKey,
      variables: { items },
    });
    expectNoGraphQLErrors(submitted);
    const id = submitted.body.data.workspaceBulkCreate.job.id;
    await waitForJob(user.cookies, id, 'FAILED');
    const [row] = await ctx.migrationOrm.em.execute(
      'select headers, progress from job where id=?',
      [id],
    );
    expect(row.headers).toEqual({
      language: expect.any(String),
      timezone: expect.any(String),
      'auth-user-id': user.user.id,
      'auth-api-key-id': key.entity.id,
    });
    expect(row.progress).toBe(33);
    expect(
      await ctx.migrationOrm.em.execute(
        'select name from workspace where slug in (?, ?)',
        ['batch-north', 'batch-south'],
      ),
    ).toEqual([{ name: 'Created' }]);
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
          variables: { ids: [admin.user.id] },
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
      variables: { ids: [target.user.id] },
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
