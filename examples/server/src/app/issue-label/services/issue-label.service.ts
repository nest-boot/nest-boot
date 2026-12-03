import {
  EntityManager,
  LockMode,
  raw,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { AuthContext, authorize, type Workspace } from '@nest-boot/auth';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import type { CreateLabelInput } from '../dtos/create-label.input.js';
import { IssueLabelConnection } from '../dtos/issue-label.connection.js';
import type { IssueLabelConnectionArgs } from '../dtos/issue-label-connection.args.js';
import type { SetIssueLabelsInput } from '../dtos/set-issue-labels.input.js';
import type { UpdateLabelInput } from '../dtos/update-label.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssueLabelAssignment } from '../entities/issue-label-assignment.entity.js';
import { IssueLabelRepository } from '../repositories/issue-label.repository.js';
import { IssueLabelAssignmentRepository } from '../repositories/issue-label-assignment.repository.js';

@Injectable()
export class IssueLabelService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueLabelRepository: IssueLabelRepository,
    private readonly issueLabelAssignmentRepository: IssueLabelAssignmentRepository,
    private readonly authContext: AuthContext,
    private readonly cm: ConnectionManager,
    private readonly issueService: IssueService,
  ) {}

  async list(
    workspace: Workspace | null,
    args: IssueLabelConnectionArgs,
    issue?: Issue,
  ) {
    const { id } = requireWorkspace(workspace);
    authorize('read', IssueLabel);
    const links = issue
      ? this.issueLabelAssignmentRepository
          .createQueryBuilder()
          .select(raw('label_id'))
          .where({ workspace: id, issue: { id: issue.id, workspace: id } })
          .toRaw()
      : null;
    return await this.cm.find(
      IssueLabelConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'name',
          direction: OrderDirection.ASC,
        },
      },
      {
        where: {
          workspace: id,
          ...(links && { id: { $in: links } }),
        },
      },
    );
  }

  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize('read', IssueLabel);
    return await this.issueLabelRepository.findOne({
      id,
      workspace: current.id,
    });
  }

  async create(workspace: Workspace | null, input: CreateLabelInput) {
    const current = requireWorkspace(workspace);
    authorize('create', IssueLabel);
    return await this.save((em) => {
      const actor = getAuditActor(this.authContext);
      const label = em.create(IssueLabel, {
        ...input,
        workspace: current.id,
        createdBy: actor,
        lastModifiedAt: new Date(),
        lastModifiedBy: actor,
      });
      em.persist(label);
      return label;
    });
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateLabelInput,
  ): Promise<IssueLabel> {
    const current = requireWorkspace(workspace);
    authorize('update', IssueLabel);
    return await this.save(async (em) => {
      const label = await this.findForWrite(current.id, id);
      return em.assign(
        label,
        {
          ...input,
          lastModifiedAt: new Date(),
          lastModifiedBy: getAuditActor(this.authContext),
        },
        { ignoreUndefined: true },
      );
    });
  }

  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize('delete', IssueLabel);
    return await this.em.transactional(async (em) => {
      const label = await this.findForWrite(current.id, id);
      em.remove(label);
      return label.id;
    });
  }

  async setIssueLabels(
    workspace: Workspace | null,
    input: SetIssueLabelsInput,
  ) {
    const current = requireWorkspace(workspace);
    authorize('update', Issue);
    authorize('read', IssueLabel);
    const ids = [...new Set(input.labelIds)];

    return await this.em.transactional(async (em) => {
      const issue = await this.issueService.requireWritableIssue(
        current.id,
        input.issueId,
      );
      const labels = await this.issueLabelRepository.find(
        { id: { $in: ids }, workspace: current.id },
        { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: 'ASC' } },
      );
      if (labels.length !== ids.length) {
        throw new BadRequestException(
          'A label is unavailable in this workspace',
        );
      }

      const links = await this.issueLabelAssignmentRepository.find({
        workspace: current.id,
        issue: { id: issue.id, workspace: current.id },
      });
      const linked = new Set(links.map((link) => link.label.id));
      const requested = new Set(ids);
      for (const link of links) {
        if (!requested.has(link.label.id)) {
          em.remove(link);
        }
      }
      for (const label of labels) {
        if (!linked.has(label.id)) {
          em.persist(
            em.create(IssueLabelAssignment, {
              workspace: current.id,
              issue,
              label,
            }),
          );
        }
      }
      return labels;
    });
  }

  private async findForWrite(workspaceId: string, id: string) {
    const label = await this.issueLabelRepository.findOne(
      { id, workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!label) {
      throw new NotFoundException('Label not found');
    }
    return label;
  }

  private async save<T>(
    write: (em: EntityManager) => T | Promise<T>,
  ): Promise<T> {
    try {
      return await this.em.transactional(write);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException('A label with that name already exists');
      }
      throw error;
    }
  }
}
