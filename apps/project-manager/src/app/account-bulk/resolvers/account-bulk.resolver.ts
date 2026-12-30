import { UserBanInput, WorkspaceCreateInput } from '@nest-boot/auth';
import { Args, ID, Mutation, Resolver } from '@nest-boot/graphql';

import { BulkMutationPayload } from '@/app/common/dtos/bulk-mutation-payload.object.js';

import { AccountBulkService } from '../services/account-bulk.service.js';

@Resolver()
export class AccountBulkResolver {
  constructor(private readonly accountBulkService: AccountBulkService) {}

  @Mutation(() => BulkMutationPayload, {
    description: 'Ban platform users and revoke their active sessions.',
  })
  userBulkBan(
    @Args('ids', {
      type: () => [ID],
      description: 'One to 100 user IDs to ban, excluding the submitter.',
    })
    ids: string[],
    @Args('input', {
      type: () => UserBanInput,
      nullable: true,
      defaultValue: {},
      description: 'Optional reason and duration in seconds for all bans.',
    })
    input: UserBanInput,
  ) {
    return this.accountBulkService.submitBan(ids, input);
  }

  @Mutation(() => BulkMutationPayload, {
    description: 'Lift bans on platform users. Users must sign in again.',
  })
  userBulkUnban(
    @Args('ids', {
      type: () => [ID],
      description: 'One to 100 user IDs to unban.',
    })
    ids: string[],
  ) {
    return this.accountBulkService.submitUnban(ids);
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
