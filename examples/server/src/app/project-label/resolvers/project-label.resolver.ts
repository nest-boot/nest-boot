import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { Args, ID, Mutation, Query, Resolver } from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { CreateProjectLabelInput } from '../dtos/create-project-label.input.js';
import { ProjectLabelConnection } from '../dtos/project-label.connection.js';
import { ProjectLabelConnectionArgs } from '../dtos/project-label-connection.args.js';
import { SetProjectLabelsInput } from '../dtos/set-project-labels.input.js';
import { UpdateProjectLabelInput } from '../dtos/update-project-label.input.js';
import { ProjectLabel } from '../entities/project-label.entity.js';
import { ProjectLabelService } from '../services/project-label.service.js';

@Resolver(() => ProjectLabel)
export class ProjectLabelResolver extends mixinAuditResolver() {
  constructor(private readonly projectLabelService: ProjectLabelService) {
    super();
  }

  @PreAuthorize('read', ProjectLabel)
  @Query(() => ProjectLabelConnection, {
    description:
      'Lists project labels in the current workspace, ordered by `name` ascending by default.',
  })
  async projectLabels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectLabelConnectionArgs,
  ) {
    return await this.projectLabelService.list(workspace, args);
  }

  @PreAuthorize('read', ProjectLabel)
  @Query(() => ProjectLabel, {
    nullable: true,
    description:
      'Finds a project label in the current workspace by UUID, or returns null if it does not exist.',
  })
  async projectLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project label to fetch.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectLabelService.get(workspace, id);
  }

  @PreAuthorize('create', ProjectLabel)
  @Mutation(() => ProjectLabel, {
    description: 'Creates a new project label in the current workspace.',
  })
  async createProjectLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The label details to create.' })
    input: CreateProjectLabelInput,
  ) {
    return await this.projectLabelService.create(workspace, input);
  }

  @PreAuthorize('update', ProjectLabel)
  @Mutation(() => ProjectLabel, {
    description:
      'Updates an existing project label by UUID. Omitted fields keep their current values.',
  })
  async updateProjectLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project label to update.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the project label.',
    })
    input: UpdateProjectLabelInput,
  ) {
    return await this.projectLabelService.update(workspace, id, input);
  }

  @PreAuthorize('delete', ProjectLabel)
  @Mutation(() => ID, {
    description:
      'Permanently deletes a project label from the workspace, removing it from any assigned projects, and returns the deleted label UUID.',
  })
  async deleteProjectLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project label to delete.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectLabelService.delete(workspace, id);
  }

  @PreAuthorize('update', Project)
  @PreAuthorize('read', ProjectLabel)
  @Mutation(() => [ProjectLabel], {
    description:
      'Replaces the full set of labels assigned to an active project and returns the resulting labels.',
  })
  async setProjectLabels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'The target project UUID and replacement label UUIDs.',
    })
    input: SetProjectLabelsInput,
  ) {
    return await this.projectLabelService.setProjectLabels(workspace, input);
  }
}
