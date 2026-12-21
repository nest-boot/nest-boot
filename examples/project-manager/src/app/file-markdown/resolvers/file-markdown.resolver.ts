import {
  HasWorkspaceFileReferences,
  ReferencedWorkspaceFileConnectionArgs,
} from '@nest-boot/file';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { Comment } from '@/app/comment/entities/comment.entity.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';

import { FileMarkdownService } from '../services/file-markdown.service.js';

@Resolver(() => HasWorkspaceFileReferences)
export class FileMarkdownResolver {
  constructor(private readonly fileMarkdownService: FileMarkdownService) {}

  @ResolveField({
    description:
      'Managed workspace files actively referenced by this resource.',
  })
  files(
    @Parent() owner: Issue | Comment,
    @Args() args: ReferencedWorkspaceFileConnectionArgs,
  ) {
    return this.fileMarkdownService.listFiles(owner, args);
  }
}
