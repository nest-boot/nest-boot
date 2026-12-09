import { Client } from 'pg';
import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Files (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const {
    gql,
    startWorker,
    runRetentionSchedules,
    imageFixtures,
    temporaryImageTokens,
  } = ctx;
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
        "insert into file (id, workspace_id, status, filename, mime_type, size, storage_key) values (?, ?, 'ready', 'note.txt', 'text/plain', 1, ?)",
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

  it('manages personal user files isolated from workspace files and purges objects when the user is deleted', async () => {
    const owner = await createAuthenticatedUser('Personal file owner');
    const peer = await createAuthenticatedUser('Personal file peer');
    const workspace = await createWorkspace(owner, 'Personal file workspace');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };

    const uploadResult = await gql(
      'mutation ($input: [TemporaryFileUploadInput!]!) { createTemporaryFileUploads(input: $input) { resourceUrl fields { name value } } }',
      {
        cookies: owner.cookies,
        variables: {
          input: [
            { name: 'avatar.png', mimeType: 'image/png', fileSize: 8 },
            { name: 'draft.txt', mimeType: 'text/plain', fileSize: 10 },
          ],
        },
      },
    );
    expectNoGraphQLErrors(uploadResult);
    const [avatarUpload, draftUpload] = uploadResult.body.data
      .createTemporaryFileUploads as {
      resourceUrl: string;
      fields: { name: string; value: string }[];
    }[];
    const avatarPath = new URL(avatarUpload.resourceUrl).pathname;
    const draftPath = new URL(draftUpload.resourceUrl).pathname;
    imageFixtures.set(avatarPath, Buffer.from('avatar!!'));
    temporaryImageTokens.set(
      avatarPath,
      avatarUpload.fields.find(
        ({ name }) => name === 'x-amz-meta-storage-upload-token',
      )?.value ?? '',
    );
    imageFixtures.set(draftPath, Buffer.from('user draft'));
    temporaryImageTokens.set(
      draftPath,
      draftUpload.fields.find(
        ({ name }) => name === 'x-amz-meta-storage-upload-token',
      )?.value ?? '',
    );

    try {
      const createdAvatar = await gql(
        'mutation ($input: CreateUserFileInput!) { createUserFile(input: $input) { id status filename url } }',
        {
          ...scope,
          variables: {
            input: {
              originalSource: avatarUpload.resourceUrl,
              filename: 'avatar.png',
            },
          },
        },
      );
      expectNoGraphQLErrors(createdAvatar);
      const avatarId = createdAvatar.body.data.createUserFile.id as string;

      const createdDraft = await gql(
        'mutation ($input: CreateUserFileInput!) { createUserFile(input: $input) { id } }',
        {
          cookies: owner.cookies,
          variables: {
            input: {
              originalSource: draftUpload.resourceUrl,
              filename: 'draft.txt',
            },
          },
        },
      );
      expectNoGraphQLErrors(createdDraft);
      const draftId = createdDraft.body.data.createUserFile.id as string;

      await startWorker();
      const userFileQuery =
        'query ($id: ID!) { currentUser { file(id: $id) { id status filename alt url isUsed user { id } } } }';
      await vi.waitFor(
        async () => {
          const avatarRead = await gql(userFileQuery, {
            ...scope,
            variables: { id: avatarId },
          });
          const draftRead = await gql(userFileQuery, {
            cookies: owner.cookies,
            variables: { id: draftId },
          });
          expectNoGraphQLErrors(avatarRead);
          expectNoGraphQLErrors(draftRead);
          expect(avatarRead.body.data.currentUser.file.status).toBe('READY');
          expect(draftRead.body.data.currentUser.file.status).toBe('READY');
        },
        { timeout: 10000, interval: 150 },
      );

      const readyAvatar = (
        await gql(userFileQuery, {
          ...scope,
          variables: { id: avatarId },
        })
      ).body.data.currentUser.file as {
        id: string;
        url: string;
        user: { id: string };
      };
      expect(readyAvatar.user.id).toBe(owner.user.id);
      expect(readyAvatar.url).toContain(`#file=${avatarId}`);

      // Personal files never leak into workspace file queries or to other users.
      const crossScopeCheck = await gql(
        `query ($id: ID!) {
          currentUser { files(first: 10) { edges { node { id } } } }
          currentWorkspace {
            file(id: $id) { id }
            files(first: 10) { edges { node { id } } }
          }
        }`,
        { ...scope, variables: { id: avatarId } },
      );
      expectNoGraphQLErrors(crossScopeCheck);
      expect(
        crossScopeCheck.body.data.currentUser.files.edges.map(
          ({ node }: { node: { id: string } }) => node.id,
        ),
      ).toEqual(expect.arrayContaining([avatarId, draftId]));
      expect(crossScopeCheck.body.data.currentWorkspace).toEqual({
        file: null,
        files: { edges: [] },
      });

      const peerRead = await gql(userFileQuery, {
        cookies: peer.cookies,
        variables: { id: avatarId },
      });
      expectNoGraphQLErrors(peerRead);
      expect(peerRead.body.data.currentUser.file).toBeNull();

      const updated = await gql(
        'mutation ($id: ID!, $input: UpdateUserFileInput!) { updateUserFile(id: $id, input: $input) { id filename alt } }',
        {
          cookies: owner.cookies,
          variables: {
            id: avatarId,
            input: { filename: 'profile.png', alt: 'Profile picture' },
          },
        },
      );
      expectNoGraphQLErrors(updated);
      expect(updated.body.data.updateUserFile).toEqual({
        id: avatarId,
        filename: 'profile.png',
        alt: 'Profile picture',
      });

      const readyDraftUrl = (
        await gql(userFileQuery, {
          cookies: owner.cookies,
          variables: { id: draftId },
        })
      ).body.data.currentUser.file.url as string;
      const draftStoragePath = new URL(
        readyDraftUrl,
        ctx.baseUrl,
      ).pathname.replace('/api/files/', '/example-uploads/');
      const deletedDraft = await gql(
        'mutation ($id: ID!) { deleteUserFile(id: $id) }',
        { cookies: owner.cookies, variables: { id: draftId } },
      );
      expectNoGraphQLErrors(deletedDraft);
      expect(deletedDraft.body.data.deleteUserFile).toBe(draftId);
      await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
      expect(imageFixtures.has(draftStoragePath)).toBe(false);

      const avatarStoragePath = new URL(
        readyAvatar.url,
        ctx.baseUrl,
      ).pathname.replace('/api/files/', '/example-uploads/');
      const avatarStorageKey = avatarStoragePath.replace(
        '/example-uploads/',
        '',
      );
      expectNoGraphQLErrors(
        await gql('mutation { deleteCurrentUser { success } }', {
          cookies: owner.cookies,
        }),
      );
      expect(
        await ctx.migrationOrm.em.execute(
          'select user_id, workspace_id, status from file where storage_key = ?',
          [avatarStorageKey],
        ),
      ).toEqual([{ user_id: null, workspace_id: null, status: 'ready' }]);
      await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
      expect(imageFixtures.has(avatarStoragePath)).toBe(false);
      expect(
        await ctx.migrationOrm.em.execute(
          'select 1 from file where storage_key = ?',
          [avatarStorageKey],
        ),
      ).toEqual([]);
    } finally {
      imageFixtures.delete(avatarPath);
      temporaryImageTokens.delete(avatarPath);
      imageFixtures.delete(draftPath);
      temporaryImageTokens.delete(draftPath);
    }
  });
});
