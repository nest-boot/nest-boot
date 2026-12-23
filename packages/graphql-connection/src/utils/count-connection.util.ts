/* eslint nest-boot/database-prefer-repository: "off" -- Connection counts resolve the entity from runtime connection metadata. */
import {
  type EntityMetadata,
  type FilterQuery,
  type FindOptions,
  PopulateHint,
  QueryFlag,
  type Transaction,
} from "@mikro-orm/core";
import type { QueryBuilder, SqlEntityManager } from "@mikro-orm/sql";

import { Count } from "../objects/count.object.js";
import type { ConnectionCountOptions } from "../types/connection-count-options.type.js";
import { ConnectionClass } from "../types/index.js";
import { getConnectionMetadata } from "./get-connection-metadata.util.js";

interface SqlReadPlanner<Entity extends object> {
  createQueryBuilderFromOptions(
    entity: EntityMetadata<Entity>,
    where: FilterQuery<Entity>,
    options: FindOptions<Entity> & {
      _populateWhere: FindOptions<Entity>["populateWhere"];
    },
  ): Promise<QueryBuilder<Entity>>;
}

/**
 * Counts matches within the same search, filter, and server scope as a page.
 * @template Entity - The entity type.
 * @param em - Current entity manager.
 * @param connectionClass - The generated connection.
 * @param where - Final count condition.
 * @param options - Additional scope and database options.
 * @returns The count, capped at 10,000, and its precision.
 */
export async function countConnection<Entity extends object>(
  em: SqlEntityManager,
  connectionClass: ConnectionClass<Entity>,
  where: FilterQuery<Entity>,
  options?: ConnectionCountOptions<Entity>,
): Promise<Count> {
  const { entityClass } = getConnectionMetadata(connectionClass);
  const { assertMatch, ...scope } = options ?? {};
  const entity = em.getMetadata(entityClass);
  let count: number;
  if (entity.virtual || assertMatch) {
    const matches = await em.find(entityClass, where, {
      ...scope,
      populateWhere: PopulateHint.ALL,
      limit: Count.limit + 1,
    });
    if (assertMatch) {
      for (const match of matches) {
        await assertMatch(match);
      }
    }
    count = matches.length;
  } else {
    count = await countStoredEntities(em, entity, where, scope);
  }

  return Count.from(count);
}

/**
 * Counts a bounded selection of distinct primary keys.
 * @template Entity - Connection node.
 * @param em - Current entity manager.
 * @param entity - Entity metadata.
 * @param where - Combined scope.
 * @param options - Read options.
 * @returns The bounded row count.
 */
async function countStoredEntities<Entity extends object>(
  em: SqlEntityManager,
  entity: EntityMetadata<Entity>,
  where: FilterQuery<Entity>,
  options?: ConnectionCountOptions<Entity>,
): Promise<number> {
  const sqlDriver = em.getDriver();
  const ctx = em.getTransactionContext();
  // Use the same filter and join planning as a normal MikroORM read.
  /* eslint-disable @typescript-eslint/dot-notation */
  const readOptions = em["prepareOptions"]<FindOptions<Entity>>({
    ...options,
    populateWhere: PopulateHint.ALL,
  });
  await em.tryFlush(entity.class, readOptions);
  const filteredWhere = await em["processWhere"](
    entity.class,
    where,
    readOptions,
    "read",
  );
  const populate = await em.preparePopulate(entity.class, readOptions);
  const populateFilter = await em["getJoinedFilters"](entity, {
    ...readOptions,
    populate: populate as never,
  });
  const connectionType = sqlDriver["resolveConnectionType"]({
    ctx,
    connectionType: readOptions.connectionType,
  });
  /* eslint-enable @typescript-eslint/dot-notation */

  const driver = sqlDriver as unknown as SqlReadPlanner<Entity>;
  const matches = await driver.createQueryBuilderFromOptions(
    entity,
    filteredWhere,
    {
      ...readOptions,
      em,
      ctx,
      populate: populate as never,
      _populateWhere: PopulateHint.ALL,
      populateWhere: {},
      populateFilter,
    },
  );
  matches
    .setFlag(QueryFlag.DISABLE_PAGINATE)
    .select(entity.primaryKeys, Object.keys(matches.getAliasMap()).length > 1)
    .orderBy([])
    .limit(Count.limit + 1);

  // The outer aggregate has no entity metadata, so it applies no discriminator or filters.
  const { sql, params } = em
    .getPlatform()
    .createNativeQueryBuilder()
    .from(matches.getNativeQuery().as("bounded_count"))
    .count()
    .compile();
  const connection = sqlDriver.getConnection(connectionType);
  const loggerContext = {
    ...readOptions.loggerContext,
    signal: readOptions.signal,
    inflightQueryAbortStrategy: readOptions.inflightQueryAbortStrategy,
  };
  const execute = (transaction?: Transaction) =>
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Execute the bounded count over the compiled query with its session and transaction.
    connection.execute<{ count: number | string }>(
      sql,
      params,
      "get",
      transaction,
      loggerContext,
    );
  const sessionContext = ctx ? undefined : em.getTransactionSessionContext();
  const result = sessionContext
    ? await connection.transactional(execute, {
        loggerContext,
        sessionContext,
      })
    : await execute(ctx);
  return Number(result.count);
}
