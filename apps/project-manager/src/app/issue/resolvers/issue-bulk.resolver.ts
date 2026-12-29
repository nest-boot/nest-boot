import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Mutation, Resolver } from '@nest-boot/graphql';

import { BulkMutationPayload } from '@/app/common/dtos/bulk-mutation-payload.object.js';

import { IssueBulkArgs } from '../dtos/issue-bulk.args.js';
import { IssueBulkUpdateInput } from '../dtos/issue-bulk-update.input.js';
import { IssueBulkService } from '../services/issue-bulk.service.js';

@Resolver()
export class IssueBulkResolver {
  constructor(private readonly issueBulkService: IssueBulkService) {}

  @Mutation(() => BulkMutationPayload, {
    description: 'Archive matching issues in the current workspace.',
  })
  issueBulkArchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueBulkArgs,
  ) {
    return this.issueBulkService.submit(workspace, args, {
      type: 'issueBulkArchive',
    });
  }

  @Mutation(() => BulkMutationPayload, {
    description: 'Restore matching issues in the current workspace.',
  })
  issueBulkUnarchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueBulkArgs,
  ) {
    return this.issueBulkService.submit(workspace, args, {
      type: 'issueBulkUnarchive',
    });
  }

  @Mutation(() => BulkMutationPayload, {
    description: 'Update matching issues in the current workspace.',
  })
  issueBulkUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueBulkArgs,
    @Args('input', { description: 'Changes to apply to every selected issue.' })
    input: IssueBulkUpdateInput,
  ) {
    return this.issueBulkService.submit(workspace, args, {
      type: 'issueBulkUpdate',
      input,
    });
  }

  @Mutation(() => BulkMutationPayload, {
    description: 'Move matching issues in the current workspace to the trash.',
  })
  issueBulkDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueBulkArgs,
  ) {
    return this.issueBulkService.submit(workspace, args, {
      type: 'issueBulkDelete',
    });
  }
}
