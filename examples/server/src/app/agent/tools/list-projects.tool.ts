import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  query: z.string().trim().min(1).max(240).optional(),
  includeArchived: z.boolean().default(false),
  includeTrashed: z.boolean().default(false),
  first: z.number().int().min(1).max(25).default(10),
  after: z.string().min(1).max(2000).optional(),
});

@MastraAuthorize('read', Project)
@Injectable()
export class ListProjectsTool extends BaseTool({
  description:
    'List one page of projects in the workspace. Optionally search full-text across name/description or filter by exact project name.',
  inputSchema,
  outputSchema: z.object({
    projects: z.array(
      z.object({
        id: uuidIdSchema,
        name: z.string(),
        priority: prioritySchema.nullable(),
        archivedAt: z.iso.datetime().nullable(),
        trashedAt: z.iso.datetime().nullable(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const { name, ...pagination } = input;
    const page = await this.projectService.list(getAgentWorkspace(), {
      ...pagination,
      filter: name === undefined ? undefined : { name: { $eq: name } },
    });
    return {
      projects: page.edges.map(({ node }) => ({
        id: node.id,
        name: node.name,
        priority: node.priority,
        archivedAt: node.archivedAt?.toISOString() ?? null,
        trashedAt: node.trashedAt?.toISOString() ?? null,
      })),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
