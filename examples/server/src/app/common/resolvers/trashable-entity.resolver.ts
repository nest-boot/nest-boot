import {
  AuthWorkspace,
  AuthWorkspaceMember,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { WithTrash } from '../interfaces/with-trash.interface.js';
import { AuditedEntityResolver } from './audited-entity.resolver.js';

@Resolver({ isAbstract: true })
export abstract class TrashableEntityResolver extends AuditedEntityResolver {
  @ResolveField(() => WorkspaceMember, { nullable: true })
  async trashedBy(
    @Parent() entity: WithTrash,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.trashedBy, workspace, member);
  }
}
