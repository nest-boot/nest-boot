import type { Ref } from '@mikro-orm/core';
import {
  AuthWorkspace,
  AuthWorkspaceMember,
  can,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { WithAudit } from '../interfaces/with-audit.interface.js';

@Resolver({ isAbstract: true })
export abstract class AuditedEntityResolver {
  @ResolveField(() => WorkspaceMember, { nullable: true })
  async createdBy(
    @Parent() entity: WithAudit,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.createdBy, workspace, member);
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async lastModifiedBy(
    @Parent() entity: WithAudit,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.lastModifiedBy, workspace, member);
  }

  protected async resolveActor(
    actor: Ref<WorkspaceMember> | null,
    workspace: Workspace | null,
    member: WorkspaceMember | null,
  ) {
    if (!actor || !workspace) {
      return null;
    }
    if (actor.id === member?.id) {
      return member;
    }
    if (!can('read', WorkspaceMember)) {
      return null;
    }
    const target = await actor.load({ dataloader: true });
    return target?.workspaceId === workspace.id && can('read', target)
      ? target
      : null;
  }
}
