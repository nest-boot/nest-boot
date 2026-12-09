import { AuthWorkspace, PreAuthorize, Workspace } from '@nest-boot/auth';
import { Args, ID, Mutation, Resolver } from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';

import { CreateProjectStatusInput } from '../dtos/create-project-status.input.js';
import { MoveProjectStatusInput } from '../dtos/move-project-status.input.js';
import { UpdateProjectStatusInput } from '../dtos/update-project-status.input.js';
import { ProjectStatus } from '../entities/project-status.entity.js';
import { ProjectStatusService } from '../services/project-status.service.js';

@Resolver(() => ProjectStatus)
export class ProjectStatusResolver {
  constructor(private readonly projectStatusService: ProjectStatusService) {}

  @PreAuthorize('update', Workspace)
  @Mutation(() => ProjectStatus, {
    description:
      'Creates a new project status in the current workspace. Requires workspace update permission.',
  })
  async createProjectStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The project status details to create.' })
    input: CreateProjectStatusInput,
  ) {
    return await this.projectStatusService.create(workspace, input);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => ProjectStatus, {
    description:
      'Updates a project status’s name, color, description, or indefinite flag. Requires workspace update permission.',
  })
  async updateProjectStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project status to update.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the project status.',
    })
    input: UpdateProjectStatusInput,
  ) {
    return await this.projectStatusService.update(workspace, id, input);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => ProjectStatus, {
    description:
      'Reorders a project status relative to another project status in the same `type` category. Requires workspace update permission.',
  })
  async moveProjectStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project status to move.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description:
        'Same-category anchor specifying either `beforeId` or `afterId`.',
    })
    input: MoveProjectStatusInput,
  ) {
    return await this.projectStatusService.move(workspace, id, input);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => ProjectStatus, {
    description:
      'Archives a project status with no active projects assigned. Each category must retain an active status.',
  })
  async archiveProjectStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project status to archive.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectStatusService.archive(workspace, id);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => ProjectStatus, {
    description:
      'Restores an archived project status so projects can be assigned to it again.',
  })
  async unarchiveProjectStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project status to restore.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectStatusService.unarchive(workspace, id);
  }
}
