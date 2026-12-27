import { AuthWorkspaceMember, WorkspaceMember } from '@nest-boot/auth';
import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { resolveWorkspaceMemberActor } from '@/app/common/utils/resolve-workspace-member-actor.util.js';

import { IssueLabelConnection } from '../dtos/issue-label.connection.js';
import { IssueLabelConnectionArgs } from '../dtos/issue-label-connection.args.js';
import { IssueLabelCreateInput } from '../dtos/issue-label-create.input.js';
import { IssueLabelUpdateInput } from '../dtos/issue-label-update.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssueLabelService } from '../services/issue-label.service.js';

@Resolver(() => IssueLabel)
export class IssueLabelResolver extends mixinAuditResolver() {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  @PreAuthorize('read', IssueLabel)
  @Query(() => IssueLabelConnection, {
    description:
      'Lists issue labels in the current workspace, ordered by `name` ascending by default.',
  })
  async issueLabels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueLabelConnectionArgs,
  ) {
    return await this.issueLabelService.list(workspace, args);
  }

  @PreAuthorize('read', IssueLabel)
  @Query(() => IssueLabel, {
    nullable: true,
    description:
      'Finds an issue label in the current workspace by UUID, or returns null if it does not exist.',
  })
  async issueLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue label to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueLabelService.get(workspace, id);
  }

  @PreAuthorize('create', IssueLabel)
  @Mutation(() => IssueLabel, {
    description: 'Creates a new issue label in the current workspace.',
  })
  async issueLabelCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The label details to create.' })
    input: IssueLabelCreateInput,
  ) {
    return await this.issueLabelService.create(workspace, input);
  }

  @PreAuthorize('update', IssueLabel)
  @Mutation(() => IssueLabel, {
    description:
      'Updates an existing issue label by UUID. Omitted fields keep their current values.',
  })
  async issueLabelUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue label to update.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the issue label.',
    })
    input: IssueLabelUpdateInput,
  ) {
    return await this.issueLabelService.update(workspace, id, input);
  }

  @PreAuthorize('delete', IssueLabel)
  @Mutation(() => ID, {
    description:
      'Permanently deletes an issue label from the workspace, removing it from any assigned issues, and returns the deleted label UUID.',
  })
  async issueLabelDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue label to delete.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueLabelService.delete(workspace, id);
  }

  @PreAuthorize('read', IssueLabel)
  @ResolveField(() => IssueLabel, {
    nullable: true,
    description: 'Containing label group. Null for root labels.',
  })
  async parent(@Parent() label: IssueLabel) {
    return (await label.parent?.load({ dataloader: true })) ?? null;
  }

  @PreAuthorize('read', IssueLabel)
  @ResolveField(() => IssueLabelConnection, {
    description: 'Labels in this group, empty for ordinary labels.',
  })
  async children(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() label: IssueLabel,
    @Args() args: IssueLabelConnectionArgs,
  ) {
    return await this.issueLabelService.list(
      workspace,
      args,
      undefined,
      label.id,
    );
  }

  @PreAuthorize('update', IssueLabel)
  @Mutation(() => IssueLabel, {
    description: 'Archive a label without removing historical assignments.',
  })
  async issueLabelRetire(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID, description: 'Label ID.' }, new UuidIdPipe())
    id: string,
  ) {
    return await this.issueLabelService.update(workspace, id, {
      retiredAt: new Date(),
    });
  }

  @PreAuthorize('update', IssueLabel)
  @Mutation(() => IssueLabel, { description: 'Restore an archived label.' })
  async issueLabelRestore(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID, description: 'Label ID.' }, new UuidIdPipe())
    id: string,
  ) {
    return await this.issueLabelService.update(workspace, id, {
      retiredAt: null,
    });
  }

  @PreAuthorize('update', IssueLabel)
  @Mutation(() => [ID], {
    description:
      'Move labels together. A null parent moves them to the workspace root.',
  })
  async issueLabelsMove(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('ids', { type: () => [ID], description: 'Label IDs to move.' })
    ids: string[],
    @Args('parentId', {
      type: () => ID,
      nullable: true,
      description: 'Destination group ID, or null to ungroup.',
    })
    parentId?: string | null,
  ) {
    return await this.issueLabelService.move(workspace, ids, parentId ?? null);
  }

  @PreAuthorize('read', IssueLabel)
  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description: 'Workspace member who retired this label.',
  })
  async retiredBy(
    @Parent() label: IssueLabel,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(
      label.retiredBy,
      workspace,
      member,
    );
  }

  @PreAuthorize('delete', IssueLabel)
  @Mutation(() => ID, {
    description:
      'Remove an empty or populated group, keeping all child labels and assignments.',
  })
  async issueLabelDissolve(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID, description: 'Group ID.' }, new UuidIdPipe())
    id: string,
  ) {
    return await this.issueLabelService.delete(workspace, id, true);
  }
}
