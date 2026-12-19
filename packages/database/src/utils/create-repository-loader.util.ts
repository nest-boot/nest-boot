import type { EntityManager, SessionContext } from "@mikro-orm/core";
import DataLoader from "dataloader";

/**
 * Batches reads only while the manager, database session and schema agree.
 * @template Key - Lookup value.
 * @template Value - Result for a single lookup.
 * @param batch - Query using the captured schema.
 * @returns A loader scoped to this repository and lookup method.
 */
export function createRepositoryLoader<Key, Value>(
  batch: (
    em: EntityManager,
    keys: readonly Key[],
    schema: string | undefined,
  ) => Promise<Value[]>,
) {
  const loaders = new WeakMap<
    EntityManager,
    {
      session: SessionContext | undefined;
      schema: string | undefined;
      loader: DataLoader<Key, Value>;
    }
  >();

  return (em: EntityManager, key: Key, entitySchema?: string) => {
    const session = em.getSessionContext();
    const schema =
      em.schema ??
      (entitySchema === "*" ? undefined : entitySchema) ??
      em.config.getSchema();
    const current = loaders.get(em);
    if (current && current.session === session && current.schema === schema) {
      return current.loader.load(key);
    }

    const assertScope = () => {
      if (em.getContext() !== em || em.getSessionContext() !== session) {
        throw new Error("Database context changed during a batched lookup.");
      }
    };
    const loader = new DataLoader<Key, Value>(
      async (keys) => {
        assertScope();
        const result = await batch(em, keys, schema);
        assertScope();
        return result;
      },
      { cache: false },
    );
    loaders.set(em, { session, schema, loader });
    return loader.load(key);
  };
}
