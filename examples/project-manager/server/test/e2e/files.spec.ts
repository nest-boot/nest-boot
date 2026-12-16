import { Client } from 'pg';
import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Files (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql, startWorker, imageFixtures, temporaryImageTokens } = ctx;
  const { createAuthenticatedUser, createWorkspace, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);

  it.each(['reference', 'deletion'] as const)(
    'preserves file integrity when the %s transaction writes first',
    async (firstWrite) => {
      const owner = await createAuthenticatedUser('File concurrency');
      const workspace = await createWorkspace(owner, 'Concurrent file updates');
      const scope = { cookies: owner.cookies, workspaceId: workspace.id };
      const [status] = await workspaceIssueStatuses(scope);
      const issue = await gql(
        'mutation ($status: ID!) { createIssue(input: { title: "Concurrent attachment", statusId: $status, priority: 0 }) { id } }',
        { ...scope, variables: { status: status.id } },
      );
      expectNoGraphQLErrors(issue);

      const fileId = uuidv7();
      await ctx.migrationOrm.em.execute(
        "insert into file (kind, id, workspace_id, status, filename, mime_type, size, storage_key) values ('workspace', ?, ?, 'ready', 'note.txt', 'text/plain', 1, ?)",
        [fileId, workspace.id, fileId],
      );
      const attach = {
        text: "insert into file_reference (id, file_id, workspace_id, owner_type, owner_id) values ($1, $2, $3, 'issue', $4)",
        values: [
          uuidv7(),
          fileId,
          workspace.id,
          issue.body.data.createIssue.id as string,
        ],
      };
      const mark = {
        text: "update file set status = 'deleting' where id = $1",
        values: [fileId],
      };
      const referenceFirst = firstWrite === 'reference';
      const first = new Client({ connectionString: ctx.databaseUrl });
      const second = new Client({ connectionString: ctx.databaseUrl });
      try {
        for (const client of [first, second]) {
          await client.connect();
          await client.query('set role authenticated');
          await client.query(
            "select set_config('app.auth.workspace.id', $1, false)",
            [workspace.id],
          );
          await client.query("set statement_timeout = '10s'");
          await client.query('begin');
        }
        const {
          rows: [waiter],
        } = await second.query<{ pid: number }>(
          'select pg_backend_pid() as pid',
        );
        await first.query(referenceFirst ? attach : mark);
        await Promise.all([
          referenceFirst
            ? second.query(mark)
            : expect(second.query(attach)).rejects.toMatchObject({
                code: '42501',
              }),
          (async () => {
            await expect
              .poll(async () => {
                const {
                  rows: [lock],
                } = await first.query<{ waiting: boolean }>(
                  'select pg_backend_pid() = any(pg_blocking_pids($1)) as waiting',
                  [waiter.pid],
                );
                return lock.waiting;
              })
              .toBe(true);
            await first.query('commit');
          })(),
        ]);
        await second.query(referenceFirst ? 'commit' : 'rollback');
        const restore = await first.query(
          "update file set status = 'ready' where id = $1",
          [fileId],
        );
        expect(restore.rowCount).toBe(0);
        const hardDelete = await first.query('delete from file where id = $1', [
          fileId,
        ]);
        expect(hardDelete.rowCount).toBe(0);
        const { rows } = await first.query(
          "select status = 'deleting' as pending, exists (select 1 from file_reference where file_id = $1) as used from file where id = $1",
          [fileId],
        );
        expect(rows).toEqual([{ pending: true, used: referenceFirst }]);
      } finally {
        await Promise.all([first.end(), second.end()]);
        await ctx.migrationOrm.em.execute(
          'delete from workspace where id = ?',
          [workspace.id],
        );
        await ctx.migrationOrm.em.execute('delete from file where id = ?', [
          fileId,
        ]);
      }
    },
  );

  it('rejects a staged image without creating a File when saving an issue', async () => {
    const owner = await createAuthenticatedUser('Pending attachment');
    const workspace = await createWorkspace(
      owner,
      'Failed attachment transaction',
    );
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const [status] = await workspaceIssueStatuses(scope);
    const upload = await gql(
      'mutation { createTemporaryFileUploads(input: [{name: "rollback.png", mimeType: "image/png", fileSize: 1}]) { resourceUrl fields { name value } } }',
      scope,
    );
    expectNoGraphQLErrors(upload);
    const [staged] = upload.body.data.createTemporaryFileUploads as {
      resourceUrl: string;
      fields: { name: string; value: string }[];
    }[];
    const path = new URL(staged.resourceUrl).pathname;
    imageFixtures.set(path, Buffer.from('x'));
    temporaryImageTokens.set(
      path,
      staged.fields.find(
        (field) => field.name === 'x-amz-meta-storage-upload-token',
      )?.value ?? '',
    );
    const rejected = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: {
            title: 'Rejected attachment',
            statusId: status.id,
            priority: 0,
            description: `![file](${staged.resourceUrl})`,
          },
        },
      },
    );
    expect(rejected.body.errors).toHaveLength(1);
    expect(rejected.body.errors[0].message).toContain('Create the file');
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from file where workspace_id = ?',
        [workspace.id],
      ),
    ).toEqual([]);
  });

  it('exposes pending and failed imports only in the owning workspace', async () => {
    const owner = await createAuthenticatedUser('File importer');
    const workspace = await createWorkspace(owner, 'Import');
    const other = await createWorkspace(owner, 'Other imports');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const created = await gql(
      'mutation { createWorkspaceFile(input: { originalSource: "http://127.0.0.1/private.png" }) { id status url } }',
      scope,
    );
    expectNoGraphQLErrors(created);
    const { id } = created.body.data.createWorkspaceFile as { id: string };
    const read = (workspaceId: string) =>
      gql(
        'query ($id: ID!) { currentWorkspace { file(id: $id) { status url } } }',
        {
          ...scope,
          workspaceId,
          variables: { id },
        },
      );
    expect((await read(workspace.id)).body.data.currentWorkspace.file).toEqual({
      status: 'PENDING',
      url: null,
    });
    expect((await read(other.id)).body.data.currentWorkspace.file).toBeNull();
    await startWorker();
    await vi.waitFor(
      async () => {
        expect(
          (await read(workspace.id)).body.data.currentWorkspace.file,
        ).toEqual({
          status: 'FAILED',
          url: null,
        });
      },
      { timeout: 10000, interval: 150 },
    );
    expect((await read(other.id)).body.data.currentWorkspace.file).toBeNull();
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { deleteWorkspaceFile(id: $id) }', {
        ...scope,
        variables: { id },
      }),
    );
    expect(
      (await read(workspace.id)).body.data.currentWorkspace.file,
    ).toBeNull();
  });
});
