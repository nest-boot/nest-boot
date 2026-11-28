import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { File } from '@/app/file/entities/file.entity.js';
import { FileService } from '@/app/file/services/file.service.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';
import { toolPaginationSchema } from '../schemas/tool-pagination.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toolPaginationSchema.extend({
  used: z.boolean().optional(),
});

@Can('read', File)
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
  constructor(private readonly fileService: FileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const page = await this.fileService.list(workspace, input);
    return {
      files: page.edges.map(({ node }) => fileToolResultSchema.parse(node)),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
