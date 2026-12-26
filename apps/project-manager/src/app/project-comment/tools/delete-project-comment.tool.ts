import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { ProjectComment } from '../entities/project-comment.entity.js';
import { ProjectCommentService } from '../services/project-comment.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('delete', ProjectComment)
@Injectable()
export class DeleteProjectCommentTool extends BaseTool({
  description: 'Delete a project comment by ID in the current workspace.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly projectCommentService: ProjectCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.projectCommentService.delete(
      getAgentWorkspace(),
      input.id,
    );
    return { id };
  }
}
