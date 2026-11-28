import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Comment } from '@/app/comment/entities/comment.entity.js';

import { FileConnection } from '../dtos/file.connection.js';
import { FileConnectionArgs } from '../dtos/file-connection.args.js';
import { FileService } from '../services/file.service.js';

@Resolver(() => Comment)
export class CommentFilesResolver {
  constructor(private readonly fileService: FileService) {}

  @ResolveField(() => FileConnection)
  async files(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() comment: Comment,
    @Args() args: FileConnectionArgs,
  ) {
    return await this.fileService.list(workspace, args, comment);
  }
}
