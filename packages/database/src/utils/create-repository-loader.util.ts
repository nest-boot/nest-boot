import type { SessionContext } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import DataLoader from "dataloader";

import type { RepositoryBatch } from "../types/repository-batch.type.js";

/**
 * Batches reads only while the manager, database session and schema agree.
 * @template Key - Lookup value.
 * @template Value - Result for a single lookup.
 * @param batch - Query using the captured schema.
 * @returns A loader scoped to this repository and lookup method.
 */
export function createRepositoryLoader<Key, Value>(
  batch: RepositoryBatch<Key, Value>,
) {
  const loaders = new WeakMap<
    SqlEntityManager,
    {
      session: SessionContext | undefined;
      schema: string | undefined;
      loader: DataLoader<Key, Value>;
    }
  >();

  return (em: SqlEntityManager, key: Key, entitySchema?: string) => {
    const session = em.getSessionContext();
    const schema =
      em.schema ??
      (entitySchema === "*" ? undefined : entitySchema) ??
      em.config.getSchema();
    const scope = loaders.get(em);
    if (scope && scope.session === session && scope.schema === schema) {
      return scope.loader.load(key);
    }

    const assertScope = () => {
      if (em.getContext() !== em || em.getSessionContext() !== session) {
        throw new Error("Database context changed during a batched lookup.");
      }
    };
    const loader = new DataLoader<Key, Value>(
      async (keys) => {
        // DataLoader retains its last batch even with caching off. Only queued
        // reads need this loader, and another scope may already have replaced it.
        if (loaders.get(em)?.loader === loader) {
          loaders.delete(em);
        }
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
