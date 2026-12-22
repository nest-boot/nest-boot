import {
  AuthWorkspace,
  AuthWorkspaceMember,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { ID, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { HistoryResolver } from '@/app/common/resolvers/history.resolver.js';
import { resolveWorkspaceMemberActor } from '@/app/common/utils/resolve-workspace-member-actor.util.js';

import { Cycle } from '../entities/cycle.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueHistory } from '../entities/issue-history.entity.js';

@Resolver(() => IssueHistory)
export class IssueHistoryResolver extends HistoryResolver {
  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, {
    description: 'The current issue that this snapshot belongs to.',
  })
  async issue(@Parent() snapshot: IssueHistory) {
    return await snapshot.source.loadOrFail({
      dataloader: true,
      populate: ['status', 'project'],
    });
  }

  @PreAuthorize('read', Cycle)
  @ResolveField(() => ID, {
    nullable: true,
    description: 'UUID of the cycle at the time of the change, or null.',
  })
  cycleId(@Parent() snapshot: IssueHistory): string | null {
    return snapshot.cycle?.id ?? null;
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description: 'The assignee at the time of the change, if still visible.',
  })
  async assignee(
    @Parent() snapshot: IssueHistory,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(
      snapshot.assignee,
      workspace,
      member,
    );
  }
}
