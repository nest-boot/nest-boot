import { subject } from '@casl/ability';
import { LockMode } from '@mikro-orm/core';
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
import { BadRequestException, Injectable } from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import type { ProjectUpdateInput } from '../dtos/project-update.input.js';
import { Project } from '../entities/project.entity.js';

type MemberChanges = Pick<
  ProjectUpdateInput,
  'leaderId' | 'memberIdsToAdd' | 'memberIdsToRemove'
>;

@Injectable()
export class ProjectMemberService {
  constructor(
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
  ) {}

  @PreAuthorize('read', Project)
  async list(
    workspace: Workspace | null,
    project: Project,
    args: WorkspaceMemberConnectionArgs,
  ) {
    authorize('read', WorkspaceMember);
    const { id } = requireWorkspace(workspace, project);
    const page = await WorkspaceMemberConnection.findByParent(
      project,
      'members',
      args,
      {
        where: {
          workspace: id,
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
   * Checks the user-member scope before submitting or applying a membership change.
   * @param workspaceId - Workspace containing the project.
   * @param changes - Requested membership changes.
   * @returns Whether the input changes the leader or project members.
   */
  authorizeChanges(workspaceId: string, changes: MemberChanges): boolean {
    if (
      changes.leaderId === undefined &&
      !changes.memberIdsToAdd?.length &&
      !changes.memberIdsToRemove?.length
    ) {
      return false;
    }
    authorize(
      'read',
      subject('WorkspaceMember', {
        workspaceId,
        type: WorkspaceMemberType.USER,
      }),
    );
    return true;
  }

  /**
   * Called in the project transaction, with a new or write-locked project.
   * @param project - New or locked project in the current workspace.
   * @param changes - Requested leader and membership changes.
   */
  async apply(project: Project, changes: MemberChanges) {
    const workspace = project.workspace.id;
    if (!this.authorizeChanges(workspace, changes)) {
      return;
    }
    const { leaderId, memberIdsToAdd = [], memberIdsToRemove = [] } = changes;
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
      const existing = await project.members.loadItems({ ref: true });
      project.members.remove(
        existing.filter((member) => remove.has(member.id)),
      );
      project.members.add(users);
    }
    if (leaderId !== undefined) {
      project.leader = leader
        ? this.workspaceMemberRepository.getReference(leader, { wrapped: true })
        : null;
    }
  }
}
