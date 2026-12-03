import { Can } from '@nest-boot/auth';
import { CreateFileInput, File, FileService } from '@nest-boot/file';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toZodSchema(CreateFileInput).strict();

@Can('create', File)
@Injectable()
export class CreateFileTool extends BaseTool({
  description:
    'Create a file in the current workspace. Import from a user-provided HTTPS source.',
  inputSchema,
  outputSchema: fileToolResultSchema,
}) {
  constructor(private readonly fileService: FileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.fileService.importFile(
      getAgentWorkspace(),
      input,
      { background: true },
    );
    return fileToolResultSchema.parse(resource);
  }
}
