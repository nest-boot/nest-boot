import type { EntityManager, EntityName } from "@mikro-orm/core";

/**
 * Resolves the repository from the supplied manager's own MikroORM cache.
 * @template Entity - Entity type mapped by the manager.
 * @param manager - Manager that owns this repository instance.
 * @param entity - Entity mapped to the repository.
 * @returns The repository registered on the manager.
 */
export function getManagedRepository<Entity extends object>(
  manager: EntityManager,
  entity: EntityName<Entity>,
) {
  // eslint-disable-next-line nest-boot/database-no-repository-lookup -- This is the Nest-to-MikroORM repository binding.
  return manager.getRepository(entity);
}
