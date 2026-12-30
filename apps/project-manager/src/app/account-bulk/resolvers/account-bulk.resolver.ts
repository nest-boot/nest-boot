import {
  UserApiKeyBulkArgs,
  UserBanInput,
  UserBulkArgs,
  WorkspaceInvitationBulkArgs,
} from '@nest-boot/auth';
import { Args, Mutation, Resolver } from '@nest-boot/graphql';

import { BulkMutationPayload } from '@/app/common/dtos/bulk-mutation-payload.object.js';

import { UserApiKeyBulkService } from '../services/user-api-key-bulk.service.js';
import { UserBulkService } from '../services/user-bulk.service.js';
import { WorkspaceInvitationBulkService } from '../services/workspace-invitation-bulk.service.js';

@Resolver()
export class AccountBulkResolver {
  constructor(
    private readonly userBulkService: UserBulkService,
    private readonly workspaceInvitationBulkService: WorkspaceInvitationBulkService,
    private readonly userApiKeyBulkService: UserApiKeyBulkService,
  ) {}

  @Mutation(() => BulkMutationPayload, {
    description:
      'Ban matching users except the submitter and revoke their active sessions.',
  })
  userBulkBan(
    @Args() args: UserBulkArgs,
    @Args('input', {
      type: () => UserBanInput,
      nullable: true,
      defaultValue: {},
      description: 'Optional reason and duration in seconds for all bans.',
    })
    input: UserBanInput,
  ) {
    return this.userBulkService.submit(args, 'ban', input);
  }

  @Mutation(() => BulkMutationPayload, {
    description: 'Lift bans on platform users. Users must sign in again.',
  })
  userBulkUnban(@Args() args: UserBulkArgs) {
    return this.userBulkService.submit(args, 'unban');
  }

  @Mutation(() => BulkMutationPayload, {
    description:
      'Accept matching pending invitations addressed to the current user.',
  })
  workspaceInvitationBulkAccept(@Args() args: WorkspaceInvitationBulkArgs) {
    return this.workspaceInvitationBulkService.submit(args, 'accept');
  }

  @Mutation(() => BulkMutationPayload, {
    description:
      'Reject matching pending invitations addressed to the current user.',
  })
  workspaceInvitationBulkReject(@Args() args: WorkspaceInvitationBulkArgs) {
    return this.workspaceInvitationBulkService.submit(args, 'reject');
  }

  @Mutation(() => BulkMutationPayload, {
    description:
      'Revoke matching personal API keys except the key submitting this job.',
  })
  userApiKeyBulkRevoke(@Args() args: UserApiKeyBulkArgs) {
    return this.userApiKeyBulkService.submit(args);
  }
}
