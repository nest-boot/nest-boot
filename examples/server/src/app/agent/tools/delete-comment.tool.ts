import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { Comment } from '@/app/comment/entities/comment.entity.js';
import { CommentService } from '@/app/comment/services/comment.service.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@PreAuthorize('delete', Comment)
@Injectable()
export class DeleteCommentTool extends BaseTool({
  description: 'Delete a comment by ID in the current workspace.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly commentService: CommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.commentService.delete(getAgentWorkspace(), input.id);
    return { id };
  }
}
