import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, ID, Mutation, Query, Resolver } from '@nest-boot/graphql';
import { Count } from '@nest-boot/graphql-connection';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinArchiveResolver } from '@/app/common/utils/mixin-archive-resolver.util.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { mixinTrashResolver } from '@/app/common/utils/mixin-trash-resolver.util.js';

import { CreateProjectInput } from '../dtos/create-project.input.js';
import { ProjectConnection } from '../dtos/project.connection.js';
import { ProjectConnectionArgs } from '../dtos/project-connection.args.js';
import { ProjectCountArgs } from '../dtos/project-count.args.js';
import { UpdateProjectInput } from '../dtos/update-project.input.js';
import { Project } from '../entities/project.entity.js';
import { ProjectService } from '../services/project.service.js';

@Resolver(() => Project)
export class ProjectResolver extends mixinTrashResolver(
  mixinArchiveResolver(mixinAuditResolver()),
) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  @Query(() => ProjectConnection)
  async projects(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectConnectionArgs,
  ) {
    return await this.projectService.list(workspace, args);
  }

  @Query(() => Count)
  async projectsCount(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectCountArgs,
  ) {
    return await this.projectService.count(workspace, args);
  }

  @Query(() => Project, { nullable: true })
  async project(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.projectService.get(workspace, id);
  }

  @Mutation(() => Project)
  async createProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateProjectInput,
  ) {
    return await this.projectService.create(workspace, input);
  }

  @Mutation(() => Project)
  async updateProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: UpdateProjectInput,
  ) {
    return await this.projectService.update(workspace, id, input);
  }

  @Mutation(() => Project)
  async archiveProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.projectService.archiveProject(workspace, id);
  }

  @Mutation(() => ID)
  async deleteProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.projectService.deleteProject(workspace, id);
  }

  @Mutation(() => Project)
  async unarchiveProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.projectService.unarchiveProject(workspace, id);
  }
}
