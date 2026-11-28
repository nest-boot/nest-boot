import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Project } from '@/app/project/entities/project.entity.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { IssueService } from '../services/issue.service.js';

@Resolver(() => Project)
export class ProjectIssuesResolver {
  constructor(private readonly issueService: IssueService) {}

  @ResolveField(() => IssueConnection)
  async issues(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() project: Project,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listProjectIssues(workspace, project, args);
  }
}
