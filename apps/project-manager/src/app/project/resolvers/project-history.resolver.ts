import {
  AuthWorkspace,
  AuthWorkspaceMember,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { HistoryResolver } from '@/app/common/resolvers/history.resolver.js';
import { resolveWorkspaceMemberActor } from '@/app/common/utils/resolve-workspace-member-actor.util.js';

import { Project } from '../entities/project.entity.js';
import { ProjectHistory } from '../entities/project-history.entity.js';

@Resolver(() => ProjectHistory)
export class ProjectHistoryResolver extends HistoryResolver {
  @PreAuthorize('read', Project)
  @ResolveField(() => Project, {
    description: 'The current project that this snapshot belongs to.',
  })
  async project(@Parent() snapshot: ProjectHistory) {
    return await snapshot.source.loadOrFail({ dataloader: true });
  }
  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description: 'The leader at the time of the change, if still visible.',
  })
  async leader(
    @Parent() snapshot: ProjectHistory,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(
      snapshot.leader,
      workspace,
      member,
    );
  }
}
