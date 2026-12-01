import {
  AuthWorkspace,
  AuthWorkspaceMember,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { WithTrash } from '../interfaces/with-trash.interface.js';
import { resolveWorkspaceMemberActor } from './resolve-workspace-member-actor.util.js';

type Constructor<T = object> = abstract new (...args: any[]) => T;

/**
 * Adds a GraphQL field resolver for `trashedBy`.
 * @returns An abstract resolver class providing the `trashedBy` field resolver.
 */
export function mixinTrashResolver(): Constructor;
/**
 * Adds a GraphQL field resolver for `trashedBy` on top of `base`.
 * @param base - Superclass to extend when composing resolver capabilities.
 * @returns An abstract resolver class extending `base`.
 */
export function mixinTrashResolver<TBase extends Constructor>(
  base: TBase,
): TBase;
/**
 * Adds a GraphQL field resolver for `trashedBy`.
 * @param base - Optional superclass to extend.
 * @returns An abstract resolver class providing the `trashedBy` field resolver.
 */
export function mixinTrashResolver<TBase extends Constructor = Constructor>(
  base?: TBase,
): TBase {
  const BaseClass = base ?? (Object as unknown as TBase);

  /* eslint-disable app-structure/class-definition */
  @Resolver({ isAbstract: true })
  abstract class TrashResolver extends BaseClass {
    @ResolveField(() => Date, { nullable: true })
    trashedAt(@Parent() entity: WithTrash): Date | null {
      return entity.trashedAt;
    }

    @ResolveField(() => WorkspaceMember, { nullable: true })
    async trashedBy(
      @Parent() entity: WithTrash,
      @AuthWorkspace() workspace: Workspace | null,
      @AuthWorkspaceMember() member: WorkspaceMember | null,
    ) {
      return await resolveWorkspaceMemberActor(
        entity.trashedBy,
        workspace,
        member,
      );
    }
  }
  /* eslint-enable app-structure/class-definition */

  return TrashResolver;
}
