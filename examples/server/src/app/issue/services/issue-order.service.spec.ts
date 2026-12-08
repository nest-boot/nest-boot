import { type EntityManager } from '@mikro-orm/core';
import { authorize, Workspace } from '@nest-boot/auth';
import { BadRequestException, ConflictException } from '@nestjs/common';

import type { Issue } from '../entities/issue.entity.js';
import type { IssueRepository } from '../repositories/issue.repository.js';
import type { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { IssueOrderService } from './issue-order.service.js';

vi.mock('@nest-boot/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nest-boot/auth')>();
  return {
    ...actual,
    PreAuthorize: () => () => undefined,
    authorize: vi.fn(),
  };
});

describe('IssueOrderService', () => {
  const workspace = Object.assign(new Workspace(), {
    id: '0195b6f0-0000-7000-8000-000000000001',
  });
  const parentId = '0195b6f0-0000-7000-8000-000000000010';
  const issueId = '0195b6f0-0000-7000-8000-000000000011';
  const anchorId = '0195b6f0-0000-7000-8000-000000000012';

  const createHarness = () => {
    const issueRepository = {
      findOne: vi.fn(),
    };
    const issueSequenceRepository = {
      lockWorkspace: vi.fn().mockResolvedValue(true),
    };
    const em = {
      transactional: vi.fn((fn: () => Promise<unknown>) => fn()),
    };
    const service = new IssueOrderService(
      em as unknown as EntityManager,
      issueRepository as unknown as IssueRepository,
      issueSequenceRepository as unknown as IssueSequenceRepository,
    );
    return { service, issueRepository, issueSequenceRepository, em };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allocates leading global positions and trailing sibling sub-issue positions', async () => {
    const { service, issueRepository } = createHarness();
    issueRepository.findOne
      .mockResolvedValueOnce({ position: 'N' })
      .mockResolvedValueOnce({ subIssuePosition: 'N' });

    const globalPos = await service.allocateInitialPosition(workspace.id);
    const subPos = await service.allocateNextSubIssuePosition(
      workspace.id,
      parentId,
    );

    expect(issueRepository.findOne).toHaveBeenNthCalledWith(
      1,
      { workspace: workspace.id },
      { fields: ['position'], orderBy: { position: 'asc' } },
    );
    expect(issueRepository.findOne).toHaveBeenNthCalledWith(
      2,
      {
        workspace: workspace.id,
        parent: { id: parentId, workspace: workspace.id },
        subIssuePosition: { $ne: null },
      },
      { fields: ['subIssuePosition'], orderBy: { subIssuePosition: 'desc' } },
    );
    expect(globalPos < 'N').toBe(true);
    expect(subPos > 'N').toBe(true);
  });

  it('rejects invalid move anchors before opening a database transaction', async () => {
    const { service, em } = createHarness();

    for (const badInput of [
      {},
      { beforeId: issueId },
      { beforeId: anchorId, afterId: anchorId },
    ]) {
      await expect(
        service.moveIssue(workspace, issueId, badInput),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.moveSubIssue(workspace, issueId, badInput),
      ).rejects.toThrow(BadRequestException);
    }
    expect(em.transactional).not.toHaveBeenCalled();
  });

  it('preserves position and timestamp when moving an issue next to its existing neighbor', async () => {
    const { service, issueRepository } = createHarness();
    const issue = {
      id: issueId,
      position: 'B',
      archivedAt: null,
      trashedAt: null,
      lastModifiedAt: null,
    } as unknown as Issue;
    issueRepository.findOne
      .mockResolvedValueOnce(issue)
      .mockResolvedValueOnce({ id: anchorId, position: 'D' })
      .mockResolvedValueOnce({ id: issueId, position: 'B' });

    const moved = await service.moveIssue(workspace, issueId, {
      beforeId: anchorId,
    });

    expect(authorize).toHaveBeenCalledExactlyOnceWith('update', issue);
    expect(moved.position).toBe('B');
    expect(moved.lastModifiedAt).toBeNull();
  });

  it('enforces active status and sibling membership when reordering sub-issues', async () => {
    const { service, issueRepository } = createHarness();
    issueRepository.findOne.mockResolvedValueOnce({
      id: issueId,
      archivedAt: new Date(),
      trashedAt: null,
    });
    await expect(
      service.moveSubIssue(workspace, issueId, { beforeId: anchorId }),
    ).rejects.toThrow(ConflictException);

    issueRepository.findOne.mockResolvedValueOnce({
      id: issueId,
      parent: null,
      subIssuePosition: null,
      archivedAt: null,
      trashedAt: null,
    });
    await expect(
      service.moveSubIssue(workspace, issueId, { beforeId: anchorId }),
    ).rejects.toThrow(BadRequestException);

    const subIssue = {
      id: issueId,
      position: 'Z',
      parent: { id: parentId },
      subIssuePosition: 'M',
      archivedAt: null,
      trashedAt: null,
      lastModifiedAt: null,
    } as unknown as Issue;
    issueRepository.findOne
      .mockResolvedValueOnce(subIssue)
      .mockResolvedValueOnce({ id: anchorId, subIssuePosition: 'D' })
      .mockResolvedValueOnce(null);

    const reordered = await service.moveSubIssue(workspace, issueId, {
      beforeId: anchorId,
    });
    expect(reordered.subIssuePosition && reordered.subIssuePosition < 'D').toBe(
      true,
    );
    expect(reordered.position).toBe('Z');
    expect(reordered.lastModifiedAt).toBeInstanceOf(Date);
  });
});
