import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { UpdateCommentInput } from '@/app/comment/dtos/update-comment.input.js';
import { Comment } from '@/app/comment/entities/comment.entity.js';
import { CommentService } from '@/app/comment/services/comment.service.js';
import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';

import { commentToolResultSchema } from '../schemas/comment-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  id: bigintIdSchema,
  input: toZodSchema(UpdateCommentInput).strict(),
});

@Can('update', Comment)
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
