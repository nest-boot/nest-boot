import type { SessionContext } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import DataLoader from "dataloader";

/**
 * Batches reads only while the manager, database session, schema and field agree.
 * @template Key - Lookup value.
 * @template Value - Result for a single lookup.
 * @param batch - Query using the captured schema.
 * @returns A loader scoped to this repository and lookup method.
 */
export function createRepositoryLoader<Key, Value>(
  batch: (
    em: SqlEntityManager,
    property: string,
    keys: readonly Key[],
    schema: string | undefined,
  ) => Promise<Value[]>,
) {
  const loaders = new WeakMap<
    SqlEntityManager,
    {
      session: SessionContext | undefined;
      schema: string | undefined;
      fields: Map<string, DataLoader<Key, Value>>;
    }
  >();

  return (
    em: SqlEntityManager,
    property: string,
    key: Key,
    entitySchema?: string,
  ) => {
    const session = em.getSessionContext();
    const schema =
      em.schema ??
      (entitySchema === "*" ? undefined : entitySchema) ??
      em.config.getSchema();
    if (em.config.get("disableIdentityMap")) {
      // Start detached reads immediately so MikroORM captures the current session.
      return batch(em, property, [key], schema).then(([result]) => result);
    }
    let scope = loaders.get(em);
    if (!scope || scope.session !== session || scope.schema !== schema) {
      scope = { session, schema, fields: new Map() };
      loaders.set(em, scope);
    }
    const current = scope.fields.get(property);
    if (current) {
      return current.load(key);
    }

    const assertScope = () => {
      if (em.getContext() !== em || em.getSessionContext() !== session) {
        throw new Error("Database context changed during a batched lookup.");
      }
    };
    const loader = new DataLoader<Key, Value>(
      async (keys) => {
        assertScope();
        const result = await batch(em, property, keys, schema);
        assertScope();
        return result;
      },
      { cache: false },
    );
    scope.fields.set(property, loader);
    return loader.load(key);
  };
}
