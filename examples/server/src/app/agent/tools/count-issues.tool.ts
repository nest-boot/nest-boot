import { Can } from '@nest-boot/auth';
import { CountPrecision } from '@nest-boot/graphql-connection';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  number: z.number().int().positive().optional(),
  search: z.string().trim().max(240).optional(),
  labelId: bigintIdSchema.optional(),
  includeArchived: z.boolean().default(false),
  includeDeleted: z.boolean().default(false),
});

@Can('read', Issue)
@Injectable()
export class CountIssuesTool extends BaseTool({
  description:
    'Count issues in the workspace, with the same number and visibility filters as listIssues.',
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
    const { number, ...visibility } = input;
    return await this.issueService.countIssues(getAgentWorkspace(), {
      ...visibility,
      filter: number === undefined ? undefined : { number: { $eq: number } },
    });
  }
}
