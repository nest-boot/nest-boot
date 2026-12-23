import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Project } from '@/app/project/entities/project.entity.js';

import { ProjectCommentConnection } from '../dtos/project-comment.connection.js';
import { ProjectCommentConnectionArgs } from '../dtos/project-comment-connection.args.js';
import { ProjectCommentService } from '../services/project-comment.service.js';

@Resolver(() => Project)
export class ProjectCommentsResolver {
  constructor(private readonly projectCommentService: ProjectCommentService) {}

  @ResolveField(() => ProjectCommentConnection, {
    description:
      'Root comments posted on this project, ordered chronologically by `createdAt` ascending by default.',
  })
  async comments(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() project: Project,
    @Args() args: ProjectCommentConnectionArgs,
  ) {
    return await this.projectCommentService.list(workspace, project, args);
  }
}
