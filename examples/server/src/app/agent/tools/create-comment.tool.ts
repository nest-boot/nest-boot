import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { CreateCommentInput } from '@/app/comment/dtos/create-comment.input.js';
import { Comment } from '@/app/comment/entities/comment.entity.js';
import { CommentService } from '@/app/comment/services/comment.service.js';

import { commentToolResultSchema } from '../schemas/comment-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toZodSchema(CreateCommentInput).strict();

@PreAuthorize('create', Comment)
@Injectable()
export class CreateCommentTool extends BaseTool({
  description:
    'Create a comment in the current workspace. Requires an issue ID.',
  inputSchema,
  outputSchema: commentToolResultSchema,
}) {
  constructor(private readonly commentService: CommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.commentService.create(
      getAgentWorkspace(),
      input,
    );
    return commentToolResultSchema.parse(resource);
  }
}
