import {
  Can,
  WorkspaceMember,
  WorkspaceMemberService,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

import { toolPaginationSchema } from '../schemas/tool-pagination.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toolPaginationSchema.extend({
  name: z.string().trim().min(1).max(255).optional(),
});

@Can('read', Issue)
@Can('read', WorkspaceMember)
@Injectable()
export class ListIssueAssigneesTool extends BaseTool({
  description:
    'List eligible issue assignees in the current workspace. Optionally filter by exact display name.',
  inputSchema,
  outputSchema: z.object({
    members: z.array(z.object({ id: bigintIdSchema, name: z.string() })),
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
