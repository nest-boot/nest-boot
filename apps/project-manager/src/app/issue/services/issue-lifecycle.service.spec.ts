import { type EntityManager } from '@mikro-orm/core';
import { authorize, Workspace } from '@nest-boot/auth';
import { ConflictException } from '@nestjs/common';

import type { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { Issue } from '../entities/issue.entity.js';
import type { IssueRepository } from '../repositories/issue.repository.js';
import type { CycleAssignmentService } from './cycle-assignment.service.js';
import { IssueLifecycleService } from './issue-lifecycle.service.js';

vi.mock('@nest-boot/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nest-boot/auth')>();
  return {
    ...actual,
    PreAuthorize: () => () => undefined,
    authorize: vi.fn(),
  };
});

describe('IssueLifecycleService', () => {
  const workspace = Object.assign(new Workspace(), {
    id: '0195b6f0-0000-7000-8000-000000000001',
  });
  const issueId = '0195b6f0-0000-7000-8000-000000000010';

  const createHarness = () => {
    const em = {
      remove: vi.fn(),
      transactional: vi.fn((fn: (txEm: unknown) => Promise<unknown>) => fn(em)),
    };
    const issueRepository = {
      findOne: vi.fn(),
      find: vi.fn(),
      detachChildrenFromParents: vi.fn().mockResolvedValue(undefined),
    };
    const service = new IssueLifecycleService(
      em as unknown as EntityManager,
      {
        resolve: vi.fn(),
        lockSchedule: vi.fn(),
      } as unknown as CycleAssignmentService,
      issueRepository as unknown as IssueRepository,
      { requireFirst: vi.fn() } as unknown as IssueStatusService,
    );
    return { service, em, issueRepository };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects archiving a trashed issue and restoring an issue past the recovery window', async () => {
    const { service, issueRepository } = createHarness();
    issueRepository.findOne.mockResolvedValueOnce({
      id: issueId,
      archivedAt: null,
      trashedAt: new Date(),
    });
    await expect(service.archiveIssue(workspace, issueId)).rejects.toThrow(
      ConflictException,
    );

    const expiredTrashDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    issueRepository.findOne.mockResolvedValueOnce({
      id: issueId,
      archivedAt: null,
      trashedAt: expiredTrashDate,
    });
    await expect(service.unarchiveIssue(workspace, issueId)).rejects.toThrow(
      ConflictException,
    );
  });

  it('detaches direct children before permanent deletion and retention purges', async () => {
    const { service, em, issueRepository } = createHarness();
    const issue = {
      id: issueId,
      archivedAt: null,
      trashedAt: null,
    } as unknown as Issue;
    issueRepository.findOne.mockResolvedValueOnce(issue);

    const deletedId = await service.deleteIssue(workspace, issueId, true);
    expect(deletedId).toBe(issueId);
    expect(authorize).toHaveBeenCalledExactlyOnceWith('manage', Issue);
    expect(issueRepository.detachChildrenFromParents).toHaveBeenCalledWith(
      [issueId],
      workspace.id,
    );
    expect(em.remove).toHaveBeenCalledWith(issue);

    issueRepository.find.mockResolvedValueOnce([{ id: issueId }]);
    await service.purgeDeletedIssues();
    expect(issueRepository.detachChildrenFromParents).toHaveBeenCalledWith([
      issueId,
    ]);
    expect(em.remove).toHaveBeenLastCalledWith([{ id: issueId }]);
  });
});
