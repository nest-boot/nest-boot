import { createPublicKey, type JsonWebKey, verify } from 'node:crypto';

import request from 'supertest';
import { v7 as uuidv7 } from 'uuid';

import {
  deleteMutation,
  fileQuery,
  setupMarkdownImage,
} from '../markdown-image.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('File Markdown (e2e)', () => {
  const ctx = createPostgresE2eContext();

  const { gql, runRetentionSchedules } = ctx;
  const { createWorkspace, workspaceIssueStatuses, createWorkspaceApiKey } =
    createWorkspaceAuthHelpers(ctx);

  const downloadToken = (markdown: string) =>
    /\?token=([.\w-]+)/.exec(markdown)?.[1] ?? '';

  const setupComment = async () => {
    const screenshot = await setupMarkdownImage(ctx);
    const { scope, issueId, managedDescription } = screenshot;
    const comment = await gql(
      'mutation ($input: IssueCommentCreateInput!) { issueCommentCreate(input: $input) { id } }',
      { ...scope, variables: { input: { issueId, body: managedDescription } } },
    );
    expectNoGraphQLErrors(comment);
    const commentId = comment.body.data.issueCommentCreate.id as string;
    return { ...screenshot, commentId };
  };

  it('signs downloads for the reading user or API key and rejects invalid links', async () => {
    const {
      owner,
      workspace,
      scope,
      image,
      issueId,
      commentId,
      downloadPath,
      storagePath,
    } = await setupComment();
    const apiKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Private image reader',
      permissions: ['ISSUE__READ', 'WORKSPACE_FILE__READ'],
    });

    const read = await gql(
      'query ($id: ID!) { issueComment(id: $id) { body } }',
      { ...scope, variables: { id: commentId } },
    );
    expectNoGraphQLErrors(read);
    const signedBody = read.body.data.issueComment.body as string;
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

    const sessionToken = downloadToken(signedBody);
    for (const [markdown, subject] of [
      [signedBody, `user:${owner.user.id}`],
      [
        apiKeyRead.body.data.issue.description as string,
        `api-key:${apiKey.entity.id}`,
      ],
    ]) {
      const token = downloadToken(markdown);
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

    await request(ctx.baseUrl)
      .get(downloadPath.replace(/\.png$/i, '.jpg'))
      .query({ token: sessionToken })
      .expect(401);
    await request(ctx.baseUrl)
      .get(downloadPath)
      .query({ token: 'invalid' })
      .expect(401);
    await request(ctx.baseUrl).get(downloadPath).expect(401);
  });

  it('keeps issue and comment references stable across edits, workspace changes and file deletion', async () => {
    const {
      owner,
      workspace,
      scope,
      createImage,
      createIssueMutation,
      issueId,
      commentId,
      managedDescription,
      downloadPath,
      description,
      fileId,
    } = await setupComment();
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

    const sessionToken = downloadToken(signedBody);
    const otherWorkspace = await createWorkspace(
      owner,
      'Other image workspace',
    );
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
  });
});
