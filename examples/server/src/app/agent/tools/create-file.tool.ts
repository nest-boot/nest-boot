import { PreAuthorize } from '@nest-boot/auth';
import { CreateFileInput, File, FileService } from '@nest-boot/file';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';

const inputSchema = toZodSchema(CreateFileInput).strict();

@PreAuthorize('create', File)
@Injectable()
export class CreateFileTool extends BaseTool({
  description:
    'Queue a file import from a user-provided HTTPS source. Use getFile with the returned ID to check its status.',
  inputSchema,
  outputSchema: fileToolResultSchema,
}) {
  constructor(private readonly fileService: FileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.fileService.importFile(input, {
      background: true,
    });
    return fileToolResultSchema.parse(resource);
  }
}
