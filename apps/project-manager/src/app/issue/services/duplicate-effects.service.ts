import { EntityManager, LockMode, ref } from '@mikro-orm/core';
import { authorize } from '@nest-boot/auth';
import { Injectable } from '@nestjs/common';

import { IssueAttachmentRepository } from '@/app/attachment/repositories/issue-attachment.repository.js';
import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import type { Issue } from '../entities/issue.entity.js';
import type { IssueRelation } from '../entities/issue-relation.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';

@Injectable()
export class DuplicateEffectsService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueAttachmentRepository: IssueAttachmentRepository,
    private readonly issueRepository: IssueRepository,
    private readonly issueRelationRepository: IssueRelationRepository,
    private readonly issueStatusService: IssueStatusService,
  ) {}

  async unlink(workspace: string, issue: string) {
    const relation = await this.issueRelationRepository.findOne(
      { workspace, issue, type: IssueRelationType.DUPLICATE },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (relation) {
      await this.restoreAttachments(relation);
      this.em.remove(relation);
    }
  }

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
    const links = await source.attachments.loadItems({ refresh: true });
    if (!links.length) {
      return null;
    }
    const existing = new Map(
      (await target.attachments.loadItems({ refresh: true })).map((link) => [
        link.file.id,
        link.id,
      ]),
    );
    const transfers: Record<string, string> = {};
    for (const link of links) {
      authorize('read', await link.file.loadOrFail());
      const original = existing.get(link.file.id);
      transfers[link.id] = original ?? link.id;
      if (original) {
        this.em.remove(link);
      } else {
        link.issue = ref(target);
      }
    }
    target.lastModifiedAt = new Date();
    target.lastModifiedBy = getAuditActor();
    return transfers;
  }

  async restoreAttachments(relation: IssueRelation) {
    const transfer = relation.attachmentTransfers;
    if (!transfer) {
      return;
    }
    const source = await relation.issue.loadOrFail({
      lockMode: LockMode.PESSIMISTIC_WRITE,
    });
    authorize('update', source);
    const existing = new Set(
      (await source.attachments.loadItems({ refresh: true })).map(
        (link) => link.file.id,
      ),
    );
    const workspace = source.workspace.id;
    let incoming = relation;
    const replacements = new Map<string, string>();
    let pending = new Map(
      Object.entries(transfer).map(([from, to]) => [to, from]),
    );
    while (pending.size) {
      const target = await incoming.relatedIssue.loadOrFail({
        lockMode: LockMode.PESSIMISTIC_WRITE,
      });
      authorize('update', target);
      await this.reassignSharedLinks(incoming, pending, replacements);
      const links = await this.issueAttachmentRepository.find(
        {
          workspace,
          issue: target.id,
          id: { $in: [...pending.keys()] },
        },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      for (const link of links) {
        authorize('read', await link.file.loadOrFail());
        const from = pending.get(link.id);
        pending.delete(link.id);
        if (from === link.id) {
          if (existing.has(link.file.id)) {
            this.em.remove(link);
          } else {
            link.issue = ref(source);
          }
        } else if (!existing.has(link.file.id)) {
          this.em.persist(
            this.issueAttachmentRepository.create({
              id: from,
              workspace,
              issue: source,
              file: link.file,
            }),
          );
        }
      }
      const shared = links.filter((link) => replacements.has(link.id));
      if (shared.length) {
        // Free the unique (issue, file) pair before attaching its successor.
        await this.em.flush();
        for (const link of shared) {
          this.em.persist(
            this.issueAttachmentRepository.create({
              id: replacements.get(link.id),
              workspace,
              issue: target,
              file: link.file,
            }),
          );
        }
      }
      if (links.length) {
        target.lastModifiedAt = new Date();
        target.lastModifiedBy = getAuditActor();
      }
      if (!pending.size) {
        break;
      }

      // The original may itself have been marked duplicate. Follow only the
      // forwarded links and carry the surviving ID through each move.
      const next = await this.issueRelationRepository.findOne(
        { workspace, issue: target.id, type: IssueRelationType.DUPLICATE },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!next?.attachmentTransfers) {
        break;
      }
      const remaining = new Map(Object.entries(next.attachmentTransfers));
      const forwarded = new Map<string, string>();
      for (const [id, from] of pending) {
        const to = remaining.get(id);
        if (!to) {
          continue;
        }
        forwarded.set(to, from);
        if (id === from) {
          remaining.delete(id);
          const replacement = replacements.get(id);
          if (replacement) {
            remaining.set(replacement, to === id ? replacement : to);
          }
        }
      }
      next.attachmentTransfers = remaining.size
        ? Object.fromEntries(remaining)
        : null;
      pending = forwarded;
      incoming = next;
    }
    relation.attachmentTransfers = null;
  }

  // A moved link can represent several duplicates. When its owner leaves,
  // use one remaining source ID for every contributor, including later hops.
  private async reassignSharedLinks(
    incoming: IssueRelation,
    pending: ReadonlyMap<string, string>,
    replacements: Map<string, string>,
  ) {
    const siblings = await this.issueRelationRepository.find({
      workspace: incoming.workspace.id,
      relatedIssue: incoming.relatedIssue.id,
      id: { $ne: incoming.id },
      type: IssueRelationType.DUPLICATE,
      attachmentTransfers: { $ne: null },
    });
    for (const sibling of siblings) {
      const transfers = sibling.attachmentTransfers ?? {};
      for (const [from, id] of Object.entries(transfers)) {
        if (pending.get(id) === id) {
          const replacement = replacements.get(id) ?? from;
          replacements.set(id, replacement);
          transfers[from] = replacement;
        }
      }
    }
  }
}
