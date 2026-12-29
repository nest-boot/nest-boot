import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';
import { Count } from '@nest-boot/graphql-connection';

import { ProjectStatus } from '@/app/project-status/entities/project-status.entity.js';

import { ProjectService } from '../services/project.service.js';

@Resolver(() => ProjectStatus)
export class ProjectStatusProjectsResolver {
  constructor(private readonly projectService: ProjectService) {}

  @ResolveField(() => Count, {
    description:
      'Counts projects in this status in the current workspace, excluding archived and trashed projects.',
  })
  async projectsCount(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() status: ProjectStatus,
  ) {
    return await this.projectService.countStatusProjects(workspace, status);
  }
}
