import type { EntityManager } from '@mikro-orm/core';
import { StorageService } from '@nest-boot/storage';
import { ApplicationConfig } from '@nestjs/core';

import type { File } from '../entities/file.entity.js';
import type { FileService } from './file.service.js';
import { FileMarkdownService } from './file-markdown.service.js';

const config = new ApplicationConfig();
config.setGlobalPrefix('api');
const storage = new StorageService(
  { bucket: 'test', region: 'us-east-1' },
  config,
);
const workspaceId = '101';
const file = {
  id: '6636648d-0c03-405c-aca4-bdef0dd88af9',
  storageKey: 'files/2026/11/26/6636648d-0c03-405c-aca4-bdef0dd88af9.png',
  mimeType: 'image/png',
} as File;
const temporaryKey = 'tmp/6636648d-0c03-405c-aca4-bdef0dd88af9.png';
const resourceUrl = `https://storage.example.test/bucket/${temporaryKey}?response-content-type=image%2Fpng`;
const downloadUrl = `/api/downloads/${file.storageKey}?token=test`;
const signedUrl = `${downloadUrl}#file=${file.id}`;
const reference = `file:${file.id}`;
const em = {} as EntityManager;
const files = {
  findAttachments: vi.fn<FileService['findAttachments']>(),
  storeFromUrl: vi.fn<FileService['storeFromUrl']>(),
  signUrl: vi.fn<FileService['signUrl']>(),
};
const service = new FileMarkdownService(
  storage,
  files as unknown as FileService,
);

beforeEach(() => {
  vi.spyOn(storage, 'isTemporaryFile').mockImplementation(
    async (url) => url === resourceUrl || url === temporaryKey,
  );
  files.findAttachments.mockImplementation(async (scope, ids) =>
    scope === workspaceId && ids.includes(file.id) ? [file] : [],
  );
  files.storeFromUrl.mockResolvedValue(file);
  files.signUrl.mockResolvedValue(signedUrl);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('promotes each staged object once and preserves unrelated Markdown', async () => {
  const description = [
    `![Inline](${resourceUrl} "title")`,
    '![Reference][image]',
    `![Relative](${temporaryKey})`,
    `[image]: ${resourceUrl}`,
    `[ordinary]: ${resourceUrl}`,
  ].join('\n\n');

  const saved = await service.persist(em, workspaceId, description, []);
  expect(saved.fileIds).toEqual([file.id]);
  expect(saved.markdown).toContain(`![Inline](${reference} "title")`);
  expect(saved.markdown).toContain(`[image]: ${reference}`);
  expect(saved.markdown).toContain(`![Relative](${temporaryKey})`);
  expect(saved.markdown).toContain(`[ordinary]: ${resourceUrl}`);
  expect(files.storeFromUrl).toHaveBeenCalledExactlyOnceWith(
    em,
    workspaceId,
    { originalSource: resourceUrl },
    [],
    {
      extension: 'png',
      allowedMimeTypes: expect.arrayContaining(['image/png']),
    },
  );
});

it('signs and restores references without promoting the existing file again', async () => {
  const saved = `![Inline](${reference})\n\n![Second](${reference})\n`;
  const signed = await service.sign(workspaceId, saved);
  expect(signed).toContain(signedUrl);
  expect(files.signUrl).toHaveBeenCalledExactlyOnceWith(workspaceId, file);
  await expect(service.persist(em, workspaceId, signed, [])).resolves.toEqual({
    markdown: saved,
    fileIds: [file.id],
  });
  expect(files.storeFromUrl).not.toHaveBeenCalled();
});

it('checks the selected workspace and the key associated with the file ID', async () => {
  for (const value of [reference, signedUrl]) {
    await expect(
      service.persist(em, '202', `![Image](${value})`, []),
    ).rejects.toThrow('Image file is unavailable in this workspace');
  }
  await expect(
    service.persist(
      em,
      workspaceId,
      `![Image](${signedUrl.replace('.png', '.jpg')})`,
      [],
    ),
  ).rejects.toThrow('Image file is unavailable in this workspace');
  await expect(
    service.persist(em, workspaceId, `![Image](${downloadUrl})`, []),
  ).rejects.toThrow('Invalid image file reference');
});
