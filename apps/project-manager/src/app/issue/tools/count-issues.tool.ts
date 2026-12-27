import { CountPrecision } from '@nest-boot/graphql-connection';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Issue } from '../entities/issue.entity.js';
import { issueQueryToolFilterSchema } from '../schemas/issue-query-tool-filter.schema.js';
import { IssueService } from '../services/issue.service.js';
import { buildIssueToolFilter } from '../utils/build-issue-tool-filter.util.js';

const inputSchema = issueQueryToolFilterSchema;

@MastraAuthorize('read', Issue)
@Injectable()
export class CountIssuesTool extends BaseTool({
  description:
    'Count issues in the workspace, with the same query, dimension, and visibility filters as list_issues.',
  inputSchema,
  outputSchema: z.object({
    count: z.number().int().nonnegative(),
    precision: z.enum(CountPrecision),
  }),
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const { query, includeArchived, includeTrashed } = input;
    return await this.issueService.countIssues(getAgentWorkspace(), {
      query,
      triage: input.triage,
      includeArchived,
      includeTrashed,
      filter: buildIssueToolFilter(input),
    });
  }
}
