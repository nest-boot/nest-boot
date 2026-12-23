import { createPublicKey, type JsonWebKey, verify } from 'node:crypto';
import { basename } from 'node:path';

import request from 'supertest';
import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('File Markdown (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const {
    gql,
    startWorker,
    runRetentionSchedules,
    imageFixtures,
    temporaryImageTokens,
    blockedFileDeletes,
  } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('signs issue and comment Markdown on GraphQL reads and stores stable addresses after edits', async () => {
    const owner = await createAuthenticatedUser('Issue image reader');
    const workspace = await createWorkspace(owner, 'Private issue images');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const [status] = await workspaceIssueStatuses(scope);
    const image = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP9sAAAAASUVORK5CYII=',
      'base64',
    );
    const uploadMutation =
      'mutation ($input: [TemporaryFileUploadCreateInput!]!) { temporaryFileUploadCreate(input: $input) { resourceUrl fields { name value } } }';
    const uploadVariables = {
      input: [
        {
          name: 'screenshot.PNG',
          mimeType: 'image/png',
          fileSize: image.length,
        },
        { name: 'notes.txt', mimeType: 'text/plain', fileSize: 12 },
      ],
    };
    const uploadResult = await gql(uploadMutation, {
      cookies: owner.cookies,
      variables: uploadVariables,
    });
    const apiKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Private image reader',
      permissions: ['ISSUE__READ', 'WORKSPACE_FILE__READ'],
    });
    expectNoGraphQLErrors(uploadResult);
    const [upload, textUpload] = uploadResult.body.data
      .temporaryFileUploadCreate as {
      resourceUrl: string;
      fields: { name: string; value: string }[];
    }[];
    expect(new URL(textUpload.resourceUrl).pathname).toMatch(/\/tmp\/.*\.txt$/);
    const temporaryUrl = new URL(upload.resourceUrl);
    expect(temporaryUrl.hash).toBe('');
    expect(temporaryUrl.searchParams.get('X-Amz-Expires')).toBe('86400');
    const fixturePath = temporaryUrl.pathname;
    const storageProof = upload.fields.find(
      ({ name }) => name === 'x-amz-meta-storage-upload-token',
    );
    expect(fixturePath).toMatch(/^\/example-uploads\/tmp\//);
    expect(storageProof?.value).toBeTruthy();
    temporaryImageTokens.set(fixturePath, storageProof?.value ?? '');
    imageFixtures.set(fixturePath, image);

    const readReadyFile = async (id: string, fileScope: typeof scope) => {
      await startWorker();
      const read = () =>
        gql(
          'query ($id: ID!) { currentWorkspace { file(id: $id) { id status filename mimeType size url } } }',
          { ...fileScope, variables: { id } },
        );
      await vi.waitFor(
        async () => {
          const result = await read();
          expectNoGraphQLErrors(result);
          expect(result.body.data.currentWorkspace.file.status).toBe('READY');
        },
        { timeout: 10000, interval: 150 },
      );
      return (await read()).body.data.currentWorkspace.file as {
        id: string;
        url: string;
        mimeType: string;
        size: number;
        filename: string;
      };
    };
    const createImage = async (imageScope: typeof scope) => {
      const result = await gql(
        'mutation ($source: String!) { workspaceFileCreate(input: {originalSource: $source, filename: "Draft screenshot.png"}) { id status url } }',
        { ...imageScope, variables: { source: upload.resourceUrl } },
      );
      expectNoGraphQLErrors(result);
      expect(result.body.data.workspaceFileCreate).toMatchObject({
        status: 'PENDING',
        url: null,
      });
      return await readReadyFile(
        result.body.data.workspaceFileCreate.id as string,
        imageScope,
      );
    };
    const firstImage = await createImage(scope);
    const body = `![Screenshot](${firstImage.url})\n`;
    const createIssueMutation =
      'mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id description } }';
    const creation = await gql(createIssueMutation, {
      ...scope,
      variables: {
        input: {
          title: 'Private screenshot',
          statusId: status.id,
          priority: 0,
          description: body,
        },
      },
    });
    expectNoGraphQLErrors(creation);
    const issueId = creation.body.data.issueCreate.id as string;
    const managedDescription = creation.body.data.issueCreate
      .description as string;
    const link = /\]\((\/files\/[^\s)]+)\)/.exec(managedDescription)?.[1] ?? '';
    const downloadPath = new URL(link, ctx.baseUrl).pathname;
    expect(downloadPath).toMatch(
      /^\/files\/files\/\d{4}\/\d{2}\/\d{2}\/.+\.PNG$/,
    );
    const storagePath = downloadPath.replace('/files/', '/example-uploads/');
    const [{ description }] = await ctx.migrationOrm.em.execute<
      { description: string }[]
    >('select description from issue where id = ?', [issueId]);
    const fileId = new URL(link, ctx.baseUrl).hash.slice('#file='.length);
    expect(fileId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(basename(storagePath)).toBe(`${fileId}.PNG`);
    expect(description).toBe(`![Screenshot](${downloadPath})\n`);
    const fileQuery =
      'query ($id: ID!) { currentWorkspace { file(id: $id) { id filename mimeType size url used } } }';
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
    const deleteMutation =
      'mutation ($id: ID!) { workspaceFileDelete(id: $id) }';
    const notes = Buffer.from('project note');
    const notesPath = new URL(textUpload.resourceUrl).pathname;
    const notesProof = textUpload.fields.find(
      ({ name }) => name === 'x-amz-meta-storage-upload-token',
    );
    imageFixtures.set(notesPath, notes);
    temporaryImageTokens.set(notesPath, notesProof?.value ?? '');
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
    expect(imageFixtures.has(notesStoragePath)).toBe(true);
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
        "select 1 from file where storage_key = ? and status = 'deleting'",
        [notesKey],
      ),
    ).toHaveLength(1);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(imageFixtures.has(notesStoragePath)).toBe(false);
    expect(
      await ctx.migrationOrm.em.execute(
        'select 1 from file where storage_key = ?',
        [notesKey],
      ),
    ).toEqual([]);
    const comment = await gql(
      'mutation ($input: IssueCommentCreateInput!) { issueCommentCreate(input: $input) { id } }',
      { ...scope, variables: { input: { issueId, body: managedDescription } } },
    );
    expectNoGraphQLErrors(comment);
    const commentId = comment.body.data.issueCommentCreate.id as string;
    expect(
      await ctx.migrationOrm.em.execute(
        `select 'comment' as owner_type, comment_id as owner_id from issue_comment_body_files where file_id = ?
        union all select 'issue', issue_id from issue_description_files where file_id = ? order by owner_type`,
        [fileId, fileId],
      ),
    ).toEqual([
      { owner_type: 'comment', owner_id: commentId },
      { owner_type: 'issue', owner_id: issueId },
    ]);

    const issueLinks = () =>
      ctx.migrationOrm.em.execute(
        'select id, file_id from issue_description_files where issue_id = ?',
        [issueId],
      );
    const original = await issueLinks();
    expect(original).toEqual([{ id: expect.any(String), file_id: fileId }]);
    const updateDescription =
      'mutation ($id: ID!, $description: String!) { issueUpdate(id: $id, input: { description: $description }) { id } }';
    expectNoGraphQLErrors(
      await gql(updateDescription, {
        ...scope,
        variables: {
          id: issueId,
          description: `${managedDescription}\n![Second](${(await createImage(scope)).url})`,
        },
      }),
    );
    const ownerFilesQuery = `
      query ($issueId: ID!, $commentId: ID!, $after: String) {
        issue(id: $issueId) {
          descriptionFiles(first: 1, after: $after) {
            edges { node { id } }
            pageInfo { hasNextPage endCursor }
          }
        }
        issueComment(id: $commentId) {
          bodyFiles(first: 1) { edges { node { id } } }
        }
      }
    `;
    const ownerIds = { issueId, commentId };
    const firstPage = await gql(ownerFilesQuery, {
      ...scope,
      variables: ownerIds,
    });
    expectNoGraphQLErrors(firstPage);
    const issueDescriptionFiles = firstPage.body.data.issue.descriptionFiles;
    expect(issueDescriptionFiles.edges).toHaveLength(1);
    expect(issueDescriptionFiles.pageInfo.hasNextPage).toBe(true);
    expect(firstPage.body.data.issueComment.bodyFiles.edges).toEqual([
      { node: { id: fileId } },
    ]);

    const nextPage = await gql(ownerFilesQuery, {
      ...scope,
      variables: {
        ...ownerIds,
        after: issueDescriptionFiles.pageInfo.endCursor,
      },
    });
    expectNoGraphQLErrors(nextPage);
    const nextFiles = nextPage.body.data.issue.descriptionFiles;
    expect(nextFiles.edges).toHaveLength(1);
    expect(nextFiles.pageInfo.hasNextPage).toBe(false);
    const pagedIds = [
      issueDescriptionFiles.edges[0].node.id as string,
      nextFiles.edges[0].node.id as string,
    ];
    expect(pagedIds).toContain(fileId);
    expect(new Set(pagedIds).size).toBe(2);
    expectNoGraphQLErrors(
      await gql(updateDescription, {
        ...scope,
        variables: { id: issueId, description: managedDescription },
      }),
    );
    expect(await issueLinks()).toEqual(original);
    expectNoGraphQLErrors(
      await gql(deleteMutation, {
        ...scope,
        variables: { id: pagedIds.find((id) => id !== fileId) },
      }),
    );

    const read = await gql(
      'query ($issueId: ID!, $commentId: ID!) { issue(id: $issueId) { description } issueComment(id: $commentId) { body } }',
      { ...scope, variables: { issueId, commentId } },
    );
    expectNoGraphQLErrors(read);
    const signedDescription = read.body.data.issue.description as string;
    const signedBody = read.body.data.issueComment.body as string;
    for (const content of [signedDescription, signedBody]) {
      expect(content).toContain(`(${downloadPath}?token=`);
    }

    const jwks = await request(ctx.baseUrl)
      .get('/.well-known/jwks.json')
      .expect(200);
    await request(ctx.baseUrl).get('/api/.well-known/jwks.json').expect(404);
    const [jwk] = jwks.body.keys as (JsonWebKey & { kid: string })[];
    expect(jwks.body.keys).toHaveLength(1);
    expect(jwk).toMatchObject({
      alg: 'Ed25519',
      crv: 'Ed25519',
      use: 'sig',
      kty: 'OKP',
    });
    expect(jwk).not.toHaveProperty('d');

    const apiKeyRead = await gql(
      'query ($issueId: ID!) { issue(id: $issueId) { description } }',
      {
        bearerToken: apiKey.apiKey,
        workspaceId: workspace.id,
        variables: { issueId },
      },
    );
    expectNoGraphQLErrors(apiKeyRead);

    let sessionToken = '';
    for (const [markdown, subject] of [
      [signedBody, `user:${owner.user.id}`],
      [
        apiKeyRead.body.data.issue.description as string,
        `api-key:${apiKey.entity.id}`,
      ],
    ]) {
      const token = /\?token=([.\w-]+)/.exec(markdown)?.[1] ?? '';
      sessionToken ||= token;
      const [header, claims, signature] = token.split('.');
      expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({
        alg: 'Ed25519',
        kid: jwk.kid,
        typ: 'file-download+jwt',
      });
      const payload = JSON.parse(Buffer.from(claims, 'base64url').toString());
      expect(payload).toMatchObject({
        iss: process.env.APP_URL,
        aud: 'file-download',
        sub: subject,
        mimeType: 'image/png',
        key: storagePath.slice('/example-uploads/'.length),
      });
      expect(payload.exp - payload.iat).toBe(86_400);
      expect(
        verify(
          null,
          Buffer.from(`${header}.${claims}`),
          createPublicKey({ key: jwk, format: 'jwk' }),
          Buffer.from(signature, 'base64url'),
        ),
      ).toBe(true);
      const redirect = await request(ctx.baseUrl)
        .get(downloadPath)
        .query({ token })
        .expect('Cache-Control', 'no-store')
        .expect(302);
      const location = new URL(redirect.headers.location);
      expect(location.origin).toBe(ctx.storageBaseUrl);
      expect(location.pathname).toBe(storagePath);
      expect(location.searchParams.get('response-content-type')).toBe(
        'image/png',
      );
      expect(location.searchParams.get('response-content-disposition')).toBe(
        'inline',
      );
      expect(location.searchParams.get('X-Amz-Signature')).toMatch(
        /^[a-f0-9]{64}$/,
      );
      const signedDate = location.searchParams.get('X-Amz-Date') ?? '';
      expect(signedDate).toMatch(/^\d{8}T\d{6}Z$/);
      const signedAt =
        Date.parse(
          `${signedDate.slice(0, 4)}-${signedDate.slice(4, 6)}-${signedDate.slice(6, 8)}T${signedDate.slice(9, 11)}:${signedDate.slice(11, 13)}:${signedDate.slice(13, 15)}Z`,
        ) / 1000;
      const expiresIn = Number(location.searchParams.get('X-Amz-Expires'));
      expect(expiresIn).toBeGreaterThan(0);
      expect(signedAt + expiresIn).toBe(payload.exp);
      expect(location.searchParams.get('response-cache-control')).toBe(
        'no-store',
      );

      const file = await request(location.origin)
        .get(`${location.pathname}${location.search}`)
        .expect('Cache-Control', 'no-store')
        .expect('Content-Type', 'image/png')
        .expect(200);
      expect(file.body).toEqual(image);
      expect(ctx.serverOutput).not.toContain(token);
    }

    const otherWorkspace = await createWorkspace(
      owner,
      'Other image workspace',
    );
    await request(ctx.baseUrl)
      .get(downloadPath.replace(/\.png$/i, '.jpg'))
      .query({ token: sessionToken })
      .expect(401);
    await request(ctx.baseUrl)
      .get(downloadPath)
      .query({ token: 'invalid' })
      .expect(401);
    await request(ctx.baseUrl).get(downloadPath).expect(401);
    const otherScope = { ...scope, workspaceId: otherWorkspace.id };
    const foreignOwnerFiles = await gql(ownerFilesQuery, {
      ...otherScope,
      variables: ownerIds,
    });
    expect(foreignOwnerFiles.body.errors[0]).toMatchObject({
      path: ['issue'],
      extensions: { code: 'NOT_FOUND' },
    });
    expect(foreignOwnerFiles.body.data).toBeNull();
    const foreignCommentBodyFiles = await gql(
      'query ($id: ID!) { issueComment(id: $id) { bodyFiles(first: 1) { edges { node { id } } } } }',
      { ...otherScope, variables: { id: commentId } },
    );
    expectNoGraphQLErrors(foreignCommentBodyFiles);
    expect(foreignCommentBodyFiles.body.data.issueComment).toBeNull();
    const foreignFile = await gql(fileQuery, {
      ...otherScope,
      variables: { id: fileId },
    });
    expectNoGraphQLErrors(foreignFile);
    expect(foreignFile.body.data.currentWorkspace.file).toBeNull();
    const [otherState] = await workspaceIssueStatuses(otherScope);
    const otherAttachment = await gql(createIssueMutation, {
      ...otherScope,
      variables: {
        input: {
          title: 'Second attachment',
          statusId: otherState.id,
          priority: 0,
          description: `![Screenshot](${(await createImage(otherScope)).url})\n`,
        },
      },
    });
    expectNoGraphQLErrors(otherAttachment);
    const otherDownload = otherAttachment.body.data.issueCreate
      .description as string;
    expect(otherDownload).toContain('/files/files/');
    expect(otherDownload).not.toContain(downloadPath);
    const otherIssueId = otherAttachment.body.data.issueCreate.id as string;
    const otherFileId = /#file=([0-9a-f-]+)/.exec(otherDownload)?.[1] ?? '';
    for (const [ownerId, targetFileId] of [
      [otherIssueId, fileId],
      [issueId, otherFileId],
    ]) {
      await expect(
        ctx.migrationOrm.em.transactional(async (em) => {
          await em.execute('set local role authenticated');
          await em.execute(
            "select set_config('app.auth.workspace.id', ?, true)",
            [workspace.id],
          );
          await em.execute(
            `insert into issue_description_files (id, issue_id, file_id, workspace_id) values (?, ?, ?, ?)`,
            [uuidv7(), ownerId, targetFileId, workspace.id],
          );
        }),
      ).rejects.toMatchObject({
        code: ownerId === otherIssueId ? '23503' : '42501',
      });
    }
    expectNoGraphQLErrors(
      await gql(
        'mutation ($input: IssueCommentCreateInput!) { issueCommentCreate(input: $input) { id } }',
        {
          ...otherScope,
          variables: { input: { issueId: otherIssueId, body: otherDownload } },
        },
      ),
    );
    const removeIssue =
      'mutation ($id: ID!, $permanent: Boolean!) { issueDelete(id: $id, permanentlyDelete: $permanent) }';
    for (const permanent of [false, true]) {
      expectNoGraphQLErrors(
        await gql(removeIssue, {
          ...otherScope,
          variables: { id: otherIssueId, permanent },
        }),
      );
      // A hard delete cascades through both the issue and its comments immediately.
      expect(
        await ctx.migrationOrm.em.execute(
          `select count(*)::integer as reference_count from (
             select file_id from issue_description_files union all select file_id from issue_comment_body_files
           ) refs where file_id = ? group by file_id`,
          [otherFileId],
        ),
      ).toEqual(permanent ? [] : [{ reference_count: 2 }]);
      const usage = await gql(fileQuery, {
        ...otherScope,
        variables: { id: otherFileId },
      });
      expectNoGraphQLErrors(usage);
      expect(usage.body.data.currentWorkspace.file.used).toBe(!permanent);
    }
    expectNoGraphQLErrors(
      await gql(deleteMutation, {
        ...otherScope,
        variables: { id: otherFileId },
      }),
    );
    const placeholder = '![Screenshot](/files/404)\n';
    for (const foreignImage of [signedBody, description]) {
      const copied = await gql(createIssueMutation, {
        ...otherScope,
        variables: {
          input: {
            title: 'Foreign image',
            statusId: otherState.id,
            priority: 0,
            description: foreignImage,
          },
        },
      });
      expectNoGraphQLErrors(copied);
      expect(copied.body.data.issueCreate.description).toBe(placeholder);
    }
    const updateDrafts = `mutation ($issueId: ID!, $commentId: ID!, $issue: IssueUpdateInput!, $comment: IssueCommentUpdateInput!) {
        issueUpdate(id: $issueId, input: $issue) { id }
        issueCommentUpdate(id: $commentId, input: $comment) { id }
      }`;
    const saved = await gql(updateDrafts, {
      ...scope,
      variables: {
        issueId,
        commentId,
        issue: { description: signedDescription },
        comment: { body: signedBody },
      },
    });
    expectNoGraphQLErrors(saved);
    expect(
      await ctx.migrationOrm.em.execute(
        'select description from issue where id = ?',
        [issueId],
      ),
    ).toEqual([{ description }]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select body from issue_comment where id = ?',
        [commentId],
      ),
    ).toEqual([{ body: description }]);
    expectNoGraphQLErrors(
      await gql(deleteMutation, {
        ...scope,
        variables: { id: fileId.toUpperCase() },
      }),
    );
    const missingImage = await gql(
      'query ($issueId: ID!, $commentId: ID!) { issue(id: $issueId) { description descriptionFiles(first: 1) { edges { node { id } } } } issueComment(id: $commentId) { body bodyFiles(first: 1) { edges { node { id } } } } }',
      { ...scope, variables: ownerIds },
    );
    expectNoGraphQLErrors(missingImage);
    expect(missingImage.body.data).toEqual({
      issue: { description: placeholder, descriptionFiles: { edges: [] } },
      issueComment: { body: placeholder, bodyFiles: { edges: [] } },
    });
    const missingFile = await gql(fileQuery, {
      ...scope,
      variables: { id: fileId },
    });
    expectNoGraphQLErrors(missingFile);
    expect(missingFile.body.data.currentWorkspace.file).toBeNull();
    const redirect = await request(ctx.baseUrl)
      .get(downloadPath)
      .query({ token: sessionToken })
      .expect(302);
    const remainingReferences = () =>
      ctx.migrationOrm.em.execute(
        'select id from issue_description_files where file_id = ? union all select id from issue_comment_body_files where file_id = ?',
        [fileId, fileId],
      );
    expect(await remainingReferences()).toHaveLength(2);
    expect((await fetch(redirect.headers.location)).status).toBe(200);

    const edited = 'Edited while the image was being deleted.\n\n';
    const savedDrafts = await gql(updateDrafts, {
      ...scope,
      variables: {
        ...ownerIds,
        issue: { description: edited + signedDescription },
        comment: { body: edited + signedBody },
      },
    });
    expectNoGraphQLErrors(savedDrafts);
    expect(
      await ctx.migrationOrm.em.execute(
        'select i.description, c.body from issue i join issue_comment c on c.issue_id = i.id where i.id = ? and c.id = ?',
        [issueId, commentId],
      ),
    ).toEqual([
      { description: edited + placeholder, body: edited + placeholder },
    ]);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(await remainingReferences()).toHaveLength(0);
    expect((await fetch(redirect.headers.location)).status).toBe(404);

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
    expect(imageFixtures.has(workspaceFilePath)).toBe(true);
    expect(
      await ctx.migrationOrm.em.execute(
        'select workspace_id, status from file where storage_key = ?',
        [workspaceFileKey],
      ),
    ).toEqual([{ workspace_id: null, status: 'ready' }]);
    expect(
      await scopedEm.execute('select id from file where storage_key = ?', [
        workspaceFileKey,
      ]),
    ).toEqual([]);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(imageFixtures.has(workspaceFilePath)).toBe(false);
    expect(
      await ctx.migrationOrm.em.execute(
        'select 1 from file where storage_key = ?',
        [workspaceFileKey],
      ),
    ).toEqual([]);

    imageFixtures.delete(fixturePath);
    temporaryImageTokens.delete(fixturePath);
    imageFixtures.delete(notesPath);
    temporaryImageTokens.delete(notesPath);
  });
});
