import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { WorkspaceFileBulkArgs } from '@nest-boot/file';
import { Args, Mutation, Resolver } from '@nest-boot/graphql';

import { BulkMutationPayload } from '@/app/common/dtos/bulk-mutation-payload.object.js';

import { WorkspaceFileBulkService } from '../services/workspace-file-bulk.service.js';

@Resolver()
export class WorkspaceFileBulkResolver {
  constructor(
    private readonly workspaceFileBulkService: WorkspaceFileBulkService,
  ) {}

  @Mutation(() => BulkMutationPayload, {
    description: 'Delete matching workspace files in the current workspace.',
  })
  workspaceFileBulkDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: WorkspaceFileBulkArgs,
  ) {
    return this.workspaceFileBulkService.submit(workspace, args);
  }
}
