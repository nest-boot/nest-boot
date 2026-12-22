import {
  EntityManager,
  LockMode,
  raw,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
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
import { resolveLabelChanges } from '@/app/common/utils/resolve-label-changes.util.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';

import type { CreateLabelInput } from '../dtos/create-label.input.js';
import { IssueLabelConnection } from '../dtos/issue-label.connection.js';
import type { IssueLabelConnectionArgs } from '../dtos/issue-label-connection.args.js';
import type { UpdateLabelInput } from '../dtos/update-label.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssueLabelRepository } from '../repositories/issue-label.repository.js';
import { IssueLabelAssignmentRepository } from '../repositories/issue-label-assignment.repository.js';

@Injectable()
export class IssueLabelService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueLabelRepository: IssueLabelRepository,
    private readonly issueLabelAssignmentRepository: IssueLabelAssignmentRepository,
    private readonly cm: ConnectionManager,
  ) {}

  @PreAuthorize('read', IssueLabel)
  async list(
    workspace: Workspace | null,
    args: IssueLabelConnectionArgs,
    issue?: Issue,
  ) {
    const { id } = requireWorkspace(workspace);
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

  @PreAuthorize('read', IssueLabel)
  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.issueLabelRepository.findOne({
      id,
      workspace: current.id,
    });
  }

  @PreAuthorize('create', IssueLabel)
  async create(workspace: Workspace | null, input: CreateLabelInput) {
    const current = requireWorkspace(workspace);
    return await this.save((em) => {
      const actor = getAuditActor();
      const label = this.issueLabelRepository.create({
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

  @PreAuthorize('update', IssueLabel)
  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateLabelInput,
  ): Promise<IssueLabel> {
    const current = requireWorkspace(workspace);
    return await this.save(async () => {
      const label = await this.findForWrite(current.id, id);
      return this.issueLabelRepository.assign(
        label,
        {
          ...input,
          lastModifiedAt: new Date(),
          lastModifiedBy: getAuditActor(),
        },
        { ignoreUndefined: true },
      );
    });
  }

  @PreAuthorize('delete', IssueLabel)
  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      const label = await this.findForWrite(current.id, id);
      em.remove(label);
      return label.id;
    });
  }

  async applyChanges(
    issue: Issue,
    toAdd: string[] = [],
    toRemove: string[] = [],
  ) {
    if (!toAdd.length && !toRemove.length) {
      return;
    }
    authorize('read', IssueLabel);
    const workspace = issue.workspace.id;
    const links = await this.issueLabelAssignmentRepository.find({
      workspace,
      issue: { id: issue.id, workspace },
    });
    const { add, remove } = resolveLabelChanges(links, toAdd, toRemove);
    if (add.length) {
      const labels = await this.issueLabelRepository.find(
        { id: { $in: add }, workspace },
        { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: 'ASC' } },
      );
      if (labels.length !== add.length) {
        throw new BadRequestException(
          'A label is unavailable in this workspace',
        );
      }
      for (const label of labels) {
        this.em.persist(
          this.issueLabelAssignmentRepository.create({
            workspace,
            issue,
            label,
          }),
        );
      }
    }
    for (const link of remove) {
      this.em.remove(link);
    }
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
