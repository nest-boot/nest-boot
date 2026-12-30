import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const rename = `mutation($items: [UserBulkRenameInput!]!) {
  userBulkRename(items: $items) { job { id } }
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

  it('lets an administrator rename users and denies an ordinary user', async () => {
    const admin = await createAdmin();
    const first = await createAuthenticatedUser('First user');
    const second = await createAuthenticatedUser('Second user');
    const items = [
      { id: first.user.id, name: 'First renamed' },
      { id: second.user.id, name: 'Second renamed' },
    ];
    const denied = await ctx.gql(rename, {
      cookies: first.cookies,
      variables: { items },
    });
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const submitted = await ctx.gql(rename, {
      cookies: admin.cookies,
      variables: { items },
    });
    expectNoGraphQLErrors(submitted);
    const id = submitted.body.data.userBulkRename.job.id;
    await waitForJob(admin.cookies, id);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id, name from "user" where id in (?, ?) order by name',
        [first.user.id, second.user.id],
      ),
    ).toEqual(items);
    const [row] = await ctx.migrationOrm.em.execute(
      'select headers, payload from job where id=?',
      [id],
    );
    expect(row.headers).toEqual({
      language: expect.any(String),
      timezone: expect.any(String),
      'auth-user-id': admin.user.id,
    });
    expect(row.payload).toEqual({ items });
  }, 40000);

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

  it('attributes a system key batch to its account independently of the issuer', async () => {
    const admin = await createAdmin();
    const target = await createAuthenticatedUser('Target');
    const created = await ctx.gql(
      `mutation {
        systemApiKeyCreate(input: { name: "Rename", permissions: [ADMIN__USER__UPDATE] }) {
          apiKey entity { id systemAccount { id } }
        }
      }`,
      { cookies: admin.cookies },
    );
    expectNoGraphQLErrors(created);
    const { apiKey, entity } = created.body.data.systemApiKeyCreate;
    const submitted = await ctx.gql(rename, {
      bearerToken: apiKey,
      variables: { items: [{ id: target.user.id, name: 'System renamed' }] },
    });
    expectNoGraphQLErrors(submitted);
    const id = submitted.body.data.userBulkRename.job.id;
    await waitForJob(admin.cookies, id);
    const [row] = await ctx.migrationOrm.em.execute(
      'select headers from job where id=?',
      [id],
    );
    expect(row.headers).toEqual({
      language: expect.any(String),
      timezone: expect.any(String),
      'auth-api-key-id': entity.id,
      'auth-system-account-id': entity.systemAccount.id,
    });
    expect(
      await ctx.migrationOrm.em.execute('select name from "user" where id=?', [
        target.user.id,
      ]),
    ).toEqual([{ name: 'System renamed' }]);
  }, 40000);

  it('denies an accepted admin batch after the role is removed', async () => {
    const admin = await createAdmin();
    const target = await createAuthenticatedUser('Unchanged');
    const submitted = await ctx.gql(rename, {
      cookies: admin.cookies,
      variables: { items: [{ id: target.user.id, name: 'Must not change' }] },
    });
    expectNoGraphQLErrors(submitted);
    await ctx.migrationOrm.em.execute(
      `update "user" set roles=array['user'] where id=?`,
      [admin.user.id],
    );
    await waitForJob(
      admin.cookies,
      submitted.body.data.userBulkRename.job.id,
      'FAILED',
    );
    expect(
      await ctx.migrationOrm.em.execute('select name from "user" where id=?', [
        target.user.id,
      ]),
    ).toEqual([{ name: 'Unchanged' }]);
  }, 40000);
});
