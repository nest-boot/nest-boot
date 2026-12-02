import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { File, FileService, UpdateFileInput } from '@nest-boot/storage';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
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
