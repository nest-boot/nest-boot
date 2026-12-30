import { WorkspaceCreateInput } from '@nest-boot/auth';
import { Args, Mutation, Resolver } from '@nest-boot/graphql';

import { BulkMutationPayload } from '@/app/common/dtos/bulk-mutation-payload.object.js';

import { UserBulkRenameInput } from '../dtos/user-bulk-rename.input.js';
import { AccountBulkService } from '../services/account-bulk.service.js';

@Resolver()
export class AccountBulkResolver {
  constructor(private readonly accountBulkService: AccountBulkService) {}

  @Mutation(() => BulkMutationPayload, {
    description:
      'Rename platform users in order. Requires user administration permission.',
  })
  userBulkRename(
    @Args('items', {
      type: () => [UserBulkRenameInput],
      description: 'One to 100 user IDs and display names.',
    })
    items: UserBulkRenameInput[],
  ) {
    return this.accountBulkService.submitRename(items);
  }

  @Mutation(() => BulkMutationPayload, {
    description:
      'Create workspaces in order with the submitting user as owner.',
  })
  workspaceBulkCreate(
    @Args('items', {
      type: () => [WorkspaceCreateInput],
      description: 'One to 100 workspaces to create.',
    })
    items: WorkspaceCreateInput[],
  ) {
    return this.accountBulkService.submitCreate(items);
  }
}
