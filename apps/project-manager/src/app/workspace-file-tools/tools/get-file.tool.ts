import { WorkspaceFile, WorkspaceFileService } from '@nest-boot/file';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('read', WorkspaceFile)
@Injectable()
export class GetFileTool extends BaseTool({
  description: 'Get a file by ID in the current workspace.',
  inputSchema,
  outputSchema: fileToolResultSchema.nullable(),
}) {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.workspaceFileService.getWorkspaceFile(input.id);
    if (!resource) {
      return null;
    }
    return fileToolResultSchema.parse({
      ...resource,
      used: await this.workspaceFileService.isWorkspaceFileUsed(resource),
    });
  }
}
