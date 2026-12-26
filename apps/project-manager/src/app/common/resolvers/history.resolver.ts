import type { Ref } from '@mikro-orm/core';
import {
  AuthWorkspace,
  AuthWorkspaceMember,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { CustomField, CustomFieldService } from '@nest-boot/custom-field';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { CustomFieldSnapshot } from '../interfaces/custom-field-snapshot.interface.js';
import { mixinArchiveResolver } from '../utils/mixin-archive-resolver.util.js';
import { mixinTrashResolver } from '../utils/mixin-trash-resolver.util.js';
import { resolveWorkspaceMemberActor } from '../utils/resolve-workspace-member-actor.util.js';

@Resolver({ isAbstract: true })
export abstract class HistoryResolver extends mixinTrashResolver(
  mixinArchiveResolver(),
) {
  constructor(private readonly customFieldService: CustomFieldService) {
    super();
  }

  @ResolveField(() => CustomField, {
    nullable: true,
    description:
      'The recorded value under the current field definition. Returns null for unknown or unreadable keys.',
  })
  async customField(
    @Parent() snapshot: CustomFieldSnapshot,
    @Args('key', {
      type: () => String,
      description: 'Current key of the custom field definition.',
    })
    key: string,
  ) {
    const [field] = await this.readCustomFields(snapshot, [key]);
    return field;
  }

  @ResolveField(() => [CustomField], {
    nullable: 'items',
    description:
      'Recorded values in key order, with null entries for unknown or unreadable keys.',
    cost: ({ keys }: { keys: string[] }) => Math.max(1, keys.length),
    listSize: { slicingArguments: ['keys'] },
  })
  customFields(
    @Parent() snapshot: CustomFieldSnapshot,
    @Args('keys', {
      type: () => [String],
      description: 'Ordered list of current custom field keys.',
    })
    keys: string[],
  ) {
    return this.readCustomFields(snapshot, keys);
  }

  private async readCustomFields(
    snapshot: CustomFieldSnapshot,
    keys: string[],
  ) {
    const source = await snapshot.source.loadOrFail({ dataloader: true });
    const fields = await this.customFieldService.read(source, keys);
    // Use current permissions and definition IDs. Never fall back to the live value.
    return fields.map(
      (field) =>
        field && {
          ...field,
          jsonValue: snapshot.customFields[field.definitionId] ?? null,
        },
    );
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      'The member who made the change. Null for system changes or if the member is no longer visible.',
  })
  async actor(
    @Parent() snapshot: { actor: Ref<WorkspaceMember> | null },
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(snapshot.actor, workspace, member);
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description: 'The original resource creator, if still visible.',
  })
  async createdBy(
    @Parent() snapshot: { createdBy: Ref<WorkspaceMember> | null },
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(
      snapshot.createdBy,
      workspace,
      member,
    );
  }
}
