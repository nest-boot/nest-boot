import { File, FileService, FileStatus } from '@nest-boot/file';
import { Test } from '@nestjs/testing';

import { CreateFileTool } from './create-file.tool.js';
import { GetFileTool } from './get-file.tool.js';

it('returns an accepted import and reads its status before its metadata is available', async () => {
  const file = Object.assign(new File(), {
    id: '6636648d-0c03-405c-aca4-bdef0dd88af9',
    filename: 'report.pdf',
    status: FileStatus.PENDING,
  });
  const files = {
    importFile: vi.fn().mockResolvedValue(file),
    getFile: vi.fn().mockResolvedValue(file),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      CreateFileTool,
      GetFileTool,
      { provide: FileService, useValue: files },
    ],
  }).compile();
  try {
    const input = { originalSource: 'https://example.org/report.pdf' };
    const created = await moduleRef.get(CreateFileTool).execute(input);
    expect(created).toMatchObject({
      id: file.id,
      status: FileStatus.PENDING,
      mimeType: null,
      size: null,
    });
    expect(files.importFile).toHaveBeenCalledExactlyOnceWith(input, {
      background: true,
    });
    file.status = FileStatus.PROCESSING;
    const read = await moduleRef.get(GetFileTool).execute({ id: created.id });
    expect(read).toMatchObject({
      id: created.id,
      status: FileStatus.PROCESSING,
      mimeType: null,
      size: null,
    });
  } finally {
    await moduleRef.close();
  }
});
