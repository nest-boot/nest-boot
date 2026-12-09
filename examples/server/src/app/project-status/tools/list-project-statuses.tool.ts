import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { ProjectStatus } from '../entities/project-status.entity.js';
import { ProjectStatusType } from '../enums/project-status-type.enum.js';
import { ProjectStatusService } from '../services/project-status.service.js';

@MastraAuthorize('read', ProjectStatus)
@Injectable()
export class ListProjectStatusesTool extends BaseTool({
  description:
    'List active project statuses and their IDs in the current workspace for creating or updating projects.',
  inputSchema: z.strictObject({}),
  outputSchema: z.object({
    statuses: z.array(
      z.object({
        id: uuidIdSchema,
        name: z.string(),
        type: z.enum(ProjectStatusType),
        description: z.string().nullable(),
        indefinite: z.boolean(),
      }),
    ),
  }),
}) {
  constructor(private readonly projectStatusService: ProjectStatusService) {
    super();
  }

  async execute() {
    const page = await this.projectStatusService.list(getAgentWorkspace(), {
      first: 50,
    });
    return {
      statuses: page.edges.map(
        ({ node: { id, name, type, description, indefinite } }) => ({
          id,
          name,
          type,
          description,
          indefinite,
        }),
      ),
    };
  }
}
