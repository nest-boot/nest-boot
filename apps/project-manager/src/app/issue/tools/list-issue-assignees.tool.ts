import {
  WorkspaceMember,
  WorkspaceMemberService,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Issue } from '../entities/issue.entity.js';

const inputSchema = toolPaginationSchema.extend({
  name: z.string().trim().min(1).max(255).optional(),
});

@MastraAuthorize('read', Issue)
@MastraAuthorize('read', WorkspaceMember)
@Injectable()
export class ListIssueAssigneesTool extends BaseTool({
  description:
    'List eligible issue assignees in the current workspace. Optionally filter by exact display name.',
  inputSchema,
  outputSchema: z.object({
    members: z.array(z.object({ id: uuidIdSchema, name: z.string() })),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(private readonly workspaceMemberService: WorkspaceMemberService) {
    super();
  }

  async execute({ name, ...page }: z.output<typeof inputSchema>) {
    const { edges, pageInfo } =
      await this.workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
        getAgentWorkspace(),
        {
          ...page,
          filter: {
            type: { $eq: WorkspaceMemberType.USER },
            status: { $eq: WorkspaceMemberStatus.ACTIVE },
            ...(name && { name: { $eq: name } }),
          },
        },
      );
    return {
      members: edges.map(({ node }) => ({ id: node.id, name: node.name })),
      nextCursor: pageInfo.hasNextPage ? (pageInfo.endCursor ?? null) : null,
    };
  }
}
