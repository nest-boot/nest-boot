import { randomBytes } from 'node:crypto';

import { LockMode } from '@mikro-orm/core';
import { PgliteDriver } from '@mikro-orm/pglite';
import { ConfigModule } from '@nest-boot/config';
import { DatabaseModule } from '@nest-boot/database';
import {
  FileModule,
  FileService,
  type WorkspaceFile,
  WorkspaceFileModule,
  WorkspaceFileService,
} from '@nest-boot/file';
import { Test, type TestingModule } from '@nestjs/testing';
import { get } from 'lodash-es';

import { CommentBodyFileRepository } from '../repositories/comment-body-file.repository.js';
import { IssueDescriptionFileRepository } from '../repositories/issue-description-file.repository.js';
import { ProjectDescriptionFileRepository } from '../repositories/project-description-file.repository.js';
import { FileMarkdownService } from './file-markdown.service.js';

const storageKey = 'files/2026/11/26/6636648d-0c03-405c-aca4-bdef0dd88af9.png';
const file = {
  id: '6636648d-0c03-405c-aca4-bdef0dd88af9',
  storageKey,
  mimeType: 'image/png',
} as WorkspaceFile;
const temporaryKey = 'tmp/019b7cd3-9dad-71d1-aca4-bdef0dd88af9.png';
const resourceUrl = `https://storage.example.test/bucket/${temporaryKey}?response-content-type=image%2Fpng`;
const downloadUrl = `/files/${storageKey}?token=test`;
const signedUrl = `${downloadUrl}#file=${file.id}`;
const reference = `/files/${storageKey}`;
let moduleRef: TestingModule;
let files: FileService;
let workspaceFiles: WorkspaceFileService;
let service: FileMarkdownService;

beforeAll(async () => {
  vi.stubEnv('APP_URL', 'http://localhost');
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('base64url'));
  moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule,
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: 'memory://',
        entities: [],
      }),
      FileModule.forRoot({ s3: { bucket: 'test', region: 'us-east-1' } }),
      WorkspaceFileModule,
    ],
    providers: [
      { provide: CommentBodyFileRepository, useValue: {} },
      { provide: IssueDescriptionFileRepository, useValue: {} },
      { provide: ProjectDescriptionFileRepository, useValue: {} },
      FileMarkdownService,
    ],
  }).compile();
  files = moduleRef.get(FileService);
  workspaceFiles = moduleRef.get(WorkspaceFileService);
  service = moduleRef.get(FileMarkdownService);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await moduleRef?.close();
});

beforeEach(() => {
  vi.spyOn(files, 'isTemporaryFile').mockImplementation(
    async (url) => url === resourceUrl || url === temporaryKey,
  );
  vi.spyOn(workspaceFiles, 'listWorkspaceFiles').mockImplementation(
    async (_args, where) => {
      const keys: unknown = get(where, 'storageKey.$in');
      const found = Array.isArray(keys) && keys.includes(file.storageKey);
      return {
        edges: found ? [{ node: file, cursor: file.id }] : [],
        pageInfo: {
          hasNextPage: false,
          hasPreviousPage: false,
          startCursor: found ? file.id : null,
          endCursor: found ? file.id : null,
        },
      };
    },
  );
  vi.spyOn(workspaceFiles, 'signWorkspaceFileUrl').mockResolvedValue(signedUrl);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('stores the unsigned download address for inline and reference images', async () => {
  const description = [
    `![Inline](${signedUrl} "title")`,
    '![Reference][image]',
    `[image]: ${signedUrl}`,
    '[ordinary]: https://example.org/document',
  ].join('\n\n');
  const saved = await service.persist(description);
  expect(workspaceFiles.listWorkspaceFiles).toHaveBeenCalledExactlyOnceWith(
    { first: 1, orderBy: { field: 'id', direction: 'ASC' } },
    { storageKey: { $in: [storageKey] } },
    { lockMode: LockMode.PESSIMISTIC_READ },
  );
  expect(saved.fileIds).toEqual([file.id]);
  expect(saved.markdown).toContain(`![Inline](${reference} "title")`);
  expect(saved.markdown).toContain(`[image]: ${reference}`);
  expect(saved.markdown).toContain('[ordinary]: https://example.org/document');
  expect(saved.markdown).not.toContain('token=');
  expect(saved.markdown).not.toContain('#file=');
});

it('normalizes absolute app links and preserves images on other origins', async () => {
  vi.stubEnv('APP_URL', 'https://app.example.test');
  try {
    const external = `https://external.example.test${reference}`;
    const body = `![App](https://app.example.test${downloadUrl})\n\n![External](${external})\n`;
    const saved = await service.persist(body);
    expect(saved.markdown).toBe(
      `![App](${reference})\n\n![External](${external})\n`,
    );
    expect(saved.fileIds).toEqual([file.id]);
  } finally {
    vi.unstubAllEnvs();
  }
});

it('rejects unpromoted temporary files on save', async () => {
  for (const url of [resourceUrl, temporaryKey]) {
    await expect(service.persist(`![Image](${url})`)).rejects.toThrow(
      'Create the file',
    );
  }
});

it('signs and restores references without promoting the existing file again', async () => {
  const saved = `![Inline](${reference})\n\n![Second](${reference})\n`;
  const signed = await service.sign(saved);
  expect(signed).toContain(signedUrl);
  expect(workspaceFiles.signWorkspaceFileUrl).toHaveBeenCalledExactlyOnceWith(
    file,
  );
  await expect(service.persist(signed)).resolves.toEqual({
    markdown: saved,
    fileIds: [file.id],
  });
});

it('renders a missing image and saves the edited Markdown without a file reference', async () => {
  vi.mocked(workspaceFiles.signWorkspaceFileUrl).mockResolvedValueOnce(null);
  const signed = await service.sign(`![Screenshot](${reference})`);
  expect(signed.trim()).toBe('![Screenshot](/files/404)');
  const edited = `Updated description\n\n${signed}`;
  await expect(service.persist(edited)).resolves.toEqual({
    markdown: edited,
    fileIds: [],
  });
  expect(workspaceFiles.signWorkspaceFileUrl).toHaveBeenCalledOnce();
});

it('keeps available images and replaces missing ones without linking them', async () => {
  const missing = reference.replace(
    file.id,
    '1f04bf47-4633-44a4-9c73-c8fa35befa64',
  );
  const text = `![Available](${signedUrl})\n\n![Missing](${missing} "Caption")\n`;
  await expect(service.persist(text)).resolves.toEqual({
    markdown: `![Available](${reference})\n\n![Missing](/files/404 "Caption")\n`,
    fileIds: [file.id],
  });
});

it('propagates lookup errors instead of replacing images', async () => {
  const error = new Error('Database unavailable');
  vi.mocked(workspaceFiles.listWorkspaceFiles).mockRejectedValueOnce(error);
  await expect(service.persist(`![Image](${signedUrl})`)).rejects.toBe(error);
});

it.each(['9007199254740993', 'Case/Sensitive'])(
  'preserves file ID %s from the matching storage key',
  async (id) => {
    const key = `files/2026/11/26/id-${Buffer.from(id).toString('base64url')}.png`;
    vi.mocked(workspaceFiles.listWorkspaceFiles).mockResolvedValueOnce({
      edges: [
        { node: Object.assign({}, file, { storageKey: key, id }), cursor: id },
      ],
      pageInfo: {
        hasNextPage: false,
        hasPreviousPage: false,
        startCursor: id,
        endCursor: id,
      },
    });
    const saved = await service.persist(`![Image](/files/${key})`);
    expect(saved.fileIds).toEqual([id]);
  },
);

it('rejects malformed paths and never links a different storage key', async () => {
  const missing = await service.persist(
    `![Image](${signedUrl.replace('.png', '.jpg')})`,
  );
  expect(missing.fileIds).toEqual([]);
  expect(missing.markdown).toContain(files.missingFileUrl);
  await expect(
    service.persist('![Image](/files/files/not-a-uuid.png)'),
  ).rejects.toThrow('Invalid image file reference');
});

it('looks up every distinct Markdown file across connection pages in stable lock order', async () => {
  const ids = Array.from(
    { length: 100 },
    (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  );
  ids.push(file.id);
  const body = ids
    .toReversed()
    .map((id) => `![](/files/files/2026/11/26/${id}.png)`)
    .join('\n\n');
  const saved = await service.persist(body);
  expect(saved.fileIds).toEqual([file.id]);
  const calls = vi.mocked(workspaceFiles.listWorkspaceFiles).mock.calls;
  expect(calls.map(([args]) => args.first)).toEqual([100, 1]);
  const keys = ids.map((id) => `files/2026/11/26/${id}.png`);
  expect(calls.map(([, where]) => where)).toEqual([
    { storageKey: { $in: keys.slice(0, 100) } },
    { storageKey: { $in: keys.slice(100) } },
  ]);
});
