import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { CreateIssueRelationInput } from '@/app/issue/dtos/create-issue-relation.input.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { issueRelationToolResultSchema } from '../schemas/issue-relation-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import { toIssueRelationToolResult } from '../utils/to-issue-relation-tool-result.util.js';

const inputSchema = toZodSchema(CreateIssueRelationInput).strict();

@MastraAuthorize('update', Issue)
@Injectable()
export class CreateIssueRelationTool extends BaseTool({
  description:
    'Create a typed relation between two issues (BLOCKS, BLOCKED_BY, RELATES_TO, or DUPLICATE_OF). Marking DUPLICATE_OF automatically moves the source issue to Duplicate status.',
  inputSchema,
  outputSchema: issueRelationToolResultSchema,
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const relation = await this.issueService.createIssueRelation(
      getAgentWorkspace(),
      input,
    );
    return toIssueRelationToolResult(relation);
  }
}
