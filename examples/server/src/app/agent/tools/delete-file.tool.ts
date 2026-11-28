import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { File } from '@/app/file/entities/file.entity.js';
import { fileIdSchema } from '@/app/file/schemas/file-id.schema.js';
import { FileService } from '@/app/file/services/file.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: fileIdSchema });

@Can('delete', File)
@Injectable()
export class DeleteFileTool extends BaseTool({
  description: 'Delete a file by ID in the current workspace.',
  inputSchema,
  outputSchema: z.object({ id: fileIdSchema }),
}) {
  constructor(private readonly fileService: FileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.fileService.delete(getAgentWorkspace(), input.id);
    return { id };
  }
}
