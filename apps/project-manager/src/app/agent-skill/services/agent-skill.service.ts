import {
  EntityManager,
  LockMode,
  type ObjectQuery,
  ref,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import {
  authorize,
  can,
  PreAuthorize,
  Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { RequestContext } from '@nest-boot/request-context';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { AgentSkillConnection } from '../dtos/agent-skill.connection.js';
import type { AgentSkillConnectionArgs } from '../dtos/agent-skill-connection.args.js';
import type { AgentSkillCreateInput } from '../dtos/agent-skill-create.input.js';
import type { AgentSkillUpdateInput } from '../dtos/agent-skill-update.input.js';
import { AgentSkill } from '../entities/agent-skill.entity.js';
import { AgentSkillRepository } from '../repositories/agent-skill.repository.js';

@Injectable()
export class AgentSkillService {
  constructor(
    private readonly em: EntityManager,
    private readonly agentSkillRepository: AgentSkillRepository,
  ) {}

  @PreAuthorize('read', AgentSkill)
  async list(
    workspace: Workspace | null,
    args: AgentSkillConnectionArgs,
    scope: ObjectQuery<AgentSkill> = {},
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await AgentSkillConnection.find(
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'name',
          direction: OrderDirection.ASC,
        },
      },
      { where: { $and: [this.visibleIn(workspaceId), scope] } },
    );
  }

  @PreAuthorize('read', AgentSkill)
  async count(
    workspace: Workspace | null,
    args: Pick<AgentSkillConnectionArgs, 'filter' | 'query'>,
  ) {
    return await AgentSkillConnection.count(args, {
      where: this.visibleIn(requireWorkspace(workspace).id),
    });
  }

  @PreAuthorize('read', AgentSkill)
  async get(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await this.agentSkillRepository.findOne({
      ...this.visibleIn(workspaceId),
      id,
    });
  }

  async listForAgent() {
    const workspace = RequestContext.isActive()
      ? RequestContext.get(Workspace)
      : undefined;
    if (!workspace || !can('read', AgentSkill)) {
      return [];
    }

    const visible = await this.agentSkillRepository.find(
      this.visibleIn(workspace.id),
      {
        orderBy: { name: 'ASC' },
      },
    );

    // Personal skills take precedence over shared skills with the same name.
    const byName = new Map<string, AgentSkill>();
    for (const skill of visible) {
      if (!byName.has(skill.name) || skill.member) {
        byName.set(skill.name, skill);
      }
    }
    return [...byName.values()];
  }

  @PreAuthorize('create', AgentSkill)
  async create(workspace: Workspace | null, input: AgentSkillCreateInput) {
    const currentWorkspace = requireWorkspace(workspace);
    const { shared, ...fields } = input;

    return await this.save((em) => {
      const member = this.resolveMember(currentWorkspace, shared);
      const actor = getAuditActor();
      const skill = this.agentSkillRepository.create({
        ...fields,
        member,
        workspace: currentWorkspace,
        createdBy: actor,
        lastModifiedAt: new Date(),
        lastModifiedBy: actor,
      });
      em.persist(skill);
      return skill;
    });
  }

  @PreAuthorize('update', AgentSkill)
  async update(
    workspace: Workspace | null,
    id: string,
    input: AgentSkillUpdateInput,
  ) {
    const currentWorkspace = requireWorkspace(workspace);
    const { shared, ...fields } = input;

    return await this.save(async () => {
      const skill = await this.findForWrite(currentWorkspace.id, id);
      if (!skill.member) {
        authorize('manage', AgentSkill);
      }
      return this.agentSkillRepository.assign(skill, {
        ...fields,
        member:
          shared === undefined
            ? skill.member
            : this.resolveMember(currentWorkspace, shared),
        lastModifiedAt: new Date(),
        lastModifiedBy: getAuditActor(),
      });
    });
  }

  @PreAuthorize('delete', AgentSkill)
  async delete(workspace: Workspace | null, id: string) {
    const currentWorkspace = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      const skill = await this.findForWrite(currentWorkspace.id, id);
      if (!skill.member) {
        authorize('manage', AgentSkill);
      }
      em.remove(skill);
      return skill.id;
    });
  }

  private resolveMember(workspace: Workspace, shared: boolean) {
    if (shared) {
      authorize('manage', AgentSkill);
      return null;
    }
    const member = RequestContext.isActive()
      ? RequestContext.get(WorkspaceMember)
      : undefined;
    if (member?.workspaceId !== workspace.id) {
      throw new ForbiddenException(
        'Personal skills require a workspace membership',
      );
    }
    return ref(member);
  }

  private visibleIn(workspaceId: string): ObjectQuery<AgentSkill> {
    const memberId = RequestContext.isActive()
      ? RequestContext.get(WorkspaceMember)?.id
      : undefined;
    return {
      workspace: workspaceId,
      $or: [{ member: null }, ...(memberId ? [{ member: memberId }] : [])],
    };
  }

  private async findForWrite(workspaceId: string, id: string) {
    const skill = await this.agentSkillRepository.findOne(
      { ...this.visibleIn(workspaceId), id },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!skill) {
      throw new NotFoundException('Agent skill not found');
    }
    return skill;
  }

  private async save(
    work: (em: EntityManager) => AgentSkill | Promise<AgentSkill>,
  ) {
    try {
      return await this.em.transactional(work);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException(
          'A skill with this name already exists in this scope',
        );
      }
      throw error;
    }
  }
}
