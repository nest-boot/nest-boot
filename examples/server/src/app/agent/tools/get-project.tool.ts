import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('read', Project)
@Injectable()
export class GetProjectTool extends BaseTool({
  description:
    'Get a project by ID, including its description, priority, and trash status.',
  inputSchema,
  outputSchema: z
    .object({
      id: uuidIdSchema,
      name: z.string(),
      description: z.string().nullable(),
      priority: prioritySchema.nullable(),
      archivedAt: z.iso.datetime().nullable(),
      trashedAt: z.iso.datetime().nullable(),
    })
    .nullable(),
}) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const project = await this.projectService.get(
      getAgentWorkspace(),
      input.id,
    );
    if (!project) {
      return null;
    }
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      priority: project.priority,
      archivedAt: project.archivedAt?.toISOString() ?? null,
      trashedAt: project.trashedAt?.toISOString() ?? null,
    };
  }
}
