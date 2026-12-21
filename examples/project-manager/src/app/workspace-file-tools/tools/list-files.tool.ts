import { WorkspaceFile, WorkspaceFileService } from '@nest-boot/file';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';

const inputSchema = toolPaginationSchema.extend({
  filter: z.strictObject({ used: z.boolean() }).optional(),
});

@MastraAuthorize('read', WorkspaceFile)
@Injectable()
export class ListFilesTool extends BaseTool({
  description:
    'List a page of files in the current workspace. Optionally filter by whether a file is in use.',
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
    const page = await this.workspaceFileService.listWorkspaceFiles(input);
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
