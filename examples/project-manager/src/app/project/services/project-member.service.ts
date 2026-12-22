import { EntityManager, LockMode } from '@mikro-orm/core';
import {
  authorize,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberConnection,
  type WorkspaceMemberConnectionArgs,
  WorkspaceMemberRepository,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { ConnectionManager } from '@nest-boot/graphql-connection';
import { BadRequestException, Injectable } from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import type { UpdateProjectInput } from '../dtos/update-project.input.js';
import { Project } from '../entities/project.entity.js';
import { ProjectMemberRepository } from '../repositories/project-member.repository.js';

@Injectable()
export class ProjectMemberService {
  constructor(
    private readonly em: EntityManager,
    private readonly projectMemberRepository: ProjectMemberRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly cm: ConnectionManager,
  ) {}

  @PreAuthorize('read', Project)
  async list(
    workspace: Workspace | null,
    project: Project,
    args: WorkspaceMemberConnectionArgs,
  ) {
    authorize('read', WorkspaceMember);
    const { id } = requireWorkspace(workspace);
    const assigned = this.projectMemberRepository
      .createQueryBuilder()
      .select('member')
      .where({ workspace: id, project: { id: project.id, workspace: id } })
      .toRaw();
    const page = await this.cm.find<WorkspaceMember>(
      WorkspaceMemberConnection,
      args,
      {
        where: {
          workspace: id,
          id: { $in: assigned },
          type: WorkspaceMemberType.USER,
        },
      },
    );
    for (const { node } of page.edges) {
      authorize('read', node);
    }
    return page;
  }

  /**
   * Called in the project transaction, with a new or write-locked project.
   * @param project - New or locked project in the current workspace.
   * @param changes - Requested leader and membership changes.
   */
  async apply(
    project: Project,
    changes: Pick<
      UpdateProjectInput,
      'leaderId' | 'memberIdsToAdd' | 'memberIdsToRemove'
    >,
  ) {
    const { leaderId, memberIdsToAdd = [], memberIdsToRemove = [] } = changes;
    if (
      leaderId === undefined &&
      !memberIdsToAdd.length &&
      !memberIdsToRemove.length
    ) {
      return;
    }
    authorize('read', WorkspaceMember);
    const workspace = project.workspace.id;
    const add = new Set(memberIdsToAdd.map((id) => id.toLowerCase()));
    const remove = new Set(memberIdsToRemove.map((id) => id.toLowerCase()));
    const leader =
      leaderId === undefined ? project.leader?.id : leaderId?.toLowerCase();
    if (leader && remove.has(leader)) {
      throw new BadRequestException(
        'Clear or change the project leader before removing them',
      );
    }
    if (leaderId && leader) {
      add.add(leader);
    }
    if ([...add].some((id) => remove.has(id))) {
      throw new BadRequestException(
        'A project member cannot be added and removed in the same update',
      );
    }
    const users = add.size
      ? await this.workspaceMemberRepository.find(
          {
            workspace,
            id: { $in: [...add] },
            status: WorkspaceMemberStatus.ACTIVE,
            type: WorkspaceMemberType.USER,
          },
          { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: 'asc' } },
        )
      : [];
    if (users.length !== add.size) {
      throw new BadRequestException(
        'A member is unavailable in this workspace',
      );
    }
    for (const user of users) {
      authorize('read', user);
    }
    if (add.size || remove.size) {
      const existing = await this.projectMemberRepository.find({
        workspace,
        project: { id: project.id, workspace },
        member: { $in: [...add, ...remove] },
      });
      for (const link of existing) {
        if (remove.has(link.member.id)) {
          this.em.remove(link);
        }
        add.delete(link.member.id);
      }
      for (const member of users) {
        if (add.has(member.id)) {
          this.em.persist(
            this.projectMemberRepository.create({ workspace, project, member }),
          );
        }
      }
    }
    if (leaderId !== undefined) {
      project.leader = leader
        ? this.workspaceMemberRepository.getReference(leader, { wrapped: true })
        : null;
    }
  }
}
