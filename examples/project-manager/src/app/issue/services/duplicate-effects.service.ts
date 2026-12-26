import { EntityManager, LockMode, ref } from '@mikro-orm/core';
import { authorize } from '@nest-boot/auth';
import { Injectable } from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import type { Issue } from '../entities/issue.entity.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';

@Injectable()
export class DuplicateEffectsService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
    private readonly issueStatusService: IssueStatusService,
  ) {}

  async undo(workspace: string, id: string) {
    const issue = await this.issueRepository.findOneOrFail(
      { workspace, id },
      {
        populate: ['status'],
        lockMode: LockMode.PESSIMISTIC_WRITE,
        refresh: true,
      },
    );
    authorize('update', issue);
    if (issue.status.getEntity().type !== IssueStatusType.DUPLICATE) {
      return;
    }
    const status = await this.issueStatusService.requireFirst(
      workspace,
      IssueStatusType.BACKLOG,
    );
    this.issueRepository.assign(issue, {
      status,
      triageSnoozedUntil: null,
      ...resolveIssueLifecycleTimestamps(status.type, issue),
      lastModifiedAt: new Date(),
      lastModifiedBy: getAuditActor(),
    });
  }

  async moveAttachments(source: Issue, target: Issue) {
    const links = await source.attachments.loadItems();
    if (!links.length) {
      return;
    }
    const existing = new Set(
      (await target.attachments.loadItems()).map((link) => link.file.id),
    );
    for (const link of links) {
      authorize('read', await link.file.loadOrFail());
      if (existing.has(link.file.id)) {
        this.em.remove(link);
      } else {
        link.issue = ref(target);
      }
    }
    target.lastModifiedAt = new Date();
    target.lastModifiedBy = getAuditActor();
  }
}
