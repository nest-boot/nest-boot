import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Project } from '../entities/project.entity.js';
import { ProjectService } from '../services/project.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('delete', Project)
@Injectable()
export class DeleteProjectTool extends BaseTool({
  description: 'Move a project to trash and archive its active issues.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.projectService.deleteProject(
      getAgentWorkspace(),
      input.id,
    );
    return { id };
  }
}
