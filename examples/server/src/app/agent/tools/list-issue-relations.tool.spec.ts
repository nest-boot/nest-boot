import { Workspace } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import { Test } from '@nestjs/testing';

import { IssueRelationType } from '@/app/issue/enums/issue-relation-type.enum.js';
import { IssueService } from '@/app/issue/services/issue.service.js';
import { IssueRelationService } from '@/app/issue/services/issue-relation.service.js';

import { ListIssueRelationsTool } from './list-issue-relations.tool.js';

const workspaceId = '0195b6f0-0000-7000-8000-000000000001';
const issueId = '0195b6f0-0000-7000-8000-000000000002';
const relatedIssueId = '0195b6f0-0000-7000-8000-000000000003';
const relationId = '0195b6f0-0000-7000-8000-000000000004';

const emptyConnection = {
  edges: [],
  pageInfo: { hasNextPage: false, endCursor: null },
};

/**
 * Executes `ListIssueRelationsTool` inside a workspace-scoped `RequestContext` with mocked services.
 * @param listIssueRelations - Mock implementation for `IssueRelationService.listIssueRelations`.
 * @param input - Tool execution input payload.
 * @returns Tool execution output along with the mock workspace and target issue.
 */
async function runWithMockServices(
  listIssueRelations: ReturnType<typeof vi.fn>,
  input: Parameters<ListIssueRelationsTool['execute']>[0],
) {
  const workspace = Object.assign(new Workspace(), { id: workspaceId });
  const issue = { id: issueId };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ListIssueRelationsTool,
      {
        provide: IssueService,
        useValue: { getIssue: vi.fn().mockResolvedValue(issue) },
      },
      {
        provide: IssueRelationService,
        useValue: { listIssueRelations },
      },
    ],
  }).compile();

  try {
    const context = new RequestContext({ type: 'http' });
    context.set(Workspace, workspace);
    const result = await RequestContext.run(
      () => moduleRef.get(ListIssueRelationsTool).execute(input),
      context,
    );
    return { result, workspace, issue };
  } finally {
    await moduleRef.close();
  }
}

describe('ListIssueRelationsTool', () => {
  it('routes after to outgoing relations and inverseAfter to incoming relations independently', async () => {
    const outgoingRelation = {
      id: relationId,
      type: IssueRelationType.BLOCKS,
      issue: { id: issueId },
      relatedIssue: { id: relatedIssueId },
    };
    const listIssueRelations = vi
      .fn()
      .mockResolvedValueOnce({
        edges: [{ node: outgoingRelation }],
        pageInfo: { hasNextPage: true, endCursor: 'cursor-out-2' },
      })
      .mockResolvedValueOnce(emptyConnection);

    const { result, workspace, issue } = await runWithMockServices(
      listIssueRelations,
      {
        issueId,
        first: 5,
        after: 'cursor-out-1',
        inverseAfter: 'cursor-in-1',
      },
    );

    expect(listIssueRelations).toHaveBeenNthCalledWith(
      1,
      workspace,
      issue,
      'outgoing',
      { first: 5, after: 'cursor-out-1', filter: undefined },
    );
    expect(listIssueRelations).toHaveBeenNthCalledWith(
      2,
      workspace,
      issue,
      'incoming',
      { first: 5, after: 'cursor-in-1', filter: undefined },
    );
    expect(result).toEqual({
      relations: [
        {
          id: relationId,
          type: IssueRelationType.BLOCKS,
          issueId,
          relatedIssueId,
        },
      ],
      nextCursor: 'cursor-out-2',
      inverseRelations: [],
      inverseNextCursor: null,
    });
  });

  it('skips the unselected direction and parses type filters when direction and type are provided', async () => {
    const listIssueRelations = vi.fn().mockResolvedValue(emptyConnection);

    const { workspace, issue } = await runWithMockServices(listIssueRelations, {
      issueId,
      direction: 'INCOMING',
      type: IssueRelationType.DUPLICATE,
      first: 10,
      after: 'ignored-outgoing-cursor',
      inverseAfter: 'cursor-in-only',
    });

    expect(listIssueRelations).toHaveBeenCalledExactlyOnceWith(
      workspace,
      issue,
      'incoming',
      {
        first: 10,
        after: 'cursor-in-only',
        filter: { type: { $eq: IssueRelationType.DUPLICATE } },
      },
    );
  });
});
