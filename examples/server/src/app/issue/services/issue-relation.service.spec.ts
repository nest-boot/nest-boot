import { type EntityManager } from '@mikro-orm/core';
import { authorize, Workspace } from '@nest-boot/auth';
import type { ConnectionManager } from '@nest-boot/graphql-connection';
import { BadRequestException, ConflictException } from '@nestjs/common';

import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';
import type { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import type { Issue } from '../entities/issue.entity.js';
import type { IssueRelation } from '../entities/issue-relation.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import type { IssueRepository } from '../repositories/issue.repository.js';
import type { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import type { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { IssueRelationService } from './issue-relation.service.js';

vi.mock('@nest-boot/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nest-boot/auth')>();
  return {
    ...actual,
    PreAuthorize: () => () => undefined,
    authorize: vi.fn(),
  };
});

describe('IssueRelationService', () => {
  const workspace = Object.assign(new Workspace(), {
    id: '0195b6f0-0000-7000-8000-000000000001',
  });
  const issueAId = '0195b6f0-0000-7000-8000-000000000010';
  const issueBId = '0195b6f0-0000-7000-8000-000000000020';
  const relationId = '0195b6f0-0000-7000-8000-000000000099';

  const makeIssue = (
    id: string,
    stateType: WorkflowStateType = WorkflowStateType.UNSTARTED,
    overrides: Partial<Issue> = {},
  ) =>
    ({
      id,
      archivedAt: null,
      trashedAt: null,
      startedAt: null,
      completedAt: null,
      canceledAt: null,
      state: {
        getEntity: () => ({ id: `state-${stateType}`, type: stateType }),
      },
      ...overrides,
    }) as unknown as Issue;

  const createHarness = () => {
    const em = {
      persist: vi.fn(),
      remove: vi.fn(),
      transactional: vi.fn((fn: (txEm: unknown) => Promise<unknown>) => fn(em)),
    };
    const issueRepository = {
      find: vi.fn(),
      assign: vi.fn((target: object, patch: object) =>
        Object.assign(target, patch),
      ),
    };
    const issueRelationRepository = {
      findOne: vi.fn(),
      create: vi.fn((data: object) => ({ id: relationId, ...data })),
      assign: vi.fn((target: object, patch: object) =>
        Object.assign(target, patch),
      ),
      hasDirectedPath: vi.fn().mockResolvedValue(false),
    };
    const issueSequenceRepository = {
      lockWorkspace: vi.fn().mockResolvedValue(true),
    };
    const workflowStateService = {
      findFirstByTypes: vi.fn(),
    };
    const service = new IssueRelationService(
      em as unknown as EntityManager,
      issueRepository as unknown as IssueRepository,
      issueRelationRepository as unknown as IssueRelationRepository,
      issueSequenceRepository as unknown as IssueSequenceRepository,
      {} as ConnectionManager,
      workflowStateService as unknown as WorkflowStateService,
    );
    return {
      service,
      em,
      issueRepository,
      issueRelationRepository,
      workflowStateService,
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects self-relations before opening a transaction', async () => {
    const { service, em } = createHarness();
    await expect(
      service.createIssueRelation(workspace, {
        issueId: issueAId,
        relatedIssueId: issueAId,
        type: IssueRelationType.BLOCKS,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(em.transactional).not.toHaveBeenCalled();
  });

  it('short-circuits updateIssueRelation when the canonical tuple is unchanged', async () => {
    const { service, issueRepository, issueRelationRepository } =
      createHarness();
    const issueA = makeIssue(issueAId);
    const issueB = makeIssue(issueBId);
    const existing = {
      id: relationId,
      type: IssueRelationType.RELATED,
      issue: { getEntity: () => issueA },
      relatedIssue: { getEntity: () => issueB },
    } as unknown as IssueRelation;

    issueRelationRepository.findOne.mockResolvedValueOnce(existing);
    issueRepository.find.mockResolvedValueOnce([issueA, issueB]);

    // Reverse input (B, A, RELATED) canonicalizes to the exact same (A, B, RELATED)
    const result = await service.updateIssueRelation(workspace, relationId, {
      issueId: issueBId,
      relatedIssueId: issueAId,
      type: IssueRelationType.RELATED,
    });

    expect(result).toBe(existing);
    expect(issueRelationRepository.assign).not.toHaveBeenCalled();
  });

  it('falls back to CANCELED state when marking DUPLICATE in a workspace without a DUPLICATE state', async () => {
    const {
      service,
      issueRepository,
      issueRelationRepository,
      workflowStateService,
    } = createHarness();
    const issueA = makeIssue(issueAId, WorkflowStateType.STARTED);
    const issueB = makeIssue(issueBId, WorkflowStateType.UNSTARTED);
    const canceledState = {
      id: 'state-canceled',
      type: WorkflowStateType.CANCELED,
    };

    issueRepository.find.mockResolvedValueOnce([issueA, issueB]);
    issueRelationRepository.findOne.mockResolvedValue(null);
    workflowStateService.findFirstByTypes.mockResolvedValueOnce(canceledState);

    await service.createIssueRelation(workspace, {
      issueId: issueAId,
      relatedIssueId: issueBId,
      type: IssueRelationType.DUPLICATE,
    });

    expect(issueRepository.assign).toHaveBeenCalledWith(
      issueA,
      expect.objectContaining({
        state: canceledState,
        canceledAt: expect.any(Date),
      }),
    );
  });

  it('authorizes against the active endpoint on deleteIssueRelation when one endpoint is archived and rejects when both are inactive', async () => {
    const { service, em, issueRelationRepository } = createHarness();
    const archivedSource = makeIssue(issueAId, WorkflowStateType.UNSTARTED, {
      archivedAt: new Date(),
    });
    const activeTarget = makeIssue(issueBId);

    issueRelationRepository.findOne.mockResolvedValueOnce({
      id: relationId,
      issue: { getEntity: () => archivedSource },
      relatedIssue: { getEntity: () => activeTarget },
    });

    const deletedId = await service.deleteIssueRelation(workspace, relationId);
    expect(deletedId).toBe(relationId);
    expect(authorize).toHaveBeenCalledExactlyOnceWith('update', activeTarget);
    expect(em.remove).toHaveBeenCalledOnce();

    const trashedTarget = makeIssue(issueBId, WorkflowStateType.UNSTARTED, {
      trashedAt: new Date(),
    });
    issueRelationRepository.findOne.mockResolvedValueOnce({
      id: relationId,
      issue: { getEntity: () => archivedSource },
      relatedIssue: { getEntity: () => trashedTarget },
    });

    await expect(
      service.deleteIssueRelation(workspace, relationId),
    ).rejects.toThrow(ConflictException);
  });
});
