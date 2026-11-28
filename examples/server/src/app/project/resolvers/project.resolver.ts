import {
  AuthWorkspace,
  AuthWorkspaceMember,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';
import { Count } from '@nest-boot/graphql-connection';

import { BigintIdPipe } from '@/app/common/pipes/bigint-id-pipe.js';
import { SoftDeletableEntityResolver } from '@/app/common/resolvers/soft-deletable-entity.resolver.js';

import { CreateProjectInput } from '../dtos/create-project.input.js';
import { ProjectConnection } from '../dtos/project.connection.js';
import { ProjectConnectionArgs } from '../dtos/project-connection.args.js';
import { ProjectCountArgs } from '../dtos/project-count.args.js';
import { UpdateProjectInput } from '../dtos/update-project.input.js';
import { Project } from '../entities/project.entity.js';
import { ProjectService } from '../services/project.service.js';

@Resolver(() => Project)
export class ProjectResolver extends SoftDeletableEntityResolver {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async archivedBy(
    @Parent() project: Project,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(project.archivedBy, workspace, member);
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
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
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
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: UpdateProjectInput,
  ) {
    return await this.projectService.update(workspace, id, input);
  }

  @Mutation(() => Project)
  async archiveProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.projectService.archiveProject(workspace, id);
  }

  @Mutation(() => ID)
  async deleteProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.projectService.deleteProject(workspace, id);
  }

  @Mutation(() => Project)
  async unarchiveProject(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.projectService.unarchiveProject(workspace, id);
  }
}
