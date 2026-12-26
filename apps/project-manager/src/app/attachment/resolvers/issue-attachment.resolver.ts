import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { WorkspaceFile } from '@nest-boot/file';
import {
  Args,
  ID,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';

import { IssueAttachmentCreateInput } from '../dtos/issue-attachment-create.input.js';
import { IssueAttachment } from '../entities/issue-attachment.entity.js';
import { AttachmentService } from '../services/attachment.service.js';

@Resolver(() => IssueAttachment)
export class IssueAttachmentResolver {
  constructor(private readonly attachmentService: AttachmentService) {}

  @ResolveField(() => WorkspaceFile, {
    description: 'The workspace file linked to this issue.',
  })
  file(@Parent() attachment: IssueAttachment) {
    return this.attachmentService.getFile(attachment);
  }

  @Mutation(() => IssueAttachment, {
    description:
      'Attaches a workspace file to the issue or returns its existing attachment.',
  })
  issueAttachmentCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The issue and workspace file to link.' })
    input: IssueAttachmentCreateInput,
  ) {
    return this.attachmentService.createIssueAttachment(workspace, input);
  }

  @Mutation(() => ID, {
    description:
      'Removes the issue attachment and returns its UUID. The file stays in the workspace library.',
  })
  issueAttachmentDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'UUID of the issue attachment to remove.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return this.attachmentService.deleteIssueAttachment(workspace, id);
  }
}
