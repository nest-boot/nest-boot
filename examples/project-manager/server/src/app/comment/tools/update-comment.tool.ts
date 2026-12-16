import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { UpdateCommentInput } from '../dtos/update-comment.input.js';
import { Comment } from '../entities/comment.entity.js';
import { commentToolResultSchema } from '../schemas/comment-tool-result.schema.js';
import { CommentService } from '../services/comment.service.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(UpdateCommentInput).strict(),
});

@MastraAuthorize('update', Comment)
@Injectable()
export class UpdateCommentTool extends BaseTool({
  description: 'Update a comment by ID in the current workspace.',
  inputSchema,
  outputSchema: commentToolResultSchema,
}) {
  constructor(private readonly commentService: CommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.commentService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return commentToolResultSchema.parse(resource);
  }
}
