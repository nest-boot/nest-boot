import { basename } from 'node:path';

import { postStagedFile, type StagedUpload } from './file-storage.fixture.js';
import {
  expectNoGraphQLErrors,
  type PostgresE2eContext,
  uuidV7,
} from './postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from './workspace-auth.fixture.js';

export const fileQuery =
  'query ($id: ID!) { currentWorkspace { file(id: $id) { id filename mimeType size url used } } }';
export const deleteMutation =
  'mutation ($id: ID!) { workspaceFileDelete(id: $id) }';

/**
 * Uploads a screenshot and attaches it to an issue in a fresh workspace.
 * @param ctx - Server and storage for this suite.
 * @returns The issue, its persisted Markdown and helpers for additional files.
 */
export async function setupMarkdownImage(ctx: PostgresE2eContext) {
  const { gql, startWorker } = ctx;
  const { createAuthenticatedUser, createWorkspace, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);
  const owner = await createAuthenticatedUser('Issue image reader');
  const workspace = await createWorkspace(owner, 'Private issue images');
  const scope = { cookies: owner.cookies, workspaceId: workspace.id };
  const [status] = await workspaceIssueStatuses(scope);
  const image = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP9sAAAAASUVORK5CYII=',
    'base64',
  );
  const uploadMutation =
    'mutation ($input: [TemporaryFileUploadCreateInput!]!) { temporaryFileUploadCreate(input: $input) { url resourceUrl fields { name value } } }';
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
  expectNoGraphQLErrors(uploadResult);
  const [upload, textUpload] = uploadResult.body.data
    .temporaryFileUploadCreate as StagedUpload[];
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
  await postStagedFile(upload, image, 'screenshot.PNG', 'image/png');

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
  expect(fileId).toMatch(uuidV7);
  expect(basename(storagePath)).toBe(`${fileId}.PNG`);
  expect(description).toBe(`![Screenshot](${downloadPath})\n`);

  return {
    owner,
    workspace,
    scope,
    image,
    createImage,
    readReadyFile,
    textUpload,
    createIssueMutation,
    issueId,
    managedDescription,
    downloadPath,
    storagePath,
    description,
    fileId,
  };
}
