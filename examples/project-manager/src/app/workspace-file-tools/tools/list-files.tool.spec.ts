import { WorkspaceFileService } from '@nest-boot/file';
import { Test } from '@nestjs/testing';
import { z } from 'zod';

import { ListFilesTool } from './list-files.tool.js';

it('forwards the search expression and flat filters to the workspace file connection', async () => {
  const listWorkspaceFiles = vi.fn().mockResolvedValue({
    edges: [],
    pageInfo: { hasNextPage: true, endCursor: 'next' },
  });
  const moduleRef = await Test.createTestingModule({
    providers: [
      ListFilesTool,
      { provide: WorkspaceFileService, useValue: { listWorkspaceFiles } },
    ],
  }).compile();
  try {
    const tool = moduleRef.get(ListFilesTool);
    const schema = tool.inputSchema;
    if (!(schema instanceof z.ZodObject)) {
      throw new Error('Expected a Zod tool input schema');
    }
    for (const invalid of [
      { filter: { used: false } },
      { workspaceId: 'other' },
      { userId: 'personal' },
      { query: '   ' },
      { mimeType: '  ' },
      { used: 'false' },
    ]) {
      expect(schema.safeParse(invalid).success).toBe(false);
    }
    const input = {
      after: 'cursor',
      query: 'release',
      mimeType: 'image/png',
      used: false,
    };
    expect(schema.parse(input)).toEqual({ ...input, first: 10 });
    expect(await tool.execute({ ...input, first: 10 })).toEqual({
      files: [],
      nextCursor: 'next',
    });
    expect(listWorkspaceFiles).toHaveBeenCalledExactlyOnceWith({
      first: 10,
      after: 'cursor',
      query: 'release',
      filter: {
        mimeType: 'image/png',
        used: false,
      },
    });
  } finally {
    await moduleRef.close();
  }
});
