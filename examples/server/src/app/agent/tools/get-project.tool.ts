import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: bigintIdSchema });

@Can('read', Project)
@Injectable()
export class GetProjectTool extends BaseTool({
  description:
    'Get a project by ID, including its description and trash status.',
  inputSchema,
  outputSchema: z
    .object({
      id: bigintIdSchema,
      name: z.string(),
      description: z.string().nullable(),
      archivedAt: z.iso.datetime().nullable(),
      deletedAt: z.iso.datetime().nullable(),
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
      archivedAt: project.archivedAt?.toISOString() ?? null,
      deletedAt: project.deletedAt?.toISOString() ?? null,
    };
  }
}
