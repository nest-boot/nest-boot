import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { CreateCommentInput } from '../dtos/create-comment.input.js';
import { Comment } from '../entities/comment.entity.js';
import { commentToolResultSchema } from '../schemas/comment-tool-result.schema.js';
import { CommentService } from '../services/comment.service.js';

const inputSchema = toZodSchema(CreateCommentInput).strict();

@MastraAuthorize('create', Comment)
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
