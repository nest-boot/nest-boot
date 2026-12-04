import { PreAuthorize } from '@nest-boot/auth';
import { File, FileService } from '@nest-boot/file';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@PreAuthorize('delete', File)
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
    const id = await this.fileService.deleteFile(input.id);
    return { id };
  }
}
