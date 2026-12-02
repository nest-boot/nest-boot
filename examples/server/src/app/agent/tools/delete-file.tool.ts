import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { File, FileService } from '@nest-boot/storage';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@Can('delete', File)
@Injectable()
export class DeleteFileTool extends BaseTool({
  description: 'Delete a file by ID in the current workspace.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly fileService: FileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.fileService.delete(getAgentWorkspace(), input.id);
    return { id };
  }
}
