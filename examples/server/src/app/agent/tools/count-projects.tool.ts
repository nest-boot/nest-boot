import { PreAuthorize } from '@nest-boot/auth';
import { CountPrecision } from '@nest-boot/graphql-connection';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  includeArchived: z.boolean().default(false),
  includeTrashed: z.boolean().default(false),
});

@PreAuthorize('read', Project)
@Injectable()
export class CountProjectsTool extends BaseTool({
  description:
    'Count projects in the workspace with the same filters as listProjects.',
  inputSchema,
  outputSchema: z.object({
    count: z.number().int().nonnegative(),
    precision: z.enum(CountPrecision),
  }),
}) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const { name, ...visibility } = input;
    return await this.projectService.count(getAgentWorkspace(), {
      ...visibility,
      filter: name === undefined ? undefined : { name: { $eq: name } },
    });
  }
}
