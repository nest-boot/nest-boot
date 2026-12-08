import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { MoveIssueInput } from '@/app/issue/dtos/move-issue.input.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueOrderService } from '@/app/issue/services/issue-order.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(MoveIssueInput).strict(),
});

@MastraAuthorize('update', Issue)
@Injectable()
export class MoveSubIssueTool extends BaseTool({
  description:
    'Reorder an active sub-issue before or after another active sibling sub-issue under the same parent without changing global issue order. Provide exactly one sibling anchor ID.',
  inputSchema,
  outputSchema: issueToolResultSchema,
}) {
  constructor(private readonly issueOrderService: IssueOrderService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const issue = await this.issueOrderService.moveSubIssue(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return toIssueToolResult(issue);
  }
}
