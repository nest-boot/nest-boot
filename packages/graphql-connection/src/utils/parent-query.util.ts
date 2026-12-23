/* eslint nest-boot/database-prefer-repository: "off" -- Connection nodes and their relation fields are selected at runtime. */
import {
  type EntityClass,
  type EntityKey,
  type FindOptions,
  type ObjectQuery,
  sql,
} from "@mikro-orm/core";
import type { QBFilterQuery, SqlEntityManager } from "@mikro-orm/sql";
import type { BaseEntity } from "@nest-boot/database";

/**
 * Limits the matching child IDs for each parent before loading or counting them.
 * @template Entity - Connection node.
 * @param em - Manager for the current scope.
 * @param entity - Child entity.
 * @param field - Relation on the child.
 * @param ids - Distinct parent IDs.
 * @param where - Search, cursor and service restrictions.
 * @param options - Page order, limit and optional count projection.
 * @returns A lateral join over the supplied keys, without querying the parent table.
 */
export function parentQuery<Entity extends BaseEntity>(
  em: SqlEntityManager,
  entity: EntityClass<Entity>,
  field: EntityKey<Entity>,
  ids: readonly string[],
  where: ObjectQuery<Entity>,
  options: Pick<FindOptions<Entity>, "orderBy"> & {
    limit: number;
    count?: boolean;
  },
) {
  const prop = em.getMetadata(entity).properties[field];
  const parents =
    prop.targetMeta?.getPrimaryProps()[0].columnTypes[0] === "uuid"
      ? sql`select unnest(array[${ids}]::uuid[]) as id`
      : sql`select unnest(array[${ids}]::bigint[]) as id`;
  const child = em
    .createQueryBuilder(entity, "child")
    .select(sql.ref("child.id"))
    .where(where as QBFilterQuery<Entity, "child">)
    .andWhere({ [field]: sql.ref("pk.id") } as QBFilterQuery<Entity, "child">)
    .limit(options.limit);
  if (options.orderBy) {
    child.orderBy(options.orderBy);
  }
  // Only the child table has the STI discriminator. A typed subquery would
  // also apply it to the projected ID or count in the lateral join.
  const matches = child.toRaw();
  const page = options.count
    ? sql`select count(*) as count from (${matches}) as matches`
    : matches;
  return em
    .createQueryBuilder(entity)
    .with("parent_keys", parents)
    .from("parent_keys", "pk")
    .innerJoinLateral(page, "page", { [sql`true`]: [] });
}
