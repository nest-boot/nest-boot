import { basename } from 'node:path';

import request from 'supertest';
import { v7 as uuidv7 } from 'uuid';

import { postStagedFile } from '../file-storage.fixture.js';
import {
  deleteMutation,
  fileQuery,
  setupMarkdownImage,
} from '../markdown-image.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';

describe('Workspace file retention (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql, runRetentionSchedules, fileExists, blockedFileDeletes } = ctx;
  it('tracks usage, protects file rows and retries cleanup after workspace deletion', async () => {
    const {
      workspace,
      scope,
      image,
      readReadyFile,
      textUpload,
      issueId,
      fileId,
    } = await setupMarkdownImage(ctx);
    const invalidFile = await gql(fileQuery, {
      ...scope,
      variables: { id: '123' },
    });
    expect(invalidFile.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const file = await gql(fileQuery, { ...scope, variables: { id: fileId } });
    expectNoGraphQLErrors(file);
    expect(file.body.data.currentWorkspace.file).toMatchObject({
      id: fileId,
      mimeType: 'image/png',
      size: image.length,
      used: true,
    });
    expect(file.body.data.currentWorkspace.file.url).toContain(
      `#file=${fileId}`,
    );
    const searchFiles = async (query: string) => {
      const list = await gql(
        'query ($query: String!) { currentWorkspace { files(first: 10, query: $query) { edges { node { id } } } } }',
        { ...scope, variables: { query } },
      );
      expectNoGraphQLErrors(list);
      return list.body.data.currentWorkspace.files.edges;
    };
    expect(await searchFiles('draft used:true')).toEqual([
      { node: { id: fileId } },
    ]);
    const renamed = await gql(
      'mutation ($id: ID!, $input: WorkspaceFileUpdateInput!) { workspaceFileUpdate(id: $id, input: $input) { id filename alt } }',
      {
        ...scope,
        variables: {
          id: fileId,
          input: { filename: 'Final screenshot.png', alt: 'Screenshot' },
        },
      },
    );
    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.workspaceFileUpdate).toEqual({
      id: fileId,
      filename: 'Final screenshot.png',
      alt: 'Screenshot',
    });
    expect(await searchFiles('draft')).toEqual([]);
    expect(await searchFiles('final used:true')).toEqual([
      { node: { id: fileId } },
    ]);
    const notes = Buffer.from('project note');
    await postStagedFile(textUpload, notes, 'notes.txt', 'text/plain');
    const createdFile = await gql(
      'mutation ($input: WorkspaceFileCreateInput!) { workspaceFileCreate(input: $input) { id filename mimeType size url } }',
      {
        ...scope,
        variables: {
          input: {
            originalSource: textUpload.resourceUrl,
            filename: 'notes.txt',
          },
        },
      },
    );
    expectNoGraphQLErrors(createdFile);
    const readyNotes = await readReadyFile(
      createdFile.body.data.workspaceFileCreate.id as string,
      scope,
    );
    expect(readyNotes).toMatchObject({
      filename: 'notes.txt',
      mimeType: 'text/plain',
      size: notes.length,
    });
    const standaloneId = createdFile.body.data.workspaceFileCreate.id as string;
    expect(standaloneId).not.toBe(fileId);
    const scopedEm = ctx.migrationOrm.em.fork({
      session: {
        role: 'authenticated',
        variables: { 'app.auth.workspace.id': workspace.id },
      },
    });
    const usageLists = await gql(
      `query {
        currentWorkspace {
          used: files(first: 10, query: "used:true") { edges { node { id used } } }
          unused: files(first: 10, filter: { used: false }) { edges { node { id used } } }
          conflicting: files(first: 10, query: "used:false", filter: { used: true }) { edges { node { id } } }
        }
      }`,
      scope,
    );
    expectNoGraphQLErrors(usageLists);
    expect(usageLists.body.data.currentWorkspace).toEqual({
      used: { edges: [{ node: { id: fileId, used: true } }] },
      unused: { edges: [{ node: { id: standaloneId, used: false } }] },
      conflicting: { edges: [] },
    });
    const notesUrl = new URL(readyNotes.url, ctx.baseUrl);
    expect(basename(notesUrl.pathname)).toBe(`${standaloneId}.txt`);
    const notesRedirect = await request(ctx.baseUrl)
      .get(`${notesUrl.pathname}${notesUrl.search}`)
      .expect(302);
    expect(
      new URL(notesRedirect.headers.location).searchParams.get(
        'response-content-disposition',
      ),
    ).toBe('attachment');
    const notesStoragePath = notesUrl.pathname.replace(
      '/files/',
      '/example-uploads/',
    );
    blockedFileDeletes.add(notesStoragePath);
    try {
      const deletion = await gql(deleteMutation, {
        ...scope,
        variables: { id: standaloneId },
      });
      expectNoGraphQLErrors(deletion);
      expect(deletion.body.data.workspaceFileDelete).toBe(standaloneId);
      await expect(
        runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']),
      ).rejects.toThrow('Could not clean up deleted files');
    } finally {
      blockedFileDeletes.delete(notesStoragePath);
    }
    expect(await fileExists(notesStoragePath)).toBe(true);
    const deletedFile = await gql(fileQuery, {
      ...scope,
      variables: { id: standaloneId },
    });
    expectNoGraphQLErrors(deletedFile);
    expect(deletedFile.body.data.currentWorkspace.file).toBeNull();
    const visibleFiles = await gql(
      'query { currentWorkspace { files(first: 10) { edges { node { id } } } } }',
      scope,
    );
    expectNoGraphQLErrors(visibleFiles);
    expect(visibleFiles.body.data.currentWorkspace.files.edges).toEqual([
      { node: { id: fileId } },
    ]);
    await expect(
      scopedEm.execute(
        'insert into issue_description_files (id, file_id, workspace_id, issue_id) values (?, ?, ?, ?)',
        [uuidv7(), standaloneId, workspace.id, issueId],
      ),
    ).rejects.toThrow(/row.level security/i);
    const notesKey = notesStoragePath.replace('/example-uploads/', '');
    expect(
      await ctx.migrationOrm.em.execute(
        "select 1 from file where storage_key = ? and status = 'DELETING'",
        [notesKey],
      ),
    ).toHaveLength(1);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(await fileExists(notesStoragePath)).toBe(false);
    expect(
      await ctx.migrationOrm.em.execute(
        'select 1 from file where storage_key = ?',
        [notesKey],
      ),
    ).toEqual([]);
    const workspaceFile = await gql(
      'mutation ($source: String!) { workspaceFileCreate(input: { originalSource: $source }) { id url } }',
      { ...scope, variables: { source: textUpload.resourceUrl } },
    );
    expectNoGraphQLErrors(workspaceFile);
    const workspaceFilePath = new URL(
      (
        await readReadyFile(
          workspaceFile.body.data.workspaceFileCreate.id as string,
          scope,
        )
      ).url,
      ctx.baseUrl,
    ).pathname.replace('/files/', '/example-uploads/');
    const workspaceFileKey = workspaceFilePath.replace('/example-uploads/', '');
    expect(
      await scopedEm.execute(
        'delete from file where storage_key = ? returning id',
        [workspaceFileKey],
      ),
    ).toEqual([]);
    await expect(
      scopedEm.execute(
        'update file set workspace_id = null where storage_key = ?',
        [workspaceFileKey],
      ),
    ).rejects.toThrow(/row.level security/i);
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { workspaceDelete(id: $id) { id } }', {
        ...scope,
        variables: { id: workspace.id },
      }),
    );
    blockedFileDeletes.add(workspaceFilePath);
    try {
      await expect(
        runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']),
      ).rejects.toThrow('Could not clean up deleted files');
    } finally {
      blockedFileDeletes.delete(workspaceFilePath);
    }
    expect(await fileExists(workspaceFilePath)).toBe(true);
    expect(
      await ctx.migrationOrm.em.execute(
        'select workspace_id, status from file where storage_key = ?',
        [workspaceFileKey],
      ),
    ).toEqual([{ workspace_id: null, status: 'READY' }]);
    expect(
      await scopedEm.execute('select id from file where storage_key = ?', [
        workspaceFileKey,
      ]),
    ).toEqual([]);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(await fileExists(workspaceFilePath)).toBe(false);
    expect(
      await ctx.migrationOrm.em.execute(
        'select 1 from file where storage_key = ?',
        [workspaceFileKey],
      ),
    ).toEqual([]);
  });
});
