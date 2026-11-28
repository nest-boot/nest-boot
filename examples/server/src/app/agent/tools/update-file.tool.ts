import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { UpdateFileInput } from '@/app/file/dtos/update-file.input.js';
import { File } from '@/app/file/entities/file.entity.js';
import { fileIdSchema } from '@/app/file/schemas/file-id.schema.js';
import { FileService } from '@/app/file/services/file.service.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  id: fileIdSchema,
  input: toZodSchema(UpdateFileInput).strict(),
});

@Can('update', File)
@Injectable()
export class UpdateFileTool extends BaseTool({
  description: 'Update a file by ID in the current workspace.',
  inputSchema,
  outputSchema: fileToolResultSchema,
}) {
  constructor(private readonly fileService: FileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.fileService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return fileToolResultSchema.parse(resource);
  }
}
