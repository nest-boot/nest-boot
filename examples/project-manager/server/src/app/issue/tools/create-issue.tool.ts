import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { RequestContext } from '@nest-boot/request-context';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { createOnce } from '@/app/common/utils/create-once.util.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { CreateIssueInput } from '../dtos/create-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueService } from '../services/issue.service.js';
const inputSchema = toZodSchema(CreateIssueInput).strict();
const outputSchema = z.object({
  id: uuidIdSchema,
  identifier: z.string(),
  title: z.string(),
});
const issueCreation = Symbol('issue-agent-creation');

@MastraAuthorize('create', Issue)
@Injectable()
export class CreateIssueTool extends BaseTool({
  description:
    'Create an issue in the current workspace. Use a status from list_issue_statuses. If requested, use a project ID from list_projects or a parentId for a sub-issue.',
  inputSchema,
  outputSchema,
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  static get creation(): Promise<z.output<typeof outputSchema>> | undefined {
    return RequestContext.get(issueCreation);
  }

  async execute(input: z.output<typeof inputSchema>) {
    return await createOnce(issueCreation, async () => {
      const issue = await this.issueService.createIssue(
        getAgentWorkspace(),
        input,
      );
      return {
        id: issue.id,
        identifier: `#${issue.number}`,
        title: issue.title,
      };
    });
  }
}
