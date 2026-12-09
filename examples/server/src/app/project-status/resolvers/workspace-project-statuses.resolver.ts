import { AuthWorkspace, Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { ProjectStatusConnection } from '../dtos/project-status.connection.js';
import { ProjectStatusConnectionArgs } from '../dtos/project-status-connection.args.js';
import { ProjectStatusService } from '../services/project-status.service.js';

@Resolver(() => Workspace)
export class WorkspaceProjectStatusesResolver {
  constructor(private readonly projectStatusService: ProjectStatusService) {}

  @ResolveField(() => ProjectStatusConnection, {
    description:
      'Project statuses configured in this workspace, ordered by category progression and `position` ascending by default.',
  })
  async projectStatuses(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() parent: Workspace,
    @Args() args: ProjectStatusConnectionArgs,
  ) {
    return await this.projectStatusService.list(workspace, args, parent.id);
  }
}
