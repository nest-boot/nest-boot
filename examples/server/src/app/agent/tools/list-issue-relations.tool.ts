import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { issueRelationConnectionDefinition } from '@/app/issue/connections/issue-relation.connection-definition.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueRelationType } from '@/app/issue/enums/issue-relation-type.enum.js';
import { IssueService } from '@/app/issue/services/issue.service.js';
import { IssueRelationService } from '@/app/issue/services/issue-relation.service.js';

import { issueRelationToolResultSchema } from '../schemas/issue-relation-tool-result.schema.js';
import { toolPaginationSchema } from '../schemas/tool-pagination.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import { toIssueRelationToolResult } from '../utils/to-issue-relation-tool-result.util.js';

const cursorSchema = z.string().min(1).max(2000).optional();

const inputSchema = toolPaginationSchema.extend({
  issueId: uuidIdSchema,
  direction: z.enum(['OUTGOING', 'INCOMING']).optional(),
  type: z.enum(IssueRelationType).optional(),
  after: cursorSchema.describe(
    'Pagination cursor for outgoing relations (nextCursor).',
  ),
  inverseAfter: cursorSchema.describe(
    'Pagination cursor for incoming inverseRelations (inverseNextCursor).',
  ),
});

@MastraAuthorize('read', Issue)
@Injectable()
export class ListIssueRelationsTool extends BaseTool({
  description:
    'List outgoing (relations) and incoming (inverseRelations) links for an issue, optionally filtered by direction or canonical type. Use after (nextCursor) to paginate outgoing relations and inverseAfter (inverseNextCursor) to paginate incoming inverseRelations.',
  inputSchema,
  outputSchema: z.object({
    relations: z.array(issueRelationToolResultSchema),
    nextCursor: z.string().nullable(),
    inverseRelations: z.array(issueRelationToolResultSchema),
    inverseNextCursor: z.string().nullable(),
  }),
}) {
  constructor(
    private readonly issueService: IssueService,
    private readonly issueRelationService: IssueRelationService,
  ) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const issue = await this.issueService.getIssue(workspace, input.issueId);
    const filter = input.type
      ? issueRelationConnectionDefinition.filterQuerySchema.parse({
          type: { $eq: input.type },
        })
      : undefined;
    const outgoingArgs = { first: input.first, after: input.after, filter };
    const incomingArgs = {
      first: input.first,
      after: input.inverseAfter,
      filter,
    };

    const [outgoingPage, incomingPage] = await Promise.all([
      input.direction === 'INCOMING'
        ? null
        : this.issueRelationService.listIssueRelations(
            workspace,
            issue,
            'outgoing',
            outgoingArgs,
          ),
      input.direction === 'OUTGOING'
        ? null
        : this.issueRelationService.listIssueRelations(
            workspace,
            issue,
            'incoming',
            incomingArgs,
          ),
    ]);

    return {
      relations:
        outgoingPage?.edges.map(({ node }) =>
          toIssueRelationToolResult(node),
        ) ?? [],
      nextCursor: outgoingPage?.pageInfo.hasNextPage
        ? (outgoingPage.pageInfo.endCursor ?? null)
        : null,
      inverseRelations:
        incomingPage?.edges.map(({ node }) =>
          toIssueRelationToolResult(node),
        ) ?? [],
      inverseNextCursor: incomingPage?.pageInfo.hasNextPage
        ? (incomingPage.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
