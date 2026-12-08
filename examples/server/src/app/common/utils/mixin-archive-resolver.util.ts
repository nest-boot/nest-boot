import {
  AuthWorkspace,
  AuthWorkspaceMember,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import type { WithArchive } from '../interfaces/with-archive.interface.js';
import { resolveWorkspaceMemberActor } from './resolve-workspace-member-actor.util.js';

type Constructor<T = object> = abstract new (...args: any[]) => T;

/**
 * Adds a GraphQL field resolver for `archivedBy`.
 * @returns An abstract resolver class providing the `archivedBy` field resolver.
 */
export function mixinArchiveResolver(): Constructor;
/**
 * Adds a GraphQL field resolver for `archivedBy` on top of `base`.
 * @param base - Superclass to extend when composing resolver capabilities.
 * @returns An abstract resolver class extending `base`.
 */
export function mixinArchiveResolver<TBase extends Constructor>(
  base: TBase,
): TBase;
/**
 * Adds a GraphQL field resolver for `archivedBy`.
 * @param base - Optional superclass to extend.
 * @returns An abstract resolver class providing the `archivedBy` field resolver.
 */
export function mixinArchiveResolver<TBase extends Constructor = Constructor>(
  base?: TBase,
): TBase {
  const BaseClass = base ?? (Object as unknown as TBase);

  /* eslint-disable app-structure/class-definition */
  @Resolver({ isAbstract: true })
  abstract class ArchiveResolver extends BaseClass {
    @ResolveField(() => Date, {
      nullable: true,
      description:
        'When the resource was archived, in UTC. Null while active, including after unarchiving. Archived resources remain stored and can be restored, but are excluded from lists unless `includeArchived` is true.',
    })
    archivedAt(@Parent() entity: WithArchive): Date | null {
      return entity.archivedAt;
    }

    @ResolveField(() => WorkspaceMember, {
      nullable: true,
      description:
        'The workspace member who archived the resource. Null while active or if the member is no longer visible in the workspace.',
    })
    async archivedBy(
      @Parent() entity: WithArchive,
      @AuthWorkspace() workspace: Workspace | null,
      @AuthWorkspaceMember() member: WorkspaceMember | null,
    ) {
      return await resolveWorkspaceMemberActor(
        entity.archivedBy,
        workspace,
        member,
      );
    }
  }
  /* eslint-enable app-structure/class-definition */

  return ArchiveResolver;
}
