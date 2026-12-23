import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { ProjectComment } from '../entities/project-comment.entity.js';
import { projectCommentToolResultSchema } from '../schemas/project-comment-tool-result.schema.js';
import { ProjectCommentService } from '../services/project-comment.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('read', ProjectComment)
@Injectable()
export class GetProjectCommentTool extends BaseTool({
  description: 'Get a project comment by ID in the current workspace.',
  inputSchema,
  outputSchema: projectCommentToolResultSchema.nullable(),
}) {
  constructor(private readonly projectCommentService: ProjectCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.projectCommentService.get(
      getAgentWorkspace(),
      input.id,
    );
    if (!resource) {
      return null;
    }
    return projectCommentToolResultSchema.parse(resource);
  }
}
