import { WorkspaceFile, WorkspaceFileService } from '@nest-boot/file';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('delete', WorkspaceFile)
@Injectable()
export class DeleteFileTool extends BaseTool({
  description: 'Delete a file by ID in the current workspace.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.workspaceFileService.deleteWorkspaceFile(input.id);
    return { id };
  }
}
