import { PreAuthorize } from '@nest-boot/auth';
import { File, FileService, UpdateFileInput } from '@nest-boot/file';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(UpdateFileInput).strict(),
});

@PreAuthorize('update', File)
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
    const resource = await this.fileService.updateFile(input.id, input.input);
    return fileToolResultSchema.parse(resource);
  }
}
