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

import { ProjectAttachmentCreateInput } from '../dtos/project-attachment-create.input.js';
import { ProjectAttachment } from '../entities/project-attachment.entity.js';
import { AttachmentService } from '../services/attachment.service.js';

@Resolver(() => ProjectAttachment)
export class ProjectAttachmentResolver {
  constructor(private readonly attachmentService: AttachmentService) {}

  @ResolveField(() => WorkspaceFile, {
    description: 'The workspace file linked to this project.',
  })
  file(@Parent() attachment: ProjectAttachment) {
    return this.attachmentService.getFile(attachment);
  }

  @Mutation(() => ProjectAttachment, {
    description:
      'Attaches a workspace file to the project or returns its existing attachment.',
  })
  projectAttachmentCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The project and workspace file to link.' })
    input: ProjectAttachmentCreateInput,
  ) {
    return this.attachmentService.createProjectAttachment(workspace, input);
  }

  @Mutation(() => ID, {
    description:
      'Removes the project attachment and returns its UUID. The file stays in the workspace library.',
  })
  projectAttachmentDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'UUID of the project attachment to remove.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return this.attachmentService.deleteProjectAttachment(workspace, id);
  }
}
