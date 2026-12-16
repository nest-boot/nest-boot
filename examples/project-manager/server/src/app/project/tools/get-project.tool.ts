import { calendarDateSchema } from '@nest-boot/graphql';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Project } from '../entities/project.entity.js';
import { ProjectService } from '../services/project.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('read', Project)
@Injectable()
export class GetProjectTool extends BaseTool({
  description:
    'Get a project by ID, including its lifecycle status ID, description, planned dates, priority, and trash status.',
  inputSchema,
  outputSchema: z
    .object({
      id: uuidIdSchema,
      name: z.string(),
      description: z.string().nullable(),
      startDate: calendarDateSchema.nullable(),
      targetDate: calendarDateSchema.nullable(),
      priority: prioritySchema.nullable(),
      statusId: uuidIdSchema,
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
      startDate: project.startDate,
      targetDate: project.targetDate,
      priority: project.priority,
      statusId: project.status.id,
      archivedAt: project.archivedAt?.toISOString() ?? null,
      trashedAt: project.trashedAt?.toISOString() ?? null,
    };
  }
}
