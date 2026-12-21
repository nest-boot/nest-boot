import {
  CreateWorkspaceFileInput,
  WorkspaceFile,
  WorkspaceFileService,
} from '@nest-boot/file';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { fileToolResultSchema } from '../schemas/file-tool-result.schema.js';

const inputSchema = toZodSchema(CreateWorkspaceFileInput).strict();

@MastraAuthorize('create', WorkspaceFile)
@Injectable()
export class CreateFileTool extends BaseTool({
  description:
    'Queue a file import from a user-provided HTTPS source. Use get_file with the returned ID to check its status.',
  inputSchema,
  outputSchema: fileToolResultSchema,
}) {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.workspaceFileService.importWorkspaceFile(
      input,
      {
        background: true,
      },
    );
    return fileToolResultSchema.parse({
      ...resource,
      used: await this.workspaceFileService.isWorkspaceFileUsed(resource),
    });
  }
}
