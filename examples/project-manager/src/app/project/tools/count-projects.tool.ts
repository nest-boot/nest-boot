import { CountPrecision } from '@nest-boot/graphql-connection';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';
import { Project } from '../entities/project.entity.js';
import { ProjectService } from '../services/project.service.js';

const inputSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  statusId: uuidIdSchema.optional(),
  labelId: uuidIdSchema.nullish(),
  query: z.string().trim().min(1).max(240).optional(),
  includeArchived: z.boolean().default(false),
  includeTrashed: z.boolean().default(false),
});

@MastraAuthorize('read', Project)
@Injectable()
export class CountProjectsTool extends BaseTool({
  description:
    'Count projects in the workspace with the same search, name, status, label, and visibility filters as list_projects.',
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
    const { name, statusId, labelId, ...visibility } = input;
    return await this.projectService.count(getAgentWorkspace(), {
      ...visibility,
      filter: projectConnectionDefinition.filterQuerySchema.parse({
        ...(name === undefined ? {} : { name: { $eq: name } }),
        ...(statusId === undefined ? {} : { status_id: { $eq: statusId } }),
        ...(labelId === undefined ? {} : { label_id: { $eq: labelId } }),
      }),
    });
  }
}
