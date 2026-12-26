import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueAttachmentConnection } from '../dtos/issue-attachment.connection.js';
import { IssueAttachmentConnectionArgs } from '../dtos/issue-attachment-connection.args.js';
import { AttachmentService } from '../services/attachment.service.js';

@Resolver(() => Issue)
export class IssueAttachmentsResolver {
  constructor(private readonly attachmentService: AttachmentService) {}

  @ResolveField(() => IssueAttachmentConnection, {
    description:
      'Files attached separately to this issue, newest first by default.',
  })
  attachments(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueAttachmentConnectionArgs,
  ) {
    return this.attachmentService.listIssueAttachments(workspace, issue, args);
  }
}
