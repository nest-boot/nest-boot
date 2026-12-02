import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { File, FileService } from '@nest-boot/storage';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@Can('read', File)
@Injectable()
export class GetFileTool extends BaseTool({
  description: 'Get a file by ID in the current workspace.',
  inputSchema,
  outputSchema: fileToolResultSchema.nullable(),
}) {
  constructor(private readonly fileService: FileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.fileService.get(getAgentWorkspace(), input.id);
    if (!resource) {
      return null;
    }
    return fileToolResultSchema.parse(resource);
  }
}
