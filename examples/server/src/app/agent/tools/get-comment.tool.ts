import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { Comment } from '@/app/comment/entities/comment.entity.js';
import { CommentService } from '@/app/comment/services/comment.service.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { commentToolResultSchema } from '../schemas/comment-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@PreAuthorize('read', Comment)
@Injectable()
export class GetCommentTool extends BaseTool({
  description: 'Get a comment by ID in the current workspace.',
  inputSchema,
  outputSchema: commentToolResultSchema.nullable(),
}) {
  constructor(private readonly commentService: CommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.commentService.get(
      getAgentWorkspace(),
      input.id,
    );
    if (!resource) {
      return null;
    }
    return commentToolResultSchema.parse(resource);
  }
}
