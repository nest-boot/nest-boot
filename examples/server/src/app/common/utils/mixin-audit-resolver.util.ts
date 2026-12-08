import {
  AuthWorkspace,
  AuthWorkspaceMember,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { WithAudit } from '../interfaces/with-audit.interface.js';
import { resolveWorkspaceMemberActor } from './resolve-workspace-member-actor.util.js';

type Constructor<T = object> = abstract new (...args: any[]) => T;

/**
 * Adds GraphQL field resolvers for `createdBy` and `lastModifiedBy`.
 * @returns An abstract resolver class providing audit actor field resolvers.
 */
export function mixinAuditResolver(): Constructor;
/**
 * Adds GraphQL field resolvers for `createdBy` and `lastModifiedBy` on top of `base`.
 * @param base - Superclass to extend when composing resolver capabilities.
 * @returns An abstract resolver class extending `base`.
 */
export function mixinAuditResolver<TBase extends Constructor>(
  base: TBase,
): TBase;
/**
 * Adds GraphQL field resolvers for `createdBy` and `lastModifiedBy`.
 * @param base - Optional superclass to extend.
 * @returns An abstract resolver class providing audit actor field resolvers.
 */
export function mixinAuditResolver<TBase extends Constructor = Constructor>(
  base?: TBase,
): TBase {
  const BaseClass = base ?? (Object as unknown as TBase);

  /* eslint-disable app-structure/class-definition */
  @Resolver({ isAbstract: true })
  abstract class AuditResolver extends BaseClass {
    @ResolveField(() => WorkspaceMember, {
      nullable: true,
      description:
        'The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace.',
    })
    async createdBy(
      @Parent() entity: WithAudit,
      @AuthWorkspace() workspace: Workspace | null,
      @AuthWorkspaceMember() member: WorkspaceMember | null,
    ) {
      return await resolveWorkspaceMemberActor(
        entity.createdBy,
        workspace,
        member,
      );
    }

    @ResolveField(() => Date, {
      nullable: true,
      description:
        'When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation.',
    })
    lastModifiedAt(@Parent() entity: WithAudit): Date | null {
      return entity.lastModifiedAt;
    }

    @ResolveField(() => WorkspaceMember, {
      nullable: true,
      description:
        'The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace.',
    })
    async lastModifiedBy(
      @Parent() entity: WithAudit,
      @AuthWorkspace() workspace: Workspace | null,
      @AuthWorkspaceMember() member: WorkspaceMember | null,
    ) {
      return await resolveWorkspaceMemberActor(
        entity.lastModifiedBy,
        workspace,
        member,
      );
    }
  }
  /* eslint-enable app-structure/class-definition */

  return AuditResolver;
}
