/* eslint nest-boot/database-prefer-repository: "off" -- Connection counts resolve the entity from runtime connection metadata. */
import {
  type EntityMetadata,
  type ObjectQuery,
  QueryFlag,
} from "@mikro-orm/core";
import type { QBFilterQuery, SqlEntityManager } from "@mikro-orm/sql";

import { Count } from "../objects/count.object.js";
import { ConnectionClass } from "../types/index.js";
import { getConnectionMetadata } from "./get-connection-metadata.util.js";

/**
 * Counts matches within the same search, filter, and server scope as a page.
 * @template Entity - The entity type.
 * @param em - Current entity manager.
 * @param connectionClass - The generated connection.
 * @param where - Final count condition.
 * @returns The count, capped at 10,000, and its precision.
 */
export async function countConnection<Entity extends object>(
  em: SqlEntityManager,
  connectionClass: ConnectionClass<Entity>,
  where: ObjectQuery<Entity>,
): Promise<Count> {
  const { entityClass } = getConnectionMetadata(connectionClass);
  const entity = em.getMetadata(entityClass);
  if (entity.virtual) {
    const matches = await em.find(entityClass, where, {
      filters: false,
      populate: false,
      limit: Count.limit + 1,
    });
    return Count.from(matches.length);
  }
  return Count.from(await countStoredEntities(em, entity, where));
}

/**
 * Counts a bounded selection of distinct primary keys.
 * @template Entity - Connection node.
 * @param em - Current entity manager.
 * @param entity - Entity metadata.
 * @param where - Combined scope.
 * @returns The bounded row count.
 */
async function countStoredEntities<Entity extends object>(
  em: SqlEntityManager,
  entity: EntityMetadata<Entity>,
  where: ObjectQuery<Entity>,
): Promise<number> {
  await em.tryFlush(entity.class, {});
  // QueryBuilder only applies ORM filters when explicitly requested.
  const matches = em
    .createQueryBuilder(entity.class)
    .where(where as QBFilterQuery<Entity>);
  matches
    .setFlag(QueryFlag.DISABLE_PAGINATE)
    .select(entity.primaryKeys, Object.keys(matches.getAliasMap()).length > 1)
    .limit(Count.limit + 1);

  // The outer aggregate has no entity metadata, so it applies no discriminator or filters.
  const { sql, params } = em
    .getPlatform()
    .createNativeQueryBuilder()
    .from(matches.getNativeQuery().as("bounded_count"))
    .count()
    .compile();
  // eslint-disable-next-line nest-boot/database-no-raw-sql -- Run the compiled count through the active manager for transaction and RLS handling.
  const result = await em.execute<{ count: number | string }>(sql, params, {
    method: "get",
    connectionType: em.config.get("preferReadReplicas") ? "read" : "write",
    loggerContext: em.getLoggerContext(),
  });
  return Number(result.count);
}
