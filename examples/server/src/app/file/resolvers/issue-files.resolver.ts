import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { FileConnection } from '../dtos/file.connection.js';
import { FileConnectionArgs } from '../dtos/file-connection.args.js';
import { FileService } from '../services/file.service.js';

@Resolver(() => Issue)
export class IssueFilesResolver {
  constructor(private readonly fileService: FileService) {}

  @ResolveField(() => FileConnection)
  async files(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: FileConnectionArgs,
  ) {
    return await this.fileService.list(workspace, args, issue);
  }
}
