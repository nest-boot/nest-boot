import { WorkspaceFile, WorkspaceFileService } from '@nest-boot/file';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';

const inputSchema = toolPaginationSchema.extend({
  query: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .optional()
    .describe(
      'Full-text filename search. Use release for "Release notes.txt". Quote terms with punctuation, such as "logo.png".',
    ),
  mimeType: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .optional()
    .describe('Exact MIME type, for example image/png.'),
  used: z
    .boolean()
    .optional()
    .describe(
      'True for files with visible links, false for unlinked files. Omit for both.',
    ),
});

@MastraAuthorize('read', WorkspaceFile)
@Injectable()
export class ListFilesTool extends BaseTool({
  description:
    'List files in the current workspace. All supplied filename, MIME type and usage filters must match.',
  inputSchema,
  outputSchema: z.object({
    files: z.array(fileToolResultSchema),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const { first, after, query, ...filter } = input;
    const page = await this.workspaceFileService.listWorkspaceFiles({
      first,
      after,
      query,
      filter,
    });
    return {
      files: await Promise.all(
        page.edges.map(async ({ node }) =>
          fileToolResultSchema.parse({
            ...node,
            used: await this.workspaceFileService.isWorkspaceFileUsed(node),
          }),
        ),
      ),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
