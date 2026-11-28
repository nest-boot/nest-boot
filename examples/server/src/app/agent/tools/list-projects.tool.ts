import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  includeArchived: z.boolean().default(false),
  includeDeleted: z.boolean().default(false),
  first: z.number().int().min(1).max(25).default(10),
  after: z.string().min(1).max(2000).optional(),
});

@Can('read', Project)
@Injectable()
export class ListProjectsTool extends BaseTool({
  description:
    'List one page of projects in the workspace. Optionally filter by exact project name.',
  inputSchema,
  outputSchema: z.object({
    projects: z.array(
      z.object({
        id: bigintIdSchema,
        name: z.string(),
        archivedAt: z.iso.datetime().nullable(),
        deletedAt: z.iso.datetime().nullable(),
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
        archivedAt: node.archivedAt?.toISOString() ?? null,
        deletedAt: node.deletedAt?.toISOString() ?? null,
      })),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
