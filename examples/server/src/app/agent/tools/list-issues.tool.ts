import { PreAuthorize } from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import type { IssueConnectionArgs } from '@/app/issue/dtos/issue-connection.args.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';
const inputSchema = z.strictObject({
  projectId: uuidIdSchema.optional(),
  number: z.number().int().positive().optional(),
  search: z.string().trim().max(240).optional(),
  labelId: uuidIdSchema.optional(),
  orderBy: z.enum(['NUMBER', 'POSITION']).optional(),
  includeArchived: z.boolean().default(false),
  includeTrashed: z.boolean().default(false),
  first: z.number().int().min(1).max(25).default(10),
  after: z.string().min(1).max(2000).optional(),
});

@PreAuthorize('read', Issue)
@Injectable()
export class ListIssuesTool extends BaseTool({
  description:
    'List a page of workspace issues. Filter by issue number or project ID. Use POSITION for the workspace manual order.',
  inputSchema,
  outputSchema: z.object({
    issues: z.array(issueToolResultSchema),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(
    private readonly issueService: IssueService,
    private readonly projectService: ProjectService,
  ) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const { projectId, number, orderBy, ...pagination } = input;
    const args: IssueConnectionArgs = {
      ...pagination,
      orderBy:
        orderBy == null
          ? undefined
          : orderBy === 'POSITION'
            ? { field: 'position', direction: OrderDirection.ASC }
            : { field: 'number', direction: OrderDirection.DESC },
      filter: number === undefined ? undefined : { number: { $eq: number } },
    };
    let page;
    if (!projectId) {
      page = await this.issueService.listIssues(workspace, args);
    } else {
      const project = await this.projectService.get(workspace, projectId);
      if (!project) {
        throw new NotFoundException('Project not found');
      }
      page = await this.issueService.listProjectIssues(
        workspace,
        project,
        args,
      );
    }
    return {
      issues: page.edges.map(({ node }) => toIssueToolResult(node)),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
