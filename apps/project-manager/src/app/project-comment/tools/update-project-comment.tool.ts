import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { ProjectCommentUpdateInput } from '../dtos/project-comment-update.input.js';
import { ProjectComment } from '../entities/project-comment.entity.js';
import { projectCommentToolResultSchema } from '../schemas/project-comment-tool-result.schema.js';
import { ProjectCommentService } from '../services/project-comment.service.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(ProjectCommentUpdateInput).strict(),
});

@MastraAuthorize('update', ProjectComment)
@Injectable()
export class UpdateProjectCommentTool extends BaseTool({
  description: 'Update a project comment by ID in the current workspace.',
  inputSchema,
  outputSchema: projectCommentToolResultSchema,
}) {
  constructor(private readonly projectCommentService: ProjectCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.projectCommentService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return projectCommentToolResultSchema.parse(resource);
  }
}
