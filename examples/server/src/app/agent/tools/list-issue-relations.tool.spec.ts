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

describe('ListIssueRelationsTool', () => {
  it('routes after to outgoing relations and inverseAfter to incoming relations independently', async () => {
    const workspace = Object.assign(new Workspace(), { id: workspaceId });
    const issue = { id: issueId };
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
        () =>
          moduleRef.get(ListIssueRelationsTool).execute({
            issueId,
            first: 5,
            after: 'cursor-out-1',
            inverseAfter: 'cursor-in-1',
          }),
        context,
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
    } finally {
      await moduleRef.close();
    }
  });

  it('does not forward an outgoing after cursor to incoming relations when direction is omitted', async () => {
    const workspace = Object.assign(new Workspace(), { id: workspaceId });
    const issue = { id: issueId };
    const listIssueRelations = vi.fn().mockResolvedValue(emptyConnection);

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

      await RequestContext.run(
        () =>
          moduleRef.get(ListIssueRelationsTool).execute({
            issueId,
            first: 10,
            after: 'cursor-out-only',
          }),
        context,
      );

      expect(listIssueRelations).toHaveBeenNthCalledWith(
        1,
        workspace,
        issue,
        'outgoing',
        { first: 10, after: 'cursor-out-only', filter: undefined },
      );
      expect(listIssueRelations).toHaveBeenNthCalledWith(
        2,
        workspace,
        issue,
        'incoming',
        { first: 10, after: undefined, filter: undefined },
      );
    } finally {
      await moduleRef.close();
    }
  });
});
