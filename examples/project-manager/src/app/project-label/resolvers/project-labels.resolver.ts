import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Project } from '@/app/project/entities/project.entity.js';

import { ProjectLabelConnection } from '../dtos/project-label.connection.js';
import { ProjectLabelConnectionArgs } from '../dtos/project-label-connection.args.js';
import { ProjectLabelService } from '../services/project-label.service.js';

@Resolver(() => Project)
export class ProjectLabelsResolver {
  constructor(private readonly projectLabelService: ProjectLabelService) {}

  @ResolveField(() => ProjectLabelConnection, {
    description:
      'Labels assigned to this project, ordered by `name` ascending by default.',
  })
  async labels(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() project: Project,
    @Args() args: ProjectLabelConnectionArgs,
  ) {
    return await this.projectLabelService.list(workspace, args, project);
  }
}
