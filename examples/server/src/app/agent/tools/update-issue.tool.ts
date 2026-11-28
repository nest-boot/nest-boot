import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { UpdateIssueInput } from '@/app/issue/dtos/update-issue.input.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';
const inputSchema = z.strictObject({
  id: bigintIdSchema,
  input: toZodSchema(UpdateIssueInput).strict(),
});

@Can('update', Issue)
@Injectable()
export class UpdateIssueTool extends BaseTool({
  description:
    'Update the supplied fields on an issue. Set projectId to null to unlink it.',
  inputSchema,
  outputSchema: issueToolResultSchema,
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const issue = await this.issueService.updateIssue(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return toIssueToolResult(issue);
  }
}
