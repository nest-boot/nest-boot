import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { ProjectCommentCreateInput } from '../dtos/project-comment-create.input.js';
import { ProjectComment } from '../entities/project-comment.entity.js';
import { projectCommentToolResultSchema } from '../schemas/project-comment-tool-result.schema.js';
import { ProjectCommentService } from '../services/project-comment.service.js';

const inputSchema = toZodSchema(ProjectCommentCreateInput).strict();

@MastraAuthorize('create', ProjectComment)
@Injectable()
export class CreateProjectCommentTool extends BaseTool({
  description:
    'Create a project comment in the current workspace. Requires a project ID. Set parentId to the comment being answered.',
  inputSchema,
  outputSchema: projectCommentToolResultSchema,
}) {
  constructor(private readonly projectCommentService: ProjectCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.projectCommentService.create(
      getAgentWorkspace(),
      input,
    );
    return projectCommentToolResultSchema.parse(resource);
  }
}
