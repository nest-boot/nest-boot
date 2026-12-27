import { OrderDirection } from '@nest-boot/graphql-connection';
import { t } from '@nest-boot/i18n';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import type { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { Issue } from '../entities/issue.entity.js';
import { issueQueryToolFilterSchema } from '../schemas/issue-query-tool-filter.schema.js';
import { IssueService } from '../services/issue.service.js';
import { buildIssueToolFilter } from '../utils/build-issue-tool-filter.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';

const issueOrderMappings = {
  NUMBER: { field: 'number', defaultDirection: OrderDirection.DESC },
  POSITION: { field: 'position', defaultDirection: OrderDirection.ASC },
  SUB_ISSUE_POSITION: {
    field: 'subIssuePosition',
    defaultDirection: OrderDirection.ASC,
  },
  PRIORITY: { field: 'priority', defaultDirection: OrderDirection.ASC },
  ESTIMATE: { field: 'estimate', defaultDirection: OrderDirection.DESC },
  DUE_DATE: { field: 'dueDate', defaultDirection: OrderDirection.ASC },
  STARTED_AT: { field: 'startedAt', defaultDirection: OrderDirection.DESC },
  COMPLETED_AT: { field: 'completedAt', defaultDirection: OrderDirection.DESC },
  CANCELED_AT: { field: 'canceledAt', defaultDirection: OrderDirection.DESC },
  CREATED_AT: { field: 'createdAt', defaultDirection: OrderDirection.DESC },
  UPDATED_AT: { field: 'updatedAt', defaultDirection: OrderDirection.DESC },
} satisfies Record<
  string,
  {
    field: NonNullable<IssueConnectionArgs['orderBy']>['field'];
    defaultDirection: OrderDirection;
  }
>;

const inputSchema = issueQueryToolFilterSchema.extend({
  orderBy: z
    .enum([
      'NUMBER',
      'POSITION',
      'SUB_ISSUE_POSITION',
      'PRIORITY',
      'ESTIMATE',
      'DUE_DATE',
      'STARTED_AT',
      'COMPLETED_AT',
      'CANCELED_AT',
      'CREATED_AT',
      'UPDATED_AT',
    ])
    .optional(),
  orderDirection: z.enum(OrderDirection).optional(),
  first: z.number().int().min(1).max(25).default(10),
  after: z.string().min(1).max(2000).optional(),
});

@MastraAuthorize('read', Issue)
@Injectable()
export class ListIssuesTool extends BaseTool({
  description:
    'List a page of workspace issues with optional full-text query, status/assignee/project/label/priority/estimate filters, and sorting. Use POSITION for the workspace manual order.',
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
    const {
      projectId,
      orderBy,
      orderDirection,
      query,
      includeArchived,
      includeTrashed,
      first,
      after,
    } = input;
    const orderConfig =
      orderBy == null ? undefined : issueOrderMappings[orderBy];
    const args: IssueConnectionArgs = {
      query,
      triage: input.triage,
      includeArchived,
      includeTrashed,
      first,
      after,
      orderBy: orderConfig
        ? {
            field: orderConfig.field,
            direction: orderDirection ?? orderConfig.defaultDirection,
          }
        : typeof input.parentId === 'string'
          ? {
              field: 'subIssuePosition',
              direction: orderDirection ?? OrderDirection.ASC,
            }
          : undefined,
      filter: buildIssueToolFilter(input, {
        includeProject: typeof projectId !== 'string',
      }),
    };

    let page;
    if (typeof projectId !== 'string') {
      page = await this.issueService.listIssues(workspace, args);
    } else {
      const project = await this.projectService.get(workspace, projectId);
      if (!project) {
        throw new NotFoundException(t('project:not_found'));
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
