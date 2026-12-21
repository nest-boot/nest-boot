import type { SqlEntityManager } from "@mikro-orm/sql";

/** Reads one result per key, in input order, using the captured schema. */
export type RepositoryBatch<Key, Value> = (
  em: SqlEntityManager,
  keys: readonly Key[],
  schema: string | undefined,
) => Promise<readonly Value[]>;
