import {
  FileStatus,
  WorkspaceFile,
  WorkspaceFileService,
} from '@nest-boot/file';
import { Test } from '@nestjs/testing';

import { CreateFileTool } from './create-file.tool.js';
import { GetFileTool } from './get-file.tool.js';

it('returns an accepted import and reads its status before its metadata is available', async () => {
  const file = Object.assign(new WorkspaceFile(), {
    id: '6636648d-0c03-405c-aca4-bdef0dd88af9',
    filename: 'report.pdf',
    status: FileStatus.PENDING,
  });
  const files = {
    importWorkspaceFile: vi.fn().mockResolvedValue(file),
    getWorkspaceFile: vi.fn().mockResolvedValue(file),
    isWorkspaceFileUsed: vi.fn().mockResolvedValue(false),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      CreateFileTool,
      GetFileTool,
      { provide: WorkspaceFileService, useValue: files },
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
      used: false,
    });
    expect(files.importWorkspaceFile).toHaveBeenCalledExactlyOnceWith(input, {
      background: true,
    });
    file.status = FileStatus.PROCESSING;
    const read = await moduleRef.get(GetFileTool).execute({ id: created.id });
    expect(read).toMatchObject({
      id: created.id,
      status: FileStatus.PROCESSING,
      mimeType: null,
      size: null,
      used: false,
    });
  } finally {
    await moduleRef.close();
  }
});
