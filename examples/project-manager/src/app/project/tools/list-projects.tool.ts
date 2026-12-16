import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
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
  first: z.number().int().min(1).max(25).default(10),
  after: z.string().min(1).max(2000).optional(),
});

@MastraAuthorize('read', Project)
@Injectable()
export class ListProjectsTool extends BaseTool({
  description:
    'List one page of projects in the workspace. Filter by exact name, status ID, or label ID, or search across name and description. Use null labelId to find unlabeled projects.',
  inputSchema,
  outputSchema: z.object({
    projects: z.array(
      z.object({
        id: uuidIdSchema,
        name: z.string(),
        priority: prioritySchema.nullable(),
        statusId: uuidIdSchema,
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
    const { name, statusId, labelId, ...pagination } = input;
    const page = await this.projectService.list(getAgentWorkspace(), {
      ...pagination,
      filter: projectConnectionDefinition.filterQuerySchema.parse({
        ...(name === undefined ? {} : { name: { $eq: name } }),
        ...(statusId === undefined ? {} : { status_id: { $eq: statusId } }),
        ...(labelId === undefined ? {} : { label_id: { $eq: labelId } }),
      }),
    });
    return {
      projects: page.edges.map(({ node }) => ({
        id: node.id,
        name: node.name,
        priority: node.priority,
        statusId: node.status.id,
        archivedAt: node.archivedAt?.toISOString() ?? null,
        trashedAt: node.trashedAt?.toISOString() ?? null,
      })),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
