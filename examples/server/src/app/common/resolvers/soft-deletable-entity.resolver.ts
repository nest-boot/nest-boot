import {
  AuthWorkspace,
  AuthWorkspaceMember,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { WithSoftDelete } from '../interfaces/with-soft-delete.interface.js';
import { AuditedEntityResolver } from './audited-entity.resolver.js';

@Resolver({ isAbstract: true })
export abstract class SoftDeletableEntityResolver extends AuditedEntityResolver {
  @ResolveField(() => WorkspaceMember, { nullable: true })
  async deletedBy(
    @Parent() entity: WithSoftDelete,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.deletedBy, workspace, member);
  }
}
