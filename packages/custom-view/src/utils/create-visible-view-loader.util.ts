import type { EntityManager } from "@mikro-orm/core";
import DataLoader from "dataloader";

/**
 * Creates a batch loader for one saved-view entity.
 * @template View - Saved-view entity with a UUID primary key.
 * @returns A function that batches reads in the same ORM session and visibility scope.
 */
export function createVisibleViewLoader<View extends { id: string }>() {
  const sessions = new WeakMap<
    EntityManager,
    Map<string, DataLoader<string, View | null>>
  >();

  /**
   * @param em - Current ORM session used to group pending reads.
   * @param scope - Identity and optional registered resource of this batch.
   * @param id - Validated UUID.
   * @param find - Fetches visible rows for distinct IDs.
   * @returns The matching row or null.
   */
  return function load(
    em: EntityManager,
    scope: readonly (string | undefined)[],
    id: string,
    find: (ids: string[]) => Promise<View[]>,
  ): Promise<View | null> {
    let loaders = sessions.get(em);
    if (!loaders) {
      loaders = new Map();
      sessions.set(em, loaders);
    }
    const key = JSON.stringify(scope);
    let loader = loaders.get(key);
    if (!loader) {
      loader = new DataLoader(
        async (ids: readonly string[]) => {
          const rows = await find([...new Set(ids)]);
          const byId = new Map(rows.map((row) => [row.id, row]));
          return ids.map((id) => byId.get(id) ?? null);
        },
        { cache: false },
      );
      loaders.set(key, loader);
    }
    return loader.load(id.toLowerCase());
  };
}
