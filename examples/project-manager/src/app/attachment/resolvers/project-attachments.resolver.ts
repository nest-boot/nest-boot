import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Project } from '@/app/project/entities/project.entity.js';

import { ProjectAttachmentConnection } from '../dtos/project-attachment.connection.js';
import { ProjectAttachmentConnectionArgs } from '../dtos/project-attachment-connection.args.js';
import { AttachmentService } from '../services/attachment.service.js';

@Resolver(() => Project)
export class ProjectAttachmentsResolver {
  constructor(private readonly attachmentService: AttachmentService) {}

  @ResolveField(() => ProjectAttachmentConnection, {
    description:
      'Files attached separately to this project, newest first by default.',
  })
  attachments(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() project: Project,
    @Args() args: ProjectAttachmentConnectionArgs,
  ) {
    return this.attachmentService.listProjectAttachments(
      workspace,
      project,
      args,
    );
  }
}
