import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Mutation, Resolver } from '@nest-boot/graphql';

import { BulkMutationPayload } from '@/app/common/dtos/bulk-mutation-payload.object.js';

import { ProjectBulkArgs } from '../dtos/project-bulk.args.js';
import { ProjectBulkUpdateInput } from '../dtos/project-bulk-update.input.js';
import { ProjectBulkService } from '../services/project-bulk.service.js';

@Resolver()
export class ProjectBulkResolver {
  constructor(private readonly projectBulkService: ProjectBulkService) {}

  @Mutation(() => BulkMutationPayload, {
    description: 'Archive matching projects in the current workspace.',
  })
  projectBulkArchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectBulkArgs,
  ) {
    return this.projectBulkService.submit(workspace, args, {
      type: 'projectBulkArchive',
    });
  }

  @Mutation(() => BulkMutationPayload, {
    description: 'Restore matching projects in the current workspace.',
  })
  projectBulkUnarchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectBulkArgs,
  ) {
    return this.projectBulkService.submit(workspace, args, {
      type: 'projectBulkUnarchive',
    });
  }

  @Mutation(() => BulkMutationPayload, {
    description: 'Update matching projects in the current workspace.',
  })
  projectBulkUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectBulkArgs,
    @Args('input', {
      description: 'Changes to apply to every selected project.',
    })
    input: ProjectBulkUpdateInput,
  ) {
    return this.projectBulkService.submit(workspace, args, {
      type: 'projectBulkUpdate',
      input,
    });
  }

  @Mutation(() => BulkMutationPayload, {
    description:
      'Move matching projects in the current workspace to the trash.',
  })
  projectBulkDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectBulkArgs,
  ) {
    return this.projectBulkService.submit(workspace, args, {
      type: 'projectBulkDelete',
    });
  }
}
